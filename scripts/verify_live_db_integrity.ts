import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = 'data/alhelal.sqlite';

export function checkLiveDb() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error('Database file does not exist: ' + DB_PATH);
  }

  const stat = fs.statSync(DB_PATH);
  const buffer = fs.readFileSync(DB_PATH);
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');

  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[];

  const tableSummary: Record<string, number> = {};
  for (const t of tables) {
    if (!t.name.startsWith('sqlite_')) {
      const row = db.prepare(`SELECT COUNT(*) as count FROM "${t.name}"`).get() as any;
      tableSummary[t.name] = row.count;
    }
  }

  return {
    path: DB_PATH,
    sizeBytes: stat.size,
    sha256: hash,
    lastModified: stat.mtime.toISOString(),
    tables: tableSummary,
  };
}

if (process.argv[1] && process.argv[1].includes('verify_live_db_integrity')) {
  const result = checkLiveDb();
  console.log('====================================================');
  console.log('🔒 فحص سلامة وبصمة قاعدة البيانات الحية (Live DB Integrity)');
  console.log('====================================================');
  console.log('📁 المسار:', result.path);
  console.log('📦 الحجم (بايت):', result.sizeBytes);
  console.log('🔑 بصمة التجزئة SHA-256:', result.sha256);
  console.log('⏰ آخر تعديل:', result.lastModified);
  console.log('📊 الجداول وعدد السجلات:');
  for (const [table, count] of Object.entries(result.tables)) {
    console.log(`   - ${table.padEnd(25)}: ${count} سجل`);
  }
  console.log('====================================================');
}
