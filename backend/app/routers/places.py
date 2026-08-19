from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, get_owned_day, get_owned_place, owned_day_or_none
from app.models import Day, Place, User
from app.ordering import renumber
from app.schemas import PlaceIn, PlaceMove, PlaceOut, PlacePatch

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


@router.patch("/api/places/{place_id}/move", status_code=204)
def move_place(
    data: PlaceMove,
    place: Place = Depends(get_owned_place),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """把地點搬到某天的第 position 個位置（1-based）。同天即為重排。

    送的是「使用者做了什麼」而不是「狀態現在是什麼」——所以前端資料過期時
    不會靜靜覆蓋掉別的變更（見 spec §2）。
    """
    target = owned_day_or_none(db, user, data.day_id)
    source_day = db.get(Day, place.day_id)
    # 目標天不存在、不是自己的、或不屬於同一個行程，一律 404（不可區分）
    if target is None or source_day is None or target.trip_id != source_day.trip_id:
        raise HTTPException(status_code=404, detail="Day not found")

    source_day_id = place.day_id

    # 目標天的其他地點。排除自己很關鍵——同天重排時它本來就在這個列表裡
    siblings = list(
        db.scalars(
            select(Place)
            .where(Place.day_id == target.id, Place.id != place.id)
            .order_by(Place.position)
        )
    )
    index = max(1, min(data.position, len(siblings) + 1)) - 1
    siblings.insert(index, place)
    place.day_id = target.id
    for position, sibling in enumerate(siblings, start=1):
        sibling.position = position

    if source_day_id != target.id:
        renumber(db, Place, Place.day_id, source_day_id, exclude_id=place.id)

    db.commit()


@router.delete("/api/places/{place_id}", status_code=204)
def delete_place(
    place: Place = Depends(get_owned_place), db: Session = Depends(get_db)
) -> None:
    day_id = place.day_id
    db.delete(place)
    db.flush()
    renumber(db, Place, Place.day_id, day_id)
    db.commit()
