import secrets

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_owned_trip
from app.models import Trip
from app.schemas import ShareOut

router = APIRouter(tags=["share"])

# 16 字元、約 96 bits。暴力猜測在物理上不可行——安全性完全來自 slug 本身，
# 不依賴任何速率限制。
SLUG_BYTES = 12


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
