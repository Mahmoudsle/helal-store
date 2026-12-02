/**
 * AI Assistant Engine for EL HELAL STORE (الهلال ستور)
 * High-precision Egyptian Arabic NLU, Speech-Error Tolerance, Ephemeral Context Memory,
 * Zero-Guessing Clarification System, Permission Enforcement, and Validated Action Staging.
 */

import type { AIStagedAction } from '../types';
import {
  AssistantUserContext,
  ShopLiveContext,
  checkAssistantPermission,
  getOperationalWallets,
  normalizeAr,
  searchCustomersTool,
  searchProductsTool,
  searchTransactionsTool,
  validateAndEnrichStagedAction,
} from './aiActions';

export type { AIStagedAction, AssistantUserContext, ShopLiveContext };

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
  lastInvoiceId?: string;
  lastInvoiceNumber?: string;
  lastActionType?: string;
  lastAmount?: number;
  pendingClarification?: {
    intent: string;
    missingField:
      | 'payment_method'
      | 'expense_category'
      | 'customer_name'
      | 'supplier_name'
      | 'amount'
      | 'product_name'
      | 'invoice_select'
      | 'wallet_select'
      | 'reason'
      | 'transaction_select';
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

export interface AssistantEngineResult {
  reply: string;
  transcription: string;
  detectedIntent: string;
  stagedAction: AIStagedAction | null;
  contextState: AssistantContextState;
  conversationSession?: any | null;
  clarificationQuestion: ClarificationQuestion | null;
  reportData?: Record<string, any> | null;
  searchResults?: Array<Record<string, any>> | null;
  isSimulated: boolean;
}

// ==========================================
// 1. Speech Normalization & Egyptian Dialect Parser
// ==========================================

/**
 * Normalizes common Egyptian Arabic Speech-to-Text (STT) recognition artifacts
 * before parsing intents, numbers, wallets, and entities.
 */
export function normalizeEgyptianSpeech(text: string): string {
  if (!text) return '';
  return text
    .trim()
    .replace(/فودافون\s*كش/gi, 'فودافون كاش')
    .replace(/فودا\s*فون/gi, 'فودافون')
    .replace(/انستا\s*باي|إنستا\s*باي/gi, 'انستاباي')
    .replace(/أكسز|اكسز/gi, 'اكسس')
    .replace(/كاش\s*اوت/gi, 'كاش اوت')
    .replace(/ال\s*مكانيكي|المكانيكي/gi, 'الميكانيكي')
    .replace(/تلت\s*ميه|تلت\s*مية/gi, 'تلتمية')
    .replace(/ست\s*ميه|ست\s*مية|سوميه/gi, 'ستمية')
    .replace(/خمس\s*ميه|خمس\s*مية/gi, 'خمسمية')
    .replace(/اربع\s*ميه|أربع\s*مية/gi, 'ربعمية')
    .replace(/سبع\s*ميه|سبع\s*مية/gi, 'سبعمية')
    .replace(/تمن\s*ميه|تمن\s*مية/gi, 'تمنمية')
    .replace(/تسع\s*ميه|تسع\s*مية/gi, 'تسعمية')
    .replace(/\s+/g, ' ');
}

export function normalizeArabic(text: string): string {
  return normalizeAr(normalizeEgyptianSpeech(text));
}

export function parseEgyptianNumber(text: string): number | null {
  if (!text) return null;
  const clean = normalizeEgyptianSpeech(text);

  // Strip Egyptian phone numbers and invoice numbers (INV-xxx) so they are never misparsed as amounts
  const cleanWithoutPhones = clean
    .replace(/(?:\+?20|0)?1[0125]\d{8}/g, ' ')
    .replace(/\b01\d{9}\b/g, ' ')
    .replace(/\b(?:INV|PUR|MNT)-\d+\b/gi, ' ');

  // 1. Explicit correction: e.g. "خليه 700 بدل 600"
  const corrMatch = cleanWithoutPhones.match(
    /(?:خليه|خلّيه|خلي|خلّي|اعمله)\s+(?:المبلغ\s+|السعر\s+)?(\d+(?:\.\d+)?)(?:\s+بدل\s+(\d+(?:\.\d+)?))?/i
  );
  if (corrMatch) {
    return parseFloat(corrMatch[1]);
  }

  // 2. Incremental phrasing: e.g. "زود 200", "زود عليهم 200", "ضيف 150", "حط 300"
  const incMatch = cleanWithoutPhones.match(
    /(?:زود|زوّد|ضيف|إضافة|اضف|حط|نقص|قلل)\s+(?:عليهم\s+|منهم\s+)?(?:مبلغ\s+)?(\d+(?:\.\d+)?)/i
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
  if (/تسعمية|تسعمائة/i.test(cleanWithoutPhones)) return 900;
  if (/تمنمية|ثمانمائة/i.test(cleanWithoutPhones)) return 800;
  if (/سبعمية|سبعمائة/i.test(cleanWithoutPhones)) return 700;
  if (/ستمية|ستمائة/i.test(cleanWithoutPhones)) return 600;
  if (/خمسمية وخمسين|خمسمائة وخمسين/i.test(cleanWithoutPhones)) return 550;
  if (/خمسمية|خمسمائة/i.test(cleanWithoutPhones)) return 500;
  if (/ربعمية|أربعمائة|اربعمائة/i.test(cleanWithoutPhones)) return 400;
  if (/تلتمية|ثلاثمائة/i.test(cleanWithoutPhones)) return 300;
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

  // 6. Direct digits (pick last numeric token if quantity precedes price like "3 جرابات 150")
  const allDigits = [...cleanWithoutPhones.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => parseFloat(m[1]));
  if (allDigits.length > 0) {
    return allDigits[allDigits.length - 1];
  }

  return null;
}

/**
 * Extracts quantity from Egyptian phrases like "3 سماعات" or "سماعتين" or "قطعتين".
 */
function parseEgyptianQuantity(text: string): { quantity: number; hasExplicitQty: boolean } {
  const clean = normalizeEgyptianSpeech(text)
    .replace(/(?:\+?20|0)?1[0125]\d{8}/g, ' ')
    .replace(/(?:بـ|ب)\s*\d+(?:\.\d+)?/g, ' ')
    .replace(/\d+(?:\.\d+)?\s*(?:جنيه|ج\.م)/gi, ' ');

  if (/(?:قطعتين|حتتين|حبتين|سماعتين|جرابين|شاحنين|كابلين|اسكرينتين)/i.test(clean)) {
    return { quantity: 2, hasExplicitQty: true };
  }

  const qtyMatch = clean.match(/(?:^|\s)(\d+)\s*(?:قطعة|قطع|حتة|حتت|حبة|حبات|علبة|جراب|جرابات|سماعة|سماعات|شاحن|شواحن|اسكرينة|اسكرينات|كابل|كابلات)/i);
  if (qtyMatch) {
    const q = parseInt(qtyMatch[1], 10);
    if (q > 0 && q <= 10000) return { quantity: q, hasExplicitQty: true };
  }

  return { quantity: 1, hasExplicitQty: false };
}

// ==========================================
// 2. Entity Matching Helpers
// ==========================================
export function findMatchingCustomer(query: string, customers: any[] = []): any | null {
  if (!query || !customers.length) return null;
  const normQuery = normalizeArabic(query);

  const exact = customers.find((c) => normalizeArabic(c.name) === normQuery);
  if (exact) return exact;

  const phoneMatch = query.match(/(01[0125]\d{8})/);
  if (phoneMatch) {
    const byPhone = customers.find((c) => c.phone && c.phone.includes(phoneMatch[1]));
    if (byPhone) return byPhone;
  }

  const found = customers.find((c) => {
    const cNorm = normalizeArabic(c.name);
    return cNorm.length >= 2 && (normQuery.includes(cNorm) || cNorm.includes(normQuery));
  });
  return found || null;
}

export function findMatchingSupplier(query: string, suppliers: any[] = []): any | null {
  if (!query || !suppliers.length) return null;
  const normQuery = normalizeArabic(query);
  const exact = suppliers.find((s) => normalizeArabic(s.name) === normQuery);
  if (exact) return exact;
  return (
    suppliers.find((s) => {
      const sNorm = normalizeArabic(s.name);
      return sNorm.length >= 2 && (normQuery.includes(sNorm) || sNorm.includes(normQuery));
    }) || null
  );
}

export function findMatchingProduct(query: string, products: any[] = []): any | null {
  if (!query || !products.length) return null;
  const normQuery = normalizeArabic(query);
  const activeProducts = products.filter((p) => !p.isArchived);

  const exact = activeProducts.find(
    (p) => normalizeArabic(p.name) === normQuery || (p.barcode && p.barcode === query.trim())
  );
  if (exact) return exact;

  const cleanQuery = normQuery.replace(/^ال/, '').trim();
  const found = activeProducts.find((p) => {
    const pNorm = normalizeArabic(p.name);
    const pClean = pNorm.replace(/^ال/, '').trim();
    return (
      (pNorm.length >= 2 && (normQuery.includes(pNorm) || pNorm.includes(normQuery))) ||
      (cleanQuery.length >= 2 && pClean.length >= 2 && (cleanQuery.includes(pClean) || pClean.includes(cleanQuery)))
    );
  });
  return found || null;
}

export function findMatchingWallet(query: string, accounts: any[] = []): any | null {
  if (!query || !accounts.length) return null;
  const norm = normalizeArabic(query);
  const wallets = getOperationalWallets(accounts);

  if (norm.includes('اكسس') || norm.includes('اكسز') || norm.includes('access')) {
    const f = wallets.find(
      (w) =>
        normalizeArabic(w.name).includes('اكسس') ||
        normalizeArabic(w.name).includes('access') ||
        w.id === 'acc_1793284051426'
    );
    if (f) return f;
  }

  if (norm.includes('زوكش') || norm.includes('سوكش') || norm.includes('zoksh')) {
    const f = wallets.find(
      (w) =>
        normalizeArabic(w.name).includes('زوكش') ||
        normalizeArabic(w.name).includes('سوكش') ||
        String(w.id).includes('15816e1d')
    );
    if (f) return f;
  }

  if (norm.includes('انستا') || norm.includes('insta')) {
    const f = wallets.find((w) => normalizeArabic(w.name).includes('انستا') || w.type === 'instapay');
    if (f) return f;
  }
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
// 3. Live Reporting Calculator (100% Real Data)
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

  const cashAcc = accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash');
  const cashBalance = cashAcc ? Number(cashAcc.balance || 0) : 0;

  const wallets = getOperationalWallets(accounts);
  const walletsBalance = wallets.reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const fawryAccounts = accounts.filter(
    (a) => String(a.id || '').startsWith('acc_fawry') || String(a.type || '').startsWith('fawry')
  );
  const fawryBalance = fawryAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
  const yellowAcc = accounts.find((a) => a.id === 'acc_yellow_card' || a.type === 'fawry_yellow');
  const yellowBalance = yellowAcc ? Number(yellowAcc.balance || 0) : 0;

  const totalLiquidity = cashBalance + walletsBalance + fawryBalance + yellowBalance;

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const isSameDay = (dStr: string, ref: Date = now) => {
    if (!dStr) return false;
    const d = new Date(dStr);
    return (
      d.getFullYear() === ref.getFullYear() &&
      d.getMonth() === ref.getMonth() &&
      d.getDate() === ref.getDate()
    );
  };

  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const isWithinWeek = (dStr: string) => {
    if (!dStr) return false;
    const d = new Date(dStr);
    return d >= oneWeekAgo && d <= now;
  };

  const isSameMonth = (dStr: string) => {
    if (!dStr) return false;
    const d = new Date(dStr);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  };

  const todaySalesInvoices = sales.filter((s) => !s.isReturned && isSameDay(s.date));
  const todaySalesTotal = todaySalesInvoices.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const todaySalesProfit = todaySalesInvoices.reduce((sum, s) => sum + Number(s.profit || 0), 0);
  const todaySalesCount = todaySalesInvoices.length;

  const yesterdaySalesInvoices = sales.filter((s) => !s.isReturned && isSameDay(s.date, yesterday));
  const yesterdaySalesTotal = yesterdaySalesInvoices.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const yesterdaySalesCount = yesterdaySalesInvoices.length;

  const weekSalesInvoices = sales.filter((s) => !s.isReturned && isWithinWeek(s.date));
  const weekSalesTotal = weekSalesInvoices.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const weekSalesProfit = weekSalesInvoices.reduce((sum, s) => sum + Number(s.profit || 0), 0);

  const monthSalesInvoices = sales.filter((s) => !s.isReturned && isSameMonth(s.date));
  const monthSalesTotal = monthSalesInvoices.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const monthSalesProfit = monthSalesInvoices.reduce((sum, s) => sum + Number(s.profit || 0), 0);
  const monthPurchasesTotal = purchases
    .filter((p) => isSameMonth(p.date))
    .reduce((sum, p) => sum + Number(p.total || 0), 0);

  const weekWalletProfits = transactions
    .filter(
      (t) =>
        (t.type === 'cash_in' || t.type === 'cash_out' || t.type === 'fawry') &&
        isWithinWeek(t.date) &&
        t.netProfit
    )
    .reduce((sum, t) => sum + Number(t.netProfit || 0), 0);

  const weekMaintenanceProfits = maintenance
    .filter((m) => isWithinWeek(m.intakeDate || m.deliveryDate))
    .reduce((sum, m) => sum + Number(m.profit || 0), 0);

  const todayExpenses = expenses
    .filter(
      (e) =>
        isSameDay(e.date) &&
        e.status !== 'cancelled' &&
        (!e.accountingType || e.accountingType === 'operating')
    )
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const weekExpenses = expenses
    .filter(
      (e) =>
        isWithinWeek(e.date) &&
        e.status !== 'cancelled' &&
        (!e.accountingType || e.accountingType === 'operating')
    )
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const monthExpenses = expenses
    .filter(
      (e) =>
        isSameMonth(e.date) &&
        e.status !== 'cancelled' &&
        (!e.accountingType || e.accountingType === 'operating')
    )
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const totalWeekNetProfit =
    weekSalesProfit + weekWalletProfits + weekMaintenanceProfits - weekExpenses;

  const totalCustomerDebts = customers.reduce(
    (sum, c) => sum + Math.max(0, Number(c.balanceDebt || 0)),
    0
  );

  const lowStockProducts = products.filter(
    (p) => !p.isArchived && Number(p.stockQuantity || 0) <= Number(p.minAlertStock ?? 2)
  );

  return {
    cashBalance,
    walletsBalance,
    walletsCount: wallets.length,
    fawryBalance,
    yellowBalance,
    totalLiquidity,
    todaySalesTotal,
    todaySalesProfit,
    todaySalesCount,
    yesterdaySalesTotal,
    yesterdaySalesCount,
    weekSalesTotal,
    weekSalesProfit,
    monthSalesTotal,
    monthSalesProfit,
    monthPurchasesTotal,
    weekWalletProfits,
    weekMaintenanceProfits,
    todayExpenses,
    weekExpenses,
    monthExpenses,
    totalWeekNetProfit,
    totalCustomerDebts,
    lowStockCount: lowStockProducts.length,
    lowStockProducts: lowStockProducts.slice(0, 10),
    walletsList: wallets.map((w) => ({ id: w.id, name: w.name, balance: Number(w.balance || 0) })),
  };
}

// ==========================================
// 4. Helper to Stage with Validation & Permission Check
// ==========================================
function buildAuthorizedStagedResponse(params: {
  text: string;
  detectedIntent: string;
  stagedAction: AIStagedAction;
  reply: string;
  contextState: AssistantContextState;
  shopContext: ShopLiveContext;
  conversationSession?: any;
}): AssistantEngineResult {
  const user: AssistantUserContext | undefined = params.shopContext.currentUser;
  const actionType = params.stagedAction.actionType || params.stagedAction.type || params.detectedIntent;
  const perm = checkAssistantPermission(user, actionType);
  if (!perm.allowed) {
    return {
      reply: perm.reason || 'ليس لديك صلاحية تنفيذ هذه العملية.',
      transcription: params.text,
      detectedIntent: 'permission_denied',
      stagedAction: null,
      contextState: { ...params.contextState, pendingClarification: null },
      conversationSession: null,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  const validation = validateAndEnrichStagedAction(params.stagedAction, params.shopContext);
  if (!validation.valid || !validation.action) {
    return {
      reply: validation.errorMessage || 'توجد بيانات ناقصة قبل تجهيز العملية.',
      transcription: params.text,
      detectedIntent: params.detectedIntent,
      stagedAction: null,
      contextState: params.contextState,
      conversationSession: params.conversationSession ?? null,
      clarificationQuestion: validation.missingField
        ? {
            id: validation.missingField,
            field: validation.missingField,
            text: validation.errorMessage || 'يرجى استكمال البيان الناقص:',
            options: [],
          }
        : null,
      isSimulated: true,
    };
  }

  return {
    reply: params.reply,
    transcription: params.text,
    detectedIntent: params.detectedIntent,
    stagedAction: validation.action,
    contextState: params.contextState,
    conversationSession: params.conversationSession ?? null,
    clarificationQuestion: null,
    isSimulated: true,
  };
}

function buildPermissionDeniedResult(
  text: string,
  reason: string,
  contextState: AssistantContextState
): AssistantEngineResult {
  return {
    reply: reason,
    transcription: text,
    detectedIntent: 'permission_denied',
    stagedAction: null,
    contextState,
    clarificationQuestion: null,
    isSimulated: true,
  };
}

// ==========================================
// 5. Deterministic Natural Language Engine
// ==========================================
export function processAssistantMessageLocally(
  prompt: string,
  contextState: AssistantContextState = {},
  shopContext: ShopLiveContext = {}
): AssistantEngineResult {
  const rawText = (prompt || '').trim();
  const text = normalizeEgyptianSpeech(rawText);
  const normText = normalizeArabic(text);
  const reports = calculateLiveStoreReports(shopContext);
  const accountsList = shopContext.accounts || [];
  const wallets = getOperationalWallets(accountsList);
  const productsList = shopContext.products || [];
  const customersList = shopContext.customers || [];
  const suppliersList = shopContext.suppliers || [];
  const salesInvoices = shopContext.salesInvoices || [];
  const expensesList = shopContext.expenses || [];
  const currentUser = shopContext.currentUser;

  let currentContext: AssistantContextState = { ...contextState };

  // ----------------------------------------------------
  // 0. Cancellation Check
  // ----------------------------------------------------
  if (/(?:^|\s)(?:كنسل|الغاء|إلغاء|تراجع|خلاص|مش عايز|بلاش|مش عاوز|وقف)(?:$|\s|[،.!?])/i.test(text)) {
    return {
      reply: 'تم إلغاء الأمر، ولم يتم حفظ أو تعديل أي بيانات.',
      transcription: rawText,
      detectedIntent: 'cancel',
      stagedAction: null,
      contextState: {},
      conversationSession: null,
      clarificationQuestion: null,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 0.02 Unclear STT / Ambiguous Number Guard (Zero Guessing)
  // ----------------------------------------------------
  if (/[؟?]{2,}|مش واضح|غير واضح|رقم غلط/i.test(text)) {
    return {
      reply: 'يبدو أن الكلام أو الرقم غير واضح. ممكن تكتب أو تقول المبلغ والعملية بوضوح عشان مسجلش رقم غلط؟',
      transcription: rawText,
      detectedIntent: 'clarification',
      stagedAction: null,
      contextState: currentContext,
      clarificationQuestion: {
        id: 'amount',
        field: 'amount',
        text: 'يرجى توضيح الرقم أو العملية المطلوبة بدقة:',
        options: [],
      },
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 0.05 Multi-turn Active Session & Corrections
  // ----------------------------------------------------
  const corrMatch = text.match(/(?:خليه|خلّيه|خلي|خلّي)\s+(?:المبلغ\s+|السعر\s+)?(\d+(?:\.\d+)?)(?:\s+بدل\s+(\d+(?:\.\d+)?))?/i);
  if (corrMatch && currentContext?.data) {
    const newAmt = parseFloat(corrMatch[1]);
    if (currentContext.intent === 'add_customer') {
      currentContext.data.initialDebt = newAmt;
      return {
        reply: `تمام، تم تعديل المديونية إلى ${newAmt} ج.م.`,
        transcription: rawText,
        detectedIntent: 'add_customer',
        conversationSession: currentContext,
        contextState: currentContext,
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    } else if (currentContext.intent === 'wallet_cash_out') {
      currentContext.data.amount = newAmt;
      return {
        reply: `تمام، تم تعديل مبلغ السحب إلى ${newAmt} ج.م.`,
        transcription: rawText,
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
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'add_customer',
          stagedAction: staged,
          reply: `تم تجهيز بطاقة إضافة العميل «${currentContext.data.name}» بمديونية ${debt} ج.م ورقم هاتف ${currentContext.data.phone}. راجع واعتمد العملية.`,
          contextState: { activeCustomer: { name: currentContext.data.name, balanceDebt: debt } },
          conversationSession: null,
          shopContext,
        });
      } else {
        currentContext.step = 'ask_phone';
        return {
          reply: `تمام، تم تسجيل المديونية (${debt} ج.م). هل تريد تسجيل رقم هاتف للعميل «${currentContext.data.name}»؟ (اكتب الرقم أو اكتب "بدون")`,
          transcription: rawText,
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
      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'add_customer',
        stagedAction: staged,
        reply: `تم تجهيز بطاقة إضافة العميل «${currentContext.data.name}» ${debt > 0 ? `بمديونية افتتاحية ${debt} ج.م` : 'بدون مديونية'} ورقم هاتف ${phone}. يرجى مراجعة البيانات والضغط على اعتماد.`,
        contextState: { activeCustomer: { name: currentContext.data.name, balanceDebt: debt } },
        conversationSession: null,
        shopContext,
      });
    }
  }

  // Active Multi-turn Session: wallet_cash_out / wallet_cash_in
  if ((currentContext.intent === 'wallet_cash_out' || currentContext.intent === 'wallet_cash_in') && currentContext.step === 'ask_wallet' && currentContext.data) {
    const isCashIn = currentContext.intent === 'wallet_cash_in';
    const matchedWallet = findMatchingWallet(text, accountsList);
    if (!matchedWallet) {
      return {
        reply: 'لم أتعرف على المحفظة المطلوبة. يرجى اختيار محفظة من المحافظ المسجلة بالمحل.',
        transcription: rawText,
        detectedIntent: currentContext.intent,
        conversationSession: currentContext,
        contextState: currentContext,
        stagedAction: null,
        clarificationQuestion: {
          id: 'wallet_select',
          field: 'wallet_select',
          text: 'أي محفظة تقصد؟',
          options: wallets.map((w) => w.name),
        },
        isSimulated: true,
      };
    }
    const amt = currentContext.data.amount || 0;
    const comm = currentContext.data.commission || 0;
    const staged: AIStagedAction = isCashIn
      ? {
          actionType: 'wallet_cash_in',
          summary: `إيداع محفظة (${matchedWallet.name}): تحويل ${amt} ج.م للعميل واستلام نقدي ${amt + comm} ج.م بالدرج ${comm > 0 ? `(شامل عمولة ${comm} ج.م)` : ''}`,
          payload: {
            amount: amt,
            commission: comm,
            walletAccountId: matchedWallet.id,
            cashAccountId: 'acc_cash',
            notes: rawText,
          },
          requiresReview: true,
          confidenceScore: 0.95,
        }
      : {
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
            notes: rawText,
          },
          requiresReview: true,
          confidenceScore: 0.95,
        };
    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: currentContext.intent,
      stagedAction: staged,
      reply: isCashIn
        ? `تم تجهيز إيداع محفظة «${matchedWallet.name}» بمبلغ ${amt} ج.م${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. راجع الحساب واعتمد العملية.`
        : `تم تجهيز سحب كاش بمبلغ ${amt} ج.م من محفظة «${matchedWallet.name}»${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. راجع الحسابات واعتمد العملية.`,
      contextState: {},
      conversationSession: null,
      shopContext,
    });
  }

  // Active Multi-turn Session: maintenance
  if (currentContext.intent === 'maintenance' && currentContext.step === 'ask_customer_and_defect' && currentContext.data) {
    const phoneMatch = text.match(/(01[0125]\d{8})/);
    const customerPhone = phoneMatch ? phoneMatch[1] : '';
    const cleanAns = customerPhone ? text.replace(customerPhone, ' ') : text;

    let defect = currentContext.data.defect || '';
    if (cleanAns.includes('شاشة') || cleanAns.includes('باغة')) defect = 'تغيير شاشة / باغة';
    else if (cleanAns.includes('سوكت') || cleanAns.includes('شحن')) defect = 'تصليح سوكت الشحن';
    else if (cleanAns.includes('بطارية')) defect = 'تغيير بطارية';
    else if (cleanAns.includes('مايك') || cleanAns.includes('سماعة')) defect = 'صيانة صوت / سماعة / مايك';
    else {
      const defectExplicit = cleanAns.match(/(?:و?العطل|و?عطل|و?المشكلة|مشكلة)\s+([^,،\n]+)/i);
      if (defectExplicit) defect = defectExplicit[1].trim();
    }

    const custNameMatch = cleanAns.match(/(?:للعميل|العميل|صاحبه|اسمه)\s+([^,،\n]+?)(?=\s+(?:و?العطل|و?عطل|و?رقم|و?المشكلة)|$)/i);
    const matchedCust = findMatchingCustomer(cleanAns, customersList);
    const customerName = custNameMatch ? custNameMatch[1].trim() : matchedCust?.name || currentContext.data.customerName || '';

    if (!customerName) {
      return {
        reply: 'ما اسم العميل صاحب الجهاز؟',
        transcription: rawText,
        detectedIntent: 'maintenance',
        conversationSession: { ...currentContext, data: { ...currentContext.data, defect } },
        contextState: { ...currentContext, data: { ...currentContext.data, defect } },
        stagedAction: null,
        clarificationQuestion: {
          id: 'customer_name',
          field: 'customer_name',
          text: 'ما اسم العميل صاحب الجهاز؟',
          options: customersList.slice(0, 4).map((c) => c.name),
        },
        isSimulated: true,
      };
    }

    if (!defect) {
      return {
        reply: `ما هو العطل المطلوب إصلاحه في جهاز العميل «${customerName}»؟`,
        transcription: rawText,
        detectedIntent: 'maintenance',
        conversationSession: { ...currentContext, data: { ...currentContext.data, customerName } },
        contextState: { ...currentContext, data: { ...currentContext.data, customerName } },
        stagedAction: null,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    const brand = currentContext.data.brand || 'هاتف محمول';
    const staged: AIStagedAction = {
      actionType: 'maintenance',
      summary: `أمر استلام صيانة: جهاز ${brand} للعميل ${customerName} - العطل: ${defect}`,
      payload: {
        brand,
        model: brand,
        reportedDefect: defect,
        customerName,
        customerId: matchedCust?.id,
        customerPhone: customerPhone || matchedCust?.phone || '',
        preliminaryPrice: 0,
        finalPrice: 0,
        paidAmount: 0,
        paymentAccountId: 'acc_cash',
        notes: rawText,
      },
      requiresReview: true,
      confidenceScore: 0.95,
    };
    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'maintenance',
      stagedAction: staged,
      reply: `تم تجهيز أمر استلام صيانة لجهاز «${brand}» للعميل «${customerName}» (العطل: ${defect}). راجع واعتمد الأمر.`,
      contextState: { activeCustomer: { id: matchedCust?.id, name: customerName } },
      conversationSession: null,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 0.1 Handling Pending Clarification Questions
  // ----------------------------------------------------
  if (currentContext.pendingClarification) {
    const pending = currentContext.pendingClarification;
    const pData = pending.partialData || {};

    // A. Pending Payment Method for Sale or Purchase
    if (pending.missingField === 'payment_method' && (pending.intent === 'record_sale' || pending.intent === 'record_purchase')) {
      let selectedMethod = '';
      if (/كاش|نقدي|درج|خزنه|خزنة/i.test(normText)) {
        selectedMethod = 'cash';
      } else if (/محفظه|محفظة|فودافون|انستا|اورنج|اتصالات|اكسس|زوكش/i.test(normText)) {
        selectedMethod = 'wallet';
      } else if (/اجل|آجل|دين|علي الحساب|على الحساب|شكك/i.test(normText)) {
        selectedMethod = 'debt';
      }

      if (!selectedMethod) {
        return {
          reply: 'يرجى تحديد طريقة الدفع بدقة: هل كان الدفع كاش، أم محفظة إلكترونية، أم آجل؟',
          transcription: rawText,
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

      if (selectedMethod === 'wallet') {
        const matchedWallet = findMatchingWallet(text, accountsList);
        if (!matchedWallet && wallets.length > 1) {
          currentContext.pendingClarification = {
            intent: pending.intent,
            missingField: 'wallet_select',
            question: 'تم التحويل على أي محفظة بالضبط؟',
            options: wallets.map((w) => w.name),
            partialData: { ...pData, paymentMethod: 'wallet' },
          };
          return {
            reply: 'على أي محفظة إلكترونية تمت العملية؟',
            transcription: rawText,
            detectedIntent: 'clarification',
            stagedAction: null,
            contextState: currentContext,
            clarificationQuestion: {
              id: 'wallet_select',
              field: 'wallet_select',
              text: 'اختر المحفظة المطلوبة:',
              options: wallets.map((w) => w.name),
            },
            isSimulated: true,
          };
        }
        pData.paymentAccountId = matchedWallet?.id || wallets[0]?.id || 'acc_voda_cash';
        pData.paymentAccountName = matchedWallet?.name || wallets[0]?.name || 'المحفظة';
      }

      if (pending.intent === 'record_sale') {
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
            transcription: rawText,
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

        const total = pData.price;
        const qty = pData.quantity || 1;
        const unitPrice = pData.unitPrice || Math.round((total / qty) * 100) / 100;
        const prodName = pData.productName;
        const custName = pData.customerName || (selectedMethod === 'debt' ? 'عميل آجل' : 'عميل نقدي');
        const isCredit = selectedMethod === 'debt';
        const paidAmt = isCredit ? 0 : total;
        const remainingDebt = total - paidAmt;
        const accountId = selectedMethod === 'wallet' ? (pData.paymentAccountId || 'acc_voda_cash') : 'acc_cash';

        const staged: AIStagedAction = {
          actionType: 'sale',
          summary: `فاتورة بيع: ${qty > 1 ? `${qty} × ` : ''}«${prodName}» بمبلغ ${total} ج.م (${selectedMethod === 'cash' ? 'نقداً بالخزنة' : selectedMethod === 'wallet' ? `تحويل على ${pData.paymentAccountName || 'محفظة'}` : 'آجل على حساب ' + custName})`,
          payload: {
            customerName: custName,
            customerId: pData.customerId,
            items: [
              {
                productId: pData.productId || 'custom_' + Date.now(),
                productName: prodName,
                quantity: qty,
                unitPrice,
                costPrice: pData.costPrice || 0,
                total,
              },
            ],
            subtotal: total,
            discount: 0,
            total,
            paidAmount: paidAmt,
            remainingDebt,
            paymentMethod: selectedMethod,
            paymentAccountId: accountId,
            notes: `مسجلة عبر المساعد الذكي: ${prodName} بـ ${total} (${selectedMethod})`,
          },
          requiresReview: true,
          confidenceScore: 0.98,
        };

        currentContext.pendingClarification = null;
        currentContext.lastActionType = 'sale';
        currentContext.lastAmount = total;

        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'sale',
          stagedAction: staged,
          reply: `تم تجهيز فاتورة بيع لـ «${prodName}» بمبلغ ${total} ج.م (${selectedMethod === 'cash' ? 'كاش بالخزنة' : selectedMethod === 'wallet' ? `محفظة ${pData.paymentAccountName || ''}` : 'آجل'}). راجع التفاصيل وتأكيد التنفيذ.`,
          contextState: currentContext,
          shopContext,
        });
      }

      if (pending.intent === 'record_purchase') {
        if (selectedMethod === 'debt' && !pData.supplierId && !pData.supplierName) {
          currentContext.pendingClarification = {
            intent: 'record_purchase',
            missingField: 'supplier_name',
            question: 'لتسجيل الشراء الآجل، يرجى ذكر اسم المورد:',
            options: suppliersList.slice(0, 4).map((s) => s.name),
            partialData: { ...pData, paymentMethod: 'debt' },
          };
          return {
            reply: 'لتسجيل فاتورة الشراء آجل، من هو المورد؟',
            transcription: rawText,
            detectedIntent: 'clarification',
            stagedAction: null,
            contextState: currentContext,
            clarificationQuestion: {
              id: 'supplier_name',
              field: 'supplier_name',
              text: 'من هو المورد؟',
              options: suppliersList.slice(0, 4).map((s) => s.name),
            },
            isSimulated: true,
          };
        }

        const total = pData.total;
        const qty = pData.quantity || 1;
        const unitCost = pData.unitCost || Math.round((total / qty) * 100) / 100;
        const isCredit = selectedMethod === 'debt';
        const paidAmt = isCredit ? 0 : total;
        const remainingDue = total - paidAmt;
        const accountId = selectedMethod === 'wallet' ? (pData.paymentAccountId || 'acc_voda_cash') : 'acc_cash';

        const staged: AIStagedAction = {
          actionType: 'purchase',
          summary: `فاتورة شراء: ${qty} × «${pData.productName}» بإجمالي ${total} ج.م (${isCredit ? `آجل للمورد ${pData.supplierName}` : 'مسددة'})`,
          payload: {
            supplierId: pData.supplierId,
            supplierName: pData.supplierName || 'مورد عام',
            items: [
              {
                productId: pData.productId || 'prod_' + Date.now(),
                productName: pData.productName,
                quantity: qty,
                unitCost,
                sellingPrice: pData.sellingPrice || Math.round(unitCost * 1.3),
                total,
              },
            ],
            subtotal: total,
            discount: 0,
            total,
            paidAmount: paidAmt,
            remainingDue,
            paymentAccountId: accountId,
            notes: `فاتورة مشتريات عبر المساعد: ${pData.productName}`,
          },
          requiresReview: true,
          confidenceScore: 0.96,
        };

        currentContext.pendingClarification = null;
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'purchase',
          stagedAction: staged,
          reply: `تم تجهيز فاتورة شراء لـ «${pData.productName}» بمبلغ ${total} ج.م. راجع البيانات واعتمد التسجيل.`,
          contextState: currentContext,
          shopContext,
        });
      }
    }

    // B. Pending Wallet Selection
    if (pending.missingField === 'wallet_select') {
      const matchedWallet = findMatchingWallet(text, accountsList);
      if (!matchedWallet) {
        return {
          reply: 'لم أتعرف على اسم المحفظة. يرجى اختيار محفظة من المحافظ المسجلة:',
          transcription: rawText,
          detectedIntent: 'clarification',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'wallet_select',
            field: 'wallet_select',
            text: 'اختر المحفظة المطلوبة:',
            options: wallets.map((w) => w.name),
          },
          isSimulated: true,
        };
      }

      if (pending.intent === 'record_sale') {
        const total = pData.price;
        const qty = pData.quantity || 1;
        const unitPrice = pData.unitPrice || Math.round((total / qty) * 100) / 100;
        const staged: AIStagedAction = {
          actionType: 'sale',
          summary: `فاتورة بيع: ${qty > 1 ? `${qty} × ` : ''}«${pData.productName}» بمبلغ ${total} ج.م (تحويل على ${matchedWallet.name})`,
          payload: {
            customerName: pData.customerName || 'عميل نقدي',
            customerId: pData.customerId,
            items: [
              {
                productId: pData.productId || 'custom_' + Date.now(),
                productName: pData.productName,
                quantity: qty,
                unitPrice,
                costPrice: pData.costPrice || 0,
                total,
              },
            ],
            subtotal: total,
            discount: 0,
            total,
            paidAmount: total,
            remainingDebt: 0,
            paymentMethod: 'wallet',
            paymentAccountId: matchedWallet.id,
            notes: `بيع عبر المساعد على محفظة ${matchedWallet.name}`,
          },
          requiresReview: true,
          confidenceScore: 0.98,
        };
        currentContext.pendingClarification = null;
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'sale',
          stagedAction: staged,
          reply: `تم تجهيز فاتورة بيع «${pData.productName}» بمبلغ ${total} ج.م وتوجيه المبلغ إلى محفظة «${matchedWallet.name}». راجع واعتمد العملية.`,
          contextState: currentContext,
          shopContext,
        });
      }

      if (pending.intent === 'debt_collection') {
        const staged: AIStagedAction = {
          actionType: 'debt_collection',
          summary: `تحصيل مديونية من «${pData.customerName}» بقيمة ${pData.amount} ج.م إلى ${matchedWallet.name}`,
          payload: {
            customerId: pData.customerId,
            customerName: pData.customerName,
            amount: pData.amount,
            accountId: matchedWallet.id,
            notes: `تحصيل عبر المساعد على ${matchedWallet.name}`,
          },
          requiresReview: true,
          confidenceScore: 0.97,
        };
        currentContext.pendingClarification = null;
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'debt_collection',
          stagedAction: staged,
          reply: `تم تجهيز تحصيل ${pData.amount} ج.م من «${pData.customerName}» إلى محفظة «${matchedWallet.name}». اضغط اعتماد للتنفيذ.`,
          contextState: currentContext,
          shopContext,
        });
      }
    }

    // C. Pending Expense Category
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

      const amt = pData.amount;
      const accountId = pData.accountId || 'acc_cash';
      const accObj = accountsList.find((a) => a.id === accountId);
      const staged: AIStagedAction = {
        actionType: 'expense',
        summary: `تسجيل مصروف: «${title}» بقيمة ${amt} ج.م من ${accObj?.name || 'الخزنة النقدية'}`,
        payload: {
          title,
          amount: amt,
          category: cat,
          accountId,
          notes: `مسجل عبر المساعد: ${title} بقيمة ${amt} ج.م`,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };

      currentContext.pendingClarification = null;
      currentContext.lastActionType = 'expense';
      currentContext.lastAmount = amt;

      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'expense',
        stagedAction: staged,
        reply: `هسجل مصروف ${amt} جنيه (${title}) مخصوماً من ${accObj?.name || 'الخزنة'}، أوافق؟`,
        contextState: currentContext,
        shopContext,
      });
    }

    // D. Pending Customer Name (for Debt, Sale, or Collection)
    if (pending.missingField === 'customer_name') {
      const cust = findMatchingCustomer(text, customersList);
      const custName = cust ? cust.name : text.trim();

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
            phone: cust?.phone || 'غير مسجل',
            notes: `مديونية مسجلة عبر المساعد للعميل: ${custName}`,
          },
          requiresReview: true,
          confidenceScore: 0.96,
        };

        currentContext.pendingClarification = null;
        currentContext.activeCustomer = { id: cust?.id, name: custName, balanceDebt: (cust?.balanceDebt || 0) + amt };

        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'record_debt',
          stagedAction: staged,
          reply: `تم تجهيز تسجيل مديونية ${amt} جنيه على العميل «${custName}». اضغط تأكيد لتسجيلها رسمياً.`,
          contextState: currentContext,
          shopContext,
        });
      }

      if (pending.intent === 'record_sale') {
        const total = pData.price;
        const qty = pData.quantity || 1;
        const unitPrice = pData.unitPrice || Math.round((total / qty) * 100) / 100;
        const staged: AIStagedAction = {
          actionType: 'sale',
          summary: `فاتورة بيع آجل: «${pData.productName}» بمبلغ ${total} ج.م على حساب «${custName}»`,
          payload: {
            customerName: custName,
            customerId: cust?.id,
            items: [
              {
                productId: pData.productId || 'custom_' + Date.now(),
                productName: pData.productName,
                quantity: qty,
                unitPrice,
                costPrice: pData.costPrice || 0,
                total,
              },
            ],
            subtotal: total,
            discount: 0,
            total,
            paidAmount: 0,
            remainingDebt: total,
            paymentMethod: 'debt',
            paymentAccountId: 'acc_cash',
            notes: `بيع آجل عبر المساعد للعميل ${custName}`,
          },
          requiresReview: true,
          confidenceScore: 0.96,
        };
        currentContext.pendingClarification = null;
        currentContext.activeCustomer = { id: cust?.id, name: custName, balanceDebt: (cust?.balanceDebt || 0) + total };
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'sale',
          stagedAction: staged,
          reply: `تم تجهيز فاتورة بيع آجل لـ «${pData.productName}» بمبلغ ${total} ج.م على حساب العميل «${custName}». راجع واعتمد العملية.`,
          contextState: currentContext,
          shopContext,
        });
      }

      if (pending.intent === 'debt_collection') {
        if (!cust) {
          return {
            reply: `لم أجد عميلاً مسجلاً باسم «${custName}». يرجى اختيار اسم العميل من القائمة أو التأكد من الاسم:`,
            transcription: rawText,
            detectedIntent: 'debt_collection',
            stagedAction: null,
            contextState: currentContext,
            clarificationQuestion: {
              id: 'customer_name',
              field: 'customer_name',
              text: 'اختر العميل الذي قام بالسداد:',
              options: customersList.filter((c) => c.balanceDebt > 0).slice(0, 5).map((c) => c.name),
            },
            isSimulated: true,
          };
        }

        const staged: AIStagedAction = {
          actionType: 'debt_collection',
          summary: `تحصيل دفعة مديونية من «${cust.name}» بقيمة ${pData.amount} ج.م`,
          payload: {
            customerId: cust.id,
            customerName: cust.name,
            amount: pData.amount,
            accountId: pData.accountId || 'acc_cash',
            notes: `تحصيل مديونية عبر المساعد من ${cust.name}`,
          },
          requiresReview: true,
          confidenceScore: 0.97,
        };
        currentContext.pendingClarification = null;
        currentContext.activeCustomer = { id: cust.id, name: cust.name, balanceDebt: cust.balanceDebt };
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'debt_collection',
          stagedAction: staged,
          reply: `تم تجهيز تحصيل ${pData.amount} ج.م من «${cust.name}». اضغط اعتماد للتنفيذ.`,
          contextState: currentContext,
          shopContext,
        });
      }
    }

    // E. Pending Amount
    if (pending.missingField === 'amount') {
      const amt = parseEgyptianNumber(text);
      if (!amt || amt <= 0) {
        return {
          reply: 'لم أتمكن من قراءة الرقم بوضوح. يرجى كتابة المبلغ بالأرقام (مثال: 350).',
          transcription: rawText,
          detectedIntent: 'clarification',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'amount',
            field: 'amount',
            text: pending.question,
            options: [],
          },
          isSimulated: true,
        };
      }

      if (pending.intent === 'record_sale') {
        currentContext.pendingClarification = null;
        const synthetic = `بعت ${pData.quantity > 1 ? pData.quantity + ' ' : ''}${pData.productName} بـ ${amt}${pData.paymentMethod === 'cash' ? ' كاش' : pData.paymentMethod === 'wallet' ? ' محفظة' : pData.paymentMethod === 'debt' ? ' آجل' : ''}${pData.customerName ? ' للعميل ' + pData.customerName : ''}`;
        return processAssistantMessageLocally(synthetic, currentContext, shopContext);
      }

      if (pending.intent === 'record_expense') {
        currentContext.pendingClarification = null;
        return processAssistantMessageLocally(`صرفت ${amt} ${pData.title || 'مصروف'}`, currentContext, shopContext);
      }

      if (pending.intent === 'debt_collection') {
        currentContext.pendingClarification = null;
        return processAssistantMessageLocally(`حصلت من ${pData.customerName} ${amt}`, currentContext, shopContext);
      }
    }

    // F. Pending Invoice Selection (for return_sale or update_sale)
    if (pending.missingField === 'invoice_select') {
      const invNumMatch = text.match(/(INV-\d+|\d+)/i);
      const candidates: any[] = pData.candidates || salesInvoices;
      const chosen = candidates.find(
        (inv) =>
          (invNumMatch && String(inv.invoiceNumber || '').toLowerCase().includes(invNumMatch[1].toLowerCase())) ||
          normalizeArabic(text).includes(normalizeArabic(inv.customerName || ''))
      );

      if (!chosen) {
        return {
          reply: 'لم أتعرف على الفاتورة المختارة. يرجى الضغط على إحدى الفواتير المعروضة أو كتابة رقمها:',
          transcription: rawText,
          detectedIntent: pending.intent,
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'invoice_select',
            field: 'invoice_select',
            text: 'اختر الفاتورة:',
            options: pending.options || [],
          },
          isSimulated: true,
        };
      }

      currentContext.pendingClarification = null;
      currentContext.lastInvoiceId = chosen.id;
      currentContext.lastInvoiceNumber = chosen.invoiceNumber;

      if (pending.intent === 'return_sale') {
        const staged: AIStagedAction = {
          actionType: 'return_sale',
          summary: `تسجيل مرتجع لفاتورة البيع رقم ${chosen.invoiceNumber} للعميل «${chosen.customerName}» بمبلغ ${chosen.total} ج.م`,
          payload: {
            invoiceId: chosen.id,
            invoiceNumber: chosen.invoiceNumber,
            customerName: chosen.customerName,
            total: chosen.total,
            items: chosen.items,
            reason: pData.reason || `مرتجع عبر المساعد الذكي`,
          },
          requiresReview: true,
          requiresReason: true,
          confidenceScore: 0.96,
        };
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'return_sale',
          stagedAction: staged,
          reply: `تم اختيار الفاتورة ${chosen.invoiceNumber} للعميل «${chosen.customerName}» (${chosen.total} ج.م). اضغط تأكيد لتسجيل المرتجع.`,
          contextState: currentContext,
          shopContext,
        });
      }

      if (pending.intent === 'update_sale') {
        const newTotal = pData.newTotal;
        const reason = pData.reason || 'تعديل عبر المساعد الذكي';
        if (!newTotal) {
          return {
            reply: `تم تحديد الفاتورة ${chosen.invoiceNumber} (الإجمالي الحالي: ${chosen.total} ج.م). ما التعديل المطلوب وما سببه؟`,
            transcription: rawText,
            detectedIntent: 'update_sale',
            stagedAction: null,
            contextState: currentContext,
            clarificationQuestion: null,
            isSimulated: true,
          };
        }
        const staged: AIStagedAction = {
          actionType: 'update_sale',
          summary: `تعديل فاتورة ${chosen.invoiceNumber}: الإجمالي من ${chosen.total} إلى ${newTotal} ج.م (السبب: ${reason})`,
          payload: {
            invoiceId: chosen.id,
            invoiceNumber: chosen.invoiceNumber,
            previousTotal: chosen.total,
            total: newTotal,
            paidAmount: chosen.paymentMethod === 'debt' ? 0 : newTotal,
            remainingDebt: chosen.paymentMethod === 'debt' ? newTotal : 0,
            editReason: reason,
          },
          requiresReview: true,
          requiresReason: true,
          impactPreview: {
            beforeSnapshot: { total: chosen.total, paidAmount: chosen.paidAmount, remainingDebt: chosen.remainingDebt },
            afterSnapshot: { total: newTotal, paidAmount: chosen.paymentMethod === 'debt' ? 0 : newTotal, remainingDebt: chosen.paymentMethod === 'debt' ? newTotal : 0 },
          },
          confidenceScore: 0.95,
        };
        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'update_sale',
          stagedAction: staged,
          reply: `تم تجهيز تعديل الفاتورة ${chosen.invoiceNumber} من ${chosen.total} إلى ${newTotal} ج.م. راجع القيم قبل وبعد واضغط تأكيد.`,
          contextState: currentContext,
          shopContext,
        });
      }
    }

    // G. Pending Transaction Selection (for cancellation)
    if (pending.missingField === 'transaction_select' && pending.intent === 'cancel_expense') {
      const candidates: any[] = pData.candidates || expensesList;
      const amt = parseEgyptianNumber(text);
      const chosen = candidates.find(
        (e) =>
          (amt && Math.abs(Number(e.amount) - amt) < 1) ||
          normalizeArabic(text).includes(normalizeArabic(e.title || ''))
      );
      if (!chosen) {
        return {
          reply: 'يرجى تحديد المصروف المراد إلغاؤه من الخيارات:',
          transcription: rawText,
          detectedIntent: 'cancel_transaction',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: {
            id: 'transaction_select',
            field: 'transaction_select',
            text: 'أي مصروف تريد إلغاءه؟',
            options: pending.options || [],
          },
          isSimulated: true,
        };
      }
      currentContext.pendingClarification = null;
      const staged: AIStagedAction = {
        actionType: 'cancel_transaction',
        summary: `إلغاء مصروف «${chosen.title}» بقيمة ${chosen.amount} ج.م ورد المبلغ للحساب`,
        payload: {
          targetType: 'expense',
          targetId: chosen.id,
          title: chosen.title,
          amount: chosen.amount,
          reason: pData.reason || 'إلغاء عبر المساعد الذكي',
        },
        requiresReview: true,
        requiresReason: true,
        impactPreview: {
          beforeSnapshot: { status: chosen.status || 'active', amount: chosen.amount },
          afterSnapshot: { status: 'cancelled', refundedAmount: chosen.amount },
        },
        confidenceScore: 0.95,
      };
      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'cancel_transaction',
        stagedAction: staged,
        reply: `تم تجهيز إلغاء مصروف «${chosen.title}» (${chosen.amount} ج.م) ورد المبلغ. اضغط تأكيد للاعتماد.`,
        contextState: currentContext,
        shopContext,
      });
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
    const liveCust = cust.id
      ? customersList.find((c) => c.id === cust.id)
      : findMatchingCustomer(cust.name, customersList);
    const resolvedId = liveCust?.id || cust.id;
    const baseDebt = liveCust ? Number(liveCust.balanceDebt || 0) : (currentContext.lastAmount ?? cust.balanceDebt ?? 0);
    const newTotal = isDecrement ? Math.max(0, baseDebt - delta) : baseDebt + delta;

    const staged: AIStagedAction = {
      actionType: resolvedId ? 'add_customer_debt' : 'add_customer',
      summary: `تعديل مديونية العميل «${cust.name}»: ${isDecrement ? 'خصم' : 'زيادة'} ${delta} ج.م (الإجمالي يصبح: ${newTotal} ج.م)`,
      payload: {
        customerId: resolvedId,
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
    currentContext.activeCustomer = { id: resolvedId, name: cust.name, balanceDebt: newTotal };

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'modify_debt',
      stagedAction: staged,
      reply: `تمام، تم فهم أن المقصود هو نفس العميل «${cust.name}». تم ${isDecrement ? 'خصم' : 'إضافة'} ${delta} جنيه لتصبح المديونية ${newTotal} جنيه إجمالاً. اضغط تأكيد للاعتماد.`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 2. Contextual Pronoun Sale: "بعتله جراب بـ 150"
  // ----------------------------------------------------
  if (/(?:بعتله|سجلتله|اديتله|اديته)\s+/i.test(text) && currentContext.activeCustomer) {
    const parsedAmt = parseEgyptianNumber(text);
    const cust = currentContext.activeCustomer;
    const liveCust = cust.id ? customersList.find((c) => c.id === cust.id) : findMatchingCustomer(cust.name, customersList);
    const { quantity } = parseEgyptianQuantity(text);

    let prodName = text
      .replace(/بعتله|سجلتله|اديتله|اديته|النهارده|امبارح|كاش|نقدي|اجل|آجل|محفظة|فودافون|انستاباي/gi, ' ')
      .replace(/(?:^|\s)(?:بـ|ب)(?=\s|\d|$)/gi, ' ')
      .replace(/(?:جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!prodName) prodName = 'صنف مباع';

    const matchedProd = findMatchingProduct(prodName, productsList);
    const finalProdName = matchedProd ? matchedProd.name : prodName;

    if (!parsedAmt) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'amount',
        question: `ما هو سعر بيع «${finalProdName}» للعميل «${cust.name}»؟`,
        options: matchedProd?.sellingPrice ? [String(matchedProd.sellingPrice)] : [],
        partialData: {
          productName: finalProdName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          quantity,
          customerName: cust.name,
          customerId: liveCust?.id || cust.id,
        },
      };
      return {
        reply: `ما هو سعر بيع «${finalProdName}» للعميل «${cust.name}»؟`,
        transcription: rawText,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: `ما هو سعر بيع «${finalProdName}» للعميل «${cust.name}»؟`,
          options: matchedProd?.sellingPrice ? [String(matchedProd.sellingPrice)] : [],
        },
        isSimulated: true,
      };
    }

    const hasCash = /كاش|نقدي|درج/i.test(normText);
    const hasCredit = /اجل|آجل|دين|على الحساب|علي الحساب|شكك/i.test(normText);
    const hasWallet = /محفظة|محفظه|فودافون|انستا|اورنج|اتصالات/i.test(normText);

    if (!hasCash && !hasCredit && !hasWallet) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'payment_method',
        question: `هل عملية البيع لـ «${cust.name}» بـ ${parsedAmt} ج.م كانت كاش أم آجل على حسابه؟`,
        options: ['كاش بالدرج', 'آجل على حسابه', 'محفظة إلكترونية'],
        partialData: {
          productName: finalProdName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          quantity,
          unitPrice: Math.round((parsedAmt / quantity) * 100) / 100,
          price: parsedAmt,
          customerName: cust.name,
          customerId: liveCust?.id || cust.id,
        },
      };

      return {
        reply: `فهمت أنك بعت «${finalProdName}» لـ «${cust.name}» بـ ${parsedAmt} ج.م. الدفع كان كاش ولا آجل على حسابه ولا محفظة؟`,
        transcription: rawText,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'payment_method',
          field: 'payment_method',
          text: 'الدفع كان كاش ولا محفظة ولا آجل؟',
          options: ['كاش بالدرج', 'آجل على حسابه', 'محفظة إلكترونية'],
        },
        isSimulated: true,
      };
    }

    const isCredit = hasCredit;
    const paymentMethod = hasCash ? 'cash' : hasWallet ? 'wallet' : 'debt';
    const matchedWallet = hasWallet ? findMatchingWallet(text, accountsList) : null;
    if (hasWallet && !matchedWallet && wallets.length > 1) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'wallet_select',
        question: 'على أي محفظة تم التحويل؟',
        options: wallets.map((w) => w.name),
        partialData: {
          productName: finalProdName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          quantity,
          unitPrice: Math.round((parsedAmt / quantity) * 100) / 100,
          price: parsedAmt,
          customerName: cust.name,
          customerId: liveCust?.id || cust.id,
          paymentMethod: 'wallet',
        },
      };
      return {
        reply: 'على أي محفظة إلكترونية تم استلام المبلغ؟',
        transcription: rawText,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'wallet_select',
          field: 'wallet_select',
          text: 'اختر المحفظة:',
          options: wallets.map((w) => w.name),
        },
        isSimulated: true,
      };
    }

    const paidAmount = isCredit ? 0 : parsedAmt;
    const remainingDebt = parsedAmt - paidAmount;
    const unitPrice = Math.round((parsedAmt / quantity) * 100) / 100;

    const staged: AIStagedAction = {
      actionType: 'sale',
      summary: `فاتورة بيع لـ «${cust.name}»: ${quantity > 1 ? `${quantity} × ` : ''}«${finalProdName}» بمبلغ ${parsedAmt} ج.م (${isCredit ? 'آجل مضاف لمديونيته' : hasWallet ? `محفظة ${matchedWallet?.name || ''}` : 'مسدد كاش'})`,
      payload: {
        customerName: cust.name,
        customerId: liveCust?.id || cust.id,
        items: [
          {
            productId: matchedProd?.id || 'custom_' + Date.now(),
            productName: finalProdName,
            quantity,
            unitPrice,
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
        paymentAccountId: hasWallet ? (matchedWallet?.id || wallets[0]?.id || 'acc_voda_cash') : 'acc_cash',
        notes: `مبيعات مسجلة للعميل ${cust.name}: ${finalProdName} بـ ${parsedAmt}`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastActionType = 'sale';
    currentContext.lastAmount = parsedAmt;

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'sale',
      stagedAction: staged,
      reply: `تم تجهيز فاتورة بيع لـ «${finalProdName}» للعميل «${cust.name}» بمبلغ ${parsedAmt} ج.م (${isCredit ? 'آجل على حسابه' : hasWallet ? `محفظة ${matchedWallet?.name || ''}` : 'كاش'}). يرجى المراجعة والتأكيد.`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 2.5 Search Transactions / History
  // ----------------------------------------------------
  if (/(?:اخر عمليات|آخر عمليات|عمليات النهارده|فواتير النهارده|سجل العمليات|فواتير العميل|بحث في العمليات|ابحث في الفواتير)/i.test(normText)) {
    const perm = checkAssistantPermission(currentUser, 'search_transactions');
    if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);

    const amt = parseEgyptianNumber(text);
    const kind: 'all' | 'sales' | 'purchases' | 'expenses' | 'wallets' =
      normText.includes('مصروف') || normText.includes('مصاريف')
        ? 'expenses'
        : normText.includes('شراء') || normText.includes('مشتريات')
        ? 'purchases'
        : normText.includes('محفظ') || normText.includes('فودافون') || normText.includes('انستا')
        ? 'wallets'
        : normText.includes('فواتير') || normText.includes('مبيعات')
        ? 'sales'
        : 'all';

    const cleanQ = text
      .replace(/(?:اخر عمليات|آخر عمليات|عمليات النهارده|فواتير النهارده|سجل العمليات|فواتير العميل|بحث في العمليات|ابحث في الفواتير|فواتير|عمليات)/gi, ' ')
      .trim();

    const hits = searchTransactionsTool({ query: cleanQ, amount: amt, kind, limit: 8 }, shopContext);
    if (hits.length === 0) {
      return {
        reply: 'لم أجد عمليات مطابقة في السجلات الحالية.',
        transcription: rawText,
        detectedIntent: 'search_transactions',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        searchResults: [],
        isSimulated: true,
      };
    }

    const lines = hits.map((h, i) => `${i + 1}. ${h.title} — ${h.amount.toLocaleString()} ج.م (${h.status})`).join('\n');
    return {
      reply: `نتائج البحث في العمليات (${hits.length}):\n${lines}`,
      transcription: rawText,
      detectedIntent: 'search_transactions',
      stagedAction: null,
      contextState: currentContext,
      clarificationQuestion: null,
      searchResults: hits.map(({ raw: _raw, ...rest }) => rest),
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 2.7 Search Customer / Customer Balance Query
  // ----------------------------------------------------
  if (
    /(?:عليه كام|حسابه كام|حساب العميل|دور علي عميل|دور على عميل|ابحث عن عميل|بيانات العميل|رصيد العميل)/i.test(normText) ||
    (/(?:كام|ايه)\s+علي\s+/i.test(normText) && !normText.includes('بيع'))
  ) {
    const perm = checkAssistantPermission(currentUser, 'search_customer');
    if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);

    const queryPart = text
      .replace(/(?:عليه كام|حسابه كام|حساب العميل|دور على عميل|ابحث عن عميل|بيانات العميل|رصيد العميل|كام على|العميل|عميل)/gi, ' ')
      .replace(/[؟?]/g, '')
      .trim();

    const matches = queryPart
      ? searchCustomersTool(queryPart, shopContext)
      : currentContext.activeCustomer
      ? searchCustomersTool(currentContext.activeCustomer.name, shopContext)
      : [];

    if (matches.length === 0) {
      return {
        reply: queryPart
          ? `لم أجد عميلاً مسجلاً باسم «${queryPart}». هل تريد إضافته كعميل جديد؟`
          : 'من هو العميل الذي تريد الاستعلام عن حسابه؟',
        transcription: rawText,
        detectedIntent: 'search_customer',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    if (matches.length === 1) {
      const c = matches[0];
      currentContext.activeCustomer = { id: c.id, name: c.name, balanceDebt: c.balanceDebt };
      return {
        reply: `بيانات العميل «${c.name}»:\n• المديونية الحالية: ${c.balanceDebt.toLocaleString()} ج.م\n• الهاتف: ${c.phone}\n• عدد الفواتير: ${c.recentInvoicesCount}`,
        transcription: rawText,
        detectedIntent: 'search_customer',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        searchResults: matches,
        isSimulated: true,
      };
    }

    const lines = matches.slice(0, 6).map((c, i) => `${i + 1}. ${c.name} — مديونية: ${c.balanceDebt.toLocaleString()} ج.م (${c.phone})`).join('\n');
    return {
      reply: `وجدت ${matches.length} عملاء مطابقين:\n${lines}`,
      transcription: rawText,
      detectedIntent: 'search_customer',
      stagedAction: null,
      contextState: currentContext,
      clarificationQuestion: null,
      searchResults: matches,
      isSimulated: true,
    };
  }

  // ----------------------------------------------------
  // 3. Live Reporting Queries (Permission-Checked, Zero Guessing)
  // ----------------------------------------------------
  if (
    /(?:مبيعات|ارباح|كسبت|سيوله|فلوس|كام في الخزنه|رصيد الخزنه|رصيد المحافظ|ارصده المحافظ|رصيد الدرج|الديون اللي لينا|مديونيات العملاء|نواقص المخزون|المصاريف النهارده|مصروفات الشهر)/i.test(
      normText
    ) ||
    (/(?:كام|عرفني|قولي|تقرير|موقف)\s+/i.test(normText) &&
      /(?:النهارده|امبارح|امس|الاسبوع|اسبوع|الشهر|شهر|خزنه|درج|محفظ|محافظ|ديون|ارباح|مبيعات|مصاريف)/i.test(normText))
  ) {
    // A. Treasury & Liquidity
    if (/(?:خزنه|درج|سيوله|فلوس|محافظ|محفظه)/i.test(normText) && !normText.includes('مبيعات') && !normText.includes('ديون')) {
      const perm = checkAssistantPermission(currentUser, 'get_cash_balance');
      if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);

      let rText = '';
      if (/(?:خزنه|درج)/i.test(normText) && !normText.includes('محاف')) {
        rText = `رصيد خزنة الدرج النقدية الحالي هو: ${reports.cashBalance.toLocaleString()} ج.م نقداً.`;
      } else if (/(?:محافظ|محفظه)/i.test(normText) && !normText.includes('خزن')) {
        const walletLines = reports.walletsList.map((w) => `• ${w.name}: ${w.balance.toLocaleString()} ج.م`).join('\n');
        rText = `إجمالي أرصدة المحافظ الإلكترونية بالمحل: ${reports.walletsBalance.toLocaleString()} ج.م (${reports.walletsCount} محفظة)${walletLines ? `\n${walletLines}` : ''}`;
      } else {
        const walletLines = reports.walletsList.map((w) => `  - ${w.name}: ${w.balance.toLocaleString()} ج.م`).join('\n');
        rText = `إجمالي السيولة المتاحة بالمحل: ${reports.totalLiquidity.toLocaleString()} ج.م.\n• نقدية بالخزنة: ${reports.cashBalance.toLocaleString()} ج.م\n• المحافظ الإلكترونية: ${reports.walletsBalance.toLocaleString()} ج.م${walletLines ? `\n${walletLines}` : ''}\n• حسابات فوري: ${reports.fawryBalance.toLocaleString()} ج.م\n• الكارت الأصفر: ${reports.yellowBalance.toLocaleString()} ج.م`;
      }

      return {
        reply: rText,
        transcription: rawText,
        detectedIntent: 'report_liquidity',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: reports,
        isSimulated: true,
      };
    }

    // B. Today's or Yesterday's Sales
    if (/(?:مبيعات النهارده|مبيعات اليوم|بعنا بكام النهارده|مبيعات امبارح|مبيعات أمس)/i.test(normText)) {
      const perm = checkAssistantPermission(currentUser, 'report_sales_today');
      if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);

      const isYesterday = /امبارح|أمس/i.test(normText);
      if (isYesterday) {
        return {
          reply: `إجمالي مبيعات أمس: ${reports.yesterdaySalesTotal.toLocaleString()} ج.م (عدد الفواتير: ${reports.yesterdaySalesCount} فاتورة).`,
          transcription: rawText,
          detectedIntent: 'report_sales_yesterday',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: null,
          reportData: { yesterdaySalesTotal: reports.yesterdaySalesTotal, count: reports.yesterdaySalesCount },
          isSimulated: true,
        };
      }

      return {
        reply: `إجمالي مبيعات اليوم: ${reports.todaySalesTotal.toLocaleString()} ج.م (عدد الفواتير: ${reports.todaySalesCount} فاتورة).`,
        transcription: rawText,
        detectedIntent: 'report_sales_today',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: { todaySalesTotal: reports.todaySalesTotal, count: reports.todaySalesCount },
        isSimulated: true,
      };
    }

    // C. Profits (Weekly / Monthly)
    if (/(?:كسبت كام|ارباح الاسبوع|أرباح الأسبوع|صافي ربح|ارباحنا|تقرير الشهر|مبيعات الشهر)/i.test(normText)) {
      const perm = checkAssistantPermission(currentUser, 'report_weekly_profit');
      if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);

      if (normText.includes('الشهر') || normText.includes('شهر')) {
        const rText = `ملخص الشهر الحالي:\n• إجمالي المبيعات: ${reports.monthSalesTotal.toLocaleString()} ج.م\n• أرباح المبيعات: ${reports.monthSalesProfit.toLocaleString()} ج.م\n• إجمالي المشتريات: ${reports.monthPurchasesTotal.toLocaleString()} ج.م\n• المصروفات التشغيلية: ${reports.monthExpenses.toLocaleString()} ج.م`;
        return {
          reply: rText,
          transcription: rawText,
          detectedIntent: 'report_monthly_summary',
          stagedAction: null,
          contextState: currentContext,
          clarificationQuestion: null,
          reportData: reports,
          isSimulated: true,
        };
      }

      const rText = `صافي أرباح المحل خلال آخر 7 أيام هو: ${reports.totalWeekNetProfit.toLocaleString()} ج.م.\nتفصيل الأرباح:\n• أرباح مبيعات البضاعة: ${reports.weekSalesProfit.toLocaleString()} ج.م (من مبيعات إجمالية ${reports.weekSalesTotal.toLocaleString()} ج.م)\n• عمولات تحويل المحافظ وفوري: ${reports.weekWalletProfits.toLocaleString()} ج.م\n• أرباح الصيانة وقطع الغيار: ${reports.weekMaintenanceProfits.toLocaleString()} ج.م\n• خصم المصروفات التشغيلية: -${reports.weekExpenses.toLocaleString()} ج.م`;
      return {
        reply: rText,
        transcription: rawText,
        detectedIntent: 'report_weekly_profit',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: reports,
        isSimulated: true,
      };
    }

    // D. Expenses report
    if (/(?:مصاريف النهارده|مصروفات النهارده|مصروفات الشهر|تقرير المصروفات)/i.test(normText)) {
      const perm = checkAssistantPermission(currentUser, 'report_expenses');
      if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);
      return {
        reply: `ملخص المصروفات التشغيلية:\n• مصروفات اليوم: ${reports.todayExpenses.toLocaleString()} ج.م\n• مصروفات آخر 7 أيام: ${reports.weekExpenses.toLocaleString()} ج.م\n• مصروفات الشهر الحالي: ${reports.monthExpenses.toLocaleString()} ج.م`,
        transcription: rawText,
        detectedIntent: 'report_expenses',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        reportData: { todayExpenses: reports.todayExpenses, weekExpenses: reports.weekExpenses, monthExpenses: reports.monthExpenses },
        isSimulated: true,
      };
    }

    // E. Low Stock Report
    if (/(?:نواقص المخزون|اصناف ناقصه)/i.test(normText)) {
      const perm = checkAssistantPermission(currentUser, 'report_low_stock');
      if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);
      const list = reports.lowStockProducts
        .map((p: any) => `• ${p.name}: متبقي ${p.stockQuantity} قطعة`)
        .join('\n');
      return {
        reply:
          reports.lowStockCount > 0
            ? `الأصناف التي وصلت لحد التنبيه (${reports.lowStockCount} صنف):\n${list}`
            : 'المخزون مكتمل ولا توجد أصناف تحت حد التنبيه حالياً.',
        transcription: rawText,
        detectedIntent: 'report_low_stock',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    // F. Customer Debts
    if (/(?:ديون|مديونيات|فلوسنا بره|علي الناس كام)/i.test(normText)) {
      const perm = checkAssistantPermission(currentUser, 'report_customer_debts');
      if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);
      const topDebtors = customersList
        .filter((c) => Number(c.balanceDebt || 0) > 0)
        .sort((a, b) => Number(b.balanceDebt) - Number(a.balanceDebt))
        .slice(0, 5)
        .map((c) => `• ${c.name}: ${Number(c.balanceDebt).toLocaleString()} ج.م`)
        .join('\n');
      return {
        reply: `إجمالي مديونيات العملاء المستحقة للمحل هو: ${reports.totalCustomerDebts.toLocaleString()} ج.م.${topDebtors ? `\nأبرز المديونيات:\n${topDebtors}` : ''}`,
        transcription: rawText,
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
  const isExplicitAddCustomer =
    (normText.includes('عميل') || normText.includes('زبون')) &&
    (normText.includes('ضيف') ||
      normText.includes('سجل') ||
      normText.includes('جديد') ||
      normText.includes('اضف') ||
      normText.includes('انشئ'));

  if (
    !isExplicitAddCustomer &&
    (/(?:عليه|مديونيه|دين|له دين)\s+\d+/i.test(normText) ||
      (/\d+\s+(?:جنيه|ج\.م)?\s*(?:دين|مديونيه|عليه)/i.test(normText) && !normText.includes('بعت')))
  ) {
    const parsedAmt = parseEgyptianNumber(text);
    if (parsedAmt) {
      const rawName = text
        .replace(/(?:و?مديونية|و?مديونيه|و?عليه|و?له|و?دين|و?سجل|و?ضيف|و?جنيه|و?ج\.م|\d+)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const matchedCust = findMatchingCustomer(rawName, customersList);
      const custName = matchedCust ? matchedCust.name : rawName;

      if (!custName && !currentContext.activeCustomer) {
        currentContext.pendingClarification = {
          intent: 'record_debt',
          missingField: 'customer_name',
          question: `مين العميل اللي عليه مديونية ${parsedAmt} جنيه؟`,
          options: customersList.slice(0, 4).map((c) => c.name),
          partialData: { amount: parsedAmt },
        };

        return {
          reply: `مين العميل اللي عليه مديونية ${parsedAmt} جنيه؟`,
          transcription: rawText,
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

      const finalCustName = matchedCust ? matchedCust.name : custName || currentContext.activeCustomer!.name;
      const finalCustId = matchedCust?.id || (!custName ? currentContext.activeCustomer?.id : undefined);
      const staged: AIStagedAction = {
        actionType: finalCustId ? 'add_customer_debt' : 'add_customer',
        summary: matchedCust
          ? `تسجيل مديونية جديدة بقيمة ${parsedAmt} ج.م على العميل «${matchedCust.name}» (حسابه الحالي: ${matchedCust.balanceDebt || 0} ج.م)`
          : `إضافة عميل جديد «${finalCustName}» مع مديونية افتتاحية ${parsedAmt} ج.م`,
        payload: {
          customerId: finalCustId,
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
        id: finalCustId,
        name: finalCustName,
        balanceDebt: (matchedCust?.balanceDebt || 0) + parsedAmt,
      };
      currentContext.lastActionType = 'record_debt';
      currentContext.lastAmount = parsedAmt;

      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'record_debt',
        stagedAction: staged,
        reply: `تم تسجيل مديونية ${parsedAmt} جنيه على ${finalCustName}. اضغط تأكيد لحفظها في الحسابات.`,
        contextState: currentContext,
        shopContext,
      });
    }
  }

  // ----------------------------------------------------
  // 5. Debt Payment to Supplier: "دفعت للمورد ... 1000" / "سددت للتاجر ..."
  // ----------------------------------------------------
  if (/(?:سددت|دفعت|تحويل)\s+(?:للمورد|للتاجر|مورد|تاجر)/i.test(normText) || /(?:للمورد|للتاجر)\s+.*?(?:سداد|دفعت|سددت)/i.test(normText)) {
    const parsedAmt = parseEgyptianNumber(text);
    const cleanSup = text
      .replace(/(?:سددت|دفعت|تحويل|سداد|للمورد|للتاجر|مورد|تاجر|كاش|نقدي|فودافون|انستاباي|محفظة|جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const matchedSup = findMatchingSupplier(cleanSup, suppliersList) || currentContext.activeSupplier;
    const matchedWallet = findMatchingWallet(text, accountsList);

    if (!parsedAmt) {
      return {
        reply: 'ما هو المبلغ المدفوع للمورد؟',
        transcription: rawText,
        detectedIntent: 'debt_payment',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: 'كم المبلغ المدفوع للمورد؟',
          options: matchedSup?.balanceDue ? [String(matchedSup.balanceDue)] : [],
        },
        isSimulated: true,
      };
    }

    if (!matchedSup) {
      return {
        reply: `من هو المورد الذي تم سداد ${parsedAmt} ج.م له؟`,
        transcription: rawText,
        detectedIntent: 'debt_payment',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'supplier_name',
          field: 'supplier_name',
          text: 'اختر المورد:',
          options: suppliersList.filter((s) => Number(s.balanceDue || 0) > 0).slice(0, 4).map((s) => s.name),
        },
        isSimulated: true,
      };
    }

    const staged: AIStagedAction = {
      actionType: 'debt_payment',
      summary: `سداد مستحقات للمورد «${matchedSup.name}» بقيمة ${parsedAmt} ج.م من ${matchedWallet?.name || 'الخزنة النقدية'}`,
      payload: {
        supplierId: matchedSup.id,
        supplierName: matchedSup.name,
        amount: parsedAmt,
        accountId: matchedWallet?.id || 'acc_cash',
        notes: `سداد مورد عبر المساعد الذكي: ${parsedAmt} ج.م`,
      },
      requiresReview: true,
      confidenceScore: 0.96,
    };
    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'debt_payment',
      stagedAction: staged,
      reply: `تم تجهيز سداد ${parsedAmt} ج.م للمورد «${matchedSup.name}». راجع واعتمد العملية.`,
      contextState: { ...currentContext, activeSupplier: { id: matchedSup.id, name: matchedSup.name, balanceDue: matchedSup.balanceDue } },
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 5.5 Debt Collection: "حصلت من متولي 400" / "متولي سدد 300"
  // ----------------------------------------------------
  if (
    (/(?:حصلت|سدد|دفع|تحصيل|قبضت|سلمني)\s+/i.test(normText) && !/(?:فاتوره|كهرباء|ايجار|مياه|نت)/i.test(normText)) &&
    (normText.includes('دين') || normText.includes('من') || normText.includes('حساب') || Boolean(findMatchingCustomer(text, customersList)))
  ) {
    const parsedAmt = parseEgyptianNumber(text);
    const custName = text
      .replace(/(?:حصلت|سدد|دفع|تحصيل|قبضت|سلمني|من|دين|حساب|كاش|محفظة|فودافون|انستاباي|جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const matchedCust = findMatchingCustomer(custName || text, customersList) || currentContext.activeCustomer;
    const hasWallet = /محفظه|فودافون|انستا|اورنج|اتصالات|اكسس|زوكش/i.test(normText);
    const matchedWallet = hasWallet ? findMatchingWallet(text, accountsList) : null;

    if (!parsedAmt) {
      currentContext.pendingClarification = {
        intent: 'debt_collection',
        missingField: 'amount',
        question: 'ما هو المبلغ الذي تم تحصيله من العميل؟',
        options: matchedCust?.balanceDebt ? [String(matchedCust.balanceDebt)] : [],
        partialData: {
          customerId: matchedCust?.id,
          customerName: matchedCust?.name,
        },
      };
      return {
        reply: 'ما هو المبلغ الذي تم تحصيله من العميل؟',
        transcription: rawText,
        detectedIntent: 'debt_collection',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: 'ما هو المبلغ المحصل؟',
          options: matchedCust?.balanceDebt ? [String(matchedCust.balanceDebt)] : [],
        },
        isSimulated: true,
      };
    }

    if (!matchedCust || !matchedCust.id) {
      currentContext.pendingClarification = {
        intent: 'debt_collection',
        missingField: 'customer_name',
        question: `من هو العميل الذي قام بسداد ${parsedAmt} ج.م؟`,
        options: customersList.filter((c) => c.balanceDebt > 0).slice(0, 4).map((c) => c.name),
        partialData: { amount: parsedAmt, accountId: matchedWallet?.id || 'acc_cash' },
      };
      return {
        reply: `يرجى تحديد اسم العميل الذي قام بسداد مبلغ ${parsedAmt} ج.م بدقة.`,
        transcription: rawText,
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

    if (hasWallet && !matchedWallet && wallets.length > 1) {
      currentContext.pendingClarification = {
        intent: 'debt_collection',
        missingField: 'wallet_select',
        question: 'تم استلام التحويل على أي محفظة؟',
        options: wallets.map((w) => w.name),
        partialData: { customerId: matchedCust.id, customerName: matchedCust.name, amount: parsedAmt },
      };
      return {
        reply: `تم استلام مبلغ ${parsedAmt} ج.م من «${matchedCust.name}» على أي محفظة؟`,
        transcription: rawText,
        detectedIntent: 'debt_collection',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'wallet_select',
          field: 'wallet_select',
          text: 'اختر المحفظة:',
          options: wallets.map((w) => w.name),
        },
        isSimulated: true,
      };
    }

    const accountId = matchedWallet?.id || 'acc_cash';
    const staged: AIStagedAction = {
      actionType: 'debt_collection',
      summary: `تحصيل دفعة مديونية من «${matchedCust.name}» بقيمة ${parsedAmt} ج.م وتوريدها إلى ${matchedWallet?.name || 'الدرج'}`,
      payload: {
        customerId: matchedCust.id,
        customerName: matchedCust.name,
        amount: parsedAmt,
        accountId,
        notes: `تحصيل مديونية مسجل عبر المساعد الذكي: ${parsedAmt} ج.م`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.activeCustomer = matchedCust;
    currentContext.lastActionType = 'debt_collection';
    currentContext.lastAmount = parsedAmt;

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'debt_collection',
      stagedAction: staged,
      reply: `تم تجهيز تحصيل مبلغ ${parsedAmt} ج.م من العميل «${matchedCust.name}» وتوريده إلى ${matchedWallet?.name || 'الخزنة'}. راجع واعتمد الحركة.`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 6. Sales Intent: "النهارده بعت سماعة بـ 350 كاش" / "بعت الموبايل بـ 5000"
  // ----------------------------------------------------
  if (/(?:^|\s)(?:بعت|بيع|فاتوره بيع|طلعنا)(?:\s|$)/i.test(normText)) {
    const parsedPrice = parseEgyptianNumber(text);
    const { quantity, hasExplicitQty } = parseEgyptianQuantity(text);

    // Optional customer extraction: "للعميل متولي" / "لـ محمد علي"
    const custInTextMatch = text.match(/(?:للعميل|لعميل|لـ)\s+([^,،\n]+?)(?=\s+(?:بـ|ب\s|كاش|نقدي|اجل|آجل|محفظة|فودافون|جنيه|\d)|$)/i);
    const extractedCustName = custInTextMatch ? custInTextMatch[1].trim() : '';
    const matchedCustInText =
      (extractedCustName ? findMatchingCustomer(extractedCustName, customersList) : null) ||
      findMatchingCustomer(text, customersList);

    // Extract Product Name (excluding customer segment if found)
    let textWithoutCust = custInTextMatch ? text.replace(custInTextMatch[0], ' ') : text;
    if (matchedCustInText && !custInTextMatch) {
      textWithoutCust = textWithoutCust.replace(new RegExp(matchedCustInText.name, 'gi'), ' ');
    }

    let rawItem = textWithoutCust
      .replace(/(?:النهارده|امبارح|بعت|بيع|فاتورة بيع|طلعنا|كاش|نقدي|اجل|آجل|محفظة|محفظه|فودافون|انستاباي|اورنج|اتصالات|علي الحساب|على الحساب|شكك)/gi, ' ')
      .replace(/(?:^|\s)(?:بـ|ب)(?=\s|\d|$)/gi, ' ')
      .replace(/(?:جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawItem) rawItem = 'صنف مباع';

    const matchedProd = findMatchingProduct(rawItem, productsList);
    const prodName = matchedProd ? matchedProd.name : rawItem;

    if (!parsedPrice && !matchedProd?.sellingPrice) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'amount',
        question: `ما هو سعر بيع «${prodName}»؟`,
        options: [],
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          quantity,
          customerName: matchedCustInText?.name || extractedCustName,
          customerId: matchedCustInText?.id,
        },
      };
      return {
        reply: `ما هو سعر بيع «${prodName}»؟`,
        transcription: rawText,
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

    const totalPrice = parsedPrice || Number(matchedProd?.sellingPrice || 0) * quantity;
    const unitPrice = hasExplicitQty && parsedPrice ? Math.round((totalPrice / quantity) * 100) / 100 : totalPrice / quantity;

    // Zero-Guessing: Check Payment Method
    const hasCash = /كاش|نقدي|درج|خزنه/i.test(normText);
    const hasWallet = /محفظه|فودافون|انستا|اورنج|اتصالات|اكسس|زوكش/i.test(normText);
    const hasDebt = /اجل|آجل|دين|على الحساب|علي الحساب|شكك/i.test(normText);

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
          quantity,
          unitPrice,
          price: totalPrice,
          customerName: matchedCustInText?.name || extractedCustName,
          customerId: matchedCustInText?.id,
        },
      };

      return {
        reply: 'الدفع كان كاش ولا محفظة ولا آجل؟',
        transcription: rawText,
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
    const matchedWallet = hasWallet ? findMatchingWallet(text, accountsList) : null;

    if (hasWallet && !matchedWallet && wallets.length > 1) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'wallet_select',
        question: 'تم الدفع على أي محفظة؟',
        options: wallets.map((w) => w.name),
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          quantity,
          unitPrice,
          price: totalPrice,
          customerName: matchedCustInText?.name || extractedCustName,
          customerId: matchedCustInText?.id,
          paymentMethod: 'wallet',
        },
      };
      return {
        reply: 'تم استلام المبلغ على أي محفظة إلكترونية؟',
        transcription: rawText,
        detectedIntent: 'sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'wallet_select',
          field: 'wallet_select',
          text: 'اختر المحفظة المستلمة:',
          options: wallets.map((w) => w.name),
        },
        isSimulated: true,
      };
    }

    const paidAmount = isCredit ? 0 : totalPrice;
    const remainingDebt = totalPrice - paidAmount;

    if (isCredit && !matchedCustInText && !extractedCustName && !currentContext.activeCustomer) {
      currentContext.pendingClarification = {
        intent: 'record_sale',
        missingField: 'customer_name',
        question: 'من هو العميل لتسجيل البيع الآجل على حسابه؟',
        options: customersList.slice(0, 4).map((c) => c.name),
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          costPrice: matchedProd?.purchaseCost || 0,
          quantity,
          unitPrice,
          price: totalPrice,
          paymentMethod: 'debt',
        },
      };

      return {
        reply: 'البيع الآجل يتطلب تحديد العميل. من هو العميل؟',
        transcription: rawText,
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

    const resolvedCustomerName =
      matchedCustInText?.name || extractedCustName || currentContext.activeCustomer?.name || 'عميل نقدي';
    const resolvedCustomerId =
      matchedCustInText?.id || (!extractedCustName ? currentContext.activeCustomer?.id : undefined);
    const paymentAccountId =
      selectedMethod === 'wallet' ? (matchedWallet?.id || wallets[0]?.id || 'acc_voda_cash') : 'acc_cash';

    const stockWarning =
      matchedProd && Number(matchedProd.stockQuantity || 0) < quantity
        ? `\n⚠️ تنبيه مخزون: الرصيد الحالي للصنف «${matchedProd.name}» هو ${matchedProd.stockQuantity} قطعة فقط.`
        : '';

    const staged: AIStagedAction = {
      actionType: 'sale',
      summary: `فاتورة بيع: ${quantity > 1 ? `${quantity} × ` : ''}«${prodName}» بمبلغ ${totalPrice} ج.م (${selectedMethod === 'cash' ? 'نقداً بالدرج' : selectedMethod === 'wallet' ? `محفظة ${matchedWallet?.name || ''}` : `آجل على حساب ${resolvedCustomerName}`})`,
      payload: {
        customerName: resolvedCustomerName,
        customerId: resolvedCustomerId,
        items: [
          {
            productId: matchedProd?.id || 'custom_' + Date.now(),
            productName: prodName,
            quantity,
            unitPrice,
            costPrice: matchedProd?.purchaseCost || 0,
            total: totalPrice,
          },
        ],
        subtotal: totalPrice,
        discount: 0,
        total: totalPrice,
        paidAmount,
        remainingDebt,
        paymentMethod: selectedMethod,
        paymentAccountId,
        notes: `مسجل عبر المساعد الذكي: ${prodName} بـ ${totalPrice} (${selectedMethod})`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastActionType = 'sale';
    currentContext.lastAmount = totalPrice;
    if (matchedCustInText || extractedCustName) {
      currentContext.activeCustomer = {
        id: resolvedCustomerId,
        name: resolvedCustomerName,
        balanceDebt: (matchedCustInText?.balanceDebt || 0) + remainingDebt,
      };
    }
    if (matchedProd) {
      currentContext.activeProduct = {
        id: matchedProd.id,
        name: matchedProd.name,
        sellingPrice: matchedProd.sellingPrice,
        stockQuantity: matchedProd.stockQuantity,
      };
    }

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'sale',
      stagedAction: staged,
      reply: `تم تجهيز فاتورة بيع لـ «${prodName}» بمبلغ ${totalPrice} ج.م (${selectedMethod === 'cash' ? 'كاش بالخزنة' : selectedMethod === 'wallet' ? `محفظة ${matchedWallet?.name || ''}` : `آجل على ${resolvedCustomerName}`}). يرجى مراجعة البيانات وتأكيد الحفظ.${stockWarning}`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 6.5 Purchase Intent: "اشتريت 10 جرابات من مورد ... بـ 200 كاش"
  // ----------------------------------------------------
  if (/(?:^|\s)(?:اشتريت|شراء|فاتوره شراء|مشتريات)\s+/i.test(normText)) {
    const parsedTotal = parseEgyptianNumber(text);
    const { quantity } = parseEgyptianQuantity(text);

    const supMatch = text.match(/(?:من المورد|من التاجر|من شركة|من)\s+([^,،\n]+?)(?=\s+(?:بـ|ب\s|كاش|نقدي|اجل|آجل|محفظة|\d)|$)/i);
    const supName = supMatch ? supMatch[1].trim() : '';
    const matchedSup = supName ? findMatchingSupplier(supName, suppliersList) : findMatchingSupplier(text, suppliersList);

    const textWithoutSup = supMatch ? text.replace(supMatch[0], ' ') : text;
    const rawItem = textWithoutSup
      .replace(/(?:اشتريت|شراء|فاتورة شراء|مشتريات|كاش|نقدي|اجل|آجل|محفظة|جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/(?:^|\s)(?:بـ|ب)(?=\s|\d|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'بضاعة مشتراة';
    const matchedProd = findMatchingProduct(rawItem, productsList);
    const prodName = matchedProd ? matchedProd.name : rawItem;

    if (!parsedTotal) {
      return {
        reply: `ما هو إجمالي تكلفة شراء «${prodName}»؟`,
        transcription: rawText,
        detectedIntent: 'purchase',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'amount',
          field: 'amount',
          text: `كم إجمالي فاتورة شراء «${prodName}»؟`,
          options: [],
        },
        isSimulated: true,
      };
    }

    const hasCash = /كاش|نقدي|درج|خزنه/i.test(normText);
    const hasWallet = /محفظه|فودافون|انستا|اورنج|اتصالات/i.test(normText);
    const hasDebt = /اجل|آجل|دين|على الحساب|علي الحساب/i.test(normText);
    const unitCost = Math.round((parsedTotal / quantity) * 100) / 100;

    if (!hasCash && !hasWallet && !hasDebt) {
      currentContext.pendingClarification = {
        intent: 'record_purchase',
        missingField: 'payment_method',
        question: 'تم سداد فاتورة الشراء كاش ولا محفظة ولا آجل للمورد؟',
        options: ['كاش بالدرج', 'محفظة إلكترونية', 'آجل على الحساب'],
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          sellingPrice: matchedProd?.sellingPrice,
          quantity,
          unitCost,
          total: parsedTotal,
          supplierId: matchedSup?.id,
          supplierName: matchedSup?.name || supName,
        },
      };
      return {
        reply: 'تم سداد فاتورة الشراء كاش ولا محفظة ولا آجل على حساب المورد؟',
        transcription: rawText,
        detectedIntent: 'purchase',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'payment_method',
          field: 'payment_method',
          text: 'طريقة دفع فاتورة الشراء؟',
          options: ['كاش بالدرج', 'محفظة إلكترونية', 'آجل على الحساب'],
        },
        isSimulated: true,
      };
    }

    if (hasDebt && !matchedSup && !supName) {
      currentContext.pendingClarification = {
        intent: 'record_purchase',
        missingField: 'supplier_name',
        question: 'الشراء الآجل يتطلب تحديد المورد. من هو المورد؟',
        options: suppliersList.slice(0, 4).map((s) => s.name),
        partialData: {
          productName: prodName,
          productId: matchedProd?.id,
          quantity,
          unitCost,
          total: parsedTotal,
          paymentMethod: 'debt',
        },
      };
      return {
        reply: 'الشراء الآجل يتطلب تحديد المورد. من هو المورد؟',
        transcription: rawText,
        detectedIntent: 'purchase',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'supplier_name',
          field: 'supplier_name',
          text: 'من هو المورد؟',
          options: suppliersList.slice(0, 4).map((s) => s.name),
        },
        isSimulated: true,
      };
    }

    const matchedWallet = hasWallet ? findMatchingWallet(text, accountsList) : null;
    const paidAmount = hasDebt ? 0 : parsedTotal;
    const remainingDue = parsedTotal - paidAmount;
    const finalSupName = matchedSup?.name || supName || 'مورد عام';

    const staged: AIStagedAction = {
      actionType: 'purchase',
      summary: `فاتورة شراء: ${quantity} × «${prodName}» من «${finalSupName}» بإجمالي ${parsedTotal} ج.م (${hasDebt ? 'آجل' : 'مسددة'})`,
      payload: {
        supplierId: matchedSup?.id,
        supplierName: finalSupName,
        items: [
          {
            productId: matchedProd?.id || 'prod_' + Date.now(),
            productName: prodName,
            quantity,
            unitCost,
            sellingPrice: matchedProd?.sellingPrice || Math.round(unitCost * 1.3),
            total: parsedTotal,
          },
        ],
        subtotal: parsedTotal,
        discount: 0,
        total: parsedTotal,
        paidAmount,
        remainingDue,
        paymentAccountId: hasWallet ? (matchedWallet?.id || wallets[0]?.id || 'acc_voda_cash') : 'acc_cash',
        notes: `مشتريات عبر المساعد الذكي: ${rawText}`,
      },
      requiresReview: true,
      confidenceScore: 0.96,
    };

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'purchase',
      stagedAction: staged,
      reply: `تم تجهيز فاتورة شراء لـ ${quantity} × «${prodName}» بمبلغ ${parsedTotal} ج.م. راجع واعتمد الإضافة للمخزون.`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 7. Expense Intent: "دفعت فاتورة 700" / "صرفت 500 جنيه كهرباء من الخزنة"
  // ----------------------------------------------------
  if (
    /(?:دفعت|صرفت|مصروف|مصاريف|سجل مصروف)\s+/i.test(normText) &&
    !/(?:الغي|الغاء|امسح|عدل|تعديل)\s+/i.test(normText)
  ) {
    const parsedAmt = parseEgyptianNumber(text);
    const matchedWallet = findMatchingWallet(text, accountsList);
    const accountId = matchedWallet?.id || 'acc_cash';

    if (!parsedAmt) {
      currentContext.pendingClarification = {
        intent: 'record_expense',
        missingField: 'amount',
        question: 'ما هو مبلغ المصروف؟',
        options: [],
        partialData: { title: text.replace(/دفعت|صرفت|مصروف|سجل/gi, '').trim(), accountId },
      };
      return {
        reply: 'يرجى تحديد مبلغ المصروف بدقة.',
        transcription: rawText,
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

    const isVagueBill = /فاتوره/i.test(normText) && !/(?:كهرباء|كهربا|نور|ايجار|مياه|ميه|نت|انترنت)/i.test(normText);
    const hasCategory = /(?:كهرباء|كهربا|نور|ايجار|محل|مياه|ميه|نت|انترنت|بوفيه|شاي|اكل|ضيافه|نظافه)/i.test(normText);

    if (isVagueBill || (!hasCategory && normText.replace(/دفعت|صرفت|مصروف|من الخزنه|جنيه|ج\.م|\d+/g, '').trim().length <= 2)) {
      currentContext.pendingClarification = {
        intent: 'record_expense',
        missingField: 'expense_category',
        question: 'فاتورة إيه؟ كهرباء ولا إيجار ولا مصروف آخر؟',
        options: ['فاتورة كهرباء', 'فاتورة إيجار', 'مياه / نت', 'مصروف آخر'],
        partialData: { amount: parsedAmt, accountId },
      };

      return {
        reply: 'فاتورة إيه؟ كهرباء ولا إيجار ولا مصروف آخر؟',
        transcription: rawText,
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

    let cat = 'other';
    let title = text.replace(/دفعت|صرفت|مصروف|سجل|من الخزنة|جنيه|ج\.م|\d+/gi, ' ').replace(/\s+/g, ' ').trim() || 'مصروف تشغيلي';
    if (/كهرباء|كهربا|نور/i.test(normText)) {
      cat = 'electricity';
      title = 'فاتورة كهرباء';
    } else if (/ايجار|إيجار|محل/i.test(normText)) {
      cat = 'rent';
      title = 'إيجار المحل';
    } else if (/مياه|ميه|نت/i.test(normText)) {
      cat = 'utilities';
      title = 'فاتورة مياه / نت';
    } else if (/بوفيه|شاي|اكل|ضيافه/i.test(normText)) {
      cat = 'buffet';
      title = 'بوفيه وضيافة';
    }

    const accName = matchedWallet?.name || 'الخزنة';
    const staged: AIStagedAction = {
      actionType: 'expense',
      summary: `تسجيل مصروف: «${title}» بقيمة ${parsedAmt} ج.م مخصوماً من ${accName}`,
      payload: {
        title,
        amount: parsedAmt,
        category: cat,
        accountId,
        notes: `مسجل عبر المساعد الذكي: ${title} بمبلغ ${parsedAmt} ج.م`,
      },
      requiresReview: true,
      confidenceScore: 0.98,
    };

    currentContext.lastActionType = 'expense';
    currentContext.lastAmount = parsedAmt;

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'expense',
      stagedAction: staged,
      reply: `هسجل مصروف ${parsedAmt} جنيه (${title}) من ${accName}، أوافق؟`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 7.5 Modify or Cancel Existing Transaction
  // ----------------------------------------------------
  if (/(?:عدل فاتوره|تعديل فاتوره|غير سعر فاتوره)/i.test(normText)) {
    const invNumMatch = text.match(/(INV-\d+)/i);
    const parsedAmt = parseEgyptianNumber(text);
    const reasonMatch = text.match(/(?:عشان|بسبب|لسبب)\s+(.+)$/i);
    const reason = reasonMatch ? reasonMatch[1].trim() : 'تعديل بناءً على طلب المستخدم عبر المساعد';

    const matches = invNumMatch
      ? salesInvoices.filter((inv) => String(inv.invoiceNumber || '').toLowerCase() === invNumMatch[1].toLowerCase())
      : salesInvoices.filter((inv) => !inv.isReturned).slice(0, 5);

    if (matches.length === 0) {
      return {
        reply: 'لم أجد فاتورة مبيعات مطابقة. يرجى ذكر رقم الفاتورة (مثل INV-101) لتعديلها.',
        transcription: rawText,
        detectedIntent: 'update_sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    if (matches.length > 1 && !invNumMatch) {
      const options = matches.slice(0, 3).map((inv) => `فاتورة ${inv.invoiceNumber} - ${inv.customerName} (${inv.total} ج.م)`);
      currentContext.pendingClarification = {
        intent: 'update_sale',
        missingField: 'invoice_select',
        question: 'أي فاتورة تريد تعديلها؟',
        options,
        partialData: { candidates: matches, newTotal: parsedAmt, reason },
      };
      return {
        reply: 'وجدت أكثر من فاتورة. اختر الفاتورة المراد تعديلها:',
        transcription: rawText,
        detectedIntent: 'update_sale',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'invoice_select',
          field: 'invoice_select',
          text: 'أي فاتورة تريد تعديلها؟',
          options,
        },
        isSimulated: true,
      };
    }

    const inv = matches[0];
    if (!parsedAmt) {
      return {
        reply: `الفاتورة ${inv.invoiceNumber} إجماليها الحالي ${inv.total} ج.م. ما هو المبلغ الجديد المطلوب وما سبب التعديل؟`,
        transcription: rawText,
        detectedIntent: 'update_sale',
        stagedAction: null,
        contextState: { ...currentContext, lastInvoiceId: inv.id, lastInvoiceNumber: inv.invoiceNumber },
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    const staged: AIStagedAction = {
      actionType: 'update_sale',
      summary: `تعديل فاتورة ${inv.invoiceNumber}: الإجمالي من ${inv.total} إلى ${parsedAmt} ج.م (السبب: ${reason})`,
      payload: {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        previousTotal: inv.total,
        total: parsedAmt,
        paidAmount: inv.paymentMethod === 'debt' ? 0 : parsedAmt,
        remainingDebt: inv.paymentMethod === 'debt' ? parsedAmt : 0,
        editReason: reason,
      },
      requiresReview: true,
      requiresReason: true,
      impactPreview: {
        beforeSnapshot: { total: inv.total, paidAmount: inv.paidAmount, remainingDebt: inv.remainingDebt },
        afterSnapshot: { total: parsedAmt, paidAmount: inv.paymentMethod === 'debt' ? 0 : parsedAmt, remainingDebt: inv.paymentMethod === 'debt' ? parsedAmt : 0 },
      },
      confidenceScore: 0.95,
    };

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'update_sale',
      stagedAction: staged,
      reply: `تم تجهيز تعديل الفاتورة ${inv.invoiceNumber} من ${inv.total} إلى ${parsedAmt} ج.م. راجع القيم قبل وبعد واضغط تأكيد.`,
      contextState: currentContext,
      shopContext,
    });
  }

  if (/(?:الغي مصروف|الغاء مصروف|امسح مصروف)/i.test(normText)) {
    const parsedAmt = parseEgyptianNumber(text);
    const reasonMatch = text.match(/(?:عشان|بسبب|لسبب)\s+(.+)$/i);
    const reason = reasonMatch ? reasonMatch[1].trim() : 'إلغاء مصروف عبر المساعد الذكي';
    const cleanQ = normalizeArabic(text.replace(/الغي|إلغاء|امسح|مصروف|جنيه|\d+/gi, ' ').trim());

    const activeExpenses = expensesList.filter((e) => e.status !== 'cancelled');
    const matching = activeExpenses.filter((e) => {
      const amtOk = parsedAmt ? Math.abs(Number(e.amount) - parsedAmt) < 1 : false;
      const titleOk = cleanQ.length >= 2 ? normalizeArabic(e.title || '').includes(cleanQ) : false;
      return amtOk || titleOk;
    });

    if (matching.length === 0) {
      return {
        reply: 'لم أجد مصروفاً نشطاً مطابقاً لإلغائه. يرجى ذكر اسم المصروف أو قيمته.',
        transcription: rawText,
        detectedIntent: 'cancel_transaction',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        isSimulated: true,
      };
    }

    if (matching.length > 1) {
      const options = matching.slice(0, 3).map((e) => `${e.title} (${e.amount} ج.م)`);
      currentContext.pendingClarification = {
        intent: 'cancel_expense',
        missingField: 'transaction_select',
        question: 'أي مصروف تريد إلغاءه؟',
        options,
        partialData: { candidates: matching, reason },
      };
      return {
        reply: `وجدت ${matching.length} مصروفات مطابقة. أي واحد تريد إلغاءه؟`,
        transcription: rawText,
        detectedIntent: 'cancel_transaction',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: {
          id: 'transaction_select',
          field: 'transaction_select',
          text: 'أي مصروف تريد إلغاءه؟',
          options,
        },
        isSimulated: true,
      };
    }

    const exp = matching[0];
    const staged: AIStagedAction = {
      actionType: 'cancel_transaction',
      summary: `إلغاء مصروف «${exp.title}» بقيمة ${exp.amount} ج.م ورد المبلغ للحساب`,
      payload: {
        targetType: 'expense',
        targetId: exp.id,
        title: exp.title,
        amount: exp.amount,
        reason,
      },
      requiresReview: true,
      requiresReason: true,
      impactPreview: {
        beforeSnapshot: { status: 'active', amount: exp.amount },
        afterSnapshot: { status: 'cancelled', refundedAmount: exp.amount },
      },
      confidenceScore: 0.95,
    };

    return buildAuthorizedStagedResponse({
      text: rawText,
      detectedIntent: 'cancel_transaction',
      stagedAction: staged,
      reply: `تم تجهيز إلغاء مصروف «${exp.title}» (${exp.amount} ج.م) ورد المبلغ للخزنة. اضغط تأكيد للتنفيذ.`,
      contextState: currentContext,
      shopContext,
    });
  }

  // ----------------------------------------------------
  // 8. Returns / Refunds: "عايز أرجع الموبايل ده" / "ارجع فاتورة بـ 5000"
  // ----------------------------------------------------
  if (/(?:مرتجع|ارجع|استرجاع|رجع|ترجيع)\s+/i.test(normText)) {
    const parsedAmt = parseEgyptianNumber(text);
    const invNumMatch = text.match(/(INV-\d+)/i);
    const searchWord = normalizeArabic(text)
      .replace(/(?:عايز|عاوز|ارجع|مرتجع|استرجاع|رجع|ترجيع|فاتورة|فاتوره|صنف|ده|دي|بـ|جنيه|ج\.م|\d+)/gi, ' ')
      .replace(/(?:^|\s)ب(?:\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanWord = searchWord.replace(/^ال/, '').trim();

    const matchingInvoices = salesInvoices.filter((inv) => {
      if (inv.isReturned) return false;
      if (invNumMatch && String(inv.invoiceNumber || '').toLowerCase() === invNumMatch[1].toLowerCase()) return true;
      const amtMatch = parsedAmt ? Math.abs(Number(inv.total) - parsedAmt) < 5 : false;
      const wordMatch =
        cleanWord && cleanWord.length >= 2
          ? normalizeArabic(inv.customerName || '').includes(cleanWord) ||
            (inv.items || []).some((it: any) => normalizeArabic(it.productName || '').includes(cleanWord))
          : false;
      return amtMatch || wordMatch;
    });

    if (matchingInvoices.length === 0) {
      return {
        reply: `لم أجد أي فاتورة مبيعات مطابقة لهذه البيانات${parsedAmt ? ` بمبلغ ${parsedAmt} ج.م` : ''}. يرجى تزويدي برقم الفاتورة الأصلي أو اسم العميل للبحث عنها.`,
        transcription: rawText,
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
          reason: `مرتجع عبر المساعد الذكي: ${rawText}`,
        },
        requiresReview: true,
        requiresReason: true,
        confidenceScore: 0.95,
      };

      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'return_sale',
        stagedAction: staged,
        reply: `وجدت الفاتورة الأصلية رقم «${inv.invoiceNumber}» للعميل «${inv.customerName}» (${itemsDesc}) بإجمالي ${inv.total} ج.م. هل تريد تأكيد تسجيل المرتجع واسترداد المبلغ؟`,
        contextState: currentContext,
        shopContext,
      });
    }

    const options = matchingInvoices.slice(0, 3).map(
      (inv) => `فاتورة ${inv.invoiceNumber} - عميل: ${inv.customerName} (${inv.total} ج.م)`
    );

    currentContext.pendingClarification = {
      intent: 'return_sale',
      missingField: 'invoice_select',
      question: 'أي فاتورة تريد إرجاعها؟',
      options,
      partialData: { candidates: matchingInvoices, reason: `مرتجع عبر المساعد الذكي: ${rawText}` },
    };

    return {
      reply: `وجدت ${matchingInvoices.length} فواتير مشابهة. يرجى اختيار الفاتورة المراد إرجاعها:`,
      transcription: rawText,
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
  // 9. Stock / Inventory Adjustments & Product Search
  // ----------------------------------------------------
  if (/(?:سعر|مخزون|كام حته|كام قطعه|عندنا منه|موجود منه|عندنا|في المحل|عدل مخزون|جرد|ابحث عن منتج|دور على منتج|دور علي منتج)/i.test(normText)) {
    const rawP = text
      .replace(/(?:سعر|مخزون|كام حتة|كام قطعة|عندنا منه|موجود منه|عندنا|في المحل|عدل مخزون|جرد|ابحث عن منتج|دور على منتج|خليه|في المخزن|بكام|ايه)/gi, ' ')
      .replace(/[؟?]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (/(?:عدل|خليه|ظبط|حط في المخزن)/i.test(normText)) {
      const matchedProd = findMatchingProduct(rawP, productsList);
      if (matchedProd) {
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
              reason: `تعديل جرد يدوي عبر المساعد الذكي: ${rawText}`,
            },
            requiresReview: true,
            requiresReason: true,
            impactPreview: {
              stockDelta: [
                {
                  productId: matchedProd.id,
                  productName: matchedProd.name,
                  beforeQty: matchedProd.stockQuantity,
                  afterQty: newQty,
                },
              ],
            },
            confidenceScore: 0.98,
          };

          return buildAuthorizedStagedResponse({
            text: rawText,
            detectedIntent: 'adjust_stock',
            stagedAction: staged,
            reply: `تم إعداد تعديل رصيد مخزون «${matchedProd.name}» ليصبح ${newQty} قطعة (الحالي: ${matchedProd.stockQuantity}). راجع واعتمد التعديل.`,
            contextState: currentContext,
            shopContext,
          });
        }
      }
    }

    const perm = checkAssistantPermission(currentUser, 'search_product');
    if (!perm.allowed) return buildPermissionDeniedResult(rawText, perm.reason!, currentContext);

    const foundList = searchProductsTool(rawP, shopContext);
    if (foundList.length === 1) {
      const p = foundList[0];
      currentContext.activeProduct = {
        id: p.id,
        name: p.name,
        sellingPrice: p.sellingPrice,
        stockQuantity: p.stockQuantity,
      };
      return {
        reply: `📦 بيانات الصنف «${p.name}»:\n• الرصيد بالمخزن: ${p.stockQuantity} قطعة\n• سعر البيع: ${p.sellingPrice} ج.م\n• تكلفة الشراء: ${p.purchaseCost} ج.م`,
        transcription: rawText,
        detectedIntent: 'product_query',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        searchResults: foundList,
        isSimulated: true,
      };
    }

    if (foundList.length > 1) {
      const lines = foundList
        .slice(0, 8)
        .map((p: any, idx: number) => `${idx + 1}. ${p.name} — الرصيد: ${p.stockQuantity} قطعة — السعر: ${p.sellingPrice} ج.م`)
        .join('\n');
      return {
        reply: `وجدت ${foundList.length} أصناف مطابقة:\n${lines}`,
        transcription: rawText,
        detectedIntent: 'search_product',
        stagedAction: null,
        contextState: currentContext,
        clarificationQuestion: null,
        searchResults: foundList.slice(0, 8),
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
    const textClean = phone ? text.replace(phone, ' ') : text;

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
        transcription: rawText,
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
        transcription: rawText,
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
          notes: rawText,
        },
        requiresReview: true,
        confidenceScore: 0.98,
      };
      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'add_customer',
        stagedAction: staged,
        reply: `تم تجهيز إضافة العميل «${custName}»${debt > 0 ? ` مع مديونية افتتاحية ${debt} ج.م` : ''} ورقم هاتف ${phone}. راجع واعتمد العملية.`,
        contextState: { activeCustomer: { name: custName, balanceDebt: debt } },
        conversationSession: null,
        shopContext,
      });
    }
  }

  // ----------------------------------------------------
  // 9.6 Maintenance Intent
  // ----------------------------------------------------
  if (
    normText.includes('صيانه') ||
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
    if (normText.includes('شاشه') || normText.includes('باغه')) defect = 'تغيير شاشة / باغة';
    else if (normText.includes('سوكت') || normText.includes('شحن')) defect = 'تصليح سوكت الشحن';
    else if (normText.includes('بطاريه')) defect = 'تغيير بطارية';
    else if (normText.includes('مايك') || normText.includes('سماعه')) defect = 'صيانة صوت / سماعة / مايك';

    const custNameMatch = text.match(/(?:للعميل|العميل|صاحبه|اسمه)\s+([^,،\n]+?)(?=\s+(?:و?العطل|و?عطل|و?رقم)|$)/i);
    const customerName = custNameMatch ? custNameMatch[1].trim() : '';

    if (!customerName || !defect) {
      const session = {
        intent: 'maintenance',
        step: 'ask_customer_and_defect',
        data: { brand, defect, customerName },
      };
      return {
        reply: `تم تحديد نوع الجهاز «${brand}». ما هو اسم العميل صاحب الجهاز وما هو العطل المطلوب إصلاحه؟`,
        transcription: rawText,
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
          notes: rawText,
        },
        requiresReview: true,
        confidenceScore: 0.95,
      };
      return buildAuthorizedStagedResponse({
        text: rawText,
        detectedIntent: 'maintenance',
        stagedAction: staged,
        reply: `تم تجهيز أمر استلام صيانة لجهاز «${brand}» للعميل «${customerName}» (العطل: ${defect}). راجع واعتمد الأمر.`,
        contextState: { activeCustomer: { name: customerName } },
        conversationSession: null,
        shopContext,
      });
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
        if (!matchedWallet && wallets.length > 1) {
          const session = {
            intent: 'wallet_cash_out',
            step: 'ask_wallet',
            data: { amount: parsedAmt, commission: comm },
          };
          const availableNames = wallets.map((w: any) => w.name).join('، ');
          return {
            reply: `من أي محفظة تريد السحب؟ المحافظ المسجلة بالمحل: (${availableNames})`,
            transcription: rawText,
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

        const walletName = matchedWallet ? matchedWallet.name : (wallets[0]?.name || 'فودافون كاش');
        const staged: AIStagedAction = {
          actionType: 'wallet_cash_out',
          summary: `سحب كاش من ${walletName}: استلام تحويل ${parsedAmt} ج.م وتسليم كاش من الخزنة ${comm > 0 ? `مع عمولة ${comm} ج.م` : ''}`,
          payload: {
            amount: parsedAmt,
            commission: comm,
            walletAccountId: matchedWallet?.id || wallets[0]?.id || 'acc_voda_cash',
            cashAccountId: 'acc_cash',
            notes: `سحب محفظة عبر المساعد: ${rawText}`,
          },
          requiresReview: true,
          confidenceScore: 0.95,
        };

        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'wallet_cash_out',
          stagedAction: staged,
          reply: `تم تجهيز عملية سحب كاش بمبلغ ${parsedAmt} ج.م من ${walletName}${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. يرجى الاعتماد للتنفيذ.`,
          contextState: currentContext,
          shopContext,
        });
      }

      if (/(?:تحويل|إيداع|ايداع)/i.test(normText)) {
        if (!matchedWallet && wallets.length > 1) {
          const session = {
            intent: 'wallet_cash_in',
            step: 'ask_wallet',
            data: { amount: parsedAmt, commission: comm },
          };
          return {
            reply: 'التحويل أو الإيداع من أي محفظة؟',
            transcription: rawText,
            detectedIntent: 'wallet_cash_in',
            conversationSession: session,
            contextState: session,
            stagedAction: null,
            clarificationQuestion: {
              id: 'wallet_select',
              field: 'wallet_select',
              text: 'اختر المحفظة:',
              options: wallets.map((w: any) => w.name),
            },
            isSimulated: true,
          };
        }

        const walletObj = matchedWallet || wallets[0];
        const staged: AIStagedAction = {
          actionType: 'wallet_cash_in',
          summary: `إيداع محفظة (${walletObj?.name || 'محفظة'}): تحويل ${parsedAmt} ج.م للعميل واستلام نقدي ${parsedAmt + comm} ج.م بالدرج ${comm > 0 ? `(شامل عمولة ${comm} ج.م)` : ''}`,
          payload: {
            amount: parsedAmt,
            commission: comm,
            walletAccountId: walletObj?.id || (normText.includes('انستا') ? 'acc_instapay' : 'acc_voda_cash'),
            cashAccountId: 'acc_cash',
            notes: `إيداع محفظة عبر المساعد: ${rawText}`,
          },
          requiresReview: true,
          confidenceScore: 0.95,
        };

        return buildAuthorizedStagedResponse({
          text: rawText,
          detectedIntent: 'wallet_cash_in',
          stagedAction: staged,
          reply: `تم تجهيز إيداع محفظة بمبلغ ${parsedAmt} ج.م${comm > 0 ? ` وعمولة ${comm} ج.م` : ''}. يرجى مراجعة الحساب واعتماد التحويل.`,
          contextState: currentContext,
          shopContext,
        });
      }
    }
  }

  // ----------------------------------------------------
  // 11. Default Unrecognized / Concise Guidance (No fluff)
  // ----------------------------------------------------
  return {
    reply: `لم أحدد إجراءً واضحاً من «${rawText}».\nاكتب ما تريد بوضوح — مثل:\n• بيع: "بعت سماعة بـ 350 كاش"\n• مديونية: "متولي عليه 600" أو "حصلت من متولي 400"\n• مصروف: "صرفت 500 كهرباء"\n• تقرير أو بحث: "مبيعات النهارده" أو "متولي عليه كام؟"`,
    transcription: rawText,
    detectedIntent: 'general_query',
    stagedAction: null,
    contextState: currentContext,
    clarificationQuestion: null,
    isSimulated: true,
  };
}
