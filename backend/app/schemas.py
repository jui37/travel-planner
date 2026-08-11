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


class DayIn(BaseModel):
    note: str | None = None


class DayPatch(BaseModel):
    note: str | None = None


class DayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    note: str | None


class TripDetailOut(TripOut):
    days: list[DayOut] = []
