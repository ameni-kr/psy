"""Utilitaires partagés pour lire le jeu de données fictif (dataset/)."""
import csv
import json
import os
from pathlib import Path

DATASET = Path(os.environ.get("DATASET_DIR") or Path(__file__).resolve().parents[3] / "dataset")
REPO_ROOT = DATASET.parent
FIELDS = ("motif", "symptomes", "etat_emotionnel", "evaluation", "prescription", "plan_suivi")
NON_MENTIONNE = "Non mentionné"

LANG_LABELS = {"fr": "Français", "tn": "Tunisien/Français"}


def case_id(value) -> str:
    return str(value).strip().zfill(3)


def _languages_from_dialogues() -> dict[str, str]:
    """Langue de chaque dialogue d'après dialogues*.json (fallback si metadata.csv n'a pas la colonne)."""
    langs: dict[str, str] = {}
    for f in sorted(REPO_ROOT.glob("dialogues*.json")):
        try:
            for d in json.loads(f.read_text(encoding="utf-8")):
                langs[case_id(d["id"])] = d.get("langue") or "fr"
        except (OSError, ValueError, KeyError, TypeError):
            continue
    return langs


def load_metadata() -> list[dict]:
    """Lignes de metadata.csv, normalisées : case_id, langue, patient_nom, ... (+ colonnes d'origine)."""
    path = DATASET / "metadata.csv"
    if not path.exists():
        raise SystemExit(f"Fichier introuvable : {path}")
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = [r for r in csv.DictReader(f) if (r.get("id") or "").strip()]
    fallback = _languages_from_dialogues()
    out = []
    for r in rows:
        cid = case_id(r["id"])
        row = {k: (v or "").strip() for k, v in r.items() if k}
        row["case_id"] = cid
        row["langue"] = row.get("langue") or fallback.get(cid, "fr")
        out.append(row)
    return out


def audio_path(cid: str) -> Path:
    return DATASET / "audio" / f"{cid}.wav"


def reference_transcript(cid: str) -> str | None:
    p = DATASET / "transcriptions" / f"{cid}.txt"
    return p.read_text(encoding="utf-8").strip() if p.exists() else None


def _as_text(value) -> str:
    if value is None:
        return NON_MENTIONNE
    if isinstance(value, list):
        items = [str(v).strip() for v in value if str(v).strip()]
        return "; ".join(items) if items else NON_MENTIONNE
    text = str(value).strip()
    return text or NON_MENTIONNE


def reference_report(cid: str) -> dict | None:
    """Rapport de référence converti vers les 6 champs de l'application.

    Le jeu de données utilise `motif_consultation` et des listes ; `antecedents`
    n'existe pas dans l'application et est ignoré.
    """
    p = DATASET / "rapports" / f"{cid}.json"
    if not p.exists():
        return None
    data = json.loads(p.read_text(encoding="utf-8"))
    data.setdefault("motif", data.get("motif_consultation"))
    return {field: _as_text(data.get(field)) for field in FIELDS}
