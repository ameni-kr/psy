from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Statut = Literal[
    "en_attente", "en_file", "normalisation", "transcription", "generation",
    "rapport_genere", "valide", "echec",
]


class Job(BaseModel):
    status: Literal["idle", "queued", "processing", "done", "failed"]
    step: Literal["normalisation", "transcription", "generation"] | None
    progress: int = Field(ge=0, le=100)
    error: str | None

    @classmethod
    def from_consultation(cls, consultation):
        return cls(
            status=consultation.job_status,
            step=consultation.job_step,
            progress=consultation.job_progress,
            error=consultation.job_error,
        )


class Patient(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nom: str
    prenom: str | None
    date_naissance: str | None


class RapportFields(BaseModel):
    motif: str
    symptomes: str
    etat_emotionnel: str
    evaluation: str
    prescription: str
    plan_suivi: str


class Approbateur(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str


class Rapport(RapportFields):
    model_config = ConfigDict(from_attributes=True)

    valide: bool
    source: Literal["llm", "medecin", "seed"]
    updated_at: datetime
    approved_at: datetime | None
    approved_by: Approbateur | None


class ConsultationSummary(BaseModel):
    id: int
    case_id: str | None
    patient: Patient
    date_consultation: datetime
    statut: Statut
    job: Job
    has_rapport: bool
    valide: bool
    created_at: datetime


class ConsultationDetail(ConsultationSummary):
    transcription: str | None
    rapport: Rapport | None
    audio_disponible: bool


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    ollama: bool
    model: str
    whisper_model: str
