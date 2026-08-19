"""position 的重編號。

集中在一個地方的理由：任何會改變容器內容的操作（刪除、搬移）都必須維持
position 是 1..N 連續。M6 就是因為 delete_day 少了這一步，刪掉第一天之後
position 變成 [2, 3]，前端顯示成「共 2 天」卻列出「Day 2、Day 3」。
"""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session


def renumber(
    db: Session,
    model: Any,
    parent_col: Any,
    parent_id: int,
    exclude_id: int | None = None,
) -> None:
    """把某容器內的 position 重編成 1..N，順序依現有 position。

    exclude_id：搬移時來源容器要排除掉那個「已經不屬於這裡」的列。
    明確排除而不倚賴 flush 時機，行為才可預測。
    """
    stmt = select(model).where(parent_col == parent_id).order_by(model.position)
    if exclude_id is not None:
        stmt = stmt.where(model.id != exclude_id)
    for index, row in enumerate(db.scalars(stmt), start=1):
        row.position = index
