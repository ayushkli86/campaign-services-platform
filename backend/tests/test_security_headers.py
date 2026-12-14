def test_api_responses_allow_same_origin_microphone_only(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    policy = response.headers.get("Permissions-Policy", "")
    assert "microphone=(self)" in policy
    assert "microphone=()" not in policy
    assert "camera=()" in policy
    assert "geolocation=()" in policy
    assert response.headers.get("X-Request-ID")
    assert "app;dur=" in response.headers.get("Server-Timing", "")
