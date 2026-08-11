from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, get_owned_trip
from app.models import Trip, User
from app.schemas import TripIn, TripOut, TripPatch

router = APIRouter(prefix="/api/trips", tags=["trips"])


@router.get("", response_model=list[TripOut])
def list_trips(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[Trip]:
    return list(
        db.scalars(
            select(Trip).where(Trip.owner_id == user.id).order_by(Trip.created_at.desc())
        )
    )


@router.post("", status_code=201, response_model=TripOut)
def create_trip(
    data: TripIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Trip:
    trip = Trip(owner_id=user.id, title=data.title, start_date=data.start_date)
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return trip


@router.get("/{trip_id}", response_model=TripOut)
def get_trip(trip: Trip = Depends(get_owned_trip)) -> Trip:
    return trip


@router.patch("/{trip_id}", response_model=TripOut)
def update_trip(
    data: TripPatch,
    trip: Trip = Depends(get_owned_trip),
    db: Session = Depends(get_db),
) -> Trip:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(trip, field, value)
    db.commit()
    db.refresh(trip)
    return trip


@router.delete("/{trip_id}", status_code=204)
def delete_trip(trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)) -> None:
    db.delete(trip)
    db.commit()
