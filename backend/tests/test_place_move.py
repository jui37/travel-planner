from fastapi.testclient import TestClient


def _setup(c: TestClient) -> tuple[int, list[int], list[int]]:
    """回傳 (trip_id, day_ids, place_ids)；地點 A/B/C 全部建在第一天。"""
    trip_id = c.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    day_ids = [c.post(f"/api/trips/{trip_id}/days", json={}).json()["id"] for _ in range(2)]
    place_ids = [
        c.post(f"/api/days/{day_ids[0]}/places", json={"name": name}).json()["id"]
        for name in ("A", "B", "C")
    ]
    return trip_id, day_ids, place_ids


def _names(c: TestClient, trip_id: int, day_index: int) -> list[str]:
    days = c.get(f"/api/trips/{trip_id}").json()["days"]
    return [p["name"] for p in days[day_index]["places"]]


def _positions(c: TestClient, trip_id: int, day_index: int) -> list[int]:
    days = c.get(f"/api/trips/{trip_id}").json()["days"]
    return [p["position"] for p in days[day_index]["places"]]


def test_move_within_day_to_the_end(auth_client: TestClient) -> None:
    trip_id, day_ids, place_ids = _setup(auth_client)
    r = auth_client.patch(
        f"/api/places/{place_ids[0]}/move", json={"day_id": day_ids[0], "position": 3}
    )
    assert r.status_code == 204
    assert _names(auth_client, trip_id, 0) == ["B", "C", "A"]
    assert _positions(auth_client, trip_id, 0) == [1, 2, 3]


def test_move_within_day_to_the_front(auth_client: TestClient) -> None:
    trip_id, day_ids, place_ids = _setup(auth_client)
    auth_client.patch(
        f"/api/places/{place_ids[2]}/move", json={"day_id": day_ids[0], "position": 1}
    )
    assert _names(auth_client, trip_id, 0) == ["C", "A", "B"]
    assert _positions(auth_client, trip_id, 0) == [1, 2, 3]


def test_move_to_another_empty_day(auth_client: TestClient) -> None:
    """空的目標容器是最容易漏掉的邊界。"""
    trip_id, day_ids, place_ids = _setup(auth_client)
    auth_client.patch(
        f"/api/places/{place_ids[1]}/move", json={"day_id": day_ids[1], "position": 1}
    )
    assert _names(auth_client, trip_id, 0) == ["A", "C"]
    assert _positions(auth_client, trip_id, 0) == [1, 2]
    assert _names(auth_client, trip_id, 1) == ["B"]
    assert _positions(auth_client, trip_id, 1) == [1]


def test_position_is_clamped_not_rejected(auth_client: TestClient) -> None:
    """前端資料可能稍微過期，但意圖明確（放最後面）——夾住而不是報錯。"""
    trip_id, day_ids, place_ids = _setup(auth_client)
    assert (
        auth_client.patch(
            f"/api/places/{place_ids[0]}/move", json={"day_id": day_ids[0], "position": 999}
        ).status_code
        == 204
    )
    assert _names(auth_client, trip_id, 0) == ["B", "C", "A"]

    assert (
        auth_client.patch(
            f"/api/places/{place_ids[0]}/move", json={"day_id": day_ids[0], "position": 0}
        ).status_code
        == 204
    )
    assert _names(auth_client, trip_id, 0) == ["A", "B", "C"]


def test_cannot_move_into_another_trip(auth_client: TestClient) -> None:
    _, _, place_ids = _setup(auth_client)
    other_trip = auth_client.post("/api/trips", json={"title": "另一個行程"}).json()["id"]
    other_day = auth_client.post(f"/api/trips/{other_trip}/days", json={}).json()["id"]

    r = auth_client.patch(
        f"/api/places/{place_ids[0]}/move", json={"day_id": other_day, "position": 1}
    )
    assert r.status_code == 404


def test_cannot_move_someone_elses_place(
    auth_client: TestClient, other_client: TestClient
) -> None:
    _, day_ids, place_ids = _setup(auth_client)
    r = other_client.patch(
        f"/api/places/{place_ids[0]}/move", json={"day_id": day_ids[0], "position": 1}
    )
    assert r.status_code == 404


def test_cannot_move_into_someone_elses_day(
    auth_client: TestClient, other_client: TestClient
) -> None:
    _, _, place_ids = _setup(auth_client)
    victim_trip = other_client.post("/api/trips", json={"title": "別人的"}).json()["id"]
    victim_day = other_client.post(f"/api/trips/{victim_trip}/days", json={}).json()["id"]

    r = auth_client.patch(
        f"/api/places/{place_ids[0]}/move", json={"day_id": victim_day, "position": 1}
    )
    assert r.status_code == 404
