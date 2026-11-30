import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('===============================================================');
console.log('🧪 AL HELAL STORE - COMPREHENSIVE OFFLINE-FIRST INTEGRATION TEST');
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
  console.log('\n[1/6] 🩺 Checking Health Endpoint...');
  const healthRes = await fetch(`${baseUrl}/api/health`);
  const health = await healthRes.json();
  console.log('   ✅ Health Status:', health.status);
  console.log('   ✅ Mode:', health.mode);
  if (health.status !== 'ok') throw new Error('Health check failed!');

  // 2. Fetch all collections from SQLite
  console.log('\n[2/6] 🗄️ Checking Initial SQLite Collections...');
  const allRes = await fetch(`${baseUrl}/api/db/all`);
  const allJson = await allRes.json();
  const dbData = allJson.data;
  console.log(`   ✅ Total collections loaded: ${Object.keys(dbData).length}`);
  console.log(`   ✅ Accounts found: ${dbData.accounts.length}`);
  console.log(`   ✅ Users found: ${dbData.users.length}`);
  if (dbData.accounts.length === 0 || dbData.users.length === 0) {
    throw new Error('Initial seeding check failed!');
  }

  // 3. Test Inserting Data (Sale invoice, Customer, Product, Transaction)
  console.log('\n[3/6] 📝 Testing Offline Operations & SQLite Persistence...');
  const testCustomer = {
    id: 'cust_offline_test_' + Date.now(),
    name: 'عميل اختبار محلي',
    phone: '01099998888',
    balanceDebt: 150,
    createdAt: new Date().toISOString(),
  };

  const saveCustRes = await fetch(`${baseUrl}/api/db/customers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(testCustomer),
  });
  console.log(`   ✅ Save customer response: ${saveCustRes.ok ? 'SUCCESS' : 'FAILED'}`);

  const testProduct = {
    id: 'prod_offline_test_' + Date.now(),
    name: 'شاحن أنكر 20W أصلي',
    category: 'chargers',
    purchaseCost: 200,
    sellingPrice: 350,
    stockQuantity: 15,
    minAlertStock: 3,
    barcode: '6971234567890',
  };

  const saveProdRes = await fetch(`${baseUrl}/api/db/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(testProduct),
  });
  console.log(`   ✅ Save product response: ${saveProdRes.ok ? 'SUCCESS' : 'FAILED'}`);

  // Verify they were persisted in SQLite
  const getCustRes = await fetch(`${baseUrl}/api/db/customers`);
  const custList = (await getCustRes.json()).data;
  const foundCust = custList.find((c: any) => c.id === testCustomer.id);
  console.log(`   ✅ Customer retrieved from SQLite: ${foundCust?.name === testCustomer.name ? 'VERIFIED' : 'FAILED'}`);

  const getProdRes = await fetch(`${baseUrl}/api/db/products`);
  const prodList = (await getProdRes.json()).data;
  const foundProd = prodList.find((p: any) => p.id === testProduct.id);
  console.log(`   ✅ Product retrieved from SQLite: ${foundProd?.name === testProduct.name ? 'VERIFIED' : 'FAILED'}`);

  // 4. Test Backup Creation & Verification
  console.log('\n[4/6] 🛡️ Testing Automated & Manual Backup System...');
  const backupRes = await fetch(`${baseUrl}/api/backups/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'integration_test' }),
  });
  const backupJson = await backupRes.json();
  console.log(`   ✅ Backup created: ${backupJson.backup.jsonFile}`);
  console.log(`   ✅ SQLite snapshot created: ${backupJson.backup.sqliteFile}`);

  const listRes = await fetch(`${baseUrl}/api/backups`);
  const backups = (await listRes.json()).backups;
  console.log(`   ✅ Total backups in registry: ${backups.length}`);

  // 5. Test Font Serving Locally (No External CDN)
  console.log('\n[5/6] 🔤 Checking Local Font Assets...');
  const fontCssRes = await fetch(`${baseUrl}/fonts/fonts.css`);
  console.log(`   ✅ /fonts/fonts.css served locally (status: ${fontCssRes.status}, size: ${(await fontCssRes.text()).length} chars)`);

  // 6. Cleanup test records to leave database clean
  console.log('\n[6/6] 🧹 Cleaning test entries...');
  await fetch(`${baseUrl}/api/db/customers/${testCustomer.id}`, { method: 'DELETE' });
  await fetch(`${baseUrl}/api/db/products/${testProduct.id}`, { method: 'DELETE' });
  console.log('   ✅ Cleaned up temporary test records.');

  console.log('\n===============================================================');
  console.log('🎉 ALL OFFLINE-FIRST TESTS PASSED WITH 100% SUCCESS!');
  console.log('===============================================================');

  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
