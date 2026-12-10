# backend/app/services/llm_service.py
import json, re
import requests
from pydantic import BaseModel, ValidationError
from app.config import settings

SYSTEM_PROMPT = """Tu es un assistant médical spécialisé en psychiatrie.
À partir de la transcription brute d'une consultation, produis un compte rendu 
structuré en français, en JSON STRICT, avec exactement ces clés :
{"motif": "", "symptomes": "", "etat_emotionnel": "",
 "evaluation": "", "prescription": "", "plan_suivi": ""}

Règles :
- Ne jamais inventer d'information absente de la transcription.
- Si une information manque, écrire exactement "Non mentionné".
- Langage clinique neutre, pas de données identifiatoires.
- Réponds UNIQUEMENT avec l'objet JSON, sans texte autour."""

class RapportStruct(BaseModel):
    motif: str
    symptomes: str
    etat_emotionnel: str
    evaluation: str
    prescription: str
    plan_suivi: str

def generer_rapport(transcription: str) -> RapportStruct | None:
    prompt = f"Transcription :\n---\n{transcription}\n---\nGénère le JSON."
    payload = {
        "model": settings.OLLAMA_MODEL,
        "system": SYSTEM_PROMPT,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.1, "num_predict": 800},
    }
    try:
        r = requests.post(f"{settings.OLLAMA_URL}/api/generate",
                          json=payload, timeout=180)
        r.raise_for_status()
        data = json.loads(r.json()["response"])
        return RapportStruct(**data)
    except (requests.RequestException, json.JSONDecodeError, ValidationError) as e:
        print(f"[LLM] Échec : {e}")
        return None