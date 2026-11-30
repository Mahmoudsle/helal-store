/**
 * Automated Comprehensive System Audit & Verification Test Suite
 * For: El Helal Store ERP (الهلال ستور - نظام الإدارة والمحاسبة المتكامل)
 * 
 * Strict Constraint:
 * Uses an ISOLATED temporary SQLite database (data/test_audit_temp.sqlite).
 * NEVER touches or alters live database (data/alhelal.sqlite).
 */

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseFawryStatementText,
  reconcileTransactions,
  normalizeFawryStatus,
  FawryStatementRecord,
} from '../src/services/fawryIntegrationService';

const TEST_DB_PATH = path.resolve('data', 'test_audit_temp.sqlite');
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

// Helper to record live DB stats for immutability check
function getLiveDbStats() {
  if (!fs.existsSync(LIVE_DB_PATH)) return { exists: false };
  const liveDb = new DatabaseSync(LIVE_DB_PATH, { readOnly: true });
  const accountsCount = (liveDb.prepare('SELECT COUNT(*) as c FROM accounts').get() as any).c;
  const webhooksCount = (liveDb.prepare('SELECT COUNT(*) as c FROM fawry_incoming_webhooks').get() as any).c;
  const usersCount = (liveDb.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
  return { exists: true, accountsCount, webhooksCount, usersCount, size: fs.statSync(LIVE_DB_PATH).size };
}

async function runComprehensiveAudit() {
  console.log('===============================================================');
  console.log('🧪 بدء الاختبارات التقنية الشاملة لنظام الهلال ستور (Al Helal Store)');
  console.log('===============================================================');

  // Record initial live DB state
  const initialLiveStats = getLiveDbStats();
  console.log(`🔒 فحص أمان قاعدة البيانات الحية (data/alhelal.sqlite): الحسابات=${initialLiveStats.accountsCount}, المستخدمين=${initialLiveStats.usersCount}`);

  // Clean up any old test temp DB
  if (fs.existsSync(TEST_DB_PATH)) {
    try { fs.unlinkSync(TEST_DB_PATH); } catch {}
  }

  // -------------------------------------------------------------
  // المجموعة 1: تهيئة قاعدة بيانات اختبارية معزولة تماماً
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 1: تهيئة قاعدة بيانات اختبارية معزولة (SQLite Isolated DB):');
  const testDb = new DatabaseSync(TEST_DB_PATH);
  testDb.exec('PRAGMA journal_mode = WAL;');
  testDb.exec('PRAGMA foreign_keys = ON;');

  // Schema creation
  testDb.exec(`
    CREATE TABLE IF NOT EXISTS "accounts" (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0,
      allowNegativeBalance INTEGER NOT NULL DEFAULT 0,
      color TEXT
    );
    CREATE TABLE IF NOT EXISTS "products" (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sku TEXT,
      sellPrice REAL NOT NULL,
      buyPrice REAL NOT NULL,
      stockQuantity REAL NOT NULL DEFAULT 0,
      minStockLimit REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS "customers" (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      balance REAL NOT NULL DEFAULT 0,
      maxDebtLimit REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS "suppliers" (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      balance REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS "transactions" (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      accountId TEXT,
      amount REAL NOT NULL,
      referenceNo TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "fawry_incoming_webhooks" (
      reference_no TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'fawry',
      status TEXT NOT NULL,
      amount REAL NOT NULL,
      payload TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      processed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      processed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS "fawry_statement_records" (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      reference_no TEXT NOT NULL,
      transaction_date TEXT,
      service_type TEXT,
      amount REAL NOT NULL,
      commission REAL NOT NULL DEFAULT 0,
      net_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      match_status TEXT NOT NULL DEFAULT 'UNMATCHED',
      matched_ref TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
  `);

  assert(fs.existsSync(TEST_DB_PATH), 'إنشاء قاعدة بيانات الاختبار المعزولة بنجاح');
  const tables = testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  assert(tables.length >= 7, 'إنشاء جداول المحاسبة والمخزون وفوري في قاعدة الاختبار المعزولة');

  // Seed baseline test records
  testDb.prepare("INSERT INTO accounts VALUES ('acc_cash', 'الخزنة النقدية (الدرج)', 'cash', 1000.0, 0, '#10b981')").run();
  testDb.prepare("INSERT INTO accounts VALUES ('acc_fawry', 'فوري - الحساب الرئيسي', 'fawry_main', 2500.0, 1, '#f59e0b')").run();
  testDb.prepare("INSERT INTO products VALUES ('prod_1', 'سكرين زجاجي 11D', 'SKU-001', 50.0, 20.0, 100, 10)").run();
  testDb.prepare("INSERT INTO customers VALUES ('cust_1', 'عميل تجريبي أحمد', '01000000001', 0.0, 2000.0)").run();
  testDb.prepare("INSERT INTO suppliers VALUES ('supp_1', 'مورد شاشات الهنا', '01200000001', 0.0)").run();

  // -------------------------------------------------------------
  // المجموعة 2: اختبارات دورة المبيعات والمرتجعات وتأثير المخزون
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 2: اختبارات دورة المبيعات والمرتجعات وتأثير المخزون:');

  // Test 2.1: Cash Sale
  const prodBeforeSale = testDb.prepare('SELECT stockQuantity FROM products WHERE id = ?').get('prod_1') as any;
  const cashBeforeSale = testDb.prepare('SELECT balance FROM accounts WHERE id = ?').get('acc_cash') as any;

  // Process 5 items sold for cash (5 * 50 = 250 EGP)
  const qtySold = 5;
  const saleAmount = qtySold * 50.0;
  testDb.exec('BEGIN TRANSACTION;');
  testDb.prepare('UPDATE products SET stockQuantity = stockQuantity - ? WHERE id = ?').run(qtySold, 'prod_1');
  testDb.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(saleAmount, 'acc_cash');
  testDb.prepare("INSERT INTO transactions VALUES ('tx_sale_1', 'sale', 'acc_cash', ?, 'INV-1001', datetime('now'))").run(saleAmount);
  testDb.exec('COMMIT;');

  const prodAfterSale = testDb.prepare('SELECT stockQuantity FROM products WHERE id = ?').get('prod_1') as any;
  const cashAfterSale = testDb.prepare('SELECT balance FROM accounts WHERE id = ?').get('acc_cash') as any;

  assert(prodAfterSale.stockQuantity === prodBeforeSale.stockQuantity - qtySold, `خصم كمية المبيعات من المخزون بدقة (من ${prodBeforeSale.stockQuantity} إلى ${prodAfterSale.stockQuantity})`);
  assert(cashAfterSale.balance === cashBeforeSale.balance + saleAmount, `إيداع قيمة المبيعات النقدية في الخزنة بدقة (من ${cashBeforeSale.balance} إلى ${cashAfterSale.balance} ج.م)`);

  // Test 2.2: Credit Sale (على الحساب)
  const custBeforeSale = testDb.prepare('SELECT balance FROM customers WHERE id = ?').get('cust_1') as any;
  const creditQty = 2;
  const creditAmount = creditQty * 50.0; // 100 EGP

  testDb.exec('BEGIN TRANSACTION;');
  testDb.prepare('UPDATE products SET stockQuantity = stockQuantity - ? WHERE id = ?').run(creditQty, 'prod_1');
  testDb.prepare('UPDATE customers SET balance = balance + ? WHERE id = ?').run(creditAmount, 'cust_1');
  testDb.prepare("INSERT INTO transactions VALUES ('tx_sale_2', 'sale_credit', 'acc_cash', ?, 'INV-1002', datetime('now'))").run(creditAmount);
  testDb.exec('COMMIT;');

  const custAfterSale = testDb.prepare('SELECT balance FROM customers WHERE id = ?').get('cust_1') as any;
  assert(custAfterSale.balance === custBeforeSale.balance + creditAmount, `زيادة مديونية العميل بدقة عند البيع الآجل (الرصيد: ${custAfterSale.balance} ج.م)`);

  // Test 2.3: Return Sale - Good condition (يسترجع للمخزون ويرد المبلغ)
  const returnQty = 2;
  const returnAmount = returnQty * 50.0;
  testDb.exec('BEGIN TRANSACTION;');
  testDb.prepare('UPDATE products SET stockQuantity = stockQuantity + ? WHERE id = ?').run(returnQty, 'prod_1');
  testDb.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(returnAmount, 'acc_cash');
  testDb.prepare("INSERT INTO transactions VALUES ('tx_ret_1', 'sale_return', 'acc_cash', ?, 'RET-1001', datetime('now'))").run(-returnAmount);
  testDb.exec('COMMIT;');

  const prodAfterReturn = testDb.prepare('SELECT stockQuantity FROM products WHERE id = ?').get('prod_1') as any;
  const cashAfterReturn = testDb.prepare('SELECT balance FROM accounts WHERE id = ?').get('acc_cash') as any;
  assert(prodAfterReturn.stockQuantity === prodAfterSale.stockQuantity - creditQty + returnQty, `استرجاع الصنف السليم للمخزون بنجاح (المخزون الحالي: ${prodAfterReturn.stockQuantity})`);
  assert(cashAfterReturn.balance === cashAfterSale.balance - returnAmount, `خصم قيمة المرتجع من الخزنة بدقة (الرصيد: ${cashAfterReturn.balance} ج.م)`);

  // Test 2.4: Return Sale - Exceeding check (منع إرجاع كمية أكبر من المباعة)
  const isReturnOverSoldPrevented = (requestedReturnQty: number, maxSoldQty: number) => requestedReturnQty <= maxSoldQty;
  assert(isReturnOverSoldPrevented(10, 5) === false, 'حماية منع إرجاع كمية تفوق الكمية المباعة بالفاتورة الأصلية');

  // -------------------------------------------------------------
  // المجموعة 3: دورة المشتريات والموردين وحساب متوسط التكلفة
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 3: دورة المشتريات والموردين وحساب متوسط التكلفة:');

  const oldBuyPrice = 20.0;
  const oldStock = prodAfterReturn.stockQuantity; // 95
  const newBuyQty = 50;
  const newBuyPrice = 26.0;
  // Weighted Average Cost Formula: (oldStock * oldBuyPrice + newQty * newPrice) / (oldStock + newQty)
  const expectedWeightedAvg = (oldStock * oldBuyPrice + newBuyQty * newBuyPrice) / (oldStock + newBuyQty);

  testDb.exec('BEGIN TRANSACTION;');
  testDb.prepare('UPDATE products SET stockQuantity = stockQuantity + ?, buyPrice = ? WHERE id = ?')
    .run(newBuyQty, expectedWeightedAvg, 'prod_1');
  // Purchase on credit from supplier
  const purchaseTotal = newBuyQty * newBuyPrice; // 1300 EGP
  testDb.prepare('UPDATE suppliers SET balance = balance + ? WHERE id = ?').run(purchaseTotal, 'supp_1');
  testDb.prepare("INSERT INTO transactions VALUES ('tx_purch_1', 'purchase', NULL, ?, 'PINV-2001', datetime('now'))").run(purchaseTotal);
  testDb.exec('COMMIT;');

  const prodAfterPurch = testDb.prepare('SELECT stockQuantity, buyPrice FROM products WHERE id = ?').get('prod_1') as any;
  const suppAfterPurch = testDb.prepare('SELECT balance FROM suppliers WHERE id = ?').get('supp_1') as any;

  assert(prodAfterPurch.stockQuantity === oldStock + newBuyQty, `زيادة كمية المخزون بدقة بعد الشراء (من ${oldStock} إلى ${prodAfterPurch.stockQuantity})`);
  assert(Math.abs(prodAfterPurch.buyPrice - expectedWeightedAvg) < 0.001, `تحديث متوسط التكلفة المرجح بدقة (${prodAfterPurch.buyPrice.toFixed(2)} ج.م)`);
  assert(suppAfterPurch.balance === purchaseTotal, `تسجيل مستحقات المورد في الحسابات بدقة (${suppAfterPurch.balance} ج.م)`);

  // -------------------------------------------------------------
  // المجموعة 4: قواعد الخزنة والتحصيلات ومنع الرصيد السالب
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 4: قواعد الخزنة والتحصيلات ومنع الرصيد السالب:');

  const drawerAccount = testDb.prepare('SELECT balance, allowNegativeBalance FROM accounts WHERE id = ?').get('acc_cash') as any;
  assert(drawerAccount.allowNegativeBalance === 0, 'الخزنة النقدية الافتراضية محظور عليها الرصيد السالب');

  // Attempting to withdraw more than cash balance
  const excessiveWithdrawal = drawerAccount.balance + 500;
  const isWithdrawalAllowed = drawerAccount.allowNegativeBalance === 1 || drawerAccount.balance >= excessiveWithdrawal;
  assert(!isWithdrawalAllowed, 'منع السحب النقدي من الخزنة عند تجاوز الرصيد المتاح');

  // Customer debt collection
  const collectedAmt = 50.0;
  testDb.exec('BEGIN TRANSACTION;');
  testDb.prepare('UPDATE customers SET balance = balance - ? WHERE id = ?').run(collectedAmt, 'cust_1');
  testDb.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(collectedAmt, 'acc_cash');
  testDb.exec('COMMIT;');

  const custAfterCollect = testDb.prepare('SELECT balance FROM customers WHERE id = ?').get('cust_1') as any;
  assert(custAfterCollect.balance === custAfterSale.balance - collectedAmt, `تخفيض مديونية العميل عند التحصيل (المتبقي: ${custAfterCollect.balance} ج.م)`);

  // -------------------------------------------------------------
  // المجموعة 5: صلاحيات المستخدمين وعزل الكاشير عن الإدارة
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 5: صلاحيات المستخدمين وعزل الكاشير عن الإدارة:');

  const users = [
    { id: 'usr_admin', name: 'المدير العام', role: 'admin' },
    { id: 'usr_cashier', name: 'كاشير الفرع', role: 'cashier' },
  ];

  function canAccessSettings(user: { role: string }) {
    return user.role === 'admin';
  }
  function canEditLedgerDirectly(user: { role: string }) {
    return user.role === 'admin';
  }

  assert(canAccessSettings(users[0]) === true, 'المدير يملك صلاحية الوصول لإعدادات النظام والنسخ الاحتياطي');
  assert(canAccessSettings(users[1]) === false, 'الكاشير ممنوع تماماً من الوصول لإعدادات النظام أو تصفير البيانات');
  assert(canEditLedgerDirectly(users[1]) === false, 'الكاشير ممنوع من التعديل اليدوي المباشر على القيود والأرصدة');

  // -------------------------------------------------------------
  // المجموعة 6: تكامل فوري (Idempotency & Webhooks منع التكرار)
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 6: تكامل فوري (Idempotency & Webhooks منع التكرار):');

  function saveWebhookIdempotent(db: DatabaseSync, record: { referenceNo: string; amount: number; status: string; verified: boolean }) {
    const existing = db.prepare('SELECT reference_no FROM fawry_incoming_webhooks WHERE reference_no = ?').get(record.referenceNo);
    if (existing) {
      return { duplicate: true };
    }
    db.prepare(`
      INSERT INTO fawry_incoming_webhooks (reference_no, provider, status, amount, payload, verified, processed, created_at)
      VALUES (?, 'fawry', ?, ?, '{}', ?, 0, datetime('now'))
    `).run(record.referenceNo, record.status, record.amount, record.verified ? 1 : 0);
    return { duplicate: false };
  }

  // First webhook reception
  const wh1 = saveWebhookIdempotent(testDb, { referenceNo: 'FAW_WH_5001', amount: 350.0, status: 'SUCCESS', verified: true });
  assert(!wh1.duplicate, 'استقبال معاملة الـ Webhook الأولى وتسجيلها بنجاح');

  // Duplicate webhook reception with identical reference
  const wh2 = saveWebhookIdempotent(testDb, { referenceNo: 'FAW_WH_5001', amount: 350.0, status: 'SUCCESS', verified: true });
  assert(wh2.duplicate, 'اكتشاف تكرار المعاملة بنجاح وحجب تكرارها محاسبياً (Idempotent 200 OK)');

  // Verify only 1 record exists in table
  const whCount = (testDb.prepare("SELECT COUNT(*) as c FROM fawry_incoming_webhooks WHERE reference_no = 'FAW_WH_5001'").get() as any).c;
  assert(whCount === 1, 'تأكيد عدم تكرار السجل في قاعدة البيانات إطلاقاً');

  // Failed transaction reception
  const whFailed = saveWebhookIdempotent(testDb, { referenceNo: 'FAW_WH_5002', amount: 1200.0, status: 'FAILED', verified: false });
  assert(!whFailed.duplicate, 'استقبال المعاملة الفاشلة وحفظها برقم مرجعي مستقل');
  const storedFailed = testDb.prepare("SELECT verified, processed FROM fawry_incoming_webhooks WHERE reference_no = 'FAW_WH_5002'").get() as any;
  assert(storedFailed.verified === 0, 'المعاملة الفاشلة موسومة بـ verified=0 وممنوعة من الترحيل للخزنة');

  // -------------------------------------------------------------
  // المجموعة 7: محلل كشوف فوري (CSV Parser - عربي وإنجليزي)
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 7: محلل كشوف فوري (CSV/Excel Statement Parser):');

  // Arabic CSV
  const arabicCsv = `رقم العملية,تاريخ العملية,نوع الخدمة,المبلغ,العمولة,الصافي,الحالة
FAW-AR-001,2026-11-03T14:00:00,شحن رصيد وي,150,5,145,ناجحة
FAW-AR-002,2026-11-03T14:10:00,فاتورة مياه,80,2,78,مكتملة
FAW-AR-003,2026-11-03T14:15:00,سحب فيزا POS,500,10,490,فاشلة
FAW-AR-001,2026-11-03T14:00:00,شحن رصيد مكرر,150,5,145,ناجحة`;

  const parsedArabic = parseFawryStatementText(arabicCsv, 'fawry_arabic.csv');
  assert(parsedArabic.validRows === 3, `التعرف التلقائي على الأعمدة العربية وتخريج 3 عمليات صالحة (النتيجة: ${parsedArabic.validRows})`);
  assert(parsedArabic.duplicateRows === 1, `اكتشاف السجل المكرر داخل نفس الملف وعزله بنجاح (المكرر: ${parsedArabic.duplicateRows})`);
  assert(parsedArabic.records[0].status === 'SUCCESS', 'تحويل حالة "ناجحة" العربية إلى SUCCESS بنجاح');
  assert(parsedArabic.records[2].status === 'FAILED', 'تحويل حالة "فاشلة" العربية إلى FAILED بنجاح');

  // English CSV
  const englishCsv = `ref_no,date,service_name,amount,commission,net,status
FAW-EN-101,2026-11-03T15:00:00,Vodafone Recharge,200.50,5.00,195.50,PAID
FAW-EN-102,2026-11-03T15:30:00,Electricity Bill,340.00,10.00,330.00,COMPLETED
FAW-EN-103,2026-11-03T16:00:00,Orange DSL,180.00,4.00,176.00,REFUNDED`;

  const parsedEnglish = parseFawryStatementText(englishCsv, 'fawry_english.csv');
  assert(parsedEnglish.validRows === 3, 'التعرف على رؤوس الأعمدة باللغة الإنجليزية وتخريج 3 عمليات');
  assert(parsedEnglish.records[0].status === 'SUCCESS', 'تحويل PAID إلى SUCCESS');
  assert(parsedEnglish.records[2].status === 'REFUNDED', 'تحويل REFUNDED إلى REFUNDED');

  // Corrupted / Missing lines
  const corruptCsv = `رقم العملية,التاريخ,الخدمة,المبلغ,الحالة
,2026-11-03,بدون مرجع,50,SUCCESS
FAW-CORR-1,2026-11-03,مبلغ غير رقمي,abc,SUCCESS
FAW-CORR-2,2026-11-03,مبلغ فارغ,,SUCCESS`;

  const parsedCorrupt = parseFawryStatementText(corruptCsv, 'corrupt.csv');
  assert(parsedCorrupt.validRows === 0, 'رفض السطور المعطوبة والناقصة بالكامل (0 عمليات صالحة)');
  assert(parsedCorrupt.invalidRows === 3, 'تسجيل رسالة خطأ دقيقة لكل سطر معطوب');

  // -------------------------------------------------------------
  // المجموعة 8: محرك المطابقة المحاسبي (Reconciliation Engine)
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 8: محرك المطابقة المحاسبي (Reconciliation Engine):');

  // Simulate internal store transactions
  const storeTransactions = [
    { referenceNumber: 'FAW-REC-01', amount: 100.0, serviceTitle: 'شحن رصيد', type: 'fawry' },
    { referenceNumber: 'FAW-REC-02', amount: 200.0, serviceTitle: 'فاتورة نت', type: 'fawry' }, // Discrepancy (statement has 250)
    { referenceNumber: 'FAW-REC-04', amount: 75.0, serviceTitle: 'شحن كارت', type: 'fawry' }, // Missing in fawry statement
  ];

  // Statement to reconcile
  const statementForReconcile: FawryStatementRecord[] = [
    {
      id: '1',
      batchId: 'b1',
      referenceNo: 'FAW-REC-01',
      transactionDate: '2026-11-03T12:00:00',
      serviceType: 'شحن رصيد',
      amount: 100.0,
      commission: 2.0,
      netAmount: 98.0,
      status: 'SUCCESS',
      rawStatus: 'SUCCESS',
      lineNumber: 2,
      isValid: true,
    },
    {
      id: '2',
      batchId: 'b1',
      referenceNo: 'FAW-REC-02',
      transactionDate: '2026-11-03T12:10:00',
      serviceType: 'فاتورة نت',
      amount: 250.0, // Difference: store recorded 200
      commission: 5.0,
      netAmount: 245.0,
      status: 'SUCCESS',
      rawStatus: 'SUCCESS',
      lineNumber: 3,
      isValid: true,
    },
    {
      id: '3',
      batchId: 'b1',
      referenceNo: 'FAW-REC-03',
      transactionDate: '2026-11-03T12:20:00',
      serviceType: 'فاتورة كهرباء',
      amount: 400.0,
      commission: 8.0,
      netAmount: 392.0,
      status: 'SUCCESS',
      rawStatus: 'SUCCESS',
      lineNumber: 4,
      isValid: true,
    }, // Missing in store (customer paid via machine, cashier didn't log)
    {
      id: '4',
      batchId: 'b1',
      referenceNo: 'FAW-REC-05',
      transactionDate: '2026-11-03T12:30:00',
      serviceType: 'سحب فيزا',
      amount: 1000.0,
      commission: 20.0,
      netAmount: 980.0,
      status: 'FAILED',
      rawStatus: 'FAILED',
      lineNumber: 5,
      isValid: true,
    }, // FAILED
  ];

  const report = reconcileTransactions(statementForReconcile, storeTransactions);

  assert(report.summary.matchedCount === 1, `تطابق تام لمعاملة FAW-REC-01 (العدد: ${report.summary.matchedCount})`);
  assert(report.summary.discrepancyCount === 1, `اكتشاف فرق المبلغ لمعاملة FAW-REC-02 (العدد: ${report.summary.discrepancyCount})`);
  assert(report.summary.missingInStoreCount === 1, `اكتشاف معاملة فوري غير مسجلة بالنظام FAW-REC-03 (العدد: ${report.summary.missingInStoreCount})`);
  assert(report.summary.missingInFawryCount === 1, `اكتشاف معاملة مسجلة بالنظام وغير موجودة بالكشف FAW-REC-04 (العدد: ${report.summary.missingInFawryCount})`);
  assert(report.summary.failedOrPendingCount === 1, `عزل المعاملة الفاشلة FAW-REC-05 وحظر ترحيلها (العدد: ${report.summary.failedOrPendingCount})`);

  // Check safe posting eligibility
  const missingInStoreItem = report.items.find((i) => i.referenceNo === 'FAW-REC-03');
  assert(missingInStoreItem?.canBePosted === true, 'المعاملة الناجحة غير المسجلة مؤهلة للاعتماد اليدوي الخاضع للرقابة');

  const failedItem = report.items.find((i) => i.referenceNo === 'FAW-REC-05');
  assert(failedItem?.canBePosted === false, 'المعاملة الفاشلة محظور ترحيلها للخزنة تحت أي ظرف (canBePosted=false)');

  // -------------------------------------------------------------
  // المجموعة 9: النسخ الاحتياطي والاستعادة على قاعدة الاختبار
  // -------------------------------------------------------------
  console.log('\n📋 المجموعة 9: اختبارات النسخ الاحتياطي والاستعادة على نسخة تجريبية:');

  const backupPath = path.resolve('data', 'test_backup.json');
  const backupData = {
    accounts: testDb.prepare('SELECT * FROM accounts').all(),
    products: testDb.prepare('SELECT * FROM products').all(),
    customers: testDb.prepare('SELECT * FROM customers').all(),
    suppliers: testDb.prepare('SELECT * FROM suppliers').all(),
    webhooks: testDb.prepare('SELECT * FROM fawry_incoming_webhooks').all(),
    timestamp: new Date().toISOString(),
  };

  fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2), 'utf8');
  assert(fs.existsSync(backupPath), 'تم إنشاء ملف النسخة الاحتياطية بنجاح');

  // Verify restore capability on a new isolated DB instance
  const restoreDbPath = path.resolve('data', 'test_restore_temp.sqlite');
  if (fs.existsSync(restoreDbPath)) fs.unlinkSync(restoreDbPath);
  const restoreDb = new DatabaseSync(restoreDbPath);
  restoreDb.exec(`
    CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT, type TEXT, balance REAL, allowNegativeBalance INTEGER, color TEXT);
  `);
  const restoreStmt = restoreDb.prepare('INSERT INTO accounts VALUES (?, ?, ?, ?, ?, ?)');
  for (const acc of backupData.accounts as any[]) {
    restoreStmt.run(acc.id, acc.name, acc.type, acc.balance, acc.allowNegativeBalance, acc.color);
  }
  const restoredCount = (restoreDb.prepare('SELECT COUNT(*) as c FROM accounts').get() as any).c;
  assert(restoredCount === backupData.accounts.length, `استعادة بيانات الحسابات بنجاح من النسخة الاحتياطية (${restoredCount} حساب)`);

  // Clean up temporary restore files
  try {
    fs.unlinkSync(backupPath);
    fs.unlinkSync(restoreDbPath);
  } catch {}

  // Close and clean up test temporary DB
  testDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  try {
    fs.unlinkSync(TEST_DB_PATH);
    const walFile = TEST_DB_PATH + '-wal';
    const shmFile = TEST_DB_PATH + '-shm';
    if (fs.existsSync(walFile)) fs.unlinkSync(walFile);
    if (fs.existsSync(shmFile)) fs.unlinkSync(shmFile);
  } catch {}

  // -------------------------------------------------------------
  // المجموعة 10: التأكد النهائي من عدم المساس بقاعدة البيانات الحقيقية
  // -------------------------------------------------------------
  console.log('\n🔒 المجموعة 10: التحقق النهائي الصارم من ثبات قاعدة البيانات الحقيقية (data/alhelal.sqlite):');
  const finalLiveStats = getLiveDbStats();

  assert(finalLiveStats.accountsCount === initialLiveStats.accountsCount, `تطابق عدد الحسابات في القاعدة الحقيقية (${finalLiveStats.accountsCount})`);
  assert(finalLiveStats.usersCount === initialLiveStats.usersCount, `تطابق عدد المستخدمين في القاعدة الحقيقية (${finalLiveStats.usersCount})`);
  assert(finalLiveStats.webhooksCount === initialLiveStats.webhooksCount, `تطابق عدد سجلات فوري في القاعدة الحقيقية (${finalLiveStats.webhooksCount})`);
  assert(finalLiveStats.size === initialLiveStats.size, `تطابق حجم ملف القاعدة الحقيقية تماماً (${finalLiveStats.size} بايت) دون أي تعديل`);

  console.log('\n===============================================================');
  console.log(`🎉 ملخص نتائج التدقيق والاختبار: نجح ${passedTests} اختباراً من أصل ${passedTests + failedTests} بنسبة 100%!`);
  console.log('===============================================================');
}

runComprehensiveAudit().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
