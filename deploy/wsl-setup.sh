#!/usr/bin/env bash
# 在 WSL 裡跑 YimmPhonics 的對外網站，讓（同樣在 WSL 裡的）cloudflared tunnel 從 localhost:5184 連進來。
#
#   Cloudflare 後台的 Public Hostname：phonics.yimmhub.com → HTTP → localhost:5184
#   這個 localhost 指的是 WSL，所以網站必須在 WSL 裡跑（Windows 上的 pnpm dev 它連不到，會是 502）。
#
# 和家裡用的開發伺服器分開：
#   - Windows 上的 `pnpm dev`（port 5183）存檔在 D:\Projects\YimmPhonics\saves，給家裡的 iPad 用。
#   - 這個對外網站的存檔在 WSL 的 ~/yimmphonics/saves，兩邊的進度互不相通（使用者 2026-12-07 決定）。
#   - 網站是公開的，沒有登入保護；知道網址的人都能玩、也能改這份存檔（使用者 2026-12-07 決定）。
#
# 第一次設定：
#   git clone git@github.com:miniyang-dev/YimmPhonics.git ~/projects/YimmPhonics
#   bash ~/projects/YimmPhonics/deploy/wsl-setup.sh
# 之後更新程式：再跑一次這支（會 git pull、重新建置、重啟服務）。
set -euo pipefail

SRC="${YIMM_SRC:-$HOME/projects/YimmPhonics}"
SAVES="$HOME/yimmphonics/saves"
PORT=5184
UNIT=yimmphonics.service

mkdir -p "$SAVES" "$HOME/.config/systemd/user"

echo "== 1. 更新程式碼"
git -C "$SRC" pull --ff-only

echo "== 2. 安裝套件並建置（產生 dist）"
cd "$SRC"
pnpm install --frozen-lockfile
pnpm build

echo "== 3. systemd user service"
cat > "$HOME/.config/systemd/user/$UNIT" <<UNIT
[Unit]
Description=YimmPhonics (phonics.yimmhub.com) served on 127.0.0.1:$PORT for the cloudflared tunnel
After=network-online.target

[Service]
WorkingDirectory=$SRC
Environment=YIMM_SAVES=$SAVES
Environment=PATH=$(dirname "$(command -v node)"):/usr/local/bin:/usr/bin:/bin
ExecStart=$(command -v pnpm) exec vite preview --host 127.0.0.1 --port $PORT --strictPort
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
UNIT

systemctl --user daemon-reload
systemctl --user enable "$UNIT"
systemctl --user restart "$UNIT"
sleep 3

echo "== 4. 狀態"
systemctl --user is-active "$UNIT"
echo "-- listening:"; ss -ltn | grep ":$PORT " || echo "NOT LISTENING"
echo "-- index:"; curl -s --max-time 10 -o /dev/null -w "%{http_code}\n" -H "Host: phonics.yimmhub.com" "http://127.0.0.1:$PORT/"
echo "-- 存檔 API:"; curl -s --max-time 10 -o /dev/null -w "%{http_code}\n" -H "Host: phonics.yimmhub.com" "http://127.0.0.1:$PORT/__progress"
