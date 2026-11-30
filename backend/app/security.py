from datetime import datetime, timedelta, timezone
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.config import settings
from app.db import get_db
from app.models import User

pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")
ALGORITHM = "HS256"

def hash_password(value: str) -> str:
    return pwd.hash(value)

def verify_password(value: str, hashed: str) -> bool:
    return pwd.verify(value, hashed)

def create_token(user: User) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode({"sub": str(user.id), "role": user.role, "exp": exp}, settings.secret_key, algorithm=ALGORITHM)

def current_user(token: str = Depends(oauth), db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        user = db.get(User, int(payload["sub"]))
    except (JWTError, ValueError, KeyError):
        user = None
    if not user or not user.is_active:
        raise HTTPException(401, "Invalid or expired authentication")
    return user

OPERATIONAL_ROLES = {"admin", "manager", "staff"}


def require_roles(*roles):
    def dependency(user: User = Depends(current_user)):
        # A super_admin inherits every operational role. The modular APIs list
        # it explicitly; older routes did not, which locked the seeded admin
        # out of its own queues and audit trail.
        allowed = set(roles)
        if user.role == "super_admin" and allowed & OPERATIONAL_ROLES:
            allowed.add("super_admin")
        if user.role not in allowed:
            raise HTTPException(403, "Insufficient permissions")
        return user
    return dependency
