

def test_register_creates_user(client):
    resp = client.post(
        "/api/auth/register",
        json={"email": "amy@example.com", "password": "supersecret", "display_name": "Amy"},
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["email"] == "amy@example.com"
    assert body["display_name"] == "Amy"
    assert "password" not in body
    assert "password_hash" not in body


def test_register_duplicate_email_returns_409(client):
    payload = {"email": "amy@example.com", "password": "supersecret", "display_name": "Amy"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409