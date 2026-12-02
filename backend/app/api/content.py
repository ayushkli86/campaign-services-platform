import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import record
from app.bootstrap import DEFAULT_SETTINGS
from app.config import settings
from app.db import get_db
from app.email_delivery import email_is_configured
from app.models import (Announcement, PortfolioItem, ServiceCategory,
                        SystemSetting, User)
from app.schemas import AnnouncementIn, PortfolioIn, ServiceCategoryIn, SettingIn
from app.security import require_roles
from app.sms_estimate import validate_setting

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager")


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or uuid.uuid4().hex[:8]


def _portfolio_out(p):
    return {"id": p.id, "slug": p.slug, "title": p.title, "service_type": p.service_type,
            "summary": p.summary, "body": p.body, "cover_path": p.cover_path,
            "is_published": p.is_published, "created_at": p.created_at}


def _announcement_out(a):
    return {"id": a.id, "title": a.title, "body": a.body, "is_published": a.is_published,
            "published_at": a.published_at, "created_at": a.created_at}


def _is_secret_setting(key: str) -> bool:
    secret_markers = ("token", "secret", "password", "api_key", "apikey")
    return any(marker in key.lower() for marker in secret_markers)


def _public_admin_settings(rows):
    """Return editable business settings without exposing integration secrets."""
    return {row.key: row.value for row in rows if not _is_secret_setting(row.key)}


@router.get("/public/services")
def public_services(db: Session = Depends(get_db)):
    rows = db.scalars(select(ServiceCategory).where(ServiceCategory.is_active.is_(True))
                      .order_by(ServiceCategory.sort_order)).all()
    return [{"type": r.type, "queue_key": r.queue_key, "name": r.name,
             "description": r.description} for r in rows]


@router.get("/public/portfolio")
def public_portfolio(db: Session = Depends(get_db)):
    rows = db.scalars(select(PortfolioItem).where(PortfolioItem.is_published.is_(True))
                      .order_by(PortfolioItem.created_at.desc()).limit(500)).all()
    return [_portfolio_out(p) for p in rows]


@router.get("/public/portfolio/{slug}")
def public_portfolio_item(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(PortfolioItem).where(PortfolioItem.slug == slug,
                                              PortfolioItem.is_published.is_(True)))
    if not p:
        raise HTTPException(404, "Portfolio item not found")
    return _portfolio_out(p)


@router.get("/public/announcements")
def public_announcements(db: Session = Depends(get_db)):
    rows = db.scalars(select(Announcement).where(Announcement.is_published.is_(True))
                      .order_by(Announcement.created_at.desc()).limit(50)).all()
    return [_announcement_out(a) for a in rows]


@router.get("/public/settings")
def public_settings(db: Session = Depends(get_db)):
    rows = db.scalars(select(SystemSetting)).all()
    values = {r.key: r.value for r in rows}
    return {key: values.get(key, default) for key, default in DEFAULT_SETTINGS.items()}


@router.get("/admin/email/status")
def admin_email_status(user: User = Depends(require_roles("admin", "super_admin"))):
    configured = email_is_configured()
    return {
        "configured": configured,
        "transport": "SMTP" if configured else "Not configured",
        "secure_transport": bool(settings.smtp_ssl or settings.smtp_starttls) if configured else False,
        "sender_configured": bool(settings.smtp_from),
        "public_url_configured": bool(settings.public_app_url),
    }


@router.get("/admin/categories")
def admin_categories(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    rows = db.scalars(select(ServiceCategory).order_by(ServiceCategory.sort_order)).all()
    return [{"id": r.id, "type": r.type, "queue_key": r.queue_key, "name": r.name,
             "description": r.description, "is_active": r.is_active,
             "sort_order": r.sort_order} for r in rows]


@router.post("/admin/categories", status_code=201)
def create_category(data: ServiceCategoryIn, db: Session = Depends(get_db),
                    user: User = Depends(require_roles(*MANAGE))):
    if db.scalar(select(ServiceCategory).where(ServiceCategory.type == data.type)):
        raise HTTPException(409, "Service type already exists")
    row = ServiceCategory(**data.model_dump())
    db.add(row)
    db.flush()  # the audit row needs the generated primary key
    record(db, user, "category_created", "service_category", row.id)
    db.commit()
    return {"id": row.id, **data.model_dump()}


@router.patch("/admin/categories/{category_id}")
def update_category(category_id: int, data: ServiceCategoryIn, db: Session = Depends(get_db),
                    user: User = Depends(require_roles(*MANAGE))):
    row = db.get(ServiceCategory, category_id)
    if not row:
        raise HTTPException(404, "Category not found")
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    record(db, user, "category_updated", "service_category", row.id)
    db.commit()
    return {"id": row.id, **data.model_dump()}


@router.get("/admin/portfolio")
def admin_portfolio(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    rows = db.scalars(select(PortfolioItem).order_by(PortfolioItem.created_at.desc()).limit(500)).all()
    return [_portfolio_out(p) for p in rows]


@router.post("/admin/portfolio", status_code=201)
def create_portfolio(data: PortfolioIn, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    payload = data.model_dump()
    payload["slug"] = _slugify(payload["slug"])
    if db.scalar(select(PortfolioItem).where(PortfolioItem.slug == payload["slug"])):
        raise HTTPException(409, "Slug already in use")
    row = PortfolioItem(**payload, created_by=user.id)
    db.add(row)
    db.flush()  # the audit row needs the generated primary key
    record(db, user, "portfolio_created", "portfolio_item", row.id)
    db.commit()
    db.refresh(row)
    return _portfolio_out(row)


@router.patch("/admin/portfolio/{item_id}")
def update_portfolio(item_id: int, data: PortfolioIn, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    row = db.get(PortfolioItem, item_id)
    if not row:
        raise HTTPException(404, "Portfolio item not found")
    payload = data.model_dump()
    payload["slug"] = _slugify(payload["slug"])
    clash = db.scalar(select(PortfolioItem).where(PortfolioItem.slug == payload["slug"],
                                                  PortfolioItem.id != item_id))
    if clash:
        raise HTTPException(409, "Slug already in use")
    for key, value in payload.items():
        setattr(row, key, value)
    record(db, user, "portfolio_updated", "portfolio_item", row.id)
    db.commit()
    db.refresh(row)
    return _portfolio_out(row)


@router.get("/admin/announcements")
def admin_announcements(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    rows = db.scalars(select(Announcement).order_by(Announcement.created_at.desc()).limit(500)).all()
    return [_announcement_out(a) for a in rows]


@router.post("/admin/announcements", status_code=201)
def create_announcement(data: AnnouncementIn, db: Session = Depends(get_db),
                        user: User = Depends(require_roles(*MANAGE))):
    row = Announcement(**data.model_dump(), created_by=user.id)
    db.add(row)
    db.flush()  # the audit row needs the generated primary key
    record(db, user, "announcement_created", "announcement", row.id)
    db.commit()
    db.refresh(row)
    return _announcement_out(row)


@router.patch("/admin/announcements/{item_id}")
def update_announcement(item_id: int, data: AnnouncementIn, db: Session = Depends(get_db),
                        user: User = Depends(require_roles(*MANAGE))):
    row = db.get(Announcement, item_id)
    if not row:
        raise HTTPException(404, "Announcement not found")
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    record(db, user, "announcement_updated", "announcement", row.id)
    db.commit()
    db.refresh(row)
    return _announcement_out(row)


@router.get("/admin/settings")
def admin_settings(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "super_admin"))):
    rows = db.scalars(select(SystemSetting)).all()
    return _public_admin_settings(rows)


@router.patch("/admin/settings")
def update_settings(items: list[SettingIn], db: Session = Depends(get_db),
                    user: User = Depends(require_roles("admin", "super_admin"))):
    for item in items:
        if _is_secret_setting(item.key):
            raise HTTPException(400, "Manage credentials through the dedicated integration settings")
        try:
            validate_setting(item.key, item.value)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        row = db.scalar(select(SystemSetting).where(SystemSetting.key == item.key))
        if row:
            row.value, row.updated_by = item.value, user.id
        else:
            db.add(SystemSetting(key=item.key, value=item.value, updated_by=user.id))
    record(db, user, "settings_updated", "system_setting", 0)
    db.commit()
    rows = db.scalars(select(SystemSetting)).all()
    return _public_admin_settings(rows)
