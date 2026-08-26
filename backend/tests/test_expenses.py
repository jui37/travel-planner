from fastapi.testclient import TestClient


def _trip_with_members(c: TestClient) -> tuple[int, list[int]]:
    trip_id = c.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    ids = [
        c.post(f"/api/trips/{trip_id}/members", json={"name": n}).json()["id"]
        for n in ("Alice", "Bob", "Carol")
    ]
    return trip_id, ids


def _post_expense(c: TestClient, trip_id: int, **kwargs: object) -> object:
    body = {"title": "晚餐", "amount_cents": 100, "day_id": None} | kwargs
    return c.post(f"/api/trips/{trip_id}/expenses", json=body)


def test_create_expense_splits_evenly(auth_client: TestClient) -> None:
    trip_id, (alice, bob, carol) = _trip_with_members(auth_client)
    r = _post_expense(
        auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob, carol]
    )
    assert r.status_code == 201
    splits = {s["member_id"]: s["amount_cents"] for s in r.json()["splits"]}
    assert sum(splits.values()) == 100
    assert splits[min(alice, bob, carol)] == 34  # 餘數給最小 id


def test_payer_need_not_be_a_participant(auth_client: TestClient) -> None:
    """Alice 請客但自己沒吃——完全合理，不可以被「順手加的檢查」擋掉。"""
    trip_id, (alice, bob, carol) = _trip_with_members(auth_client)
    r = _post_expense(
        auth_client,
        trip_id,
        title="請客",
        amount_cents=600,
        paid_by=alice,
        participant_ids=[bob, carol],
    )
    assert r.status_code == 201
    splits = {s["member_id"]: s["amount_cents"] for s in r.json()["splits"]}
    assert splits == {bob: 300, carol: 300}


def test_empty_participants_is_rejected(auth_client: TestClient) -> None:
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    r = _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[])
    assert r.status_code == 422


def test_cannot_use_members_from_another_trip(auth_client: TestClient) -> None:
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    other_trip = auth_client.post("/api/trips", json={"title": "另一個"}).json()["id"]
    outsider = auth_client.post(
        f"/api/trips/{other_trip}/members", json={"name": "Outsider"}
    ).json()["id"]

    r = _post_expense(
        auth_client, trip_id, paid_by=alice, participant_ids=[alice, outsider]
    )
    assert r.status_code == 404


def test_day_must_belong_to_the_trip(auth_client: TestClient) -> None:
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    other_trip = auth_client.post("/api/trips", json={"title": "另一個"}).json()["id"]
    other_day = auth_client.post(f"/api/trips/{other_trip}/days", json={}).json()["id"]

    r = _post_expense(
        auth_client, trip_id, day_id=other_day, paid_by=alice, participant_ids=[alice]
    )
    assert r.status_code == 404


def test_deleting_a_member_with_records_returns_409(auth_client: TestClient) -> None:
    """資料庫層是 CASCADE，所以應用層必須明確擋下來並給出可理解的訊息。"""
    trip_id, (alice, bob, _) = _trip_with_members(auth_client)
    _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob])

    r = auth_client.delete(f"/api/members/{alice}")
    assert r.status_code == 409
    assert "記錄" in r.json()["detail"]

    # 只有分攤、沒付過錢的成員也要擋
    assert auth_client.delete(f"/api/members/{bob}").status_code == 409


def test_delete_expense(auth_client: TestClient) -> None:
    trip_id, (alice, bob, _) = _trip_with_members(auth_client)
    expense_id = _post_expense(
        auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob]
    ).json()["id"]

    assert auth_client.delete(f"/api/expenses/{expense_id}").status_code == 204
    assert auth_client.get(f"/api/trips/{trip_id}/expenses").json() == []


def test_others_expenses_are_invisible(
    auth_client: TestClient, other_client: TestClient
) -> None:
    trip_id, (alice, bob, _) = _trip_with_members(auth_client)
    expense_id = _post_expense(
        auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob]
    ).json()["id"]

    assert other_client.get(f"/api/trips/{trip_id}/expenses").status_code == 404
    assert other_client.delete(f"/api/expenses/{expense_id}").status_code == 404


def test_listing_expenses_has_no_n_plus_one(
    auth_client: TestClient, sql_log: list[str]
) -> None:
    """查詢次數不可隨支出筆數成長。

    這個專案的 model 沒有 relationship，分攤是自己查的——
    每筆支出各查一次分攤就是 N+1，而功能測試察覺不到（結果一樣，只是慢）。
    """
    trip_id, (alice, bob, _) = _trip_with_members(auth_client)

    def selects_when_listing() -> int:
        sql_log.clear()
        auth_client.get(f"/api/trips/{trip_id}/expenses")
        return len([s for s in sql_log if s.lstrip().upper().startswith("SELECT")])

    for _ in range(2):
        _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob])
    with_two = selects_when_listing()

    for _ in range(4):
        _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob])
    with_six = selects_when_listing()

    assert with_six == with_two, f"查詢次數隨支出數成長（2 筆 {with_two} 次 → 6 筆 {with_six} 次）"


def _place_in(c: TestClient, trip_id: int) -> int:
    """在這個行程裡開一天、放一個地點，回傳地點 id。"""
    day_id = c.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
    return c.post(f"/api/days/{day_id}/places", json={"name": "祇園"}).json()["id"]


def test_expense_can_be_attached_to_a_place(auth_client: TestClient) -> None:
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    place_id = _place_in(auth_client, trip_id)

    r = _post_expense(
        auth_client, trip_id, place_id=place_id, paid_by=alice, participant_ids=[alice]
    )
    assert r.status_code == 201
    assert r.json()["place_id"] == place_id
    assert r.json()["day_id"] is None


def test_expense_cannot_be_on_a_day_and_a_place_at_once(auth_client: TestClient) -> None:
    """應用層先擋，回 422 並帶看得懂的訊息；資料庫的 CHECK 是第二道。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    day_id = auth_client.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
    place_id = _place_in(auth_client, trip_id)

    r = _post_expense(
        auth_client,
        trip_id,
        day_id=day_id,
        place_id=place_id,
        paid_by=alice,
        participant_ids=[alice],
    )
    assert r.status_code == 422


def test_cannot_use_a_place_from_another_trip(auth_client: TestClient) -> None:
    """不檢查的話，可以把別人行程的地點 id 塞進自己的花費。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    other_trip = auth_client.post("/api/trips", json={"title": "另一個"}).json()["id"]
    outsider_place = _place_in(auth_client, other_trip)

    r = _post_expense(
        auth_client,
        trip_id,
        place_id=outsider_place,
        paid_by=alice,
        participant_ids=[alice],
    )
    assert r.status_code == 404
