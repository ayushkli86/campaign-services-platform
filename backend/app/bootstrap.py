"""Idempotent defaults. Only inserts rows that are missing; never deletes or overwrites."""

from sqlalchemy import select

from app.catalog import queue_key_for
from app.models import ServiceCategory, SystemSetting

DEFAULT_SERVICES = [
    ("bulk_sms", "Bulk SMS", "Managed SMS campaign preparation, validation and authorized sending.", 1),
    ("video_editing", "Video editing", "Editing, motion, subtitles and post-production for raw footage.", 2),
    ("social_media", "Social media design", "Platform-specific creative content and authorized publishing support.", 3),
    ("photo_editing", "Photo editing", "Retouching, background removal, colour correction and enhancement.", 4),
    ("graphic_design", "Graphic design", "Posters, banners, brand collateral and print-ready artwork.", 5),
    ("custom", "Custom services", "Flexible requests for digital work outside the standard catalogue.", 6),
    ("advertising", "Advertising", "Campaign advertising creative and authorized publishing support.", 7),
]

DEFAULT_SETTINGS = {
    "business_name": "Campaign Services",
    "tagline": "Digital services, delivered with care",
    "business_email": "",
    "business_phone": "",
    "business_address": "",
    "currency": "NPR",
    "timezone": "Asia/Kathmandu",
    "sms_rate_npr": "1",
    "sms_service_fee_npr": "0",
    "sms_tax_percent": "0",
    "sms_send_rate_per_minute": "100",
}


def ensure_defaults(db):
    existing = {row.type: row for row in db.scalars(select(ServiceCategory)).all()}
    for type_, name, description, order in DEFAULT_SERVICES:
        row = existing.get(type_)
        if row is None:
            db.add(ServiceCategory(type=type_, name=name, description=description,
                                   queue_key=queue_key_for(type_),
                                   is_active=True, sort_order=order))
        elif not row.queue_key:
            # Older deployments predate queue keys. Fill only empty values so
            # an operator's explicit routing choice is never overwritten.
            row.queue_key = queue_key_for(type_)
    for key, value in DEFAULT_SETTINGS.items():
        if not db.scalar(select(SystemSetting).where(SystemSetting.key == key)):
            db.add(SystemSetting(key=key, value=value))
    db.commit()
