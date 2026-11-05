import pytest
from fastapi.testclient import TestClient

from app.config import settings


def test_health_reports_dev_version_by_default(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok", "version": "dev"}


def test_health_reports_configured_version(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    sha = "0123456789abcdef0123456789abcdef01234567"
    monkeypatch.setattr(settings, "app_version", sha)
    assert client.get("/api/health").json() == {"status": "ok", "version": sha}
