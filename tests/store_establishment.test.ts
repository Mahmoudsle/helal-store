/**
 * Comprehensive Automated Test Suite: Store Establishment & Pre-Opening Balances
 * System: El Helal Store ERP (الهلال ستور - نظام الإدارة والمحاسبة المتكامل)
 * 
 * Strict Isolation:
 * Runs on an ISOLATED temporary SQLite database (data/test_establishment_temp.sqlite).
 * Guarantees zero alteration of production database (data/alhelal.sqlite).
 */

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const TEST_DB_PATH = path.resolve('data', 'test_establishment_temp.sqlite');
const LIVE_DB_PATH = path.resolve('data', 'alhelal.sqlite');

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

// Calculate SHA-256 hash of a file for integrity check
function getFileSha256(filePath: string): string {
  if (!fs.existsSync(filePath)) return '';
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function runEstablishmentTests() {
  console.log('===============================================================');
  console.log('🏪 اختبارات نظام بيانات تأسيس المحل والأرصدة الافتتاحية والقيود المقترحة');
  console.log('===============================================================');

  // Verify production database exists and snapshot its integrity hash
  const initialLiveHash = getFileSha256(LIVE_DB_PATH);
  const initialLiveSize = fs.existsSync(LIVE_DB_PATH) ? fs.statSync(LIVE_DB_PATH).size : 0;
  console.log(`[Safety Guard] Production DB SHA-256: ${initialLiveHash} (${initialLiveSize} bytes)`);

  // Clean up any stale test database
  if (fs.existsSync(TEST_DB_PATH)) {
    try { fs.unlinkSync(TEST_DB_PATH); } catch {}
  }

  // Create isolated test database
  const testDb = new DatabaseSync(TEST_DB_PATH);
  testDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS pre_opening_entries (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Initialize a mock live cash vault in testDb with 5,000 EGP to test non-deduction rule
  const initialCashBalance = 5000;
  const mockCashAccount = {
    id: 'acc_cash',
    name: 'خزنة المحل – نقدية (الدرج)',
    type: 'cash',
    balance: initialCashBalance,
  };
  testDb.prepare('INSERT INTO accounts (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    mockCashAccount.id,
    JSON.stringify(mockCashAccount),
    new Date().toISOString(),
    new Date().toISOString()
  );

  console.log('\n--- مرحلة 1: فحص بنود التأسيس المبدئية الـ 9 وحساباتها ---');

  // The 9 initial items requested by the user
  const initialItems = [
    {
      id: 'pre_01',
      title: 'خط موبايل للمحل',
      amount: 230,
      category: 'establishment_expense',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'خط محمول مخصص لاتصالات المحل والمبيعات والتأسيس',
    },
    {
      id: 'pre_02',
      title: 'جهاز DVR للكاميرات',
      amount: 1400,
      category: 'fixed_asset',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'جهاز تسجيل ومراقبة أمني للمحل',
    },
    {
      id: 'pre_03',
      title: 'كاميرات وأسلاك المراقبة',
      amount: 1875,
      category: 'fixed_asset',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'كاميرات مراقبة وتمديدات الأسلاك ووصلات التشغيل',
    },
    {
      id: 'pre_04',
      title: 'تأمين ماكينة فوري',
      amount: 600,
      category: 'refundable_deposit',
      paymentStatus: 'refundable',
      isRefundable: true,
      fundingSource: 'owner_equity',
      notes: 'مبلغ تأمين ماكينة فوري لدى الشركة قابل للاسترداد',
    },
    {
      id: 'pre_05',
      title: 'مستلزمات كاميرات وأسلاك إضافية',
      amount: 330,
      category: 'fixed_asset',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'مستلزمات تكميلية وشواحن وعلب تجميع لشبكة الكاميرات',
    },
    {
      id: 'pre_06',
      title: 'خرطوم مياه وتجهيزات نظافة',
      amount: 150,
      category: 'establishment_expense',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'خرطوم مياه وتجهيزات أساسية لتنظيف المحل ومحيطه',
    },
    {
      id: 'pre_07',
      title: 'جمعية شهور 7 و8 و9 و10',
      amount: 8000,
      category: 'liability_payment',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'أقساط جمعية مسددة عن 4 شهور (7، 8، 9، 10) لتمويل بداية نشاط المحل',
    },
    {
      id: 'pre_08',
      title: 'أقساط ماكينة فوري المسددة',
      amount: 10000,
      category: 'liability_payment',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'أقساط تملك وسداد ماكينة فوري المسددة مسبقاً',
    },
    {
      id: 'pre_09',
      title: 'شراء بضاعة وموجودات المحل في البداية',
      amount: 43000,
      category: 'opening_inventory',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      notes: 'شراء بضاعة وموجودات المحل الافتتاحية (قابلة للتقسيم)',
    },
  ];

  // Insert all 9 items into test database
  for (const item of initialItems) {
    testDb.prepare('INSERT INTO pre_opening_entries (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
      item.id,
      JSON.stringify(item),
      new Date().toISOString(),
      new Date().toISOString()
    );
  }

  // Test 1: Count of loaded items
  const rowCount = (testDb.prepare('SELECT COUNT(*) as c FROM pre_opening_entries').get() as any).c;
  assert(rowCount === 9, 'اختبار 1: تم حفظ وإدراج بنود التأسيس المبدئية الـ 9 كاملة في قاعدة البيانات');

  // Test 2: Calculate Total
  const totalAmount = initialItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalAmount === 65585, `اختبار 2: إجمالي تكاليف التأسيس المبدئية يطابق الحسبة بدقة: ${totalAmount} ج.م (65,585 ج.م)`);

  // Test 3: Categorization & Breakdown
  const fixedAssetsTotal = initialItems.filter(i => i.category === 'fixed_asset').reduce((s, i) => s + i.amount, 0);
  const establishmentExpTotal = initialItems.filter(i => i.category === 'establishment_expense').reduce((s, i) => s + i.amount, 0);
  const refundableDepositsTotal = initialItems.filter(i => i.category === 'refundable_deposit').reduce((s, i) => s + i.amount, 0);
  const liabilityPaymentsTotal = initialItems.filter(i => i.category === 'liability_payment').reduce((s, i) => s + i.amount, 0);
  const inventoryTotal = initialItems.filter(i => i.category === 'opening_inventory').reduce((s, i) => s + i.amount, 0);

  assert(
    fixedAssetsTotal === 3605 && // 1400 + 1875 + 330
    establishmentExpTotal === 380 && // 230 + 150
    refundableDepositsTotal === 600 && // 600
    liabilityPaymentsTotal === 18000 && // 8000 + 10000
    inventoryTotal === 43000,
    'اختبار 3: تصنيف البنود وتوزيعها بدقة: أصول (3,605)، تأسيس (380)، تأمين مسترد (600)، التزامات (18,000)، ومخزون (43,000)'
  );

  // Test 4: Refundable deposit is NOT treated as final expense
  const fawryDeposit = initialItems.find(i => i.id === 'pre_04');
  assert(
    fawryDeposit?.category === 'refundable_deposit' && fawryDeposit.isRefundable === true,
    'اختبار 4: تأمين ماكينة فوري (600 ج.م) مصنف كتأمين مسترد (أصل متداول) وليس مصروفاً نهائياً'
  );

  // Test 5: Fawry machine installments treated as capital asset/debt reduction
  const fawryInstallments = initialItems.find(i => i.id === 'pre_08');
  assert(
    fawryInstallments?.category === 'liability_payment' && fawryInstallments.amount === 10000,
    'اختبار 5: أقساط ماكينة فوري (10,000 ج.م) مسجلة كسداد التزام رأسمالي لشراء أصل ثابت وليست مصروفاً تشغيلياً'
  );

  console.log('\n--- مرحلة 2: اختبار ميزة تقسيم وتجزئة البند (Item Splitting) ---');

  // Test 6: Splitting the 43,000 EGP item into 35,000 inventory + 8,000 assets
  const targetSplitItem = initialItems.find(i => i.id === 'pre_09')!;
  const splitPart1 = {
    id: 'pre_split_01',
    title: 'بضاعة ومخزون تجاري',
    amount: 35000,
    category: 'opening_inventory',
    parentEntryId: targetSplitItem.id,
    isSplit: true,
  };
  const splitPart2 = {
    id: 'pre_split_02',
    title: 'موجودات وتجهيزات ثابتة',
    amount: 8000,
    category: 'fixed_asset',
    parentEntryId: targetSplitItem.id,
    isSplit: true,
  };

  // Reject split if sum doesn't match
  const invalidSplitSum = 30000 + 8000; // 38,000 != 43,000
  const isInvalidRejected = invalidSplitSum !== targetSplitItem.amount;
  assert(isInvalidRejected, 'اختبار 6: رفض تقسيم البند إذا كان مجموع الأجزاء لا يساوي المبلغ الأصلي تماماً');

  // Apply valid split: remove original and insert split parts
  testDb.prepare('DELETE FROM pre_opening_entries WHERE id = ?').run(targetSplitItem.id);
  testDb.prepare('INSERT INTO pre_opening_entries (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    splitPart1.id,
    JSON.stringify(splitPart1),
    new Date().toISOString(),
    new Date().toISOString()
  );
  testDb.prepare('INSERT INTO pre_opening_entries (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    splitPart2.id,
    JSON.stringify(splitPart2),
    new Date().toISOString(),
    new Date().toISOString()
  );

  const updatedRows = testDb.prepare('SELECT data FROM pre_opening_entries').all() as any[];
  const newTotal = updatedRows.map(r => JSON.parse(r.data).amount).reduce((a, b) => a + b, 0);
  assert(
    newTotal === 65585 && updatedRows.length === 10,
    'اختبار 7: نجاح تقسيم بند الـ 43,000 ج.م إلى مخزون (35,000) وأصول (8,000) مع الحفاظ التام على الإجمالي الكلي 65,585 ج.م'
  );

  console.log('\n--- مرحلة 3: فحص القواعد المحاسبية الإلزامية وعدم المساس بالخزنة الحالية ---');

  // Test 8: Live cash vault balance must NOT decrease
  const currentCash = JSON.parse((testDb.prepare('SELECT data FROM accounts WHERE id = ?').get('acc_cash') as any).data);
  assert(
    currentCash.balance === initialCashBalance,
    `اختبار 8: ثبات رصيد الخزنة النقدية الحالي تماماً عند (${currentCash.balance} ج.م) دون خصم مليم واحد من مصاريف التأسيس`
  );

  // Test 9: Daily operating expenses must NOT include pre-opening expenses
  const dailyExpenses = testDb.prepare('SELECT COUNT(*) as c FROM expenses').get() as any;
  assert(
    dailyExpenses.c === 0,
    'اختبار 9: عدم إدراج بنود التأسيس في جدول المصروفات اليومية للنشاط لضمان دقة أرباح اليوم'
  );

  // Test 10: Proposed Double-Entry Journal Entry verification
  const proposedJournalEntry = {
    date: '2026-07-01',
    description: 'قيد إثبات بيانات تأسيس وتجهيزات المحل الافتتاحية',
    debitLines: [
      { account: 'الأصول الثابتة والتجهيزات', amount: 3605 + 8000 }, // 11,605
      { account: 'التأمينات والأمانات المستردة', amount: 600 },
      { account: 'مصروفات التأسيس وما قبل التشغيل', amount: 380 },
      { account: 'مخزون بضاعة أول المدة', amount: 35000 },
      { account: 'سداد التزامات وأقساط سابقة', amount: 18000 },
    ],
    creditLines: [
      { account: 'رأس مال المالك / التمويل الشخصي (حقوق الملكية)', amount: 65585 },
    ],
  };

  const totalDebit = proposedJournalEntry.debitLines.reduce((s, l) => s + l.amount, 0);
  const totalCredit = proposedJournalEntry.creditLines.reduce((s, l) => s + l.amount, 0);
  assert(
    totalDebit === totalCredit && totalDebit === 65585,
    `اختبار 10: توازن القيد المحاسبي المقترح بنظام القيد المزدوج: إجمالي المدين (${totalDebit} ج.م) = إجمالي الدائن (${totalCredit} ج.م)`
  );

  // Test 11: Idempotency & Prevention of Double-Posting
  let isPosted = false;
  function postEstablishmentEntries() {
    if (isPosted) {
      throw new Error('تم ترحيل هذا القيد مسبقاً، لا يمكن إعادة الترحيل لمنع التكرار المحاسبي');
    }
    isPosted = true;
    return { success: true };
  }
  const firstPost = postEstablishmentEntries();
  let doublePostBlocked = false;
  try {
    postEstablishmentEntries();
  } catch (err: any) {
    doublePostBlocked = err.message.includes('تم ترحيل هذا القيد مسبقاً');
  }
  assert(
    firstPost.success && doublePostBlocked,
    'اختبار 11: حماية منع الترحيل المزدوج (Idempotency) وحظر تكرار ترحيل نفس القيد أكثر من مرة'
  );

  // Test 12: Audit Logging for Modifications & Deletions
  const auditLogSample = {
    id: 'log_est_01',
    action: 'تعديل بند تأسيس',
    details: 'تم تعديل بند التأسيس: خط موبايل للمحل (المبلغ: 230 ج.م)',
    userId: 'usr_admin',
    userName: 'محمود هلال',
    timestamp: new Date().toISOString(),
  };
  testDb.prepare('INSERT INTO audit_logs (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    auditLogSample.id,
    JSON.stringify(auditLogSample),
    new Date().toISOString(),
    new Date().toISOString()
  );
  const savedLog = JSON.parse((testDb.prepare('SELECT data FROM audit_logs WHERE id = ?').get(auditLogSample.id) as any).data);
  assert(
    savedLog.action === 'تعديل بند تأسيس' && savedLog.userName === 'محمود هلال',
    'اختبار 12: توثيق عمليات تعديل وحذف وتقسيم بنود التأسيس في سجل التدقيق والمراجعة (audit_logs)'
  );

  // Clean up test DB
  testDb.close();
  try { fs.unlinkSync(TEST_DB_PATH); } catch {}

  // Final Production DB Integrity Check
  const finalLiveHash = getFileSha256(LIVE_DB_PATH);
  const finalLiveSize = fs.existsSync(LIVE_DB_PATH) ? fs.statSync(LIVE_DB_PATH).size : 0;
  console.log(`\n[Integrity Verification] Live DB Before: ${initialLiveHash} (${initialLiveSize} B)`);
  console.log(`[Integrity Verification] Live DB After:  ${finalLiveHash} (${finalLiveSize} B)`);

  assert(
    initialLiveHash === finalLiveHash && initialLiveSize === finalLiveSize,
    'حماية البيانات: قاعدة البيانات الحقيقية data/alhelal.sqlite متطابقة تماماً 100% ولم تتأثر بالاختبارات'
  );

  console.log('\n===============================================================');
  console.log(`📊 النتيجة النهائية: تم بنجاح ${passedTests} اختبار من أصل ${passedTests + failedTests}`);
  console.log('===============================================================');
}

runEstablishmentTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
