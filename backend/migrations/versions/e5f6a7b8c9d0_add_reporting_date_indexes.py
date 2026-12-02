"""Add date indexes for reports and finance history queries.

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
"""
from alembic import op

revision = "e5f6a7b8c9d0"
down_revision = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_service_requests_created_at", "service_requests", ["created_at"], unique=False)
    op.create_index("ix_quotations_created_at", "quotations", ["created_at"], unique=False)
    op.create_index("ix_invoices_created_at", "invoices", ["created_at"], unique=False)
    op.create_index("ix_payments_created_at", "payments", ["created_at"], unique=False)
    op.create_index("ix_refunds_created_at", "refunds", ["created_at"], unique=False)


def downgrade():
    op.drop_index("ix_refunds_created_at", table_name="refunds")
    op.drop_index("ix_payments_created_at", table_name="payments")
    op.drop_index("ix_invoices_created_at", table_name="invoices")
    op.drop_index("ix_quotations_created_at", table_name="quotations")
    op.drop_index("ix_service_requests_created_at", table_name="service_requests")
