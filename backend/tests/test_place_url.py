import pytest
from fastapi.testclient import TestClient


def _day(client: TestClient) -> int:
    trip_id = client.post("/api/trips", json={"title": "行程"}).json()["id"]
    return client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "JavaScript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "vbscript:msgbox(1)",
        "file:///etc/passwd",
        "not-a-url",
    ],
)
def test_dangerous_urls_are_rejected(auth_client: TestClient, url: str) -> None:
    """擋在寫入端。存進去了，前端每個渲染點都得記得防——那遲早會漏。"""
    day_id = _day(auth_client)
    r = auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點", "gmaps_url": url})
    assert r.status_code == 422, f"{url} 竟然存得進去"


@pytest.mark.parametrize(
    "url",
    [
        "https://maps.app.goo.gl/abc123",
        "https://www.google.com/maps/place/%E6%9D%B1%E4%BA%AC%E9%A7%85",
        "http://example.com/a?b=c#d",
    ],
)
def test_normal_urls_are_accepted_unchanged(auth_client: TestClient, url: str) -> None:
    """正常連結必須原封不動存回去——不可以被正規化（例如被補上結尾斜線）。"""
    day_id = _day(auth_client)
    r = auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點", "gmaps_url": url})
    assert r.status_code == 201
    assert r.json()["gmaps_url"] == url


def test_empty_and_null_stay_null(auth_client: TestClient) -> None:
    day_id = _day(auth_client)
    for value in (None, ""):
        r = auth_client.post(
            f"/api/days/{day_id}/places", json={"name": "地點", "gmaps_url": value}
        )
        assert r.status_code == 201
        assert r.json()["gmaps_url"] is None


def test_patch_is_validated_too(auth_client: TestClient) -> None:
    """PATCH 是第二條寫入路徑，漏掉它等於沒擋。"""
    day_id = _day(auth_client)
    place_id = auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點"}).json()["id"]
    r = auth_client.patch(f"/api/places/{place_id}", json={"gmaps_url": "javascript:alert(1)"})
    assert r.status_code == 422
