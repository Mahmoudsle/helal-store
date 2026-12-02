/**
 * AI Assistant Actions Registry, Permission Matrix, Safe Query Tools,
 * and Pre-Execution Accounting Validation for EL HELAL STORE.
 *
 * Architectural separation:
 * 1. ASSISTANT_INSTRUCTIONS: immutable behavioral & zero-guessing rules.
 * 2. Conversation Context: ephemeral session memory (never persisted as business data).
 * 3. Program Data (ShopLiveContext): read-only snapshot from StoreContext/Firestore/SQLite.
 * 4. Actions Layer: typed tools; queries run read-only, mutations produce validated AIStagedAction
 *    that MUST be approved by the user and executed via StoreContext.executeAIStagedAction.
 */

import type { AIActionType, AIStagedAction, UserPermissions, UserRole } from '../types';

export interface AssistantUserContext {
  id?: string;
  name?: string;
  role?: UserRole;
  permissions?: Partial<UserPermissions>;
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
  currentUser?: AssistantUserContext;
}

export type AssistantQueryType =
  | 'search_customer'
  | 'search_product'
  | 'search_transactions'
  | 'get_cash_balance'
  | 'get_wallets_balances'
  | 'report_sales_today'
  | 'report_sales_yesterday'
  | 'report_weekly_profit'
  | 'report_monthly_summary'
  | 'report_expenses'
  | 'report_customer_debts'
  | 'report_low_stock'
  | 'report_liquidity';

export interface ActionDefinition {
  name: AIActionType | AssistantQueryType;
  kind: 'query' | 'mutation';
  arabicLabel: string;
  requiredPermissions: Array<keyof UserPermissions>;
  requiresConfirmation: boolean;
  requiresReason: boolean;
  requiredFields: string[];
}

export const ASSISTANT_INSTRUCTIONS = {
  persona: 'المساعد المحاسبي والعملياتي الذكي لمتجر الهلال ستور (EL HELAL STORE)',
  rules: [
    'فهم الكلام الطبيعي باللهجة المصرية بدون التقيد بصيغ جامدة.',
    'ممنوع تماماً تخمين أي بيانات غير مؤكدة (سعر، كمية، طريقة دفع، محفظة، عميل، نوع مصروف).',
    'عند وجود غموض أو نقص أو تعدد نتائج مطابقة، اسأل سؤالاً محدداً أو اعرض الخيارات.',
    'أي عملية تؤثر على الخزنة أو المحافظ أو المبيعات أو المشتريات أو المديونيات أو المخزون أو المصروفات تمر عبر معاينة وتأكيد صريح.',
    'التقارير والأرصدة تُحسب فقط من البيانات الفعلية في البرنامج.',
    'الفصل التام بين سياق المحادثة الحالية، وبيانات البرنامج الفعلية، وتعليمات المساعد.',
  ],
} as const;

export const AI_ACTION_REGISTRY: Record<string, ActionDefinition> = {
  // Read / Query Tools
  search_customer: {
    name: 'search_customer',
    kind: 'query',
    arabicLabel: 'البحث عن عميل',
    requiredPermissions: ['view_customers'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: ['query'],
  },
  search_product: {
    name: 'search_product',
    kind: 'query',
    arabicLabel: 'البحث عن منتج',
    requiredPermissions: ['view_inventory'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: ['query'],
  },
  search_transactions: {
    name: 'search_transactions',
    kind: 'query',
    arabicLabel: 'البحث في العمليات السابقة',
    requiredPermissions: ['view_sales'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  get_cash_balance: {
    name: 'get_cash_balance',
    kind: 'query',
    arabicLabel: 'معرفة رصيد الخزنة',
    requiredPermissions: ['view_treasury'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  get_wallets_balances: {
    name: 'get_wallets_balances',
    kind: 'query',
    arabicLabel: 'معرفة أرصدة المحافظ',
    requiredPermissions: ['view_treasury'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_liquidity: {
    name: 'report_liquidity',
    kind: 'query',
    arabicLabel: 'تقرير السيولة والأرصدة',
    requiredPermissions: ['view_treasury'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_sales_today: {
    name: 'report_sales_today',
    kind: 'query',
    arabicLabel: 'تقرير مبيعات اليوم',
    requiredPermissions: ['view_sales'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_sales_yesterday: {
    name: 'report_sales_yesterday',
    kind: 'query',
    arabicLabel: 'تقرير مبيعات أمس',
    requiredPermissions: ['view_sales'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_weekly_profit: {
    name: 'report_weekly_profit',
    kind: 'query',
    arabicLabel: 'تقرير أرباح الأسبوع',
    requiredPermissions: ['view_profits', 'canViewProfits'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_monthly_summary: {
    name: 'report_monthly_summary',
    kind: 'query',
    arabicLabel: 'التقرير الشهري',
    requiredPermissions: ['view_reports', 'view_profits', 'canViewProfits'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_expenses: {
    name: 'report_expenses',
    kind: 'query',
    arabicLabel: 'تقرير المصروفات',
    requiredPermissions: ['view_reports'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_customer_debts: {
    name: 'report_customer_debts',
    kind: 'query',
    arabicLabel: 'تقرير مديونيات العملاء',
    requiredPermissions: ['view_customers'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },
  report_low_stock: {
    name: 'report_low_stock',
    kind: 'query',
    arabicLabel: 'تقرير نواقص المخزون',
    requiredPermissions: ['view_inventory'],
    requiresConfirmation: false,
    requiresReason: false,
    requiredFields: [],
  },

  // Mutation Actions (Always staged for explicit confirmation)
  sale: {
    name: 'sale',
    kind: 'mutation',
    arabicLabel: 'تسجيل بيع',
    requiredPermissions: ['create_sale'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['items', 'total', 'paymentMethod'],
  },
  purchase: {
    name: 'purchase',
    kind: 'mutation',
    arabicLabel: 'تسجيل شراء',
    requiredPermissions: ['edit_inventory'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['items', 'total'],
  },
  expense: {
    name: 'expense',
    kind: 'mutation',
    arabicLabel: 'تسجيل مصروف',
    requiredPermissions: ['canManageExpenses', 'execute_collection'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['title', 'amount', 'accountId'],
  },
  add_customer: {
    name: 'add_customer',
    kind: 'mutation',
    arabicLabel: 'إنشاء عميل',
    requiredPermissions: ['manage_customers'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['name'],
  },
  add_customer_debt: {
    name: 'add_customer_debt',
    kind: 'mutation',
    arabicLabel: 'تسجيل مديونية عميل',
    requiredPermissions: ['manage_customers'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['customerName', 'amount'],
  },
  record_debt: {
    name: 'record_debt',
    kind: 'mutation',
    arabicLabel: 'تسجيل مديونية',
    requiredPermissions: ['manage_customers'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['customerName', 'amount'],
  },
  debt_collection: {
    name: 'debt_collection',
    kind: 'mutation',
    arabicLabel: 'تحصيل مديونية عميل',
    requiredPermissions: ['execute_collection', 'manage_customers'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['customerId', 'amount'],
  },
  debt_payment: {
    name: 'debt_payment',
    kind: 'mutation',
    arabicLabel: 'سداد مديونية مورد',
    requiredPermissions: ['execute_collection'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['supplierId', 'amount'],
  },
  add_supplier: {
    name: 'add_supplier',
    kind: 'mutation',
    arabicLabel: 'إضافة مورد',
    requiredPermissions: ['edit_inventory'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['name'],
  },
  wallet_cash_out: {
    name: 'wallet_cash_out',
    kind: 'mutation',
    arabicLabel: 'سحب كاش من محفظة',
    requiredPermissions: ['create_sale'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['amount', 'walletAccountId'],
  },
  wallet_cash_in: {
    name: 'wallet_cash_in',
    kind: 'mutation',
    arabicLabel: 'إيداع / تحويل لمحفظة',
    requiredPermissions: ['create_sale'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['amount', 'walletAccountId'],
  },
  fawry_transfer: {
    name: 'fawry_transfer',
    kind: 'mutation',
    arabicLabel: 'تحويل فوري داخلي',
    requiredPermissions: ['execute_collection'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['amount'],
  },
  fawry_recharge: {
    name: 'fawry_recharge',
    kind: 'mutation',
    arabicLabel: 'شحن رصيد فوري',
    requiredPermissions: ['execute_collection'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['amount'],
  },
  yellow_card_atm: {
    name: 'yellow_card_atm',
    kind: 'mutation',
    arabicLabel: 'سحب ATM كارت أصفر',
    requiredPermissions: ['execute_collection'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['amount'],
  },
  maintenance: {
    name: 'maintenance',
    kind: 'mutation',
    arabicLabel: 'استلام جهاز صيانة',
    requiredPermissions: ['create_sale'],
    requiresConfirmation: true,
    requiresReason: false,
    requiredFields: ['customerName', 'reportedDefect'],
  },
  adjust_stock: {
    name: 'adjust_stock',
    kind: 'mutation',
    arabicLabel: 'تعديل المخزون',
    requiredPermissions: ['edit_inventory', 'canDoAdjustments'],
    requiresConfirmation: true,
    requiresReason: true,
    requiredFields: ['productId', 'newQuantity', 'reason'],
  },
  return_sale: {
    name: 'return_sale',
    kind: 'mutation',
    arabicLabel: 'تسجيل مرتجع مبيعات',
    requiredPermissions: ['cancel_sale'],
    requiresConfirmation: true,
    requiresReason: true,
    requiredFields: ['invoiceId', 'reason'],
  },
  update_sale: {
    name: 'update_sale',
    kind: 'mutation',
    arabicLabel: 'تعديل فاتورة مبيعات',
    requiredPermissions: ['edit_sale'],
    requiresConfirmation: true,
    requiresReason: true,
    requiredFields: ['invoiceId', 'editReason'],
  },
  update_expense: {
    name: 'update_expense',
    kind: 'mutation',
    arabicLabel: 'تعديل مصروف',
    requiredPermissions: ['canManageExpenses', 'execute_collection'],
    requiresConfirmation: true,
    requiresReason: true,
    requiredFields: ['expenseId', 'reason'],
  },
  cancel_transaction: {
    name: 'cancel_transaction',
    kind: 'mutation',
    arabicLabel: 'إلغاء عملية',
    requiredPermissions: ['cancel_sale', 'canDoAdjustments'],
    requiresConfirmation: true,
    requiresReason: true,
    requiredFields: ['targetType', 'targetId', 'reason'],
  },
};

/**
 * Checks whether the current user is allowed to run an assistant action or query.
 * If no user context is provided (e.g. automated engine tests), access is allowed.
 * When a user is present, admin has full access; otherwise at least one of the
 * action's `requiredPermissions` must be true.
 */
export function checkAssistantPermission(
  user: AssistantUserContext | undefined | null,
  actionOrQueryName: string
): { allowed: boolean; reason?: string; label?: string } {
  const def = AI_ACTION_REGISTRY[actionOrQueryName];
  if (!def) return { allowed: true };
  if (!user || !user.role) return { allowed: true };
  if (user.role === 'admin') return { allowed: true };

  const perms = (user.permissions || {}) as Record<string, boolean | undefined>;
  if (!def.requiredPermissions.length) return { allowed: true };

  const hasAny = def.requiredPermissions.some((key) => Boolean(perms[key]));
  if (hasAny) return { allowed: true };

  return {
    allowed: false,
    label: def.arabicLabel,
    reason: `عذراً (${user.name || 'المستخدم'})، ليس لديك صلاحية «${def.arabicLabel}». هذه العملية مقتصرة على المدير أو من يملك الصلاحية في إدارة المستخدمين.`,
  };
}

export function normalizeAr(text: string): string {
  if (!text) return '';
  return text
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[ًٌٍَُِّْ]/g, '')
    .replace(/\s+/g, ' ');
}

export function getOperationalWallets(accounts: any[] = []): any[] {
  return accounts.filter(
    (a) =>
      !a.isArchived &&
      a.id !== 'acc_cash' &&
      a.type !== 'cash' &&
      !String(a.id || '').startsWith('acc_fawry') &&
      !String(a.type || '').startsWith('fawry') &&
      a.id !== 'acc_yellow_card'
  );
}

// ==========================================
// Safe Read / Query Tools
// ==========================================

export function searchCustomersTool(query: string, shopContext: ShopLiveContext) {
  const customers = shopContext.customers || [];
  const sales = shopContext.salesInvoices || [];
  const normQ = normalizeAr(query).replace(/^(?:ال)?عميل\s+/, '').trim();
  const phoneDigits = query.replace(/\D/g, '');

  const matches = customers.filter((c) => {
    const cNorm = normalizeAr(c.name || '');
    const phoneMatch = phoneDigits.length >= 4 && String(c.phone || '').includes(phoneDigits);
    const nameMatch = normQ.length >= 2 && (cNorm.includes(normQ) || normQ.includes(cNorm));
    return phoneMatch || nameMatch;
  });

  return matches.map((c) => {
    const custInvoices = sales.filter((s) => s.customerId === c.id || normalizeAr(s.customerName || '') === normalizeAr(c.name || ''));
    return {
      id: c.id,
      name: c.name,
      phone: c.phone || 'غير مسجل',
      balanceDebt: Number(c.balanceDebt || 0),
      recentInvoicesCount: custInvoices.length,
      lastInvoiceDate: custInvoices[0]?.date || null,
    };
  });
}

export function searchProductsTool(query: string, shopContext: ShopLiveContext) {
  const products = (shopContext.products || []).filter((p) => !p.isArchived);
  const normQ = normalizeAr(query);
  if (!normQ) {
    return products.slice(0, 15);
  }
  const cleanQ = normQ.replace(/^ال/, '');
  return products.filter((p) => {
    const pNorm = normalizeAr(p.name || '');
    const catNorm = normalizeAr(p.category || '');
    const barcodeMatch = p.barcode && String(p.barcode).trim() === query.trim();
    return (
      barcodeMatch ||
      pNorm.includes(normQ) ||
      normQ.includes(pNorm) ||
      (cleanQ.length >= 2 && (pNorm.includes(cleanQ) || catNorm.includes(cleanQ)))
    );
  });
}

export function searchTransactionsTool(
  filters: { query?: string; amount?: number | null; kind?: 'all' | 'sales' | 'purchases' | 'expenses' | 'wallets'; limit?: number },
  shopContext: ShopLiveContext
) {
  const limit = filters.limit || 8;
  const normQ = normalizeAr(filters.query || '');
  const amt = filters.amount ?? null;
  const kind = filters.kind || 'all';
  const results: Array<{
    recordType: 'sale' | 'purchase' | 'expense' | 'wallet_tx';
    id: string;
    ref: string;
    title: string;
    amount: number;
    date: string;
    status?: string;
    raw: any;
  }> = [];

  const matchesQueryOrAmount = (textFields: string[], val: number) => {
    const amtOk = amt !== null ? Math.abs(Number(val) - amt) <= 2 : false;
    const textOk = normQ.length >= 2 ? textFields.some((f) => normalizeAr(f || '').includes(normQ)) : false;
    if (amt !== null && normQ.length >= 2) return amtOk || textOk;
    if (amt !== null) return amtOk;
    if (normQ.length >= 2) return textOk;
    return true;
  };

  if (kind === 'all' || kind === 'sales') {
    for (const inv of shopContext.salesInvoices || []) {
      const itemNames = (inv.items || []).map((i: any) => i.productName || '').join(' ');
      if (matchesQueryOrAmount([inv.invoiceNumber, inv.customerName, itemNames, inv.notes], Number(inv.total || 0))) {
        results.push({
          recordType: 'sale',
          id: inv.id,
          ref: inv.invoiceNumber || inv.id,
          title: `فاتورة بيع ${inv.invoiceNumber || ''} — ${inv.customerName || 'عميل نقدي'} (${itemNames || 'أصناف'})`,
          amount: Number(inv.total || 0),
          date: inv.date || '',
          status: inv.isReturned ? 'مرتجع' : 'مكتملة',
          raw: inv,
        });
      }
    }
  }

  if (kind === 'all' || kind === 'expenses') {
    for (const exp of shopContext.expenses || []) {
      if (matchesQueryOrAmount([exp.title, exp.category, exp.notes], Number(exp.amount || 0))) {
        results.push({
          recordType: 'expense',
          id: exp.id,
          ref: exp.id,
          title: `مصروف: ${exp.title}`,
          amount: Number(exp.amount || 0),
          date: exp.date || '',
          status: exp.status === 'cancelled' ? 'ملغى' : 'نشط',
          raw: exp,
        });
      }
    }
  }

  if (kind === 'all' || kind === 'purchases') {
    for (const pur of shopContext.purchaseInvoices || []) {
      const itemNames = (pur.items || []).map((i: any) => i.productName || '').join(' ');
      if (matchesQueryOrAmount([pur.invoiceNumber, pur.supplierName, itemNames], Number(pur.total || 0))) {
        results.push({
          recordType: 'purchase',
          id: pur.id,
          ref: pur.invoiceNumber || pur.id,
          title: `فاتورة شراء ${pur.invoiceNumber || ''} — ${pur.supplierName || 'مورد'}`,
          amount: Number(pur.total || 0),
          date: pur.date || '',
          status: 'مكتملة',
          raw: pur,
        });
      }
    }
  }

  if (kind === 'all' || kind === 'wallets') {
    for (const tx of shopContext.transactions || []) {
      if (matchesQueryOrAmount([tx.referenceNo, tx.customerName, tx.notes, tx.type], Number(tx.amount || 0))) {
        results.push({
          recordType: 'wallet_tx',
          id: tx.id,
          ref: tx.referenceNo || tx.id,
          title: `حركة (${tx.type}): ${tx.customerName || tx.notes || 'معاملة مالية'}`,
          amount: Number(tx.amount || 0),
          date: tx.date || tx.createdAt || '',
          status: tx.status === 'cancelled' || tx.isRolledBack ? 'ملغاة' : 'مكتملة',
          raw: tx,
        });
      }
    }
  }

  results.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return results.slice(0, limit);
}

/**
 * Validates an AIStagedAction against business & accounting rules and enriches
 * it with a clear impactPreview before presenting it to the user for confirmation.
 */
export function validateAndEnrichStagedAction(
  action: AIStagedAction,
  shopContext: ShopLiveContext
): { valid: boolean; action?: AIStagedAction; missingField?: string; errorMessage?: string } {
  const kind = action.actionType || action.type;
  if (!kind) {
    return { valid: false, errorMessage: 'نوع العملية غير محدد.' };
  }

  const p = { ...(action.payload || {}) };
  const accounts = shopContext.accounts || [];
  const customers = shopContext.customers || [];
  const suppliers = shopContext.suppliers || [];
  const products = shopContext.products || [];
  const cashAcc = accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash');
  const wallets = getOperationalWallets(accounts);

  // 1. Validate Sale
  if (kind === 'sale') {
    const items = Array.isArray(p.items) ? p.items : [];
    if (items.length === 0) {
      return { valid: false, missingField: 'product_name', errorMessage: 'لم يتم تحديد الصنف المباع.' };
    }
    const total = Number(p.total || 0);
    if (total <= 0) {
      return { valid: false, missingField: 'amount', errorMessage: 'سعر البيع يجب أن يكون أكبر من صفر.' };
    }
    if (!p.paymentMethod) {
      return { valid: false, missingField: 'payment_method', errorMessage: 'الدفع كان كاش ولا محفظة ولا آجل؟' };
    }
    if (p.paymentMethod === 'wallet') {
      const targetWallet = accounts.find((a) => a.id === p.paymentAccountId && a.id !== 'acc_cash');
      if (!targetWallet) {
        if (wallets.length === 1) {
          p.paymentAccountId = wallets[0].id;
          p.paymentAccountName = wallets[0].name;
        } else if (wallets.length > 1) {
          return { valid: false, missingField: 'wallet_select', errorMessage: 'تم الدفع على أي محفظة بالضبط؟' };
        }
      } else {
        p.paymentAccountName = targetWallet.name;
      }
    } else if (p.paymentMethod === 'cash') {
      p.paymentAccountId = p.paymentAccountId || cashAcc?.id || 'acc_cash';
      p.paymentAccountName = cashAcc?.name || 'خزنة المحل';
    }

    const remainingDebt = Number(p.remainingDebt || 0);
    if (remainingDebt > 0 && !p.customerId && (!p.customerName || p.customerName === 'عميل نقدي' || p.customerName === 'عميل آجل')) {
      return { valid: false, missingField: 'customer_name', errorMessage: 'البيع الآجل يتطلب تحديد اسم العميل.' };
    }

    const stockDelta = items.map((it: any) => {
      const prod = products.find((pr) => pr.id === it.productId || normalizeAr(pr.name) === normalizeAr(it.productName || ''));
      const beforeQty = prod ? Number(prod.stockQuantity || 0) : undefined;
      const qty = Number(it.quantity || 1);
      return {
        productId: prod?.id || it.productId,
        productName: prod?.name || it.productName,
        beforeQty,
        afterQty: beforeQty !== undefined ? beforeQty - qty : undefined,
      };
    });

    const paidAmount = Number(p.paidAmount ?? (p.paymentMethod === 'debt' ? 0 : total));
    const accountsDelta =
      paidAmount > 0
        ? [
            {
              accountId: p.paymentAccountId || 'acc_cash',
              accountName: p.paymentAccountName || (p.paymentMethod === 'wallet' ? 'المحفظة' : 'الخزنة النقدية'),
              delta: paidAmount,
            },
          ]
        : [];

    const matchedCust = customers.find((c) => c.id === p.customerId || normalizeAr(c.name) === normalizeAr(p.customerName || ''));
    const customerDebtDelta =
      remainingDebt > 0
        ? {
            customerName: matchedCust?.name || p.customerName,
            beforeDebt: matchedCust ? Number(matchedCust.balanceDebt || 0) : 0,
            afterDebt: (matchedCust ? Number(matchedCust.balanceDebt || 0) : 0) + remainingDebt,
          }
        : undefined;

    return {
      valid: true,
      action: {
        ...action,
        actionType: 'sale',
        payload: p,
        requiresReview: true,
        impactPreview: {
          accountsDelta,
          stockDelta,
          customerDebtDelta,
        },
      },
    };
  }

  // 2. Validate Purchase
  if (kind === 'purchase') {
    const items = Array.isArray(p.items) ? p.items : [];
    if (items.length === 0) {
      return { valid: false, missingField: 'product_name', errorMessage: 'يرجى تحديد الأصناف المشتراة.' };
    }
    const total = Number(p.total || 0);
    if (total <= 0) {
      return { valid: false, missingField: 'amount', errorMessage: 'قيمة فاتورة الشراء يجب أن تكون أكبر من صفر.' };
    }
    const remainingDue = Number(p.remainingDue || 0);
    if (remainingDue > 0 && !p.supplierId && (!p.supplierName || p.supplierName === 'مورد عام')) {
      return { valid: false, missingField: 'supplier_name', errorMessage: 'الشراء الآجل يتطلب تحديد اسم المورد.' };
    }
    const paidAmount = Number(p.paidAmount ?? total);
    const payAcc = accounts.find((a) => a.id === (p.paymentAccountId || 'acc_cash'));
    const matchedSup = suppliers.find((s) => s.id === p.supplierId || normalizeAr(s.name) === normalizeAr(p.supplierName || ''));

    return {
      valid: true,
      action: {
        ...action,
        actionType: 'purchase',
        payload: p,
        requiresReview: true,
        impactPreview: {
          accountsDelta:
            paidAmount > 0
              ? [{ accountId: payAcc?.id || 'acc_cash', accountName: payAcc?.name || 'الخزنة', delta: -paidAmount }]
              : [],
          stockDelta: items.map((it: any) => {
            const prod = products.find((pr) => pr.id === it.productId || normalizeAr(pr.name) === normalizeAr(it.productName || ''));
            const beforeQty = prod ? Number(prod.stockQuantity || 0) : 0;
            return {
              productId: prod?.id,
              productName: prod?.name || it.productName,
              beforeQty,
              afterQty: beforeQty + Number(it.quantity || 1),
            };
          }),
          supplierDueDelta:
            remainingDue > 0
              ? {
                  supplierName: matchedSup?.name || p.supplierName,
                  beforeDue: matchedSup ? Number(matchedSup.balanceDue || 0) : 0,
                  afterDue: (matchedSup ? Number(matchedSup.balanceDue || 0) : 0) + remainingDue,
                }
              : undefined,
        },
      },
    };
  }

  // 3. Validate Expense
  if (kind === 'expense') {
    const amt = Number(p.amount || 0);
    if (amt <= 0) {
      return { valid: false, missingField: 'amount', errorMessage: 'مبلغ المصروف يجب أن يكون أكبر من صفر.' };
    }
    if (!p.title || p.title.trim().length < 2) {
      return { valid: false, missingField: 'expense_category', errorMessage: 'ما هو نوع المصروف أو الفاتورة؟' };
    }
    const payAcc = accounts.find((a) => a.id === (p.accountId || 'acc_cash')) || cashAcc;
    return {
      valid: true,
      action: {
        ...action,
        actionType: 'expense',
        payload: { ...p, accountId: payAcc?.id || 'acc_cash' },
        requiresReview: true,
        impactPreview: {
          accountsDelta: [
            {
              accountId: payAcc?.id || 'acc_cash',
              accountName: payAcc?.name || 'خزنة المحل',
              delta: -amt,
            },
          ],
        },
      },
    };
  }

  // 4. Sensitive edits / cancellations / returns / stock adjustments require reason
  if (kind === 'adjust_stock' || kind === 'return_sale' || kind === 'update_sale' || kind === 'update_expense' || kind === 'cancel_transaction') {
    return {
      valid: true,
      action: {
        ...action,
        payload: p,
        requiresReview: true,
        requiresReason: true,
      },
    };
  }

  return {
    valid: true,
    action: {
      ...action,
      payload: p,
      requiresReview: true,
    },
  };
}
