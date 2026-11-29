#!/usr/bin/env bash
# Chay bot (Linux / macOS)
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Chua co node_modules, dang cai dat..."
  npm install
fi

if [ ! -f data/session.json ]; then
  echo "[*] Chua dang nhap. Quet QR truoc..."
  npm run login
fi

echo "[*] Dang chay bot..."
npm start
