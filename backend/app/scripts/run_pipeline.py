"""Exécute le pipeline (FFmpeg -> Whisper -> Ollama) en ligne de commande, sans passer par l'API.

Exemples (depuis backend/) :
    python -m app.scripts.run_pipeline                 # toutes les consultations "en_attente"
    python -m app.scripts.run_pipeline --ids 3 4
    python -m app.scripts.run_pipeline --cases 001,002 # consultations importées du dataset
"""
import argparse
import inspect
import sys
import time

from app import auth_models, models  # noqa: F401 — auth_models enregistre User (relations)
from app.database import SessionLocal
from app.services import pipeline as pipeline_service


def run_one(consultation_id: int) -> str:
    """Lance le pipeline pour une consultation (synchrone) et renvoie son statut final."""
    fn = next((getattr(pipeline_service, n) for n in
               ("run_pipeline", "traiter_consultation", "process_consultation", "executer_pipeline")
               if hasattr(pipeline_service, n)), None)
    if fn is None:
        raise RuntimeError("Aucune fonction de pipeline trouvée dans app.services.pipeline")

    params = list(inspect.signature(fn).parameters)
    db = SessionLocal()
    try:
        if params and params[0] in ("consultation_id", "cid", "id"):
            if len(params) > 1 and params[1] == "db":
                fn(consultation_id, db)
            else:
                fn(consultation_id)  # la fonction gère sa propre session
        else:
            fn(db.get(models.Consultation, consultation_id), db)
        db.expire_all()
        c = db.get(models.Consultation, consultation_id)
        return c.statut if c else "supprimée"
    finally:
        db.close()


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Exécute le pipeline de traitement hors API.")
    parser.add_argument("--ids", nargs="*", type=int, help="Identifiants de consultations")
    parser.add_argument("--cases", help="case_id du dataset, ex. 001,002")
    parser.add_argument("--statut", default="en_attente", help="Statut à traiter si ni --ids ni --cases (défaut : en_attente)")
    args = parser.parse_args(argv)

    db = SessionLocal()
    try:
        q = db.query(models.Consultation)
        if args.ids:
            q = q.filter(models.Consultation.id.in_(args.ids))
        elif args.cases:
            cases = [c.strip().zfill(3) for c in args.cases.split(",") if c.strip()]
            q = q.filter(models.Consultation.case_id.in_(cases))
        else:
            q = q.filter(models.Consultation.statut == args.statut)
        ids = [c.id for c in q.order_by(models.Consultation.id).all()]
    finally:
        db.close()

    if not ids:
        print("Aucune consultation à traiter.")
        return 0
    failures = 0
    for cid in ids:
        t0 = time.perf_counter()
        print(f"-> Consultation #{cid} ...", flush=True)
        try:
            statut = run_one(cid)
        except Exception as e:  # noqa: BLE001 — on continue avec les suivantes
            statut = f"erreur : {e}"
        if statut not in ("rapport_genere", "valide"):
            failures += 1
        print(f"   statut : {statut} ({time.perf_counter() - t0:.0f} s)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
