import { Account, Product, Customer, Supplier, MaintenanceOrder, Expense, User, AuditLog, Transaction, CommissionRule } from '../types';

// الحسابات المالية الأساسية الثابتة للمحل بأرصدة صفرية تامة
export const initialAccounts: Account[] = [
  {
    id: 'acc_cash',
    name: 'خزنة المحل – نقدية (الدرج)',
    type: 'cash',
    balance: 0,
    initialBalance: 0,
    accountNumber: 'DRAWER-01',
    notes: 'الخزنة النقدية الأساسية الثابتة للمحل (الدرج)',
    color: '#10b981',
  },
  {
    id: 'acc_voda_cash',
    name: 'محفظة فودافون كاش (رئيسية)',
    type: 'vodafone_cash',
    balance: 0,
    initialBalance: 0,
    accountNumber: '010XXXXXXXX',
    notes: 'محفظة فودافون كاش الأساسية لتحويلات وسحب الزبائن',
    color: '#ef4444',
  },
  {
    id: 'acc_insta',
    name: 'محفظة إنستاباي (InstaPay)',
    type: 'instapay',
    balance: 0,
    initialBalance: 0,
    accountNumber: 'IPN-HELAL',
    notes: 'حساب استقبال تحويلات إنستاباي البنكية واللحظية',
    color: '#8b5cf6',
  },
  {
    id: 'acc_fawry_main',
    name: 'فوري: الحساب الرئيسي',
    type: 'fawry_main',
    balance: 0,
    initialBalance: 0,
    allowNegativeBalance: true, // الحساب الرئيسي فقط مسموح له بالسالب
    accountNumber: 'FAWRY-MAIN',
    notes: 'حساب فوري الأساسي للفواتير والخدمات والمرافق العامة',
    color: '#f59e0b',
  },
  {
    id: 'acc_fawry_hawa',
    name: 'فوري: كارت والهوا',
    type: 'fawry_hawa',
    balance: 0,
    initialBalance: 0,
    allowNegativeBalance: false,
    accountNumber: 'FAWRY-HAWA',
    notes: 'رصيد فوري المخصص لشحن الكروت والباقات الهوائية',
    color: '#06b6d4',
  },
  {
    id: 'acc_fawry_cashout',
    name: 'فوري: الكاش أوت',
    type: 'fawry_cashout',
    balance: 0,
    initialBalance: 0,
    allowNegativeBalance: false,
    accountNumber: 'FAWRY-CASHOUT',
    notes: 'حساب سحب الكاش والفيزا عبر ماكينة فوري POS',
    color: '#8b5cf6',
  },
  {
    id: 'acc_yellow_card',
    name: 'الكارت الأصفر (خارجي)',
    type: 'fawry_yellow',
    balance: 0,
    initialBalance: 0,
    allowNegativeBalance: false,
    accountNumber: 'YELLOW-CARD',
    notes: 'حساب الكارت الأصفر الخارجي المستقل للتحويل للرئيسي (0 رسوم)',
    color: '#eab308',
  },
];

// مصفوفات فارغة بدون أي بيانات وهمية
export const initialProducts: Product[] = [];
export const initialCustomers: Customer[] = [];
export const initialSuppliers: Supplier[] = [];
export const initialMaintenanceOrders: MaintenanceOrder[] = [];
export const initialExpenses: Expense[] = [];
export const initialTransactions: Transaction[] = [];
export const initialCommissionRules: CommissionRule[] = [];

// المستخدمين المعتمدين: مالك المشروع محمود هلال
export const initialUsers: User[] = [
  {
    id: 'usr_admin',
    email: 'admin@alhelal.com',
    username: 'admin',
    name: 'محمود هلال',
    role: 'admin',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    permissions: {
      view_reports: true,
      view_profits: true,
      view_treasury: true,
      execute_collection: true,
      view_sales: true,
      create_sale: true,
      edit_sale: true,
      cancel_sale: true,
      view_inventory: true,
      edit_inventory: true,
      view_customers: true,
      manage_customers: true,
      manage_users: true,
      manage_settings: true,
      backup_restore: true,
      canViewProfits: true,
      canCloseDay: true,
      canManageUsers: true,
      canViewLocks: true,
      canDoAdjustments: true,
      canEditCommissions: true,
      canManageExpenses: true,
    },
  },
];

export const initialAuditLogs: AuditLog[] = [
  {
    id: 'log_init',
    timestamp: new Date().toISOString(),
    userId: 'usr_admin',
    userName: 'محمود هلال',
    action: 'تهيئة وتصفير النظام',
    details: 'تم تفريغ كافة البيانات التجريبية وتصفير الأرصدة وجاهزية النظام لإدخال البيانات الحقيقية للمحل',
    category: 'system',
  },
];
