import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Day, Expense, ExpenseSplit, Place, Trip, TripMember, User
from app.security import hash_password


def _trip_with_member(db: Session) -> tuple[Trip, TripMember, Day]:
    user = User(
        email="c@example.com", password_hash=hash_password("pw12345678"), display_name="C"
    )
    db.add(user)
    db.flush()
    trip = Trip(owner_id=user.id, title="京都四日")
    db.add(trip)
    db.flush()
    member = TripMember(trip_id=trip.id, name="Alice")
    day = Day(trip_id=trip.id, position=1)
    db.add_all([member, day])
    db.flush()
    return trip, member, day


def _expense(db: Session, trip: Trip, member: TripMember, day: Day | None) -> Expense:
    expense = Expense(
        trip_id=trip.id,
        day_id=day.id if day else None,
        title="晚餐",
        amount_cents=1000,
        currency="TWD",
        paid_by=member.id,
    )
    db.add(expense)
    db.flush()
    return expense


def test_deleting_a_day_keeps_the_expense(db: Session) -> None:
    """SET NULL：刪掉一天不該讓那天的花費消失，只是變成未分類。"""
    trip, member, day = _trip_with_member(db)
    expense = _expense(db, trip, member, day)
    db.commit()

    db.delete(day)
    db.commit()
    db.refresh(expense)

    assert expense.id is not None
    assert expense.day_id is None


def test_deleting_a_member_cascades_their_records(db: Session) -> None:
    """⚠️ 資料庫**不會**阻止刪除有金錢記錄的成員——這是刻意的取捨，不是疏漏。

    原本設計是 RESTRICT，但實測發現：刪除 trip 會 CASCADE 到 trip_members，
    而那個刪除動作會觸發這裡的 RESTRICT 而整個卡死。資料庫沒辦法同時表達
    「刪 trip 要清乾淨」與「刪成員要擋住」。

    所以守門移到應用層：routers/expenses.py 的 delete_member 會先查詢，
    有記錄就回 409。對應的測試在 tests/test_expenses.py。

    這條測試的目的是**讓這個取捨在程式碼裡看得見**——如果哪天有人把
    ondelete 改回 RESTRICT，它會紅，並引導對方讀到上面這段說明。
    """
    trip, member, day = _trip_with_member(db)
    expense = _expense(db, trip, member, day)
    db.add(ExpenseSplit(expense_id=expense.id, member_id=member.id, amount_cents=1000))
    db.commit()
    expense_id = expense.id

    db.delete(member)
    db.commit()  # 不會拋 IntegrityError

    assert db.get(Expense, expense_id) is None  # 連同支出一起消失


def test_a_member_cannot_appear_twice_in_one_expense(db: Session) -> None:
    """複合主鍵：重複分攤在資料庫層就不可能。"""
    trip, member, day = _trip_with_member(db)
    expense = _expense(db, trip, member, day)
    db.add(ExpenseSplit(expense_id=expense.id, member_id=member.id, amount_cents=500))
    db.commit()

    db.add(ExpenseSplit(expense_id=expense.id, member_id=member.id, amount_cents=500))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_deleting_the_trip_cascades_everything(db: Session) -> None:
    trip, member, day = _trip_with_member(db)
    expense = _expense(db, trip, member, day)
    db.add(ExpenseSplit(expense_id=expense.id, member_id=member.id, amount_cents=1000))
    db.commit()
    trip_id = trip.id

    db.delete(trip)
    db.commit()

    assert db.query(Expense).filter_by(trip_id=trip_id).count() == 0
    assert db.query(TripMember).filter_by(trip_id=trip_id).count() == 0


def test_an_expense_cannot_be_on_a_day_and_a_place_at_once(db: Session) -> None:
    """CHECK 約束：day_id 與 place_id 互斥。

    為什麼必須互斥（見 models.py 的註解）：地點會被拖到別天，兩個欄位並存的話
    day_id 會悄悄過期，而且不會有任何錯誤——畫面上「Day 2 的花費」會停在舊的一天。
    """
    trip, member, day = _trip_with_member(db)
    place = Place(day_id=day.id, position=1, name="清水寺")
    db.add(place)
    db.flush()

    db.add(
        Expense(
            trip_id=trip.id,
            day_id=day.id,
            place_id=place.id,
            title="晚餐",
            amount_cents=1000,
            currency="TWD",
            paid_by=member.id,
        )
    )
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_deleting_a_place_keeps_the_expense(db: Session) -> None:
    """SET NULL：刪掉地點不該讓那筆花費消失，只是變成「未指定」。"""
    trip, member, day = _trip_with_member(db)
    place = Place(day_id=day.id, position=1, name="清水寺")
    db.add(place)
    db.flush()
    expense = Expense(
        trip_id=trip.id,
        day_id=None,
        place_id=place.id,
        title="門票",
        amount_cents=400,
        currency="TWD",
        paid_by=member.id,
    )
    db.add(expense)
    db.commit()

    db.delete(place)
    db.commit()
    db.refresh(expense)

    assert expense.id is not None
    assert expense.place_id is None
