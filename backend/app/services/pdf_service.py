"""Génération des rapports PDF."""
# backend/app/services/pdf_service.py
from fpdf import FPDF
from pathlib import Path

def exporter_pdf(rapport, consultation, chemin_sortie: str):
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, "Compte rendu de consultation psychiatrique",
             ln=True, align="C")
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 8, f"Patient ID : {consultation.patient_id}  |  "
                   f"Date : {consultation.date_consultation.strftime('%d/%m/%Y')}",
             ln=True)
    pdf.ln(4)
    sections = [
        ("Motif", rapport.motif),
        ("Symptômes", rapport.symptomes),
        ("État émotionnel", rapport.etat_emotionnel),
        ("Évaluation", rapport.evaluation),
        ("Prescription", rapport.prescription),
        ("Plan de suivi", rapport.plan_suivi),
    ]
    for titre, contenu in sections:
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, titre, ln=True)
        pdf.set_font("Helvetica", "", 11)
        pdf.multi_cell(0, 6, contenu or "Non mentionné")
        pdf.ln(2)
    pdf.output(chemin_sortie)
    return chemin_sortie