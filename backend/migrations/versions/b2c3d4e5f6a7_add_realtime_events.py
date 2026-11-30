"""add realtime events and request versions

Revision ID: b2c3d4e5f6a7
Revises: a1f4c8d5e6b2
Create Date: 2026-11-30 18:30:00.000000

Polling-based live updates for cPanel/shared hosting. No existing rows are
changed or removed; the new version column defaults to 0 for older requests.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, None] = "a1f4c8d5e6b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("service_requests") as batch_op:
        batch_op.add_column(
            sa.Column("version", sa.Integer(), nullable=False, server_default="0")
        )

    op.create_table(
        "realtime_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("event_id", sa.String(length=36), nullable=False),
        sa.Column("type", sa.String(length=60), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("request_version", sa.Integer(), nullable=False),
        sa.Column("audience", sa.String(length=10), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=True),
        sa.Column("assigned_to", sa.Integer(), nullable=True),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["request_id"], ["service_requests.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    for column in (
        "event_id",
        "type",
        "request_id",
        "audience",
        "client_id",
        "assigned_to",
        "created_at",
    ):
        op.create_index(
            f"ix_realtime_events_{column}", "realtime_events", [column], unique=False
        )


def downgrade() -> None:
    for column in (
        "created_at",
        "assigned_to",
        "client_id",
        "audience",
        "request_id",
        "type",
        "event_id",
    ):
        op.drop_index(f"ix_realtime_events_{column}", table_name="realtime_events")
    op.drop_table("realtime_events")
    with op.batch_alter_table("service_requests") as batch_op:
        batch_op.drop_column("version")
