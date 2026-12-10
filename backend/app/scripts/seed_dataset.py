"""Chargement des données du jeu de données."""
import csv
from pathlib import Path
from app.database import SessionLocal, Base, engine
from app import models

DATASET = Path(__file__).resolve().parents[3] / "dataset"
METADATA = DATASET / "metadata.csv"

def seed():
    Base.metadata.create_all(bind=engine)
    with open(METADATA, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise ValueError(f"Aucune ligne dans le fichier de métadonnées : {METADATA}")

    db = SessionLocal()
    try:
        # Réinitialisation pour idempotence
        db.query(models.Rapport).delete()
        db.query(models.Consultation).delete()
        db.query(models.Patient).delete()
        db.commit()

        for i, row in enumerate(rows, start=1):
            cid = row.get("id", str(i)).zfill(3)
            audio = DATASET / "audio" / f"{cid}.wav"
            if not audio.exists():
                print(f"⚠️  Audio manquant : {audio}")
                continue

            patient = models.Patient(
                nom=row.get("patient_nom") or f"Patient_{cid}",
                prenom=row.get("patient_prenom", ""),
                date_naissance=row.get("date_naissance", ""),
            )
            db.add(patient); db.flush()

            db.add(models.Consultation(
                patient_id=patient.id,
                audio_path=str(audio),
                statut="en_attente",
            ))

        db.commit()
        print(f"✅ Seed : {db.query(models.Consultation).count()} consultations insérées.")
    finally:
        db.close()

if __name__ == "__main__":
    seed()