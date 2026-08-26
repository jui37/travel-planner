from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_owned_expense, get_owned_member, get_owned_trip
from app.models import Day, Expense, ExpenseSplit, Place, Trip, TripMember
from app.schemas import (
    ExpenseIn,
    ExpenseOut,
    MemberIn,
    MemberOut,
    MemberPatch,
    SettlementOut,
)
from app.settlement import net_balances, settle, split_evenly

router = APIRouter(tags=["expenses"])


@router.get("/api/trips/{trip_id}/members", response_model=list[MemberOut])
def list_members(
    trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)
) -> list[TripMember]:
    return list(
        db.scalars(
            select(TripMember).where(TripMember.trip_id == trip.id).order_by(TripMember.id)
        )
    )


@router.post("/api/trips/{trip_id}/members", status_code=201, response_model=MemberOut)
def create_member(
    data: MemberIn,
    trip: Trip = Depends(get_owned_trip),
    db: Session = Depends(get_db),
) -> TripMember:
    member = TripMember(trip_id=trip.id, name=data.name)
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@router.patch("/api/members/{member_id}", response_model=MemberOut)
def update_member(
    data: MemberPatch,
    member: TripMember = Depends(get_owned_member),
    db: Session = Depends(get_db),
) -> TripMember:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(member, field, value)
    db.commit()
    db.refresh(member)
    return member


@router.delete("/api/members/{member_id}", status_code=204)
def delete_member(
    member: TripMember = Depends(get_owned_member), db: Session = Depends(get_db)
) -> None:
    """有金錢記錄的成員不能刪。

    ⚠️ 資料庫層是 CASCADE（理由見 models.py 的註解），**不會**擋下來，
    所以這裡必須明確查詢——不能倚賴 IntegrityError。
    刪了的話，他付的支出會一起消失、他的分攤會讓那筆支出的金額對不上。
    """
    paid_any = db.scalar(
        select(Expense.id).where(Expense.paid_by == member.id).limit(1)
    )
    owes_any = db.scalar(
        select(ExpenseSplit.expense_id).where(ExpenseSplit.member_id == member.id).limit(1)
    )
    if paid_any or owes_any:
        raise HTTPException(
            status_code=409, detail="這位成員已有支出或分攤記錄，無法刪除"
        )

    db.delete(member)
    db.commit()


def _member_ids_of(db: Session, trip_id: int) -> set[int]:
    return set(db.scalars(select(TripMember.id).where(TripMember.trip_id == trip_id)))


def _with_splits(db: Session, expenses: list[Expense]) -> list[dict]:
    """把支出組成回應。

    這個專案的 model 刻意不定義 relationship（見 trips.py 的 get_trip），
    所以分攤要自己查。**一次 IN 查完再分組**——每筆支出各查一次就是 N+1。
    """
    by_expense: dict[int, list[ExpenseSplit]] = {e.id: [] for e in expenses}
    if by_expense:
        for split in db.scalars(
            select(ExpenseSplit)
            .where(ExpenseSplit.expense_id.in_(by_expense))
            .order_by(ExpenseSplit.expense_id, ExpenseSplit.member_id)
        ):
            by_expense[split.expense_id].append(split)
    return [{**e.__dict__, "splits": by_expense[e.id]} for e in expenses]


@router.get("/api/trips/{trip_id}/expenses", response_model=list[ExpenseOut])
def list_expenses(
    trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)
) -> list[dict]:
    expenses = list(
        db.scalars(select(Expense).where(Expense.trip_id == trip.id).order_by(Expense.id))
    )
    return _with_splits(db, expenses)


@router.post("/api/trips/{trip_id}/expenses", status_code=201, response_model=ExpenseOut)
def create_expense(
    data: ExpenseIn,
    trip: Trip = Depends(get_owned_trip),
    db: Session = Depends(get_db),
) -> dict:
    """建立支出並由**伺服器**計算分攤。

    前端只送 participant_ids——分攤規則只存在一個地方，
    前端不可能算出跟後端不一樣的結果。

    注意：付款人**不必**是參與者（Alice 請客但自己沒吃是合理情境），
    這裡刻意沒有那個檢查，且有測試釘住。
    """
    members = _member_ids_of(db, trip.id)
    # 付款人與所有參與者都必須是這個 trip 的成員，否則可以把別人行程的
    # 成員塞進自己的支出（與 M7「目標天必須同 trip」同一類檢查）
    if data.paid_by not in members or not set(data.participant_ids) <= members:
        raise HTTPException(status_code=404, detail="Member not found")

    if data.day_id is not None and data.place_id is not None:
        raise HTTPException(
            status_code=422,
            detail="一筆花費只能歸到某一天或某個地點，不能兩個都指定",
        )

    if data.day_id is not None:
        day = db.scalar(select(Day).where(Day.id == data.day_id, Day.trip_id == trip.id))
        if day is None:
            raise HTTPException(status_code=404, detail="Day not found")

    if data.place_id is not None:
        # 兩層 join 回 trips，與 deps.get_owned_place 同形狀。不檢查的話，
        # 可以把別人行程的地點 id 塞進自己的花費
        place = db.scalar(
            select(Place)
            .join(Day, Place.day_id == Day.id)
            .where(Place.id == data.place_id, Day.trip_id == trip.id)
        )
        if place is None:
            raise HTTPException(status_code=404, detail="Place not found")

    expense = Expense(
        trip_id=trip.id,
        day_id=data.day_id,
        place_id=data.place_id,
        title=data.title,
        amount_cents=data.amount_cents,
        currency="TWD",  # v1 固定；混幣別會讓結算靜默算錯
        paid_by=data.paid_by,
    )
    db.add(expense)
    db.flush()

    for member_id, share in split_evenly(data.amount_cents, data.participant_ids).items():
        db.add(ExpenseSplit(expense_id=expense.id, member_id=member_id, amount_cents=share))
    db.commit()
    db.refresh(expense)
    return _with_splits(db, [expense])[0]


@router.delete("/api/expenses/{expense_id}", status_code=204)
def delete_expense(
    expense: Expense = Depends(get_owned_expense), db: Session = Depends(get_db)
) -> None:
    db.delete(expense)
    db.commit()


@router.get("/api/trips/{trip_id}/settlement", response_model=SettlementOut)
def get_settlement(
    trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)
) -> dict:
    """把純函式接上真實資料：算出每人淨額與一組可行的轉帳。

    查詢固定三次（成員、支出、分攤），不隨支出筆數成長。
    """
    members = list(
        db.scalars(
            select(TripMember).where(TripMember.trip_id == trip.id).order_by(TripMember.id)
        )
    )
    expenses = list(db.scalars(select(Expense).where(Expense.trip_id == trip.id)))

    paid: dict[int, int] = {m.id: 0 for m in members}
    owed: dict[int, int] = {m.id: 0 for m in members}
    for expense in expenses:
        paid[expense.paid_by] = paid.get(expense.paid_by, 0) + expense.amount_cents

    expense_ids = [e.id for e in expenses]
    if expense_ids:
        for split in db.scalars(
            select(ExpenseSplit).where(ExpenseSplit.expense_id.in_(expense_ids))
        ):
            owed[split.member_id] = owed.get(split.member_id, 0) + split.amount_cents

    balances = net_balances(paid, owed)
    names = {m.id: m.name for m in members}
    return {
        "balances": [
            {"member_id": mid, "name": names[mid], "net_cents": balances.get(mid, 0)}
            for mid in sorted(names)
        ],
        "transfers": [
            {
                "from_member_id": t.from_member_id,
                "to_member_id": t.to_member_id,
                "amount_cents": t.amount_cents,
            }
            for t in settle(balances)
        ],
    }
