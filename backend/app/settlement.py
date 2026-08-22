"""結算演算法。

全部是純函式：不碰資料庫、不碰 HTTP，**沒有任何浮點數**。
錢一律是整數最小幣值單位（分），所以不會有 0.1 + 0.2 != 0.3，
也不會有分不掉的一分錢憑空消失。

這是專案第一個真正的單元測試對象——前面的後端測試全部是整合測試
（走 TestClient + 真 Postgres）。
"""


def split_evenly(amount_cents: int, member_ids: list[int]) -> dict[int, int]:
    """把金額均分給參與者，餘數由 member_id 升冪逐一 +1 吸收。

    規則固定（而非隨機或輪流）的價值：同樣的支出永遠算出同樣結果，
    可重現、可測試、可向使用者解釋「為什麼他多付一分錢」。

    分出去的總和永遠等於 amount_cents。
    """
    base, remainder = divmod(amount_cents, len(member_ids))
    ordered = sorted(member_ids)
    return {mid: base + (1 if i < remainder else 0) for i, mid in enumerate(ordered)}
