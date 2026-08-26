from datetime import date, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, HttpUrl


def _safe_url(value: str | None) -> str | None:
    """只允許 http/https。

    沒有這道關卡，`javascript:alert(1)` 存得進資料庫，前端一寫出
    `<a href={place.gmaps_url}>` 就是儲存型 XSS——而且是存起來的，
    每個看到這個行程的人都會中。在寫入端擋住比在每個渲染點記得跳脫可靠。

    回傳原字串而非 HttpUrl 物件：HttpUrl 會正規化（補上結尾斜線等），
    使用者貼進來的 Google Maps 連結應該原封不動存回去。
    """
    if value is None or value == "":
        return None
    HttpUrl(value)  # 格式不合會丟 ValidationError → FastAPI 回 422
    return value


SafeUrl = Annotated[str | None, AfterValidator(_safe_url)]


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
    """列表頁專用。不把這些欄位加進 TripOut——它同時被 create/patch 與
    TripDetailOut 沿用，加了那些端點就會回傳假的 0。"""

    day_count: int
    place_count: int
    total_cents: int


class ShareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    share_slug: str


class SharedPlaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    gmaps_url: str | None
    note: str | None


class SharedDayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    note: str | None
    places: list[SharedPlaceOut] = []


class SharedTripOut(BaseModel):
    """公開端點專用。**刻意不重用 TripDetailOut**。

    重用的話，未來任何加進 TripDetailOut 的欄位都會自動變成公開的——
    M9 記帳若在 trip 上加預算欄位，它會在沒有人注意的情況下出現在
    每一個分享連結裡。獨立 schema 讓洩漏需要一個刻意的動作。

    也不含任何 id：公開頁沒有東西可以編輯，所以不需要。
    """

    model_config = ConfigDict(from_attributes=True)

    title: str
    start_date: date | None
    days: list[SharedDayOut] = []


class DayIn(BaseModel):
    note: str | None = None


class DayPatch(BaseModel):
    note: str | None = None


class PlaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    gmaps_url: SafeUrl = None
    note: str | None = None


class PlacePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    gmaps_url: SafeUrl = None
    note: str | None = None


class PlaceMove(BaseModel):
    """把一個地點搬到某天的某個位置。

    position 刻意不在此限制範圍——超界由 handler 夾住而非回 422，
    因為拖拉時前端資料可能稍微過期，但使用者意圖明確（見 spec §4.2）。
    """

    day_id: int
    position: int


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
    # 擁有者的私有視圖，讓前端知道現在有沒有分享、連結是什麼
    share_slug: str | None = None


class MemberIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)


class MemberPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)


class MemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ExpenseIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    amount_cents: int = Field(gt=0)
    day_id: int | None = None
    # 與 day_id 互斥。兩個都不給＝未指定（機票、行前採買）。
    # 互斥由 routers/expenses.py 擋（422），資料庫 CHECK 是第二道。
    place_id: int | None = None
    paid_by: int
    # 至少一人——否則均分會除以零
    participant_ids: list[int] = Field(min_length=1)


class SplitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    member_id: int
    amount_cents: int


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    amount_cents: int
    currency: str
    day_id: int | None
    place_id: int | None
    paid_by: int
    splits: list[SplitOut] = []


class BalanceOut(BaseModel):
    member_id: int
    name: str
    net_cents: int


class TransferOut(BaseModel):
    from_member_id: int
    to_member_id: int
    amount_cents: int


class SettlementOut(BaseModel):
    """淨額本身就有價值（「我還欠 300」），不是只有轉帳清單。"""

    balances: list[BalanceOut]
    transfers: list[TransferOut]
