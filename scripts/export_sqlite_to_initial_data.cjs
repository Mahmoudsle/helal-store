const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, '../data/alhelal.sqlite');
const db = new DatabaseSync(dbPath);

function getTableData(t) {
  try {
    const rows = db.prepare('SELECT data FROM ' + t).all();
    return rows.map(r => JSON.parse(r.data));
  } catch(e) {
    console.warn(`[Export] Error reading table ${t}:`, e.message);
    return [];
  }
}

const accounts = getTableData('accounts');
const categories = getTableData('categories');
const expenseCategories = getTableData('expense_categories');
const products = getTableData('products');
const customers = getTableData('customers');
const suppliers = getTableData('suppliers');
const transactions = getTableData('transactions');
const expenses = getTableData('expenses');
const maintenanceOrders = getTableData('maintenance_orders');
const salesInvoices = getTableData('sales_invoices');
const purchaseInvoices = getTableData('purchase_invoices');
const dailyClosings = getTableData('daily_closings');
const commissionRules = getTableData('commission_rules');
const users = getTableData('users');
const shopSettingsList = getTableData('shop_settings');
const shopSettings = shopSettingsList.length > 0 ? shopSettingsList[0] : {
  shopName: 'الهلال ستور - EL HELAL STORE',
  shopPhone: '01067061630',
  shopAddress: 'محل الهلال ستور لخدمات المحمول والدفع الالكتروني ',
  isInitialSetupCompleted: true,
};

const tsContent = `import {
  Account,
  Product,
  Customer,
  Supplier,
  MaintenanceOrder,
  Expense,
  User,
  AuditLog,
  Transaction,
  CommissionRule,
  SaleInvoice,
  PurchaseInvoice,
  DailyShiftClosing,
  ShopSettings,
  CategoryItem,
  ExpenseCategoryItem,
} from '../types';

export const initialAccounts: Account[] = ${JSON.stringify(accounts, null, 2)};

export const initialCategories: CategoryItem[] = ${JSON.stringify(categories, null, 2)};

export const initialExpenseCategories: ExpenseCategoryItem[] = ${JSON.stringify(expenseCategories, null, 2)};

export const initialProducts: Product[] = ${JSON.stringify(products, null, 2)};

export const initialCustomers: Customer[] = ${JSON.stringify(customers, null, 2)};

export const initialSuppliers: Supplier[] = ${JSON.stringify(suppliers, null, 2)};

export const initialMaintenanceOrders: MaintenanceOrder[] = ${JSON.stringify(maintenanceOrders, null, 2)};

export const initialExpenses: Expense[] = ${JSON.stringify(expenses, null, 2)};

export const initialTransactions: Transaction[] = ${JSON.stringify(transactions, null, 2)};

export const initialSalesInvoices: SaleInvoice[] = ${JSON.stringify(salesInvoices, null, 2)};

export const initialPurchaseInvoices: PurchaseInvoice[] = ${JSON.stringify(purchaseInvoices, null, 2)};

export const initialDailyClosings: DailyShiftClosing[] = ${JSON.stringify(dailyClosings, null, 2)};

export const initialCommissionRules: CommissionRule[] = ${JSON.stringify(commissionRules, null, 2)};

export const initialUsers: User[] = ${JSON.stringify(users, null, 2)};

export const initialShopSettings: ShopSettings = ${JSON.stringify(shopSettings, null, 2)};

export const initialAuditLogs: AuditLog[] = [
  {
    id: 'log_init',
    timestamp: new Date().toISOString(),
    userId: 'usr_admin',
    userName: 'محمود هلال',
    action: 'تهيئة وتصفير النظام',
    details: 'تم تفريغ كافة البيانات التجريبية ومزامنة بيانات المحل الفعلية',
    category: 'system',
  },
];
`;

const outputPath = path.resolve(__dirname, '../src/data/initialData.ts');
fs.writeFileSync(outputPath, tsContent, 'utf8');
console.log('Successfully exported SQLite data to initialData.ts');
