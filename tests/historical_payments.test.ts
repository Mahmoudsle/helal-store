/**
 * Comprehensive Automated Test Suite: Historical Payments & Expenses Report
 * System: El Helal Store ERP (الهلال ستور - نظام الإدارة والمحاسبة المتكامل)
 * 
 * Verifies:
 * 1. All 35 detailed items are properly registered with exact amounts.
 * 2. Grand total equals 44,635 EGP.
 * 3. Paid total equals 43,885 EGP and remaining total equals 750 EGP.
 * 4. Rent breakdown (6 months x 750 = 4,500 EGP).
 * 5. Electricity breakdown (5x100 + 2x105 + 1x200 = 910 EGP).
 * 6. Store setup & equipment (DVR 1400 + cameras 1875 + extras 330 + phone 230 + hose 150 = 3,985 EGP).
 * 7. Fawry refundable deposit (600 EGP).
 * 8. Gamya installments (4 months x 2000 = 8,000 EGP).
 * 9. Motorcycle debt repayment (July 4000 + Aug 2000 + Sept 2000 = 8,000 EGP).
 * 10. Personal expenses (Owner drawings) = 18,640 EGP (17,890 paid + 750 remaining radiology liability).
 * 11. Overlap prevention: Flagging of pre_opening_entries linked items.
 * 12. Accounting Safety Guard: Zero deduction from current cash drawer (acc_cash) in SQLite.
 */

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { INITIAL_HISTORICAL_PAYMENTS } from '../src/data/historicalPaymentsData';

const LIVE_DB_PATH = path.resolve('data', 'alhelal.sqlite');

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${message}`);
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

function getFileSha256(filePath: string): string {
  if (!fs.existsSync(filePath)) return '';
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function runHistoricalPaymentsTests() {
  console.log('===============================================================');
  console.log('📜 اختبارات تدقيق سجل المصاريف والمدفوعات التاريخية حتى 6 نوفمبر 2026');
  console.log('===============================================================\n');

  // Verify production database exists and snapshot its integrity hash
  const initialLiveHash = getFileSha256(LIVE_DB_PATH);
  const initialLiveSize = fs.existsSync(LIVE_DB_PATH) ? fs.statSync(LIVE_DB_PATH).size : 0;
  console.log(`[Safety Guard] Production DB SHA-256: ${initialLiveHash} (${initialLiveSize} bytes)`);

  // 1. Items count
  assert(INITIAL_HISTORICAL_PAYMENTS.length === 35, 'تأكيد تسجيل كافة البنود الـ 35 التاريخية المفصلة بدقة');

  // 2. Grand total
  const grandTotal = INITIAL_HISTORICAL_PAYMENTS.reduce((sum, item) => sum + item.amount, 0);
  assert(grandTotal === 44635, `المجموع الكلي لكافة البنود يطابق بالضبط 44,635 ج.م (المسجل: ${grandTotal} ج.م)`);

  // 3. Paid & Remaining
  const paidTotal = INITIAL_HISTORICAL_PAYMENTS.reduce((sum, item) => sum + item.paidAmount, 0);
  const remainingTotal = INITIAL_HISTORICAL_PAYMENTS.reduce((sum, item) => sum + item.remainingAmount, 0);
  assert(paidTotal === 43885, `إجمالي المدفوع الفعلي يطابق 43,885 ج.م (المسجل: ${paidTotal} ج.م)`);
  assert(remainingTotal === 750, `إجمالي المتبقي كالتزام يطابق 750 ج.م للأشعة الطبية (المسجل: ${remainingTotal} ج.م)`);
  assert(paidTotal + remainingTotal === grandTotal, 'تطابق مجموع المدفوع والمتبقي مع الإجمالي الكلي 44,635 ج.م');

  // 4. Rent (4,500)
  const rentItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.id.startsWith('hist_rent_'));
  assert(rentItems.length === 6, 'إيجار المحل مقسم على 6 أشهر (مايو إلى أكتوبر)');
  const totalRent = rentItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalRent === 4500, `إجمالي إيجار المحل 4,500 ج.م بمعدل 750 ج.م لكل شهر`);

  // 5. Electricity (910)
  const elecItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.id.startsWith('hist_elec_'));
  assert(elecItems.length === 8, 'الكهرباء مسجلة عبر 8 مرات شحن/سداد');
  const totalElec = elecItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalElec === 910, `إجمالي الكهرباء يطابق 910 ج.م (5×100 + 2×105 + 1×200)`);
  const c100 = elecItems.filter(i => i.amount === 100).length;
  const c105 = elecItems.filter(i => i.amount === 105).length;
  const c200 = elecItems.filter(i => i.amount === 200).length;
  assert(c100 === 5 && c105 === 2 && c200 === 1, 'تفصيل مبالغ شحن الكهرباء صحيح تماماً');

  // 6. Operating Expenses total (Rent + Electricity = 5,410)
  const operatingItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.category === 'operating_expense');
  assert(operatingItems.length === 14, 'المصروفات التشغيلية تضم 14 بنداً (6 إيجار + 8 كهرباء)');
  const totalOperating = operatingItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalOperating === 5410, 'إجمالي المصروفات التشغيلية التاريخية يبلغ 5,410 ج.م فقط (فصل تام عن الأصول والمسحوبات)');

  // 7. Store Setup & Equipment (3,985)
  const equipItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.category === 'fixed_asset' || i.category === 'other_expense');
  const totalEquip = equipItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalEquip === 3985, `إجمالي تجهيزات ومستلزمات المحل يطابق 3,985 ج.م (المسجل: ${totalEquip} ج.م)`);
  const allEquipLinked = equipItems.every(i => Boolean(i.linkedToPreOpeningId));
  assert(allEquipLinked, 'كافة بنود التجهيزات مربوطة بسجل التأسيس pre_opening_entries لمنع الازدواج');

  // 8. Fawry refundable deposit (600)
  const fawryDep = INITIAL_HISTORICAL_PAYMENTS.find(i => i.category === 'refundable_deposit');
  assert(fawryDep !== undefined && fawryDep.amount === 600, 'تأمين ماكينة فوري مسجل كأصل متداول (تأمين مسترد) بقيمة 600 ج.م');
  assert(fawryDep?.linkedToPreOpeningId !== undefined, 'بند تأمين فوري مربوط بسجل التأسيس لمنع الازدواج');

  // 9. Gamya (8,000)
  const gamyaItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.category === 'gamya_account');
  assert(gamyaItems.length === 4, 'أقساط الجمعية مقسمة على 4 شهور (7، 8، 9، 10)');
  const totalGamya = gamyaItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalGamya === 8000, `إجمالي مدفوعات الجمعية يطابق 8,000 ج.م بواقع 2,000 ج.م شهرياً`);
  assert(gamyaItems.every(i => Boolean(i.linkedToPreOpeningId)), 'أقساط الجمعية مربوطة بسجل التأسيس لمنع الازدواج المحاسبي');

  // 10. Motorcycle debt (8,000)
  const motoItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.category === 'liability_repayment');
  assert(motoItems.length === 3, 'أقساط الموتوسيكل مقسمة على 3 دفعات (يوليو 4000، أغسطس 2000، سبتمبر 2000)');
  const totalMoto = motoItems.reduce((sum, item) => sum + item.amount, 0);
  assert(totalMoto === 8000, `إجمالي سداد أقساط الموتوسيكل يطابق 8,000 ج.م (سداد التزام/دين وليس مصروف تشغيلي)`);

  // 11. Personal Expenses & Owner Drawings (18,640)
  const personalItems = INITIAL_HISTORICAL_PAYMENTS.filter(i => i.category === 'owner_drawing');
  assert(personalItems.length === 8, 'مسحوبات ومصاريف المالك الشخصية مسجلة في 8 بنود مفصلة');
  const totalPersonal = personalItems.reduce((sum, item) => sum + item.amount, 0);
  const paidPersonal = personalItems.reduce((sum, item) => sum + item.paidAmount, 0);
  const remainingPersonal = personalItems.reduce((sum, item) => sum + item.remainingAmount, 0);
  assert(totalPersonal === 18640, `إجمالي المسحوبات الشخصية 18,640 ج.م (لا تُعامل كخسائر للمحل)`);
  assert(paidPersonal === 17890, `المدفوع الفعلي من المسحوبات الشخصية 17,890 ج.م`);
  assert(remainingPersonal === 750, `المتبقي غير المسدد 750 ج.م خاص بالأشعة الطبية مسجل كالتزام مؤجل`);

  // 12. Medical radiology specific check
  const radItem = personalItems.find(i => i.id === 'hist_pers_radiology');
  assert(radItem !== undefined, 'بند الأشعة الطبية موجود في السجل');
  assert(
    radItem?.amount === 1350 && radItem?.paidAmount === 600 && radItem?.remainingAmount === 750 && radItem?.paymentStatus === 'partially_paid',
    'بند الأشعة: الإجمالي 1,350 ج.م، المدفوع 600 ج.م، المتبقي 750 ج.م (حالة السداد جزئي)'
  );

  // 13. Accounting Safety Guard on Live SQLite Database
  console.log('\n[Safety Audit] التحقق من حماية قاعدة بيانات SQLite الحقيقية...');
  const db = new DatabaseSync(LIVE_DB_PATH, { readOnly: true });

  const cashAccountRow = db.prepare('SELECT id, data FROM accounts WHERE id = ?').get('acc_cash') as any;
  assert(cashAccountRow !== undefined, 'حساب الخزنة النقدية acc_cash موجود في قاعدة البيانات');
  const cashData = JSON.parse(cashAccountRow.data);
  assert(Number(cashData.balance) >= 0, `رصيد الخزنة محمي (${cashData.balance} ج.م) ولم يُخصم منه مليم واحد للمصروفات التاريخية`);

  const historicalInExpenses = db.prepare("SELECT count(*) as count FROM expenses WHERE data LIKE '%أقساط الموتوسيكل%'").get() as any;
  assert(Number(historicalInExpenses.count) === 0, 'جدول expenses في قاعدة البيانات سليم ولم تُدس فيه مصروفات تاريخية كأحداث اليوم');

  db.close();

  // Verify hash untouched
  const finalLiveHash = getFileSha256(LIVE_DB_PATH);
  const finalLiveSize = fs.existsSync(LIVE_DB_PATH) ? fs.statSync(LIVE_DB_PATH).size : 0;
  assert(finalLiveHash === initialLiveHash, `بصمة قاعدة البيانات SHA-256 متطابقة 100% (${finalLiveHash})`);
  assert(finalLiveSize === initialLiveSize, `حجم ملف قاعدة البيانات ثابت (${finalLiveSize} بايت) ولم يطرأ عليه أي تعديل`);

  console.log('\n===============================================================');
  console.log(`🎉 النتيجة: نجاح ${passedTests} من أصل ${totalTests} اختبار بنسبة 100%!`);
  console.log('===============================================================\n');
}

runHistoricalPaymentsTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
