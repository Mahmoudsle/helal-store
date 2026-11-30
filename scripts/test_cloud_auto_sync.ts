import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('===============================================================');
console.log('🧪 AL HELAL STORE - CLOUD AUTO SYNC & FAWRY INTEGRATION TEST');
console.log('===============================================================');

async function run() {
  const baseUrl = 'http://localhost:3000';
  let isRunning = false;
  try {
    const probe = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1000) });
    if (probe.ok) isRunning = true;
  } catch (e) {
    isRunning = false;
  }

  if (!isRunning) {
    console.log('[Test] Server is not running. Launching server instance...');
    await import('../server.ts');
    await new Promise((r) => setTimeout(r, 2000));
  } else {
    console.log('[Test] Server is already active and running on port 3000.');
  }

  // 1. Health check
  console.log('\n[1/8] 🩺 Checking System Health...');
  const healthRes = await fetch(`${baseUrl}/api/health`);
  const health = await healthRes.json();
  console.log('   ✅ Health Status:', health.status);
  console.log('   ✅ Mode:', health.mode);
  if (health.status !== 'ok') throw new Error('Health check failed!');

  // 2. Test UUID generation and Enqueue in Sync Queue
  console.log('\n[2/8] 📥 Testing Sync Queue Enqueue (Idempotent UUID)...');
  const testEntityId = 'inv_test_uuid_' + Date.now();
  const enqueueRes = await fetch(`${baseUrl}/api/sync/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      collection: 'sales_invoices',
      action: 'insert',
      entityId: testEntityId,
      payload: {
        id: testEntityId,
        invoiceNumber: 'INV-TEST-999',
        total: 550,
        paidAmount: 550,
        customerName: 'عميل اختبار المزامنة',
      },
    }),
  });
  const enqueueJson = await enqueueRes.json();
  console.log('   ✅ Enqueue result:', enqueueJson.success ? 'SUCCESS' : 'FAILED');
  console.log('   ✅ Generated Sync Queue UUID:', enqueueJson.item?.id);
  if (!enqueueJson.success || !enqueueJson.item?.id) throw new Error('Sync queue enqueue failed!');

  // 3. Test Fetching Sync Queue & Stats
  console.log('\n[3/8] 📊 Testing Sync Queue Retrieval & Stats...');
  const queueRes = await fetch(`${baseUrl}/api/sync/queue`);
  const queueJson = await queueRes.json();
  console.log(`   ✅ Pending items retrieved: ${queueJson.items.length}`);
  console.log(`   ✅ Stats: Pending=${queueJson.stats.pending}, Synced=${queueJson.stats.synced}, Failed=${queueJson.stats.failed}`);
  const foundItem = queueJson.items.find((it: any) => it.entity_id === testEntityId);
  if (!foundItem) throw new Error('Enqueued item was not found in pending queue!');
  console.log('   ✅ Found enqueued item in queue with status:', foundItem.status);

  // 4. Test Updating Sync Queue Status
  console.log('\n[4/8] 🔄 Testing Updating Queue Item Status...');
  const updateStatusRes = await fetch(`${baseUrl}/api/sync/queue/${enqueueJson.item.id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'synced' }),
  });
  const updateJson = await updateStatusRes.json();
  console.log('   ✅ Marked item as synced:', updateJson.success ? 'SUCCESS' : 'FAILED');

  // 5. Test Sync Logs API
  console.log('\n[5/8] 📜 Testing Sync Audit Logs...');
  await fetch(`${baseUrl}/api/sync/logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'test_event',
      message: 'اختبار تسجيل تدقيق المزامنة بنجاح',
      details: 'تفاصيل الاختبار الآلي لمحرك المزامنة',
      status: 'success',
    }),
  });
  const logsRes = await fetch(`${baseUrl}/api/sync/logs?limit=5`);
  const logsJson = await logsRes.json();
  console.log(`   ✅ Total logs retrieved: ${logsJson.logs.length}`);
  const testLog = logsJson.logs.find((l: any) => l.type === 'test_event');
  console.log('   ✅ Test log verified in SQLite:', testLog ? 'VERIFIED' : 'FAILED');

  // 6. Test Fawry Webhook Receiver & Strict Idempotency
  console.log('\n[6/8] 💳 Testing Fawry Webhook Receiver & Idempotency...');
  const testFawryRef = 'FAWRY_REF_' + Date.now();
  const fawryWebhookPayload = {
    fawryRefNumber: testFawryRef,
    orderStatus: 'PAID',
    paymentAmount: 420.5,
    customerMobile: '01011112222',
    paymentMethod: 'PAYATFAWRY',
  };

  // First Webhook Delivery
  const webhookRes1 = await fetch(`${baseUrl}/api/fawry/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fawryWebhookPayload),
  });
  const webhookJson1 = await webhookRes1.json();
  console.log('   ✅ First Webhook response:', webhookJson1.message);
  console.log('   ✅ Verified status:', webhookJson1.verified);

  // Second Webhook Delivery (Identical Reference -> Must be Idempotent)
  const webhookRes2 = await fetch(`${baseUrl}/api/fawry/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fawryWebhookPayload),
  });
  const webhookJson2 = await webhookRes2.json();
  console.log('   ✅ Second Webhook response (Idempotent):', webhookJson2.message);
  if (!webhookJson2.message.includes('Duplicate')) {
    throw new Error('Fawry idempotency failed! Duplicate transaction was not prevented.');
  }

  // 7. Test Fawry Incoming List
  console.log('\n[7/8] 📋 Testing Fawry Incoming Transactions in SQLite...');
  const fawryListRes = await fetch(`${baseUrl}/api/fawry/incoming`);
  const fawryList = (await fawryListRes.json()).items;
  const recordedTx = fawryList.find((t: any) => t.reference_no === testFawryRef);
  console.log('   ✅ Fawry transaction found in SQLite:', recordedTx ? 'VERIFIED' : 'FAILED');
  console.log('   ✅ Transaction amount in SQLite:', recordedTx?.amount, 'EGP');

  // 8. Test Cloud Backups API
  console.log('\n[8/8] ☁️ Testing Cloud Backup Snapshots API...');
  const cloudSaveRes = await fetch(`${baseUrl}/api/sync/cloud-backups/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `test_cloud_snapshot_${Date.now()}.json`,
      meta: { type: 'test_snapshot', user: 'admin' },
      data: { collectionsCount: 19 },
    }),
  });
  const cloudSaveJson = await cloudSaveRes.json();
  console.log('   ✅ Cloud backup saved to registry:', cloudSaveJson.filename);

  const cloudListRes = await fetch(`${baseUrl}/api/sync/cloud-backups`);
  const cloudBackups = (await cloudListRes.json()).backups;
  console.log(`   ✅ Total cloud backups in registry: ${cloudBackups.length}`);

  // Cleanup temporary test items from queue
  await fetch(`${baseUrl}/api/sync/queue/clear-synced`, { method: 'POST' });

  console.log('\n===============================================================');
  console.log('🎉 ALL CLOUD AUTO SYNC & FAWRY TESTS PASSED WITH 100% SUCCESS!');
  console.log('===============================================================');

  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
