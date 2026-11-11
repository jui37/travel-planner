#!/bin/sh
# 只在第一次初始化資料目錄（空的 pgdata volume）時執行。之後新增專案照 README 手動跑 create-project.sql。
set -eu
psql --username "$POSTGRES_USER" --dbname postgres \
  -v name=travel -v password="$TRAVEL_DB_PASSWORD" -f /juilabs-db/create-project.sql
