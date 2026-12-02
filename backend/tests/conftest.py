"""Test harness: isolated SQLite database and a real FastAPI TestClient.

Environment variables are set before importing the application so the
module-level `create_all` / `ensure_defaults` never touch a developer database.
"""

import os
import tempfile
import uuid
from datetime import datetime, timedelta, timezone

os.environ["APP_ENV"] = "development"
test_root = tempfile.mkdtemp(prefix="campaign-test-")
test_database_url = os.getenv("TEST_DATABASE_URL")
os.environ["DATABASE_URL"] = test_database_url or ("sqlite:///" + os.path.join(test_root, "test.db"))
os.environ["UPLOAD_DIR"] = os.getenv("TEST_UPLOAD_DIR", os.path.join(test_root, "uploads"))
os.environ["SECRET_KEY"] = "test-only-secret-key-not-for-production"
os.environ["AAKASH_SMS_AUTH_TOKEN"] = ""
os.environ["DEV_AUTH_TOKENS"] = "true"
os.environ["RATE_LIMIT_ENABLED"] = "false"  # tests share one client IP by design

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from jose import jwt  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.config import settings  # noqa: E402
from app.db import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import ALGORITHM, hash_password  # noqa: E402

database_url = os.environ["DATABASE_URL"]
engine = create_engine(
    database_url,
    connect_args={"check_same_thread": False} if database_url.startswith("sqlite") else {},
)
TestSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def unique_email(prefix="user"):
    return f"{prefix}-{uuid.uuid4().hex[:10]}@example.com"


def register(client, prefix="client", password="A-Strong-Test-Password-123!"):
    email = unique_email(prefix)
    response = client.post(
        "/api/v1/auth/register",
        json={"name": "Test User", "email": email, "password": password},
    )
    assert response.status_code == 200, response.text
    return email, password


def login(client, email, password):
    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def make_user(role="client", email=None, password="A-Strong-Test-Password-123!"):
    email = email or unique_email(role)
    with TestSession() as db:
        user = User(
            name=f"Test {role}",
            email=email,
            password_hash=hash_password(password),
            role=role,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        user_id = user.id
    return user_id, email, password


def clear_finance_records():
    """Remove ledger rows so absolute money totals are deterministic per test."""
    from app.models import (Invoice, InvoiceItem, Payment, Quotation,
                            QuotationItem, Refund)

    with TestSession() as db:
        db.query(Refund).delete()
        db.query(Payment).delete()
        db.query(InvoiceItem).delete()
        db.query(Invoice).delete()
        db.query(QuotationItem).delete()
        db.query(Quotation).delete()
        db.commit()


def expired_token(user_id):
    payload = {
        "sub": str(user_id),
        "role": "client",
        "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)
