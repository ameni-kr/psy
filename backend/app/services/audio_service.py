"""Normalisation des fichiers audio pour Whisper."""

import shutil
import subprocess
from pathlib import Path
from tempfile import NamedTemporaryFile


class AudioError(RuntimeError):
    pass


def normaliser_pour_whisper(chemin_entree: str) -> str:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise AudioError("FFmpeg est introuvable. Installez-le et ajoutez-le au PATH.")

    with NamedTemporaryFile(prefix="psy-", suffix=".wav", delete=False) as temporary:
        sortie = Path(temporary.name)
    try:
        subprocess.run(
            [
                ffmpeg, "-nostdin", "-y", "-i", chemin_entree, "-vn",
                "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le",
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", str(sortie),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except (OSError, subprocess.CalledProcessError):
        sortie.unlink(missing_ok=True)
        raise AudioError("Impossible de normaliser le fichier audio.") from None
    return str(sortie)
