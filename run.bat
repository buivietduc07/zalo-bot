@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist node_modules (
  echo [*] Chua co node_modules, dang cai dat...
  call npm install
)

if not exist data\session.json (
  echo [*] Chua dang nhap. Quet QR truoc...
  call npm run login
)

echo [*] Dang chay bot...
call npm start
pause
