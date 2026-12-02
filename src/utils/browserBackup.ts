import { migrateLegacyMaintenanceOrder } from './maintenanceMigration.ts';

export const LEGACY_STORAGE_KEYS = [
  'EL_HELAL_STORE_DATA_V3_LIVE',
  'EL_HELAL_STORE_DATA_V2',
  'EL_HELAL_STORE_DATA',
] as const;

export interface BrowserBackupData {
  version: string;
  exportedAt: string;
  source: 'browser_localStorage' | 'store_state';
  shopName: string;
  accounts: any[];
  products: any[];
  customers: any[];
  suppliers: any[];
  transactions: any[];
  expenses: any[];
  maintenanceOrders: any[];
  salesInvoices: any[];
  purchaseInvoices: any[];
  fawryTransactions: any[];
  dailyClosings: any[];
  commissionRules: any[];
  auditLogs: any[];
  returnRecords: any[];
  preOpeningEntries: any[];
  categories: any[];
  expenseCategories: any[];
  historicalPayments: any[];
  users: any[];
  shopSettings: Record<string, any>;
}

export function hasLegacyBrowserData(): boolean {
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw && raw.length > 20) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function extractLegacyBrowserBackup(): BrowserBackupData | null {
  try {
    let parsed: any = null;
    for (const key of LEGACY_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          parsed = obj;
          break;
        }
      }
    }
    if (!parsed) return null;

    let historicalPayments: any[] = [];
    try {
      const hpRaw = localStorage.getItem('elhelal_historical_payments');
      if (hpRaw) {
        const hp = JSON.parse(hpRaw);
        if (Array.isArray(hp)) historicalPayments = hp;
      }
    } catch {
      // ignore
    }

    const rawTx = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    const rawAccounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    const rawMaint = Array.isArray(parsed.maintenanceOrders || parsed.maintenance_orders)
      ? (parsed.maintenanceOrders || parsed.maintenance_orders).map((o: any) =>
          migrateLegacyMaintenanceOrder(o, rawTx, rawAccounts)
        )
      : [];

    const shopSettings = parsed.shopSettings || parsed.shop_settings || {};

    return {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      source: 'browser_localStorage',
      shopName: shopSettings?.shopName || 'الهلال ستور - EL HELAL STORE',
      accounts: rawAccounts,
      products: Array.isArray(parsed.products) ? parsed.products : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
      transactions: rawTx,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      maintenanceOrders: rawMaint,
      salesInvoices: Array.isArray(parsed.salesInvoices || parsed.sales_invoices)
        ? parsed.salesInvoices || parsed.sales_invoices
        : [],
      purchaseInvoices: Array.isArray(parsed.purchaseInvoices || parsed.purchase_invoices)
        ? parsed.purchaseInvoices || parsed.purchase_invoices
        : [],
      fawryTransactions: Array.isArray(parsed.fawryTransactions || parsed.fawry_transactions)
        ? parsed.fawryTransactions || parsed.fawry_transactions
        : [],
      dailyClosings: Array.isArray(parsed.dailyClosings || parsed.daily_closings)
        ? parsed.dailyClosings || parsed.daily_closings
        : [],
      commissionRules: Array.isArray(parsed.commissionRules || parsed.commission_rules)
        ? parsed.commissionRules || parsed.commission_rules
        : [],
      auditLogs: Array.isArray(parsed.auditLogs || parsed.audit_logs)
        ? parsed.auditLogs || parsed.audit_logs
        : [],
      returnRecords: Array.isArray(parsed.returnRecords || parsed.return_records)
        ? parsed.returnRecords || parsed.return_records
        : [],
      preOpeningEntries: Array.isArray(parsed.preOpeningEntries || parsed.pre_opening_entries)
        ? parsed.preOpeningEntries || parsed.pre_opening_entries
        : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      expenseCategories: Array.isArray(parsed.expenseCategories || parsed.expense_categories)
        ? parsed.expenseCategories || parsed.expense_categories
        : [],
      historicalPayments:
        Array.isArray(parsed.historicalPayments) && parsed.historicalPayments.length > 0
          ? parsed.historicalPayments
          : historicalPayments,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      shopSettings,
    };
  } catch (err) {
    console.warn('[BrowserBackup] Failed to extract legacy browser data:', err);
    return null;
  }
}

export function downloadBackupJson(payload: string | Record<string, any>, filename?: string): void {
  const jsonStr = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `elhelal-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
