from fastapi.testclient import TestClient


def _trip(c: TestClient) -> int:
    return c.post("/api/trips", json={"title": "京都四日"}).json()["id"]


def test_create_share_link_returns_slug(auth_client: TestClient) -> None:
    trip_id = _trip(auth_client)
    r = auth_client.post(f"/api/trips/{trip_id}/share")
    assert r.status_code == 200
    assert len(r.json()["share_slug"]) >= 16  # token_urlsafe(12) 產生 16 字元


def test_create_share_link_is_idempotent(auth_client: TestClient) -> None:
    """按兩次「分享」不該讓剛複製的連結失效。"""
    trip_id = _trip(auth_client)
    first = auth_client.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    second = auth_client.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    assert first == second


def test_trip_detail_exposes_share_slug_to_owner(auth_client: TestClient) -> None:
    trip_id = _trip(auth_client)
    assert auth_client.get(f"/api/trips/{trip_id}").json()["share_slug"] is None

    slug = auth_client.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    assert auth_client.get(f"/api/trips/{trip_id}").json()["share_slug"] == slug


def test_revoke_clears_the_slug(auth_client: TestClient) -> None:
    trip_id = _trip(auth_client)
    auth_client.post(f"/api/trips/{trip_id}/share")

    assert auth_client.delete(f"/api/trips/{trip_id}/share").status_code == 204
    assert auth_client.get(f"/api/trips/{trip_id}").json()["share_slug"] is None


def test_revoke_is_idempotent(auth_client: TestClient) -> None:
    """本來就沒分享也算成功——撤銷的語意是「確保它沒被分享」。"""
    trip_id = _trip(auth_client)
    assert auth_client.delete(f"/api/trips/{trip_id}/share").status_code == 204
    assert auth_client.delete(f"/api/trips/{trip_id}/share").status_code == 204


def test_resharing_produces_a_different_slug(auth_client: TestClient) -> None:
    """撤銷不可逆——舊連結不會因為重新開啟而復活。"""
    trip_id = _trip(auth_client)
    first = auth_client.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    auth_client.delete(f"/api/trips/{trip_id}/share")
    second = auth_client.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    assert first != second


def test_cannot_share_someone_elses_trip(
    auth_client: TestClient, other_client: TestClient
) -> None:
    trip_id = _trip(auth_client)
    assert other_client.post(f"/api/trips/{trip_id}/share").status_code == 404
    assert other_client.delete(f"/api/trips/{trip_id}/share").status_code == 404
