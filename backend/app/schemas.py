from pydantic import BaseModel, EmailStr, Field
from typing import Any

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class RequestIn(BaseModel):
    service_type: str
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=10000)
    request_data: dict[str, Any] = {}
    requested_deadline: str | None = None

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
    title: str
    description: str = ""
    message_text: str = Field(min_length=1, max_length=5000)
    recipients: list[str] = Field(min_length=1, max_length=10000)
    requested_deadline: str | None = None
    requested_send_at: str | None = None

class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=5000)
    is_internal: bool = False


class ProjectMessageIn(BaseModel):
    request_id: int
    body: str = Field(min_length=1, max_length=10000)
    is_internal: bool = False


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


class QuotationItemIn(BaseModel):
    description: str = Field(min_length=1, max_length=300)
    quantity: int = Field(ge=1, le=100000)
    unit_price: int = Field(ge=0)


class QuotationIn(BaseModel):
    request_id: int
    items: list[QuotationItemIn] = Field(min_length=1)
    discount: int = Field(ge=0, default=0)
    tax: int = Field(ge=0, default=0)
    valid_until: str | None = None
    notes: str = Field(max_length=5000, default="")


class InvoiceItemIn(BaseModel):
    description: str = Field(min_length=1, max_length=300)
    quantity: int = Field(ge=1, le=100000)
    unit_price: int = Field(ge=0)


class InvoiceIn(BaseModel):
    request_id: int
    quotation_id: int | None = None
    items: list[InvoiceItemIn] = Field(min_length=1)
    discount: int = Field(ge=0, default=0)
    tax: int = Field(ge=0, default=0)
    issue_date: str | None = None
    due_date: str | None = None


class PaymentIn(BaseModel):
    invoice_id: int
    amount: int = Field(gt=0)
    method: str = Field(max_length=40, default="manual")
    reference: str = Field(max_length=120, default="")
    note: str = Field(max_length=2000, default="")


class RefundIn(BaseModel):
    amount: int = Field(gt=0)
    reason: str = Field(max_length=2000, default="")


class RevisionIn(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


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


class SettingIn(BaseModel):
    key: str = Field(min_length=1, max_length=80)
    value: str = Field(max_length=20000, default="")


class SMSValidateIn(BaseModel):
    recipients: list[str] = Field(min_length=1, max_length=10000)
    message_text: str = Field(min_length=1, max_length=5000)
