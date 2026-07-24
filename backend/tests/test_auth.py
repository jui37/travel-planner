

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


def _register(client, email="amy@example.com", password="supersecret"):
    client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "display_name": "Amy"},
    )


def test_login_sets_session_cookie(client):
    _register(client)
    resp = client.post(
        "/api/auth/login", json={"email": "amy@example.com", "password": "supersecret"}
    )
    assert resp.status_code == 200
    assert "session_token" in resp.cookies


def test_login_wrong_password_returns_401(client):
    _register(client)
    resp = client.post(
        "/api/auth/login", json={"email": "amy@example.com", "password": "wrongwrong"}
    )
    assert resp.status_code == 401
    assert "session_token" not in resp.cookies