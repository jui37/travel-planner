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


def test_list_includes_day_and_place_counts(auth_client: TestClient) -> None:
    trip_id = auth_client.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    for _ in range(2):
        day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
        auth_client.post(f"/api/days/{day_id}/places", json={"name": "地點"})
        auth_client.post(f"/api/days/{day_id}/places", json={"name": "另一個"})
    auth_client.post("/api/trips", json={"title": "空行程"})

    rows = {t["title"]: t for t in auth_client.get("/api/trips").json()}
    assert rows["京都四日"]["day_count"] == 2
    assert rows["京都四日"]["place_count"] == 4
    assert rows["空行程"]["day_count"] == 0
    assert rows["空行程"]["place_count"] == 0


def test_list_query_count_does_not_grow_with_trips(
    auth_client: TestClient, sql_log: list[str]
) -> None:
    """查詢次數必須與行程數量無關。

    刻意不寫死「等於 1」——那會把 auth 的 session 查詢一起算進來，數字很脆弱。
    改成量兩次再比較：常數項自動抵銷，只剩下「有沒有隨資料量成長」這件事。
    """

    def add_trips(start: int, end: int) -> None:
        for i in range(start, end):
            trip_id = auth_client.post("/api/trips", json={"title": f"行程{i}"}).json()["id"]
            auth_client.post(f"/api/trips/{trip_id}/days", json={})

    def selects_when_listing() -> int:
        sql_log.clear()
        auth_client.get("/api/trips")
        return len([s for s in sql_log if s.lstrip().upper().startswith("SELECT")])

    add_trips(0, 2)
    with_two = selects_when_listing()

    add_trips(2, 6)
    with_six = selects_when_listing()

    assert with_six == with_two, (
        f"查詢次數隨行程數成長（2 筆 {with_two} 次 → 6 筆 {with_six} 次）＝N+1"
    )


def test_list_includes_total_spend(auth_client: TestClient) -> None:
    trip_id = auth_client.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    member = auth_client.post(
        f"/api/trips/{trip_id}/members", json={"name": "Alice"}
    ).json()["id"]
    for amount in (12000, 40000):
        auth_client.post(
            f"/api/trips/{trip_id}/expenses",
            json={
                "title": "花費",
                "amount_cents": amount,
                "day_id": None,
                "paid_by": member,
                "participant_ids": [member],
            },
        )
    auth_client.post("/api/trips", json={"title": "空行程"})

    rows = {t["title"]: t for t in auth_client.get("/api/trips").json()}
    assert rows["京都四日"]["total_cents"] == 52000
    # 沒有花費時必須是 0 而不是 null——SUM 在空集合上回的是 NULL
    assert rows["空行程"]["total_cents"] == 0
