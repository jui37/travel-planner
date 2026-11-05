#!/usr/bin/env bash
# 比對 Caddyfile 的 trusted_proxies 與 Cloudflare 目前公布的 IP 範圍。
# 一致 → exit 0；不一致 → 印出差異、exit 1（記得連 EC2 安全群組一起改）。
# 建議每季跑一次：deploy/scripts/check-cloudflare-ips.sh
set -euo pipefail
cd "$(dirname "$0")/.."

published=$(
  {
    curl -fsS https://www.cloudflare.com/ips-v4
    echo
    curl -fsS https://www.cloudflare.com/ips-v6
    echo
  } | grep -v '^$' | sort
)
configured=$(
  grep -E '^[[:space:]]*trusted_proxies static' caddy/Caddyfile |
    sed -E 's/.*trusted_proxies static//' | tr -s ' \t' '\n' | grep -v '^$' | sort
)

missing=$(comm -23 <(echo "$published") <(echo "$configured"))
stale=$(comm -13 <(echo "$published") <(echo "$configured"))

if [[ -z "$missing" && -z "$stale" ]]; then
  echo "Caddyfile 與 Cloudflare 公布的 $(echo "$published" | wc -l | tr -d ' ') 個範圍一致"
  exit 0
fi
[[ -n "$missing" ]] && printf 'Cloudflare 有、Caddyfile 缺少：\n%s\n' "$missing"
[[ -n "$stale" ]] && printf 'Caddyfile 有、Cloudflare 已不再公布：\n%s\n' "$stale"
echo "→ 同步修改 Caddyfile 與 EC2 安全群組 juilabs-web"
exit 1
