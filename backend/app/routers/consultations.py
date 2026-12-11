from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.auth_models import User
from app.config import settings
from app.database import get_db
from app.security import audit, get_current_user, get_owned_consultation, require_admin
from app.services.pdf_service import exporter_pdf
from app.worker import JOBS_ACTIFS

router = APIRouter(prefix="/consultations", tags=["consultations"])
_db = Annotated[Session, Depends(get_db)]
_user = Annotated[User, Depends(get_current_user)]
_admin = Annotated[User, Depends(require_admin)]
_mutation_lock = Lock()

AUDIO_TYPES = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".flac": "audio/flac",
}


def _resume(consultation: models.Consultation) -> dict:
    rapport = consultation.rapport
    return {
        "id": consultation.id,
        "case_id": consultation.case_id,
        "patient": consultation.patient,
        "date_consultation": consultation.date_consultation,
        "statut": consultation.statut,
        "job": schemas.Job.from_consultation(consultation),
        "has_rapport": rapport is not None,
        "valide": bool(rapport and rapport.valide),
        "created_at": consultation.created_at,
    }


def _audio_path(consultation: models.Consultation) -> Path | None:
    if consultation.audio_path:
        path = Path(consultation.audio_path)
        if path.is_file():
            return path
    return None


def _detail(consultation: models.Consultation) -> dict:
    return {
        **_resume(consultation),
        "transcription": consultation.transcription_brute,
        "rapport": consultation.rapport,
        "audio_disponible": _audio_path(consultation) is not None,
    }


def _inactif(consultation: models.Consultation):
    if consultation.job_status in JOBS_ACTIFS:
        raise HTTPException(409, "Un traitement est déjà en cours")


def _marquer_en_file(consultation: models.Consultation):
    consultation.statut = "en_file"
    consultation.job_status = "queued"
    consultation.job_step = None
    consultation.job_progress = 0
    consultation.job_error = None


def _journaliser(db: Session, user: User, action: str, consultation_id: int, request: Request):
    audit(db, user, action, "consultation", consultation_id, request=request)


@router.get("", response_model=list[schemas.ConsultationSummary])
def lister(db: _db, user: _user, statut: schemas.Statut | None = None, q: str | None = None):
    requete = select(models.Consultation).options(
        joinedload(models.Consultation.patient), joinedload(models.Consultation.rapport)
    )
    if user.role != "admin":
        requete = requete.where(models.Consultation.owner_id == user.id)
    if statut:
        requete = requete.where(models.Consultation.statut == statut)
    if q and q.strip():
        sqlite = db.get_bind().dialect.name == "sqlite"
        normaliser = func.casefold if sqlite else func.lower
        terme = q.strip().casefold() if sqlite else q.strip().lower()
        nom = normaliser(models.Patient.nom)
        prenom = normaliser(func.coalesce(models.Patient.prenom, ""))
        requete = requete.join(models.Consultation.patient).where(or_(
            (nom + " " + prenom).contains(terme, autoescape=True),
            (prenom + " " + nom).contains(terme, autoescape=True),
            normaliser(func.coalesce(models.Consultation.case_id, "")).contains(terme, autoescape=True),
        ))
    requete = requete.order_by(models.Consultation.date_consultation.desc(), models.Consultation.id.desc())
    return [_resume(consultation) for consultation in db.scalars(requete)]


def _date_consultation(valeur: str | None) -> datetime:
    if not valeur:
        return datetime.utcnow()
    try:
        date = datetime.fromisoformat(valeur.replace("Z", "+00:00"))
        return date.astimezone(timezone.utc).replace(tzinfo=None) if date.tzinfo else date
    except (ValueError, OverflowError):
        raise HTTPException(422, "La date de consultation doit être au format ISO") from None


def _enregistrer_audio(audio: UploadFile, destination: Path, max_bytes: int):
    if audio.size is not None and audio.size > max_bytes:
        raise HTTPException(413, "Le fichier audio dépasse la taille maximale autorisée")
    total = 0
    with destination.open("xb") as fichier:
        while bloc := audio.file.read(1024 * 1024):
            total += len(bloc)
            if total > max_bytes:
                raise HTTPException(413, "Le fichier audio dépasse la taille maximale autorisée")
            fichier.write(bloc)
    if not total:
        raise HTTPException(422, "Le fichier audio est vide")


@router.post("", response_model=schemas.ConsultationDetail, status_code=201)
def creer(
    request: Request,
    db: _db,
    user: _user,
    patient_nom: Annotated[str, Form()],
    audio: Annotated[UploadFile, File()],
    patient_prenom: Annotated[str, Form()] = "",
    patient_date_naissance: Annotated[str, Form()] = "",
    date_consultation: Annotated[str | None, Form()] = None,
    auto_generer: bool = False,
):
    nom = patient_nom.strip()
    if not nom:
        raise HTTPException(422, "Le nom du patient est obligatoire")
    date = _date_consultation(date_consultation)
    extension = Path(audio.filename or "").suffix.lower()
    if extension not in AUDIO_TYPES:
        raise HTTPException(415, "Format audio non pris en charge")

    dossier = Path(settings.UPLOAD_DIR).resolve()
    dossier.mkdir(parents=True, exist_ok=True)
    destination = dossier / f"{uuid4().hex}{extension}"
    try:
        _enregistrer_audio(audio, destination, settings.MAX_UPLOAD_MB * 1024 * 1024)
        consultation = models.Consultation(
            patient=models.Patient(
                nom=nom,
                prenom=patient_prenom.strip(),
                date_naissance=patient_date_naissance.strip(),
                owner_id=user.id,
            ),
            owner_id=user.id,
            date_consultation=date,
            audio_path=str(destination),
        )
        db.add(consultation)
        db.flush()
        consultation_id = consultation.id
        if auto_generer:
            _marquer_en_file(consultation)
        audit(
            db, user, "consultation_created", "consultation", consultation_id,
            detail="Génération demandée à la création" if auto_generer else None,
            request=request,
        )
    except Exception:
        db.rollback()
        destination.unlink(missing_ok=True)
        raise

    detail = _detail(consultation)
    if auto_generer:
        request.app.state.worker.submit(consultation_id)
    return detail


@router.get("/{consultation_id}", response_model=schemas.ConsultationDetail)
def obtenir(consultation_id: int, db: _db, user: _user):
    return _detail(get_owned_consultation(consultation_id, user, db))


@router.get("/{consultation_id}/audio", response_class=FileResponse)
def lire_audio(consultation_id: int, request: Request, db: _db, user: _user):
    consultation = get_owned_consultation(consultation_id, user, db)
    audio = _audio_path(consultation)
    if audio is None:
        raise HTTPException(404, "Fichier audio introuvable")
    _journaliser(db, user, "consultation_audio_accessed", consultation_id, request)
    return FileResponse(
        audio,
        media_type=AUDIO_TYPES.get(audio.suffix.lower(), "application/octet-stream"),
        headers={"Cache-Control": "no-store"},
    )


@router.post("/{consultation_id}/generer", response_model=schemas.Job, status_code=202)
def generer(consultation_id: int, request: Request, db: _db, user: _user, force: bool = False):
    with _mutation_lock:
        consultation = get_owned_consultation(consultation_id, user, db)
        _inactif(consultation)
        rapport = consultation.rapport
        if rapport and rapport.valide:
            raise HTTPException(409, "Le rapport est déjà validé")
        if rapport and rapport.source == "medecin" and not force:
            raise HTTPException(409, "La génération remplacerait le rapport modifié par le médecin")
        _marquer_en_file(consultation)
        job = schemas.Job.from_consultation(consultation)
        _journaliser(db, user, "consultation_generation_requested", consultation_id, request)
        request.app.state.worker.submit(consultation_id)
    return job


@router.get("/{consultation_id}/job", response_model=schemas.Job)
def suivre(consultation_id: int, db: _db, user: _user):
    return schemas.Job.from_consultation(get_owned_consultation(consultation_id, user, db))


@router.put("/{consultation_id}/rapport", response_model=schemas.Rapport)
def enregistrer_rapport(
    consultation_id: int, champs: schemas.RapportFields, request: Request, db: _db, user: _user,
):
    with _mutation_lock:
        consultation = get_owned_consultation(consultation_id, user, db)
        _inactif(consultation)
        rapport = consultation.rapport
        if rapport and rapport.valide:
            raise HTTPException(409, "Le rapport est déjà validé")
        if rapport is None:
            consultation.rapport = rapport = models.Rapport()
        for champ, contenu in champs.model_dump().items():
            setattr(rapport, champ, contenu)
        rapport.source = "medecin"
        rapport.updated_at = datetime.utcnow()
        consultation.statut = "rapport_genere"
        if consultation.job_status == "failed":
            # A manual report supersedes the failed generation attempt.
            consultation.job_status, consultation.job_step = "idle", None
            consultation.job_progress, consultation.job_error = 0, None
        _journaliser(db, user, "consultation_report_saved", consultation_id, request)
        return schemas.Rapport.model_validate(rapport)


@router.post("/{consultation_id}/valider", response_model=schemas.Rapport)
def valider(consultation_id: int, request: Request, db: _db, user: _user):
    with _mutation_lock:
        consultation = get_owned_consultation(consultation_id, user, db)
        _inactif(consultation)
        rapport = consultation.rapport
        if rapport is None:
            raise HTTPException(409, "Aucun rapport à valider")
        if not rapport.valide:
            rapport.valide = True
            rapport.approved_at = datetime.utcnow()
            rapport.approved_by = user
            consultation.statut = "valide"
        _journaliser(db, user, "consultation_approved", consultation_id, request)
        return schemas.Rapport.model_validate(rapport)


@router.post("/{consultation_id}/rouvrir", response_model=schemas.Rapport)
def rouvrir(consultation_id: int, request: Request, db: _db, user: _admin):
    with _mutation_lock:
        consultation = get_owned_consultation(consultation_id, user, db)
        _inactif(consultation)
        rapport = consultation.rapport
        if rapport is None:
            raise HTTPException(409, "Aucun rapport à rouvrir")
        if rapport.valide:
            rapport.valide = False
            rapport.approved_at = None
            rapport.approved_by = None
            consultation.statut = "rapport_genere"
        _journaliser(db, user, "consultation_reopened", consultation_id, request)
        return schemas.Rapport.model_validate(rapport)


@router.get("/{consultation_id}/pdf", response_class=Response, responses={
    200: {"content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}}},
})
def pdf(consultation_id: int, request: Request, db: _db, user: _user):
    with _mutation_lock:
        consultation = get_owned_consultation(consultation_id, user, db)
        rapport = consultation.rapport
        if not rapport or not rapport.valide:
            raise HTTPException(409, "Le rapport doit être validé")
        contenu = exporter_pdf(rapport, consultation)
        _journaliser(db, user, "consultation_pdf_exported", consultation_id, request)
    return Response(contenu, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="rapport_{consultation_id}.pdf"',
        "Cache-Control": "no-store",
    })


@router.delete("/{consultation_id}", status_code=204)
def supprimer(consultation_id: int, request: Request, db: _db, user: _user):
    with _mutation_lock:
        consultation = get_owned_consultation(consultation_id, user, db)
        _inactif(consultation)
        patient = consultation.patient
        dossier = Path(settings.UPLOAD_DIR).resolve()
        fichiers_deplaces = {}
        try:
            for fichier in (consultation.audio_path, consultation.audio_normalise):
                if fichier:
                    path = Path(fichier).resolve()
                    if path.is_relative_to(dossier) and path.is_file():
                        temporaire = dossier / f".suppression-{uuid4().hex}"
                        try:
                            path.rename(temporaire)
                        except OSError:
                            raise HTTPException(409, "Impossible de supprimer le fichier audio") from None
                        fichiers_deplaces[path] = temporaire
            db.delete(consultation)
            db.flush()
            autre_consultation = db.scalar(
                select(models.Consultation.id).where(models.Consultation.patient_id == patient.id).limit(1)
            )
            if autre_consultation is None:
                db.delete(patient)
            _journaliser(db, user, "consultation_deleted", consultation_id, request)
        except Exception:
            db.rollback()
            for path, temporaire in fichiers_deplaces.items():
                temporaire.rename(path)
            raise
        for temporaire in fichiers_deplaces.values():
            temporaire.unlink(missing_ok=True)
    return Response(status_code=204)
