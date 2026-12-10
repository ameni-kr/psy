# backend/app/services/whisper_service.py
from functools import lru_cache
from faster_whisper import WhisperModel
from app.config import settings

@lru_cache(maxsize=1)
def get_model():
    return WhisperModel(
        settings.WHISPER_MODEL,
        device=settings.WHISPER_DEVICE,
        compute_type="int8" if settings.WHISPER_DEVICE == "cpu" else "float16",
    )

def transcrire(chemin_wav: str) -> str:
    segments, _ = get_model().transcribe(
        chemin_wav,
        language="fr",
        beam_size=5,
        vad_filter=True,                # supprime les silences
        initial_prompt=(
            "Transcription d'une consultation psychiatrique en français et en  (TUN). "
            "Le patient parle de ses symptômes, le médecin pose des questions."
        ),
    )
    return " ".join(seg.text.strip() for seg in segments)