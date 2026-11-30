/**
 * Isolated Automated Accounting Unit Tests for EL HELAL STORE Cash In
 * 
 * Verifies:
 * 1. Rejection of partial or deferred cash-in if customer is unregistered,
 *    and allowance if registering a new customer with debt linkage.
 * 2. Rejection of deductions exceeding wallet balance unless allowNegativeBalance is true.
 * 3. Exact confirmation of ZERO balance/debt change upon transaction rejection.
 */

interface Account {
  id: string;
  name: string;
  type: string;
  balance: number;
  allowNegativeBalance?: boolean;
}

interface Customer {
  id: string;
  name: string;
  phone?: string;
  balanceDebt: number;
  initialDebtCategory?: string;
  notes?: string;
}

interface CashInData {
  walletAccountId: string;
  cashAccountId: string;
  amount: number;
  commission: number;
  fee: number;
  referenceNo: string;
  paymentMode: 'full' | 'partial' | 'debt';
  paidCashAmount?: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  newCustomerName?: string;
}

function simulateExecuteWalletCashIn(
  accounts: Account[],
  customers: Customer[],
  data: CashInData
): {
  success: boolean;
  error?: string;
  resultingAccounts: Account[];
  resultingCustomers: Customer[];
  createdCustomer?: Customer;
} {
  // Deep clone to prevent any unintentional mutations on input data
  let currentAccounts = JSON.parse(JSON.stringify(accounts)) as Account[];
  let currentCustomers = JSON.parse(JSON.stringify(customers)) as Customer[];

  const amt = Number(data.amount || 0);
  const comm = Number(data.commission || 0);
  const fee = Number(data.fee || 0);
  const totalRequired = amt + comm;
  const mode = data.paymentMode || 'full';

  // 1. التحقق من المدخلات الأساسية
  if (amt <= 0) {
    return {
      success: false,
      error: 'المبلغ المحول يجب أن يكون أكبر من الصفر.',
      resultingAccounts: currentAccounts,
      resultingCustomers: currentCustomers,
    };
  }

  // 2. التحقق من المحفظة والرصيد المتاح وقاعدة السماح بالسالب (الشرط الثاني)
  const walletAccount = currentAccounts.find((a) => a.id === data.walletAccountId);
  if (!walletAccount) {
    return {
      success: false,
      error: 'المحفظة المحول منها غير موجودة في النظام.',
      resultingAccounts: currentAccounts,
      resultingCustomers: currentCustomers,
    };
  }

  const totalWalletDeduction = amt + fee;
  const allowsNegative = walletAccount.allowNegativeBalance === true;

  if (!allowsNegative && walletAccount.balance < totalWalletDeduction) {
    return {
      success: false,
      error: `رصيد المحفظة غير كاف لتنفيذ التحويل (${totalWalletDeduction} ج.م)، وغير مسموح لها بالسالب.`,
      resultingAccounts: currentAccounts,
      resultingCustomers: currentCustomers,
    };
  }

  // حساب النقدية المستلمة والدين المتولد
  let actualCashReceived = 0;
  let debtAmount = 0;

  if (mode === 'full') {
    actualCashReceived = totalRequired;
    debtAmount = 0;
  } else if (mode === 'partial') {
    actualCashReceived = Math.max(0, Math.min(totalRequired, Number(data.paidCashAmount || 0)));
    debtAmount = Math.max(0, totalRequired - actualCashReceived);
  } else if (mode === 'debt') {
    actualCashReceived = 0;
    debtAmount = totalRequired;
  }

  // 3. التحقق الصارم من ربط الديون بالعميل (الشرط الأول)
  const existingCustomer = data.customerId ? currentCustomers.find((c) => c.id === data.customerId) : null;
  const isCandidateNewValid = Boolean(
    data.newCustomerName &&
    data.newCustomerName.trim().length >= 2 &&
    !['عميل نقدي', 'عميل إيداع محفظة', 'عميل محفظة', 'عميل عام', 'عميل غير مسجل', 'عميل إيداع', 'عميل'].includes(data.newCustomerName.trim())
  );

  if (mode === 'debt' || (mode === 'partial' && debtAmount > 0) || debtAmount > 0) {
    if (!existingCustomer && !isCandidateNewValid) {
      return {
        success: false,
        error: 'لا يمكن حفظ عملية دفع جزئي أو آجل بالكامل لعميل غير مسجل. يرجى اختيار عميل مسجل أو كتابة اسم عميل جديد.',
        resultingAccounts: currentAccounts,
        resultingCustomers: currentCustomers,
      };
    }
  }

  // إذا اجتازت الشروط: تطبيق التعديلات
  currentAccounts = currentAccounts.map((acc) => {
    if (acc.id === data.walletAccountId) {
      return { ...acc, balance: acc.balance - totalWalletDeduction };
    }
    if (acc.id === data.cashAccountId) {
      return { ...acc, balance: acc.balance + actualCashReceived };
    }
    return acc;
  });

  let createdCust: Customer | undefined;
  if (debtAmount > 0) {
    if (existingCustomer) {
      currentCustomers = currentCustomers.map((c) =>
        c.id === existingCustomer.id ? { ...c, balanceDebt: c.balanceDebt + debtAmount } : c
      );
    } else {
      createdCust = {
        id: 'cust_test_' + Date.now(),
        name: data.newCustomerName!.trim(),
        phone: data.customerPhone?.trim() || '01000000000',
        balanceDebt: debtAmount,
        notes: `مديونية تحويل رصيد محفظة مرجع: ${data.referenceNo}`,
      };
      currentCustomers.push(createdCust);
    }
  }

  return {
    success: true,
    resultingAccounts: currentAccounts,
    resultingCustomers: currentCustomers,
    createdCustomer: createdCust,
  };
}

// ======================= RUN SUITE =======================
console.log('================================================================');
console.log('=== EL HELAL STORE: ISOLATED CASH-IN INTEGRITY TEST SUITE ===');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, msg: string) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${msg}`);
  passedTests++;
}

const baseAccounts: Account[] = [
  { id: 'acc_cash', name: 'خزنة الدرج النقدية', type: 'cash', balance: 5000 },
  { id: 'acc_voda', name: 'محفظة فودافون كاش 010', type: 'vodafone_cash', balance: 1000, allowNegativeBalance: false },
  { id: 'acc_insta', name: 'إنستاباي هلال ستور', type: 'instapay', balance: 500, allowNegativeBalance: true },
];

const baseCustomers: Customer[] = [
  { id: 'cust_1', name: 'أحمد محمود', phone: '01011111111', balanceDebt: 200 },
];

// TEST 1: منع الدفع الجزئي لعميل غير مسجل + التحقق من عدم تغير الأرصدة
console.log('--- اختبار 1: دفع جزئي بدون عميل مسجل وبدون تسجيل عميل جديد ---');
{
  const res = simulateExecuteWalletCashIn(baseAccounts, baseCustomers, {
    walletAccountId: 'acc_voda',
    cashAccountId: 'acc_cash',
    amount: 500,
    commission: 10,
    fee: 2,
    referenceNo: 'TEST-001',
    paymentMode: 'partial',
    paidCashAmount: 300, // متبقي دين 210
    // لا يوجد عميل مسجل ولا اسم عميل جديد
  });

  assert(res.success === false, 'تم رفض العملية بنجاح بسبب عدم وجود عميل مسجل');
  assert(res.resultingAccounts[1].balance === 1000, 'رصيد المحفظة لم يتغير وظل 1000 ج.م');
  assert(res.resultingAccounts[0].balance === 5000, 'رصيد الخزنة لم يتغير وظل 5000 ج.م');
  assert(res.resultingCustomers.length === 1, 'لم تتم إضافة أي عميل جديد عشوائي');
  assert(res.resultingCustomers[0].balanceDebt === 200, 'ديون العملاء الحالية لم تتغير إطلاقاً');
}

// TEST 2: منع الدفع الآجل بالكامل (debt) لعميل غير مسجل + التحقق من عدم تغير الأرصدة
console.log('\n--- اختبار 2: دفع آجل بالكامل (دين كامل) لعميل غير مسجل ---');
{
  const res = simulateExecuteWalletCashIn(baseAccounts, baseCustomers, {
    walletAccountId: 'acc_voda',
    cashAccountId: 'acc_cash',
    amount: 300,
    commission: 10,
    fee: 1,
    referenceNo: 'TEST-002',
    paymentMode: 'debt', // دين كامل 310
    // لا يوجد عميل مسجل
  });

  assert(res.success === false, 'تم رفض عملية الدين الآجل بالكامل بنجاح لعدم تسجيل العميل');
  assert(res.resultingAccounts[1].balance === 1000, 'رصيد المحفظة ظل ثابتاً تماماً');
  assert(res.resultingAccounts[0].balance === 5000, 'رصيد الخزنة ظل ثابتاً تماماً');
  assert(res.resultingCustomers[0].balanceDebt === 200, 'ديون العملاء لم تتغير إطلاقاً');
}

// TEST 3: السماح بالدفع الجزئي أو الآجل مع إنشاء عميل جديد وربط الدين به في نفس العملية
console.log('\n--- اختبار 3: دفع جزئي مع تسجيل عميل جديد فوري وربط المديونية به ---');
{
  const res = simulateExecuteWalletCashIn(baseAccounts, baseCustomers, {
    walletAccountId: 'acc_voda',
    cashAccountId: 'acc_cash',
    amount: 400,
    commission: 10,
    fee: 2,
    referenceNo: 'TEST-003',
    paymentMode: 'partial',
    paidCashAmount: 250, // المطلوب 410، استلم 250، الدين 160
    newCustomerName: 'طارق عبد الرازق',
    customerPhone: '01222222222',
  });

  assert(res.success === true, 'تم قبول العملية بنجاح مع إنشاء عميل جديد');
  assert(res.resultingAccounts[1].balance === 1000 - (400 + 2), 'تم خصم المحفظة بدقة: 1000 - 402 = 598 ج.م');
  assert(res.resultingAccounts[0].balance === 5000 + 250, 'تمت إضافة النقدية المستلمة للخزنة: 5000 + 250 = 5250 ج.م');
  assert(res.resultingCustomers.length === 2, 'تم تسجيل العميل الجديد في قاعدة البيانات');
  const created = res.resultingCustomers.find((c) => c.name === 'طارق عبد الرازق');
  assert(Boolean(created), 'تم العثور على العميل الجديد المنشأ');
  assert(created!.balanceDebt === 160, 'تم ربط دين الـ 160 ج.م بالعميل الجديد بنجاح تام');
}

// TEST 4: منع خصم مبلغ يتجاوز الرصيد المتاح إذا كانت المحفظة غير مسموح لها بالسالب
console.log('\n--- اختبار 4: محاولة خصم يتجاوز رصيد المحفظة المتاح (allowNegativeBalance = false) ---');
{
  const res = simulateExecuteWalletCashIn(baseAccounts, baseCustomers, {
    walletAccountId: 'acc_voda', // رصيدها 1000، وممنوع السالب
    cashAccountId: 'acc_cash',
    amount: 1500, // أكبر من 1000
    commission: 20,
    fee: 5,
    referenceNo: 'TEST-004',
    paymentMode: 'full',
  });

  assert(res.success === false, 'تم منع العملية لأن المبلغ 1505 يتجاوز رصيد المحفظة 1000');
  assert(res.resultingAccounts[1].balance === 1000, 'رصيد المحفظة لم ينقص ولم يصبح سالباً');
  assert(res.resultingAccounts[0].balance === 5000, 'رصيد الخزنة لم يتغير');
}

// TEST 5: السماح بالخصم بالسالب فقط إذا كانت المحفظة مسموحاً لها بالسالب صراحة
console.log('\n--- اختبار 5: خصم يتجاوز الرصيد لمحفظة مسموح لها بالسالب صراحة (allowNegativeBalance = true) ---');
{
  const res = simulateExecuteWalletCashIn(baseAccounts, baseCustomers, {
    walletAccountId: 'acc_insta', // رصيدها 500، ومسموح لها بالسالب
    cashAccountId: 'acc_cash',
    amount: 800, // أكبر من 500
    commission: 15,
    fee: 0,
    referenceNo: 'TEST-005',
    paymentMode: 'full',
  });

  assert(res.success === true, 'تم قبول العملية لأن إعدادات المحفظة تسمح بالسالب صراحة');
  assert(res.resultingAccounts[2].balance === 500 - 800, 'رصيد المحفظة أصبح سالباً (-300 ج.م) وفق الإعدادات');
  assert(res.resultingAccounts[0].balance === 5000 + 815, 'تم تحصيل 815 ج.م (المبلغ + العمولة) في الخزنة');
}

console.log('\n================================================================');
console.log(`=== كل الاختبارات اجتازت بنجاح: ${passedTests} من ${totalTests} اختباراً بنسبة 100% ===`);
console.log('================================================================');
