from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_owned_day, get_owned_trip
from app.models import Day, Trip
from app.ordering import renumber
from app.schemas import DayIn, DayOut, DayPatch

router = APIRouter(tags=["days"])


@router.post("/api/trips/{trip_id}/days", status_code=201, response_model=DayOut)
def create_day(
    data: DayIn,
    trip: Trip = Depends(get_owned_trip),
    db: Session = Depends(get_db),
) -> Day:
    last = db.scalar(select(func.max(Day.position)).where(Day.trip_id == trip.id))
    day = Day(trip_id=trip.id, position=(last or 0) + 1, note=data.note)
    db.add(day)
    db.commit()
    db.refresh(day)
    return day


@router.patch("/api/days/{day_id}", response_model=DayOut)
def update_day(
    data: DayPatch,
    day: Day = Depends(get_owned_day),
    db: Session = Depends(get_db),
) -> Day:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(day, field, value)
    db.commit()
    db.refresh(day)
    return day


@router.delete("/api/days/{day_id}", status_code=204)
def delete_day(day: Day = Depends(get_owned_day), db: Session = Depends(get_db)) -> None:
    trip_id = day.trip_id
    db.delete(day)
    db.flush()  # 讓後續查詢看不到這一列
    renumber(db, Day, Day.trip_id, trip_id)
    db.commit()
