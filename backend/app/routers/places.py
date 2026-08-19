from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_owned_day, get_owned_place
from app.models import Day, Place
from app.ordering import renumber
from app.schemas import PlaceIn, PlaceOut, PlacePatch

router = APIRouter(tags=["places"])


@router.post("/api/days/{day_id}/places", status_code=201, response_model=PlaceOut)
def create_place(
    data: PlaceIn,
    day: Day = Depends(get_owned_day),
    db: Session = Depends(get_db),
) -> Place:
    last = db.scalar(select(func.max(Place.position)).where(Place.day_id == day.id))
    place = Place(
        day_id=day.id,
        position=(last or 0) + 1,
        name=data.name,
        gmaps_url=data.gmaps_url,
        note=data.note,
    )
    db.add(place)
    db.commit()
    db.refresh(place)
    return place


@router.patch("/api/places/{place_id}", response_model=PlaceOut)
def update_place(
    data: PlacePatch,
    place: Place = Depends(get_owned_place),
    db: Session = Depends(get_db),
) -> Place:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(place, field, value)
    db.commit()
    db.refresh(place)
    return place


@router.delete("/api/places/{place_id}", status_code=204)
def delete_place(
    place: Place = Depends(get_owned_place), db: Session = Depends(get_db)
) -> None:
    day_id = place.day_id
    db.delete(place)
    db.flush()
    renumber(db, Place, Place.day_id, day_id)
    db.commit()
