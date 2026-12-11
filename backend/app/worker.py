import logging
from queue import Queue
from threading import Event, Thread

from sqlalchemy import update

from app.database import SessionLocal
from app.models import Consultation
from app.services.pipeline import executer_pipeline, marquer_echec

logger = logging.getLogger(__name__)

JOBS_ACTIFS = ("queued", "processing")


class Worker:
    def __init__(self):
        self._queue: Queue[int | None] = Queue()
        self._stopping = Event()
        self._thread = Thread(target=self._run, name="consultations", daemon=True)

    def start(self):
        with SessionLocal.begin() as db:
            db.execute(
                update(Consultation)
                .where(Consultation.job_status.in_(JOBS_ACTIFS))
                .values(
                    statut="echec",
                    job_status="failed",
                    job_step=None,
                    job_error="Interrompu au redémarrage",
                )
            )
        self._thread.start()

    def submit(self, consultation_id: int):
        self._queue.put(consultation_id)

    def stop(self):
        self._stopping.set()
        self._queue.put(None)
        self._thread.join()

    def _run(self):
        while not self._stopping.is_set():
            consultation_id = self._queue.get()
            if consultation_id is None or self._stopping.is_set():
                return
            try:
                with SessionLocal() as db:
                    consultation = db.get(Consultation, consultation_id)
                    if consultation and consultation.job_status == "queued":
                        executer_pipeline(consultation, db)
            except Exception as error:
                logger.error("Échec de la tâche %s (%s).", consultation_id, type(error).__name__)
                try:
                    with SessionLocal.begin() as db:
                        consultation = db.get(Consultation, consultation_id)
                        if consultation and consultation.job_status in JOBS_ACTIFS:
                            marquer_echec(consultation, "Impossible de terminer le traitement.")
                except Exception as persistence_error:
                    logger.error(
                        "Impossible d'enregistrer l'échec de la tâche %s (%s).",
                        consultation_id, type(persistence_error).__name__,
                    )
