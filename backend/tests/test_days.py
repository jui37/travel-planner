from fastapi.testclient import TestClient


def _make_trip(c: TestClient) -> int:
    return c.post("/api/trips", json={"title": "行程"}).json()["id"]


def test_add_days_and_read_back(auth_client: TestClient) -> None:
    trip_id = _make_trip(auth_client)

    r = auth_client.post(f"/api/trips/{trip_id}/days", json={"note": "抵達"})
    assert r.status_code == 201
    assert r.json()["position"] == 1

    r = auth_client.post(f"/api/trips/{trip_id}/days", json={})
    assert r.json()["position"] == 2  # position 自動遞增

    r = auth_client.get(f"/api/trips/{trip_id}")
    assert [d["position"] for d in r.json()["days"]] == [1, 2]
    assert r.json()["days"][0]["note"] == "抵達"


def test_cannot_add_day_to_others_trip(
    auth_client: TestClient, other_client: TestClient
) -> None:
    trip_id = _make_trip(auth_client)
    assert other_client.post(f"/api/trips/{trip_id}/days", json={}).status_code == 404


def test_cannot_touch_others_day(auth_client: TestClient, other_client: TestClient) -> None:
    trip_id = _make_trip(auth_client)
    day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]

    assert other_client.patch(f"/api/days/{day_id}", json={"note": "駭"}).status_code == 404
    assert other_client.delete(f"/api/days/{day_id}").status_code == 404


def test_patch_and_delete_day(auth_client: TestClient) -> None:
    trip_id = _make_trip(auth_client)
    day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]

    r = auth_client.patch(f"/api/days/{day_id}", json={"note": "改過"})
    assert r.status_code == 200
    assert r.json()["note"] == "改過"

    assert auth_client.delete(f"/api/days/{day_id}").status_code == 204
    assert auth_client.get(f"/api/trips/{trip_id}").json()["days"] == []


def test_deleting_trip_cascades_days(auth_client: TestClient) -> None:
    trip_id = _make_trip(auth_client)
    day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]

    auth_client.delete(f"/api/trips/{trip_id}")
    assert auth_client.patch(f"/api/days/{day_id}", json={"note": "x"}).status_code == 404
