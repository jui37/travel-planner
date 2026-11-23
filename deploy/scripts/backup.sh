#!/usr/bin/env bash
# 由 juilabs-backup.timer 每天執行（WorkingDirectory=/opt/juilabs/deploy），設定讀 deploy/.env。
# 每個資料庫產出兩個檔並上傳到 $BACKUP_REMOTE/<db>/：
#   <db>-<UTC 時間>.dump.age    pg_dump -Fc，用 age 公鑰加密（伺服器上沒有私鑰，解不開）
#   <db>-<UTC 時間>.counts.tsv  每張表的列數，給 restore-check.sh 比對（不含個資，不加密）
# 任何一段失敗（包含管線裡的 pg_dump）→ 刪掉這一輪的本機檔、不再上傳、非零結束。
# 本機只留 2 天內的檔；遠端的保留期由 R2 的 lifecycle 規則（14 天）負責。
set -Eeuo pipefail
cd "$(dirname "$0")/.."
set -a
# shellcheck source=/dev/null
source .env
set +a

: "${AGE_RECIPIENT:?在 deploy/.env 設定 AGE_RECIPIENT（age 公鑰）}"
: "${BACKUP_REMOTE:?在 deploy/.env 設定 BACKUP_REMOTE}"
databases=${BACKUP_DATABASES:-travel}
local_dir=${BACKUP_LOCAL_DIR:-/var/backups/juilabs}

# rclone 用固定版本的官方 image，不用 apt 裝的：Ubuntu 24.04 的 v1.60.1 對 R2 每個檔案的
# 第一次上傳都回 501，靠重試才成功（2026-11-16 對照實驗：同檔案同設定只換版本，新版直接成功）。
# 版本寫在這裡，重建機器拿到的是同一版；要升級就改這一行。
rclone_image=rclone/rclone:1.76.0
# R2 設定是上面 source 進來的 RCLONE_* 變數。-e 只給名字，docker 從目前環境取值，
# 金鑰不會出現在指令列（ps 看得到指令列）。變數名刻意用小寫，免得自己也被當成 RCLONE_ 設定。
rclone_env=()
for v in $(compgen -v RCLONE_); do rclone_env+=(-e "$v"); done
# --config ""：設定全部來自環境變數、不找設定檔（也就不會每次印「Config file not found」）
upload() { # upload <本機檔> → $BACKUP_REMOTE/<db>/<檔名>
  docker run --rm "${rclone_env[@]}" -v "$local_dir":/data:ro "$rclone_image" --config "" \
    copyto "/data/$(basename "$1")" "$BACKUP_REMOTE/$db/$(basename "$1")"
}

log() { echo "$(date -u +%FT%TZ) $*"; }

this_round=()
on_error() {
  rm -f "${this_round[@]}"
  log "備份失敗：已刪掉這一輪的本機檔。遠端若只有這一輪的 .counts.tsv、沒有 .dump.age，那組不完整，忽略即可"
}
trap on_error ERR

mkdir -p "$local_dir"
ts=$(date -u +%Y%m%dT%H%M%SZ)

for db in $databases; do
  dump="$local_dir/$db-$ts.dump.age"
  counts="$local_dir/$db-$ts.counts.tsv"
  this_round+=("$dump" "$counts")

  docker compose exec -T db pg_dump -U postgres -Fc "$db" | age -r "$AGE_RECIPIENT" -o "$dump"
  docker compose exec -T db psql -U postgres -d "$db" -v ON_ERROR_STOP=1 -qtA -F $'\t' \
    -f - < scripts/table-counts.sql > "$counts"

  # 先傳列數、再傳 dump：中途失敗時遠端最多多一個孤兒列數檔，
  # 不會出現「最新的 dump 沒有列數可以比對」——遠端每個 dump 都有對應的列數
  upload "$counts"
  upload "$dump"
  log "$db 已備份：$(basename "$dump")（$(wc -c < "$dump" | tr -d ' ') bytes）"
done

find "$local_dir" -type f \( -name '*.dump.age' -o -name '*.counts.tsv' \) -mtime +1 -delete
