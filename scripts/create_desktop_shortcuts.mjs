import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const desktopDir = path.join(os.homedir(), 'Desktop');

if (fs.existsSync(desktopDir)) {
  try {
    // 1. Web URL shortcut to open in browser
    const urlShortcutPath = path.join(desktopDir, 'الهلال ستور ERP.url');
    const urlContent = `[InternetShortcut]
URL=http://localhost:3000
IconIndex=220
IconFile=%SystemRoot%\\System32\\shell32.dll
`;
    fs.writeFileSync(urlShortcutPath, urlContent, 'utf8');

    // 2. Bat shortcut to start the system cleanly
    const batShortcutPath = path.join(desktopDir, 'تشغيل الهلال ستور ERP.bat');
    const batContent = `@echo off
chcp 65001 > nul
cd /d "${rootDir}"
call start.bat
`;
    // Write with UTF-8 encoding
    fs.writeFileSync(batShortcutPath, batContent, 'utf8');

    console.log('✅ Created desktop shortcuts successfully on:', desktopDir);
  } catch (err) {
    console.warn('Notice: Desktop shortcut creation skipped:', err);
  }
}
