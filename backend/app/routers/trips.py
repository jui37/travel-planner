from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, get_owned_trip
from app.models import Day, Expense, Place, Trip, User
from app.schemas import TripDetailOut, TripIn, TripListItemOut, TripOut, TripPatch

router = APIRouter(prefix="/api/trips", tags=["trips"])


@router.get("", response_model=list[TripListItemOut])
def list_trips(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict]:
    # 相關子查詢：跟外層的 trips 綁在同一條 SELECT，不會每筆再打一次
    day_count = (
        select(func.count(Day.id)).where(Day.trip_id == Trip.id).correlate(Trip).scalar_subquery()
    )
    place_count = (
        select(func.count(Place.id))
        .join(Day, Place.day_id == Day.id)
        .where(Day.trip_id == Trip.id)
        .correlate(Trip)
        .scalar_subquery()
    )
    # coalesce 不能省：SUM 在空集合上回 NULL，Pydantic 的 int 會拒收
    total_cents = (
        select(func.coalesce(func.sum(Expense.amount_cents), 0))
        .where(Expense.trip_id == Trip.id)
        .correlate(Trip)
        .scalar_subquery()
    )
    rows = db.execute(
        select(
            Trip,
            day_count.label("day_count"),
            place_count.label("place_count"),
            total_cents.label("total_cents"),
        )
        .where(Trip.owner_id == user.id)
        .order_by(Trip.created_at.desc())
    ).all()
    return [
        {**trip.__dict__, "day_count": dc, "place_count": pc, "total_cents": tc}
        for trip, dc, pc, tc in rows
    ]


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


@router.get("/{trip_id}", response_model=TripDetailOut)
def get_trip(trip: Trip = Depends(get_owned_trip), db: Session = Depends(get_db)) -> dict:
    days = list(
        db.scalars(select(Day).where(Day.trip_id == trip.id).order_by(Day.position))
    )
    places_by_day: dict[int, list[Place]] = {d.id: [] for d in days}
    if days:
        # 一次撈完所有天的地點再分組——每天各查一次就是 N+1
        for p in db.scalars(
            select(Place)
            .where(Place.day_id.in_(places_by_day))
            .order_by(Place.day_id, Place.position)
        ):
            places_by_day[p.day_id].append(p)
    return {
        **trip.__dict__,
        "days": [{**d.__dict__, "places": places_by_day[d.id]} for d in days],
    }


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
