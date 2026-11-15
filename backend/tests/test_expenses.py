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


# ---- PATCH /api/expenses/{id}：修改花費屬於哪一天 ----


def _new_day(c: TestClient, trip_id: int) -> int:
    return c.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]


def _get_expense(c: TestClient, trip_id: int, expense_id: int) -> dict:
    expenses = c.get(f"/api/trips/{trip_id}/expenses").json()
    return next(e for e in expenses if e["id"] == expense_id)


def test_patch_sets_and_clears_the_day(auth_client: TestClient) -> None:
    trip_id, (alice, bob, _) = _trip_with_members(auth_client)
    day_id = _new_day(auth_client, trip_id)
    created = _post_expense(
        auth_client, trip_id, paid_by=alice, participant_ids=[alice, bob]
    ).json()

    r = auth_client.patch(f"/api/expenses/{created['id']}", json={"day_id": day_id})
    assert r.status_code == 200
    assert r.json()["day_id"] == day_id
    assert r.json()["place_id"] is None
    # 只改歸屬：金額、付款人、分攤都不該被動到
    assert r.json()["splits"] == created["splits"]
    assert r.json()["amount_cents"] == created["amount_cents"]
    assert r.json()["paid_by"] == created["paid_by"]
    # 真的落庫了，不只是回應長得對
    assert _get_expense(auth_client, trip_id, created["id"])["day_id"] == day_id

    r = auth_client.patch(f"/api/expenses/{created['id']}", json={"day_id": None})
    assert r.status_code == 200
    assert r.json()["day_id"] is None
    assert _get_expense(auth_client, trip_id, created["id"])["day_id"] is None


def test_patch_requires_the_day_field(auth_client: TestClient) -> None:
    """空的 body 不能被當成「清除」——少送欄位跟明確送 null 是兩回事。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    day_id = _new_day(auth_client, trip_id)
    created = _post_expense(
        auth_client, trip_id, day_id=day_id, paid_by=alice, participant_ids=[alice]
    ).json()

    r = auth_client.patch(f"/api/expenses/{created['id']}", json={})
    assert r.status_code == 422
    assert _get_expense(auth_client, trip_id, created["id"])["day_id"] == day_id


def test_patch_rejects_a_day_from_another_trip(auth_client: TestClient) -> None:
    """不檢查的話，可以把自己的花費掛到別的行程的某一天上。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    other_trip = auth_client.post("/api/trips", json={"title": "另一個"}).json()["id"]
    outsider_day = _new_day(auth_client, other_trip)
    created = _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice]).json()

    r = auth_client.patch(f"/api/expenses/{created['id']}", json={"day_id": outsider_day})
    assert r.status_code == 404
    assert _get_expense(auth_client, trip_id, created["id"])["day_id"] is None


def test_patch_rejects_a_day_that_does_not_exist(auth_client: TestClient) -> None:
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    created = _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice]).json()

    r = auth_client.patch(f"/api/expenses/{created['id']}", json={"day_id": 999_999})
    assert r.status_code == 404


def test_patch_rejects_an_expense_attached_to_a_place(auth_client: TestClient) -> None:
    """day_id 與 place_id 互斥。掛在地點上的花費不能再指定一天。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    day_id = _new_day(auth_client, trip_id)
    place_id = _place_in(auth_client, trip_id)
    created = _post_expense(
        auth_client, trip_id, place_id=place_id, paid_by=alice, participant_ids=[alice]
    ).json()

    r = auth_client.patch(f"/api/expenses/{created['id']}", json={"day_id": day_id})
    assert r.status_code == 422
    after = _get_expense(auth_client, trip_id, created["id"])
    assert after["day_id"] is None
    assert after["place_id"] == place_id

    # 送 null 也一樣擋：這支 API 只管「不屬於地點的花費是哪一天的」，
    # 掛在地點上的花費不在它的範圍內，不該回一個看起來成功的 200
    r = auth_client.patch(f"/api/expenses/{created['id']}", json={"day_id": None})
    assert r.status_code == 422


def test_patch_on_someone_elses_expense_is_404(
    auth_client: TestClient, other_client: TestClient
) -> None:
    """別人的花費與不存在的花費不可區分（M5 的決定）。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    day_id = _new_day(auth_client, trip_id)
    created = _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice]).json()

    r = other_client.patch(f"/api/expenses/{created['id']}", json={"day_id": day_id})
    assert r.status_code == 404
    r = other_client.patch(f"/api/expenses/{created['id']}", json={"day_id": None})
    assert r.status_code == 404
    assert _get_expense(auth_client, trip_id, created["id"])["day_id"] is None


def test_patch_requires_login(client: TestClient) -> None:
    r = client.patch("/api/expenses/1", json={"day_id": None})
    assert r.status_code == 401


def test_patch_rejects_unknown_fields(auth_client: TestClient) -> None:
    """這支 API 只能改 day_id。順便送金額不能回一個看起來成功的 200。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    day_id = _new_day(auth_client, trip_id)
    created = _post_expense(auth_client, trip_id, paid_by=alice, participant_ids=[alice]).json()

    r = auth_client.patch(
        f"/api/expenses/{created['id']}", json={"day_id": day_id, "amount_cents": 1}
    )
    assert r.status_code == 422
    after = _get_expense(auth_client, trip_id, created["id"])
    assert after["day_id"] is None
    assert after["amount_cents"] == created["amount_cents"]


def test_patch_on_someone_elses_place_attached_expense_is_404_not_422(
    auth_client: TestClient, other_client: TestClient
) -> None:
    """擁有權先於其他檢查。回 422 的話，別人可以用它探測「這個 id 存在而且掛在地點上」。"""
    trip_id, (alice, *_) = _trip_with_members(auth_client)
    place_id = _place_in(auth_client, trip_id)
    created = _post_expense(
        auth_client, trip_id, place_id=place_id, paid_by=alice, participant_ids=[alice]
    ).json()

    r = other_client.patch(f"/api/expenses/{created['id']}", json={"day_id": None})
    assert r.status_code == 404
