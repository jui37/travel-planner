# juilabs 伺服器

一台 EC2（Sydney `ap-southeast-2`、`t4g.small`、ARM）用 Docker Compose 跑所有專案的後端與資料庫。
目標：**照這份手冊做，不需要回想當初點過什麼**，就能從零重建（之後搬去東京也是照這份）。

## 1. 架構

```
瀏覽器 ─→ https://travel.juilabs.dev      ─→ Cloudflare Pages（前端）
       └→ https://travel-api.juilabs.dev ─→ Cloudflare（代理、TLS）
                                              │ HTTPS（Origin CA 憑證，Full strict）
                                              ▼
                     EC2（Elastic IP；安全群組：443 只收 Cloudflare、22 只收自己的 IP）
                     └─ docker compose（專案名 juilabs，本目錄）
                          ├─ caddy           依網址分流
                          ├─ travel-api      ghcr.io/jui37/travel-planner-api:main
                          ├─ travel-migrate  一次性 alembic upgrade head
                          └─ db              Postgres 17，不對外；每個專案一個 database＋角色
systemd timer：juilabs-pull（每 2 分鐘拉新版本）、juilabs-backup（每天 18:00 UTC 加密備份到 R2）
AWS Backup：每天對 EBS 拍快照，保留 7 天
```

| 檔案 | 用途 |
|---|---|
| `compose.yaml` | 正式環境的服務 |
| `compose.local.yaml` | 本機驗證用覆寫（不起 Caddy，後端開在 127.0.0.1:8080） |
| `caddy/Caddyfile` | Cloudflare IP 範圍、憑證、各專案的網址（掛整個 `caddy/` 目錄，見第 3 節） |
| `.env.example` → `.env` | 資料庫密碼、image、備份設定（**不進 git**） |
| `.env.travel.example` → `.env.travel` | travel 後端設定（**不進 git**） |
| `db/create-project.sql` | 建立一個專案的角色＋資料庫 |
| `scripts/pull.sh` | 拉新版本、migration 成功才換後端 |
| `scripts/backup.sh`、`scripts/restore-check.sh` | 每日加密備份、在 Mac 上驗證還原 |
| `scripts/check-cloudflare-ips.sh` | 比對 Caddyfile 與 Cloudflare 公布的 IP 範圍 |
| `systemd/` | 兩組 service＋timer |

## 2. 從零重建

> 主控台的畫面常改版，以下寫的是「要達成什麼」；看不懂畫面時先截圖再問。

### 2.1 事前準備（Cloudflare、金鑰、權杖）

1. Cloudflare → `juilabs.dev` → SSL/TLS 模式 **Full (strict)**，開 **Always Use HTTPS**。
2. SSL/TLS → Origin Server → 建 Origin CA 憑證：主機名 `*.juilabs.dev, juilabs.dev`、15 年。憑證與私鑰存進密碼管理器（**私鑰只顯示一次**）。
3. R2：bucket `juilabs-backups`；lifecycle 規則「14 天後刪除」；API token 權限 Object Read & Write、**只限這個 bucket**。（不能用 R2 時改 Backblaze B2，`BACKUP_REMOTE` 與 rclone 設定換掉即可。）
4. Mac 上 `age-keygen`：私鑰存進密碼管理器（條目 `juilabs age backup key`）後**刪掉本機檔**，記下 `age1...` 公鑰。
5. GitHub classic PAT：只勾 `read:packages`，效期 1 年，存進密碼管理器，到期日寫在第 8 節。

### 2.2 開機器

1. 確認 region 是 **Sydney (ap-southeast-2)**。
2. 建 key pair（ED25519），`.pem` 放 `~/.ssh/`、`chmod 400`。
3. 安全群組 `juilabs-web`：入站 443／TCP，每個 Cloudflare IPv4 範圍一條（清單同 `caddy/Caddyfile`）。`juilabs-ssh`：入站 22／TCP，來源「我的 IP」。出站預設全開。
4. Launch：Ubuntu Server 24.04 LTS **64-bit (Arm)**、`t4g.small`、上面的 key pair 與兩個安全群組、gp3 **20GB**、開 **termination protection**。
5. 配 Elastic IP 並關聯到這台機器。
6. 檢查：`ssh -i ~/.ssh/<key>.pem ubuntu@<EIP>` 登得進去；`curl -m 5 -k https://<EIP>` 與 `nc -vz -w 5 <EIP> 5432` 都**逾時**。

### 2.3 伺服器建置（以 ubuntu 身分 SSH 進去）

```bash
sudo apt update && sudo apt full-upgrade -y
systemctl status unattended-upgrades          # 安全更新自動安裝，Ubuntu 預設開啟

# Docker（官方 apt 套件庫，含 compose plugin）——步驟照 https://docs.docker.com/engine/install/ubuntu/
sudo usermod -aG docker ubuntu && sudo systemctl enable docker   # 之後重新登入一次

# 2GB swap
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 唯讀 deploy key → GitHub repo Settings → Deploy keys（不勾 write）
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ''
cat ~/.ssh/github_deploy.pub
printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n' >> ~/.ssh/config
sudo mkdir /opt/juilabs && sudo chown ubuntu: /opt/juilabs
git clone git@github.com:jui37/travel-planner.git /opt/juilabs

cd /opt/juilabs/deploy
cp .env.example .env && cp .env.travel.example .env.travel && chmod 600 .env .env.travel
#   .env：兩個密碼用 openssl rand -hex 32；AGE_RECIPIENT＝公鑰；R2 的 endpoint／key／secret
mkdir certs && chmod 700 certs
#   certs/origin.pem、certs/origin-key.pem：貼上 Origin CA 憑證與私鑰，chmod 600

docker login ghcr.io -u jui37                 # 密碼＝read:packages PAT
sudo apt install -y age rclone
sudo mkdir -p /var/backups/juilabs && sudo chown ubuntu: /var/backups/juilabs

docker compose up -d
docker compose ps -a                          # travel-migrate 應為 Exited (0)，其他 Up
curl -sk --resolve travel-api.juilabs.dev:443:127.0.0.1 https://travel-api.juilabs.dev/api/health

sudo cp systemd/* /etc/systemd/system/ && sudo systemctl daemon-reload
sudo systemctl enable --now juilabs-pull.timer juilabs-backup.timer
systemctl list-timers | grep juilabs
sudo systemctl start juilabs-backup && journalctl -u juilabs-backup -n 5   # R2 應出現第一份
```

### 2.4 DNS 與前端

1. Cloudflare DNS：`A travel-api → <EIP>`，**Proxied（橘雲）**。
2. 實測 `TRUSTED_PROXY_HOPS`：暫時加一個 `traefik/whoami` 容器與 Caddy 路由，看後端收到的 `X-Forwarded-For`，真實 IP 在倒數第幾個就填幾，寫進 `.env.travel` 後 `docker compose up -d travel-api`，再把暫時的東西移除。
3. Cloudflare Pages：連 GitHub（只授權這個 repo）；root `frontend`、`npm run build`、輸出 `dist`；環境變數 `VITE_API_BASE_URL=https://travel-api.juilabs.dev`、`NODE_VERSION=22`；自訂網域 `travel.juilabs.dev`。

### 2.5 AWS Backup

備份計畫：每天、保留 7 天，資源指派這台 EC2。

## 3. 套用設定變更

自動部署**只更新各專案的後端 image**（`*-api`、`*-migrate`）；這個目錄的設定改了要手動套用：

```bash
cd /opt/juilabs && git pull
cd deploy && docker compose up -d
# 有改 caddy/Caddyfile：up -d 不會重建 caddy（compose 只看設定、不看掛進去的檔案內容），要 reload
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
# 有改 systemd/ 才需要：
sudo cp systemd/* /etc/systemd/system/ && sudo systemctl daemon-reload
```

設定檔一律以**目錄**掛進容器（`./caddy`、`./db`）。不要改回單一檔案掛載：`git pull` 換檔會換 inode，Linux 上單一檔案的 bind mount 會一直指著舊檔。

### 平台 image 手動更新（caddy、postgres）

它們重啟會影響所有專案，所以不自動更新。建議每季（和第 5 節一起）在有人看著時做，**避開 18:00 UTC 的備份**：

```bash
cd /opt/juilabs/deploy
docker compose pull caddy db && docker compose up -d caddy db
docker compose ps -a && curl -s https://travel-api.juilabs.dev/api/health
```
Postgres 換主版本（例如 17 → 18）不能這樣做，資料目錄不相容，要用 `pg_dump` 搬。

## 4. 新增一個專案（以 `foo` 為例）

1. 建資料庫：`docker compose exec -T db psql -U postgres -v name=foo -v password=<openssl rand -hex 32> -f /juilabs-db/create-project.sql`
2. `compose.yaml` 加 `foo-migrate`（**名稱必須以 `-migrate` 結尾**，`pull.sh` 靠這個先單獨跑 migration）與 `foo-api`，照 travel 的寫法。
3. `caddy/Caddyfile` 加 `foo-api.juilabs.dev { tls ...; reverse_proxy foo-api:<port> }`（Origin 憑證是 `*.juilabs.dev`，不用另外申請），套用時要 reload（第 3 節）。
4. `.env` 的 `BACKUP_DATABASES` 加上 `foo`。
5. Cloudflare DNS：`foo-api` 指向 EIP（橘雲）；前端照 2.4。
6. 照第 3 節套用。

## 5. Cloudflare IP 範圍

每季跑一次 `scripts/check-cloudflare-ips.sh`。不一致時**同時**改 `caddy/Caddyfile`（改完 reload，第 3 節）與安全群組 `juilabs-web`。

## 6. 備份與還原

- 檔名：`<db>-<UTC 時間>.dump.age`（加密的 `pg_dump -Fc`）＋`<db>-<UTC 時間>.counts.tsv`（每張表列數）。
- 位置：R2 `juilabs-backups/<db>/`，保留 14 天；伺服器本機 `/var/backups/juilabs` 只留 2 天。
- **私鑰在使用者的密碼管理器，條目 `juilabs age backup key`。** 私鑰遺失＝所有 dump 都打不開。
- 驗證還原（在 Mac，repo 根目錄）：
  ```bash
  docker compose up -d db
  deploy/scripts/restore-check.sh <下載的 .dump.age> <同時間的 .counts.tsv> <私鑰暫存檔>
  rm <私鑰暫存檔>
  ```
- 看備份有沒有跑：`journalctl -u juilabs-backup --since -2d`。**目前沒有失敗通知**，靠定期看。

## 7. 演練紀錄

### 2026-11-05 migration 失敗演練（本機，正式 Compose 檔）

做法：build 一個帶 `SELECT 1/0` migration 的 image，tag 成目前使用的 tag，`PULL_SKIP=1 scripts/pull.sh`。

- **第一版 `pull.sh`（直接 `docker compose up -d`）失敗了**：資料庫沒被動到（DDL 在交易內回滾），但 `travel-api` 停在 `Created`、服務中斷。原因：compose 會**先停掉並重建所有要換的容器**，才照依賴順序啟動；migration 一失敗，新後端起不來，舊後端也已經被移除。設計文件原本以為「舊版會繼續服務」，是錯的。
- **修正後**（先用 `docker compose run --rm` 單獨跑 `*-migrate`，成功才 `up -d`）：`pull.sh` exit 1、`travel-api` 的啟動時間沒變、health 仍是舊版本、`alembic_version` 沒變。把 tag 改回好的版本後再跑一次 → 什麼都不做。
- 正式環境遇到這種情況時：timer 每 2 分鐘會重試一次 migration（每次都失敗、後端不受影響），直到修好的版本合併進 main。

### 2026-11-05 備份與還原（本機）

- 備份產出 `age-encryption.org/v1` 開頭的加密檔＋列數清單；在**沒有 `travel_app` 角色**的開發用資料庫上還原，列數全部一致。
- 守門：竄改列數清單 → `restore-check.sh` exit 1 並指出哪張表；停掉 db 讓管線裡的 `pg_dump` 失敗 → `backup.sh` exit 1、遠端與本機都沒有多出殘檔。

## 8. 成本與到期日

| 項目 | 內容 |
|---|---|
| 每月估算 | 約 US$22（EC2 $16＋EBS $2＋IPv4 $3.65＋快照 <$1） |
| AWS 額度 | $120；免費方案到 **2027-05-04**，額度可能更早用完 |
| GHCR PAT 到期日 | （建置時填） |
| GHCR | 每次合併留一個 sha tag 的 image；目前儲存免費，GitHub 改收費前會通知，屆時再設清理規則 |

到期前要決定：升級付費（剩餘額度保留到開戶滿 12 個月）或關掉。升級後設 spend limit，**不要開「暫停閒置資源」選項**——低流量的 EC2 會被判定為閒置。**不要按「啟用進階功能」**，那是搬東京時才做的不可逆決定。
