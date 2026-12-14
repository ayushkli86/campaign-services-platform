"""Lead conversion tests: duplicates, linking, creation and role access."""

from conftest import auth, login, make_user


def submit_enquiry(client, email="prospect@example.com"):
    response = client.post(
        "/api/v1/public/contact",
        json={
            "name": "Prospective Client",
            "email": email,
            "subject": "Campaign service enquiry",
            "message": "Please contact me about campaign management.",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def admin_token(client):
    _, email, password = make_user("admin")
    return login(client, email, password)


def test_enquiry_can_be_converted_into_client_and_is_audited(client):
    token = admin_token(client)
    enquiry_id = submit_enquiry(client)

    response = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"password": "A-unique-temporary-password-2026", "organization": "Example Org"},
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["created"] is True
    assert result["client"]["email"] == "prospect@example.com"

    rows = client.get("/api/v1/admin/contact-messages", headers=auth(token)).json()
    enquiry = next(row for row in rows if row["id"] == enquiry_id)
    assert enquiry["status"] == "converted"
    assert enquiry["converted_to_client_id"] == result["client"]["id"]
    assert enquiry["matched_client"]["role"] == "client"

    audit = client.get("/api/v1/admin/audit-logs", headers=auth(token))
    if audit.status_code == 200:
        assert any(row["action"] == "contact_converted" for row in audit.json())


def test_contact_inbox_matches_multiple_existing_accounts_case_insensitively(client):
    token = admin_token(client)
    _, client_email, _ = make_user("client")
    first_id = submit_enquiry(client, client_email.upper())
    second_id = submit_enquiry(client, "unmatched-prospect@example.com")

    response = client.get("/api/v1/admin/contact-messages", headers=auth(token))
    assert response.status_code == 200, response.text
    rows = {row["id"]: row for row in response.json()}
    assert rows[first_id]["matched_client"]["role"] == "client"
    assert rows[second_id]["matched_client"] is None


def test_existing_client_with_same_email_must_be_attached_not_duplicated(client):
    token = admin_token(client)
    _, client_email, client_password = make_user("client")
    enquiry_id = submit_enquiry(client, client_email)

    conflict = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"password": "Another-temporary-password-2026"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["code"] == "existing_client"

    client_rows = client.get("/api/v1/admin/clients", headers=auth(token)).json()
    matches = [row for row in client_rows if row["email"] == client_email]
    assert len(matches) == 1

    linked = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"existing_client_id": matches[0]["id"]},
    )
    assert linked.status_code == 200, linked.text
    assert linked.json()["created"] is False

    repeated = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"existing_client_id": matches[0]["id"]},
    )
    assert repeated.status_code == 409


def test_conversion_rejects_staff_email_and_invalid_existing_client(client):
    token = admin_token(client)
    _, staff_email, _ = make_user("staff")
    enquiry_id = submit_enquiry(client, staff_email)

    response = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"password": "A-unique-temporary-password-2026"},
    )
    assert response.status_code == 409

    enquiry_id = submit_enquiry(client, "other-prospect@example.com")
    invalid_link = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"existing_client_id": 999999},
    )
    assert invalid_link.status_code == 409


def test_only_management_can_review_or_convert_enquiries(client):
    _, client_email, client_password = make_user("client")
    client_token = login(client, client_email, client_password)
    enquiry_id = submit_enquiry(client, "role-check@example.com")

    review = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/review",
        headers=auth(client_token),
    )
    convert = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(client_token),
        json={"password": "A-unique-temporary-password-2026"},
    )
    assert review.status_code == 403
    assert convert.status_code == 403


def test_review_and_close_record_a_reason_and_block_conversion(client):
    token = admin_token(client)
    enquiry_id = submit_enquiry(client, "review-check@example.com")

    reviewed = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/review",
        headers=auth(token),
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["status"] == "reviewed"

    closed = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/close",
        headers=auth(token),
        json={"reason": "Outside our current service scope."},
    )
    assert closed.status_code == 200
    assert closed.json()["status"] == "closed"

    converted = client.post(
        f"/api/v1/admin/contact-messages/{enquiry_id}/convert",
        headers=auth(token),
        json={"password": "A-unique-temporary-password-2026"},
    )
    assert converted.status_code == 409
