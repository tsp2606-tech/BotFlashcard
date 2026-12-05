@echo off
title He Thong Bot Flashcard va Mini App
chcp 65001 >nul
setlocal

echo ========================================================
echo   KHOI DONG HE THONG BOT FLASHCARD TELEGRAM ^& MINI APP
echo   Che do: Production 1 Cong Duy Nhat - Port 5000
echo ========================================================
echo.

cd /d "%~dp0"

:: Kiem tra Node.js
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay Node.js! Hay cai Node.js 18+ tai https://nodejs.org
  pause
  exit /b 1
)

:: Kiem tra da cai thu vien chua
if not exist "%~dp0backend\node_modules" (
  echo [CANH BAO] Chua cai thu vien Backend. Vui long chay file requires.bat truoc!
  pause
  exit /b 1
)

:: Kiem tra file backend\.env
if not exist "%~dp0backend\.env" (
  echo [CANH BAO] Chua co file backend\.env!
  echo            Hay chay requires.bat hoac copy backend\.env.example thanh backend\.env roi dien key.
  pause
  exit /b 1
)

:: 1. Kiem tra va build giao dien Frontend neu chua co
if exist "%~dp0frontend\dist\index.html" goto :frontend_ready
echo [1/3] Chua co ban build Frontend, dang build production...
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
goto :start_server

:frontend_ready
echo [1/3] Da co san ban build Frontend - frontend\dist.

:start_server
echo.
echo [2/3] Dang khoi dong Server Tong - Backend API + Mini App + Bot tren Port 5000...
start "StudyAI Server - Port 5000" /D "%~dp0backend" cmd /k "set "NODE_ENV=production" && node server.js"

:: Doc domain HTTPS tu FRONTEND_URL trong backend\.env (neu co), mac dinh dung domain cua du an
set "NGROK_URL=https://stretch-thirsting-creasing.ngrok-free.dev"
for /f "usebackq eol=# tokens=1,* delims==" %%A in ("%~dp0backend\.env") do (
  if /I "%%A"=="FRONTEND_URL" (
    echo %%B | findstr /B /I "https://" >nul && set "NGROK_URL=%%B"
  )
)

echo.
echo [3/3] Dang kiem tra Ngrok Tunnel toi cong 5000...
set "NGROK_BIN="
if exist "%~dp0ngrok.exe" set "NGROK_BIN=%~dp0ngrok.exe"
if not defined NGROK_BIN (
  for /f "delims=" %%N in ('where ngrok 2^>nul') do (
    if not defined NGROK_BIN set "NGROK_BIN=%%N"
  )
)

if not defined NGROK_BIN goto :no_ngrok
echo       Domain HTTPS: %NGROK_URL%
start "Ngrok Tunnel - Port 5000" /D "%~dp0" cmd /k ""%NGROK_BIN%" http 127.0.0.1:5000 --url=%NGROK_URL%"
goto :done

:no_ngrok
echo [LUU Y] Khong tim thay ngrok tren may - bo qua mo tunnel HTTPS.
echo         Bot Telegram va Web van chay binh thuong tai http://localhost:5000
echo         Neu can mo Mini App tren dien thoai, hay cai ngrok tai https://ngrok.com/download

:done
echo.
echo ========================================================
echo   KHOI DONG HOAN TAT!
echo   - Cua so "StudyAI Server - Port 5000" dang chay Bot ^& Web.
echo   - Mo thu tren may tinh: http://localhost:5000
echo ========================================================
pause
