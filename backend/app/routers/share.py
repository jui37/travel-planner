import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_owned_trip
from app.models import Day, Expense, Place, Trip, TripMember
from app.ratelimit import SlidingWindowLimiter, rate_limit_key
from app.reads import settlement_for, splits_by_expense
from app.schemas import SharedTripOut, ShareOut

router = APIRouter(tags=["share"])

# 16 字元、約 96 bits。暴力猜測在物理上不可行——安全性完全來自 slug 本身，
# 不依賴任何速率限制。
SLUG_BYTES = 12

# 全站唯一不需認證就會打資料庫的端點。額度給寬——這**不是**為了防猜測
# （96 bits 猜不到），是不要讓它變成免費的資料庫負載放大器。
public_reads = SlidingWindowLimiter(window_seconds=3600.0, limit=120, max_keys=10_000)


@router.post("/api/trips/{trip_id}/share", response_model=ShareOut)
def create_share_link(
    trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)
) -> Trip:
    """確保這個行程已分享並回傳連結。

    冪等：已分享就回同一個 slug，不重新產生——按兩次「分享」不該讓
    剛複製的連結失效。因此回 200 而非 201（多數情況沒有創造新東西）。
    """
    if trip.share_slug is None:
        trip.share_slug = secrets.token_urlsafe(SLUG_BYTES)
        db.commit()
        db.refresh(trip)
    return trip


@router.delete("/api/trips/{trip_id}/share", status_code=204)
def revoke_share_link(
    trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)
) -> None:
    """撤銷分享。

    **不可逆**：之後重新開啟會產生全新的 slug，舊連結不會復活。
    capability URL 的核心是「持有連結即權限」，所以撤銷必須是真的撤銷；
    若舊連結能復活，那個開關給的是虛假的安全感。
    """
    if trip.share_slug is not None:
        trip.share_slug = None
        db.commit()


@router.get("/api/shared/{share_slug}", response_model=SharedTripOut)
def read_shared_trip(
    share_slug: str,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict:
    """公開唯讀。查不到與已撤銷回應完全相同（不可區分）。"""
    ip_key = rate_limit_key(request)
    if public_reads.is_blocked(ip_key):
        raise HTTPException(status_code=429, detail="Too many requests")
    public_reads.record(ip_key)

    # 被任何中間層快取住的話，撤銷之後那份快取仍然可讀
    response.headers["Cache-Control"] = "no-store"

    trip = db.scalar(select(Trip).where(Trip.share_slug == share_slug))
    if trip is None:
        raise HTTPException(status_code=404, detail="Not found")

    days = list(db.scalars(select(Day).where(Day.trip_id == trip.id).order_by(Day.position)))
    places_by_day: dict[int, list[Place]] = {d.id: [] for d in days}
    if days:
        # 一次撈完所有天的地點再分組——每天各查一次就是 N+1
        for p in db.scalars(
            select(Place)
            .where(Place.day_id.in_(places_by_day))
            .order_by(Place.day_id, Place.position)
        ):
            places_by_day[p.day_id].append(p)

    members = list(
        db.scalars(
            select(TripMember).where(TripMember.trip_id == trip.id).order_by(TripMember.id)
        )
    )
    expenses = list(
        db.scalars(select(Expense).where(Expense.trip_id == trip.id).order_by(Expense.id))
    )
    splits = splits_by_expense(db, [e.id for e in expenses])

    # 明確列舉欄位，不用 **obj.__dict__——後者會把未來新增的欄位一起帶出去，
    # 等於讓「不洩漏」這件事只剩 response_model 一道防線。
    # 花費也一樣要一個一個列（它有 trip_id、currency、created_at 不該出去）。
    return {
        "title": trip.title,
        "start_date": trip.start_date,
        "days": [{"id": d.id, "note": d.note, "places": places_by_day[d.id]} for d in days],
        "members": [{"id": m.id, "name": m.name} for m in members],
        "expenses": [
            {
                "id": e.id,
                "title": e.title,
                "amount_cents": e.amount_cents,
                "day_id": e.day_id,
                "place_id": e.place_id,
                "paid_by": e.paid_by,
                "splits": splits[e.id],
            }
            for e in expenses
        ],
        "settlement": settlement_for(db, trip.id),
    }
