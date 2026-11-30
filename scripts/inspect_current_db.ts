import { localDatabase, COLLECTIONS } from '../src/services/localDatabase.ts';

console.log('=== CURRENT SQLITE DATABASE INSPECTION ===');
for (const col of COLLECTIONS) {
  const all = localDatabase.getAll(col);
  console.log(`[Collection] ${col.padEnd(24)}: ${all.length} items`);
}

const stats = localDatabase.getQueueStats();
console.log('\n=== SYNC QUEUE STATS ===');
console.log(JSON.stringify(stats, null, 2));

const queue = localDatabase.getAllSyncQueue(5);
console.log('\n=== RECENT SYNC QUEUE ENTRIES (FIRST 5) ===');
console.log(JSON.stringify(queue, null, 2));
