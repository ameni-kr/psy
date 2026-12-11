from functools import lru_cache

from app.config import settings


@lru_cache(maxsize=1)
def get_model():
    from faster_whisper import WhisperModel

    return WhisperModel(
        settings.WHISPER_MODEL,
        device=settings.WHISPER_DEVICE,
        compute_type=settings.WHISPER_COMPUTE_TYPE,
    )


def transcrire(chemin_wav: str) -> str:
    segments, _ = get_model().transcribe(chemin_wav, language=None, vad_filter=True)
    return " ".join(segment.text.strip() for segment in segments).strip()
