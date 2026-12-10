"""Exécution du pipeline de traitement."""
from app.database import SessionLocal
from app import models
from app.services.pipeline import executer_pipeline

def run_all():
    db = SessionLocal()
    try:
        consultations = db.query(models.Consultation).filter(
            models.Consultation.statut == "en_attente"
        ).all()
        for c in consultations:
            print(f"→ Consultation {c.id} ({c.audio_path})")
            executer_pipeline(c, db)
            print(f"  statut : {c.statut}")
    finally:
        db.close()

if __name__ == "__main__":
    run_all()