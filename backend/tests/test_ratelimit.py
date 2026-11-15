import time

import pytest
from fastapi import Request
from fastapi.testclient import TestClient

from app.ratelimit import SlidingWindowLimiter, client_ip


def _request(headers: dict[str, str], peer: str = "10.0.0.1") -> Request:
    scope = {
        "type": "http",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (peer, 12345),
    }
    return Request(scope)


class TestSlidingWindowLimiter:
    def test_blocks_after_limit(self) -> None:
        limiter = SlidingWindowLimiter(window_seconds=60, limit=3, max_keys=100)
        for _ in range(3):
            assert not limiter.is_blocked("a")
            limiter.record("a")
        assert limiter.is_blocked("a")

    def test_keys_are_independent(self) -> None:
        limiter = SlidingWindowLimiter(window_seconds=60, limit=1, max_keys=100)
        limiter.record("a")
        assert limiter.is_blocked("a")
        assert not limiter.is_blocked("b")

    def test_window_expires(self) -> None:
        limiter = SlidingWindowLimiter(window_seconds=0.05, limit=1, max_keys=100)
        limiter.record("a")
        assert limiter.is_blocked("a")
        time.sleep(0.06)
        assert not limiter.is_blocked("a")

    def test_capacity_is_bounded(self) -> None:
        """這是重點：key 由攻擊者控制，沒有上限就是一條記憶體耗盡的路徑。"""
        limiter = SlidingWindowLimiter(window_seconds=60, limit=10, max_keys=5)
        for i in range(1000):
            limiter.record(f"attacker-{i}@example.com")
        assert len(limiter) == 5

    def test_eviction_drops_least_recently_used(self) -> None:
        limiter = SlidingWindowLimiter(window_seconds=60, limit=10, max_keys=2)
        limiter.record("old")
        limiter.record("recent")
        limiter.record("old")  # 碰一下 old，讓 recent 變成最久沒用的
        limiter.record("newest")
        assert len(limiter) == 2
        assert not limiter.is_blocked("recent")  # 被淘汰了


class TestClientIp:
    """X-Forwarded-For 的語意：每層代理把它看到的對端位址附加在最後。
    所以最後面的是可信代理寫的，最前面的由客戶端控制、可偽造。"""

    def test_no_proxy_uses_peer_address(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from app import ratelimit

        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 0)
        req = _request({"x-forwarded-for": "1.2.3.4"}, peer="10.0.0.1")
        assert client_ip(req) == "10.0.0.1"  # 有 XFF 也不信

    def test_one_trusted_proxy_takes_last_entry(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from app import ratelimit

        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 1)
        req = _request({"x-forwarded-for": "203.0.113.9"})
        assert client_ip(req) == "203.0.113.9"

    def test_spoofed_prefix_is_ignored(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """客戶端自己塞了一個假的 XFF，代理把真實 IP 附加在後面——取最後一個才擋得住偽造。"""
        from app import ratelimit

        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 1)
        req = _request({"x-forwarded-for": "9.9.9.9, 203.0.113.9"})
        assert client_ip(req) == "203.0.113.9"

    def test_two_trusted_proxies_take_second_to_last_entry(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """正式環境的拓樸：Cloudflare 附加真實 IP，Caddy 再附加 Cloudflare 的 IP。
        hops 少一格會拿到 Cloudflare 的 IP（大家共用桶子），多一格會拿到偽造值（可繞過節流）。"""
        from app import ratelimit

        req = _request({"x-forwarded-for": "9.9.9.9, 203.0.113.9, 172.70.1.1"})
        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 2)
        assert client_ip(req) == "203.0.113.9"
        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 1)
        assert client_ip(req) == "172.70.1.1"
        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 3)
        assert client_ip(req) == "9.9.9.9"

    def test_missing_header_falls_back_to_peer(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from app import ratelimit

        monkeypatch.setattr(ratelimit.settings, "trusted_proxy_hops", 1)
        req = _request({}, peer="10.0.0.7")
        assert client_ip(req) == "10.0.0.7"


def test_register_is_rate_limited_by_ip(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """註冊端點的 409/201 是帳號枚舉 oracle，必須節流。"""
    from app.routers.auth import register_by_ip

    # 上限現在可由環境變數調整（本機跑 E2E 時 .env 會設成 1000）。
    # 這條測的是「端點真的接上了節流器」，所以自己把上限固定住，
    # 不讓本機的環境設定決定它過不過。預設值是不是 20 由下面
    # TestRegisterLimitSetting 另外釘住
    monkeypatch.setattr(register_by_ip, "limit", 20)
    for i in range(20):
        r = client.post(
            "/api/auth/register",
            json={"email": f"u{i}@example.com", "password": "pw12345678", "display_name": "U"},
        )
        assert r.status_code == 201, f"第 {i} 次就被擋了"
    r = client.post(
        "/api/auth/register",
        json={"email": "u20@example.com", "password": "pw12345678", "display_name": "U"},
    )
    assert r.status_code == 429


def test_login_spraying_across_accounts_is_rate_limited(client: TestClient) -> None:
    """每個 email 只失敗一次，email 桶子永遠不會觸發——要靠 IP 桶子擋。"""
    codes = [
        client.post(
            "/api/auth/login", json={"email": f"victim{i}@example.com", "password": "guess123"}
        ).status_code
        for i in range(51)
    ]
    assert 429 in codes, "同一個 IP 掃 51 個帳號竟然沒有被擋"


class TestRegisterLimitSetting:
    """註冊節流的上限可由環境變數調整——為了 E2E。

    每條 E2E 都註冊一個新帳號，測試一多，單輪就會超過每小時 20 次。
    這裡釘住三件事：預設值沒有因此變鬆、環境變數真的能覆寫、
    而且節流器用的是這個設定而不是另外寫死的數字。
    """

    def test_default_is_20(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from app.config import Settings

        monkeypatch.delenv("REGISTER_LIMIT_PER_HOUR", raising=False)
        # _env_file=None：不讀本機的 .env，測的是程式碼裡的預設值
        assert Settings(_env_file=None).register_limit_per_hour == 20

    def test_env_overrides(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from app.config import Settings

        monkeypatch.setenv("REGISTER_LIMIT_PER_HOUR", "1000")
        assert Settings(_env_file=None).register_limit_per_hour == 1000

    def test_limiter_uses_the_setting(self) -> None:
        from app.config import settings
        from app.routers.auth import register_by_ip

        assert register_by_ip.limit == settings.register_limit_per_hour
        assert register_by_ip.window_seconds == 3600.0
