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
AWS Backup：每天對整台 EC2 建一個復原點（AMI＋EBS 快照），保留 7 天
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
3. R2：bucket `juilabs-backup`；lifecycle 規則「14 天後刪除」；API token 權限 Object Read & Write、**只限這個 bucket**。2.2 拿到 Elastic IP 後回來，在 token 加 **Client IP Address Filtering → Include `<EIP>`**：權杖外洩也只有這台機器用得了（代價：Mac 不能用這把權杖，還原時從網頁下載，見第 6 節）。（不能用 R2 時改 Backblaze B2，`BACKUP_REMOTE` 與 rclone 設定換掉即可。）
4. Mac 上 `age-keygen`：私鑰存進密碼管理器（條目 `juilabs age backup key`）後**刪掉本機檔**，記下 `age1...` 公鑰。
5. GitHub classic PAT：只勾 `read:packages`（旁邊的 `read:project` 長得很像，曾經勾錯），效期自選（目前這把 90 天），存進密碼管理器，到期日寫在第 8 節。勾完用 API 確認——PAT 先複製到剪貼簿，在 Mac 上（標頭從 stdin 給 curl，PAT 不會出現在指令列）：
   ```bash
   pbpaste | sed 's/^/Authorization: token /' | curl -sI -H @- https://api.github.com/user | grep -i x-oauth-scopes   # 應該只有 read:packages
   echo -n | pbcopy
   ```
6. Cloudflare → `juilabs.dev` → Security → Settings → **Bot fight mode 關閉**。免費方案的 Bot Fight Mode 對整個網域生效、**不能用規則對單一網址開例外**，會把 CI 的 `verify-deploy`（GitHub runner＝Azure 機房 IP＋curl）擋成 403。關掉之後仍有：安全群組只收 Cloudflare、Cloudflare 的 DDoS 防護（跟 Bot Fight Mode 無關）、後端對登入／註冊的節流。

### 2.2 開機器

1. 確認 region 是 **Sydney (ap-southeast-2)**。
2. 建 key pair（ED25519），`.pem` 放 `~/.ssh/`、`chmod 400`。
3. 安全群組 `juilabs-web`：入站 443／TCP，每個 Cloudflare IPv4 範圍一條（清單同 `caddy/Caddyfile`）。`juilabs-ssh`：入站 22／TCP，來源「我的 IP」（家用 IP 會變，SSH 逾時見第 9 節）。出站預設全開。
4. Launch：Ubuntu Server **24.04 LTS** **64-bit (Arm)**（預設可能是更新的版本，要手動選）、`t4g.small`、上面的 key pair 與兩個安全群組、gp3 **20GB**、**勾選加密**（預設金鑰 `aws/ebs`，免費，快照也會跟著加密）、開 **termination protection**。IMDSv2 維持預設的「必要」。
5. 配 Elastic IP 並關聯到這台機器（所有公有 IPv4 都收費，綁著的 EIP 跟自動配發的一樣價錢）。接著回 2.1 第 3 步幫 R2 token 加 IP 限制。
6. 檢查：`ssh -i ~/.ssh/<key>.pem ubuntu@<EIP>` 登得進去；`curl -m 5 -k https://<EIP>` 與 `nc -vz -w 5 <EIP> 5432` 都**逾時**。

### 2.3 伺服器建置（以 ubuntu 身分 SSH 進去）

```bash
sudo apt update && sudo apt full-upgrade -y
systemctl status unattended-upgrades          # 安全更新自動安裝，Ubuntu 預設開啟

# Docker（官方 apt 套件庫，含 compose plugin）——步驟照 https://docs.docker.com/engine/install/ubuntu/
sudo usermod -aG docker ubuntu && sudo systemctl enable docker
# 登出再登入（群組變更要新的登入才生效）；docker ps 不用 sudo 就能跑才繼續
docker info | grep -i 'storage driver'        # Docker 29 預設 containerd image store（overlayfs），pull.sh 在這上面驗過

# 2GB swap
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 唯讀 deploy key → GitHub repo Settings → Deploy keys（不勾 write）
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ''
cat ~/.ssh/github_deploy.pub
printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
ssh -T git@github.com                         # 指紋跟 GitHub 文件公布的 ED25519 指紋一致才輸入 yes
sudo mkdir /opt/juilabs && sudo chown ubuntu: /opt/juilabs
git clone git@github.com:jui37/travel-planner.git /opt/juilabs

cd /opt/juilabs/deploy
export TERM=xterm-256color                    # Ghostty 使用者：nano 才打得開（每次登入都要，見第 9 節）
cp .env.example .env && cp .env.travel.example .env.travel && chmod 600 .env .env.travel
#   .env：兩個密碼在伺服器上用 openssl rand -hex 32 產生；AGE_RECIPIENT＝公鑰；R2 的 endpoint／key／secret
mkdir certs && chmod 700 certs
#   certs/origin.pem、certs/origin-key.pem：貼上 Origin CA 憑證與私鑰，chmod 600

docker login ghcr.io -u jui37                 # 密碼＝read:packages PAT（登入成功不代表權限對，見第 9 節）
sudo apt install -y age                       # rclone 不用裝：backup.sh 用固定版本的 rclone Docker image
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
2. 實測 `TRUSTED_PROXY_HOPS`：暫時加一個 `traefik/whoami` 容器與 Caddy 路由，看後端收到的 `X-Forwarded-For`，真實 IP 在倒數第幾個就填幾，寫進 `.env.travel` 後 `docker compose up -d travel-api`，再把暫時的東西移除。2026-11-16 實測是倒數第 2 個（`.env.travel.example` 已是 2）；Mac 可能走 IPv6，看到的真實 IP 會是 IPv6 位址。
3. Cloudflare Pages：連 GitHub（只授權這個 repo）；root `frontend`、`npm run build`、輸出 `dist`；環境變數 `VITE_API_BASE_URL=https://travel-api.juilabs.dev`、`NODE_VERSION=22`；自訂網域 `travel.juilabs.dev`。自訂網域狀態是 Verifying 時打開會得到 522，等它自己變 Active；預設的 `*.pages.dev` 網址不能拿來測登入（後端 CORS 只允許自訂網域）。

### 2.5 AWS Backup

主控台的預設值幾乎都要改：

1. 建立備份計畫：選**建立新計畫**（範本的保留期是 35 天）。計畫 `juilabs-daily`、規則 `daily-7d`：每天 00:30（Asia/Taipei）、8 小時內開始、**保留 7 天**（預設 35）、保存庫 `Default`；冷儲存、連續備份、複製到其他 region 都不開。
2. 指派資源：**選取特定資源類型 → EC2 → 這台的執行個體 ID**（預設是「所有資源類型」「所有執行個體」）；IAM 角色用預設角色，第一次會自動建立 `AWSBackupDefaultServiceRole`。
3. 馬上建一次**隨需備份**確認權限沒問題，不要等半夜的排程才發現。這個表單有自己的預設值：資源類型預設 DynamoDB（改 EC2）、保留期預設 35 天（改 7 天）。
4. **重建或換掉這台 EC2 之後，回來把資源指派改成新的執行個體 ID**——指派是綁 ID 的，不改的話備份會默默停掉。

檢查：左側「任務」→ 每天一筆「已完成」。「開始依據」欄是**最晚必須開始的期限**，不是開始時間。保存庫 `Default` → 復原點 → 點進去看「過期日期」＝建立後 7 天。

## 3. 套用設定變更

自動部署**只更新各專案的後端 image**（`*-api`、`*-migrate`）；這個目錄的設定改了要手動套用：

```bash
sudo systemctl stop juilabs-pull.timer        # 改到一半時不要讓自動部署插進來
while systemctl is-active -q juilabs-pull.service; do sleep 2; done   # 停 timer 不會停掉正在跑的那一次，等它跑完
cd /opt/juilabs && git pull                   # 只改 scripts/ 的話到這裡就生效（timer 直接執行 repo 裡的腳本）
cd deploy && docker compose up -d
# 有改 caddy/Caddyfile：up -d 不會重建 caddy（compose 只看設定、不看掛進去的檔案內容），要 reload
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
# 有改 systemd/ 才需要：
sudo cp systemd/* /etc/systemd/system/ && sudo systemctl daemon-reload
sudo systemctl start juilabs-pull.timer
```

**跑 `docker compose up -d` 之前先看 `journalctl -u juilabs-pull --since -1h`**：如果最近有 migration 失敗，本機已經拉了一個壞掉的 `:main`，`pull.sh` 刻意沒換過去；這時不帶服務名稱的 `up -d` 會把後端換成那個壞版本、服務中斷。遇到這種情況只 `up -d` 你改的服務（例如 `docker compose up -d caddy`）。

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

1. 建資料庫。密碼先寫進 `.env`，不要直接打在指令列（會留在 shell 歷史裡，`.env` 也不會有這個值）：
   ```bash
   printf '\nFOO_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" >> .env   # 開頭的 \n：.env 最後一行沒有換行也不會黏在一起
   ( set -a; . ./.env; docker compose exec -T db psql -U postgres -v name=foo -v password="$FOO_DB_PASSWORD" -f /juilabs-db/create-project.sql )
   ```
   外層的括號是 subshell：`.env` 裡所有祕密只在這一行有效，不會留在你的 shell 裡。（執行的那幾秒密碼仍會出現在 `ps` 的指令列；它避開的是 shell 歷史。）
2. `compose.yaml` 加 `foo-migrate`（**名稱必須以 `-migrate` 結尾**，`pull.sh` 靠這個先單獨跑 migration）與 `foo-api`，照 travel 的寫法（連線字串用 `${FOO_DB_PASSWORD}`）。
3. `caddy/Caddyfile` 加 `foo-api.juilabs.dev { tls ...; reverse_proxy foo-api:<port> }`（Origin 憑證是 `*.juilabs.dev`，不用另外申請），套用時要 reload（第 3 節）。
4. `.env` 的 `BACKUP_DATABASES` 加上 `foo`。
5. Cloudflare DNS：`foo-api` 指向 EIP（橘雲）；前端照 2.4。
6. 照第 3 節套用。

## 5. Cloudflare IP 範圍

每季跑一次 `scripts/check-cloudflare-ips.sh`。不一致時**同時**改 `caddy/Caddyfile`（改完 reload，第 3 節）與安全群組 `juilabs-web`。

## 6. 備份與還原

- 檔名：`<db>-<UTC 時間>.dump.age`（加密的 `pg_dump -Fc`）＋`<db>-<UTC 時間>.counts.tsv`（每張表列數）。
- 位置：R2 `juilabs-backup/<db>/`，保留 14 天；伺服器本機 `/var/backups/juilabs` 只留 2 天。
- 上傳用固定版本的 rclone Docker image（版本在 `scripts/backup.sh` 的 `rclone_image`），**先傳 counts 再傳 dump**：遠端每個 dump 都有對應的列數。
- **私鑰在使用者的密碼管理器，條目 `juilabs age backup key`。** 私鑰遺失＝所有 dump 都打不開。
- 驗證還原（在 Mac；需要 Docker Desktop 與 `age`，沒有的話 `brew install age`）：
  1. 下載：Cloudflare → R2 → `juilabs-backup` → `<db>/`，最新一組的 `.dump.age` 和 `.counts.tsv` 各按 `⋯` → Download。R2 權杖鎖了伺服器 IP，Mac 不能用 rclone。**下載的檔名會多一段前綴**（`travel/travel-….dump.age` → `travel_travel-….dump.age`），腳本照樣能用，只是暫存庫名稱變成 `travel_travel_restore_check`。
  2. 從密碼管理器複製私鑰，在 repo 根目錄：
  ```bash
  docker compose up -d db
  deploy/scripts/restore-check.sh ~/Downloads/<下載的 .dump.age> ~/Downloads/<同時間的 .counts.tsv> <(pbpaste)
  echo -n | pbcopy                              # 清掉剪貼簿裡的私鑰
  ```
  `<(pbpaste)` 把剪貼簿內容變成一個暫時的檔案路徑交給 age，私鑰不會寫到硬碟。做完把下載的兩個檔刪掉。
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

### 2026-11-19～23 AWS Backup、重開機、正式還原演練（正式環境）

- **AWS Backup**：計畫 `juilabs-daily`、規則 `daily-7d`（每天 00:30 台北時間、8 小時內開始、保留 7 天）、保存庫 `Default`、資源指派用執行個體 ID。11/19 的隨需備份和 11/20 起每天的排程備份全部成功；復原點（AMI）的過期日期＝建立後 7 天。備份期間網站不受影響。
- **重開機**（11/19）：約 5 分鐘內 health 恢復；caddy／db／travel-api 自己起來、`travel-migrate` 沒有重跑、兩個 timer 照常排程、swap 還在。
- **R2**：11/16 起每晚一組 dump＋counts，沒有漏掉任何一天。
- **還原演練**（11/23，Mac）：用最新的排程備份 `travel-20261122T180021Z`，從 Cloudflare 網頁下載，私鑰用 `<(pbpaste)` 交給 `restore-check.sh`（不寫到硬碟）→ exit 0，9 張表列數全部一致。
- 從 Cloudflare 網頁下載的檔名會多一段 `travel_`（物件路徑的 `/` 換成 `_`），腳本因此把資料庫名推成 `travel_travel`——只影響暫存庫名稱與訊息，比對不受影響。

### 2026-11-23 端到端驗收（合併 PR #41）

- 合併後約 5 分鐘線上換成新的 commit，全程沒有人碰伺服器。伺服器紀錄（UTC）：10:15:23 拉到新 image → 10:15:30 先單獨跑 migration → 10:15:35 舊後端停掉 → 10:15:40 新後端啟動。從外面看，10:15:41 Cloudflare 回過一次 502，10:15:57 就是新版本：**每次部署約中斷 5～20 秒**（設計上接受）。
- `verify-deploy` 第一次是紅的：40 次輪詢全是 HTTP 403，Cloudflare 的事件紀錄寫 Bot fight mode／Managed Challenge（來源 AS8075 Microsoft、curl）。關掉 Bot Fight Mode（2.1 第 6 步）後 Re-run failed jobs，幾秒內變綠。
- 已知的小問題：`up -d` 會把 `travel-migrate` 重建並再啟動一次，**migration 每次部署跑兩次**（第二次沒有新的 migration 可跑），後端要等它結束，多約 3 秒中斷。不能直接把它從 `up -d` 拿掉——`pull.sh` 靠「容器的 image 跟 tag 不同」判斷有沒有新版本，不重建的話每 2 分鐘都會被當成有新版本。
- 伺服器上照第 3 節 `git pull` 拿到新腳本；`RCLONE_RETRIES=1 scripts/backup.sh` 只試一次就上傳成功（新版 rclone image），之後 `sudo apt remove -y rclone`。

## 8. 成本與到期日

| 項目 | 內容 |
|---|---|
| 每月估算 | 約 US$22（EC2 $16＋EBS $2＋IPv4 $3.65＋快照 <$1） |
| AWS 額度 | $120；免費方案到 **2027-05-04**，額度可能更早用完 |
| GHCR PAT 到期日 | **2027-02-10**（classic、只有 `read:packages`、90 天）。過期後 `pull.sh` 每次都「拉取失敗」、停止更新，**正在跑的服務不受影響**。換法：建新 PAT → 伺服器上 `docker login ghcr.io -u jui37` 貼新的 → 手動跑一次 `scripts/pull.sh`，exit 0 → GitHub 刪掉舊的 → 更新這格 |
| Origin CA 憑證 | 2041-11-07 到期 |
| GHCR | 每次合併留一個 sha tag 的 image；目前儲存免費，GitHub 改收費前會通知，屆時再設清理規則 |

到期前要決定：升級付費（剩餘額度保留到開戶滿 12 個月）或關掉。升級後設 spend limit，**不要開「暫停閒置資源」選項**——低流量的 EC2 會被判定為閒置。**不要按「啟用進階功能」**，那是搬東京時才做的不可逆決定。

## 9. 疑難排解

| 症狀 | 原因 | 怎麼做 |
|---|---|---|
| SSH 逾時 | 家裡的對外 IP 換了，安全群組 `juilabs-ssh` 還是舊的 | Mac 上 `curl -4 -s https://checkip.amazonaws.com`，把 `juilabs-ssh` 的來源**改成**（不是新增）`<新 IP>/32` |
| `Error opening terminal: xterm-ghostty`、systemctl 說 terminal is not fully functional | Ghostty 的終端機型號，Ubuntu 24.04 不認得 | 每次登入後 `export TERM=xterm-256color` |
| `pull.sh` 拉取失敗、`denied` | PAT 過期，或勾錯權限 | 照 2.1 第 5 步用 API 查 `x-oauth-scopes`。`docker login` 成功不代表權限對 |
| 備份 `403 AccessDenied` | bucket 名字不對（R2 對不存在的 bucket 也回 403），或權杖的 IP 限制不含這台 | 對照 `.env` 的 `BACKUP_REMOTE` 與 R2 上的 bucket 名稱；確認權杖的 IP 限制是這台的 EIP |
| CI 的 `verify-deploy` 紅：10 分鐘內線上沒換版 | 拉取失敗、migration 失敗，或新後端起不來 | 伺服器上 `journalctl -u juilabs-pull --since -30min`、`docker compose ps -a`。錯誤訊息裡的「最後一次 HTTP／version」也是線索：version 還是舊的＝伺服器沒換；HTTP 403 而服務本身正常＝Cloudflare 擋了 GitHub 的機器——到 Security → Analytics 看事件的 Service 欄，是 Bot fight mode 就照 2.1 第 6 步關掉，再按 Re-run failed jobs |
| 重建 EC2 之後 AWS Backup 沒有新任務 | 資源指派綁的是舊的執行個體 ID | 照 2.5 第 4 步改 |
