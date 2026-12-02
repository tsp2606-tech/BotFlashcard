@echo off
title He Thong Bot Flashcard & Mini App (Production)
chcp 65001 >nul
echo ========================================================
echo   KHOI DONG HE THONG BOT FLASHCARD TELEGRAM & MINI APP
echo   Che do: Production 1 Cong Duy Nhat (Port 5000)
echo   Domain: https://stretch-thirsting-creasing.ngrok-free.dev
echo ========================================================
echo.

cd /d "%~dp0"

if not exist "%~dp0frontend\dist\index.html" (
  echo [1/3] Chua co ban build Frontend, dang build production...
  pushd "%~dp0frontend"
  call npm run build
  popd
) else (
  echo [1/3] Da co san ban build Frontend (frontend\dist).
  echo       (Neu vua sua giao dien, hay chay: cd frontend ^&^& npm run build)
)

echo [2/3] Dang khoi dong Server Tong (Backend API + Mini App + Bot - Port 5000)...
start "StudyAI Server (Port 5000)" cmd /k "cd /d "%~dp0backend" && set NODE_ENV=production && node server.js"

echo [3/3] Dang ket noi Ngrok Tunnel toi cong 5000...
start "Ngrok Tunnel (Port 5000)" cmd /k "ngrok http 127.0.0.1:5000 --url=https://stretch-thirsting-creasing.ngrok-free.dev"

echo.
echo ========================================================
echo   TAT CA DICH VU DA DUOC KHOI DONG THANH CONG!
echo   Mini App va API chay chung tren Port 5000 (nhanh & gon).
echo ========================================================
pause
