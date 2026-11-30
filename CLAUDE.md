# Travel Planner

多使用者旅行行程規劃 web app：按天拖拉排行程、唯讀分享連結、旅費記帳分帳。
正式環境：前端 https://travel.juilabs.dev、API https://travel-api.juilabs.dev。
設計文件與規格書在 `docs/`（只在本機，不進 git）。

## 目錄

| 目錄 | 內容 |
|---|---|
| `backend/` | FastAPI + SQLAlchemy 2.0（同步）+ Alembic，用 uv 管理 |
| `frontend/` | React + Vite + TypeScript（Node 22）；單元測試 vitest、E2E Playwright |
| `deploy/` | 正式環境：EC2 上的 Docker Compose（Caddy、後端、Postgres）、加密備份、systemd timer。操作手冊在 `deploy/README.md` |
| `.github/workflows/ci.yml` | PR 跑後端、前端、API 契約、E2E；合併進 main 後再推 image、驗收部署 |

## 指令

後端指令一律在 `backend/` 下用 `uv run`。`docker compose` 一律在 repo 根目錄跑：compose 用目錄名當專案名，在別的目錄跑會開出一個全新的空資料庫。

| 做什麼 | 指令 |
|---|---|
| 開發用資料庫 | `docker compose up -d db` |
| 後端 dev | `cd backend && uv run uvicorn app.main:app --reload --port 8000` |
| 前端 dev | `cd frontend && npm run dev`（`/api` 代理到 8000） |
| Migration | `cd backend && uv run alembic upgrade head` |
| 後端 lint／測試 | `cd backend && uv run ruff check . && uv run pytest` |
| 前端型別／lint／測試 | `cd frontend && ./node_modules/.bin/tsc -b && ./node_modules/.bin/oxlint && npm test` |
| E2E | `cd frontend && npm run e2e`（會自己起前後端；資料庫要先起好並跑過 migration） |
| 更新 API 型別 | `cd backend && uv run python -m scripts.dump_openapi`，再 `cd frontend && npm run codegen` |

## 規則

- **API 契約**：後端的 request／response schema 一改，就用上面的「更新 API 型別」重新產生 `backend/openapi.json` 與 `frontend/src/api/schema.d.ts`，兩個一起 commit。這兩個檔絕不手改。CI 會檢查兩者有沒有漂移；本機要自己比對時，`git diff -- backend/openapi.json frontend/src/api/schema.d.ts` 必須在根目錄跑，在子目錄跑會比對到不存在的路徑而假綠燈。
- **錢**一律存整數分。DB 連線字串用 `postgresql+psycopg://`。
- **IP 節流**：key 一律用 `app.ratelimit.rate_limit_key()`，不要直接拿 `client_ip()`——IPv6 換個位址就能繞過（有結構性測試擋）。
- **`TRUSTED_PROXY_HOPS`**＝後端前面有幾層可信代理（正式環境 Cloudflare → Caddy＝2）。改部署架構時要一起檢查：設太小所有人共用一個節流桶，設太大客戶端偽造 `X-Forwarded-For` 就能繞過。
- **秘密**：`.env` 永不 commit，進 git 的只有 `*.example` 樣板。lockfile 要 commit。
- **Git**：Conventional Commits（`feat:`／`fix:`／`docs:`／`chore:`／`ci:`／`test:`）；feature branch → PR → CI 全綠才合併。push 用 SSH 別名 `git@github-person:jui37/travel-planner.git`（這台機器設了兩個 GitHub 帳號，直接用 `github.com` 會拿到錯的金鑰）。
- **部署是自動的**：合併進 main 後 CI 推 `ghcr.io/jui37/travel-planner-api:main`，伺服器每 2 分鐘自己來拉，migration 成功才換新版；CI 最後確認線上 `/api/health` 的 version 等於這次的 commit。前端由 Cloudflare Pages 從 main 建置。

## 協作方式

這個專案除了做出產品，也是用來把每個環節學會，所以請照這個方式合作：

- 做決定前先說明原因與取捨，不要只給結論。
- 第一次做的操作（第一次寫某種測試、開 PR、部署）由我親手做，你在旁邊說明。
- 審查以 PR 為單位：PR 內可以自由 commit；開 PR 時附「關鍵決策」與「最該讀的三個檔案」。導讀挑第一次出現的概念、碰到 auth／cookie／CORS 的地方、之後會被照抄的樣板；重複的模式與產生出來的檔案不列。
- 進入新階段時，說明這個階段在練哪個實際工作會用到的技能。
