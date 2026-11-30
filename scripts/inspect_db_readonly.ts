import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/alhelal.sqlite', { readOnly: true });
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[];

console.log('Tables found:', tables.length);
for (const t of tables) {
  if (!t.name.startsWith('sqlite_')) {
    const row = db.prepare(`SELECT COUNT(*) as count FROM "${t.name}"`).get() as any;
    console.log(`- ${t.name}: ${row.count} rows`);
  }
}
