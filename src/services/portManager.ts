import net from 'net';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');
const pidFile = path.resolve(rootDir, 'data', 'server.pid');

/**
 * Checks if a port is currently listening / occupied on 0.0.0.0.
 * Uses net.createServer().listen() to test actual OS bind capability.
 */
export function isPortOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();

    tester.once('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true); // Port is occupied
      } else {
        resolve(false);
      }
    });

    tester.once('listening', () => {
      tester.close(() => {
        resolve(false); // Port is free!
      });
    });

    tester.listen(port, '0.0.0.0');
  });
}

/**
 * Pings http://127.0.0.1:{port}/api/health to see if El Helal Store ERP is running.
 */
export function checkHealth(
  port: number,
  timeoutMs = 1200
): Promise<{ healthy: boolean; data?: any }> {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/health',
        timeout: timeoutMs,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            const json = JSON.parse(body);
            if (json && json.status === 'ok' && json.system?.includes('El Helal Store')) {
              resolve({ healthy: true, data: json });
            } else {
              resolve({ healthy: false, data: json });
            }
          } catch {
            resolve({ healthy: false });
          }
        });
      }
    );

    req.on('error', () => resolve({ healthy: false }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ healthy: false });
    });
  });
}

/**
 * Discovers the Process ID and command line holding the specified port on Windows.
 */
export function getProcessOnPort(
  port: number
): { pid: number; name: string; commandLine: string; isSelfProject: boolean } | null {
  try {
    if (process.platform === 'win32') {
      // 1. Get PID from netstat
      const netstatOutput = execSync(`netstat -ano -p tcp | findstr ":${port}"`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });

      const lines = netstatOutput.split('\n');
      let foundPid: number | null = null;

      for (const line of lines) {
        if (line.includes('LISTENING') && line.includes(`:${port}`)) {
          const parts = line.trim().split(/\s+/);
          const pid = parseInt(parts[parts.length - 1], 10);
          if (!isNaN(pid) && pid > 0 && pid !== process.pid) {
            foundPid = pid;
            break;
          }
        }
      }

      if (!foundPid) return null;

      // 2. Query process details via PowerShell
      let name = 'unknown';
      let commandLine = '';

      try {
        const psCommand = `Get-CimInstance Win32_Process -Filter "ProcessId = ${foundPid}" | Select-Object ProcessId, Name, CommandLine | ConvertTo-Json`;
        const psOutput = execSync(`powershell -NoProfile -Command "${psCommand}"`, {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        });

        const procData = JSON.parse(psOutput);
        name = procData.Name || 'unknown';
        commandLine = procData.CommandLine || '';
      } catch {
        // Fallback or process ended
      }

      // 3. Determine if this process belongs to our project
      const normalizedCmd = commandLine.toLowerCase();
      const normalizedRoot = rootDir.toLowerCase();
      const isSelfProject =
        normalizedCmd.includes('server.ts') ||
        normalizedCmd.includes(normalizedRoot) ||
        normalizedCmd.includes('alhelal');

      return {
        pid: foundPid,
        name,
        commandLine,
        isSelfProject,
      };
    } else {
      // Linux / macOS fallback using lsof
      const lsofOutput = execSync(`lsof -t -i :${port}`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const pid = parseInt(lsofOutput.trim().split('\n')[0], 10);
      if (pid && pid !== process.pid) {
        return {
          pid,
          name: 'node',
          commandLine: '',
          isSelfProject: true,
        };
      }
    }
  } catch {
    // Process might not exist or error during lookup
  }

  return null;
}

/**
 * Safely kills ONLY the specific PID holding the port.
 */
export function killProcessSafely(pid: number): boolean {
  try {
    if (pid === process.pid || pid <= 0) return false;

    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /T /F`, {
        stdio: ['ignore', 'ignore', 'ignore'],
      });
    } else {
      process.kill(pid, 'SIGTERM');
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes current PID to data/server.pid
 */
export function writePidFile(port: number): void {
  try {
    const dataDir = path.dirname(pidFile);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(
      pidFile,
      JSON.stringify({
        pid: process.pid,
        port,
        startTime: new Date().toISOString(),
      }),
      'utf8'
    );
  } catch {}
}

/**
 * Removes data/server.pid
 */
export function removePidFile(): void {
  try {
    if (fs.existsSync(pidFile)) {
      fs.unlinkSync(pidFile);
    }
  } catch {}
}

/**
 * Resolves port availability before starting the server.
 * Returns:
 * - 'start': Port is free or freed, safe to start
 * - 'already_running': A healthy instance of El Helal Store is already running, exit cleanly
 * - 'abort': Another non-project application is using port 3000, abort with warning
 */
export async function resolvePortBeforeStart(
  port: number,
  allowRestart = false
): Promise<'start' | 'already_running' | 'abort'> {
  const inUse = await isPortOpen(port);
  if (!inUse) {
    writePidFile(port);
    return 'start';
  }

  // 1. Check if an active, healthy instance of El Helal Store is running
  const health = await checkHealth(port);
  if (health.healthy) {
    const procInfo = getProcessOnPort(port);
    const pidStr = procInfo ? ` (معرف العملية PID: ${procInfo.pid})` : '';

    if (allowRestart) {
      console.log(`\n🔄 تم طلب إعادة التشغيل (--restart)...`);
      if (procInfo?.pid) {
        console.log(`[إيقاف آمن] جاري إيقاف النسخة السابقة${pidStr}...`);
        killProcessSafely(procInfo.pid);
        // Wait for port release
        await new Promise((r) => setTimeout(r, 800));
      }
      writePidFile(port);
      return 'start';
    }

    console.log(`\n============================================================`);
    console.log(`🌙 نظام الهلال ستور يعمل بالفعل بنجاح!`);
    console.log(`============================================================`);
    console.log(`- السيرفر متاح ويعمل حالياً على: http://localhost:${port}${pidStr}`);
    console.log(`- حالة النظام: نشط ومتصل بقاعدة بيانات SQLite المحلية.`);
    console.log(`- منع التشغيل المزدوج: تم إيقاف هذه المحاولة تلقائياً لتجنب`);
    console.log(`  تعارض المنافذ وتكرار استهلاك الذاكرة.`);
    console.log(`- لإعادة التشغيل قسراً: يمكنك تشغيل الأمر "npm run restart"`);
    console.log(`============================================================\n`);

    return 'already_running';
  }

  // 2. Port is occupied, but health check failed. Investigate the process holding it.
  const procInfo = getProcessOnPort(port);

  if (procInfo) {
    if (procInfo.isSelfProject) {
      console.log(`\n============================================================`);
      console.log(`[استعادة تلقائية] تم رصد نسخة سابقة معلقة من سيرفر الهلال ستور (PID: ${procInfo.pid}).`);
      console.log(`جاري إغلاق النسخة القديمة بأمان لتحرير المنفذ ${port}...`);
      killProcessSafely(procInfo.pid);

      // Wait 800ms for OS to release the socket
      await new Promise((r) => setTimeout(r, 800));

      const stillInUse = await isPortOpen(port);
      if (!stillInUse) {
        console.log(`✓ تم تحرير المنفذ ${port} بنجاح.`);
        console.log(`============================================================\n`);
        writePidFile(port);
        return 'start';
      }
    } else {
      console.error(`\n============================================================`);
      console.error(`❌ تعارض في المنفذ ${port} (Port Conflict)`);
      console.error(`المنفذ ${port} مستخدم حالياً بواسطة برنامج آخر على جهازك:`);
      console.error(`- معرف العملية (PID): ${procInfo.pid}`);
      console.error(`- اسم البرنامج: ${procInfo.name}`);
      if (procInfo.commandLine) {
        console.error(`- أمر التشغيل: ${procInfo.commandLine.substring(0, 150)}`);
      }
      console.error(``);
      console.error(`⚠️ تنبيه أمان: هذا البرنامج لا يتبع مشروع الهلال ستور،`);
      console.error(`ولن يتم إيقافه تلقائياً حفاظاً على برامجك الأخرى.`);
      console.error(`يرجى إيقاف ذلك البرنامج أو تحرير المنفذ ${port} ثم إعادة التشغيل.`);
      console.error(`============================================================\n`);
      return 'abort';
    }
  }

  // Fallback: check one more time
  const finalCheck = await isPortOpen(port);
  if (!finalCheck) {
    writePidFile(port);
    return 'start';
  }

  console.error(`\n============================================================`);
  console.error(`❌ تعارض في المنفذ ${port}: المنفذ مشغول حالياً.`);
  console.error(`يرجى التأكد من تحرير المنفذ ${port} ثم إعادة المحاولة.`);
  console.error(`============================================================\n`);
  return 'abort';
}
