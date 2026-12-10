# backend/app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import Base, engine
from app import models  # noqa: F401
from app.routers import consultations

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Comptes rendus psychiatriques", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(consultations.router)

@app.get("/health")
def health():
    return {"status": "ok"}