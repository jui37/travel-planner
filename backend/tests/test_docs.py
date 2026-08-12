from fastapi.testclient import TestClient

from app.main import _docs_kwargs


def test_docs_kwargs_disabled_closes_all_three_endpoints() -> None:
    assert _docs_kwargs(False) == {"docs_url": None, "redoc_url": None, "openapi_url": None}


def test_docs_kwargs_enabled_keeps_fastapi_defaults() -> None:
    assert _docs_kwargs(True) == {}


def test_docs_are_reachable_by_default(client: TestClient) -> None:
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200
