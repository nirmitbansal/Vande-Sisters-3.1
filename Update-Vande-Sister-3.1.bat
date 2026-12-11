@echo off
setlocal
set "BASE_URL=https://raw.githubusercontent.com/nirmitbansal/Vande-Sister-3.1/main/extension"
set "TARGET_DIR=%USERPROFILE%\Vande-Sister-3.1"

echo ============================================
echo   Updating Vande Sister 3.1 Chrome Extension
echo ============================================
echo.

if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

for %%F in (manifest.json background.js content.js bridge.js popup.html popup.js icon.png) do (
    echo Downloading %%F...
    curl.exe -fsSL "%BASE_URL%/%%F" -o "%TARGET_DIR%\%%F"
    if errorlevel 1 (
        echo.
        echo [ERROR] Failed to download %%F.
        echo Check your internet connection or confirm the GitHub repo is live and public.
        pause
        exit /b 1
    )
)

echo.
echo ============================================
echo   Update Complete!
echo   Folder: %TARGET_DIR%
echo.
echo   Next: Open chrome://extensions and click
echo   Reload on "Vande Sister 3.1".
echo ============================================
pause