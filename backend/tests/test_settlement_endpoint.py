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
