from sqlalchemy import select
from app.db import Base, engine, SessionLocal
from app.models import User
from app.config import settings
from app.security import hash_password

Base.metadata.create_all(bind=engine)
db=SessionLocal()
try:
    existing=db.scalar(select(User).where(User.email==settings.admin_email.lower()))
    if existing:
        print("Admin already exists")
    else:
        db.add(User(name="Platform Administrator",email=settings.admin_email.lower(),
                    password_hash=hash_password(settings.admin_password),role="admin"))
        db.commit()
        print(f"Created administrator: {settings.admin_email}")
finally:
    db.close()
