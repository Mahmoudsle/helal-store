@echo off
chcp 65001 > nul
cd /d "%~dp0\.."

set "VBS_SCRIPT=%TEMP%\create_elhelal_shortcut.vbs"
(
echo Set oWS = WScript.CreateObject("WScript.Shell"^)
echo sLinkFile = oWS.SpecialFolders("Desktop"^) ^& "\الهلال ستور ERP.lnk"
echo Set oLink = oWS.CreateShortcut(sLinkFile^)
echo oLink.TargetPath = "%~dp0..\start.bat"
echo oLink.WorkingDirectory = "%~dp0..\"
echo oLink.Description = "الهلال ستور - نظام الإدارة والمحاسبة المتكامل"
echo oLink.Save
) > "%VBS_SCRIPT%"

cscript //nologo "%VBS_SCRIPT%"
del "%VBS_SCRIPT%" >nul 2>&1

echo ============================================================
echo  تم إنشاء اختصار «الهلال ستور ERP» على سطح المكتب بنجاح!
echo ============================================================
timeout /t 2 >nul
