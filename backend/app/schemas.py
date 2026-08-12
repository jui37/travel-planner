from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=50)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    display_name: str


class TripIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    start_date: date | None = None


class TripPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    start_date: date | None = None


class TripOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    start_date: date | None
    created_at: datetime


class TripListItemOut(TripOut):
    """列表頁專用。不把這兩個欄位加進 TripOut——它同時被 create/patch 與
    TripDetailOut 沿用，加了那些端點就會回傳假的 0。"""

    day_count: int
    place_count: int


class DayIn(BaseModel):
    note: str | None = None


class DayPatch(BaseModel):
    note: str | None = None


class PlaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    gmaps_url: str | None = None
    note: str | None = None


class PlacePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    gmaps_url: str | None = None
    note: str | None = None


class PlaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    name: str
    gmaps_url: str | None
    note: str | None


class DayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    note: str | None
    places: list[PlaceOut] = []


class TripDetailOut(TripOut):
    days: list[DayOut] = []
