@echo off
set "PATH=C:\Program Files\nodejs;%PATH%"
set "EAS_NO_VCS=1"
cd /d "%~dp0"
echo ========================================================
echo   Progcheck - Build Android APK (Free EAS Cloud)
echo ========================================================
echo.
call npx.cmd --yes eas-cli whoami >nul 2>&1
if %errorlevel% neq 0 (
    echo   Step 1: Your browser will open Expo's official login page.
    echo           Sign in there!
    echo.
    call npx.cmd --yes eas-cli login --browser
    if %errorlevel% neq 0 (
        echo.
        echo Login was cancelled or failed.
        pause
        exit /b %errorlevel%
    )
) else (
    echo   Already signed in to Expo!
)
echo.
echo   When asked about creating an EAS project or generating
echo   an Android Keystore, press Y (Enter) to accept.
echo.
echo Starting your Android APK build...
call npx.cmd --yes eas-cli build --platform android --profile preview
if %errorlevel% neq 0 (
    echo.
    echo Build stopped with an error. Copy-paste the message above into chat.
    pause
    exit /b %errorlevel%
)
echo.
echo Done! Open the link or QR code above on your iQOO Neo 10 to install the APK.
pause
