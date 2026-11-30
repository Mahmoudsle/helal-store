@echo off
echo ==========================================
echo       Uploading Helal Store to GitHub
echo ==========================================
set PATH=%LOCALAPPDATA%\Microsoft\WinGet\Packages\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\cmd;%PATH%
cd /d "G:\HelalStore"
git push -u origin main
echo ==========================================
pause
