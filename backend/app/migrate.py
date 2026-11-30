"""Bring the configured database to the current Alembic head on startup.

Existing Compose volumes were created by ``Base.metadata.create_all`` before
Alembic was introduced, so they have tables but no ``alembic_version``. Stamp
the initial revision before upgrading; a fresh database simply upgrades from
base.
"""

from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect

from app.config import settings

BACKEND_ROOT = Path(__file__).resolve().parents[1]
BASELINE = "6468beb7302d"
HEAD = ScriptDirectory.from_config(Config(str(BACKEND_ROOT / "alembic.ini"))).get_current_head()


def _config() -> Config:
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "migrations"))
    config.set_main_option("sqlalchemy.url", settings.database_url)
    return config


def run(target: str = "head") -> None:
    engine = create_engine(settings.database_url)
    tables = set(inspect(engine).get_table_names())
    if tables and "alembic_version" not in tables:
        command.stamp(_config(), BASELINE)
    command.upgrade(_config(), target)


if __name__ == "__main__":
    run()
