from fastapi.testclient import TestClient


def test_create_and_list_trip(auth_client: TestClient) -> None:
    r = auth_client.post("/api/trips", json={"title": "東京五日", "start_date": "2026-09-01"})
    assert r.status_code == 201
    body = r.json()
    assert body["title"] == "東京五日"
    assert body["start_date"] == "2026-09-01"

    r = auth_client.get("/api/trips")
    assert r.status_code == 200
    assert [t["title"] for t in r.json()] == ["東京五日"]


def test_requires_login(client: TestClient) -> None:
    assert client.get("/api/trips").status_code == 401
    assert client.post("/api/trips", json={"title": "x"}).status_code == 401


def test_others_trip_is_invisible(auth_client: TestClient, other_client: TestClient) -> None:
    trip_id = auth_client.post("/api/trips", json={"title": "我的"}).json()["id"]

    # 別人的行程與不存在的行程，回應必須完全一樣
    assert other_client.get(f"/api/trips/{trip_id}").status_code == 404
    assert other_client.get("/api/trips/999999").status_code == 404
    assert other_client.patch(f"/api/trips/{trip_id}", json={"title": "駭"}).status_code == 404
    assert other_client.delete(f"/api/trips/{trip_id}").status_code == 404

    # 別人的清單裡看不到
    assert other_client.get("/api/trips").json() == []


def test_patch_only_changes_given_fields(auth_client: TestClient) -> None:
    trip_id = auth_client.post(
        "/api/trips", json={"title": "原標題", "start_date": "2026-09-01"}
    ).json()["id"]

    r = auth_client.patch(f"/api/trips/{trip_id}", json={"title": "新標題"})
    assert r.status_code == 200
    assert r.json()["title"] == "新標題"
    assert r.json()["start_date"] == "2026-09-01"  # 沒給的欄位不能被清空


def test_delete_trip(auth_client: TestClient) -> None:
    trip_id = auth_client.post("/api/trips", json={"title": "要刪的"}).json()["id"]
    assert auth_client.delete(f"/api/trips/{trip_id}").status_code == 204
    assert auth_client.get(f"/api/trips/{trip_id}").status_code == 404
