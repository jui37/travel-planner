from fastapi.testclient import TestClient


def _make_day(c: TestClient) -> tuple[int, int]:
    trip_id = c.post("/api/trips", json={"title": "行程"}).json()["id"]
    day_id = c.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
    return trip_id, day_id


def test_add_places_and_read_nested(auth_client: TestClient) -> None:
    trip_id, day_id = _make_day(auth_client)

    r = auth_client.post(
        f"/api/days/{day_id}/places",
        json={"name": "淺草寺", "gmaps_url": "https://maps.app.goo.gl/x"},
    )
    assert r.status_code == 201
    assert r.json()["position"] == 1
    assert r.json()["name"] == "淺草寺"

    auth_client.post(f"/api/days/{day_id}/places", json={"name": "晴空塔"})

    body = auth_client.get(f"/api/trips/{trip_id}").json()
    assert [p["name"] for p in body["days"][0]["places"]] == ["淺草寺", "晴空塔"]


def test_cannot_add_place_to_others_day(
    auth_client: TestClient, other_client: TestClient
) -> None:
    _, day_id = _make_day(auth_client)
    r = other_client.post(f"/api/days/{day_id}/places", json={"name": "駭"})
    assert r.status_code == 404


def test_cannot_touch_others_place(
    auth_client: TestClient, other_client: TestClient
) -> None:
    _, day_id = _make_day(auth_client)
    place_id = auth_client.post(
        f"/api/days/{day_id}/places", json={"name": "淺草寺"}
    ).json()["id"]

    assert other_client.patch(f"/api/places/{place_id}", json={"name": "駭"}).status_code == 404
    assert other_client.delete(f"/api/places/{place_id}").status_code == 404


def test_patch_and_delete_place(auth_client: TestClient) -> None:
    _, day_id = _make_day(auth_client)
    place_id = auth_client.post(
        f"/api/days/{day_id}/places", json={"name": "淺草寺", "note": "早上去"}
    ).json()["id"]

    r = auth_client.patch(f"/api/places/{place_id}", json={"name": "淺草寺（改）"})
    assert r.status_code == 200
    assert r.json()["name"] == "淺草寺（改）"
    assert r.json()["note"] == "早上去"

    assert auth_client.delete(f"/api/places/{place_id}").status_code == 204


def test_nested_read_is_not_n_plus_one(
    auth_client: TestClient, sql_log: list[str]
) -> None:
    """天數變多時，查 places 的次數必須維持 1——不能每天各查一次。"""
    trip_id = auth_client.post("/api/trips", json={"title": "行程"}).json()["id"]
    for _ in range(5):
        day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
        auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點"})

    sql_log.clear()
    body = auth_client.get(f"/api/trips/{trip_id}").json()

    assert len(body["days"]) == 5
    place_selects = [
        s
        for s in sql_log
        if s.lstrip().upper().startswith("SELECT") and "places" in s.lower()
    ]
    assert len(place_selects) == 1, f"預期 1 次查詢，實際 {len(place_selects)} 次"


def test_deleting_day_cascades_places(auth_client: TestClient) -> None:
    _, day_id = _make_day(auth_client)
    place_id = auth_client.post(f"/api/days/{day_id}/places", json={"name": "x"}).json()["id"]

    auth_client.delete(f"/api/days/{day_id}")
    assert auth_client.patch(f"/api/places/{place_id}", json={"name": "y"}).status_code == 404
