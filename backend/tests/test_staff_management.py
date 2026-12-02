from conftest import auth, login, make_user


def _admin_session(client):
    _, email, password = make_user("admin")
    return login(client, email, password)


def test_staff_update_rejects_string_boolean_and_preserves_account(client):
    admin_token = _admin_session(client)
    staff_id, _, _ = make_user("staff")

    response = client.patch(
        f"/api/v1/admin/staff/{staff_id}",
        headers=auth(admin_token),
        json={"is_active": "false"},
    )
    assert response.status_code == 422

    rows = client.get("/api/v1/admin/staff", headers=auth(admin_token))
    staff = next(row for row in rows.json() if row["id"] == staff_id)
    assert staff["is_active"] is True


def test_admin_cannot_deactivate_or_change_own_role(client):
    admin_token = _admin_session(client)
    admin_id = int(client.get("/api/v1/auth/me", headers=auth(admin_token)).json()["id"])

    deactivate = client.patch(
        f"/api/v1/admin/staff/{admin_id}",
        headers=auth(admin_token),
        json={"is_active": False},
    )
    assert deactivate.status_code == 409

    demote = client.patch(
        f"/api/v1/admin/staff/{admin_id}",
        headers=auth(admin_token),
        json={"role": "staff"},
    )
    assert demote.status_code == 409


def test_only_super_admin_can_grant_or_modify_super_admin(client):
    admin_token = _admin_session(client)
    staff_id, _, _ = make_user("staff")
    super_admin_id, _, _ = make_user("super_admin")

    elevate = client.patch(
        f"/api/v1/admin/staff/{staff_id}",
        headers=auth(admin_token),
        json={"role": "super_admin"},
    )
    assert elevate.status_code == 403

    modify = client.patch(
        f"/api/v1/admin/staff/{super_admin_id}",
        headers=auth(admin_token),
        json={"is_active": False},
    )
    assert modify.status_code == 403


def test_staff_update_rejects_unknown_fields_and_empty_payload(client):
    admin_token = _admin_session(client)
    staff_id, _, _ = make_user("staff")

    unknown = client.patch(
        f"/api/v1/admin/staff/{staff_id}",
        headers=auth(admin_token),
        json={"is_active": True, "password_hash": "attacker-controlled"},
    )
    assert unknown.status_code == 422

    empty = client.patch(
        f"/api/v1/admin/staff/{staff_id}",
        headers=auth(admin_token),
        json={},
    )
    assert empty.status_code == 422
