from fastapi.testclient import TestClient


def _trip_with_members(c: TestClient, names: tuple[str, ...]) -> tuple[int, list[int]]:
    trip_id = c.post("/api/trips", json={"title": "京都四日"}).json()["id"]
    ids = [
        c.post(f"/api/trips/{trip_id}/members", json={"name": n}).json()["id"] for n in names
    ]
    return trip_id, ids


def test_settlement_of_a_simple_trip(auth_client: TestClient) -> None:
    """Alice 付 600 三人均分 → Bob 與 Carol 各欠 200。"""
    trip_id, (alice, bob, carol) = _trip_with_members(auth_client, ("Alice", "Bob", "Carol"))
    auth_client.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "title": "晚餐",
            "amount_cents": 600,
            "day_id": None,
            "paid_by": alice,
            "participant_ids": [alice, bob, carol],
        },
    )

    body = auth_client.get(f"/api/trips/{trip_id}/settlement").json()

    nets = {b["member_id"]: b["net_cents"] for b in body["balances"]}
    assert nets == {alice: 400, bob: -200, carol: -200}
    assert sum(nets.values()) == 0

    transfers = {
        (t["from_member_id"], t["to_member_id"]): t["amount_cents"] for t in body["transfers"]
    }
    assert transfers == {(bob, alice): 200, (carol, alice): 200}


def test_settlement_includes_member_names(auth_client: TestClient) -> None:
    trip_id, _ = _trip_with_members(auth_client, ("Alice",))
    body = auth_client.get(f"/api/trips/{trip_id}/settlement").json()
    assert body["balances"][0]["name"] == "Alice"


def test_settlement_with_no_expenses_is_all_zero(auth_client: TestClient) -> None:
    trip_id, _ = _trip_with_members(auth_client, ("Alice", "Bob"))
    body = auth_client.get(f"/api/trips/{trip_id}/settlement").json()
    assert all(b["net_cents"] == 0 for b in body["balances"])
    assert body["transfers"] == []


def test_payer_who_did_not_participate_is_owed_everything(auth_client: TestClient) -> None:
    """Alice 請客沒吃：付 600、分攤 0 → 淨額 +600。"""
    trip_id, (alice, bob, carol) = _trip_with_members(auth_client, ("Alice", "Bob", "Carol"))
    auth_client.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "title": "請客",
            "amount_cents": 600,
            "day_id": None,
            "paid_by": alice,
            "participant_ids": [bob, carol],
        },
    )

    nets = {
        b["member_id"]: b["net_cents"]
        for b in auth_client.get(f"/api/trips/{trip_id}/settlement").json()["balances"]
    }
    assert nets == {alice: 600, bob: -300, carol: -300}


def test_settlement_query_count_does_not_grow_with_expenses(
    auth_client: TestClient, sql_log: list[str]
) -> None:
    trip_id, (alice, bob) = _trip_with_members(auth_client, ("Alice", "Bob"))

    def selects() -> int:
        sql_log.clear()
        auth_client.get(f"/api/trips/{trip_id}/settlement")
        return len([s for s in sql_log if s.lstrip().upper().startswith("SELECT")])

    def add_expenses(n: int) -> None:
        for _ in range(n):
            auth_client.post(
                f"/api/trips/{trip_id}/expenses",
                json={
                    "title": "餐",
                    "amount_cents": 100,
                    "day_id": None,
                    "paid_by": alice,
                    "participant_ids": [alice, bob],
                },
            )

    add_expenses(2)
    with_two = selects()
    add_expenses(4)
    assert selects() == with_two


def test_others_settlement_is_invisible(
    auth_client: TestClient, other_client: TestClient
) -> None:
    trip_id, _ = _trip_with_members(auth_client, ("Alice",))
    assert other_client.get(f"/api/trips/{trip_id}/settlement").status_code == 404


def test_balance_shows_what_each_member_paid_and_owed(auth_client: TestClient) -> None:
    """Alice 付 600 兩人均分：Alice 付 600 分攤 300，Bob 付 0 分攤 300。"""
    trip_id, (alice, bob) = _trip_with_members(auth_client, ("Alice", "Bob"))
    auth_client.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "title": "晚餐",
            "amount_cents": 600,
            "day_id": None,
            "paid_by": alice,
            "participant_ids": [alice, bob],
        },
    )

    rows = {
        b["member_id"]: b
        for b in auth_client.get(f"/api/trips/{trip_id}/settlement").json()["balances"]
    }
    assert rows[alice]["paid_cents"] == 600
    assert rows[alice]["owed_cents"] == 300
    assert rows[bob]["paid_cents"] == 0
    assert rows[bob]["owed_cents"] == 300


def test_paid_minus_owed_equals_net_for_everyone(auth_client: TestClient) -> None:
    """不變條件：每個人的 paid - owed 必須等於 net。

    這條擋的是「回傳了但接錯欄位」。只驗單一數字的話，把 paid 跟 owed 接反了
    測試照樣會綠——兩個都是正數，淨額只是變號而已。
    """
    trip_id, (alice, bob, carol) = _trip_with_members(auth_client, ("Alice", "Bob", "Carol"))
    # 金額刻意選會產生餘數的（100 ÷ 3）與付款人各不相同的組合
    for title, amount, payer, parts in [
        ("門票", 100, alice, [alice, bob, carol]),
        ("晚餐", 3200, bob, [alice, bob, carol]),
        ("計程車", 280, carol, [alice, bob]),
        ("請客", 600, alice, [bob, carol]),
    ]:
        auth_client.post(
            f"/api/trips/{trip_id}/expenses",
            json={
                "title": title,
                "amount_cents": amount,
                "day_id": None,
                "paid_by": payer,
                "participant_ids": parts,
            },
        )

    balances = auth_client.get(f"/api/trips/{trip_id}/settlement").json()["balances"]
    for b in balances:
        assert b["paid_cents"] - b["owed_cents"] == b["net_cents"], b


def test_everyones_paid_adds_up_to_the_total_spend(auth_client: TestClient) -> None:
    """不變條件：所有人 paid 的總和 == 這趟的總花費。

    注意它跟上一條擋的是**不同的錯**：這條擋的是「有花費沒被算進去」。
    它擋不到 paid/owed 接反——因為 owed 的總和剛好也等於總花費。
    兩條都要有。
    """
    trip_id, (alice, bob) = _trip_with_members(auth_client, ("Alice", "Bob"))
    for amount, payer in ((1200, alice), (4000, bob), (350, alice)):
        auth_client.post(
            f"/api/trips/{trip_id}/expenses",
            json={
                "title": "花費",
                "amount_cents": amount,
                "day_id": None,
                "paid_by": payer,
                "participant_ids": [alice, bob],
            },
        )

    balances = auth_client.get(f"/api/trips/{trip_id}/settlement").json()["balances"]
    assert sum(b["paid_cents"] for b in balances) == 1200 + 4000 + 350
