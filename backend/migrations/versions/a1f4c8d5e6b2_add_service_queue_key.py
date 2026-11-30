"""add service category queue key

Revision ID: a1f4c8d5e6b2
Revises: 6468beb7302d
Create Date: 2026-11-30 16:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a1f4c8d5e6b2"
down_revision: Union[str, None] = "6468beb7302d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

QUEUE_KEYS = {
    "bulk_sms": "sms",
    "video_editing": "video",
    "social_media": "social_media",
    "photo_editing": "photo",
    "graphic_design": "design",
    "custom": "custom",
    "advertising": "social_media",
}


def upgrade() -> None:
    with op.batch_alter_table("service_categories") as batch_op:
        batch_op.add_column(sa.Column("queue_key", sa.String(length=40), nullable=False, server_default=""))
        batch_op.create_index("ix_service_categories_queue_key", ["queue_key"], unique=False)

    service_categories = sa.table(
        "service_categories",
        sa.column("id", sa.Integer),
        sa.column("type", sa.String),
        sa.column("queue_key", sa.String),
    )
    connection = op.get_bind()
    for service_type, queue_key in QUEUE_KEYS.items():
        connection.execute(
            service_categories.update()
            .where(service_categories.c.type == service_type)
            .where(service_categories.c.queue_key == "")
            .values(queue_key=queue_key)
        )


def downgrade() -> None:
    with op.batch_alter_table("service_categories") as batch_op:
        batch_op.drop_index("ix_service_categories_queue_key")
        batch_op.drop_column("queue_key")
