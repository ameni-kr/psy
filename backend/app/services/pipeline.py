import logging
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

from app import models
from app.services.audio_service import AudioError, normaliser_pour_whisper
from app.services.llm_service import generer_rapport
from app.services.whisper_service import transcrire

logger = logging.getLogger(__name__)

ERREURS = {
    "normalisation": "Impossible de normaliser le fichier audio.",
    "transcription": "Impossible de transcrire le fichier audio.",
    "generation": "Ollama n'a pas produit de rapport valide.",
}


def _etape(consultation: models.Consultation, db: Session, etape: str, progression: int):
    consultation.statut = etape
    consultation.job_status = "processing"
    consultation.job_step = etape
    consultation.job_progress = progression
    consultation.job_error = None
    db.commit()


def marquer_echec(consultation: models.Consultation, message: str):
    consultation.statut = "echec"
    consultation.job_status = "failed"
    consultation.job_step = None
    consultation.job_error = message


def executer_pipeline(consultation: models.Consultation, db: Session) -> models.Rapport | None:
    etape = "normalisation"
    consultation_id = consultation.id
    try:
        _etape(consultation, db, etape, 10)
        if not consultation.audio_path or not Path(consultation.audio_path).is_file():
            raise AudioError("Le fichier audio est introuvable.")
        audio_norm = Path(normaliser_pour_whisper(str(Path(consultation.audio_path).resolve())))

        try:
            etape = "transcription"
            _etape(consultation, db, etape, 30)
            transcription = transcrire(str(audio_norm))
        finally:
            audio_norm.unlink(missing_ok=True)

        if not transcription.strip():
            marquer_echec(consultation, "Aucune parole détectée dans le fichier audio.")
            db.commit()
            return None

        etape = "generation"
        consultation.transcription_brute = transcription
        _etape(consultation, db, etape, 70)
        rapport_genere = generer_rapport(transcription)
        if rapport_genere is None:
            raise RuntimeError(ERREURS[etape])

        rapport = consultation.rapport
        if rapport is None:
            consultation.rapport = rapport = models.Rapport()
        for champ, contenu in rapport_genere.model_dump().items():
            setattr(rapport, champ, contenu)
        rapport.source = "llm"
        rapport.updated_at = datetime.utcnow()
        consultation.statut = "rapport_genere"
        consultation.job_status = "done"
        consultation.job_step = None
        consultation.job_progress = 100
        db.commit()
        return rapport
    except Exception as error:
        logger.error(
            "Échec de l’étape %s pour la consultation %s (%s).",
            etape, consultation_id, type(error).__name__,
        )
        db.rollback()
        message = str(error) if isinstance(error, AudioError) else ERREURS[etape]
        marquer_echec(consultation, message)
        db.commit()
        return None
