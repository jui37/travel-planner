from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_owned_expense, get_owned_member, get_owned_trip
from app.models import Day, Expense, ExpenseSplit, Place, Trip, TripMember
from app.reads import settlement_for, splits_by_expense
from app.schemas import (
    ExpenseDayPatch,
    ExpenseIn,
    ExpenseOut,
    MemberIn,
    MemberOut,
    MemberPatch,
    SettlementOut,
)
from app.settlement import split_evenly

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
    """把支出組成回應。分組邏輯在 app/reads.py，與公開端點共用。"""
    grouped = splits_by_expense(db, [e.id for e in expenses])
    return [{**e.__dict__, "splits": grouped[e.id]} for e in expenses]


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


@router.patch("/api/expenses/{expense_id}", response_model=ExpenseOut)
def update_expense_day(
    data: ExpenseDayPatch,
    expense: Expense = Depends(get_owned_expense),
    db: Session = Depends(get_db),
) -> dict:
    """修改一筆「不屬於任何地點」的花費是哪一天的。

    分攤不重算——金額與參與者都沒變，重算只會製造出不一樣的餘數分配。
    """
    # day_id 與 place_id 互斥（資料庫也有 CHECK）。掛在地點上的花費，
    # 它是哪一天的由地點決定，不在這支 API 的範圍內。
    # 連 day_id=null 也擋：那種請求什麼都不會改，回 200 只會讓呼叫端
    # 以為自己做了什麼。
    if expense.place_id is not None:
        raise HTTPException(
            status_code=422,
            detail="一筆花費只能歸到某一天或某個地點，不能兩個都指定",
        )

    if data.day_id is not None:
        # 目標那一天必須屬於同一個行程。不檢查的話，可以把自己的花費掛到
        # 別的行程（甚至別人的行程）的某一天上——與 create_expense 同一類檢查
        day = db.scalar(
            select(Day).where(Day.id == data.day_id, Day.trip_id == expense.trip_id)
        )
        if day is None:
            raise HTTPException(status_code=404, detail="Day not found")

    expense.day_id = data.day_id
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
    """把純函式接上真實資料。組裝邏輯在 app/reads.py，與公開端點共用。"""
    return settlement_for(db, trip.id)
