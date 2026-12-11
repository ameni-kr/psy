from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), index=True)
    nom = Column(String, nullable=False)
    prenom = Column(String, default="")
    date_naissance = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    consultations = relationship("Consultation", back_populates="patient")


class Consultation(Base):
    __tablename__ = "consultations"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), index=True)
    case_id = Column(String, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False)
    date_consultation = Column(DateTime, default=datetime.utcnow, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    audio_path = Column(String)
    audio_normalise = Column(String)
    transcription_brute = Column(Text)
    statut = Column(String, default="en_attente", nullable=False)
    job_status = Column(String, default="idle", nullable=False)
    job_step = Column(String)
    job_progress = Column(Integer, default=0, nullable=False)
    job_error = Column(Text)

    patient = relationship("Patient", back_populates="consultations")
    rapport = relationship(
        "Rapport", back_populates="consultation", uselist=False, cascade="all, delete-orphan"
    )


class Rapport(Base):
    __tablename__ = "rapports"

    id = Column(Integer, primary_key=True)
    consultation_id = Column(Integer, ForeignKey("consultations.id"), unique=True, nullable=False)
    motif = Column(Text, default="")
    symptomes = Column(Text, default="")
    etat_emotionnel = Column(Text, default="")
    evaluation = Column(Text, default="")
    prescription = Column(Text, default="")
    plan_suivi = Column(Text, default="")
    valide = Column(Boolean, default=False, nullable=False)
    source = Column(String, default="llm", nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    approved_at = Column(DateTime)
    approved_by_id = Column(Integer, ForeignKey("users.id"))

    consultation = relationship("Consultation", back_populates="rapport")
    approved_by = relationship("User")


# Register User/AuditLog so string relationships resolve when models is imported alone.
from app import auth_models  # noqa: E402,F401
