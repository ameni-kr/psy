from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class Patient(Base):
    __tablename__ = "patients"
    id = Column(Integer, primary_key=True)
    nom = Column(String, nullable=False)
    prenom = Column(String, default="")
    date_naissance = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    consultations = relationship("Consultation", back_populates="patient")

class Consultation(Base):
    __tablename__ = "consultations"
    id = Column(Integer, primary_key=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False)
    date_consultation = Column(DateTime, default=datetime.utcnow)
    audio_path = Column(String)
    audio_normalise = Column(String)      # sortie ffmpeg
    transcription_brute = Column(Text)
    statut = Column(String, default="en_attente")
    # en_attente | normalise | transcrit | rapport_genere | valide
    patient = relationship("Patient", back_populates="consultations")
    rapport = relationship("Rapport", back_populates="consultation", uselist=False)

class Rapport(Base):
    __tablename__ = "rapports"
    id = Column(Integer, primary_key=True)
    consultation_id = Column(Integer, ForeignKey("consultations.id"), unique=True)
    motif = Column(Text, default="")
    symptomes = Column(Text, default="")
    etat_emotionnel = Column(Text, default="")
    evaluation = Column(Text, default="")
    prescription = Column(Text, default="")
    plan_suivi = Column(Text, default="")
    valide = Column(Integer, default=0)   # booléen
    source = Column(String, default="llm") # llm | medecin | seed
    consultation = relationship("Consultation", back_populates="rapport")