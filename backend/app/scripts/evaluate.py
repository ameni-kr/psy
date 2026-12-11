"""Évalue le pipeline sur le jeu de données fictif, en appariant par case_id.

- Transcription : WER / CER (jiwer) contre dataset/transcriptions/<case>.txt
- Rapport : F1 de recouvrement de tokens par champ contre dataset/rapports/<case>.json
  + accord sur "Non mentionné" (les deux le disent, ou aucun des deux)
- Résultats séparés par langue (fr = français, tn = mélange tunisien/français)

Exemples (depuis backend/) :
    python -m app.scripts.evaluate
    python -m app.scripts.evaluate --cases 001,004 --run --out results.csv
"""
import argparse
import csv
import json
import re
import sys
import unicodedata
from pathlib import Path
from statistics import mean

from app import auth_models, models  # noqa: F401 — auth_models enregistre User (relations)
from app.database import SessionLocal
from app.scripts._dataset import (FIELDS, LANG_LABELS, NON_MENTIONNE, load_metadata,
                                  reference_report, reference_transcript)

SPEAKER = re.compile(r"^\s*(psychiatre|patient|patiente|médecin|medecin|mère|mere|père|pere|parent)\s*:\s*",
                     re.IGNORECASE | re.MULTILINE)


def normalize(text: str) -> str:
    text = SPEAKER.sub("", text or "")
    text = unicodedata.normalize("NFC", text).lower().replace("’", "'")
    text = re.sub(r"[^\w\s']", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def tokens(text: str) -> list[str]:
    return [t for t in re.findall(r"\w+", normalize(text)) if len(t) > 1]


def is_nm(text: str | None) -> bool:
    t = (text or "").strip().lower()
    return not t or "non mentionn" in t


def token_f1(ref: str, hyp: str) -> float:
    if is_nm(ref) and is_nm(hyp):
        return 1.0
    if is_nm(ref) or is_nm(hyp):
        return 0.0
    r, h = tokens(ref), tokens(hyp)
    if not r or not h:
        return 0.0
    common = sum(min(r.count(t), h.count(t)) for t in set(h))
    if not common:
        return 0.0
    p, rc = common / len(h), common / len(r)
    return 2 * p * rc / (p + rc)


def _latest_by_case(db, cases: list[str]) -> dict:
    rows = (db.query(models.Consultation)
            .filter(models.Consultation.case_id.in_(cases))
            .order_by(models.Consultation.id).all())
    return {c.case_id: c for c in rows}  # le plus récent l'emporte


def evaluate(cases: list[str], run: bool) -> list[dict]:
    import jiwer

    meta = {r["case_id"]: r for r in load_metadata()}
    db = SessionLocal()
    try:
        by_case = _latest_by_case(db, cases)
        if run:
            from app.scripts.run_pipeline import run_one
            todo = [c for c in cases if c in by_case and not by_case[c].transcription_brute]
            for cid in todo:
                print(f"-> Pipeline sur {cid} (consultation #{by_case[cid].id}) ...", flush=True)
                try:
                    print(f"   statut : {run_one(by_case[cid].id)}")
                except Exception as e:  # noqa: BLE001
                    print(f"   échec : {e}")
            db.expire_all()
            by_case = _latest_by_case(db, cases)

        results = []
        for cid in cases:
            c = by_case.get(cid)
            row = {"case_id": cid, "langue": meta.get(cid, {}).get("langue", "fr"),
                   "consultation_id": c.id if c else None, "statut": c.statut if c else "absent"}
            ref_t = reference_transcript(cid)
            hyp_t = c.transcription_brute if c else None
            if ref_t and hyp_t:
                r, h = normalize(ref_t), normalize(hyp_t)
                row["wer"] = round(jiwer.wer(r, h), 4) if r and h else None
                row["cer"] = round(jiwer.cer(r, h), 4) if r and h else None
            ref_r = reference_report(cid)
            rap = c.rapport if c else None
            if ref_r and rap is not None and getattr(rap, "source", None) != "seed":
                f1s, agree = [], 0
                for f in FIELDS:
                    hyp = getattr(rap, f, "") or NON_MENTIONNE
                    row[f"f1_{f}"] = round(token_f1(ref_r[f], hyp), 4)
                    f1s.append(row[f"f1_{f}"])
                    agree += is_nm(ref_r[f]) == is_nm(hyp)
                row["f1_moyen"] = round(mean(f1s), 4)
                row["accord_nm"] = round(agree / len(FIELDS), 4)
            results.append(row)
        return results
    finally:
        db.close()


def _avg(rows, key):
    vals = [r[key] for r in rows if r.get(key) is not None]
    return (mean(vals), len(vals)) if vals else (None, 0)


def _fmt(v, pct=True):
    if v is None:
        return "-"
    return f"{v:.1%}" if pct else f"{v:.2f}"


def print_summary(results: list[dict]) -> None:
    cols = ["case", "langue", "#", "statut", "WER", "CER", "F1", "Accord NM"]
    print("\nPar cas")
    print("  " + "  ".join(f"{c:<14}" if c == "statut" else f"{c:<9}" for c in cols))
    for r in results:
        vals = [r["case_id"], r["langue"], str(r["consultation_id"] or "-"), r["statut"],
                _fmt(r.get("wer")), _fmt(r.get("cer")), _fmt(r.get("f1_moyen"), False), _fmt(r.get("accord_nm"))]
        print("  " + "  ".join(f"{v:<14}" if i == 3 else f"{v:<9}" for i, v in enumerate(vals)))

    groups = {"Tous": results}
    for lang in sorted({r["langue"] for r in results}):
        groups[LANG_LABELS.get(lang, lang)] = [r for r in results if r["langue"] == lang]

    print("\nSynthèse par langue (n = cas avec la mesure)")
    print(f"  {'Groupe':<20}{'WER':>10}{'CER':>10}{'F1 rapport':>12}{'Accord NM':>11}")
    for name, rows in groups.items():
        w, nw = _avg(rows, "wer")
        c, _ = _avg(rows, "cer")
        f, nf = _avg(rows, "f1_moyen")
        a, _ = _avg(rows, "accord_nm")
        print(f"  {name:<20}{_fmt(w):>7} n={nw:<2}{_fmt(c):>7}   {_fmt(f, False):>6} n={nf:<2}{_fmt(a):>9}")

    print("\nF1 moyen par champ")
    for f in FIELDS:
        v, n = _avg(results, f"f1_{f}")
        print(f"  {f:<18}{_fmt(v, False):>6}  (n={n})")
    if not any(r.get("wer") is not None or r.get("f1_moyen") is not None for r in results):
        print("\nAucune mesure : importez le dataset (seed_dataset) puis lancez le pipeline "
              "(bouton « Générer » ou --run).")


def write_out(results: list[dict], path: str) -> None:
    out = Path(path)
    if out.suffix.lower() == ".json":
        out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        keys = list(dict.fromkeys(k for r in results for k in r))
        with open(out, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=keys)
            w.writeheader()
            w.writerows(results)
    print(f"\nRésultats écrits dans {out.resolve()}")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Évalue transcription (WER/CER) et rapports (F1 par champ) par case_id.")
    parser.add_argument("--cases", help="Liste de case_id séparés par des virgules, ex. 001,002")
    parser.add_argument("--limit", type=int, help="Nombre maximum de cas évalués")
    parser.add_argument("--run", action="store_true",
                        help="Exécute le pipeline sur les cas importés sans transcription (lent sur CPU)")
    parser.add_argument("--out", help="Fichier de sortie .csv ou .json")
    args = parser.parse_args(argv)

    cases = [r["case_id"] for r in load_metadata()]
    if args.cases:
        wanted = {c.strip().zfill(3) for c in args.cases.split(",") if c.strip()}
        cases = [c for c in cases if c in wanted] + sorted(wanted - set(cases))
    if args.limit:
        cases = cases[: args.limit]

    results = evaluate(cases, run=args.run)
    print_summary(results)
    if args.out:
        write_out(results, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
