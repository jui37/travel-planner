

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


def _login(client, email="amy@example.com", password="supersecret"):
    _register(client, email, password)
    client.post("/api/auth/login", json={"email": email, "password": password})


def test_me_returns_current_user(client):
    _login(client)
    resp = client.get("/api/auth/me")
    assert resp.status_code == 200
    assert resp.json()["email"] == "amy@example.com"


def test_me_without_login_returns_401(client):
    assert client.get("/api/auth/me").status_code == 401


def test_logout_invalidates_session(client):
    _login(client)
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_login_rate_limited_after_repeated_failures(client):
    _register(client)
    for _ in range(10):
        client.post(
            "/api/auth/login", json={"email": "amy@example.com", "password": "wrongwrong"}
        )
    resp = client.post(
        "/api/auth/login", json={"email": "amy@example.com", "password": "supersecret"}
    )
    assert resp.status_code == 429  # 鎖定期間連正確密碼也擋（lockout 的意義）
