"""跨 router 共用的唯讀查詢組裝。

**為什麼不放進 app/settlement.py**：那個模組刻意不碰資料庫、不碰 HTTP、
不用浮點數——它是純函式與它的 55 條單元測試的家。讓它 import Session
會毀掉那個性質，那些測試也就不再是單元測試了。

**為什麼不放進 routers/expenses.py 讓 share.py 去 import**：router 之間
互相 import 會把「誰依賴誰」弄得看不清楚，而這裡的東西兩邊都要用。
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Expense, ExpenseSplit, TripMember
from app.settlement import net_balances, settle


def splits_by_expense(db: Session, expense_ids: list[int]) -> dict[int, list[ExpenseSplit]]:
    """一次 IN 查完所有分攤再分組。每筆支出各查一次就是 N+1。

    回傳的字典對每一個傳進來的 id 都有 key（沒有分攤的就是空 list），
    呼叫端因此不需要 .get(id, [])。
    """
    grouped: dict[int, list[ExpenseSplit]] = {eid: [] for eid in expense_ids}
    if grouped:
        for split in db.scalars(
            select(ExpenseSplit)
            .where(ExpenseSplit.expense_id.in_(grouped))
            .order_by(ExpenseSplit.expense_id, ExpenseSplit.member_id)
        ):
            grouped[split.expense_id].append(split)
    return grouped


def settlement_for(db: Session, trip_id: int) -> dict:
    """把純函式接上真實資料：算出每人淨額與一組可行的轉帳。

    查詢固定三次（成員、支出、分攤），不隨支出筆數成長。
    """
    members = list(
        db.scalars(
            select(TripMember).where(TripMember.trip_id == trip_id).order_by(TripMember.id)
        )
    )
    expenses = list(db.scalars(select(Expense).where(Expense.trip_id == trip_id)))

    paid: dict[int, int] = {m.id: 0 for m in members}
    owed: dict[int, int] = {m.id: 0 for m in members}
    for expense in expenses:
        paid[expense.paid_by] = paid.get(expense.paid_by, 0) + expense.amount_cents

    for splits in splits_by_expense(db, [e.id for e in expenses]).values():
        for split in splits:
            owed[split.member_id] = owed.get(split.member_id, 0) + split.amount_cents

    balances = net_balances(paid, owed)
    names = {m.id: m.name for m in members}
    return {
        "balances": [
            {
                "member_id": mid,
                "name": names[mid],
                "paid_cents": paid.get(mid, 0),
                "owed_cents": owed.get(mid, 0),
                "net_cents": balances.get(mid, 0),
            }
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
