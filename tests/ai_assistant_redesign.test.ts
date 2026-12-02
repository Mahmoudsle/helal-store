import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEgyptianSpeech,
  parseEgyptianNumber,
  processAssistantMessageLocally,
} from '../src/services/aiAssistantEngine.ts';
import { checkAssistantPermission } from '../src/services/aiActions.ts';

const shopContext = {
  accounts: [
    { id: 'acc_cash', name: 'خزنة المحل – نقدية (الدرج)', type: 'cash', balance: 9800 },
    { id: 'acc_voda_cash', name: 'محفظة فودافون كاش (رئيسية)', type: 'vodafone_cash', balance: 7300 },
    { id: 'acc_insta', name: 'محفظة إنستاباي (InstaPay)', type: 'instapay', balance: 4700 },
    { id: 'acc_1793284051426', name: 'اكسس باي', type: 'vodafone_cash', balance: 2900 },
  ],
  products: [
    { id: 'p1', name: 'سماعة بلوتوث', category: 'accessories', sellingPrice: 350, purchaseCost: 200, stockQuantity: 12, minAlertStock: 3 },
    { id: 'p2', name: 'جراب حماية', category: 'accessories', sellingPrice: 150, purchaseCost: 60, stockQuantity: 25, minAlertStock: 5 },
    { id: 'p3', name: 'شاحن سريع', category: 'accessories', sellingPrice: 250, purchaseCost: 140, stockQuantity: 1, minAlertStock: 3 },
  ],
  customers: [
    { id: 'c1', name: 'محمد علي', phone: '01011112222', balanceDebt: 350 },
    { id: 'c2', name: 'متولي الميكانيكي', phone: '01233334444', balanceDebt: 600 },
  ],
  suppliers: [
    { id: 's1', name: 'شركة النور', phone: '01099998888', balanceDue: 2500 },
  ],
  salesInvoices: [
    {
      id: 'inv_1',
      invoiceNumber: 'INV-101',
      date: new Date().toISOString(),
      customerId: 'c1',
      customerName: 'محمد علي',
      items: [{ productId: 'p1', productName: 'سماعة بلوتوث', quantity: 1, unitPrice: 350, costPrice: 200, total: 350 }],
      total: 350,
      paidAmount: 350,
      remainingDebt: 0,
      profit: 150,
      paymentMethod: 'cash',
      isReturned: false,
    },
    {
      id: 'inv_2',
      invoiceNumber: 'INV-102',
      date: new Date().toISOString(),
      customerId: 'c2',
      customerName: 'متولي الميكانيكي',
      items: [{ productId: 'p1', productName: 'سماعة بلوتوث', quantity: 1, unitPrice: 350, costPrice: 200, total: 350 }],
      total: 350,
      paidAmount: 0,
      remainingDebt: 350,
      profit: 150,
      paymentMethod: 'debt',
      isReturned: false,
    },
  ],
  expenses: [
    {
      id: 'exp_1',
      title: 'فاتورة كهرباء',
      amount: 500,
      category: 'electricity',
      accountId: 'acc_cash',
      date: new Date().toISOString(),
      status: 'active',
    },
  ],
  transactions: [],
  maintenanceOrders: [],
};

test('1. Natural sale in Egyptian dialect stages sale with product, cash account, and stock impact', () => {
  const res = processAssistantMessageLocally('النهارده بعت سماعة بلوتوث بـ 350 كاش', {}, shopContext);
  assert.equal(res.detectedIntent, 'sale');
  assert.ok(res.stagedAction);
  assert.equal(res.stagedAction.actionType, 'sale');
  assert.equal(res.stagedAction.payload.total, 350);
  assert.equal(res.stagedAction.payload.paymentMethod, 'cash');
  assert.equal(res.stagedAction.payload.paymentAccountId, 'acc_cash');
  assert.equal(res.stagedAction.impactPreview?.stockDelta?.[0]?.beforeQty, 12);
  assert.equal(res.stagedAction.impactPreview?.stockDelta?.[0]?.afterQty, 11);
});

test('2. Zero guessing on sale without payment method asks user cleanly', () => {
  const res = processAssistantMessageLocally('بعت الموبايل بـ 5000', {}, shopContext);
  assert.equal(res.stagedAction, null);
  assert.ok(res.clarificationQuestion);
  assert.equal(res.clarificationQuestion.field, 'payment_method');
  assert.match(res.reply, /كاش|محفظة|آجل/);
});

test('3. Sale via wallet asks which wallet when multiple wallets exist and binds walletAccountId', () => {
  const step1 = processAssistantMessageLocally('بعت سماعة بلوتوث بـ 350 محفظة', {}, shopContext);
  assert.equal(step1.stagedAction, null);
  assert.equal(step1.clarificationQuestion?.field, 'wallet_select');

  const step2 = processAssistantMessageLocally('إنستاباي', step1.contextState, shopContext);
  assert.ok(step2.stagedAction);
  assert.equal(step2.stagedAction.actionType, 'sale');
  assert.equal(step2.stagedAction.payload.paymentMethod, 'wallet');
  assert.equal(step2.stagedAction.payload.paymentAccountId, 'acc_insta');
});

test('4. Zero guessing on vague bill expense asks for expense category', () => {
  const step1 = processAssistantMessageLocally('دفعت فاتورة 700', {}, shopContext);
  assert.equal(step1.stagedAction, null);
  assert.equal(step1.clarificationQuestion?.field, 'expense_category');

  const step2 = processAssistantMessageLocally('فاتورة كهرباء', step1.contextState, shopContext);
  assert.ok(step2.stagedAction);
  assert.equal(step2.stagedAction.actionType, 'expense');
  assert.equal(step2.stagedAction.payload.amount, 700);
  assert.equal(step2.stagedAction.payload.category, 'electricity');
});

test('5. Conversation context tracks active customer across debt increase and contextual sale', () => {
  const t1 = processAssistantMessageLocally('متولي الميكانيكي عليه 600', {}, shopContext);
  assert.ok(t1.stagedAction);
  assert.equal(t1.contextState.activeCustomer?.name, 'متولي الميكانيكي');

  const t2 = processAssistantMessageLocally('زود عليهم 200', t1.contextState, shopContext);
  assert.ok(t2.stagedAction);
  assert.equal(t2.stagedAction.payload.customerId, 'c2');
  assert.equal(t2.stagedAction.payload.newTotalDebt, 800);

  const t3 = processAssistantMessageLocally('بعتله جراب بـ 150 كاش', t2.contextState, shopContext);
  assert.ok(t3.stagedAction);
  assert.equal(t3.stagedAction.actionType, 'sale');
  assert.equal(t3.stagedAction.payload.customerName, 'متولي الميكانيكي');
  assert.equal(t3.stagedAction.payload.customerId, 'c2');
  assert.equal(t3.stagedAction.payload.total, 150);
});

test('6. Return sale searches first: missing invoice gives clear error, multiple matches offer choices then stage', () => {
  const missing = processAssistantMessageLocally('ارجع فاتورة بـ 5000', {}, shopContext);
  assert.equal(missing.stagedAction, null);
  assert.match(missing.reply, /لم أجد/);

  const multi = processAssistantMessageLocally('عايز أرجع سماعة بلوتوث', {}, shopContext);
  assert.equal(multi.stagedAction, null);
  assert.equal(multi.clarificationQuestion?.field, 'invoice_select');
  assert.ok(multi.clarificationQuestion.options.length >= 2);

  const chosen = processAssistantMessageLocally('فاتورة INV-101', multi.contextState, shopContext);
  assert.ok(chosen.stagedAction);
  assert.equal(chosen.stagedAction.actionType, 'return_sale');
  assert.equal(chosen.stagedAction.payload.invoiceId, 'inv_1');
});

test('7. Search customer, search transactions, and live reports return real figures', () => {
  const custQ = processAssistantMessageLocally('متولي عليه كام؟', {}, shopContext);
  assert.equal(custQ.detectedIntent, 'search_customer');
  assert.match(custQ.reply, /600/);

  const txQ = processAssistantMessageLocally('فواتير النهارده', {}, shopContext);
  assert.equal(txQ.detectedIntent, 'search_transactions');
  assert.ok((txQ.searchResults || []).length >= 2);

  const salesQ = processAssistantMessageLocally('مبيعات النهارده كام؟', {}, shopContext);
  assert.equal(salesQ.detectedIntent, 'report_sales_today');
  assert.equal(salesQ.reportData?.todaySalesTotal, 700);
});

test('8. Modify sale and cancel expense stage with requiresReason and before/after snapshots', () => {
  const editSale = processAssistantMessageLocally('عدل فاتورة INV-101 خلي السعر 300 عشان خصم', {}, shopContext);
  assert.ok(editSale.stagedAction);
  assert.equal(editSale.stagedAction.actionType, 'update_sale');
  assert.equal(editSale.stagedAction.requiresReason, true);
  assert.equal(editSale.stagedAction.impactPreview?.beforeSnapshot?.total, 350);
  assert.equal(editSale.stagedAction.impactPreview?.afterSnapshot?.total, 300);

  const cancelExp = processAssistantMessageLocally('الغي مصروف الكهرباء 500 عشان غلط', {}, shopContext);
  assert.ok(cancelExp.stagedAction);
  assert.equal(cancelExp.stagedAction.actionType, 'cancel_transaction');
  assert.equal(cancelExp.stagedAction.requiresReason, true);
  assert.equal(cancelExp.stagedAction.payload.targetId, 'exp_1');
});

test('9. Permission enforcement blocks restricted cashier from profits, edits, and stock adjustments', () => {
  const cashierUser = {
    id: 'u_cashier',
    name: 'كاشير 1',
    role: 'cashier' as const,
    permissions: {
      create_sale: true,
      view_sales: true,
      view_profits: false,
      canViewProfits: false,
      edit_sale: false,
      cancel_sale: false,
      edit_inventory: false,
      canDoAdjustments: false,
      view_treasury: false,
    },
  };

  const profitRes = processAssistantMessageLocally('أنا كسبت كام الأسبوع ده؟', {}, { ...shopContext, currentUser: cashierUser });
  assert.equal(profitRes.detectedIntent, 'permission_denied');
  assert.equal(profitRes.reportData, undefined);

  const editRes = processAssistantMessageLocally('عدل فاتورة INV-101 خلي السعر 300', {}, { ...shopContext, currentUser: cashierUser });
  assert.equal(editRes.detectedIntent, 'permission_denied');
  assert.equal(editRes.stagedAction, null);

  const saleRes = processAssistantMessageLocally('بعت سماعة بلوتوث بـ 350 كاش', {}, { ...shopContext, currentUser: cashierUser });
  assert.ok(saleRes.stagedAction);
  assert.equal(saleRes.stagedAction.actionType, 'sale');

  assert.equal(checkAssistantPermission(cashierUser, 'adjust_stock').allowed, false);
});

test('10. Speech normalization & ambiguous number guard prevent bad voice parsing', () => {
  assert.equal(normalizeEgyptianSpeech('سحب 500 فودافون كش'), 'سحب 500 فودافون كاش');
  assert.equal(parseEgyptianNumber('تلت ميه جنيه'), 300);
  assert.equal(parseEgyptianNumber('ست ميه'), 600);

  const unclear = processAssistantMessageLocally('بعت سماعة بـ ??', {}, shopContext);
  assert.equal(unclear.stagedAction, null);
  assert.equal(unclear.detectedIntent, 'clarification');
});
