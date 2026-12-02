from app.main import app


def test_liveness_and_database_readiness(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    response = client.get("/api/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "database": "connected"}


def test_readiness_fails_closed_without_database_connection(client, monkeypatch):
    def unavailable():
        raise OSError("private database connection details")

    monkeypatch.setattr("app.main.engine.connect", unavailable)
    response = client.get("/api/ready")
    assert response.status_code == 503
    assert response.json() == {"detail": "Service is not ready"}
    assert "private database connection details" not in response.text
