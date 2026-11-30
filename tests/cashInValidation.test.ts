/**
 * Automated Isolated Unit Tests for Cash In (إيداع كاش) Validation Rules
 * 
 * Rules tested:
 * 1. منع حفظ أي عملية دفع جزئي أو آجل بالكامل إذا كان العميل غير مسجل، مع السماح بإنشاء عميل جديد وربط الدين به في نفس العملية.
 * 2. منع خصم مبلغ يتجاوز الرصيد المتاح بالمحفظة، إلا إذا كانت هذه المحفظة مسموحًا لها بالسالب بشكل صريح في إعداداتها.
 * 3. التأكد من عدم حدوث أي تغيير في الأرصدة أو الديون عند رفض العملية.
 */

import { Account, Customer, Transaction } from '../src/types';

// Standalone implementation matching StoreContext executeWalletCashIn pure logic
function simulateWalletCashIn(
  state: {
    accounts: Account[];
    customers: Customer[];
    transactions: Transaction[];
  },
  data: {
    walletAccountId: string;
    cashAccountId: string;
    amount: number;
    commission: number;
    fee: number;
    referenceNo: string;
    customerName?: string;
    customerPhone?: string;
    customerId?: string;
    paymentMode?: 'full' | 'partial' | 'debt';
    paidCashAmount?: number;
    newCustomerName?: string;
    notes?: string;
  }
): { success: boolean; error?: string } {
  const amt = Number(data.amount);
  const comm = Number(data.commission);
  const fee = Number(data.fee);
  const totalRequired = amt + comm;
  const mode = data.paymentMode || 'full';

  // 1. التحقق من المبلغ الأساسي
  if (amt <= 0 || isNaN(amt)) {
    return { success: false, error: 'مبلغ التحويل يجب أن يكون أكبر من الصفر.' };
  }

  // 2. التحقق من المحفظة وقاعدة الرصيد السالب (الشرط الثاني)
  const walletAccount = state.accounts.find((a) => a.id === data.walletAccountId);
  if (!walletAccount) {
    return { success: false, error: 'المحفظة المحول منها غير موجودة في النظام.' };
  }

  const totalWalletDeduction = amt + fee;
  // المحافظ المسموح لها بالسالب: فقط إذا كانت بخاصية allowNegativeBalance صريحة في إعداداتها
  const allowsNegative = walletAccount.allowNegativeBalance === true;

  if (!allowsNegative && walletAccount.balance < totalWalletDeduction) {
    return {
      success: false,
      error: `رصيد المحفظة «${walletAccount.name}» الحالي (${walletAccount.balance} ج.م) غير كافٍ لتنفيذ التحويل (${totalWalletDeduction} ج.م شاملة الرسوم)، وهذه المحفظة غير مسموح لها بالرصيد السالب في إعداداتها.`,
    };
  }

  // حساب النقدية المستلمة والدين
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

  // 3. التحقق من ربط الديون بالعميل (الشرط الأول)
  const existingCustomer = data.customerId ? state.customers.find((c) => c.id === data.customerId) : null;
  const isCandidateNewValid = Boolean(
    data.newCustomerName &&
    data.newCustomerName.trim().length >= 2 &&
    !['عميل نقدي', 'عميل إيداع محفظة', 'عميل محفظة', 'عميل عام', 'عميل غير مسجل', 'عميل إيداع', 'عميل'].includes(data.newCustomerName.trim())
  );

  if (mode === 'debt' || (mode === 'partial' && debtAmount > 0) || debtAmount > 0) {
    if (!existingCustomer && !isCandidateNewValid) {
      return {
        success: false,
        error: 'لا يمكن حفظ عملية دفع جزئي أو آجل بالكامل لعميل غير مسجل. يرجى اختيار عميل مسجل من القائمة أو تفعيل تسجيل عميل جديد وكتابة اسمه لربط المديونية به.',
      };
    }
  }

  // تطبيق التأثير المحاسبي فقط في حالة اجتياز كافة الشروط
  state.accounts = state.accounts.map((acc) => {
    if (acc.id === data.walletAccountId) {
      return { ...acc, balance: acc.balance - totalWalletDeduction };
    }
    if (acc.id === data.cashAccountId) {
      return { ...acc, balance: acc.balance + actualCashReceived };
    }
    return acc;
  });

  let targetCustomerId = existingCustomer ? existingCustomer.id : undefined;
  let targetCustomerName = (
    (existingCustomer ? existingCustomer.name : (data.newCustomerName || data.customerName)) ||
    'عميل إيداع محفظة'
  ).trim();

  if (debtAmount > 0) {
    if (existingCustomer) {
      targetCustomerId = existingCustomer.id;
      targetCustomerName = existingCustomer.name;
      state.customers = state.customers.map((c) =>
        c.id === existingCustomer.id ? { ...c, balanceDebt: c.balanceDebt + debtAmount } : c
      );
    } else {
      const newCust: Customer = {
        id: 'cust_' + Date.now(),
        name: (data.newCustomerName || targetCustomerName).trim(),
        phone: data.customerPhone?.trim() || 'غير مسجل',
        balanceDebt: debtAmount,
        initialDebtCategory: 'wallet_transfer',
        notes: `مديونية تحويل رصيد محفظة مرجع: ${data.referenceNo}`,
        createdAt: new Date().toISOString(),
      };
      targetCustomerId = newCust.id;
      targetCustomerName = newCust.name;
      state.customers = [newCust, ...state.customers];
    }
  }

  const tx: Transaction = {
    id: 'tx_' + Date.now(),
    date: new Date().toISOString(),
    type: 'cash_in',
    accountId: data.walletAccountId,
    toAccountId: data.cashAccountId,
    amount: amt,
    commission: comm,
    fee,
    netProfit: comm - fee,
    referenceNo: data.referenceNo,
    customerId: targetCustomerId,
    customerName: targetCustomerName,
    notes: 'إيداع محفظة',
    userId: 'test_user',
    userName: 'Tester',
    createdAt: new Date().toISOString(),
    status: 'completed',
  };
  state.transactions = [tx, ...state.transactions];

  return { success: true };
}

// ==========================================
// Test Suite Execution
// ==========================================
let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, testName: string, details?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    console.error(`  ❌ [FAIL] ${testName}`);
    if (details) console.error(`     Details: ${details}`);
    throw new Error(`Test failed: ${testName}`);
  }
}

function runTests() {
  console.log('===============================================================');
  console.log('🧪 بدء الاختبارات الآلية المعزولة لشاشة إيداع كاش (Cash In)');
  console.log('===============================================================\n');

  // Initial fixture helper
  const createInitialState = () => ({
    accounts: [
      {
        id: 'acc_cash',
        name: 'خزنة المحل النقدية',
        type: 'cash' as const,
        balance: 10000,
        initialBalance: 10000,
      },
      {
        id: 'acc_voda_normal',
        name: 'فودافون كاش (لا تسمح بالسالب)',
        type: 'vodafone_cash' as const,
        balance: 1000,
        initialBalance: 1000,
        allowNegativeBalance: false,
      },
      {
        id: 'acc_voda_allowed_negative',
        name: 'فودافون كاش (تسمح بالسالب صراحة)',
        type: 'vodafone_cash' as const,
        balance: 1000,
        initialBalance: 1000,
        allowNegativeBalance: true,
      },
    ],
    customers: [
      {
        id: 'cust_01',
        name: 'محمود هلال',
        phone: '01011112222',
        balanceDebt: 200,
        createdAt: '2026-01-01',
      },
    ],
    transactions: [] as Transaction[],
  });

  // -------------------------------------------------------------
  // مجموعة الاختبارات الأولى: شرط 1 (منع الدفع الجزئي أو الآجل لعميل غير مسجل)
  // -------------------------------------------------------------
  console.log('📋 المجموعة 1: فحص شرط منع الدفع الجزئي/الآجل لعميل غير مسجل:');

  // Test 1.1: محاولة دفع آجل بالكامل لعميل غير مسجل (مع اسم نائب/افتراضي)
  {
    const state = createInitialState();
    const snapAccounts = JSON.stringify(state.accounts);
    const snapCustomers = JSON.stringify(state.customers);
    const snapTxCount = state.transactions.length;

    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_normal',
      cashAccountId: 'acc_cash',
      amount: 500,
      commission: 10,
      fee: 0,
      referenceNo: 'TEST-001',
      customerName: 'عميل نقدي',
      paymentMode: 'debt',
    });

    assert(res.success === false, 'رفض الدفع الآجل بالكامل عند عدم وجود عميل مسجل');
    assert(
      JSON.stringify(state.accounts) === snapAccounts,
      'تأكيد عدم حدوث أي تغيير في أرصدة الخزنة أو المحفظة عند الرفض'
    );
    assert(
      JSON.stringify(state.customers) === snapCustomers,
      'تأكيد عدم حدوث أي تغيير في ديون أو قائمة العملاء عند الرفض'
    );
    assert(state.transactions.length === snapTxCount, 'تأكيد عدم تسجيل أي حركة مالية في المعاملات عند الرفض');
  }

  // Test 1.2: محاولة دفع جزئي لعميل غير مسجل
  {
    const state = createInitialState();
    const snapAccounts = JSON.stringify(state.accounts);
    const snapCustomers = JSON.stringify(state.customers);

    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_normal',
      cashAccountId: 'acc_cash',
      amount: 400,
      commission: 10,
      fee: 0,
      referenceNo: 'TEST-002',
      customerName: 'عميل غير مسجل',
      paymentMode: 'partial',
      paidCashAmount: 200, // المطلوب 410، دفع 200، الباقي 210 دين
    });

    assert(res.success === false, 'رفض الدفع الجزئي لعميل غير مسجل عند تولد دين');
    assert(
      JSON.stringify(state.accounts) === snapAccounts,
      'تأكيد ثبات أرصدة الحسابات تماماً بعد رفض الدفع الجزئي'
    );
    assert(
      JSON.stringify(state.customers) === snapCustomers,
      'تأكيد ثبات قائمة وديون العملاء تماماً بعد رفض الدفع الجزئي'
    );
  }

  // Test 1.3: السماح بالدفع الجزئي أو الآجل مع إنشاء عميل جديد في نفس العملية
  {
    const state = createInitialState();
    const prevCashBalance = state.accounts.find((a) => a.id === 'acc_cash')!.balance;
    const prevWalletBalance = state.accounts.find((a) => a.id === 'acc_voda_normal')!.balance;

    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_normal',
      cashAccountId: 'acc_cash',
      amount: 300,
      commission: 15,
      fee: 0,
      referenceNo: 'TEST-003',
      paymentMode: 'partial',
      paidCashAmount: 100, // المطلوب 315، استلم 100، متبقي 215 دين
      newCustomerName: 'إبراهيم السيد علي',
      customerPhone: '01099887766',
    });

    assert(res.success === true, 'قبول العملية عند إنشاء عميل جديد في نفس العملية');
    const newCust = state.customers.find((c) => c.name === 'إبراهيم السيد علي');
    assert(Boolean(newCust), 'إنشاء سجل العميل الجديد وإضافته لقائمة العملاء');
    assert(newCust?.balanceDebt === 215, 'ربط المديونية الصحيحة (215 ج.م) بحساب العميل الجديد');
    assert(
      state.accounts.find((a) => a.id === 'acc_voda_normal')!.balance === prevWalletBalance - 300,
      'خصم الرصيد المحول (300 ج.م) من المحفظة بدقة'
    );
    assert(
      state.accounts.find((a) => a.id === 'acc_cash')!.balance === prevCashBalance + 100,
      'إيداع النقدية المستلمة فعلياً (100 ج.م) في الخزنة النقدية بدقة'
    );
  }

  // Test 1.4: السماح بالدفع الآجل لعميل مسجل بالفعل وزيادة مديونيته
  {
    const state = createInitialState();
    const existingCust = state.customers.find((c) => c.id === 'cust_01')!;
    const initialCustDebt = existingCust.balanceDebt; // 200

    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_normal',
      cashAccountId: 'acc_cash',
      amount: 200,
      commission: 10,
      fee: 0,
      referenceNo: 'TEST-004',
      customerId: 'cust_01',
      paymentMode: 'debt', // كامل المبلغ 210 آجل
    });

    assert(res.success === true, 'قبول العملية الآجلة بالكامل لعميل مسجل مسبقاً');
    const updatedCust = state.customers.find((c) => c.id === 'cust_01')!;
    assert(
      updatedCust.balanceDebt === initialCustDebt + 210,
      `زيادة دين العميل بدقة من ${initialCustDebt} إلى ${initialCustDebt + 210} ج.م`
    );
  }

  console.log('\n-------------------------------------------------------------');
  // -------------------------------------------------------------
  // مجموعة الاختبارات الثانية: شرط 2 (منع الخصم الذي يتجاوز الرصيد إلا إذا مسموح بالسالب)
  // -------------------------------------------------------------
  console.log('📋 المجموعة 2: فحص شرط رصيد المحفظة والسماح بالرصيد السالب:');

  // Test 2.1: محفظة لا تسمح بالسالب، والمبلغ المطلوب يتجاوز الرصيد المتاح
  {
    const state = createInitialState();
    const wallet = state.accounts.find((a) => a.id === 'acc_voda_normal')!;
    assert(wallet.balance === 1000, 'الرصيد المتاح للمحفظة هو 1000 ج.م');
    assert(wallet.allowNegativeBalance === false, 'المحفظة لا تسمح بالرصيد السالب');

    const snapAccounts = JSON.stringify(state.accounts);
    const snapCustomers = JSON.stringify(state.customers);
    const snapTxCount = state.transactions.length;

    // محاولة تحويل 1200 ج.م ورسوم 5 ج.م (الإجمالي المطلوب خصمه 1205 ج.م > 1000 ج.م)
    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_normal',
      cashAccountId: 'acc_cash',
      amount: 1200,
      commission: 20,
      fee: 5,
      referenceNo: 'TEST-005',
      paymentMode: 'full',
    });

    assert(res.success === false, 'منع العملية لعدم كفاية الرصيد وعدم السماح بالسالب');
    assert(
      Boolean(res.error && res.error.includes('غير كافٍ')),
      'ظهور رسالة خطأ واضحة تفيد بعدم كفاية الرصيد وعدم السماح بالسالب'
    );
    assert(
      JSON.stringify(state.accounts) === snapAccounts,
      'تأكيد عدم حدوث أي تغيير في أرصدة المحفظة أو الخزنة إثر الرفض'
    );
    assert(
      JSON.stringify(state.customers) === snapCustomers,
      'تأكيد عدم حدوث أي تغيير في ديون العملاء إثر الرفض'
    );
    assert(state.transactions.length === snapTxCount, 'تأكيد عدم إنشاء أي معاملة في السجلات إثر الرفض');
  }

  // Test 2.2: محفظة مسموح لها بالسالب صراحة في إعداداتها (allowNegativeBalance: true)
  {
    const state = createInitialState();
    const wallet = state.accounts.find((a) => a.id === 'acc_voda_allowed_negative')!;
    assert(wallet.balance === 1000, 'الرصيد المتاح للمحفظة هو 1000 ج.م');
    assert(wallet.allowNegativeBalance === true, 'المحفظة مسموح لها بالرصيد السالب صراحة');

    // تحويل 1500 ج.م ورسوم 10 ج.م (الإجمالي المخصوم 1510 ج.م > 1000 ج.م)
    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_allowed_negative',
      cashAccountId: 'acc_cash',
      amount: 1500,
      commission: 25,
      fee: 10,
      referenceNo: 'TEST-006',
      paymentMode: 'full',
    });

    assert(res.success === true, 'السماح بالعملية لأن المحفظة مسموح لها بالسالب صراحة في إعداداتها');
    const updatedWallet = state.accounts.find((a) => a.id === 'acc_voda_allowed_negative')!;
    assert(
      updatedWallet.balance === 1000 - 1510, // -510
      `تحول رصيد المحفظة إلى السالب بدقة (${updatedWallet.balance} ج.م)`
    );
  }

  // Test 2.3: فحص التحويل بقيمة تساوي الرصيد المتاح بالضبط في محفظة عادية
  {
    const state = createInitialState();
    // الرصيد 1000، تحويل 990 ورسوم 10 (الإجمالي 1000)
    const res = simulateWalletCashIn(state, {
      walletAccountId: 'acc_voda_normal',
      cashAccountId: 'acc_cash',
      amount: 990,
      commission: 20,
      fee: 10,
      referenceNo: 'TEST-007',
      paymentMode: 'full',
    });

    assert(res.success === true, 'السماح بالتحويل عندما يساوي الإجمالي رصيد المحفظة بالضبط');
    assert(
      state.accounts.find((a) => a.id === 'acc_voda_normal')!.balance === 0,
      'أصبح رصيد المحفظة 0 ج.م دون أن ينزل للسالب'
    );
  }

  console.log('\n===============================================================');
  console.log(`🎉 ملخص نتائج الاختبارات: ${passedTests} من أصل ${totalTests} اختبار نجحوا بنسبة 100%!`);
  console.log('===============================================================\n');
}

runTests();
