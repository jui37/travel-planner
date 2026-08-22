import pytest

from app.settlement import Transfer, net_balances, settle, split_evenly


def test_divides_evenly_when_it_divides_evenly() -> None:
    assert split_evenly(900, [1, 2, 3]) == {1: 300, 2: 300, 3: 300}


def test_remainder_goes_to_smallest_member_ids_first() -> None:
    """spec §4 決定 6：餘數由 member_id 升冪逐一 +1 吸收。"""
    assert split_evenly(100, [3, 1, 2]) == {1: 34, 2: 33, 3: 33}
    assert split_evenly(101, [3, 1, 2]) == {1: 34, 2: 34, 3: 33}


def test_single_member_gets_everything() -> None:
    assert split_evenly(1000, [7]) == {7: 1000}


@pytest.mark.parametrize("amount", [1, 2, 99, 100, 101, 999, 123_456])
@pytest.mark.parametrize(
    "member_ids", [[1], [1, 2], [1, 2, 3], [5, 3, 1, 9], list(range(1, 8))]
)
def test_split_always_sums_back_to_the_original(amount: int, member_ids: list[int]) -> None:
    """不變條件：沒有一分錢憑空消失或產生。"""
    shares = split_evenly(amount, member_ids)
    assert sum(shares.values()) == amount
    assert set(shares) == set(member_ids)


@pytest.mark.parametrize("amount", [1, 100, 101, 999])
def test_shares_differ_by_at_most_one_cent(amount: int) -> None:
    """均分的定義：任兩人的差不超過一分。"""
    shares = split_evenly(amount, [1, 2, 3, 4, 5])
    assert max(shares.values()) - min(shares.values()) <= 1


# 涵蓋各種形狀：一對一、一對多、多對一、有人歸零、金額懸殊
SCENARIOS = [
    {1: 100, 2: -100},
    {1: 50, 2: 50, 3: -100},
    {1: 100, 2: -30, 3: -70},
    {1: 34, 2: -33, 3: -1},
    {1: 0, 2: 0},
    {1: 1000, 2: -1, 3: -999},
    {1: 300, 2: 200, 3: -150, 4: -350},
    {1: 1, 2: 1, 3: 1, 4: -3},
]


def test_net_balances_subtracts_owed_from_paid() -> None:
    assert net_balances({1: 1000}, {1: 500, 2: 500}) == {1: 500, 2: -500}


def test_net_balances_always_sum_to_zero() -> None:
    """帳本平衡——不為 0 就代表前面某處算錯了。"""
    balances = net_balances({1: 1000, 2: 500}, {1: 500, 2: 500, 3: 500})
    assert sum(balances.values()) == 0


@pytest.mark.parametrize("balances", SCENARIOS)
def test_settlement_invariants(balances: dict[int, int]) -> None:
    transfers = settle(balances)

    # 1. 轉帳總額等於債務總額
    debt = -sum(b for b in balances.values() if b < 0)
    assert sum(t.amount_cents for t in transfers) == debt

    # 2. 套用所有轉帳後，每個人都歸零
    after = dict(balances)
    for t in transfers:
        after[t.from_member_id] += t.amount_cents
        after[t.to_member_id] -= t.amount_cents
    assert all(v == 0 for v in after.values()), after

    # 3. 轉帳筆數 <= 人數 - 1（貪婪法的理論上界）
    assert len(transfers) <= max(len(balances) - 1, 0)

    # 4. 沒有人轉帳給自己
    assert all(t.from_member_id != t.to_member_id for t in transfers)

    # 5. 沒有零元或負數轉帳
    assert all(t.amount_cents > 0 for t in transfers)

    # 6. 確定性：同樣輸入永遠產生同樣輸出（否則測試會 flaky）
    assert settle(balances) == transfers


def test_everyone_settled_produces_no_transfers() -> None:
    assert settle({1: 0, 2: 0, 3: 0}) == []


def test_transfer_is_hashable_and_comparable() -> None:
    """frozen dataclass：確定性斷言要靠得住，值相等就必須相等。"""
    assert Transfer(1, 2, 300) == Transfer(1, 2, 300)


def test_settlement_does_not_depend_on_dict_insertion_order() -> None:
    """確定性必須來自明確的排序，不能來自 dict 的插入順序。

    實測過：拿掉 settle() 排序 key 裡的 member_id 平手處理之後，
    上面 SCENARIOS 那批測試**全部照樣通過**——因為那些 dict 都是照 id 順序寫的，
    而 Python 的 sorted 是穩定排序。

    但真實情況下 balances 來自 net_balances()，它的順序源自 set 迭代，
    是不保證的。少了平手處理，同一個行程刷新兩次可能看到不同的轉帳順序。

    這條測試用兩種插入順序建同一份餘額，直接把那個假設釘死。
    """
    ascending = {1: 50, 2: 50, 3: -100}
    descending = {2: 50, 1: 50, 3: -100}
    assert settle(ascending) == settle(descending)
