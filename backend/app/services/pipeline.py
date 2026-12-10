from pathlib import Path
from sqlalchemy.orm import Session
from app import models
from app.services.audio_service import normaliser_pour_whisper
from app.services.whisper_service import transcrire
from app.services.llm_service import generer_rapport

def executer_pipeline(consultation: models.Consultation, db: Session):
    # 1. Normalisation audio
    audio_norm = normaliser_pour_whisper(consultation.audio_path)
    consultation.audio_normalise = audio_norm
    consultation.statut = "normalise"
    db.commit()

    # 2. Whisper
    transcription = transcrire(audio_norm)
    consultation.transcription_brute = transcription
    consultation.statut = "transcrit"
    db.commit()

    # 3. LLM
    rapport_struct = generer_rapport(transcription)
    if rapport_struct is None:
        consultation.statut = "echec_llm"
        db.commit()
        return None

    rapport = models.Rapport(
        consultation_id=consultation.id,
        source="llm",
        **rapport_struct.model_dump(),
    )
    db.add(rapport)
    consultation.statut = "rapport_genere"
    db.commit()
    db.refresh(rapport)
    return rapport