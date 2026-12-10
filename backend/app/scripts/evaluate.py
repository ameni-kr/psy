"""Évaluation du pipeline."""
import json
from pathlib import Path
from jiwer import wer
from app.database import SessionLocal
from app import models

DATASET = Path(__file__).resolve().parents[3] / "dataset"

def evaluer():
    db = SessionLocal()
    try:
        consultations = db.query(models.Consultation).all()
        wer_scores = []
        for c in consultations:
            cid = str(c.id).zfill(3)
            ref_path = DATASET / "transcriptions" / f"{cid}.txt"
            if not ref_path.exists() or not c.transcription_brute:
                continue
            reference = ref_path.read_text(encoding="utf-8").strip()
            score = wer(reference, c.transcription_brute)
            wer_scores.append(score)
            print(f"#{cid}  WER = {score:.2%}")

        if wer_scores:
            print(f"\nWER moyen : {sum(wer_scores)/len(wer_scores):.2%}")
    finally:
        db.close()

if __name__ == "__main__":
    evaluer()