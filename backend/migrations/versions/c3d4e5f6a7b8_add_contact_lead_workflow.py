"""add contact enquiry review and conversion fields

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-01
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("contact_messages") as batch_op:
        batch_op.add_column(
            sa.Column("status", sa.String(length=20), nullable=False, server_default="new")
        )
        batch_op.add_column(sa.Column("converted_to_client_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("handled_by", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("handled_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_foreign_key(
            "fk_contact_messages_converted_client",
            "users",
            ["converted_to_client_id"],
            ["id"],
        )
        batch_op.create_foreign_key(
            "fk_contact_messages_handled_by",
            "users",
            ["handled_by"],
            ["id"],
        )
        batch_op.create_index("ix_contact_messages_status", ["status"])


def downgrade() -> None:
    with op.batch_alter_table("contact_messages") as batch_op:
        batch_op.drop_index("ix_contact_messages_status")
        batch_op.drop_constraint("fk_contact_messages_handled_by", type_="foreignkey")
        batch_op.drop_constraint("fk_contact_messages_converted_client", type_="foreignkey")
        batch_op.drop_column("handled_at")
        batch_op.drop_column("handled_by")
        batch_op.drop_column("converted_to_client_id")
        batch_op.drop_column("status")
