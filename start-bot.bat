@echo off
title He Thong Bot Flashcard & Mini App
chcp 65001 >nul
echo ========================================================
echo   KHOI DONG HE THONG BOT FLASHCARD TELEGRAM & MINI APP
echo   Domain: https://stretch-thirsting-creasing.ngrok-free.dev
echo ========================================================
echo.

cd /d "%~dp0"

echo [1/3] Dang khoi dong Backend Server (Port 5000)...
start "Backend Server (Port 5000)" cmd /k "cd /d "%~dp0backend" && node server.js"

echo [2/3] Dang khoi dong Frontend Mini App (Port 3000)...
start "Frontend Mini App (Port 3000)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo [3/3] Dang ket noi Ngrok Tunnel ra Internet...
start "Ngrok Tunnel (Domain Co Dinh)" cmd /k "ngrok http 127.0.0.1:3000 --url=https://stretch-thirsting-creasing.ngrok-free.dev"

echo.
echo ========================================================
echo   TAT CA DICH VU DA DUOC KHOI DONG THANH CONG!
echo   Ban chi can treo may nhu the nay, bot se hoat dong 24/7.
echo ========================================================
pause
