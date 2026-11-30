@echo off
chcp 65001 >nul
echo ======================================================
echo           رفع مشروع Helal Store إلى GitHub
echo ======================================================
echo المستودع: https://github.com/Mahmoudsle/Mahmoudsle.git
echo.
set PATH=%LOCALAPPDATA%\Microsoft\WinGet\Packages\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\cmd;%PATH%
cd /d "G:\HelalStore"

echo جاري الرفع إلى GitHub...
echo (إذا ظهرت نافذة تسجيل الدخول في المتصفح، يرجى الموافقة عليها)
echo.
git push -u origin main

echo.
echo ======================================================
if %ERRORLEVEL% EQU 0 (
    echo [OK] تم الرفع بنجاح!
) else (
    echo [!] حدث خطأ أثناء الرفع، تأكد من تسجيل الدخول بحساب GitHub الخاص بك.
)
echo ======================================================
pause
