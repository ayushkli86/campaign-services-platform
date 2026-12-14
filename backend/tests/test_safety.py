def test_client_submission_never_sends_sms():
    # Architectural acceptance assertion: client route only persists request.
    # Live provider adapter is only invoked by protected admin execute endpoint.
    source = open("app/main.py", encoding="utf-8").read()
    client_route = source.split('@app.post("/api/v1/client/sms-requests")', 1)[1].split('@app.get', 1)[0]
    assert "AakashSMS" not in client_route
    assert "No SMS has been sent" in client_route


def test_ambiguous_submission_is_not_auto_retried():
    source = open("app/main.py", encoding="utf-8").read()
    assert 'campaign.status = "unknown"' in source
    assert "Do not retry until reconciled with provider" in source
    assert "def _persist_sms_unknown" in source
    assert "with SessionLocal() as db" in source
    assert "with_for_update()" in source
