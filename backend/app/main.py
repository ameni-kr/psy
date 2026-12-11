from contextlib import asynccontextmanager

import requests
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from app import auth_models, models, security
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routers import audit, auth, consultations, users
from app.schemas import Health
from app.worker import Worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_first_admin = getattr(security, "ensure_first_admin", None)
        if ensure_first_admin:
            ensure_first_admin(db)
    worker = Worker()
    worker.start()
    app.state.worker = worker
    try:
        yield
    finally:
        await run_in_threadpool(worker.stop)


app = FastAPI(title="Comptes rendus psychiatriques", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
if hasattr(security, "add_security_headers"):
    security.add_security_headers(app)

app.include_router(consultations.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(audit.router)


@app.exception_handler(RequestValidationError)
async def erreur_validation(request: Request, erreur: RequestValidationError):
    return JSONResponse({"detail": "Données de la requête invalides"}, status_code=422)


@app.exception_handler(HTTPException)
async def erreur_http(request: Request, erreur: HTTPException):
    messages = {
        "Not Found": "Ressource introuvable",
        "Method Not Allowed": "Méthode non autorisée",
        "There was an error parsing the body": "Corps de la requête invalide",
        "Missing boundary in multipart.": "Formulaire multipart invalide",
    }
    detail = messages.get(erreur.detail, erreur.detail) if isinstance(erreur.detail, str) else erreur.detail
    return JSONResponse({"detail": detail}, status_code=erreur.status_code, headers=erreur.headers)


@app.get("/health", response_model=Health)
def health():
    try:
        with requests.get(
            f"{settings.OLLAMA_URL.rstrip('/')}/api/tags",
            timeout=1, stream=True, allow_redirects=False,
        ) as response:
            disponible = response.status_code == 200
    except requests.RequestException:
        disponible = False
    return Health(ollama=disponible, model=settings.OLLAMA_MODEL, whisper_model=settings.WHISPER_MODEL)
