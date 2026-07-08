# Travel Planner — 專案指南

多使用者旅行行程規劃 app。設計文件：`docs/superpowers/specs/2026-07-07-travel-planner-v1-design.md`（本地，不進 git）

## 技術棧

- `backend/`：FastAPI + SQLAlchemy 2.0 (sync) + Alembic，uv 管理（跑指令一律 `uv run`，且必須在 backend/ 目錄下）
- `frontend/`：React + Vite + TypeScript（Node 22）
- DB：PostgreSQL（開發跑 docker compose：`docker compose up -d db`）

## 常用指令

- 後端 dev：`cd backend && uv run uvicorn app.main:app --reload --port 8000`
- 前端 dev：`cd frontend && npm run dev`（proxy /api → 8000）
- 測試：`cd backend && uv run pytest`
- Lint：`cd backend && uv run ruff check .`
- Migration：`cd backend && uv run alembic upgrade head`

## 慣例

- Conventional Commits（feat:/fix:/docs:/chore:/ci:/test:）；M3 起 feature branch → PR → CI 綠才合併
- 錢一律存整數分；DB 連線 scheme 用 `postgresql+psycopg://`
- `.env` 永不 commit（hook 會擋）；`.env.example` 才是進 git 的樣板；lockfile 必須 commit
- git push 用 `git@github-person:...` 別名（雙帳號 SSH 設定）

## 協作模式（重要）

- 使用者在學習：做決定前先講 why 和 trade-off；每個 diff 等使用者讀過再 commit
- 「第一次」的操作（測試/PR/部署）由使用者親手做
- 進入新階段時，告知該階段在練哪個真實世界技能
