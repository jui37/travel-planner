"""記憶體內的滑動視窗節流器。

單機版：計數放在這個行程的記憶體裡，重啟就歸零，多個實例之間也不共享；
要水平擴充時得換 Redis。
但「不共享」跟「無上限成長」是兩回事——後者是記憶體耗盡的路徑，
即使將來換 Redis 也一樣要處理（Redis key 忘了設 TTL 就是同一個洞），
所以容量上限在這裡就要做對。
"""

import ipaddress
from collections import OrderedDict
from time import monotonic

from fastapi import Request

from app.config import settings


class SlidingWindowLimiter:
    """以任意字串為 key 的滑動視窗計數器，**有容量上限**。

    為什麼一定要有上限：key 由外部輸入決定（email、IP），變化空間無限。
    沒有上限的話，攻擊者送出大量互不相同的 email 就能把記憶體吃光。
    滿了就淘汰最久沒被碰過的 key——最壞情況是攻擊者把別人的失敗紀錄擠掉，
    那遠比整個服務 OOM 重啟好。
    """

    def __init__(self, *, window_seconds: float, limit: int, max_keys: int) -> None:
        self.window_seconds = window_seconds
        self.limit = limit
        self.max_keys = max_keys
        self._hits: OrderedDict[str, list[float]] = OrderedDict()

    def _fresh(self, key: str, now: float) -> list[float]:
        hits = [t for t in self._hits.get(key, []) if now - t < self.window_seconds]
        if hits:
            self._hits[key] = hits
            self._hits.move_to_end(key)
        else:
            self._hits.pop(key, None)
        return hits

    def is_blocked(self, key: str) -> bool:
        return len(self._fresh(key, monotonic())) >= self.limit

    def record(self, key: str) -> None:
        now = monotonic()
        hits = self._fresh(key, now)
        hits.append(now)
        self._hits[key] = hits
        self._hits.move_to_end(key)
        while len(self._hits) > self.max_keys:
            self._hits.popitem(last=False)  # 淘汰最久沒被碰過的

    def clear(self) -> None:
        self._hits.clear()

    def __len__(self) -> int:
        return len(self._hits)


def client_ip(request: Request) -> str:
    """取得真正的客戶端 IP。

    **節流請用 `rate_limit_key()`**，不要直接拿這個值當 key（IPv6 會被繞過，見 `ip_bucket()`）。

    後端跑在代理之後（正式環境：Cloudflare → Caddy），`request.client.host` 拿到的是代理的 IP——
    直接拿它當節流 key，全世界的使用者會共用同一個桶子，等於自我 DoS。

    `X-Forwarded-For` 的語意是「每一層代理把它看到的對端位址**附加在最後**」，
    所以**最後面的項目是最靠近我們的那層可信代理寫的**，客戶端偽造不了；
    而最前面的項目完全由客戶端控制，不可信任。

    `TRUSTED_PROXY_HOPS` 指定前面有幾層可信代理：
    - 一層代理設 1（預設）→ 取倒數第 1 個；正式環境 Cloudflare → Caddy 設 2
    - 本機直連設 0 → 直接用 request.client.host

    設錯的後果是可預期的：設太小會把代理的 IP 當成客戶端（所有人共用一個桶子），
    設太大會取到客戶端自己寫的值（偽造 XFF 就能換桶子、繞過節流）。
    改動部署架構時要一併檢查這個值。
    """
    hops = settings.trusted_proxy_hops
    if hops > 0:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            parts = [p.strip() for p in forwarded.split(",") if p.strip()]
            if len(parts) >= hops:
                return parts[-hops]
    return request.client.host if request.client else "unknown"


IPV6_PREFIX_LEN = 64


def ip_bucket(ip: str) -> str:
    """把 IP 換成節流用的桶子名稱：IPv4 用完整位址，IPv6 用它所在的 /64。

    為什麼 IPv6 不能用完整位址：IPv4 時代一個家庭通常只有一個公開 IP；
    IPv6 區域網路的標準大小是 /64（2⁶⁴ 個位址），一個用戶通常至少拿到一整段。
    攻擊者在自己那段裡每次換一個來源位址，每個請求就落進一個新桶子，
    「每個 IP 最多 N 次」形同虛設。正式環境的使用者確實走 IPv6（2026-11-16 實測），
    同一段 /64 的兩個位址輪流錯誤登入 51 次，全部 401、沒有被擋（2026-11-24 實測）。

    代價：同一個 /64 底下的裝置共用額度——通常就是同一個家庭或同一支手機，可以接受。
    更寬的前綴（/56、/48）擋得更多，但開始有把不同用戶擠在一起的風險，所以停在 /64。

    `::ffff:a.b.c.d`（包在 IPv6 裡的 IPv4）要先拆回 IPv4：直接取 /64 會變成 `::/64`，
    所有這類用戶擠進同一個桶子，等於自我 DoS。
    解析不了的值（TestClient 的 "testclient"、拿不到位址時的 "unknown"）原樣回傳。
    """
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(addr, ipaddress.IPv6Address):
        if addr.ipv4_mapped is not None:
            return str(addr.ipv4_mapped)
        return str(ipaddress.IPv6Network((addr, IPV6_PREFIX_LEN), strict=False))
    return str(addr)


def rate_limit_key(request: Request) -> str:
    """以來源 IP 節流時的 key。新的端點要做 IP 節流，一律用這個。"""
    return ip_bucket(client_ip(request))
