"""Construit le dossier dataset/ à partir de TOUS les fichiers dialogues*.json.

Utilisation (depuis la racine du dépôt) :
    python build_dataset.py

metadata.csv contient la colonne "langue" (utilisée par l'évaluation pour séparer
français / tunisien-français) et des colonnes patient_* (vides : identités fictives
générées par seed_dataset).

Fichiers lus : dialogues.json, dialogues_batch2.json, dialogues_batch3.json, ...
Chaque dialogue doit avoir : id, code_patient, titre, dialogue, rapport.
Le champ "langue" est optionnel ("fr" par défaut, "tn" pour tunisien/français).

Résultat :
    dataset/
    ├── audio/             (vide : tu y mettras 001.wav, 002.wav, ...)
    ├── transcriptions/    001.txt, 002.txt, ...
    ├── rapports/          001.json, 002.json, ...
    └── metadata.csv

ATTENTION : toutes les données sont FICTIVES. Les médicaments et les doses
ne servent qu'à tester le système, jamais à un usage clinique.
"""
import csv
import json
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent
OUT = RACINE / "dataset"
CHAMPS_RAPPORT = {
    "motif_consultation", "symptomes", "etat_emotionnel", "antecedents",
    "evaluation", "prescription", "plan_suivi",
}

fichiers = sorted(RACINE.glob("dialogues*.json"))
if not fichiers:
    sys.exit("Aucun fichier dialogues*.json trouvé dans ce dossier.")

for sous_dossier in ("audio", "transcriptions", "rapports"):
    (OUT / sous_dossier).mkdir(parents=True, exist_ok=True)

lignes = []
ids_vus = set()
erreurs = []

for fichier in fichiers:
    donnees = json.loads(fichier.read_text(encoding="utf-8"))
    for d in donnees:
        i = d["id"]

        # Vérifications pour éviter les erreurs de saisie
        if i in ids_vus:
            erreurs.append(f"{fichier.name} : id {i} en double")
            continue
        ids_vus.add(i)
        manquants = CHAMPS_RAPPORT - set(d["rapport"])
        if manquants:
            erreurs.append(f"{fichier.name} : dialogue {i}, champs manquants {sorted(manquants)}")

        texte = "\n".join(f"{role} : {phrase}" for role, phrase in d["dialogue"])
        (OUT / "transcriptions" / f"{i}.txt").write_text(texte, encoding="utf-8")

        rapport = json.dumps(d["rapport"], ensure_ascii=False, indent=2)
        (OUT / "rapports" / f"{i}.json").write_text(rapport, encoding="utf-8")

        lignes.append([
            i,
            d["code_patient"],
            d.get("langue") or "fr",
            "", "", "",
            f"audio/{i}.wav",
            f"transcriptions/{i}.txt",
            f"rapports/{i}.json",
            d["titre"],
        ])

lignes.sort(key=lambda l: l[0])

with open(OUT / "metadata.csv", "w", newline="", encoding="utf-8-sig") as f:
    ecrivain = csv.writer(f)
    ecrivain.writerow(["id", "code_patient", "langue", "patient_nom", "patient_prenom", "date_naissance", "audio", "transcription", "rapport_attendu", "titre"])
    ecrivain.writerows(lignes)

nb_fr = sum(1 for l in lignes if l[2] == "fr")
nb_tn = sum(1 for l in lignes if l[2] == "tn")
print(f"{len(lignes)} dialogues convertis dans '{OUT}/' ({nb_fr} en français, {nb_tn} tunisien/français)")
if erreurs:
    print("\nATTENTION, problèmes détectés :")
    for e in erreurs:
        print(" -", e)
print("\nIl reste à enregistrer les audios dans dataset/audio/ (001.wav, 002.wav, ...)")
