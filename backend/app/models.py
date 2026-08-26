from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class UserSession(Base):
    __tablename__ = "sessions"

    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Trip(Base):
    __tablename__ = "trips"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(120))
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # NULL＝未分享。不另設 is_public 布林——兩個欄位可組出四種狀態，
    # 其中 is_public=true 但 slug 為 NULL 沒有意義，無效狀態是 bug 溫床。
    share_slug: Mapped[str | None] = mapped_column(
        String(32), unique=True, index=True, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Day(Base):
    __tablename__ = "days"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)


class Place(Base):
    __tablename__ = "places"

    id: Mapped[int] = mapped_column(primary_key=True)
    day_id: Mapped[int] = mapped_column(
        ForeignKey("days.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(120))
    gmaps_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class TripMember(Base):
    """同行成員。刻意不連 users——輕量名字標籤，無帳號、無編輯權，
    分帳因此不觸碰 v2 共編的權限與同步問題（spec §4 決定 5）。"""

    __tablename__ = "trip_members"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(50))


class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), index=True
    )
    # SET NULL：刪掉某一天不該讓那天的花費記錄跟著消失。
    # NULL 就是「未分類／行前開銷」——spec 本來就這樣用這個欄位。
    day_id: Mapped[int | None] = mapped_column(
        ForeignKey("days.id", ondelete="SET NULL"), nullable=True, index=True
    )
    # SET NULL 而非 CASCADE：刪掉地點不該讓那筆花費消失（與 day_id 同理）。
    # 副作用是它會掉進「未指定」——資料不遺失比位置穩定重要。
    place_id: Mapped[int | None] = mapped_column(
        ForeignKey("places.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(120))
    amount_cents: Mapped[int] = mapped_column(Integer)
    # v1 固定 TWD、介面不開放選擇。混幣別會讓結算把數字直接相加、
    # 算出無意義的結果而且不報錯——能選但會算錯，比不能選更糟。
    currency: Mapped[str] = mapped_column(String(3), default="TWD")
    # CASCADE 而非 RESTRICT——不是因為不想保護，是因為資料庫做不到：
    # 刪 trip 會 CASCADE 到 trip_members，那個刪除會觸發這裡的 RESTRICT 而卡死。
    # 「有記錄的成員不能刪」的守門因此移到應用層（routers/expenses.py 的
    # delete_member 明確查詢後回 409），這是唯一能同時滿足兩種刪除路徑的做法。
    paid_by: Mapped[int] = mapped_column(
        ForeignKey("trip_members.id", ondelete="CASCADE")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    __table_args__ = (
        # 不是 XOR——兩個都空是合法的「未指定」（機票、行前採買）。這裡禁的是兩個都填。
        #
        # 為什麼必須互斥：地點會被拖到別天（M7 的功能）。若一筆花費同時記了
        # place_id 與 day_id，把地點拖走之後 day_id 就過期了，而且不會有任何
        # 錯誤——畫面上「Day 2 的花費」會靜靜停在舊的一天。互斥之後，
        # 「這筆花費屬於哪一天」由地點推導，沒有會過期的欄位。
        CheckConstraint(
            "day_id IS NULL OR place_id IS NULL",
            name="ck_expenses_not_both_day_and_place",
        ),
    )


class ExpenseSplit(Base):
    """某筆支出中，某個成員該分攤多少。"""

    __tablename__ = "expense_splits"

    # 複合主鍵：同一人在同一筆支出裡只能出現一次，
    # 「重複分攤」在資料庫層就不可能發生。
    expense_id: Mapped[int] = mapped_column(
        ForeignKey("expenses.id", ondelete="CASCADE"), primary_key=True
    )
    # 同 paid_by：守門在應用層，理由見 Expense.paid_by 的註解
    member_id: Mapped[int] = mapped_column(
        ForeignKey("trip_members.id", ondelete="CASCADE"), primary_key=True
    )
    amount_cents: Mapped[int] = mapped_column(Integer)
