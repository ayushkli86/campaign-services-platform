import json

from pydantic import BaseModel, EmailStr, Field, StrictBool, ConfigDict, field_validator, model_validator
from typing import Any
from datetime import date, datetime

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)

    @field_validator("password")
    @classmethod
    def bcrypt_byte_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes")
        return value

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class RequestIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service_type: str = Field(min_length=2, max_length=40)
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=10000)
    request_data: dict[str, Any] = Field(default_factory=dict)
    requested_deadline: str | None = Field(default=None, max_length=40)

    @field_validator("title", "description")
    @classmethod
    def trim_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value

    @model_validator(mode="after")
    def bound_request_data(self):
        try:
            encoded = json.dumps(self.request_data, ensure_ascii=False, separators=(",", ":"))
        except (TypeError, ValueError):
            raise ValueError("Request details must contain valid JSON data")
        if len(encoded.encode("utf-8")) > 20_000:
            raise ValueError("Request details cannot exceed 20 KB")
        return self

class StatusIn(BaseModel):
    status: str
    note: str | None = None

class AssignIn(BaseModel):
    staff_id: int

class PlanIn(BaseModel):
    priority: str | None = None
    deadline: str | None = None

class QuoteIn(BaseModel):
    amount: int = Field(ge=0)
    currency: str = "NPR"

class SMSRequestIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=10000)
    message_text: str = Field(min_length=1, max_length=5000)
    recipients: list[str] = Field(min_length=1, max_length=10000)
    requested_deadline: str | None = Field(default=None, max_length=40)
    requested_send_at: str | None = Field(default=None, max_length=40)

    @field_validator("title", "message_text")
    @classmethod
    def trim_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value

class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=5000)
    is_internal: bool = False


class ProjectMessageIn(BaseModel):
    request_id: int
    body: str = Field(min_length=1, max_length=10000)
    is_internal: bool = False


class NotificationBroadcastIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=1, max_length=5000)
    priority: str = Field(default="info", pattern="^(info|important|urgent)$")

    @field_validator("title", "body")
    @classmethod
    def trim_broadcast_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    phone: str = Field(max_length=30, default="")
    address: str = Field(max_length=2000, default="")
    organization: str = Field(max_length=160, default="")


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    subject: str = Field(min_length=3, max_length=200)
    message: str = Field(min_length=5, max_length=5000)


class ContactConvertIn(BaseModel):
    existing_client_id: int | None = Field(default=None, gt=0)
    password: str | None = Field(default=None, min_length=12, max_length=72)
    organization: str = Field(default="", max_length=160)


class ContactCloseIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class PasswordResetRequestIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr


class PasswordResetIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=12, max_length=128)

    @field_validator("new_password")
    @classmethod
    def bcrypt_byte_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes")
        return value


class VerifyEmailIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=20, max_length=200)


class FollowUpIn(BaseModel):
    client_id: int = Field(gt=0)
    request_id: int | None = Field(default=None, gt=0)
    title: str = Field(min_length=3, max_length=200)
    notes: str = Field(default="", max_length=5000)
    assigned_to: int | None = Field(default=None, gt=0)
    due_at: datetime | None = None
    priority: str = Field(default="normal", pattern="^(low|normal|high|urgent)$")


class FollowUpUpdateIn(BaseModel):
    status: str | None = Field(default=None, pattern="^(open|completed|cancelled)$")
    assigned_to: int | None = Field(default=None, gt=0)
    due_at: datetime | None = None
    priority: str | None = Field(default=None, pattern="^(low|normal|high|urgent)$")
    outcome: str | None = Field(default=None, max_length=5000)
    notes: str | None = Field(default=None, max_length=5000)


class StaffUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: StrictBool | None = None
    role: str | None = Field(default=None, pattern="^(staff|manager|admin|super_admin)$")
    service_types: str | None = Field(default=None, max_length=500)


class QuotationItemIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: str = Field(min_length=1, max_length=300)
    quantity: int = Field(ge=1, le=100000)
    unit_price: int = Field(ge=0, le=2_000_000_000)

    @field_validator("description")
    @classmethod
    def trim_description(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Description cannot be blank")
        return value


class QuotationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: int = Field(gt=0)
    items: list[QuotationItemIn] = Field(min_length=1, max_length=100)
    discount: int = Field(ge=0, le=2_000_000_000, default=0)
    tax: int = Field(ge=0, le=2_000_000_000, default=0)
    valid_until: str | None = Field(default=None, max_length=10)
    notes: str = Field(max_length=5000, default="")

    @field_validator("valid_until")
    @classmethod
    def valid_until_must_be_a_future_iso_date(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        try:
            expiry = date.fromisoformat(value)
        except ValueError:
            raise ValueError("Quotation validity must be an ISO date (YYYY-MM-DD)")
        if expiry < date.today():
            raise ValueError("Quotation validity date cannot be in the past")
        return value


class InvoiceItemIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: str = Field(min_length=1, max_length=300)
    quantity: int = Field(ge=1, le=100000)
    unit_price: int = Field(ge=0, le=2_000_000_000)

    @field_validator("description")
    @classmethod
    def trim_description(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Description cannot be blank")
        return value


class InvoiceIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: int = Field(gt=0)
    quotation_id: int | None = Field(default=None, gt=0)
    items: list[InvoiceItemIn] = Field(min_length=1, max_length=100)
    discount: int = Field(ge=0, le=2_000_000_000, default=0)
    tax: int = Field(ge=0, le=2_000_000_000, default=0)
    issue_date: str | None = Field(default=None, max_length=10)
    due_date: str | None = Field(default=None, max_length=10)

    @field_validator("issue_date", "due_date")
    @classmethod
    def invoice_dates_must_be_iso(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        try:
            date.fromisoformat(value)
        except ValueError:
            raise ValueError("Invoice dates must use YYYY-MM-DD format")
        return value


class PaymentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    invoice_id: int = Field(gt=0)
    amount: int = Field(gt=0, le=2_000_000_000)
    method: str = Field(max_length=40, default="manual")
    reference: str = Field(max_length=120, default="")
    note: str = Field(max_length=2000, default="")


class RefundIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: int = Field(gt=0, le=2_000_000_000)
    reason: str = Field(max_length=2000, default="")


class RevisionIn(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


class InternalNoteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    body: str = Field(min_length=1, max_length=5000)

    @field_validator("body")
    @classmethod
    def note_must_contain_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Note cannot be empty")
        return value


class PortfolioIn(BaseModel):
    slug: str = Field(min_length=2, max_length=120)
    title: str = Field(min_length=2, max_length=200)
    service_type: str = Field(max_length=40, default="custom")
    summary: str = Field(max_length=5000, default="")
    body: str = Field(max_length=50000, default="")
    cover_path: str = Field(max_length=500, default="")
    is_published: bool = False


class AnnouncementIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    body: str = Field(max_length=20000, default="")
    is_published: bool = False
    published_at: str | None = None


class ServiceCategoryIn(BaseModel):
    type: str = Field(min_length=2, max_length=40)
    queue_key: str = Field(max_length=40, default="")
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(max_length=5000, default="")
    is_active: bool = True
    sort_order: int = Field(default=0, ge=0)


class AccountIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    role: str = Field(default="staff", pattern="^(staff|manager|admin)$")
    phone: str = Field(max_length=30, default="")
    organization: str = Field(max_length=160, default="")
    service_types: str = Field(max_length=500, default="")

    @field_validator("password")
    @classmethod
    def bcrypt_byte_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes")
        return value


class SettingIn(BaseModel):
    key: str = Field(min_length=1, max_length=80)
    value: str = Field(max_length=20000, default="")


class SMSValidateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recipients: list[str] = Field(min_length=1, max_length=10000)
    message_text: str = Field(min_length=1, max_length=5000)
