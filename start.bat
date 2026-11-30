@echo off
chcp 65001 > nul
title الهلال ستور - نظام الإدارة والمحاسبة المتكامل (Offline-First)

echo ============================================================
echo   🌙 نظام إدارة ومحاسبة الهلال ستور - EL HELAL STORE
echo         نسخة محلية 100%% تعمل بدون الحاجة لإنترنت
echo ============================================================
echo.

cd /d "%~dp0"

:: 1. التحقق من وجود Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [خطأ] لم يتم العثور على بيئة Node.js على جهازك.
    echo يرجى تحميل وتثبيت Node.js من: https://nodejs.org
    echo ثم أعد تشغيل هذا الملف.
    echo.
    pause
    exit /b 1
)

:: 2. إنشاء وتحديث اختصارات سطح المكتب تلقائياً
node scripts\create_desktop_shortcuts.mjs >nul 2>&1

:: 3. التأكد من وجود المجلدات الضرورية
if not exist "data\" mkdir data
if not exist "backups\" mkdir backups

:: 4. فتح المتصفح تلقائياً بعد ثانيتين من بدء التشغيل
echo [تشغيل] جاري تشغيل سيرفر الهلال ستور المحلي على: http://localhost:3000
start "" powershell -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:3000'"

:: 5. تشغيل السيرفر المحلي عبر npm run dev الموحد
call npm run dev

pause
