"""Crée les tables SQLite (consultations, rapports, utilisateurs, journal d'audit).

Usage (depuis backend/) : python -m app.scripts.init_db
"""
from pathlib import Path

from app import auth_models, models  # noqa: F401 — enregistre les tables sur Base
from app.config import settings
from app.database import Base, engine


def main() -> None:
    if settings.DATABASE_URL.startswith("sqlite:///"):
        Path(settings.DATABASE_URL.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    print(f"Base initialisée : {settings.DATABASE_URL}")
    print("Tables : " + ", ".join(sorted(Base.metadata.tables)))


if __name__ == "__main__":
    main()
