import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient.ts';
import { migrateLegacyMaintenanceOrder } from '../utils/maintenanceMigration.ts';
import type {
  Account,
  AuditLog,
  CategoryItem,
  CommissionRule,
  Customer,
  DailyShiftClosing,
  Expense,
  ExpenseCategoryItem,
  FawryTransaction,
  HistoricalPaymentItem,
  MaintenanceOrder,
  PreOpeningEntry,
  Product,
  PurchaseInvoice,
  PurchaseItem,
  ReturnRecord,
  SaleInvoice,
  SaleItem,
  ShopSettings,
  Supplier,
  Transaction,
  User,
} from '../types/index.ts';

export type SupabaseTableName =
  | 'shop_settings'
  | 'accounts'
  | 'categories'
  | 'expense_categories'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'store_users'
  | 'sales_invoices'
  | 'sales_invoice_items'
  | 'purchase_invoices'
  | 'purchase_invoice_items'
  | 'transactions'
  | 'expenses'
  | 'maintenance_orders'
  | 'fawry_transactions'
  | 'daily_closings'
  | 'commission_rules'
  | 'return_records'
  | 'pre_opening_entries'
  | 'historical_payments'
  | 'audit_logs';

export interface StoreHydrationPayload {
  shopSettings: ShopSettings | null;
  accounts: Account[];
  categories: CategoryItem[];
  expenseCategories: ExpenseCategoryItem[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  users: User[];
  salesInvoices: SaleInvoice[];
  purchaseInvoices: PurchaseInvoice[];
  transactions: Transaction[];
  expenses: Expense[];
  maintenanceOrders: MaintenanceOrder[];
  fawryTransactions: FawryTransaction[];
  dailyClosings: DailyShiftClosing[];
  commissionRules: CommissionRule[];
  returnRecords: ReturnRecord[];
  preOpeningEntries: PreOpeningEntry[];
  historicalPayments: HistoricalPaymentItem[];
  auditLogs: AuditLog[];
}

export interface MigrationCountRow {
  table: SupabaseTableName;
  label: string;
  beforeCount: number;
  afterCount: number;
  matched: boolean;
}

export interface MigrationResult {
  success: boolean;
  rows: MigrationCountRow[];
  totalBefore: number;
  totalAfter: number;
  error?: string;
}

export interface KnownParentIds {
  accountIds: Set<string>;
  customerIds: Set<string>;
  supplierIds: Set<string>;
  productIds: Set<string>;
}

function validFk(id: string | undefined | null, validSet?: Set<string>): string | null {
  if (!id || typeof id !== 'string' || !id.trim()) return null;
  if (!validSet) return id;
  return validSet.has(id) ? id : null;
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function buildRowForTable(
  table: SupabaseTableName,
  item: any,
  parents?: KnownParentIds
): Record<string, any> {
  const cleanData = stripUndefined(item);
  switch (table) {
    case 'shop_settings':
      return {
        id: 'general',
        shop_name: item.shopName || 'الهلال ستور - EL HELAL STORE',
        shop_phone: item.shopPhone || '',
        shop_address: item.shopAddress || '',
        activity_start_date: item.activityStartDate || '',
        is_initial_setup_completed: Boolean(item.isInitialSetupCompleted),
        data: { ...cleanData, id: 'general' },
      };
    case 'accounts':
      return {
        id: item.id,
        name: item.name || '',
        type: item.type || 'cash',
        balance: Number(item.balance || 0),
        initial_balance: Number(item.initialBalance || 0),
        account_number: item.accountNumber || null,
        is_personal: Boolean(item.isPersonal),
        is_archived: Boolean(item.isArchived),
        allow_negative_balance: Boolean(item.allowNegativeBalance),
        notes: item.notes || null,
        color: item.color || null,
        data: cleanData,
      };
    case 'categories':
      return {
        id: item.id,
        name: item.name || '',
        code: item.code || null,
        data: cleanData,
      };
    case 'expense_categories':
      return {
        id: item.id,
        name: item.name || '',
        code: item.code || null,
        accounting_type: item.accountingType || 'operating',
        is_active: item.isActive !== false,
        data: cleanData,
      };
    case 'products':
      return {
        id: item.id,
        name: item.name || '',
        barcode: item.barcode || null,
        category: item.category || 'other',
        purchase_cost: Number(item.purchaseCost || 0),
        selling_price: Number(item.sellingPrice || 0),
        stock_quantity: Number(item.stockQuantity || 0),
        min_alert_stock: Number(item.minAlertStock || 0),
        is_archived: Boolean(item.isArchived),
        data: cleanData,
      };
    case 'customers':
      return {
        id: item.id,
        name: item.name || '',
        phone: item.phone || '',
        balance_debt: Number(item.balanceDebt || 0),
        is_active: !item.isArchived,
        created_at: item.createdAt || null,
        data: cleanData,
      };
    case 'suppliers':
      return {
        id: item.id,
        name: item.name || '',
        phone: item.phone || '',
        balance_due: Number(item.balanceDue || 0),
        initial_debt: Number(item.initialDebt || 0),
        created_at: item.createdAt || null,
        data: cleanData,
      };
    case 'store_users':
      return {
        id: item.id,
        username: item.username || null,
        email: item.email || null,
        name: item.name || '',
        role: item.role || 'cashier',
        is_active: item.isActive !== false,
        data: cleanData,
      };
    case 'sales_invoices':
      return {
        id: item.id,
        invoice_number: item.invoiceNumber || '',
        date: item.date || new Date().toISOString(),
        customer_id: validFk(item.customerId, parents?.customerIds),
        customer_name: item.customerName || null,
        account_id: validFk(item.paymentAccountId, parents?.accountIds),
        payment_method: item.paymentMethod || null,
        subtotal: Number(item.subtotal || 0),
        discount: Number(item.discount || 0),
        total: Number(item.total || 0),
        paid_amount: Number(item.paidAmount || 0),
        remaining_debt: Number(item.remainingDebt || 0),
        profit: Number(item.profit || 0),
        is_returned: Boolean(item.isReturned),
        data: cleanData,
      };
    case 'purchase_invoices':
      return {
        id: item.id,
        invoice_number: item.invoiceNumber || '',
        date: item.date || new Date().toISOString(),
        supplier_id: validFk(item.supplierId, parents?.supplierIds),
        supplier_name: item.supplierName || null,
        account_id: validFk(item.paymentAccountId, parents?.accountIds),
        subtotal: Number(item.subtotal || 0),
        discount: Number(item.discount || 0),
        total: Number(item.total || 0),
        paid_amount: Number(item.paidAmount || 0),
        remaining_debt: Number(item.remainingDue || 0),
        data: cleanData,
      };
    case 'transactions':
      return {
        id: item.id,
        date: item.date || item.createdAt || new Date().toISOString(),
        type: item.type || 'adjustment',
        account_id: validFk(item.accountId, parents?.accountIds),
        to_account_id: validFk(item.toAccountId, parents?.accountIds),
        amount: Number(item.amount || 0),
        customer_id: validFk(item.customerId, parents?.customerIds),
        supplier_id: validFk(item.supplierId, parents?.supplierIds),
        order_id: item.orderId || null,
        status: item.status || 'completed',
        net_profit: Number(item.netProfit || 0),
        data: cleanData,
      };
    case 'expenses':
      return {
        id: item.id,
        title: item.title || '',
        amount: Number(item.amount || 0),
        category: item.category || null,
        accounting_type: item.accountingType || 'operating',
        account_id: validFk(item.accountId, parents?.accountIds),
        date: item.date || new Date().toISOString(),
        status: item.status || 'active',
        data: cleanData,
      };
    case 'maintenance_orders':
      return {
        id: item.id,
        order_number: item.orderNumber || '',
        intake_date: item.intakeDate || new Date().toISOString(),
        customer_id: validFk(item.customerId, parents?.customerIds),
        customer_name: item.customerName || 'عميل نقدي',
        supplier_id: validFk(item.supplierId, parents?.supplierIds),
        supplier_name: item.supplierName || null,
        status: item.status || 'received',
        cost: Number(item.cost || 0),
        customer_price: Number(item.customerPrice || 0),
        paid_amount: Number(item.paidAmount || 0),
        remaining_amount: Number(item.remainingAmount || 0),
        profit: Number(item.profit || 0),
        data: cleanData,
      };
    case 'fawry_transactions':
      return {
        id: item.id,
        date: item.date || new Date().toISOString(),
        account_id: validFk(item.accountId, parents?.accountIds),
        amount: Number(item.amount || 0),
        status: item.status || 'completed',
        data: cleanData,
      };
    case 'daily_closings':
      return {
        id: item.id,
        date: item.date || new Date().toISOString(),
        status: item.status || 'closed',
        data: cleanData,
      };
    case 'commission_rules':
      return {
        id: item.id,
        name: item.name || '',
        service_category: item.serviceCategory || 'other',
        is_active: item.isActive !== false,
        data: cleanData,
      };
    case 'return_records':
      return {
        id: item.id,
        date: item.date || new Date().toISOString(),
        type: item.type || 'sale_return',
        data: cleanData,
      };
    case 'pre_opening_entries':
      return {
        id: item.id,
        date: item.date || new Date().toISOString(),
        amount: Number(item.amount || 0),
        data: cleanData,
      };
    case 'historical_payments':
      return {
        id: item.id,
        date: item.date || null,
        amount: Number(item.amount || 0),
        data: cleanData,
      };
    case 'audit_logs':
      return {
        id: item.id,
        timestamp: item.timestamp || new Date().toISOString(),
        category: item.category || 'system',
        action: item.action || '',
        data: cleanData,
      };
    default:
      return { id: item.id, data: cleanData };
  }
}

export function buildSaleItemRows(
  invoice: SaleInvoice,
  parents?: KnownParentIds
): Record<string, any>[] {
  const items: SaleItem[] = Array.isArray(invoice.items) ? invoice.items : [];
  return items.map((it, idx) => ({
    id: `${invoice.id}_sitem_${idx}`,
    invoice_id: invoice.id,
    product_id: validFk(it.productId, parents?.productIds),
    product_name: it.productName || '',
    quantity: Number(it.quantity || 1),
    unit_price: Number(it.unitPrice || 0),
    cost_price: Number(it.costPrice || 0),
    total: Number(it.total || 0),
    data: stripUndefined(it),
  }));
}

export function buildPurchaseItemRows(
  invoice: PurchaseInvoice,
  parents?: KnownParentIds
): Record<string, any>[] {
  const items: PurchaseItem[] = Array.isArray(invoice.items) ? invoice.items : [];
  return items.map((it, idx) => ({
    id: `${invoice.id}_pitem_${idx}`,
    invoice_id: invoice.id,
    product_id: validFk(it.productId, parents?.productIds),
    product_name: it.productName || '',
    quantity: Number(it.quantity || 1),
    unit_cost: Number(it.unitCost || 0),
    total: Number(it.total || 0),
    data: stripUndefined(it),
  }));
}

async function fetchAllRows(table: SupabaseTableName): Promise<any[]> {
  const supabase = getSupabaseClient();
  const pageSize = 1000;
  let from = 0;
  const allRows: any[] = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Supabase fetch error on ${table}: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

async function fetchAllIds(table: SupabaseTableName): Promise<Set<string>> {
  const supabase = getSupabaseClient();
  const pageSize = 1000;
  let from = 0;
  const ids = new Set<string>();

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('id')
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Supabase ID lookup error on ${table}: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    for (const row of data) {
      if (row && typeof row.id === 'string' && row.id.trim()) {
        ids.add(row.id);
      }
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return ids;
}

async function fetchLiveParentIds(): Promise<KnownParentIds> {
  const [accountIds, customerIds, supplierIds, productIds] = await Promise.all([
    fetchAllIds('accounts'),
    fetchAllIds('customers'),
    fetchAllIds('suppliers'),
    fetchAllIds('products'),
  ]);
  return { accountIds, customerIds, supplierIds, productIds };
}

function isForeignKeyError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  return /foreign key constraint|23503/i.test(msg);
}

const NULLABLE_FK_COLUMNS = [
  'customer_id',
  'supplier_id',
  'account_id',
  'to_account_id',
  'product_id',
] as const;

export function stripFkColumnsFromRows(
  rows: Record<string, any>[],
  errorMessage?: string
): Record<string, any>[] {
  const matchedCol = NULLABLE_FK_COLUMNS.find((col) =>
    errorMessage ? new RegExp(col, 'i').test(errorMessage) : false
  );
  const colsToNull = matchedCol ? [matchedCol] : [...NULLABLE_FK_COLUMNS];
  return rows.map((r) => {
    const copy = { ...r };
    for (const col of colsToNull) {
      if (col in copy) copy[col] = null;
    }
    return copy;
  });
}

async function upsertInChunks(table: SupabaseTableName, rows: Record<string, any>[]): Promise<void> {
  if (!rows || rows.length === 0) return;
  // Deduplicate by id (last wins) and drop malformed rows without a valid string id
  // so PostgreSQL ON CONFLICT DO UPDATE never fails on duplicate keys in a single batch.
  const dedupedMap = new Map<string, Record<string, any>>();
  for (const row of rows) {
    if (row && typeof row.id === 'string' && row.id.trim().length > 0) {
      dedupedMap.set(row.id, row);
    }
  }
  const cleanRows = Array.from(dedupedMap.values());
  if (cleanRows.length === 0) return;

  const supabase = getSupabaseClient();
  const chunkSize = 200;
  for (let i = 0; i < cleanRows.length; i += chunkSize) {
    const chunk = cleanRows.slice(i, i + chunkSize);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict: 'id' });
    if (error) {
      throw new Error(`Supabase upsert error on ${table}: ${error.message}`);
    }
  }
}

async function upsertWithFkFallback(
  table: SupabaseTableName,
  items: any[],
  parents?: KnownParentIds,
  customBuilder?: (p?: KnownParentIds) => Record<string, any>[]
): Promise<void> {
  if (!items || items.length === 0) return;
  const build = (p?: KnownParentIds) =>
    customBuilder ? customBuilder(p) : items.map((x) => buildRowForTable(table, x, p));

  const rows = build(parents);
  try {
    await upsertInChunks(table, rows);
  } catch (err: any) {
    if (!isForeignKeyError(err)) throw err;

    // 1. Re-sync parents from actual committed rows in Supabase and rebuild FK columns
    try {
      const liveParents = await fetchLiveParentIds();
      const rebuiltRows = build(liveParents);
      await upsertInChunks(table, rebuiltRows);
      return;
    } catch (retryErr: any) {
      if (!isForeignKeyError(retryErr)) throw retryErr;

      // 2. Final safety fallback: null out the conflicting relational FK column while keeping full IDs in data JSONB
      const safeRows = stripFkColumnsFromRows(build(parents), retryErr?.message || err?.message);
      await upsertInChunks(table, safeRows);
    }
  }
}

export const supabaseDb = {
  isConfigured: isSupabaseConfigured,

  async fetchAll(): Promise<StoreHydrationPayload> {
    const [
      shopSettingsRows,
      accountsRows,
      categoriesRows,
      expenseCategoriesRows,
      productsRows,
      customersRows,
      suppliersRows,
      usersRows,
      salesInvoicesRows,
      salesItemsRows,
      purchaseInvoicesRows,
      purchaseItemsRows,
      transactionsRows,
      expensesRows,
      maintenanceRows,
      fawryRows,
      closingsRows,
      commissionRows,
      returnsRows,
      preOpeningRows,
      historicalRows,
      auditRows,
    ] = await Promise.all([
      fetchAllRows('shop_settings'),
      fetchAllRows('accounts'),
      fetchAllRows('categories'),
      fetchAllRows('expense_categories'),
      fetchAllRows('products'),
      fetchAllRows('customers'),
      fetchAllRows('suppliers'),
      fetchAllRows('store_users'),
      fetchAllRows('sales_invoices'),
      fetchAllRows('sales_invoice_items'),
      fetchAllRows('purchase_invoices'),
      fetchAllRows('purchase_invoice_items'),
      fetchAllRows('transactions'),
      fetchAllRows('expenses'),
      fetchAllRows('maintenance_orders'),
      fetchAllRows('fawry_transactions'),
      fetchAllRows('daily_closings'),
      fetchAllRows('commission_rules'),
      fetchAllRows('return_records'),
      fetchAllRows('pre_opening_entries'),
      fetchAllRows('historical_payments'),
      fetchAllRows('audit_logs'),
    ]);

    const accounts: Account[] = accountsRows.map((r) => r.data as Account);
    const transactions: Transaction[] = transactionsRows.map((r) => r.data as Transaction);

    // Group invoice items by invoice_id
    const saleItemsMap = new Map<string, SaleItem[]>();
    for (const row of salesItemsRows) {
      const list = saleItemsMap.get(row.invoice_id) || [];
      list.push(row.data as SaleItem);
      saleItemsMap.set(row.invoice_id, list);
    }

    const purchaseItemsMap = new Map<string, PurchaseItem[]>();
    for (const row of purchaseItemsRows) {
      const list = purchaseItemsMap.get(row.invoice_id) || [];
      list.push(row.data as PurchaseItem);
      purchaseItemsMap.set(row.invoice_id, list);
    }

    const salesInvoices: SaleInvoice[] = salesInvoicesRows.map((r) => {
      const inv = r.data as SaleInvoice;
      const joined = saleItemsMap.get(r.id);
      return {
        ...inv,
        items: joined && joined.length > 0 ? joined : inv.items || [],
      };
    });

    const purchaseInvoices: PurchaseInvoice[] = purchaseInvoicesRows.map((r) => {
      const inv = r.data as PurchaseInvoice;
      const joined = purchaseItemsMap.get(r.id);
      return {
        ...inv,
        items: joined && joined.length > 0 ? joined : inv.items || [],
      };
    });

    const maintenanceOrders: MaintenanceOrder[] = maintenanceRows.map((r) =>
      migrateLegacyMaintenanceOrder(r.data, transactions, accounts)
    );

    return {
      shopSettings: (shopSettingsRows[0]?.data as ShopSettings) || null,
      accounts,
      categories: categoriesRows.map((r) => r.data as CategoryItem),
      expenseCategories: expenseCategoriesRows.map((r) => r.data as ExpenseCategoryItem),
      products: productsRows.map((r) => r.data as Product),
      customers: customersRows.map((r) => r.data as Customer),
      suppliers: suppliersRows.map((r) => r.data as Supplier),
      users: usersRows.map((r) => r.data as User),
      salesInvoices,
      purchaseInvoices,
      transactions,
      expenses: expensesRows.map((r) => r.data as Expense),
      maintenanceOrders,
      fawryTransactions: fawryRows.map((r) => r.data as FawryTransaction),
      dailyClosings: closingsRows.map((r) => r.data as DailyShiftClosing),
      commissionRules: commissionRows.map((r) => r.data as CommissionRule),
      returnRecords: returnsRows.map((r) => r.data as ReturnRecord),
      preOpeningEntries: preOpeningRows.map((r) => r.data as PreOpeningEntry),
      historicalPayments: historicalRows.map((r) => r.data as HistoricalPaymentItem),
      auditLogs: auditRows.map((r) => r.data as AuditLog),
    };
  },

  async upsertItems(
    table: SupabaseTableName,
    items: any[],
    parents?: KnownParentIds
  ): Promise<void> {
    if (!items || items.length === 0) return;
    await upsertWithFkFallback(table, items, parents);

    if (table === 'sales_invoices') {
      const supabase = getSupabaseClient();
      for (const inv of items as SaleInvoice[]) {
        await supabase.from('sales_invoice_items').delete().eq('invoice_id', inv.id);
        const itemRows = buildSaleItemRows(inv, parents);
        if (itemRows.length > 0) {
          await upsertWithFkFallback('sales_invoice_items', itemRows, parents, (p) =>
            buildSaleItemRows(inv, p)
          );
        }
      }
    } else if (table === 'purchase_invoices') {
      const supabase = getSupabaseClient();
      for (const inv of items as PurchaseInvoice[]) {
        await supabase.from('purchase_invoice_items').delete().eq('invoice_id', inv.id);
        const itemRows = buildPurchaseItemRows(inv, parents);
        if (itemRows.length > 0) {
          await upsertWithFkFallback('purchase_invoice_items', itemRows, parents, (p) =>
            buildPurchaseItemRows(inv, p)
          );
        }
      }
    }
  },

  async deleteIds(table: SupabaseTableName, ids: string[]): Promise<void> {
    if (!ids || ids.length === 0) return;
    const supabase = getSupabaseClient();
    const { error } = await supabase.from(table).delete().in('id', ids);
    if (error) {
      throw new Error(`Supabase delete error on ${table}: ${error.message}`);
    }
  },

  async getDatabaseCounts(): Promise<Record<SupabaseTableName, number>> {
    const supabase = getSupabaseClient();
    const tables: SupabaseTableName[] = [
      'shop_settings',
      'accounts',
      'categories',
      'expense_categories',
      'products',
      'customers',
      'suppliers',
      'store_users',
      'sales_invoices',
      'sales_invoice_items',
      'purchase_invoices',
      'purchase_invoice_items',
      'transactions',
      'expenses',
      'maintenance_orders',
      'fawry_transactions',
      'daily_closings',
      'commission_rules',
      'return_records',
      'pre_opening_entries',
      'historical_payments',
      'audit_logs',
    ];

    const entries = await Promise.all(
      tables.map(async (t) => {
        const { count, error } = await supabase
          .from(t)
          .select('*', { count: 'exact', head: true });
        if (error) {
          throw new Error(`Count error on ${t}: ${error.message}`);
        }
        return [t, count || 0] as const;
      })
    );

    return Object.fromEntries(entries) as Record<SupabaseTableName, number>;
  },

  async importFullBackupToSupabase(
    rawPayload: any,
    onProgress?: (msg: string) => void
  ): Promise<MigrationResult> {
    try {
      const data = rawPayload?.data ? rawPayload.data : rawPayload;
      if (!data || typeof data !== 'object') {
        return { success: false, rows: [], totalBefore: 0, totalAfter: 0, error: 'صيغة ملف النسخة الاحتياطية غير صالحة' };
      }

      const pickArr = (camel: string, snake?: string): any[] => {
        const val = data[camel] ?? (snake ? data[snake] : undefined);
        return Array.isArray(val) ? val : [];
      };

      const rawShopSettings = data.shopSettings || data.shop_settings || null;
      const shopSettings = Array.isArray(rawShopSettings)
        ? rawShopSettings[0] || null
        : rawShopSettings && typeof rawShopSettings === 'object'
        ? rawShopSettings
        : null;
      const accounts = pickArr('accounts');
      const categories = pickArr('categories');
      const expenseCategories = pickArr('expenseCategories', 'expense_categories');
      const products = pickArr('products');
      const customers = pickArr('customers');
      const suppliers = pickArr('suppliers');
      const users = pickArr('users', 'store_users');
      const salesInvoices = pickArr('salesInvoices', 'sales_invoices');
      const purchaseInvoices = pickArr('purchaseInvoices', 'purchase_invoices');
      const transactions = pickArr('transactions');
      const expenses = pickArr('expenses');
      const rawMaint = pickArr('maintenanceOrders', 'maintenance_orders');
      const maintenanceOrders = rawMaint.map((o) =>
        migrateLegacyMaintenanceOrder(o, transactions, accounts)
      );
      const fawryTransactions = pickArr('fawryTransactions', 'fawry_transactions');
      const dailyClosings = pickArr('dailyClosings', 'daily_closings');
      const commissionRules = pickArr('commissionRules', 'commission_rules');
      const returnRecords = pickArr('returnRecords', 'return_records');
      const preOpeningEntries = pickArr('preOpeningEntries', 'pre_opening_entries');
      const historicalPayments = pickArr('historicalPayments', 'historical_payments');
      const auditLogs = pickArr('auditLogs', 'audit_logs');

      const parents: KnownParentIds = {
        accountIds: new Set(accounts.map((a) => a.id).filter(Boolean)),
        customerIds: new Set(customers.map((c) => c.id).filter(Boolean)),
        supplierIds: new Set(suppliers.map((s) => s.id).filter(Boolean)),
        productIds: new Set(products.map((p) => p.id).filter(Boolean)),
      };

      // Stage 1: Parent Tables
      onProgress?.('جاري ترحيل الإعدادات والحسابات والتصنيفات والمنتجات والعملاء والموردين...');
      if (shopSettings) {
        await upsertInChunks('shop_settings', [buildRowForTable('shop_settings', shopSettings, parents)]);
      }
      await upsertInChunks('accounts', accounts.map((x) => buildRowForTable('accounts', x, parents)));
      await upsertInChunks('categories', categories.map((x) => buildRowForTable('categories', x, parents)));
      await upsertInChunks('expense_categories', expenseCategories.map((x) => buildRowForTable('expense_categories', x, parents)));
      await upsertInChunks('products', products.map((x) => buildRowForTable('products', x, parents)));
      await upsertInChunks('customers', customers.map((x) => buildRowForTable('customers', x, parents)));
      await upsertInChunks('suppliers', suppliers.map((x) => buildRowForTable('suppliers', x, parents)));
      await upsertInChunks('store_users', users.map((x) => buildRowForTable('store_users', x, parents)));
      await upsertInChunks('commission_rules', commissionRules.map((x) => buildRowForTable('commission_rules', x, parents)));

      // Verify committed parent IDs directly from Supabase before inserting dependent child records
      const committedParents = await fetchLiveParentIds();

      // Stage 2: Invoices & Child Items
      onProgress?.('جاري ترحيل فواتير المبيعات والمشتريات وبنودها...');
      await upsertWithFkFallback('sales_invoices', salesInvoices, committedParents);
      const validSalesIds = await fetchAllIds('sales_invoices');
      const committedSales = salesInvoices.filter((inv) => inv && validSalesIds.has(inv.id));
      const saleItemRows = committedSales.flatMap((inv) => buildSaleItemRows(inv, committedParents));
      await upsertWithFkFallback('sales_invoice_items', saleItemRows, committedParents, (p) =>
        committedSales.flatMap((inv) => buildSaleItemRows(inv, p))
      );

      await upsertWithFkFallback('purchase_invoices', purchaseInvoices, committedParents);
      const validPurchaseIds = await fetchAllIds('purchase_invoices');
      const committedPurchases = purchaseInvoices.filter((inv) => inv && validPurchaseIds.has(inv.id));
      const purchaseItemRows = committedPurchases.flatMap((inv) => buildPurchaseItemRows(inv, committedParents));
      await upsertWithFkFallback('purchase_invoice_items', purchaseItemRows, committedParents, (p) =>
        committedPurchases.flatMap((inv) => buildPurchaseItemRows(inv, p))
      );

      // Stage 3: Transactions, Expenses, Maintenance & Logs
      onProgress?.('جاري ترحيل الخزنة والمحافظ والمصروفات والصيانة...');
      await upsertWithFkFallback('maintenance_orders', maintenanceOrders, committedParents);
      await upsertWithFkFallback('transactions', transactions, committedParents);
      await upsertWithFkFallback('expenses', expenses, committedParents);
      await upsertWithFkFallback('fawry_transactions', fawryTransactions, committedParents);
      await upsertInChunks('daily_closings', dailyClosings.map((x) => buildRowForTable('daily_closings', x, committedParents)));
      await upsertInChunks('return_records', returnRecords.map((x) => buildRowForTable('return_records', x, committedParents)));
      await upsertInChunks('pre_opening_entries', preOpeningEntries.map((x) => buildRowForTable('pre_opening_entries', x, committedParents)));
      await upsertInChunks('historical_payments', historicalPayments.map((x) => buildRowForTable('historical_payments', x, committedParents)));
      await upsertInChunks('audit_logs', auditLogs.map((x) => buildRowForTable('audit_logs', x, committedParents)));

      onProgress?.('جاري مطابقة أعداد السجلات بعد الترحيل...');
      const afterCounts = await this.getDatabaseCounts();

      const beforeSpec: Array<{ table: SupabaseTableName; label: string; beforeCount: number }> = [
        { table: 'products', label: 'المنتجات والمخزون', beforeCount: products.length },
        { table: 'accounts', label: 'الخزنة والمحافظ', beforeCount: accounts.length },
        { table: 'customers', label: 'العملاء', beforeCount: customers.length },
        { table: 'suppliers', label: 'الموردون', beforeCount: suppliers.length },
        { table: 'sales_invoices', label: 'فواتير المبيعات', beforeCount: salesInvoices.length },
        { table: 'sales_invoice_items', label: 'بنود المبيعات', beforeCount: saleItemRows.length },
        { table: 'purchase_invoices', label: 'فواتير المشتريات', beforeCount: purchaseInvoices.length },
        { table: 'purchase_invoice_items', label: 'بنود المشتريات', beforeCount: purchaseItemRows.length },
        { table: 'transactions', label: 'حركات الخزنة والمحافظ', beforeCount: transactions.length },
        { table: 'expenses', label: 'المصروفات', beforeCount: expenses.length },
        { table: 'maintenance_orders', label: 'عمليات الصيانة', beforeCount: maintenanceOrders.length },
        { table: 'fawry_transactions', label: 'عمليات فوري', beforeCount: fawryTransactions.length },
        { table: 'daily_closings', label: 'إغلاق اليومية', beforeCount: dailyClosings.length },
        { table: 'categories', label: 'تصنيفات المنتجات', beforeCount: categories.length },
        { table: 'expense_categories', label: 'تصنيفات المصروفات', beforeCount: expenseCategories.length },
        { table: 'commission_rules', label: 'قواعد العمولات', beforeCount: commissionRules.length },
        { table: 'return_records', label: 'المرتجعات', beforeCount: returnRecords.length },
        { table: 'pre_opening_entries', label: 'مصروفات التأسيس', beforeCount: preOpeningEntries.length },
        { table: 'historical_payments', label: 'المدفوعات السابقة', beforeCount: historicalPayments.length },
        { table: 'audit_logs', label: 'سجل المراجعة', beforeCount: auditLogs.length },
        { table: 'store_users', label: 'المستخدمون', beforeCount: users.length },
        { table: 'shop_settings', label: 'إعدادات المتجر', beforeCount: shopSettings ? 1 : 0 },
      ];

      const rows: MigrationCountRow[] = beforeSpec.map((s) => {
        const afterCount = afterCounts[s.table] || 0;
        return {
          table: s.table,
          label: s.label,
          beforeCount: s.beforeCount,
          afterCount,
          matched: afterCount >= s.beforeCount,
        };
      });

      const totalBefore = rows.reduce((sum, r) => sum + r.beforeCount, 0);
      const totalAfter = rows.reduce((sum, r) => sum + r.afterCount, 0);
      const mismatched = rows.filter((r) => !r.matched);

      return {
        success: mismatched.length === 0,
        rows,
        totalBefore,
        totalAfter,
        error:
          mismatched.length > 0
            ? `لم تتطابق أعداد السجلات بعد الترحيل في: ${mismatched.map((r) => r.label).join('، ')}`
            : undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        rows: [],
        totalBefore: 0,
        totalAfter: 0,
        error: err.message || 'فشل ترحيل البيانات إلى Supabase',
      };
    }
  },

  subscribeRealtime(
    onChange: (payload: {
      table: SupabaseTableName;
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      newRow: any;
      oldRow: any;
    }) => void
  ): () => void {
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel('elhelal-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        (payload: any) => {
          onChange({
            table: payload.table as SupabaseTableName,
            eventType: payload.eventType,
            newRow: payload.new,
            oldRow: payload.old,
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};
