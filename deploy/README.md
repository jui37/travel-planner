# juilabs 伺服器

（完整的重建手冊在 Task 5 補齊）

## 演練紀錄

### 2026-11-05 migration 失敗演練（本機，正式 Compose 檔）

做法：build 一個帶 `SELECT 1/0` migration 的 image，tag 成目前使用的 tag，`PULL_SKIP=1 scripts/pull.sh`。

- **第一版 `pull.sh`（直接 `docker compose up -d`）失敗了**：資料庫沒被動到（DDL 在交易內回滾），但 `travel-api` 停在 `Created`、服務中斷。原因：compose 會**先停掉並重建所有要換的容器**，才照依賴順序啟動；migration 一失敗，新後端起不來，舊後端也已經被移除。設計文件原本以為「舊版會繼續服務」，是錯的。
- **修正後**（先用 `docker compose run --rm` 單獨跑 `*-migrate`，成功才 `up -d`）：`pull.sh` exit 1、`travel-api` 的啟動時間沒變、health 仍是舊版本、`alembic_version` 沒變。把 tag 改回好的版本後再跑一次 → 什麼都不做。
- 正式環境遇到這種情況時：timer 每 2 分鐘會重試一次 migration（每次都失敗、後端不受影響），直到修好的版本合併進 main。
