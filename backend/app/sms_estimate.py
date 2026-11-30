"""Server-side SMS estimates: counting, configurable cost and timing.

This module never sends messages. It is the single source of truth for the
numbers shown in validation, submission confirmations and the client/admin
views, so all three surfaces agree with the snapshot stored on the request.
"""

from __future__ import annotations

import re
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.bootstrap import DEFAULT_SETTINGS
from app.models import SystemSetting
from app.utils import normalize_nepali_phone, sms_encoding

NEPALI_CHARACTER = re.compile(r"[\u0900-\u097f]")
WORD = re.compile(r"\S+", re.UNICODE)

NUMERIC_DEFAULTS = {
    "sms_rate_npr": (0, 1_000_000),
    "sms_service_fee_npr": (0, 10_000_000),
    "sms_tax_percent": (0, 100),
    "sms_send_rate_per_minute": (1, 10_000),
}


def setting_int(db: Session, key: str) -> int:
    """Read a non-negative integer setting, falling back to its default."""
    row = db.scalar(select(SystemSetting).where(SystemSetting.key == key))
    raw = row.value if row and row.value != "" else DEFAULT_SETTINGS.get(key, "0")
    try:
        value = int(float(str(raw)))
    except (TypeError, ValueError):
        value = int(float(DEFAULT_SETTINGS.get(key, "0")))
    low, high = NUMERIC_DEFAULTS.get(key, (0, 10_000_000))
    return max(low, min(value, high))


def validate_setting(key: str, value: str) -> None:
    """Reject values that would make an SMS estimate meaningless."""
    if key not in NUMERIC_DEFAULTS:
        return
    try:
        number = int(float(value))
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{key} must be a whole number") from exc
    low, high = NUMERIC_DEFAULTS[key]
    if not low <= number <= high:
        raise ValueError(f"{key} must be between {low} and {high}")


def estimate_sms(db: Session, message_text: str, recipients: list[str]) -> dict:
    """Build a complete, explainable estimate for one SMS campaign."""
    text = message_text or ""
    encoding, segments, credits_per_recipient = sms_encoding(text)
    units = (sum(2 if ord(ch) > 0xFFFF else 1 for ch in text)
             if encoding == "unicode" else len(text))
    single, consecutive = (70, 67) if encoding == "unicode" else (160, 153)

    words = WORD.findall(text)
    nepali_words = [word for word in words if NEPALI_CHARACTER.search(word)]

    valid: list[str] = []
    invalid: list[str] = []
    duplicates: list[str] = []
    seen: set[str] = set()
    for raw in recipients:
        number = normalize_nepali_phone(str(raw))
        if not number:
            invalid.append(str(raw))
        elif number in seen:
            duplicates.append(number)
        else:
            seen.add(number)
            valid.append(number)

    estimated_credits = credits_per_recipient * len(valid)
    rate = setting_int(db, "sms_rate_npr")
    fee = setting_int(db, "sms_service_fee_npr")
    tax_percent = setting_int(db, "sms_tax_percent")
    send_rate = setting_int(db, "sms_send_rate_per_minute")

    subtotal = rate * estimated_credits
    tax = round(subtotal * tax_percent / 100)
    total = subtotal + fee + tax if estimated_credits else 0
    currency_row = db.scalar(select(SystemSetting).where(SystemSetting.key == "currency"))
    currency = currency_row.value if currency_row else DEFAULT_SETTINGS["currency"]

    return {
        "currency": currency,
        "encoding": encoding,
        "characters": len(text),
        "letters": sum(1 for char in text if char.isalpha()),
        "words": len(words),
        "nepali_words": len(nepali_words),
        "units": units,
        "single_sms_units": single,
        "consecutive_sms_units": consecutive,
        "segments": segments,
        "credits_per_recipient": credits_per_recipient,
        "valid_count": len(valid),
        "invalid_count": len(invalid),
        "duplicate_count": len(duplicates),
        "estimated_credits": estimated_credits,
        "rate_npr": rate,
        "service_fee_npr": fee,
        "tax_percent": tax_percent,
        "subtotal_npr": subtotal,
        "tax_npr": tax,
        "total_npr": total,
        "send_rate_per_minute": send_rate,
        "seconds_per_sms": round(60 / send_rate, 2),
        "estimated_minutes": round(estimated_credits / send_rate, 2),
        "valid": valid,
        "invalid": invalid,
        "duplicates": duplicates,
    }


def snapshot(estimate: dict) -> dict:
    """Strip recipient lists before storing an estimate on a request."""
    return {key: value for key, value in estimate.items()
            if key not in {"valid", "invalid", "duplicates"}}
