"""Initialisation de la base de données."""
from app import models  # noqa: F401 — nécessaire pour enregistrer les tables
from app.database import Base, engine

if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    print("Base initialisée : data/psychiatrie.db")