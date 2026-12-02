@echo off
title Cai Dat Thu Vien va Moi Truong - StudyAI BotFlashcard
chcp 65001 >nul
setlocal

echo ============================================================
echo   CAI DAT THU VIEN CAN THIET (REQUIRES) - STUDYAI BOTFLASHCARD
echo ============================================================
echo.

cd /d "%~dp0"

:: 1. Kiem tra Node.js va npm
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] May tinh cua ban CHUA cai Node.js!
  echo       Vui long tai va cai Node.js 18+ tai: https://nodejs.org
  echo       Sau khi cai xong, hay mo lai file requires.bat nay.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay npm! Hay cai lai Node.js tu https://nodejs.org
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
for /f "tokens=*" %%v in ('npm -v') do set "NPM_VER=%%v"
echo [OK] Da tim thay Node.js %NODE_VER% va npm %NPM_VER%
echo.

:: 2. Cai dat thu vien Backend
echo [1/4] Dang cai dat thu vien cho Backend - express, cors, dotenv...
pushd "%~dp0backend"
call npm install
if errorlevel 1 (
  popd
  echo [LOI] Cai dat thu vien Backend that bai! Kiem tra lai ket noi mang.
  pause
  exit /b 1
)
popd
echo [OK] Cai dat Backend thanh cong!
echo.

:: 3. Cai dat thu vien Frontend
echo [2/4] Dang cai dat thu vien cho Frontend - React, Vite, Tailwind, Lucide...
pushd "%~dp0frontend"
call npm install
if errorlevel 1 (
  popd
  echo [LOI] Cai dat thu vien Frontend that bai! Kiem tra lai ket noi mang.
  pause
  exit /b 1
)
popd
echo [OK] Cai dat Frontend thanh cong!
echo.

:: 4. Build san ban giao dien Production
echo [3/4] Dang build giao dien Mini App...
pushd "%~dp0frontend"
call npm run build
if errorlevel 1 (
  popd
  echo [LOI] Build Frontend that bai!
  pause
  exit /b 1
)
popd
echo [OK] Da build xong frontend\dist!
echo.

:: 5. Tu dong tao file backend\.env tu backend\.env.example neu chua co
echo [4/4] Dang kiem tra file cau hinh backend\.env...
if exist "%~dp0backend\.env" goto :env_exists
if exist "%~dp0backend\.env.example" (
  copy /Y "%~dp0backend\.env.example" "%~dp0backend\.env" >nul
  echo [OK] Da tao moi file backend\.env tu backend\.env.example!
  echo      Hay mo file backend\.env va dien TELEGRAM_BOT_TOKEN + GEMINI_API_KEY cua ban.
) else (
  echo [CANH BAO] Khong tim thay backend\.env.example!
)
goto :check_ngrok

:env_exists
echo [OK] File backend\.env da ton tai - giu nguyen, khong ghi de.

:check_ngrok
echo.
where ngrok >nul 2>nul
if errorlevel 1 (
  echo [LUU Y] May chua cai Ngrok - chi can neu ban muon mo Mini App tren dien thoai qua HTTPS.
  echo         Tai tai: https://ngrok.com/download
) else (
  echo [OK] Da tim thay Ngrok tren may.
)

echo.
echo ============================================================
echo   HOAN TAT CAI DAT!
echo   Buoc tiep theo:
echo     1. Mo file backend\.env va dien Token Bot Telegram + Gemini API Key.
echo     2. Doc chi tiet tung buoc trong file "huong dan.md".
echo     3. Chay file start-bot.bat de khoi dong he thong!
echo ============================================================
pause
