"""Regression tests for side-effect-free application imports."""

import os
import subprocess
import sys
from pathlib import Path


def test_importing_main_does_not_connect_to_database():
    backend_root = Path(__file__).resolve().parents[1]
    env = os.environ.copy()
    env.update(
        {
            "APP_ENV": "development",
            "DATABASE_URL": (
                "postgresql+psycopg://invalid:invalid@127.0.0.1:1/"
                "must_not_be_contacted"
            ),
            "AUTO_CREATE_TABLES": "0",
        }
    )

    result = subprocess.run(
        [sys.executable, "-c", "from app.main import app; assert app"],
        cwd=backend_root,
        env=env,
        capture_output=True,
        text=True,
        timeout=20,
        check=False,
    )

    assert result.returncode == 0, result.stderr
