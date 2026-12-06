"""Add per-user notification channel and category preferences.

Revision ID: a7b8c9d0e1f2
Revises: f6a7b8c9d0e1
"""
from alembic import op
import sqlalchemy as sa


revision = "a7b8c9d0e1f2"
down_revision = "f6a7b8c9d0e1"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "notification_preferences",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("in_app_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("push_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("categories", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", name="uq_notification_preferences_user_id"),
    )
    op.create_index("ix_notification_preferences_user_id", "notification_preferences", ["user_id"])
    # Preserve push delivery for devices that were subscribed before this
    # preference table existed. New accounts still default to opt-in required.
    # Postgres types an untyped '{}' literal in INSERT … SELECT as text and has
    # no equality operator for json, so cast the literal and de-duplicate in a
    # subquery rather than with SELECT DISTINCT over the JSON column.
    empty_json = "'{}'::json" if op.get_bind().dialect.name == "postgresql" else "'{}'"
    op.execute(sa.text(
        "INSERT INTO notification_preferences (user_id, in_app_enabled, push_enabled, categories, updated_at) "
        f"SELECT user_id, TRUE, TRUE, {empty_json}, CURRENT_TIMESTAMP "
        "FROM (SELECT DISTINCT user_id FROM push_subscriptions) AS subscribed_users"
    ))


def downgrade():
    op.drop_index("ix_notification_preferences_user_id", table_name="notification_preferences")
    op.drop_table("notification_preferences")