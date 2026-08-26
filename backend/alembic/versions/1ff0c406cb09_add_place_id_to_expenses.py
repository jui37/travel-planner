"""add place_id to expenses

Revision ID: 1ff0c406cb09
Revises: 6ab18debfc70
Create Date: 2026-08-26 14:15:49.822676

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = '1ff0c406cb09'
down_revision: str | Sequence[str] | None = '6ab18debfc70'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("expenses", sa.Column("place_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_expenses_place_id"), "expenses", ["place_id"], unique=False)
    # 必須自己給外鍵名字。db.py 沒有設 naming_convention，autogenerate 產生的是
    # create_foreign_key(None, ...)，讓 Postgres 自動命名——downgrade 時
    # drop_constraint(None) 就找不到它了。
    op.create_foreign_key(
        "fk_expenses_place_id_places",
        "expenses",
        "places",
        ["place_id"],
        ["id"],
        ondelete="SET NULL",
    )
    # alembic 的 autogenerate **偵測不到 CHECK 約束**，這幾行一定要自己寫。
    #
    # 補充：在資料量大的表上加 CHECK 會掃描全表並鎖住它。正式做法是分兩步——
    # 先 ADD CONSTRAINT ... NOT VALID（不掃描、只對新資料生效），
    # 再 VALIDATE CONSTRAINT（掃描但只上弱鎖）。這張表資料量小，
    # 且新欄位全是 NULL 所以約束必然成立，直接加即可。
    op.create_check_constraint(
        "ck_expenses_not_both_day_and_place",
        "expenses",
        "day_id IS NULL OR place_id IS NULL",
    )


def downgrade() -> None:
    op.drop_constraint("ck_expenses_not_both_day_and_place", "expenses", type_="check")
    op.drop_constraint("fk_expenses_place_id_places", "expenses", type_="foreignkey")
    op.drop_index(op.f("ix_expenses_place_id"), table_name="expenses")
    op.drop_column("expenses", "place_id")
