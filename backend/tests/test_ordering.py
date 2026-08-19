from fastapi.testclient import TestClient


def _positions_of_days(c: TestClient, trip_id: int) -> list[int]:
    return [d["position"] for d in c.get(f"/api/trips/{trip_id}").json()["days"]]


def _positions_of_places(c: TestClient, trip_id: int, day_index: int) -> list[int]:
    days = c.get(f"/api/trips/{trip_id}").json()["days"]
    return [p["position"] for p in days[day_index]["places"]]


def test_deleting_a_day_renumbers_the_rest(auth_client: TestClient) -> None:
    """M6 的債：刪掉中間或開頭的一天之後，position 不可以有洞。"""
    trip_id = auth_client.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    day_ids = [
        auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"] for _ in range(3)
    ]
    assert _positions_of_days(auth_client, trip_id) == [1, 2, 3]

    auth_client.delete(f"/api/days/{day_ids[0]}")
    assert _positions_of_days(auth_client, trip_id) == [1, 2]

    auth_client.delete(f"/api/days/{day_ids[1]}")
    assert _positions_of_days(auth_client, trip_id) == [1]


def test_deleting_a_place_renumbers_the_rest(auth_client: TestClient) -> None:
    trip_id = auth_client.post("/api/trips", json={"title": "行程"}).json()["id"]
    day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
    place_ids = [
        auth_client.post(f"/api/days/{day_id}/places", json={"name": f"地點{i}"}).json()["id"]
        for i in range(3)
    ]
    assert _positions_of_places(auth_client, trip_id, 0) == [1, 2, 3]

    auth_client.delete(f"/api/places/{place_ids[0]}")
    assert _positions_of_places(auth_client, trip_id, 0) == [1, 2]
