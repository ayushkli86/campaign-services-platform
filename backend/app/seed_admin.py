"""Create the first administrator after Alembic has installed the schema.

This command intentionally never creates or upgrades database tables. Run it
from the backend application root with the production environment loaded.
"""

from sqlalchemy import inspect, select

from app.db import engine, SessionLocal
from app.models import User
from app.config import settings
from app.security import hash_password


required_tables = {"users", "alembic_version"}
existing_tables = set(inspect(engine).get_table_names())
missing_tables = required_tables - existing_tables
if missing_tables:
    raise SystemExit(
        "Database schema is not initialized. Run 'python -m alembic upgrade head' "
        "before creating the administrator."
    )

db = SessionLocal()
try:
    existing = db.scalar(select(User).where(User.email == settings.admin_email.lower()))
    if existing:
        print("Configured administrator already exists; no changes made.")
    else:
        db.add(
            User(
                name="Platform Administrator",
                email=settings.admin_email.lower(),
                password_hash=hash_password(settings.admin_password),
                role="admin",
            )
        )
        db.commit()
        print("Initial administrator created.")
finally:
    db.close()
