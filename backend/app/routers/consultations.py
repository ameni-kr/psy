from fastapi.responses import FileResponse
from app.services.pdf_service import exporter_pdf
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app import models
from app.services.pipeline import executer_pipeline

router = APIRouter(prefix="/consultations", tags=["consultations"])

@router.post("/{consultation_id}/generer")
def generer(consultation_id: int, db: Session = Depends(get_db)):
    consultation = db.get(models.Consultation, consultation_id)
    if not consultation:
        raise HTTPException(404, "Consultation introuvable")
    rapport = executer_pipeline(consultation, db)
    if not rapport:
        raise HTTPException(422, "Le LLM n'a pas produit de rapport valide")
    return {
        "consultation_id": consultation.id,
        "statut": consultation.statut,
        "rapport": {k: getattr(rapport, k) for k in
                    ["motif","symptomes","etat_emotionnel",
                     "evaluation","prescription","plan_suivi"]},
    }

@router.get("/")
def lister(db: Session = Depends(get_db)):
    return [
        {"id": c.id, "patient_id": c.patient_id, "statut": c.statut,
         "audio_path": c.audio_path, "date": c.date_consultation}
        for c in db.query(models.Consultation).all()
    ]




@router.get("/{consultation_id}/pdf")
def pdf(consultation_id: int, db: Session = Depends(get_db)):
    c = db.get(models.Consultation, consultation_id)
    if not c or not c.rapport:
        raise HTTPException(404, "Rapport introuvable")
    sortie = Path(f"data/rapport_{consultation_id}.pdf")
    exporter_pdf(c.rapport, c, str(sortie))
    return FileResponse(str(sortie), media_type="application/pdf",
                        filename=f"rapport_{consultation_id}.pdf")