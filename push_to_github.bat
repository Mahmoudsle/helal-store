@echo off
setlocal
echo ======================================================
echo          Uploading Helal Store to GitHub
echo ======================================================
echo Repository: https://github.com/Mahmoudsle/Mahmoudsle.git
echo.

set "GIT_CMD=C:\Users\ahmed\AppData\Local\Microsoft\WinGet\Packages\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\cmd\git.exe"
cd /d "%~dp0"

echo Running: git push -u origin main
echo.
"%GIT_CMD%" push -u origin main

echo.
echo ======================================================
pause
