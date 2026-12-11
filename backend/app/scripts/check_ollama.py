"""Test rapide d'Ollama : serveur joignable, modèle présent, génération d'un rapport.

Usage (depuis backend/) : python -m app.scripts.check_ollama [--no-generate]
"""
import argparse
import sys
import time

import requests

from app.config import settings

SAMPLE = ("Psychiatre : Qu'est-ce qui vous amène ? Patient : Je dors mal depuis trois semaines, "
          "je me sens triste, mais je n'ai pas d'idées suicidaires. Psychiatre : Je vous prescris "
          "25 mg de sertraline le matin, on se revoit dans deux semaines.")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Vérifie la connexion à Ollama et la génération de rapport.")
    parser.add_argument("--no-generate", action="store_true", help="Vérifie seulement le serveur et le modèle")
    args = parser.parse_args(argv)

    url, model = settings.OLLAMA_URL.rstrip("/"), settings.OLLAMA_MODEL
    try:
        tags = requests.get(f"{url}/api/tags", timeout=5).json()
    except requests.RequestException as e:
        print(f"[ECHEC] Ollama injoignable sur {url} : {e}\n        Lancez l'application Ollama ou `ollama serve`.")
        return 1
    names = {m.get("name") for m in tags.get("models", [])}
    if model not in names and f"{model}:latest" not in names:
        print(f"[ECHEC] Modèle '{model}' absent. Modèles installés : {', '.join(sorted(names)) or 'aucun'}\n"
              f"        Exécutez : ollama pull {model}")
        return 1
    print(f"[OK] Ollama {url}, modèle {model}")
    if args.no_generate:
        return 0

    from app.services.llm_service import generer_rapport

    t0 = time.perf_counter()
    rapport = generer_rapport(SAMPLE)
    if rapport is None:
        print("[ECHEC] La génération n'a pas produit de rapport valide.")
        return 1
    data = rapport.model_dump() if hasattr(rapport, "model_dump") else dict(rapport)
    for k, v in data.items():
        print(f"  {k:<16}: {v}")
    print(f"[OK] Rapport généré en {time.perf_counter() - t0:.0f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
