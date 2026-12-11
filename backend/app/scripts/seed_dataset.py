"""Importe le jeu de données FICTIF (dataset/) comme consultations de démonstration.

Ne supprime JAMAIS les données réelles : seules les consultations importées
(case_id non nul) sont concernées par --reset.

Exemples (depuis backend/) :
    python -m app.scripts.seed_dataset --owner-email admin@example.com
    python -m app.scripts.seed_dataset --owner-email admin@example.com --reset --with-reports
"""
import argparse
import shutil
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

from app import auth_models, models
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.scripts._dataset import DATASET, audio_path, load_metadata, reference_report


def _set(obj, **values):
    """Affecte uniquement les attributs existants (tolère les évolutions du modèle)."""
    for key, value in values.items():
        if hasattr(type(obj), key):
            setattr(obj, key, value)


def _delete_seeded(db) -> int:
    seeded = db.query(models.Consultation).filter(models.Consultation.case_id.isnot(None)).all()
    patient_ids = {c.patient_id for c in seeded}
    for c in seeded:
        for p in (c.audio_path, getattr(c, "audio_normalise", None)):
            if p and DATASET not in Path(p).resolve().parents:  # ne jamais toucher dataset/
                Path(p).unlink(missing_ok=True)
        if c.rapport is not None:
            db.delete(c.rapport)
        db.delete(c)
    db.flush()
    for pid in patient_ids:
        if not db.query(models.Consultation).filter(models.Consultation.patient_id == pid).count():
            patient = db.get(models.Patient, pid)
            if patient is not None:
                db.delete(patient)
    db.commit()
    return len(seeded)


def seed(owner_email: str, reset: bool = False, with_reports: bool = False) -> int:
    Base.metadata.create_all(bind=engine)
    rows = load_metadata()
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)

    db = SessionLocal()
    try:
        owner = db.query(auth_models.User).filter(auth_models.User.email == owner_email.strip().lower()).first()
        if owner is None:
            owner = db.query(auth_models.User).filter(auth_models.User.email == owner_email.strip()).first()
        if owner is None:
            print(f"Utilisateur introuvable : {owner_email}. Créez-le d'abord :\n"
                  f'  python -m app.scripts.create_user --email {owner_email} --password "..." --name "Dr X" --role admin')
            return 2

        if reset:
            print(f"--reset : {_delete_seeded(db)} consultation(s) de démonstration supprimée(s).")

        created = skipped = 0
        for row in rows:
            cid = row["case_id"]
            src = audio_path(cid)
            if not src.exists():
                print(f"[!] {cid} : audio manquant ({src}), ignoré.")
                skipped += 1
                continue
            exists = db.query(models.Consultation).filter(
                models.Consultation.case_id == cid, models.Consultation.owner_id == owner.id
            ).first()
            if exists:
                print(f"[=] {cid} : déjà importé (consultation #{exists.id}), ignoré. Utilisez --reset pour réimporter.")
                skipped += 1
                continue

            # Copie de l'audio : la suppression d'une consultation ne doit jamais effacer dataset/.
            dest = upload_dir / f"seed_{cid}_{uuid.uuid4().hex[:8]}{src.suffix}"
            shutil.copy2(src, dest)

            patient = models.Patient(
                nom=row.get("patient_nom") or f"Patient {row.get('code_patient') or cid}",
                prenom=row.get("patient_prenom") or "",
                date_naissance=row.get("date_naissance") or "",
            )
            _set(patient, owner_id=owner.id)
            db.add(patient)
            db.flush()

            consultation = models.Consultation(patient_id=patient.id, audio_path=str(dest), statut="en_attente")
            _set(consultation, case_id=cid, owner_id=owner.id, job_status="idle", job_progress=0)
            db.add(consultation)
            db.flush()

            if with_reports and (ref := reference_report(cid)):
                rapport = models.Rapport(consultation_id=consultation.id, source="seed", valide=False, **ref)
                _set(rapport, updated_at=datetime.now(timezone.utc))
                db.add(rapport)
                consultation.statut = "rapport_genere"
            created += 1
            print(f"[+] {cid} : consultation #{consultation.id} ({row.get('langue')})")

        db.commit()
        print(f"Terminé : {created} consultation(s) créée(s), {skipped} ignorée(s), propriétaire {owner.email}.")
        return 0
    finally:
        db.close()


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Importe le jeu de données fictif comme consultations de démonstration.")
    parser.add_argument("--owner-email", required=True, help="E-mail de l'utilisateur propriétaire des consultations")
    parser.add_argument("--reset", action="store_true",
                        help="Supprime d'abord les consultations importées précédemment (case_id non nul) uniquement")
    parser.add_argument("--with-reports", action="store_true",
                        help="Importe aussi les rapports de référence (source=seed, non validés)")
    args = parser.parse_args(argv)
    return seed(args.owner_email, reset=args.reset, with_reports=args.with_reports)


if __name__ == "__main__":
    sys.exit(main())
