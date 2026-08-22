from fastapi.testclient import TestClient


def _shared_trip(c: TestClient) -> tuple[int, str]:
    """建一個有 2 天、第一天 2 個地點的行程並分享，回傳 (trip_id, slug)。"""
    trip_id = c.post(
        "/api/trips", json={"title": "京都四日", "start_date": "2026-11-03"}
    ).json()["id"]
    day_ids = [c.post(f"/api/trips/{trip_id}/days", json={}).json()["id"] for _ in range(2)]
    c.patch(f"/api/days/{day_ids[0]}", json={"note": "第一天走市區"})
    for name in ("伏見稻荷大社", "錦市場"):
        c.post(f"/api/days/{day_ids[0]}/places", json={"name": name, "note": "備註"})
    slug = c.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    return trip_id, slug


def test_anyone_can_read_a_shared_trip(client: TestClient, auth_client: TestClient) -> None:
    """client 這個 fixture 沒有登入——公開端點必須不需認證。"""
    _, slug = _shared_trip(auth_client)

    r = client.get(f"/api/shared/{slug}")
    assert r.status_code == 200
    body = r.json()
    assert body["title"] == "京都四日"
    assert body["start_date"] == "2026-11-03"
    assert len(body["days"]) == 2
    assert [p["name"] for p in body["days"][0]["places"]] == ["伏見稻荷大社", "錦市場"]
    assert body["days"][0]["note"] == "第一天走市區"


def test_public_payload_leaks_no_identifiers(client: TestClient, auth_client: TestClient) -> None:
    """公開回應不可含任何 id 或擁有者資訊。

    這條守的不只是今天的欄位——它會在未來有人把私有欄位加進公開 schema 時變紅。
    """
    _, slug = _shared_trip(auth_client)
    body = client.get(f"/api/shared/{slug}").json()

    assert set(body) == {"title", "start_date", "days"}
    assert set(body["days"][0]) == {"note", "places"}
    assert set(body["days"][0]["places"][0]) == {"name", "gmaps_url", "note"}


def test_revoked_slug_returns_404(client: TestClient, auth_client: TestClient) -> None:
    trip_id, slug = _shared_trip(auth_client)
    assert client.get(f"/api/shared/{slug}").status_code == 200

    auth_client.delete(f"/api/trips/{trip_id}/share")
    assert client.get(f"/api/shared/{slug}").status_code == 404


def test_unknown_slug_returns_404(client: TestClient) -> None:
    assert client.get("/api/shared/definitely-not-a-real-slug").status_code == 404


def test_response_is_not_cacheable(client: TestClient, auth_client: TestClient) -> None:
    """被中間層快取住的話，撤銷之後那份快取仍然可讀。"""
    _, slug = _shared_trip(auth_client)
    r = client.get(f"/api/shared/{slug}")
    assert r.headers["cache-control"] == "no-store"


def test_shared_read_has_no_n_plus_one(
    client: TestClient, auth_client: TestClient, sql_log: list[str]
) -> None:
    """查詢次數不可隨天數成長。"""

    def selects_for(slug: str) -> int:
        sql_log.clear()
        client.get(f"/api/shared/{slug}")
        return len([s for s in sql_log if s.lstrip().upper().startswith("SELECT")])

    trip_id = auth_client.post("/api/trips", json={"title": "行程"}).json()["id"]
    for _ in range(2):
        day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
        auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點"})
    slug = auth_client.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    with_two = selects_for(slug)

    for _ in range(4):
        day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
        auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點"})
    with_six = selects_for(slug)

    assert with_six == with_two, f"查詢次數隨天數成長（2 天 {with_two} 次 → 6 天 {with_six} 次）"
