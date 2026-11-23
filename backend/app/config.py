from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "postgresql+psycopg://app:app@localhost:5432/travel"
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:5173"
    docs_enabled: bool = True
    # 前面有幾層可信代理，決定從 X-Forwarded-For 的哪一格取客戶端 IP。
    # 預設 1：前面只有一層代理時正確；本機沒有 X-Forwarded-For 標頭，會自動退回連線來源。
    # 正式環境是 Cloudflare → Caddy 兩層，在 deploy/.env.travel 設 2（2026-11-16 實測）。
    # 詳見 app/ratelimit.py 的 client_ip()。
    trusted_proxy_hops: int = 1
    # 每個 IP 每小時可以打幾次註冊端點。正式環境不要動它——註冊的 409/201 是
    # 帳號枚舉 oracle，這個上限是它無法被大規模利用的原因。
    # 可調只為了 E2E：每條測試都註冊一個新帳號，一輪會超過 20 次
    # （playwright.config.ts 啟動後端時設高）。
    register_limit_per_hour: int = 20
    # 正式 image 在 build 時注入 commit sha（Dockerfile 的 APP_VERSION），
    # CI 的 verify-deploy 靠 /api/health 回傳的這個值確認線上真的換成新版。
    app_version: str = "dev"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
