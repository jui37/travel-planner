#!/usr/bin/env bash
# 由 juilabs-pull.timer 每 2 分鐘執行一次（WorkingDirectory=/opt/juilabs/deploy）。
#   1. 拉新 image。失敗（PAT 過期、網路斷）→ 不動任何容器，非零結束。
#   2. 每個容器：比較「它正在用的 image」與「它的 tag 現在指向的 image」。
#      全部一樣 → 什麼都不做（不啟動、不重建，包括 travel-migrate）。
#   3. 有不一樣 → 先用 docker compose run 單獨跑有變的 *-migrate 服務；全部成功才 docker compose up -d
#      換新的後端，最後清掉舊 image。
#      為什麼不直接 up -d：compose 會先停掉並重建所有要換的容器，才照依賴順序啟動——
#      migration 失敗時新後端起不來、舊後端也已經被移除，服務就斷了（2026-11-05 本機演練實測）。
#   只處理各專案的 app 服務（名稱以 -api 或 -migrate 結尾）。caddy、db 這類平台 image
#   不自動更新——它們重啟會影響所有專案，照 README「平台 image 手動更新」在有人看著時做。
# PULL_SKIP=1 會跳過第 1 步，只供本機測試（本機自己 build 的 tag 不在 registry 上）。
# 本機測試時用 COMPOSE_FILE=compose.yaml:compose.local.yaml 指定設定檔（docker compose 原生支援）。
set -euo pipefail
cd "$(dirname "$0")/.."

log() { echo "$(date -u +%FT%TZ) $*"; }

# 不用 mapfile：macOS 內建的 bash 3.2 沒有，本機測試也要能跑
app_services=()
while IFS= read -r s; do app_services+=("$s"); done < <(docker compose config --services | grep -E -- '-(api|migrate)$')

if [[ "${PULL_SKIP:-0}" != 1 ]]; then
  # 成功時不印任何東西：每 2 分鐘一次，Compose v5 不理 --quiet，每次都會印「Image … Pulled」塞滿日誌。
  # 輸出先收起來，失敗時才印出來（PAT 過期、權限不對的訊息都在裡面）。
  if ! pull_output=$(docker compose pull "${app_services[@]}" 2>&1); then
    echo "$pull_output"
    log "拉取失敗，維持現狀（沒有動任何容器）"
    exit 1
  fi
fi

changed=()
for cid in $(docker compose ps -a -q "${app_services[@]}"); do
  read -r service ref running < <(
    docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}} {{.Config.Image}} {{.Image}}' "$cid"
  )
  wanted=$(docker image inspect -f '{{.Id}}' "$ref")
  if [[ "$wanted" != "$running" ]]; then
    changed+=("$service")
  fi
done

if [[ ${#changed[@]} -eq 0 ]]; then
  exit 0
fi

log "有新版本：${changed[*]}，開始更新"
for service in "${changed[@]}"; do
  if [[ "$service" == *-migrate ]] && ! docker compose run --rm -T --no-deps "$service"; then
    log "$service 失敗，停止更新；正在跑的後端維持舊版，沒有被動到"
    exit 1
  fi
done
# --no-deps：只動有變的 app 服務，不順手重建 db／caddy
if ! docker compose up -d --no-deps "${changed[@]}"; then
  log "docker compose up -d 失敗，請看 docker compose ps -a 與 docker compose logs"
  exit 1
fi
docker image prune -f > /dev/null
log "更新完成：${changed[*]}"
