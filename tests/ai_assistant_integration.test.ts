import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = 'http://localhost:3000/api/ai/chat-assistant';

const mockShopContext = {
  accounts: [
    { id: 'acc_cash', name: 'خزنة المحل – نقدية (الدرج)', type: 'cash', balance: 9800 },
    { id: 'acc_voda_cash', name: 'محفظة فودافون كاش (رئيسية)', type: 'vodafone_cash', balance: 7300 },
    { id: 'acc_insta', name: 'محفظة إنستاباي (InstaPay)', type: 'instapay', balance: 4700 },
    { id: 'acc_1793284051426', name: 'اكسس باي', type: 'vodafone_cash', balance: 2900 },
    { id: 'acc_15816e1d-79e2-4f7b-a659-2089cba8f980', name: 'زوكش كاش', type: 'vodafone_cash', balance: 1980 },
  ],
  customers: [
    { id: 'c1', name: 'محمد علي', phone: '01011112222', balanceDebt: 350 },
  ],
};

test('1. Customer with name, debt, and phone in one prompt extracts 550 (not 1024) and phone', async () => {
  const prompt = 'ضيف عميل اسمه أحمد ومديونية 550 جنيه ورقم تليفون 01012345678';
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, shopContext: mockShopContext }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.detectedIntent, 'add_customer');
  assert.ok(data.stagedAction, 'stagedAction should be prepared');
  assert.equal(data.stagedAction.actionType, 'add_customer');
  assert.equal(data.stagedAction.payload.name, 'أحمد');
  assert.equal(data.stagedAction.payload.initialDebt, 550, 'Debt must be 550, not 1024');
  assert.equal(data.stagedAction.payload.phone, '01012345678');
});

test('2. Compound name without debt starts interactive multi-turn session', async () => {
  const prompt = 'ضيف عميل اسمه عم بشير';
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, shopContext: mockShopContext }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.detectedIntent, 'add_customer');
  assert.equal(data.stagedAction, null, 'Should not stage action until data is complete');
  assert.ok(data.conversationSession, 'Conversation session must be established');
  assert.equal(data.conversationSession.intent, 'add_customer');
  assert.equal(data.conversationSession.step, 'ask_debt');
  assert.equal(data.conversationSession.data.name, 'عم بشير');
  assert.match(data.responseText, /مديونية/);
});

test('3. Multi-turn step 2: User provides debt -> asks for optional phone', async () => {
  const session = {
    intent: 'add_customer',
    step: 'ask_debt',
    data: { name: 'عم بشير', phone: '' },
  };

  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'عليه 500 جنيه',
      shopContext: mockShopContext,
      conversationSession: session,
    }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.stagedAction, null);
  assert.ok(data.conversationSession);
  assert.equal(data.conversationSession.step, 'ask_phone');
  assert.equal(data.conversationSession.data.initialDebt, 500);
  assert.match(data.responseText, /هاتف|تليفون/);
});

test('4. Multi-turn step 3: User provides phone -> stages complete action', async () => {
  const session = {
    intent: 'add_customer',
    step: 'ask_phone',
    data: { name: 'عم بشير', initialDebt: 500, phone: '' },
  };

  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: '01012345678',
      shopContext: mockShopContext,
      conversationSession: session,
    }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.conversationSession, null, 'Session should be completed');
  assert.ok(data.stagedAction, 'Action must be staged');
  assert.equal(data.stagedAction.payload.name, 'عم بشير');
  assert.equal(data.stagedAction.payload.initialDebt, 500);
  assert.equal(data.stagedAction.payload.phone, '01012345678');
});

test('5. Dynamic wallet matching: "سحب 1000 جنيه من محفظة أكسز" matches "اكسس باي" (acc_1793284051426)', async () => {
  const prompt = 'سحب 1000 جنيه من محفظة أكسز وعمولة 10 جنيه';
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, shopContext: mockShopContext }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.detectedIntent, 'wallet_cash_out');
  assert.ok(data.stagedAction);
  assert.equal(data.stagedAction.payload.walletAccountId, 'acc_1793284051426', 'Must match Access Pay, NOT Vodafone Cash');
  assert.equal(data.stagedAction.payload.amount, 1000);
  assert.equal(data.stagedAction.payload.commission, 10);
});

test('6. Unspecified wallet when multiple wallets exist asks user to choose', async () => {
  const prompt = 'سحب 1000 جنيه';
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, shopContext: mockShopContext }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.stagedAction, null, 'Should not arbitrarily pick Vodafone');
  assert.ok(data.conversationSession);
  assert.equal(data.conversationSession.step, 'ask_wallet');
  assert.match(data.responseText, /محفظة/);
});

test('7. Maintenance multi-turn: "ضيف جهاز أوبو في الصيانة" asks for customer and defect without dummy data', async () => {
  const prompt = 'ضيف جهاز أوبو في الصيانة';
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, shopContext: mockShopContext }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.detectedIntent, 'maintenance');
  assert.equal(data.stagedAction, null, 'Must NOT hallucinate dummy customer name or defect');
  assert.ok(data.conversationSession);
  assert.equal(data.conversationSession.step, 'ask_customer_and_defect');
  assert.match(data.responseText, /العميل/);
});

test('8. Maintenance multi-turn step 2: User answers with customer and defect -> stages action', async () => {
  const session = {
    intent: 'maintenance',
    step: 'ask_customer_and_defect',
    data: { brand: 'Oppo (أوبو)' },
  };

  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'للعميل محمود والعطل شاشة مكسورة',
      shopContext: mockShopContext,
      conversationSession: session,
    }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.conversationSession, null);
  assert.ok(data.stagedAction);
  assert.equal(data.stagedAction.actionType, 'maintenance');
  assert.ok(data.stagedAction.payload.customerName.includes('محمود'));
  assert.ok(data.stagedAction.payload.reportedDefect.includes('شاشة'));
});

test('9. Amount correction updates active session: "لا، خلي المبلغ 700 بدل 600"', async () => {
  const session = {
    intent: 'add_customer',
    step: 'ask_phone',
    data: { name: 'عم بشير', initialDebt: 600 },
  };

  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'لا، خلي المبلغ 700 بدل 600',
      shopContext: mockShopContext,
      conversationSession: session,
    }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.conversationSession);
  assert.equal(data.conversationSession.data.initialDebt, 700, 'Must adopt corrected 700 amount');
  assert.match(data.responseText, /700/);
});

test('10. Cancellation cancels active command without modifying records', async () => {
  const session = {
    intent: 'add_customer',
    step: 'ask_phone',
    data: { name: 'عم بشير', initialDebt: 700 },
  };

  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'إلغاء الأمر',
      shopContext: mockShopContext,
      conversationSession: session,
    }),
  });

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.conversationSession, null);
  assert.equal(data.stagedAction, null);
  assert.match(data.responseText, /إلغاء/);
});
