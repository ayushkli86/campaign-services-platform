from conftest import TestSession, auth, login, make_user, register
from app.models import SystemSetting


def test_public_content_is_database_driven_and_admin_only_cms(client):
    services = client.get("/api/v1/public/services").json()
    assert {s["type"] for s in services}.issuperset({"bulk_sms", "video_editing", "custom"})

    settings = client.get("/api/v1/public/settings").json()
    assert settings["currency"] == "NPR" and settings["timezone"] == "Asia/Kathmandu"

    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    client_email, client_password = register(client, "cmsclient")
    client_token = login(client, client_email, client_password)

    assert client.post("/api/v1/admin/portfolio", headers=auth(client_token), json={}).status_code == 403
    draft = client.post("/api/v1/admin/portfolio", headers=auth(admin_token), json={
        "slug": "test-poster-project", "title": "Test Poster Project",
        "service_type": "graphic_design", "summary": "Two poster concepts.",
        "body": "Details of the work.", "cover_path": "", "is_published": False,
    })
    assert draft.status_code == 201, draft.text
    draft_id = draft.json()["id"]
    assert all(p["slug"] != "test-poster-project" for p in client.get("/api/v1/public/portfolio").json())
    assert client.get("/api/v1/public/portfolio/test-poster-project").status_code == 404

    published = client.patch(f"/api/v1/admin/portfolio/{draft_id}", headers=auth(admin_token), json={
        "slug": "test-poster-project", "title": "Test Poster Project",
        "service_type": "graphic_design", "summary": "Two poster concepts.",
        "body": "Details of the work.", "cover_path": "", "is_published": True,
    })
    assert published.status_code == 200 and published.json()["is_published"] is True
    assert any(p["slug"] == "test-poster-project" for p in client.get("/api/v1/public/portfolio").json())
    assert client.get("/api/v1/public/portfolio/test-poster-project").status_code == 200

    announcement = client.post("/api/v1/admin/announcements", headers=auth(admin_token), json={
        "title": "Office closed on Friday", "body": "Support resumes Saturday.",
        "is_published": True, "published_at": None,
    })
    assert announcement.status_code == 201, announcement.text
    assert any(a["title"] == "Office closed on Friday"
               for a in client.get("/api/v1/public/announcements").json())

    category = client.post("/api/v1/admin/categories", headers=auth(admin_token), json={
        "type": "web_design", "name": "Web design", "description": "Landing pages.",
        "is_active": True, "sort_order": 7,
    })
    assert category.status_code == 201, category.text
    assert any(s["type"] == "web_design" for s in client.get("/api/v1/public/services").json())


def test_contact_form_and_settings_are_protected(client):
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    client_email, client_password = register(client, "contactclient")
    client_token = login(client, client_email, client_password)

    message = client.post("/api/v1/public/contact", json={
        "name": "Visitor One", "email": "visitor@example.com",
        "subject": "Question about pricing", "message": "Please send your rate card.",
    })
    assert message.status_code == 201, message.text
    inbox = client.get("/api/v1/admin/contact-messages", headers=auth(admin_token)).json()
    assert any(m["subject"] == "Question about pricing" for m in inbox)
    assert client.get("/api/v1/admin/contact-messages", headers=auth(client_token)).status_code == 403

    assert client.patch("/api/v1/admin/settings", headers=auth(client_token),
                        json=[{"key": "business_name", "value": "Hacked"}]).status_code == 403
    updated = client.patch("/api/v1/admin/settings", headers=auth(admin_token),
                           json=[{"key": "business_name", "value": "Verified Business"}])
    assert updated.status_code == 200
    assert client.get("/api/v1/public/settings").json()["business_name"] == "Verified Business"


def test_sms_credits_report_disabled_without_configured_token(client):
    admin_email, admin_password = make_user("admin")[1:]
    token = login(client, admin_email, admin_password)
    response = client.get("/api/v1/admin/aakashsms/credits", headers=auth(token))
    assert response.status_code == 200
    assert response.json() == {
        "enabled": False,
        "status": "disabled",
        "message": "AakashSMS token is not configured; live sending and credit checks are disabled",
    }


def test_admin_settings_never_expose_integration_tokens(client):
    admin_email, admin_password = make_user("admin")[1:]
    token = login(client, admin_email, admin_password)

    configured = client.patch(
        "/api/v1/admin/sms-gateway",
        headers=auth(token),
        json={"token": "do-not-return-this-secret"},
    )
    assert configured.status_code == 200, configured.text
    assert configured.json()["token_configured"] is True

    settings = client.get("/api/v1/admin/settings", headers=auth(token))
    assert settings.status_code == 200
    assert "sms_gateway_token" not in settings.json()
    assert "do-not-return-this-secret" not in settings.text

    update = client.patch(
        "/api/v1/admin/settings",
        headers=auth(token),
        json=[{"key": "sms_gateway_token", "value": "another-secret"}],
    )
    assert update.status_code == 400
    assert "dedicated integration settings" in update.json()["detail"]

    with TestSession() as db:
        db.query(SystemSetting).filter_by(key="sms_gateway_token").delete()
        db.commit()


def test_email_integration_status_exposes_configuration_only(client, monkeypatch):
    from app.config import settings
    from conftest import auth, login, make_user

    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    monkeypatch.setattr(settings, "smtp_host", "smtp.private.example")
    monkeypatch.setattr(settings, "smtp_from", "private-sender@example.com")
    monkeypatch.setattr(settings, "smtp_username", "private-user")
    monkeypatch.setattr(settings, "smtp_password", "private-password")
    monkeypatch.setattr(settings, "public_app_url", "https://portal.example.com")
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr(settings, "smtp_ssl", False)

    response = client.get("/api/v1/admin/email/status", headers=auth(admin_token))
    assert response.status_code == 200
    assert response.json() == {
        "configured": True,
        "transport": "SMTP",
        "secure_transport": True,
        "sender_configured": True,
        "public_url_configured": True,
    }
    assert "private-password" not in response.text
    assert "private-user" not in response.text
    assert "private-sender@example.com" not in response.text

    _, manager_email, manager_password = make_user("manager")
    manager_token = login(client, manager_email, manager_password)
    assert client.get("/api/v1/admin/email/status", headers=auth(manager_token)).status_code == 403
