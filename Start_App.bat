@echo off
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"
echo ========================================================
echo   Daily Reminders - Stage 1 Preview
echo ========================================================
echo.
echo   1. Keep your laptop connected to your iQOO Neo 10 hotspot.
echo   2. Open the "Expo Go" app on your phone.
echo   3. Scan the QR code that appears below.
echo.
echo   (If Windows Firewall pops up, click "Allow access".)
echo   (To stop later, just close this window.)
echo.
call npx.cmd expo start
pause
