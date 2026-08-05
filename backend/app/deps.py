from datetime import UTC, datetime

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Trip, User, UserSession


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get("session_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    sess = db.get(UserSession, token)
    if not sess or sess.expires_at < datetime.now(UTC):
        raise HTTPException(status_code=401, detail="Session expired")
    return db.get(User, sess.user_id)


def get_owned_trip(
    trip_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Trip:
    """查不到、與不是自己的，一律 404——對外不可區分（spec §6）。"""
    trip = db.get(Trip, trip_id)
    if not trip or trip.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Trip not found")
    return trip
