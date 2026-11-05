from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "postgresql+psycopg://app:app@localhost:5432/travel"
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:5173"
    docs_enabled: bool = True
    # 前面有幾層可信代理，決定從 X-Forwarded-For 的哪一格取客戶端 IP。
    # 預設 1（Cloud Run）。本機沒有 X-Forwarded-For 標頭，會自動退回連線來源，
    # 所以預設 1 在兩種環境都正確。詳見 app/ratelimit.py 的 client_ip()。
    trusted_proxy_hops: int = 1
    # 正式 image 在 build 時注入 commit sha（Dockerfile 的 APP_VERSION），
    # CI 的 verify-deploy 靠 /api/health 回傳的這個值確認線上真的換成新版。
    app_version: str = "dev"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
