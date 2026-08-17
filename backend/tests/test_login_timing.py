import pytest
from fastapi.testclient import TestClient

from app.routers import auth


@pytest.fixture
def verify_calls(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """記錄 argon2 驗證被呼叫了幾次。

    刻意不量實際耗時——那種測試會在 CI 上 flaky。
    要守的性質是「兩條路徑都跑了一次 argon2」，那是可以精確斷言的。
    """
    calls: list[str] = []
    original = auth.verify_password

    def spy(password: str, password_hash: str) -> bool:
        calls.append(password_hash)
        return original(password, password_hash)

    monkeypatch.setattr(auth, "verify_password", spy)
    return calls


def test_missing_account_still_runs_argon2(client: TestClient, verify_calls: list[str]) -> None:
    """帳號不存在時若直接短路，回應會快上數萬倍，等於一個帳號枚舉 oracle。"""
    r = client.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": "whatever123"}
    )
    assert r.status_code == 401
    assert len(verify_calls) == 1, "帳號不存在時沒有燒掉等量時間——時間側通道又出現了"
    assert verify_calls[0] == auth._DUMMY_HASH


def test_existing_account_runs_argon2_against_real_hash(
    client: TestClient, verify_calls: list[str]
) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "amy@example.com", "password": "supersecret", "display_name": "Amy"},
    )
    verify_calls.clear()

    r = client.post(
        "/api/auth/login", json={"email": "amy@example.com", "password": "wrongwrong"}
    )
    assert r.status_code == 401
    assert len(verify_calls) == 1
    assert verify_calls[0] != auth._DUMMY_HASH  # 用的是這個使用者真正的雜湊


def test_both_paths_return_identical_response(client: TestClient) -> None:
    """訊息與狀態碼都不可區分——時間之外，內容也不能洩漏。"""
    client.post(
        "/api/auth/register",
        json={"email": "amy@example.com", "password": "supersecret", "display_name": "Amy"},
    )
    exists = client.post(
        "/api/auth/login", json={"email": "amy@example.com", "password": "wrongwrong"}
    )
    missing = client.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": "wrongwrong"}
    )
    assert exists.status_code == missing.status_code == 401
    assert exists.json() == missing.json()
