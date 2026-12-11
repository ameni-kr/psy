"""Génération de comptes rendus PDF."""

import unicodedata

from fpdf import FPDF

SECTIONS = (
    ("Motif", "motif"),
    ("Symptômes", "symptomes"),
    ("État émotionnel", "etat_emotionnel"),
    ("Évaluation", "evaluation"),
    ("Prescription", "prescription"),
    ("Plan de suivi", "plan_suivi"),
)


def _texte_pdf(texte: str) -> str:
    texte = unicodedata.normalize("NFC", texte).replace("\t", "    ")
    texte = "".join(car for car in texte if car == "\n" or car.isprintable())
    return texte.encode("cp1252", errors="replace").decode("cp1252")


def exporter_pdf(rapport, consultation) -> bytes:
    pdf = FPDF()
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_title("Compte rendu de consultation psychiatrique")
    pdf.set_margins(20, 18, 20)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()
    pdf.set_text_color(28, 46, 68)
    pdf.set_font("Helvetica", "B", 16)
    pdf.multi_cell(0, 8, "Compte rendu de consultation psychiatrique", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    patient = consultation.patient
    nom = " ".join(part for part in (patient.prenom, patient.nom) if part)
    date = consultation.date_consultation.strftime("%d/%m/%Y")
    pdf.set_font("Helvetica", size=11)
    pdf.multi_cell(0, 6, _texte_pdf(f"Patient : {nom}\nDate de consultation : {date}"),
                   new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)

    for titre, champ in SECTIONS:
        if pdf.will_page_break(17):
            pdf.add_page()
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(28, 46, 68)
        pdf.cell(0, 8, titre, new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", size=11)
        pdf.set_text_color(35, 35, 35)
        contenu = getattr(rapport, champ) or "Non mentionné"
        pdf.multi_cell(0, 6, _texte_pdf(contenu), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

    if rapport.approved_at and rapport.approved_by:
        date_validation = rapport.approved_at.strftime("%d/%m/%Y à %H:%M")
        validation = f"Validé par {rapport.approved_by.full_name} le {date_validation}"
        pdf.ln(4)
        pdf.set_font("Helvetica", "I", 10)
        pdf.multi_cell(0, 6, _texte_pdf(validation), new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())
