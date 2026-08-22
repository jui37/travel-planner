import pytest

from app.settlement import split_evenly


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
