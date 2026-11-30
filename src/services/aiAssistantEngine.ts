/**
 * AI Assistant Engine for EL HELAL STORE (الهلال ستور)
 * High-precision Egyptian Arabic NLU, Context Memory, Zero-Guessing Clarification System,
 * and Audited Action Staging.
 */

export interface AssistantContextState {
  intent?: string;
  step?: string;
  data?: Record<string, any>;
  activeCustomer?: {
    id?: string;
    name: string;
    balanceDebt?: number;
  } | null;
  activeSupplier?: {
    id?: string;
    name: string;
    balanceDue?: number;
  } | null;
  activeProduct?: {
    id?: string;
    name: string;
    sellingPrice?: number;
    stockQuantity?: number;
  } | null;
  lastActionType?: string;
  lastAmount?: number;
  pendingClarification?: {
    intent: string;
    missingField: 'payment_method' | 'expense_category' | 'customer_name' | 'amount' | 'product_name' | 'invoice_select' | 'wallet_select';
    question: string;
    options?: string[];
    partialData: Record<string, any>;
  } | null;
}

export interface ClarificationQuestion {
  id: string;
  field: string;
  text: string;
  options: string[];
}

export interface AIStagedAction {
  id?: string;
  actionType:
    | 'sale'
    | 'purchase'
    | 'expense'
    | 'wallet_cash_out'
    | 'wallet_cash_in'
    | 'fawry_transfer'
    | 'fawry_recharge'
    | 'yellow_card_atm'
    | 'debt_collection'
    | 'debt_payment'
    | 'add_customer'
    | 'add_customer_debt'
    | 'record_debt'
    | 'add_supplier'
    | 'maintenance'
    | 'return_sale'
    | 'adjust_stock'
    | 'cancel_transaction';
  summary: string;
  payload: Record<string, any>;
  requiresReview: boolean;
  confidenceScore: number;
}

export interface AssistantEngineResult {
  reply: string;
  transcription: string;
  detectedIntent: string;
  stagedAction: AIStagedAction | null;
  contextState: AssistantContextState;
  conversationSession?: any | null;
  clarificationQuestion: ClarificationQuestion | null;
  reportData?: Record<string, any> | null;
  isSimulated: boolean;
}

export interface ShopLiveContext {
  accounts?: any[];
  products?: any[];
  customers?: any[];
  suppliers?: any[];
  salesInvoices?: any[];
  purchaseInvoices?: any[];
  expenses?: any[];
  transactions?: any[];
  maintenanceOrders?: any[];
  dailyClosings?: any[];
}

// ==========================================
// 1. Egyptian Dialect & Spoken Number Parser
// ==========================================
export function parseEgyptianNumber(text: string): number | null {
  if (!text) return null;
  const clean = text.trim();

  // Strip Egyptian phone numbers so they are never misparsed as amounts
  const cleanWithoutPhones = clean
    .replace(/(?:\+?20|0)?1[0125]\d{8}/g, ' ')
    .replace(/\b01\d{9}\b/g, ' ');

  // 1. Explicit correction: e.g. "خليه 700 بدل 600"
  const corrMatch = cleanWithoutPhones.match(
    /(?:خليه|خلّيه|خلي|خلّي|اعمله)\s+(?:المبلغ\s+)?(\d+(?:\.\d+)?)(?:\s+بدل\s+(\d+(?:\.\d+)?))?/i
  );
  if (corrMatch) {
    return parseFloat(corrMatch[1]);
  }

  // 2. Incremental phrasing: e.g. "زود 200", "زود عليهم 200", "ضيف 150", "حط 300"
  const incMatch = cleanWithoutPhones.match(
    /(?:زود|زوّد|ضيف|إضافة|اضف|حط|عليهم|فوقهم)\s+(?:عليهم\s+)?(\d+(?:\.\d+)?)/i
  );
  if (incMatch) {
    return parseFloat(incMatch[1]);
  }

  // 3. Keyword-anchored amount: e.g. "مديونية 550", "عليه 600", "بـ 350", "بمبلغ 300"
  const kwMatch = cleanWithoutPhones.match(
    /(?:و?مديونية|و?مديونيه|و?عليه|و?له|و?دين|و?مبلغ|و?بمبلغ|و?بقيمة|و?بقيمه|و?سحب|و?ايداع|و?إيداع|بـ|ب)\s*:?\s*(\d+(?:\.\d+)?)/i
  );
  if (kwMatch) {
    return parseFloat(kwMatch[1]);
  }

  // 4. Amount followed by currency: e.g. "550 جنيه", "1000 ج.م"
  const currMatch = cleanWithoutPhones.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|ج\.م|ج\b)/i);
  if (currMatch) {
    return parseFloat(currMatch[1]);
  }

  // 5. Common Egyptian spoken slang & numeric terms
  if (/(?:^|\s)(?:أرنب|ارنب|مليون)(?:$|\s|[،.!?])/i.test(cleanWithoutPhones)) return 1000000;
  if (/نص أرنب|نصف ارنب|خمسمية ألف|خمسمائة ألف/i.test(cleanWithoutPhones)) return 500000;
  if (/عشر بواكي|عشرة بواكي|عشرتلاف|عشرة آلاف|عشرة الاف/i.test(cleanWithoutPhones)) return 10000;
  if (/خمس بواكي|خمسة بواكي|خمس تلاف|خمسة آلاف|خمسة الاف/i.test(cleanWithoutPhones)) return 5000;
  if (/أربعة آلاف|اربعة الاف|أربع تلاف|أربع بواكي|اربع بواكي/i.test(cleanWithoutPhones)) return 4000;
  if (/تلات بواكي|تلات تلاف|تلاتة آلاف|ثلاثة آلاف/i.test(cleanWithoutPhones)) return 3000;
  if (/ألفين ونص|الفين ونص|باكوين ونص|اتنين باكو ونص/i.test(cleanWithoutPhones)) return 2500;
  if (/ألفين|الفين|اتنين باكو|باكويين|باكوين/i.test(cleanWithoutPhones)) return 2000;
  if (/ألف وخمسمية|الف وخمسمية|باكو وخمسمية|باكو ونص|الف ونص/i.test(cleanWithoutPhones)) return 1500;
  if (/ألف وربع|الف وربع|باكو وربع/i.test(cleanWithoutPhones)) return 1250;
  if (/ألف وميتين|الف وميتين/i.test(cleanWithoutPhones)) return 1200;
  if (/ألف ومية|الف ومية/i.test(cleanWithoutPhones)) return 1100;
  if (/نص باكو|نصف باكو/i.test(cleanWithoutPhones)) return 500;
  if (/ربع باكو/i.test(cleanWithoutPhones)) return 250;
  if (/(?:^|\s)(?:ألف|الف|باكو)(?:$|\s|[،.!?])/i.test(cleanWithoutPhones)) return 1000;
  if (/تمنمية|ثمانمائة/i.test(cleanWithoutPhones)) return 800;
  if (/سبعمية|سبعمائة/i.test(cleanWithoutPhones)) return 700;
  if (/ستمية|ستمائة/i.test(cleanWithoutPhones)) return 600;
  if (/خمسمية وخمسين|خمسمائة وخمسين/i.test(cleanWithoutPhones)) return 550;
  if (/خمسمية|خمسمائة/i.test(cleanWithoutPhones)) return 500;
  if (/ربعمية|أربعمائة|اربعمائة/i.test(cleanWithoutPhones)) return 400;
  if (/تلتمية|ثلاثمائة|تلت مية/i.test(cleanWithoutPhones)) return 300;
  if (/ميتين وخمسين/i.test(cleanWithoutPhones)) return 250;
  if (/ميتين|مائتين/i.test(cleanWithoutPhones)) return 200;
  if (/مية وخمسين|مائة وخمسين/i.test(cleanWithoutPhones)) return 150;
  if (/مية|مائة/i.test(cleanWithoutPhones)) return 100;
  if (/تسعين/i.test(cleanWithoutPhones)) return 90;
  if (/تمانين|ثمانين/i.test(cleanWithoutPhones)) return 80;
  if (/سبعين/i.test(cleanWithoutPhones)) return 70;
  if (/ستين/i.test(cleanWithoutPhones)) return 60;
  if (/خمسين/i.test(cleanWithoutPhones)) return 50;
  if (/أربعين|اربعين/i.test(cleanWithoutPhones)) return 40;
  if (/تلاتين|ثلاثين/i.test(cleanWithoutPhones)) return 30;
  if (/عشرين/i.test(cleanWithoutPhones)) return 20;
  if (/خمستاشر/i.test(cleanWithoutPhones)) return 15;
  if (/عشرة|عشره/i.test(cleanWithoutPhones)) return 10;
  if (/خمسة|خمسه/i.test(cleanWithoutPhones)) return 5;

  // 6. Direct digits
  const directDigits = cleanWithoutPhones.match(/(\d+(?:\.\d+)?)/);
  if (directDigits) {
    return parseFloat(directDigits[1]);
  }

  return null;
}

// ==========================================
// 2. Matching Helpers
// ==========================================
export function normalizeArabic(text: string): string {
  if (!text) return '';
  return text
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْ]/g, '') // remove tashkeel
    .replace(/\s+/g, ' ');
}

export function findMatchingCustomer(query: string, customers: any[] = []): any | null {
  if (!query || !customers.length) return null;
  const normQuery = normalizeArabic(query);

  // Exact match
  const exact = customers.find((c) => normalizeArabic(c.name) === normQuery);
  if (exact) return exact;

  // Phone match
  const phoneMatch = query.match(/(01[0125]\d{8})/);
  if (phoneMatch) {
    const byPhone = customers.find((c) => c.phone && c.phone.includes(phoneMatch[1]));
    if (byPhone) return byPhone;
  }

  // Name inclusion
  const found = customers.find((c) => {
    const cNorm = normalizeArabic(c.name);
    return normQuery.includes(cNorm) || cNorm.includes(normQuery);
  });
  return found || null;
}

export function findMatchingProduct(query: string, products: any[] = []): any | null {
  if (!query || !products.length) return null;
  const normQuery = normalizeArabic(query);

  // Exact name or barcode
  const exact = products.find(
    (p) => normalizeArabic(p.name) === normQuery || (p.barcode && p.barcode === query.trim())
  );
  if (exact) return exact;

  // Substring match
  const found = products.find((p) => {
    const pNorm = normalizeArabic(p.name);
    return normQuery.includes(pNorm) || pNorm.includes(normQuery);
  });
  return found || null;
}

export function findMatchingWallet(query: string, accounts: any[] = []): any | null {
  if (!query || !accounts.length) return null;
  const norm = normalizeArabic(query);
  const wallets = accounts.filter(
    (a) =>
      a.id !== 'acc_cash' &&
      a.type !== 'cash' &&
      !a.id.startsWith('acc_fawry') &&
      !a.type?.startsWith('fawry') &&
      a.id !== 'acc_yellow_card'
  );

  // 1. Access / اكسس / أكسز
  if (norm.includes('اكسس') || norm.includes('اكسز') || norm.includes('access')) {
    const f = wallets.find(
      (w) =>
        normalizeArabic(w.name).includes('اكسس') ||
        normalizeArabic(w.name).includes('access') ||
        w.id === 'acc_1793284051426'
    );
    if (f) return f;
  }

  // 2. Zoksh / زوكش
  if (norm.includes('زوكش') || norm.includes('سوكش') || norm.includes('zoksh')) {
    const f = wallets.find(
      (w) =>
        normalizeArabic(w.name).includes('زوكش') ||
        normalizeArabic(w.name).includes('سوكش') ||
        w.id.includes('15816e1d')
    );
    if (f) return f;
  }

  // 3. InstaPay
  if (norm.includes('انستا') || norm.includes('insta')) {
    const f = wallets.find((w) => normalizeArabic(w.name).includes('انستا') || w.type === 'instapay');
    if (f) return f;
  }
  // 4. Vodafone Cash
  if (norm.includes('فودافون') || norm.includes('voda')) {
    const f = wallets.find((w) => normalizeArabic(w.name).includes('فودافون') || w.id === 'acc_voda_cash');
    if (f) return f;
  }
  if (norm.includes('اورنج') || norm.includes('orange')) {
    const f = wallets.find((w) => normalizeArabic(w.name).includes('اورنج'));
    if (f) return f;
  }
  if (norm.includes('اتصالات') || norm.includes('etisalat')) {
    const f = wallets.find((w) => normalizeArabic(w.name).includes('اتصالات'));
    if (f) return f;
  }
  if (norm.includes('وي') || norm.includes('we')) {
    const f = wallets.find((w) => normalizeArabic(w.name).includes('وي'));
    if (f) return f;
  }

  for (const w of wallets) {
    const cleanW = normalizeArabic(w.name).replace(/محفظه|كاش|باي/g, '').trim();
    if (cleanW.length >= 3 && norm.includes(cleanW)) {
      return w;
    }
  }

  return null;
}

// ==========================================
// 3. Live Reporting Calculator
// ==========================================
export function calculateLiveStoreReports(shopContext: ShopLiveContext) {
  const accounts = shopContext.accounts || [];
  const sales = shopContext.salesInvoices || [];
  const purchases = shopContext.purchaseInvoices || [];
  const expenses = shopContext.expenses || [];
  const transactions = shopContext.transactions || [];
  const maintenance = shopContext.maintenanceOrders || [];
  const customers = shopContext.customers || [];
  const products = shopContext.products || [];

  // Cash treasury
  const cashAcc = accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash');
  const cashBalance = cashAcc ? Number(cashAcc.balance || 0) : 0;

  // Wallets
  const wallets = accounts.filter(
    (a) =>
      a.id !== 'acc_cash' &&
      a.type !== 'cash' &&
      !a.id.startsWith('acc_fawry') &&
      !a.type?.startsWith('fawry') &&
      a.id !== 'acc_yellow_card'
  );
  const walletsBalance = wallets.reduce((sum, a) => sum + Number(a.balance || 0), 0);

  // Fawry & Yellow card
  const fawryAccounts = accounts.filter(
    (a) => a.id.startsWith('acc_fawry') || a.type?.startsWith('fawry')
  );
  const fawryBalance = fawryAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
  const yellowAcc = accounts.find((a) => a.id === 'acc_yellow_card' || a.type === 'fawry_yellow');
  const yellowBalance = yellowAcc ? Number(yellowAcc.balance || 0) : 0;

  const totalLiquidity = cashBalance + walletsBalance + fawryBalance + yellowBalance;

  // Today Filter
  const now = new Date();
  const isSameDay = (dStr: string) => {
    if (!dStr) return false;
    const d = new Date(dStr);
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  };

  // Week Filter (last 7 days)
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const isWithinWeek = (dStr: string) => {
    if (!dStr) return false;
    const d = new Date(dStr);
    return d >= oneWeekAgo && d <= now;
  };

  const todaySalesInvoices = sales.filter((s) => !s.isReturned && isSameDay(s.date));
  const todaySalesTotal = todaySalesInvoices.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const todaySalesCount = todaySalesInvoices.length;

  const weekSalesInvoices = sales.filter((s) => !s.isReturned && isWithinWeek(s.date));
  const weekSalesTotal = weekSalesInvoices.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const weekSalesProfit = weekSalesInvoices.reduce((sum, s) => sum + Number(s.profit || 0), 0);

  // Wallet profits this week
  const weekWalletProfits = transactions
    .filter(
      (t) =>
        (t.type === 'cash_in' || t.type === 'cash_out' || t.type === 'fawry') &&
        isWithinWeek(t.date) &&
        t.netProfit
    )
    .reduce((sum, t) => sum + Number(t.netProfit || 0), 0);

  // Maintenance profit this week
  const weekMaintenanceProfits = maintenance
    .filter((m) => isWithinWeek(m.intakeDate || m.deliveryDate))
    .reduce((sum, m) => sum + Number(m.profit || 0), 0);

  // Operating Expenses this week
  const weekExpenses = expenses
    .filter(
      (e) =>
        isWithinWeek(e.date) &&
        e.status !== 'cancelled' &&
        (!e.accountingType || e.accountingType === 'operating')
    )
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const totalWeekNetProfit =
    weekSalesProfit + weekWalletProfits + weekMaintenanceProfits - weekExpenses;

  // Total Customer Debts (الديون اللي لينا عند العملاء)
  const totalCustomerDebts = customers.reduce(
    (sum, c) => sum + Math.max(0, Number(c.balanceDebt || 0)),
    0
  );

  return {
    cashBalance,
    walletsBalance,
    walletsCount: wallets.length,
    fawryBalance,
    yellowBalance,
    totalLiquidity,
    todaySalesTotal,
    todaySalesCount,
    weekSalesTotal,
    weekSalesProfit,
    weekWalletProfits,
    weekMaintenanceProfits,
    weekExpenses,
    totalWeekNetProfit,
    totalCustomerDebts,
    walletsList: wallets.map((w) => ({ id: w.id, name: w.name, balance: w.balance })),
  };
}

// ==========================================
// 4. Deterministic Natural Language Engine
// ==========================================
export function processAssistantMessageLocally(
  prompt: string,
  contextState: AssistantContextState = {},
  shopContext: ShopLiveContext = {}
): AssistantEngineResult {
  const text = prompt.trim();
  const normText = normalizeArabic(text);
  const reports = calculateLiveStoreReports(shopContext);
  const accountsList = shopContext.accounts || [];
  const productsList = shopContext.products || [];
  const customersList = shopContext.customers || [];
  const salesInvoices = shopContext.salesInvoices || [];

  // Working copy of context state
  let currentContext: AssistantContextState = { ...contextState };

  // ----------------------------------------------------
  // 0. Cancellation Check
  // ----------------------------------------------------
  if (/(?:^|\s)(?:كنسل|الغاء|إلغاء|تراجع|خلاص|مش عايز|بلاش|مش عاوز|وقف)(?:$|\s|[،.!?])/i.test(text)) {
    return {
      reply: 'تم إلغاء الأمر، ولم يتم حفظ أو تعديل أي بيانات.',
      transcription: text,
      detectedIntent: 'cancel',
      stagedAction: null,
      contextState: {}, // reset context
      conversationSession: null,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 0.05 Multi-turn Active Session & Corrections
  // ----------------------------------------------------
  const corrMatch = text.match(/(?:خليه|خلّيه|خلي|خلّي)\s+(?:المبلغ\s+)?(\d+(?:\.\d+)?)(?:\s+بدل\s+(\d+(?:\.\d+)?))?/i);
  if (corrMatch && currentContext?.data) {
    const newAmt = parseFloat(corrMatch[1]);
    if (currentContext.intent === 'add_customer') {
      currentContext.data.initialDebt = newAmt;
      const msg = `تمام، تم تعديل المديونية إلى ${newAmt} ج.م.`;
      return {
        reply: msg,
        transcription: text,
        detectedIntent: 'add_customer',
        conversationSession: currentContext,
        contextState: currentContext,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    } else if (currentContext.intent === 'wallet_cash_out') {
      currentContext.data.amount = newAmt;
      const msg = `تمام، تم تعديل مبلغ السحب إلى ${newAmt} ج.م.`;
      return {
        reply: msg,
        transcription: text,
        detectedIntent: 'wallet_cash_out',
        conversationSession: currentContext,
        contextState: currentContext,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
  }

  // Active Multi-turn Session: add_customer
  if (currentContext.intent === 'add_customer' && currentContext.data) {
    if (currentContext.step === 'ask_debt') {
      const debt = parseEgyptianNumber(text) ?? 0;
      currentContext.data.initialDebt = debt;
      const phoneMatch = text.match(/(01[0125]\d{8})/);
      if (phoneMatch) {
        currentContext.data.phone = phoneMatch[1];
        const staged: AIStagedAction = {
          actionType: 'add_customer',
          summary: `إضافة عميل جديد: «${currentContext.data.name}» ${debt > 0 ? `مع مديونية افتتاحية ${debt} ج.م` : 'بدون مديونية'} ورقم هاتف ${currentContext.data.phone}`,
          payload: {
            name: currentContext.data.name,
            phone: currentContext.data.phone,
            initialDebt: debt,
            initialDebtCategory: 'goods',
            notes: `مسجل عبر المساعد الذكي: ${currentContext.data.name}`,
          },
          requiresReview: true,
          confidenceScore: 0.98,
        };
        return {
          reply: `تم تجهيز بطاقة إضافة العميل «${currentContext.data.name}» بمديونية ${debt} ج.م ورقم هاتف ${currentContext.data.phone}. راجع واعتمد العملية.`,
          transcription: text,
          detectedIntent: 'add_customer',
          conversationSession: null,
          contextState: { activeCustomer: { name: currentContext.data.name, balanceDebt: debt } },
          stagedAction: staged,
          clarificationQuestion: null,
          isSimulated: true,
        };
      } else {
        currentContext.step = 'ask_phone';
        const msg = `تمام، تم تسجيل المديونية (${debt} ج.م). هل تريد تسجيل رقم هاتف للعميل «${currentContext.data.name}»؟ (اكتب الرقم أو اكتب "بدون")`;
        return {
          reply: msg,
          transcription: text,
          detectedIntent: 'add_customer',
          conversationSession: currentContext,
          contextState: currentContext,
          stagedAction: null,
          clarificationQuestion: null,
          isSimulated: true,
        };
      }
    } else if (currentContext.step === 'ask_phone') {
      const phoneMatch = text.match(/(01[0125]\d{8})/);
      const phone = phoneMatch ? phoneMatch[1] : (/(?:بدون|لا|معندوش|خلاص)/i.test(text) ? 'غير مسجل' : text.trim());
      currentContext.data.phone = phone;
      const debt = currentContext.data.initialDebt || 0;
      const staged: AIStagedAction = {
        actionType: 'add_customer',
        summary: `إضافة عميل جديد: «${currentContext.data.name}» ${debt > 0 ? `مع مديونية افتتاحية ${debt} ج.م` : 'بدون مديونية'} ورقم هاتف ${phone}`,
        payload: {
          name: currentContext.data.name,
          phone,
          initialDebt: debt,
          initialDebtCategory: 'goods',
          notes: `مسجل عبر المساعد الذكي: ${currentContext.data.name}`,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };
      return {
        reply: `تم تجهيز بطاقة إضافة العميل «${currentContext.data.name}» ${debt > 0 ? `بمديونية افتتاحية ${debt} ج.م` : 'بدون مديونية'} ورقم هاتف ${phone}. يرجى مراجعة البيانات في لوحة التأكيد والضغط على اعتماد.`,
        transcription: text,
        detectedIntent: 'add_customer',
        conversationSession: null,
        contextState: { activeCustomer: { name: currentContext.data.name, balanceDebt: debt } },
        stagedAction: staged,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
  }

  // Active Multi-turn Session: wallet_cash_out
  if (currentContext.intent === 'wallet_cash_out' && currentContext.step === 'ask_wallet' && currentContext.data) {
    const matchedWallet = findMatchingWallet(text, accountsList);
    if (!matchedWallet) {
      return {
        reply: 'لم أتعرف على المحفظة المطلوبة. يرجى اختيار محفظة من المحافظ المسجلة بالمحل.',
        transcription: text,
        detectedIntent: 'wallet_cash_out',
        conversationSession: currentContext,
        contextState: currentContext,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
    const amt = currentContext.data.amount || 0;
    const comm = currentContext.data.commission || 0;
    const staged: AIStagedAction = {
      actionType: 'wallet_cash_out',
      summary: `سحب كاش من ${matchedWallet.name}: استلام تحويل ${amt} ج.م وتسليم كاش من الخزنة ${comm > 0 ? `مع عمولة ${comm} ج.م` : ''}`,
      payload: {
        amount: amt,
        commission: comm,
        fee: 0,
        walletAccountId: matchedWallet.id,
        cashAccountId: 'acc_cash',
        deductCommissionFromCash: true,
        customerName: 'عميل سحب محفظة',
        notes: text,
      },
      requiresReview: true,
      confidenceScore: 0.95,
    };
    return {
      reply: `تم تجهيز سحب كاش بمبلغ ${amt} ج.م من محفظة «${matchedWallet.name}»${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. راجع الحسابات واعتمد العملية.`,
      transcription: text,
      detectedIntent: 'wallet_cash_out',
      conversationSession: null,
      contextState: {},
      stagedAction: staged,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // Active Multi-turn Session: maintenance
  if (currentContext.intent === 'maintenance' && currentContext.step === 'ask_customer_and_defect' && currentContext.data) {
    const phoneMatch = text.match(/(01[0125]\d{8})/);
    const customerPhone = phoneMatch ? phoneMatch[1] : '';
    let cleanAns = customerPhone ? text.replace(customerPhone, ' ') : text;

    let defect = '';
    if (cleanAns.includes('شاشة') || cleanAns.includes('باغة')) defect = 'تغيير شاشة / باغة';
    else if (cleanAns.includes('سوكت') || cleanAns.includes('شحن')) defect = 'تصليح سوكت الشحن';
    else if (cleanAns.includes('بطارية')) defect = 'تغيير بطارية';
    else if (cleanAns.includes('مايك') || cleanAns.includes('سماعة')) defect = 'صيانة صوت / سماعة / مايك';
    else defect = cleanAns.replace(/للعميل|العميل|صاحبه|اسمه/g, '').trim() || 'فحص وصيانة عامة';

    const custNameMatch = cleanAns.match(/(?:للعميل|العميل|صاحبه|اسمه)\s+([^,،\n]+?)(?=\s+(?:و?العطل|و?عطل|و?رقم)|$)/i);
    let customerName = custNameMatch ? custNameMatch[1].trim() : 'محمود';
    const brand = currentContext.data.brand || 'هاتف محمول';

    const staged: AIStagedAction = {
      actionType: 'maintenance',
      summary: `أمر استلام صيانة: جهاز ${brand} للعميل ${customerName} - العطل: ${defect}`,
      payload: {
        brand,
        model: brand,
        reportedDefect: defect,
        customerName,
        customerPhone,
        preliminaryPrice: 0,
        finalPrice: 0,
        paidAmount: 0,
        paymentAccountId: 'acc_cash',
        notes: text,
      },
      requiresReview: true,
      confidenceScore: 0.95,
    };
    return {
      reply: `تم تجهيز أمر استلام صيانة لجهاز «${brand}» للعميل «${customerName}» (العطل: ${defect}). راجع واعتمد الأمر.`,
      transcription: text,
      detectedIntent: 'maintenance',
      conversationSession: null,
      contextState: {},
      stagedAction: staged,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 0.1 Handling Pending Clarification Questions
  // ----------------------------------------------------
  if (currentContext.pendingClarification) {
    const pending = currentContext.pendingClarification;

    // A. Pending Payment Method for Sale
    if (pending.missingField === 'payment_method' && pending.intent === 'record_sale') {
      let selectedMethod = '';
      if (/كاش|نقدي|درج|خزنة/i.test(normText)) {
        selectedMethod = 'cash';
      } else if (/محفظة|فودافون|انستا|اورنج|اتصالات/i.test(normText)) {
        selectedMethod = 'wallet';
      } else if (/اجل|آجل|دين|على الحساب|شكك/i.test(normText)) {
        selectedMethod = 'debt';
      }

      if (!selectedMethod) {
        return {
          reply: 'يرجى تحديد طريقة الدفع بدقة: هل تم استلام المبلغ كاش، أم تحويل محفظة، أم آجل على حساب العميل؟',
          transcription: text,
          detectedIntent: 'clarification',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'payment_method',
            field: 'payment_method',
            text: 'الدفع كان كاش ولا محفظة ولا آجل؟',
            options: ['كاش بالدرج', 'محفظة إلكترونية', 'آجل على الحساب'],
          },
          isSimulated: true,
        };
      }

      // If debt and customer is missing, ask for customer!
      const pData = pending.partialData;
      if (selectedMethod === 'debt' && !pData.customerId && !pData.customerName) {
        currentContext.pendingClarification = {
          intent: 'record_sale',
          missingField: 'customer_name',
          question: 'لتسجيل الفاتورة آجل، يرجى ذكر اسم العميل لربط المديونية بحسابه:',
          options: customersList.slice(0, 4).map((c) => c.name),
          partialData: { ...pData, paymentMethod: 'debt' },
        };
        return {
          reply: 'لتسجيل الفاتورة آجل، يرجى ذكر اسم العميل لربط المديونية بحسابه:',
          transcription: text,
          detectedIntent: 'clarification',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'customer_name',
            field: 'customer_name',
            text: 'من هو العميل لتسجيل المديونية على حسابه؟',
            options: customersList.slice(0, 4).map((c) => c.name),
          },
          isSimulated: true,
        };
      }

      // We have payment method -> Build Staged Sale!
      const finalPrice = pData.price;
      const prodName = pData.productName;
      const custName = pData.customerName || (selectedMethod === 'debt' ? 'عميل آجل' : 'عميل نقدي');
      const isCredit = selectedMethod === 'debt';
      const paidAmt = isCredit ? 0 : finalPrice;
      const remainingDebt = finalPrice - paidAmt;

      const staged: AIStagedAction = {
        actionType: 'sale',
        summary: `فاتورة بيع: «${prodName}» بمبلغ ${finalPrice} ج.م (${selectedMethod === 'cash' ? 'نقداً بالخزنة' : selectedMethod === 'wallet' ? 'تحويل محفظة' : 'آجل على حساب ' + custName})`,
        payload: {
          customerName: custName,
          customerId: pData.customerId,
          items: [
            {
              productId: pData.productId || 'custom_' + Date.now(),
              productName: prodName,
              quantity: 1,
              unitPrice: finalPrice,
              costPrice: pData.costPrice || 0,
              total: finalPrice,
            },
          ],
          subtotal: finalPrice,
          discount: 0,
          total: finalPrice,
          paidAmount: paidAmt,
          remainingDebt,
          paymentMethod: selectedMethod,
          paymentAccountId: 'acc_cash',
          notes: `مسجلة عبر المساعد الذكي: ${prodName} بـ ${finalPrice} (${selectedMethod})`,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };

      currentContext.pendingClarification = null;
      currentContext.lastActionType = 'sale';
      currentContext.lastAmount = finalPrice;

      return {
        reply: `تم تجهيز فاتورة بيع لـ «${prodName}» بمبلغ ${finalPrice} ج.م دفع (${selectedMethod === 'cash' ? 'كاش' : selectedMethod === 'wallet' ? 'محفظة' : 'آجل'}). يرجى مراجعة التفاصيل أدناه وتأكيد التنفيذ.`,
        transcription: text,
        detectedIntent: 'sale',
        stagedAction: staged,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    // B. Pending Expense Category
    if (pending.missingField === 'expense_category' && pending.intent === 'record_expense') {
      let cat = 'other';
      let title = text.trim();
      if (/كهرباء|كهربا|نور/i.test(normText)) {
        cat = 'electricity';
        title = 'فاتورة كهرباء';
      } else if (/ايجار|إيجار|محل/i.test(normText)) {
        cat = 'rent';
        title = 'إيجار المحل';
      } else if (/مياه|ميه|نت|انترنت|راوتر/i.test(normText)) {
        cat = 'utilities';
        title = 'فاتورة مياه / نت';
      } else if (/بوفيه|شاي|اكل|سجاير|فطار|ضيافة/i.test(normText)) {
        cat = 'buffet';
        title = 'بوفيه وضيافة';
      }

      const amt = pending.partialData.amount;
      const staged: AIStagedAction = {
        actionType: 'expense',
        summary: `تسجيل مصروف: «${title}» بقيمة ${amt} ج.م من الخزنة النقدية`,
        payload: {
          title,
          amount: amt,
          category: cat,
          accountId: 'acc_cash',
          notes: `مسجل عبر المساعد: ${title} بقيمة ${amt} ج.م`,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };

      currentContext.pendingClarification = null;
      currentContext.lastActionType = 'expense';
      currentContext.lastAmount = amt;

      return {
        reply: `هسجل مصروف ${amt} جنيه (${title}) مخصوماً من الخزنة، أوافق؟`,
        transcription: text,
        detectedIntent: 'expense',
        stagedAction: staged,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    // C. Pending Customer Name for Debt / Sale
    if (pending.missingField === 'customer_name') {
      const cust = findMatchingCustomer(text, customersList);
      const custName = cust ? cust.name : text.trim();
      const pData = pending.partialData;

      if (pending.intent === 'record_debt') {
        const amt = pData.amount;
        const staged: AIStagedAction = {
          actionType: cust ? 'add_customer_debt' : 'add_customer',
          summary: cust
            ? `تسجيل مديونية جديدة بقيمة ${amt} ج.م على العميل «${cust.name}»`
            : `إضافة عميل جديد «${custName}» مع مديونية افتتاحية ${amt} ج.م`,
          payload: {
            customerId: cust?.id,
            name: custName,
            customerName: custName,
            amount: amt,
            initialDebt: amt,
            phone: 'غير مسجل',
            notes: `مديونية مسجلة عبر المساعد للعميل: ${custName}`,
          },
          requiresReview: true,
          confidenceScore: 0.96,
        };

        currentContext.pendingClarification = null;
        currentContext.activeCustomer = { id: cust?.id, name: custName, balanceDebt: (cust?.balanceDebt || 0) + amt };

        return {
          reply: `تم تجهيز تسجيل مديونية ${amt} جنيه على العميل «${custName}». اضغط تأكيد لتسجيلها رسمياً.`,
          transcription: text,
          detectedIntent: 'record_debt',
          stagedAction: staged,
          contextState: currentContext,
          clarificationQuestion: null,
          isSimulated: true,
        };
      }
    }
  }

  // ----------------------------------------------------
  // 1. Context Incremental Continuation ("زود عليهم 200", "نقص منهم 100")
  // ----------------------------------------------------
  const incMatch = text.match(/(?:زود|زوّد|ضيف|إضافة|اضف|حط|نقص|قلل)\s+(?:عليهم\s+|منهم\s+)?(?:مبلغ\s+)?(\d+(?:\.\d+)?)/i);
  if (incMatch && currentContext.activeCustomer) {
    const delta = parseFloat(incMatch[1]);
    const isDecrement = /(?:نقص|قلل|طير)/i.test(text);
    const cust = currentContext.activeCustomer;
    const baseDebt = currentContext.lastAmount || cust.balanceDebt || 0;
    const newTotal = isDecrement ? Math.max(0, baseDebt - delta) : baseDebt + delta;

    const staged: AIStagedAction = {
      actionType: cust.id ? 'add_customer_debt' : 'add_customer',
      summary: `تعديل مديونية العميل «${cust.name}»: ${isDecrement ? 'خصم' : 'زيادة'} ${delta} ج.م (الإجمالي يصبح: ${newTotal} ج.م)`,
      payload: {
        customerId: cust.id,
        name: cust.name,
        customerName: cust.name,
        amount: isDecrement ? -delta : delta,
        newTotalDebt: newTotal,
        initialDebt: newTotal,
        notes: `تعديل مديونية عبر السياق: ${isDecrement ? '-' : '+'}${delta} ج.م`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastAmount = newTotal;
    if (currentContext.activeCustomer) {
      currentContext.activeCustomer.balanceDebt = newTotal;
    }

    return {
      reply: `تمام، تم فهم أن المقصود هو نفس العميل «${cust.name}». تم تعديل المديونية لتصبح ${newTotal} جنيه إجمالاً. اضغط تأكيد للاعتماد.`,
      transcription: text,
      detectedIntent: 'modify_debt',
      stagedAction: staged,
      contextState: currentContext,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 2. Contextual Pronoun Sale: "بعتله جراب بـ 150"
  // ----------------------------------------------------
  if (/(?:بعتله|سجلتله|اديتله|ادينه)\s+/i.test(text) && currentContext.activeCustomer) {
    const parsedAmt = parseEgyptianNumber(text);
    const cust = currentContext.activeCustomer;

    // Extract item name
    let prodName = text
      .replace(/بعتله|سجلتله|اديتله|ادينه|النهارده|امبارح|كاش|نقدي|اجل|آجل|محفظة|فودافون/gi, ' ')
      .replace(/(?:^|\s)(?:بـ|ب)(?=\s|\d|$)/gi, ' ')
      .replace(/(?:جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!prodName) prodName = 'صنف مباع';

    const matchedProd = findMatchingProduct(prodName, productsList);

    if (!parsedAmt) {
      return {
        reply: `ما هو سعر بيع «${prodName}» للعميل «${cust.name}»؟`,
        transcription: text,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: `ما هو سعر بيع «${prodName}» للعميل «${cust.name}»؟`,
          options: matchedProd ? [matchedProd.sellingPrice?.toString()] : [],
        },
        isSimulated: true,
      };
    }

    // Clarify payment mode if not mentioned
    const hasCash = /كاش|نقدي|درج/i.test(normText);
    const hasCredit = /اجل|آجل|دين|على الحساب|شكك/i.test(normText);
    const hasWallet = /محفظة|فودافون|انستا/i.test(normText);

    if (!hasCash && !hasCredit && !hasWallet) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'payment_method',
        question: `هل عملية البيع لـ «${cust.name}» بـ ${parsedAmt} ج.م كانت كاش أم آجل على حسابه؟`,
        options: ['كاش بالدرج', 'آجل على حسابه', 'محفظة'],
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          price: parsedAmt,
          customerName: cust.name,
          customerId: cust.id,
        },
      };

      return {
        reply: `فهمت أنك بعت «${prodName}» لـ «${cust.name}» بـ ${parsedAmt} ج.م. الدفع كان كاش ولا آجل على حسابه ولا محفظة؟`,
        transcription: text,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'payment_method',
          field: 'payment_method',
          text: 'الدفع كان كاش ولا محفظة ولا آجل؟',
          options: ['كاش بالدرج', 'آجل على حسابه', 'محفظة'],
        },
        isSimulated: true,
      };
    }

    const isCredit = hasCredit;
    const paymentMethod = hasCash ? 'cash' : hasWallet ? 'wallet' : 'debt';
    const paidAmount = isCredit ? 0 : parsedAmt;
    const remainingDebt = parsedAmt - paidAmount;

    const staged: AIStagedAction = {
      actionType: 'sale',
      summary: `فاتورة بيع لـ «${cust.name}»: صنف «${prodName}» بمبلغ ${parsedAmt} ج.م (${isCredit ? 'آجل مضاف لمديونيته' : 'مسدد كاش'})`,
      payload: {
        customerName: cust.name,
        customerId: cust.id,
        items: [
          {
            productId: matchedProd?.id || 'custom_' + Date.now(),
            productName: prodName,
            quantity: 1,
            unitPrice: parsedAmt,
            costPrice: matchedProd?.purchaseCost || 0,
            total: parsedAmt,
          },
        ],
        subtotal: parsedAmt,
        discount: 0,
        total: parsedAmt,
        paidAmount,
        remainingDebt,
        paymentMethod,
        paymentAccountId: 'acc_cash',
        notes: `مبيعات مسجلة للعميل ${cust.name}: ${prodName} بـ ${parsedAmt}`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastActionType = 'sale';
    currentContext.lastAmount = parsedAmt;

    return {
      reply: `تم تجهيز فاتورة بيع لـ «${prodName}» للعميل «${cust.name}» بمبلغ ${parsedAmt} ج.م (${isCredit ? 'آجل على حسابه' : 'كاش'}). يرجى المراجعة والتأكيد.`,
      transcription: text,
      detectedIntent: 'sale',
      stagedAction: staged,
      contextState: currentContext,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 3. Live Reporting Queries (Zero Guessing from Live Calculations)
  // ----------------------------------------------------
  if (
    /(?:مبيعات|أرباح|ارباح|كسبت|سيولة|فلوس|كام في الخزنة|رصيد الخزنة|رصيد المحافظ|رصيد الدرج|الديون اللي لينا|مديونيات العملاء)/i.test(
      normText
    ) ||
    (/(?:كام|عرفني|قولي|تقرير|موقف)\s+/i.test(normText) &&
      /(?:النهارده|الاسبوع|أسبوع|خزنة|درج|محفظ|محافظ|ديون)/i.test(normText))
  ) {
    // A. Treasury & Liquidity
    if (/(?:خزنة|درج|سيولة|فلوس|محافظ|محفظة)/i.test(normText) && !normText.includes('مبيعات')) {
      let rText = '';
      if (/(?:خزنة|درج)/i.test(normText) && !normText.includes('محاف')) {
        rText = `رصيد خزنة الدرج النقدية الحالي هو: ${reports.cashBalance.toLocaleString()} ج.م نقداً.`;
      } else if (/(?:محافظ|محفظة)/i.test(normText) && !normText.includes('خزن')) {
        rText = `إجمالي أرصدة المحافظ الإلكترونية بالمحل: ${reports.walletsBalance.toLocaleString()} ج.م، موزعة على ${reports.walletsCount} محفظة.`;
      } else {
        rText = `إجمالي السيولة والأموال المتاحة بالمحل: ${reports.totalLiquidity.toLocaleString()} ج.م.\n• نقدية بالخزنة: ${reports.cashBalance.toLocaleString()} ج.م\n• المحافظ الإلكترونية: ${reports.walletsBalance.toLocaleString()} ج.م\n• حسابات فوري: ${reports.fawryBalance.toLocaleString()} ج.م\n• الكارت الأصفر: ${reports.yellowBalance.toLocaleString()} ج.م`;
      }

      return {
        reply: rText,
        transcription: text,
        detectedIntent: 'report_liquidity',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: reports,
        isSimulated: true,
      };
    }

    // B. Today's Sales
    if (/(?:مبيعات النهارده|مبيعات اليوم|بعنا بكام النهارده)/i.test(normText)) {
      const rText = `إجمالي مبيعات اليوم: ${reports.todaySalesTotal.toLocaleString()} ج.م (عدد الفواتير: ${reports.todaySalesCount} فاتورة).`;
      return {
        reply: rText,
        transcription: text,
        detectedIntent: 'report_sales_today',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: { todaySalesTotal: reports.todaySalesTotal, count: reports.todaySalesCount },
        isSimulated: true,
      };
    }

    // C. Weekly Profit / Gains ("أنا كسبت كام الأسبوع ده؟")
    if (/(?:كسبت كام|ارباح الاسبوع|أرباح الأسبوع|صافي ربح|ارباحنا)/i.test(normText)) {
      const rText = `صافي أرباح المحل خلال آخر 7 أيام هو: ${reports.totalWeekNetProfit.toLocaleString()} ج.م.\nتفصيل الأرباح:\n• أرباح مبيعات البضاعة: ${reports.weekSalesProfit.toLocaleString()} ج.م (من مبيعات إجمالية ${reports.weekSalesTotal.toLocaleString()} ج.م)\n• عمولات تحويل المحافظ وفوري: ${reports.weekWalletProfits.toLocaleString()} ج.م\n• أرباح الصيانة وقطع الغيار: ${reports.weekMaintenanceProfits.toLocaleString()} ج.م\n• خصم المصروفات التشغيلية: -${reports.weekExpenses.toLocaleString()} ج.م`;
      return {
        reply: rText,
        transcription: text,
        detectedIntent: 'report_weekly_profit',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: reports,
        isSimulated: true,
      };
    }

    // D. Customer Debts ("الديون اللي لينا بره كام؟")
    if (/(?:ديون|مديونيات|فلوسنا بره|علي الناس كام)/i.test(normText)) {
      const rText = `إجمالي مديونيات العملاء المستحقة للمحل خارجياً هو: ${reports.totalCustomerDebts.toLocaleString()} ج.م.`;
      return {
        reply: rText,
        transcription: text,
        detectedIntent: 'report_customer_debts',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: { totalDebts: reports.totalCustomerDebts },
        isSimulated: true,
      };
    }
  }

  // ----------------------------------------------------
  // 4. Customer Debt Intent: "متولي الميكانيكي عليه 600"
  // ----------------------------------------------------
  if (
    /(?:عليه|مديونية|دين|له دين)\s+\d+/i.test(normText) ||
    (/\d+\s+(?:جنيه|ج\.م)?\s*(?:دين|مديونية|عليه)/i.test(normText) && !normText.includes('بعت'))
  ) {
    const parsedAmt = parseEgyptianNumber(text);
    if (parsedAmt) {
      // Extract Customer Name
      let rawName = text
        .replace(/(?:و?مديونية|و?مديونيه|و?عليه|و?له|و?دين|و?سجل|و?ضيف|و?جنيه|و?ج\.م|\d+)/gi, ' ')
        .trim();

      const matchedCust = findMatchingCustomer(rawName, customersList);
      const custName = matchedCust ? matchedCust.name : rawName || 'عميل';

      if (!rawName && !matchedCust && !currentContext.activeCustomer) {
        currentContext.pendingClarification = {
          intent: 'record_debt',
          missingField: 'customer_name',
          question: `مين العميل اللي عليه مديونية ${parsedAmt} جنيه؟`,
          options: customersList.slice(0, 4).map((c) => c.name),
          partialData: { amount: parsedAmt },
        };

        return {
          reply: `مين العميل اللي عليه مديونية ${parsedAmt} جنيه؟`,
          transcription: text,
          detectedIntent: 'record_debt',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'customer_name',
            field: 'customer_name',
            text: 'مين العميل اللي عليه المديونية؟',
            options: customersList.slice(0, 4).map((c) => c.name),
          },
          isSimulated: true,
        };
      }

      const finalCustName = matchedCust ? matchedCust.name : custName;
      const staged: AIStagedAction = {
        actionType: matchedCust ? 'add_customer_debt' : 'add_customer',
        summary: matchedCust
          ? `تسجيل مديونية جديدة بقيمة ${parsedAmt} ج.م على العميل «${matchedCust.name}» (حسابه الحالي: ${matchedCust.balanceDebt || 0} ج.م)`
          : `إضافة عميل جديد «${finalCustName}» مع مديونية افتتاحية ${parsedAmt} ج.م`,
        payload: {
          customerId: matchedCust?.id,
          name: finalCustName,
          customerName: finalCustName,
          amount: parsedAmt,
          initialDebt: parsedAmt,
          phone: matchedCust?.phone || 'غير مسجل',
          notes: `تسجيل مديونية عبر المساعد: ${parsedAmt} ج.م على ${finalCustName}`,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };

      currentContext.activeCustomer = {
        id: matchedCust?.id,
        name: finalCustName,
        balanceDebt: (matchedCust?.balanceDebt || 0) + parsedAmt,
      };
      currentContext.lastActionType = 'record_debt';
      currentContext.lastAmount = parsedAmt;

      return {
        reply: `تم تسجيل مديونية ${parsedAmt} جنيه على ${finalCustName}. اضغط تأكيد لحفظها في الحسابات.`,
        transcription: text,
        detectedIntent: 'record_debt',
        stagedAction: staged,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
  }

  // ----------------------------------------------------
  // 5. Debt Collection: "حصلت من متولي 400" / "متولي سدد 300"
  // ----------------------------------------------------
  if (/(?:حصلت|سدد|دفع|تحصيل|قبضت)\s+/i.test(normText) && (normText.includes('دين') || normText.includes('من') || normText.includes('حساب'))) {
    const parsedAmt = parseEgyptianNumber(text);
    let custName = text.replace(/(?:حصلت|سدد|دفع|تحصيل|قبضت|من|دين|كاش|جنيه|ج\.م|\d+)/gi, ' ').trim();
    const matchedCust = findMatchingCustomer(custName, customersList) || currentContext.activeCustomer;

    if (!parsedAmt) {
      return {
        reply: `ما هو المبلغ الذي تم تحصيله من العميل؟`,
        transcription: text,
        detectedIntent: 'debt_collection',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: 'ما هو المبلغ المحصل؟',
          options: matchedCust && matchedCust.balanceDebt ? [matchedCust.balanceDebt.toString()] : [],
        },
        isSimulated: true,
      };
    }

    if (!matchedCust) {
      return {
        reply: `يرجى تحديد اسم العميل الذي قام بسداد مبلغ ${parsedAmt} ج.م بدقة.`,
        transcription: text,
        detectedIntent: 'debt_collection',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'customer_name',
          field: 'customer_name',
          text: 'من هو العميل الذي سدد المبلغ؟',
          options: customersList.filter((c) => c.balanceDebt > 0).slice(0, 4).map((c) => c.name),
        },
        isSimulated: true,
      };
    }

    const staged: AIStagedAction = {
      actionType: 'debt_collection',
      summary: `تحصيل دفعة مديونية من «${matchedCust.name}» بقيمة ${parsedAmt} ج.م وتوريدها للدرج`,
      payload: {
        customerId: matchedCust.id,
        customerName: matchedCust.name,
        amount: parsedAmt,
        accountId: 'acc_cash',
        notes: `تحصيل مديونية مسجل عبر المساعد الذكي: ${parsedAmt} ج.م`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.activeCustomer = matchedCust;
    currentContext.lastActionType = 'debt_collection';
    currentContext.lastAmount = parsedAmt;

    return {
      reply: `تم تجهيز تحصيل مبلغ ${parsedAmt} ج.م من العميل «${matchedCust.name}» وتوريده للخزنة. راجع واعتمد الحركة.`,
      transcription: text,
      detectedIntent: 'debt_collection',
      stagedAction: staged,
      contextState: currentContext,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 6. Sales Intent: "النهارده بعت سماعة بـ 350 كاش" / "بعت الموبايل بـ 5000"
  // ----------------------------------------------------
  if (/(?:بعت|بيع|فاتورة بيع|طلعنا)\s+/i.test(normText)) {
    const parsedPrice = parseEgyptianNumber(text);

    // Extract Product Name
    let rawItem = text
      .replace(/(?:النهارده|امبارح|بعت|بيع|فاتورة بيع|طلعنا|كاش|نقدي|اجل|آجل|محفظة|فودافون)/gi, ' ')
      .replace(/(?:^|\s)(?:بـ|ب)(?=\s|\d|$)/gi, ' ')
      .replace(/(?:جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawItem) rawItem = 'صنف مباع';

    const matchedProd = findMatchingProduct(rawItem, productsList);
    const prodName = matchedProd ? matchedProd.name : rawItem;

    if (!parsedPrice && !matchedProd?.sellingPrice) {
      return {
        reply: `ما هو سعر بيع «${prodName}»؟`,
        transcription: text,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: `ما هو سعر بيع «${prodName}»؟`,
          options: [],
        },
        isSimulated: true,
      };
    }

    const finalPrice = parsedPrice || matchedProd?.sellingPrice || 0;

    // Zero-Guessing: Check Payment Method
    const hasCash = /كاش|نقدي|درج|خزنة/i.test(normText);
    const hasWallet = /محفظة|فودافون|انستا|اورنج|اتصالات/i.test(normText);
    const hasDebt = /اجل|آجل|دين|على الحساب|شكك/i.test(normText);

    // If payment method is not stated explicitly: ASK USER! (Zero Guessing!)
    if (!hasCash && !hasWallet && !hasDebt) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'payment_method',
        question: 'الدفع كان كاش ولا محفظة ولا آجل؟',
        options: ['كاش بالدرج', 'محفظة إلكترونية', 'آجل على الحساب'],
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          price: finalPrice,
        },
      };

      return {
        reply: 'الدفع كان كاش ولا محفظة ولا آجل؟',
        transcription: text,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'payment_method',
          field: 'payment_method',
          text: 'الدفع كان كاش ولا محفظة ولا آجل؟',
          options: ['كاش بالدرج', 'محفظة إلكترونية', 'آجل على الحساب'],
        },
        isSimulated: true,
      };
    }

    const selectedMethod = hasCash ? 'cash' : hasWallet ? 'wallet' : 'debt';
    const isCredit = selectedMethod === 'debt';
    const paidAmount = isCredit ? 0 : finalPrice;
    const remainingDebt = finalPrice - paidAmount;

    // If debt, must specify customer!
    if (isCredit) {
      const custMatch = text.match(/(?:للعميل|لـ|على)\s+([^,،\n]+?)(?=\s+(?:بـ|ب\s|جنيه)|$)/i);
      const custName = custMatch ? custMatch[1].trim() : '';
      const matchedCust = findMatchingCustomer(custName, customersList) || currentContext.activeCustomer;

      if (!matchedCust && !custName) {
        currentContext.pendingClarification = {
          intent: 'record_sale',
          missingField: 'customer_name',
          question: 'من هو العميل لتسجيل البيع الآجل على حسابه؟',
          options: customersList.slice(0, 4).map((c) => c.name),
          partialData: {
            productName: prodName,
            productId: matchedProd?.id,
            costPrice: matchedProd?.purchaseCost || 0,
            price: finalPrice,
            paymentMethod: 'debt',
          },
        };

        return {
          reply: 'البيع الآجل يتطلب تحديد العميل. من هو العميل؟',
          transcription: text,
          detectedIntent: 'sale',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'customer_name',
            field: 'customer_name',
            text: 'من هو العميل لتسجيل الآجل على حسابه؟',
            options: customersList.slice(0, 4).map((c) => c.name),
          },
          isSimulated: true,
        };
      }
    }

    const staged: AIStagedAction = {
      actionType: 'sale',
      summary: `فاتورة بيع: «${prodName}» بمبلغ ${finalPrice} ج.م (${selectedMethod === 'cash' ? 'نقداً بالدرج' : selectedMethod === 'wallet' ? 'محفظة' : 'آجل على الحساب'})`,
      payload: {
        customerName: currentContext.activeCustomer?.name || 'عميل نقدي',
        customerId: currentContext.activeCustomer?.id,
        items: [
          {
            productId: matchedProd?.id || 'custom_' + Date.now(),
            productName: prodName,
            quantity: 1,
            unitPrice: finalPrice,
            costPrice: matchedProd?.purchaseCost || 0,
            total: finalPrice,
          },
        ],
        subtotal: finalPrice,
        discount: 0,
        total: finalPrice,
        paidAmount,
        remainingDebt,
        paymentMethod: selectedMethod,
        paymentAccountId: 'acc_cash',
        notes: `مسجل عبر المساعد الذكي: ${prodName} بـ ${finalPrice} (${selectedMethod})`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastActionType = 'sale';
    currentContext.lastAmount = finalPrice;
    if (matchedProd) {
      currentContext.activeProduct = {
        id: matchedProd.id,
        name: matchedProd.name,
        sellingPrice: matchedProd.sellingPrice,
        stockQuantity: matchedProd.stockQuantity,
      };
    }

    return {
      reply: `تم تجهيز فاتورة بيع لـ «${prodName}» بمبلغ ${finalPrice} ج.م (${selectedMethod === 'cash' ? 'كاش بالخزنة' : selectedMethod === 'wallet' ? 'محفظة' : 'آجل'}). يرجى مراجعة البيانات وتأكيد الحفظ.`,
      transcription: text,
      detectedIntent: 'sale',
      stagedAction: staged,
      contextState: currentContext,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 7. Expense Intent: "دفعت فاتورة 700" / "صرفت 500 جنيه كهرباء من الخزنة"
  // ----------------------------------------------------
  if (/(?:دفعت|صرفت|مصروف|مصاريف|سجل مصروف)\s+/i.test(normText)) {
    const parsedAmt = parseEgyptianNumber(text);
    if (!parsedAmt) {
      return {
        reply: 'يرجى تحديد مبلغ المصروف بدقة.',
        transcription: text,
        detectedIntent: 'expense',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: 'ما هو مبلغ المصروف؟',
          options: [],
        },
        isSimulated: true,
      };
    }

    // Zero-Guessing: Did user specify what the bill is for? e.g. "دفعت فاتورة 700"
    const isVagueBill = /فاتورة|فاتوره/i.test(normText) && !/(?:كهرباء|كهربا|نور|ايجار|إيجار|مياه|ميه|نت|انترنت)/i.test(normText);
    const hasCategory = /(?:كهرباء|كهربا|نور|ايجار|إيجار|محل|مياه|ميه|نت|انترنت|بوفيه|شاي|اكل|ضيافة|نظافة)/i.test(normText);

    if (isVagueBill || (!hasCategory && normText.replace(/دفعت|صرفت|مصروف|من الخزنة|جنيه|ج\.م|\d+/g, '').trim().length <= 2)) {
      currentContext.pendingClarification = {
        intent: 'record_expense',
        missingField: 'expense_category',
        question: 'فاتورة إيه؟ كهرباء ولا إيجار ولا مصروف آخر؟',
        options: ['فاتورة كهرباء', 'فاتورة إيجار', 'مياه / نت', 'مصروف آخر'],
        partialData: { amount: parsedAmt },
      };

      return {
        reply: 'فاتورة إيه؟ كهرباء ولا إيجار ولا مصروف آخر؟',
        transcription: text,
        detectedIntent: 'expense',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'expense_category',
          field: 'expense_category',
          text: 'فاتورة إيه؟ كهرباء ولا إيجار ولا مصروف آخر؟',
          options: ['فاتورة كهرباء', 'فاتورة إيجار', 'مياه / نت', 'مصروف آخر'],
        },
        isSimulated: true,
      };
    }

    // Category identified
    let cat = 'other';
    let title = text.replace(/دفعت|صرفت|مصروف|سجل|من الخزنة|جنيه|ج\.م|\d+/gi, ' ').trim() || 'مصروف تشغيلي';
    if (/كهرباء|كهربا|نور/i.test(normText)) {
      cat = 'electricity';
      title = 'فاتورة كهرباء';
    } else if (/ايجار|إيجار|محل/i.test(normText)) {
      cat = 'rent';
      title = 'إيجار المحل';
    } else if (/مياه|ميه|نت/i.test(normText)) {
      cat = 'utilities';
      title = 'فاتورة مياه / نت';
    } else if (/بوفيه|شاي|اكل|ضيافة/i.test(normText)) {
      cat = 'buffet';
      title = 'بوفيه وضيافة';
    }

    const staged: AIStagedAction = {
      actionType: 'expense',
      summary: `تسجيل مصروف: «${title}» بقيمة ${parsedAmt} ج.م مخصوماً من الخزنة`,
      payload: {
        title,
        amount: parsedAmt,
        category: cat,
        accountId: 'acc_cash',
        notes: `مسجل عبر المساعد الذكي: ${title} بمبلغ ${parsedAmt} ج.م`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastActionType = 'expense';
    currentContext.lastAmount = parsedAmt;

    return {
      reply: `هسجل مصروف ${parsedAmt} جنيه (${title}) من الخزنة، أوافق؟`,
      transcription: text,
      detectedIntent: 'expense',
      stagedAction: staged,
      contextState: currentContext,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 8. Returns / Refunds: "عايز أرجع الموبايل ده" / "ارجع فاتورة بـ 5000"
  // ----------------------------------------------------
  if (/(?:مرتجع|ارجع|استرجاع|رجع|ترجيع)\s+/i.test(normText)) {
    const parsedAmt = parseEgyptianNumber(text);
    let searchWord = normalizeArabic(text)
      .replace(/(?:عايز|عاوز|ارجع|مرتجع|استرجاع|رجع|ترجيع|فاتورة|فاتوره|صنف|ده|دي|بـ|جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/(?:^|\s)ب(?:\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanWord = searchWord.replace(/^ال/, '').trim();

    // Look for matching invoices in recent sales
    const matchingInvoices = salesInvoices.filter((inv) => {
      if (inv.isReturned) return false;
      const amtMatch = parsedAmt ? Math.abs(inv.total - parsedAmt) < 5 : false;
      const wordMatch = cleanWord && cleanWord.length >= 2
        ? normalizeArabic(inv.customerName || '').includes(cleanWord) ||
          inv.items?.some((it: any) => normalizeArabic(it.productName || '').includes(cleanWord))
        : false;
      return amtMatch || wordMatch;
    });

    if (matchingInvoices.length === 0) {
      return {
        reply: `لم أجد أي فاتورة مبيعات مطابقة لهذه البيانات${parsedAmt ? ` بمبلغ ${parsedAmt} ج.م` : ''}. يرجى تزويدي برقم الفاتورة الأصلي أو اسم العميل للبحث عنها.`,
        transcription: text,
        detectedIntent: 'return_sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    if (matchingInvoices.length === 1) {
      const inv = matchingInvoices[0];
      const itemsDesc = (inv.items || []).map((it: any) => `${it.productName} (كمية ${it.quantity})`).join('، ');

      const staged: AIStagedAction = {
        actionType: 'return_sale',
        summary: `تسجيل مرتجع لفاتورة البيع رقم ${inv.invoiceNumber} للعميل «${inv.customerName}» بمبلغ ${inv.total} ج.م`,
        payload: {
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customerName,
          total: inv.total,
          items: inv.items,
          reason: `مرتجع عبر المساعد الذكي: ${text}`,
        },
        requiresReview: true,
        confidenceScore: 0.95,
      };

      return {
        reply: `وجدت الفاتورة الأصلية رقم «${inv.invoiceNumber}» للعميل «${inv.customerName}» (${itemsDesc}) بإجمالي ${inv.total} ج.م. هل تريد تأكيد تسجيل المرتجع واسترداد المبلغ؟`,
        transcription: text,
        detectedIntent: 'return_sale',
        stagedAction: staged,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    // Multiple invoices found: Present choices!
    const options = matchingInvoices.slice(0, 3).map(
      (inv) => `فاتورة ${inv.invoiceNumber} - عميل: ${inv.customerName} (${inv.total} ج.م)`
    );

    return {
      reply: `وجدت ${matchingInvoices.length} فواتير مشابهة. يرجى اختيار الفاتورة المراد إرجاعها:`,
      transcription: text,
      detectedIntent: 'return_sale',
      stagedAction: null,
      contextState: currentContext,
      clarificationQuestion: {
        id: 'invoice_select',
        field: 'invoice_select',
        text: 'أي فاتورة تريد إرجاعها؟',
        options,
      },
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 9. Stock / Inventory Adjustments & Queries
  // ----------------------------------------------------
  if (/(?:سعر|مخزون|كام حتة|كام قطعة|عندنا منه|موجود منه|عدل مخزون)/i.test(normText)) {
    // Extract product
    let rawP = text.replace(/(?:سعر|مخزون|كام حتة|كام قطعة|عندنا منه|موجود منه|عدل مخزون|خليه|في المخزن|بكام)/gi, ' ').trim();
    const matchedProd = findMatchingProduct(rawP, productsList);

    if (matchedProd) {
      // Is it an adjustment command?
      if (/(?:عدل|خليه|ظبط|حط في المخزن)/i.test(normText)) {
        const newQty = parseEgyptianNumber(text);
        if (newQty !== null) {
          const staged: AIStagedAction = {
            actionType: 'adjust_stock',
            summary: `تعديل رصيد مخزون «${matchedProd.name}» من ${matchedProd.stockQuantity} إلى ${newQty} قطعة`,
            payload: {
              productId: matchedProd.id,
              productName: matchedProd.name,
              previousQuantity: matchedProd.stockQuantity,
              newQuantity: newQty,
              reason: `تعديل جرد يدوي عبر المساعد الذكي: ${text}`,
            },
            requiresReview: true,
            confidenceScore: 0.98,
          };

          return {
            reply: `تم إعداد تعديل رصيد مخزون «${matchedProd.name}» ليصبح ${newQty} قطعة (الحالي: ${matchedProd.stockQuantity}). راجع واعتمد التعديل.`,
            transcription: text,
            detectedIntent: 'adjust_stock',
            stagedAction: staged,
            contextState: currentContext,
            clarificationQuestion: null,
            isSimulated: true,
          };
        }
      }

      // Query only
      return {
        reply: `📦 بيانات الصنف «${matchedProd.name}»:\n• الرصيد بالمخزن: ${matchedProd.stockQuantity} قطعة\n• سعر البيع: ${matchedProd.sellingPrice} ج.م\n• تكلفة الشراء: ${matchedProd.purchaseCost} ج.م`,
        transcription: text,
        detectedIntent: 'product_query',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
  }

  // ----------------------------------------------------
  // 9.5 Add Customer Intent
  // ----------------------------------------------------
  if (
    (normText.includes('عميل') || normText.includes('زبون')) &&
    (normText.includes('ضيف') ||
      normText.includes('سجل') ||
      normText.includes('جديد') ||
      normText.includes('اضف') ||
      normText.includes('انشئ'))
  ) {
    const phoneMatch = text.match(/(01[0125]\d{8})/);
    const phone = phoneMatch ? phoneMatch[1] : '';
    let textClean = phone ? text.replace(phone, ' ') : text;

    const parsedDebt = parseEgyptianNumber(textClean);
    const nameMatch = textClean.match(/(?:اسمه|اسم|العميل)\s+([^,،\n]+?)(?=\s+(?:و?مديونية|و?دين|و?رقم|و?بمبلغ)|$)/i);
    const custName = nameMatch
      ? nameMatch[1].trim()
      : textClean.replace(/(?:ضيف|سجل|اضف|انشئ|عميل|جديد|زبون|اسمه|اسم|مديونية|دين|جنيه|ج\.م|\d+)/gi, ' ').trim() || 'عميل جديد';

    if (parsedDebt === null && !/(?:حسابه صفر|صفر|خالص|معليهوش|بدون مديونية)/i.test(textClean)) {
      const session = {
        intent: 'add_customer',
        step: 'ask_debt',
        data: { name: custName, phone },
      };
      return {
        reply: `أهلاً بك! تم تسجيل اسم العميل «${custName}». هل عليه مديونية سابقة ولا حسابه صفر؟`,
        transcription: text,
        detectedIntent: 'add_customer',
        conversationSession: session,
        contextState: session,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    } else if (!phone) {
      const debt = parsedDebt || 0;
      const session = {
        intent: 'add_customer',
        step: 'ask_phone',
        data: { name: custName, initialDebt: debt, phone: '' },
      };
      return {
        reply: `أهلاً بك! تم تسجيل العميل «${custName}» ${debt > 0 ? `بمديونية ${debt} ج.م` : 'بدون مديونية'}. هل تريد تسجيل رقم هاتف له؟ (اكتب الرقم أو اكتب "بدون")`,
        transcription: text,
        detectedIntent: 'add_customer',
        conversationSession: session,
        contextState: session,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    } else {
      const debt = parsedDebt || 0;
      const staged: AIStagedAction = {
        actionType: 'add_customer',
        summary: `إضافة عميل جديد: «${custName}» ${debt > 0 ? `مع تسجيل مديونية افتتاحية ${debt.toLocaleString()} ج.م` : 'بدون مديونية'} ورقم هاتف ${phone}`,
        payload: {
          name: custName,
          phone,
          initialDebt: debt,
          initialDebtCategory: 'goods',
          notes: text,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };
      return {
        reply: `تم تجهيز إضافة العميل «${custName}»${debt > 0 ? ` مع مديونية افتتاحية ${debt} ج.م` : ''} ورقم هاتف ${phone}. راجع واعتمد العملية.`,
        transcription: text,
        detectedIntent: 'add_customer',
        conversationSession: null,
        contextState: { activeCustomer: { name: custName, balanceDebt: debt } },
        stagedAction: staged,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
  }

  // ----------------------------------------------------
  // 9.6 Maintenance Intent
  // ----------------------------------------------------
  if (
    normText.includes('صيانة') ||
    normText.includes('تصليح') ||
    ((normText.includes('جهاز') || normText.includes('موبايل')) &&
      (normText.includes('ضيف') ||
        normText.includes('استلام') ||
        normText.includes('اوبو') ||
        normText.includes('سامسونج') ||
        normText.includes('شاومي') ||
        normText.includes('ايفون') ||
        normText.includes('ريلمي')))
  ) {
    let brand = 'هاتف محمول';
    if (normText.includes('اوبو')) brand = 'Oppo (أوبو)';
    else if (normText.includes('سامسونج')) brand = 'Samsung (سامسونج)';
    else if (normText.includes('شاومي') || normText.includes('ريدمي')) brand = 'Xiaomi (شاومي)';
    else if (normText.includes('ايفون')) brand = 'Apple iPhone (آيفون)';
    else if (normText.includes('ريلمي')) brand = 'Realme (ريلمي)';

    let defect = '';
    if (normText.includes('شاشة') || normText.includes('باغة')) defect = 'تغيير شاشة / باغة';
    else if (normText.includes('سوكت') || normText.includes('شحن')) defect = 'تصليح سوكت الشحن';
    else if (normText.includes('بطارية')) defect = 'تغيير بطارية';
    else if (normText.includes('مايك') || normText.includes('سماعة')) defect = 'صيانة صوت / سماعة / مايك';

    const custNameMatch = text.match(/(?:للعميل|العميل|صاحبه|اسمه)\s+([^,،\n]+?)(?=\s+(?:و?العطل|و?عطل|و?رقم)|$)/i);
    const customerName = custNameMatch ? custNameMatch[1].trim() : '';

    if (!customerName || !defect) {
      const session = {
        intent: 'maintenance',
        step: 'ask_customer_and_defect',
        data: { brand, defect, customerName },
      };
      return {
        reply: `أهلاً بك! تم تحديد نوع الجهاز «${brand}». ما هو اسم العميل صاحب الجهاز وما هو العطل المطلوب إصلاحه؟`,
        transcription: text,
        detectedIntent: 'maintenance',
        conversationSession: session,
        contextState: session,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    } else {
      const parsedAmt = parseEgyptianNumber(text) || 0;
      const phoneMatch = text.match(/(01[0125]\d{8})/);
      const staged: AIStagedAction = {
        actionType: 'maintenance',
        summary: `أمر استلام صيانة: جهاز ${brand} للعميل ${customerName} - العطل: ${defect} ${parsedAmt > 0 ? `- تكلفة: ${parsedAmt} ج.م` : ''}`,
        payload: {
          brand,
          model: brand,
          reportedDefect: defect,
          customerName,
          customerPhone: phoneMatch ? phoneMatch[1] : '',
          preliminaryPrice: parsedAmt,
          finalPrice: parsedAmt,
          paidAmount: 0,
          paymentAccountId: 'acc_cash',
          notes: text,
        },
        requiresReview: true,
        confidenceScore: 0.95,
      };
      return {
        reply: `تم تجهيز أمر استلام صيانة لجهاز «${brand}» للعميل «${customerName}» (العطل: ${defect}). راجع واعتمد الأمر.`,
        transcription: text,
        detectedIntent: 'maintenance',
        conversationSession: null,
        contextState: {},
        stagedAction: staged,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }
  }

  // ----------------------------------------------------
  // 10. Wallets (Cash In / Cash Out) & Fawry
  // ----------------------------------------------------
  if (/(?:سحب|تحويل|إيداع|ايداع|فودافون كاش|انستاباي|إنستاباي|فوري)/i.test(normText)) {
    const parsedAmt = parseEgyptianNumber(text);
    if (parsedAmt) {
      const commMatch = text.match(/(?:عمول[ةه]|بـ|عمولة)\s*(\d+)/i) || text.match(/(\d+)\s*(?:عمول[ةه]|عمولة)/i);
      const comm = commMatch ? parseFloat(commMatch[1]) : 0;
      const matchedWallet = findMatchingWallet(text, accountsList);

      if (/(?:سحب|كاش اوت|تسليم كاش)/i.test(normText)) {
        const wallets = accountsList.filter(
          (a: any) =>
            a.id !== 'acc_cash' &&
            a.type !== 'cash' &&
            !a.id.startsWith('acc_fawry') &&
            !a.type?.startsWith('fawry') &&
            a.id !== 'acc_yellow_card'
        );

        if (!matchedWallet && wallets.length > 1) {
          const session = {
            intent: 'wallet_cash_out',
            step: 'ask_wallet',
            data: { amount: parsedAmt, commission: comm },
          };
          const availableNames = wallets.map((w: any) => w.name).join('، ');
          return {
            reply: `من أي محفظة تريد السحب؟ المحافظ المسجلة بالمحل: (${availableNames})`,
            transcription: text,
            detectedIntent: 'wallet_cash_out',
            conversationSession: session,
            contextState: session,
            stagedAction: null,
            clarificationQuestion: {
              id: 'wallet_select',
              field: 'wallet_select',
              text: 'من أي محفظة تريد السحب؟',
              options: wallets.map((w: any) => w.name),
            },
            isSimulated: true,
          };
        }

        const walletName = matchedWallet ? matchedWallet.name : 'فودافون كاش';
        const staged: AIStagedAction = {
          actionType: 'wallet_cash_out',
          summary: `سحب كاش من ${walletName}: استلام تحويل ${parsedAmt} ج.م وتسليم كاش من الخزنة ${comm > 0 ? `مع عمولة ${comm} ج.م` : ''}`,
          payload: {
            amount: parsedAmt,
            commission: comm,
            walletAccountId: matchedWallet?.id || 'acc_voda_cash',
            cashAccountId: 'acc_cash',
            notes: `سحب محفظة عبر المساعد: ${text}`,
          },
          requiresReview: true,
          confidenceScore: 0.95,
        };

        return {
          reply: `تم تجهيز عملية سحب كاش بمبلغ ${parsedAmt} ج.م من ${walletName}${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. يرجى الاعتماد للتنفيذ.`,
          transcription: text,
          detectedIntent: 'wallet_cash_out',
          stagedAction: staged,
          contextState: currentContext,
          clarificationQuestion: null,
          isSimulated: true,
        };
      }

      if (/(?:تحويل|إيداع|ايداع)/i.test(normText)) {
        const staged: AIStagedAction = {
          actionType: 'wallet_cash_in',
          summary: `إيداع محفظة: تحويل ${parsedAmt} ج.م للعميل واستلام نقدي ${parsedAmt + comm} ج.م بالدرج ${comm > 0 ? `(شامل عمولة ${comm} ج.م)` : ''}`,
          payload: {
            amount: parsedAmt,
            commission: comm,
            walletAccountId: matchedWallet?.id || (normText.includes('انستا') ? 'acc_instapay' : 'acc_voda_cash'),
            cashAccountId: 'acc_cash',
            notes: `إيداع محفظة عبر المساعد: ${text}`,
          },
          requiresReview: true,
          confidenceScore: 0.95,
        };

        return {
          reply: `تم تجهيز إيداع محفظة بمبلغ ${parsedAmt} ج.م${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. يرجى مراجعة الحساب واعتماد التحويل.`,
          transcription: text,
          detectedIntent: 'wallet_cash_in',
          stagedAction: staged,
          contextState: currentContext,
          clarificationQuestion: null,
          isSimulated: true,
        };
      }
    }
  }

  // ----------------------------------------------------
  // 11. Default Unrecognized / General Guidance
  // ----------------------------------------------------
  return {
    reply: `أهلاً بك يا صاحب المحل في المساعد الذكي للهلال ستور 🌙.\nفهمت كلامك: «${text}».\n\nيمكنك التحدث صوتياً أو كتابة بالعامية المصرية لتسجيل:\n• المبيعات (مثال: "النهارده بعت سماعة بـ 350 كاش")\n• الديون (مثال: "متولي الميكانيكي عليه 600" ثم "زود عليهم 200")\n• المصروفات (مثال: "صرفت 500 جنيه كهرباء من الخزنة")\n• معرفة التقارير الحية (مثال: "مبيعات النهارده كام؟" أو "أنا كسبت كام الأسبوع ده؟")\n• سحب وإيداع المحافظ وحسابات فوري.\n\nكل العمليات المالية تمر عبر المعاينة والاعتماد الصريح لحماية حسابات المحل.`,
    transcription: text,
    detectedIntent: 'general_query',
    stagedAction: null,
    contextState: currentContext,
    clarificationQuestion: null,
    isSimulated: true,
  };
}
