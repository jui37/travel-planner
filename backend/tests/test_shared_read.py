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


def _shared_trip_with_money(c: TestClient) -> tuple[int, str, dict[str, int]]:
    """建一個有地點、成員與兩筆花費的行程並分享。

    回傳 (trip_id, slug, {"day": ..., "place": ..., "alice": ..., "bob": ...})
    """
    trip_id = c.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    day_id = c.post(f"/api/trips/{trip_id}/days", json={}).json()["id"]
    place_id = c.post(f"/api/days/{day_id}/places", json={"name": "祇園"}).json()["id"]
    alice = c.post(f"/api/trips/{trip_id}/members", json={"name": "Alice"}).json()["id"]
    bob = c.post(f"/api/trips/{trip_id}/members", json={"name": "Bob"}).json()["id"]

    # 一筆掛地點、一筆掛整天
    c.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "title": "晚餐", "amount_cents": 3200, "day_id": None, "place_id": place_id,
            "paid_by": alice, "participant_ids": [alice, bob],
        },
    )
    c.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "title": "計程車", "amount_cents": 280, "day_id": day_id, "place_id": None,
            "paid_by": bob, "participant_ids": [alice, bob],
        },
    )
    slug = c.post(f"/api/trips/{trip_id}/share").json()["share_slug"]
    return trip_id, slug, {"day": day_id, "place": place_id, "alice": alice, "bob": bob}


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


def test_public_payload_is_exactly_the_declared_whitelist(
    client: TestClient, auth_client: TestClient
) -> None:
    """公開回應的欄位必須完全等於白名單。

    這條測試的價值在於：任何人把欄位加進公開 schema 時它會變紅，逼對方親手
    改這裡——洩漏因此不可能是意外，只可能是一個刻意的動作。

    2026-08-26：這條原本斷言「不含任何 id、不含任何金錢欄位」。使用者明示決定
    讓分享頁顯示金額（spec §6），白名單因此擴大。day 與 place 的 id 是為了讓
    花費能掛回它們才加的；那些 id 在沒有 session cookie 的情況下什麼也做不了，
    所有寫入端點都要經過 deps 的 get_owned_*。
    """
    _, slug, _ = _shared_trip_with_money(auth_client)
    body = client.get(f"/api/shared/{slug}").json()

    assert set(body) == {"title", "start_date", "days", "members", "expenses", "settlement"}
    assert set(body["days"][0]) == {"id", "note", "places"}
    assert set(body["days"][0]["places"][0]) == {"id", "name", "gmaps_url", "note"}
    assert set(body["members"][0]) == {"id", "name"}
    assert set(body["expenses"][0]) == {
        "id", "title", "amount_cents", "day_id", "place_id", "paid_by", "splits"
    }
    assert set(body["settlement"]) == {"balances", "transfers"}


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


def test_public_payload_contains_no_account_information(
    client: TestClient, auth_client: TestClient
) -> None:
    """分享頁開放金額之後，唯一還必須守住的是「不含帳號」。

    trip_members 刻意不連 users（M9 spec §4 決定 5），成員只是名字標籤。
    這條測試把那個性質釘死在原始 JSON 上——連巢狀深處新增的欄位也逃不掉。

    這是 M9 那條「不含任何金錢欄位」的接班人。舊保證作廢時沒有新的接上，
    等於什麼都不守。
    """
    _, slug, _ = _shared_trip_with_money(auth_client)
    raw = client.get(f"/api/shared/{slug}").text.lower()

    for forbidden in ("email", "user_id", "owner_id", "password", "session", "example.com"):
        assert forbidden not in raw, f"公開回應含有「{forbidden}」"


def test_shared_trip_shows_expenses_and_settlement(
    client: TestClient, auth_client: TestClient
) -> None:
    _, slug, ids = _shared_trip_with_money(auth_client)
    body = client.get(f"/api/shared/{slug}").json()

    assert {m["name"] for m in body["members"]} == {"Alice", "Bob"}

    by_title = {e["title"]: e for e in body["expenses"]}
    assert by_title["晚餐"]["place_id"] == ids["place"]
    assert by_title["晚餐"]["day_id"] is None
    assert by_title["計程車"]["day_id"] == ids["day"]
    assert by_title["計程車"]["place_id"] is None
    assert sum(s["amount_cents"] for s in by_title["晚餐"]["splits"]) == 3200

    # Alice 付 3200 分攤 1600、Bob 付 280 分攤 1740 → Bob 欠 Alice 1460
    transfers = body["settlement"]["transfers"]
    assert transfers == [
        {"from_member_id": ids["bob"], "to_member_id": ids["alice"], "amount_cents": 1460}
    ]


def test_shared_read_query_count_does_not_grow_with_expenses(
    client: TestClient, auth_client: TestClient, sql_log: list[str]
) -> None:
    """查詢次數不可隨花費筆數成長。

    既有的 N+1 測試量的是「天數」這個維度。開放金額之後多了「花費筆數」
    這個新維度——不補這條，那個維度就是完全沒被測到的常數。
    """
    trip_id, slug, ids = _shared_trip_with_money(auth_client)

    def selects_for(slug: str) -> int:
        sql_log.clear()
        client.get(f"/api/shared/{slug}")
        return len([s for s in sql_log if s.lstrip().upper().startswith("SELECT")])

    with_two = selects_for(slug)

    for i in range(4):
        auth_client.post(
            f"/api/trips/{trip_id}/expenses",
            json={
                "title": f"雜支{i}", "amount_cents": 100, "day_id": None, "place_id": None,
                "paid_by": ids["alice"], "participant_ids": [ids["alice"], ids["bob"]],
            },
        )
    with_six = selects_for(slug)

    assert with_six == with_two, (
        f"查詢次數隨花費筆數成長（2 筆 {with_two} 次 → 6 筆 {with_six} 次）＝N+1"
    )
