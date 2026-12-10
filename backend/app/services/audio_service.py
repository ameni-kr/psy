"""Traitement et normalisation des fichiers audio."""
# backend/app/services/audio_service.py
import subprocess
import uuid
from pathlib import Path
from app.config import settings

UPLOAD_DIR = Path(settings.UPLOAD_DIR)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def normaliser_pour_whisper(chemin_entree: str) -> str:
    """Convertit n'importe quel audio en WAV 16 kHz mono PCM16."""
    chemin_sortie = UPLOAD_DIR / f"norm_{uuid.uuid4().hex}.wav"
    subprocess.run(
        [
            "ffmpeg", "-y",
            "-i", str(chemin_entree),
            "-ar", "16000",
            "-ac", "1",
            "-c:a", "pcm_s16le",
            "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
            str(chemin_sortie),
        ],
        check=True,
        capture_output=True,
    )
    return str(chemin_sortie)