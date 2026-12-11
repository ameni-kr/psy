import argparse

from sqlalchemy.exc import IntegrityError

from app.auth_models import AuditLog, User
from app.database import SessionLocal, engine
from app.security import audit, hash_password, normalize_email


def main():
    parser = argparse.ArgumentParser(description="Créer un utilisateur.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--role", required=True, choices=("admin", "clinician"))
    args = parser.parse_args()
    email = normalize_email(args.email)
    name = args.name.strip()
    if not email or len(email) > 254 or not name or len(name) > 255 or not args.password:
        parser.error("Adresse e-mail, nom ou mot de passe invalide.")

    User.__table__.create(engine, checkfirst=True)
    AuditLog.__table__.create(engine, checkfirst=True)
    with SessionLocal() as db:
        user = User(email=email, full_name=name, role=args.role, password_hash=hash_password(args.password))
        try:
            db.add(user)
            db.flush()
            audit(db, None, "user_created", "user", user.id, "Création en ligne de commande")
        except IntegrityError:
            db.rollback()
            if db.query(User.id).filter_by(email=email).first() is None:
                raise
            parser.exit(1, "Cette adresse e-mail est déjà utilisée.\n")
    print(f"Utilisateur créé : {email} ({args.role})")


if __name__ == "__main__":
    main()
