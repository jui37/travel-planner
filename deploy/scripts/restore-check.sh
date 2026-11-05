#!/usr/bin/env bash
# 在 Mac 上驗證一份備份真的還原得回來（不在伺服器上跑：私鑰不能放伺服器）。
# 用法（repo 根目錄，先 docker compose up -d db 起開發用資料庫）：
#   deploy/scripts/restore-check.sh <db-時間.dump.age> <db-時間.counts.tsv> <age 私鑰檔>
# 做法：解密 → 還原到暫存庫 <db>_restore_check → 逐表比對列數 → 無論成敗都刪掉暫存庫。
# 全部一致 exit 0，否則 exit 1。
set -euo pipefail
if [[ $# -ne 3 ]]; then
  echo "用法：$0 <dump.age> <counts.tsv> <age 私鑰檔>" >&2
  exit 2
fi
dump=$1 counts=$2 key=$3
script_dir=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$script_dir/../.." && pwd)

db=$(basename "$dump" | sed -E 's/-[0-9]{8}T[0-9]{6}Z\.dump\.age$//')
scratch="${db}_restore_check"

# 永遠用 repo 根目錄的開發用 Compose，不管呼叫者有沒有設 COMPOSE_FILE
unset COMPOSE_FILE
dc() { docker compose -f "$repo/docker-compose.yml" "$@"; }
admin() { dc exec -T db psql -U app -d postgres -v ON_ERROR_STOP=1 -qtA "$@"; }

trap 'admin -c "DROP DATABASE IF EXISTS \"$scratch\"" > /dev/null 2>&1 || true' EXIT
admin -c "DROP DATABASE IF EXISTS \"$scratch\"" -c "CREATE DATABASE \"$scratch\""

# --no-owner/--no-privileges：還原的地方不一定有 <db>_app 這個角色（Mac、或搬家後的新機器）
age -d -i "$key" "$dump" |
  dc exec -T db pg_restore -U app -d "$scratch" --no-owner --no-privileges --exit-on-error

actual=$(dc exec -T db psql -U app -d "$scratch" -v ON_ERROR_STOP=1 -qtA -F $'\t' \
  -f - < "$script_dir/table-counts.sql")

printf '%-20s %10s %10s\n' 表名 預期 實際
compare() {
  awk -F'\t' '
  NR == FNR { want[$1] = $2; seen[$1] = 1; next }
  { got[$1] = $2; seen[$1] = 1 }
  END {
    bad = 0
    for (t in seen) {
      w = (t in want) ? want[t] : "-"
      g = (t in got) ? got[t] : "-"
      mark = (w == g) ? "" : "  ← 不一致"
      if (w != g) bad = 1
      printf "%-20s %10s %10s%s\n", t, w, g, mark
    }
    exit bad
  }' "$counts" <(echo "$actual") | sort
}

# 放在 if 裡：awk 以 1 結束代表「不一致」，不能讓 set -e 在印出結論前就中止
if compare; then
  echo "還原檢查通過：$db 的每張表列數都一致"
else
  echo "還原檢查失敗：列數不一致" >&2
  exit 1
fi
