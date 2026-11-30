"""Container startup must bring both fresh and legacy databases to head."""

from sqlalchemy import create_engine, text

from app import migrate
from app.config import settings


def test_fresh_database_reaches_head(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'fresh.db'}"
    monkeypatch.setattr(settings, "database_url", url)

    migrate.run()

    engine = create_engine(url)
    with engine.connect() as connection:
        assert connection.execute(text("select version_num from alembic_version")).scalar() == migrate.HEAD
        assert "queue_key" in {
            row[1] for row in connection.execute(text("pragma table_info(service_categories)"))
        }


def test_legacy_database_is_stamped_then_upgraded(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'legacy.db'}"
    monkeypatch.setattr(settings, "database_url", url)
    migrate.run(target=migrate.BASELINE)  # schema created before Alembic existed

    engine = create_engine(url)
    with engine.begin() as connection:
        connection.execute(text("drop table alembic_version"))
        connection.execute(text(
            "insert into service_categories (type, name, description, is_active, sort_order) "
            "values ('video_editing', 'Video editing', '', 1, 2)"
        ))

    migrate.run()

    with engine.connect() as connection:
        assert connection.execute(text("select version_num from alembic_version")).scalar() == migrate.HEAD
        assert connection.execute(text(
            "select queue_key from service_categories where type = 'video_editing'"
        )).scalar() == "video"
