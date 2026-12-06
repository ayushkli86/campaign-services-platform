"""PostgreSQL-only concurrency coverage for SKIP LOCKED job claiming.

Run with TEST_DATABASE_URL pointing at a disposable PostgreSQL database:
    TEST_DATABASE_URL=postgresql+psycopg://... pytest -q tests/test_notification_outbox_postgres.py
"""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest

from conftest import TestSession, make_user
from app.db import SessionLocal
from app.models import NotificationOutbox
from app.notification_dispatcher import _claim_batch


def test_two_dispatchers_claim_distinct_jobs_concurrently():
    if SessionLocal.kw["bind"].dialect.name != "postgresql":
        pytest.skip("requires PostgreSQL row-level locks and SKIP LOCKED semantics")

    user_id, _, _ = make_user("client")
    with TestSession() as db:
        jobs = [
            NotificationOutbox(
                event_id=f"parallel-claim-{user_id}-{index}",
                user_id=user_id,
                subscription_id=None,
                channel="email",
                title="Campaign Services update",
                body="Sign in to view the latest update.",
                target_url="/client/notifications",
                category="messages",
                status="pending",
                attempts=0,
                max_attempts=6,
            )
            for index in range(2)
        ]
        db.add_all(jobs)
        db.commit()
        job_ids = {job.id for job in jobs}

    barrier = Barrier(2)

    def claim(worker_id):
        barrier.wait(timeout=10)
        return set(_claim_batch(1, worker_id))

    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(claim, "parallel-worker-one")
        second = pool.submit(claim, "parallel-worker-two")
        first_claimed = first.result(timeout=20)
        second_claimed = second.result(timeout=20)

    assert len(first_claimed) == 1
    assert len(second_claimed) == 1
    assert first_claimed.isdisjoint(second_claimed)
    assert first_claimed | second_claimed == job_ids

    with TestSession() as db:
        db.query(NotificationOutbox).filter(NotificationOutbox.id.in_(job_ids)).delete(
            synchronize_session=False
        )
        db.commit()
