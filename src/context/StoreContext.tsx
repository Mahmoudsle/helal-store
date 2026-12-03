import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import {
  Account,
  Transaction,
  TransactionType,
  Product,
  Customer,
  Supplier,
  MaintenanceOrder,
  MaintenanceStatus,
  CreateMaintenanceInput,
  CancelMaintenanceInput,
  Expense,
  DailyShiftClosing,
  AuditLog,
  User,
  SaleInvoice,
  PurchaseInvoice,
  FawryTransaction,
  FawrySystemState,
  FawryAccountDetail,
  FawryAccountKey,
  ShopSettings,
  ProductCategory,
  CommissionRule,
  ServiceCategory,
  OperationType,
  DebtCategory,
  InvoiceEditLog,
  ReturnRecord,
  ReturnItemRecord,
  PreOpeningEntry,
  PreOpeningCategory,
  PreOpeningPaymentStatus,
  PreOpeningFundingSource,
  PreOpeningSummary,
  HistoricalPaymentItem,
  AIStagedAction,
  CategoryItem,
  DEFAULT_PRODUCT_CATEGORIES,
  ExpenseCategoryItem,
  ExpenseAccountingType,
  DEFAULT_EXPENSE_CATEGORIES,
} from '../types';
import {
  initialAccounts,
  initialProducts,
  initialCustomers,
  initialSuppliers,
  initialMaintenanceOrders,
  initialExpenses,
  initialTransactions,
  initialAuditLogs,
  initialUsers,
  initialCommissionRules,
  initialSalesInvoices,
  initialPurchaseInvoices,
  initialDailyClosings,
  initialShopSettings,
} from '../data/initialData';
import { INITIAL_HISTORICAL_PAYMENTS } from '../data/historicalPaymentsData';
import { migrateLegacyMaintenanceOrder } from '../utils/maintenanceMigration';
import {
  createMaintenanceOrderState,
  updateMaintenanceOrderState,
  applyMaintenanceCustomerPayment,
  applyMaintenanceSupplierPayment,
  cancelMaintenanceOrderState,
} from '../services/maintenanceEngine';
import { auth, googleProvider } from '../firebase';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { firebaseDb } from '../services/firebaseDb';
import { localApiClient } from '../services/localApiClient';
import { cloudAutoSync, SyncEngineState } from '../services/cloudAutoSyncService';
import { isSupabaseConfigured, getSupabaseClient } from '../services/supabaseClient';
import { supabaseDb, SupabaseTableName, KnownParentIds } from '../services/supabaseDb';
import { generateUUID } from '../utils/uuid';
import { checkAssistantPermission } from '../services/aiActions';

interface StoreContextType {
  accounts: Account[];
  transactions: Transaction[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  maintenanceOrders: MaintenanceOrder[];
  salesInvoices: SaleInvoice[];
  purchaseInvoices: PurchaseInvoice[];
  fawryTransactions: FawryTransaction[];
  fawrySystem: FawrySystemState;
  updateFawryAccountBalance: (key: FawryAccountKey, newBalance: number) => void;
  expenses: Expense[];
  dailyClosings: DailyShiftClosing[];
  auditLogs: AuditLog[];
  currentUser: User;
  users: User[];
  activeTab: string;
  setActiveTab: (tab: string) => void;
  dateFilter: 'today' | 'week' | 'month' | 'all';
  setDateFilter: (filter: 'today' | 'week' | 'month' | 'all') => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;

  // Actions
  switchUser: (userId: string) => void;
  executeWalletCashOut: (data: {
    walletAccountId: string;
    cashAccountId: string;
    amount: number;
    commission: number;
    fee: number;
    referenceNo: string;
    customerName?: string;
    customerId?: string;
    deductCommissionFromCash: boolean; // خصم العمولة من الكاش المسلم للعميل
    settleCustomerDebtAmount?: number; // سداد مديونية سابقة من مبلغ السحب
    notes?: string;
  }) => void;
  executeWalletCashIn: (data: {
    walletAccountId: string;
    cashAccountId: string;
    amount: number;
    commission: number;
    fee: number;
    referenceNo: string;
    customerName?: string;
    customerPhone?: string;
    customerId?: string;
    paymentMode?: 'full' | 'partial' | 'debt'; // دفع كامل، جزئي، آجل
    paidCashAmount?: number; // المبلغ المسلم نقداً في الدرج
    newCustomerName?: string; // تسجيل عميل جديد فورياً
    notes?: string;
  }) => { success: boolean; error?: string };
  rollbackWalletTransaction: (transactionId: string, reason?: string) => { success: boolean; error?: string };
  executeTransfer: (data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    fee: number;
    isPersonal?: boolean;
    notes?: string;
  }) => void;
  executePersonalMovement: (data: {
    accountId: string;
    type: 'drawing' | 'deposit';
    amount: number;
    notes: string;
  }) => void;
  executeFawryService: (data: {
    serviceType: any;
    serviceTitle: string;
    amount: number;
    collectedFromCustomer: number;
    fawryFeeCost: number;
    shopCommission: number;
    referenceNumber: string;
    accountId: string;
    cashAccountId: string;
    notes?: string;
  }) => void;
  createSale: (invoice: Omit<SaleInvoice, 'id' | 'invoiceNumber' | 'date' | 'profit' | 'userId' | 'userName'>) => SaleInvoice;
  updateSaleInvoice: (invoiceId: string, updatedData: Partial<SaleInvoice>, editReason: string) => { success: boolean; error?: string };
  returnSale: (invoiceId: string, reason: string) => void;
  processSaleReturn: (data: {
    invoiceId: string;
    items: { productId: string; quantity: number; condition: 'good' | 'damaged' }[];
    refundMethod: 'cash_refund' | 'debt_reduction' | 'wallet';
    refundAccountId?: string;
    reason: string;
  }) => { success: boolean; error?: string };
  createPurchase: (invoice: Omit<PurchaseInvoice, 'id' | 'invoiceNumber' | 'date' | 'userId' | 'userName'>) => PurchaseInvoice;
  updatePurchaseInvoice: (invoiceId: string, updatedData: Partial<PurchaseInvoice>, editReason: string) => { success: boolean; error?: string };
  deletePurchaseInvoice: (invoiceId: string, reason?: string) => { success: boolean; error?: string };
  processPurchaseReturn: (data: {
    invoiceId: string;
    items: { productId: string; quantity: number }[];
    refundMethod: 'cash_refund' | 'debt_reduction' | 'wallet';
    refundAccountId?: string;
    reason: string;
  }) => { success: boolean; error?: string };
  returnRecords: ReturnRecord[];
  preOpeningEntries: PreOpeningEntry[];
  historicalPayments: HistoricalPaymentItem[];
  setHistoricalPayments: React.Dispatch<React.SetStateAction<HistoricalPaymentItem[]>>;
  addPreOpeningEntry: (entry: Omit<PreOpeningEntry, 'id'>) => PreOpeningEntry;
  updatePreOpeningEntry: (id: string, updates: Partial<PreOpeningEntry>) => Promise<void>;
  deletePreOpeningEntry: (id: string) => Promise<void>;
  splitPreOpeningEntry: (id: string, splitItems: Array<Omit<PreOpeningEntry, 'id'>>) => Promise<void>;
  loadInitialEstablishmentItems: () => Promise<void>;
  savePreOpeningSetup: (entries: PreOpeningEntry[], finalOpeningBalances?: { cash?: number; voda?: number; instapay?: number; fawry?: number }) => Promise<void>;
  executeAIStagedAction: (action: AIStagedAction) => Promise<{ success: boolean; message: string; createdEntity?: any }>;
  paySupplierDebt: (supplierId: string, amount: number, accountId: string, notes?: string) => void;
  collectCustomerDebt: (customerId: string, amount: number, accountId: string, notes?: string) => void;
  addManualCustomerDebt: (customerId: string, amount: number, reason: string, category?: DebtCategory, customDescription?: string) => { success: boolean; error?: string };
  createMaintenanceOrder: (input: CreateMaintenanceInput) => MaintenanceOrder;
  updateMaintenanceStatus: (orderId: string, status: MaintenanceStatus, note?: string) => void;
  updateMaintenanceOrder: (orderId: string, updates: Partial<MaintenanceOrder>) => void;
  recordMaintenanceCustomerPayment: (
    orderId: string,
    payment: {
      amount: number;
      accountId: string;
      paymentKind?: 'deposit' | 'partial' | 'full';
      notes?: string;
      markAsDelivered?: boolean;
      recordRemainingAsDebt?: boolean;
      customerId?: string;
    }
  ) => void;
  recordMaintenanceSupplierPayment: (
    orderId: string,
    payment: {
      amount: number;
      accountId: string;
      supplierId?: string;
      supplierName?: string;
      notes?: string;
    }
  ) => void;
  cancelMaintenanceOrder: (orderId: string, input: CancelMaintenanceInput) => { success: boolean; error?: string };
  deleteMaintenanceOrder: (orderId: string) => { success: boolean; error?: string };
  addExpense: (expense: Omit<Expense, 'id' | 'userId' | 'userName' | 'date'> & { date?: string }) => void;
  updateExpense: (id: string, updates: Partial<Expense>, reason?: string) => { success: boolean; error?: string };
  cancelExpense: (id: string, reason: string) => { success: boolean; error?: string };
  deleteExpense: (id: string, reason?: string) => { success: boolean; error?: string };
  performDailyClosing: (reconciliations: DailyShiftClosing['accountsReconciliation'], notes?: string) => void;
  reopenShift: (closingId: string) => void;
  addProduct: (product: Omit<Product, 'id'>) => Product;
  updateProduct: (id: string, product: Partial<Product>) => void;
  archiveProduct: (id: string) => { success: boolean; message: string };
  unarchiveProduct: (id: string) => { success: boolean; message: string };
  deleteProductSafely: (id: string) => { success: boolean; error?: string };
  commissionRules: CommissionRule[];
  addCommissionRule: (rule: Omit<CommissionRule, 'id' | 'createdAt'>) => void;
  updateCommissionRule: (id: string, updates: Partial<CommissionRule>) => void;
  deleteCommissionRule: (id: string) => void;
  calculateCommission: (params: {
    serviceCategory: ServiceCategory;
    operationType: OperationType;
    amount: number;
    accountId?: string;
    customerId?: string;
  }) => { commission: number; rule?: CommissionRule };
  executeFawryInternalTransfer: (data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    fee?: number;
    notes?: string;
  }) => void;
  executeRepresentativeRecharge: (data: {
    beneficiaryAccountId: string;
    amount: number;
    paymentStatus: 'paid_cash' | 'due_to_supplier';
    representativeName?: string;
    supplierId?: string;
    notes?: string;
  }) => void;
  executeYellowCardAtmWithdrawal: (data: {
    yellowAccountId: string;
    cashAccountId: string;
    amount: number;
    fee?: number;
    notes?: string;
  }) => void;
  executeVisaCashOut: (data: {
    cashoutAccountId: string;
    payoutAccountId: string;
    scenario: 'above_amount' | 'from_amount' | 'instapay_payout';
    baseAmount: number;
    machineFee: number;
    shopCommission: number;
    clientReceivesAmount: number;
    referenceNumber: string;
    notes?: string;
    customerName?: string;
    customerId?: string;
  }) => void;
  addStockAdjustment: (productId: string, newQuantity: number, reason: string) => void;
  categories: CategoryItem[];
  addCategory: (name: string, code?: string) => CategoryItem;
  updateCategory: (id: string, updates: Partial<CategoryItem>) => void;
  deleteCategory: (id: string) => boolean;
  expenseCategories: ExpenseCategoryItem[];
  addExpenseCategory: (data: { name: string; accountingType?: ExpenseAccountingType; code?: string }) => { success: boolean; category?: ExpenseCategoryItem; error?: string };
  updateExpenseCategory: (id: string, updates: Partial<ExpenseCategoryItem>) => { success: boolean; error?: string };
  toggleExpenseCategoryStatus: (id: string) => { success: boolean; error?: string };
  deleteExpenseCategory: (id: string) => { success: boolean; archived?: boolean; message: string };
  addCustomer: (customer: Omit<Customer, 'id' | 'createdAt' | 'balanceDebt'> & { initialDebt?: number; initialDebtCategory?: DebtCategory; initialDebtCustomDescription?: string }) => Customer;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  deleteCustomer: (id: string, force?: boolean) => { success: boolean; error?: string };
  toggleCustomerStatus: (id: string) => { success: boolean; isArchived?: boolean };
  addSupplier: (supplier: Omit<Supplier, 'id' | 'createdAt' | 'balanceDue'> & { initialDebt?: number }) => Supplier;
  deleteSupplier: (id: string, force?: boolean) => { success: boolean; error?: string };
  addAccount: (account: Omit<Account, 'id' | 'balance'>) => void;
  updateAccount: (accountId: string, updates: Partial<Account>) => void;
  deleteAccount: (accountId: string) => boolean;
  exportBackup: () => string;
  importBackup: (jsonStr: string) => boolean;
  resetToDefaults: () => void;
  shopSettings: ShopSettings;
  updateShopSettings: (settings: Partial<ShopSettings>) => void;
  isInitialSetupOpen: boolean;
  setIsInitialSetupOpen: (open: boolean) => void;
  saveInitialSetup: (data: {
    cash: number;
    voda: number;
    vodaNumber?: string;
    instapay: number;
    instapayAddress?: string;
    fawry: number;
    shopPhone?: string;
    shopAddress?: string;
    initialProducts?: Array<{
      name: string;
      category: ProductCategory;
      purchaseCost: number;
      sellingPrice: number;
      stockQuantity: number;
      minAlertStock?: number;
      barcode?: string;
    }>;
  }) => void;
  firebaseAuthUser: FirebaseUser | null;
  isAuthLoading: boolean;
  isCloudSyncActive: boolean;
  isCloudModalOpen: boolean;
  setIsCloudModalOpen: (open: boolean) => void;
  isUsersModalOpen: boolean;
  setIsUsersModalOpen: (open: boolean) => void;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerManagerAccount: (email: string, pass: string, name?: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logoutFirebase: () => Promise<void>;
  syncAllToCloud: () => Promise<void>;
  refreshUsers: () => Promise<User[]>;
  addUser: (user: Omit<User, 'id'>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  updateUser: (id: string, updates: Partial<User>) => Promise<void>;
  executeCompleteDataWipe: () => Promise<{ success: boolean; message: string }>;
  isLocalAuthenticated: boolean;
  loginLocal: (identifier: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logoutLocal: () => Promise<void>;
  resetUserPassword: (id: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  hasPermission: (permissionKey: string) => boolean;
  loginWithPin: (pin: string) => boolean;
  lockScreen: () => void;
  listSqliteBackups: () => Promise<any[]>;
  createSqliteBackup: (type?: 'startup' | 'scheduled' | 'manual') => Promise<any>;
  restoreSqliteBackup: (filename: string) => Promise<boolean>;
  syncEngineState: SyncEngineState;
  triggerManualSync: () => Promise<boolean>;
  retryFailedSync: () => Promise<void>;
  clearSyncedQueue: () => Promise<void>;
  createCloudBackupSnapshot: (meta?: any) => Promise<any>;
  isSupabaseMode: boolean;
  isSupabaseMigrationOpen: boolean;
  setIsSupabaseMigrationOpen: (open: boolean) => void;
  refreshFromSupabase: () => Promise<void>;
  supabaseSyncStatus: 'idle' | 'syncing' | 'error';
  supabaseAuthError: string | null;
  clearSupabaseAuthError: () => void;
  isPasswordRecoveryMode: boolean;
  sendPasswordResetEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  completePasswordRecovery: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'EL_HELAL_STORE_DATA_V3_LIVE';

function formatSupabaseFetchError(err: any): string {
  const msg = String(err?.message || err || 'تعذر تحميل البيانات من Supabase');
  if (/permission denied for table/i.test(msg)) {
    return `${msg} — يرجى تشغيل ملف supabase/schema.sql داخل Supabase SQL Editor لمنح صلاحيات القراءة والكتابة للمستخدم المسجل (authenticated).`;
  }
  return msg;
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isSupabaseMode = isSupabaseConfigured();
  const [isSupabaseMigrationOpen, setIsSupabaseMigrationOpen] = useState<boolean>(false);
  const [supabaseSyncStatus, setSupabaseSyncStatus] = useState<'idle' | 'syncing' | 'error'>('idle');
  const [supabaseAuthError, setSupabaseAuthError] = useState<string | null>(null);
  const clearSupabaseAuthError = () => setSupabaseAuthError(null);
  const [isPasswordRecoveryMode, setIsPasswordRecoveryMode] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.location.hash.includes('type=recovery');
    } catch {
      return false;
    }
  });
  const isRecoveryRef = useRef<boolean>(isPasswordRecoveryMode);
  const isSupabaseHydratedRef = useRef<boolean>(false);
  const syncedSnapshotRef = useRef<Record<string, Map<string, string>>>({});
  const syncedShopSettingsRef = useRef<string>('');
  const supabaseWriteQueueRef = useRef<Promise<void>>(Promise.resolve());

  // In Supabase mode, localStorage is NEVER used as a data source.
  const loadSavedData = () => {
    if (isSupabaseMode) return null;
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.products) && parsed.products.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Failed to load localStorage state:', e);
    }
    return null;
  };

  const savedData = loadSavedData();

  const [accounts, setAccounts] = useState<Account[]>(
    isSupabaseMode ? [] : (savedData?.accounts || initialAccounts)
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    if (isSupabaseMode) return [];
    const raw = savedData?.transactions || initialTransactions;
    return [...raw].sort((a, b) => {
      const timeA = new Date(a.date || a.createdAt).getTime();
      const timeB = new Date(b.date || b.createdAt).getTime();
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });
  });
  const [products, setProducts] = useState<Product[]>(
    isSupabaseMode ? [] : (savedData?.products || initialProducts)
  );
  const [categories, setCategories] = useState<CategoryItem[]>(() => {
    if (isSupabaseMode) return [];
    return savedData?.categories && savedData.categories.length > 0
      ? savedData.categories
      : DEFAULT_PRODUCT_CATEGORIES;
  });
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategoryItem[]>(() => {
    if (isSupabaseMode) return [];
    return savedData?.expenseCategories && savedData.expenseCategories.length > 0
      ? savedData.expenseCategories
      : DEFAULT_EXPENSE_CATEGORIES;
  });
  const [customers, setCustomers] = useState<Customer[]>(
    isSupabaseMode ? [] : (savedData?.customers || initialCustomers)
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(
    isSupabaseMode ? [] : (savedData?.suppliers || initialSuppliers)
  );
  const [maintenanceOrders, setMaintenanceOrders] = useState<MaintenanceOrder[]>(() => {
    if (isSupabaseMode) return [];
    const rawList = savedData?.maintenanceOrders || initialMaintenanceOrders;
    return Array.isArray(rawList)
      ? rawList.map((o: any) => migrateLegacyMaintenanceOrder(o, savedData?.transactions || initialTransactions, savedData?.accounts || initialAccounts))
      : [];
  });
  const [salesInvoices, setSalesInvoices] = useState<SaleInvoice[]>(
    isSupabaseMode ? [] : (savedData?.salesInvoices || initialSalesInvoices)
  );
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>(
    isSupabaseMode ? [] : (savedData?.purchaseInvoices || initialPurchaseInvoices)
  );
  const [fawryTransactions, setFawryTransactions] = useState<FawryTransaction[]>(
    isSupabaseMode ? [] : (savedData?.fawryTransactions || [])
  );
  const [expenses, setExpenses] = useState<Expense[]>(
    isSupabaseMode ? [] : (savedData?.expenses || initialExpenses)
  );
  const [dailyClosings, setDailyClosings] = useState<DailyShiftClosing[]>(
    isSupabaseMode ? [] : (savedData?.dailyClosings || initialDailyClosings)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(
    isSupabaseMode ? [] : (savedData?.auditLogs || initialAuditLogs)
  );
  const [returnRecords, setReturnRecords] = useState<ReturnRecord[]>(
    isSupabaseMode ? [] : (savedData?.returnRecords || [])
  );
  const [preOpeningEntries, setPreOpeningEntries] = useState<PreOpeningEntry[]>(
    isSupabaseMode ? [] : (savedData?.preOpeningEntries || [])
  );
  const [historicalPayments, setHistoricalPayments] = useState<HistoricalPaymentItem[]>(() => {
    if (isSupabaseMode) return [];
    const saved = localStorage.getItem('elhelal_historical_payments');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return INITIAL_HISTORICAL_PAYMENTS;
  });

  useEffect(() => {
    if (isSupabaseMode) return;
    try {
      localStorage.setItem('elhelal_historical_payments', JSON.stringify(historicalPayments));
    } catch (e) {}
  }, [historicalPayments, isSupabaseMode]);
  const [commissionRules, setCommissionRules] = useState<CommissionRule[]>(
    isSupabaseMode ? [] : (savedData?.commissionRules || initialCommissionRules)
  );
  const [users, setUsers] = useState<User[]>(
    isSupabaseMode ? [] : (savedData?.users || initialUsers)
  );
  const [currentUser, setCurrentUser] = useState<User>(() => {
    if (isSupabaseMode) {
      return {
        ...initialUsers[0],
        id: 'supabase_pending',
        email: '',
        name: 'صاحب المحل',
      };
    }
    const savedUserId = localStorage.getItem('EL_HELAL_ACTIVE_USER_ID');
    const existing = (savedData?.users || initialUsers).find((u: User) => u.id === savedUserId);
    return existing || initialUsers[0];
  });
  const [isLocalAuthenticated, setIsLocalAuthenticated] = useState<boolean>(() => {
    if (isSupabaseMode) return false;
    return localStorage.getItem('EL_HELAL_LOCKED_SCREEN') !== 'true';
  });
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [dateFilter, setDateFilter] = useState<'today' | 'week' | 'month' | 'all'>('today');

  // Theme State: 'dark' (Obsidian & Gold) is the default
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('elhelal_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'dark';
  });

  const setTheme = (newTheme: 'light' | 'dark') => {
    setThemeState(newTheme);
    localStorage.setItem('elhelal_theme', newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  };

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  }, [theme]);

  const [firebaseAuthUser, setFirebaseAuthUser] = useState<FirebaseUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isCloudSyncActive, setIsCloudSyncActive] = useState<boolean>(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState<boolean>(false);
  const [isUsersModalOpen, setIsUsersModalOpen] = useState<boolean>(false);
  const [syncEngineState, setSyncEngineState] = useState<SyncEngineState>(() => cloudAutoSync.getState());

  useEffect(() => {
    if (isSupabaseMode) return;
    const unsub = cloudAutoSync.subscribe((state) => {
      setSyncEngineState(state);
    });
    const cleanup = cloudAutoSync.init();
    return () => {
      unsub();
      cleanup();
    };
  }, [isSupabaseMode]);

  const triggerManualSync = async () => {
    return await cloudAutoSync.triggerAutoSync();
  };

  const retryFailedSync = async () => {
    await cloudAutoSync.retryFailedItems();
  };

  const clearSyncedQueue = async () => {
    await cloudAutoSync.clearSyncedQueue();
  };

  const createCloudBackupSnapshot = async (meta: any = {}) => {
    const dump = {
      accounts,
      products,
      customers,
      suppliers,
      transactions,
      expenses,
      maintenanceOrders,
      salesInvoices,
      purchaseInvoices,
      fawryTransactions,
      dailyClosings,
      commissionRules,
      auditLogs,
      returnRecords,
      preOpeningEntries,
      categories,
      expenseCategories,
      users,
      shop_settings: shopSettings,
    };
    return await cloudAutoSync.createCloudBackup(dump, meta);
  };

  const [shopSettings, setShopSettings] = useState<ShopSettings>(() => {
    if (isSupabaseMode) {
      return {
        shopName: 'الهلال ستور - EL HELAL STORE',
        shopPhone: '',
        shopAddress: '',
        isInitialSetupCompleted: true,
      };
    }
    return savedData?.shopSettings || initialShopSettings;
  });
  const [isInitialSetupOpen, setIsInitialSetupOpen] = useState<boolean>(false);

  const buildSnapshotMap = (items: any[]): Map<string, string> => {
    const m = new Map<string, string>();
    for (const it of items) {
      if (it && it.id) m.set(it.id, JSON.stringify(it));
    }
    return m;
  };

  const sortRecordsByDateDesc = <T extends { date?: string; createdAt?: string; id?: string }>(items: T[]): T[] =>
    [...items].sort((a, b) => {
      const timeA = new Date(a.date || a.createdAt || 0).getTime() || 0;
      const timeB = new Date(b.date || b.createdAt || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });

  const applySupabaseHydration = (payload: Awaited<ReturnType<typeof supabaseDb.fetchAll>>) => {
    const sortedTx = sortRecordsByDateDesc(payload.transactions);
    const sortedExpenses = sortRecordsByDateDesc(payload.expenses);

    const nextSettings = payload.shopSettings || {
      shopName: 'الهلال ستور - EL HELAL STORE',
      shopPhone: '',
      shopAddress: '',
      isInitialSetupCompleted: true,
    };

    syncedSnapshotRef.current = {
      accounts: buildSnapshotMap(payload.accounts),
      categories: buildSnapshotMap(payload.categories),
      expense_categories: buildSnapshotMap(payload.expenseCategories),
      products: buildSnapshotMap(payload.products),
      customers: buildSnapshotMap(payload.customers),
      suppliers: buildSnapshotMap(payload.suppliers),
      store_users: buildSnapshotMap(payload.users),
      sales_invoices: buildSnapshotMap(payload.salesInvoices),
      purchase_invoices: buildSnapshotMap(payload.purchaseInvoices),
      transactions: buildSnapshotMap(sortedTx),
      expenses: buildSnapshotMap(sortedExpenses),
      maintenance_orders: buildSnapshotMap(payload.maintenanceOrders),
      fawry_transactions: buildSnapshotMap(payload.fawryTransactions),
      daily_closings: buildSnapshotMap(payload.dailyClosings),
      commission_rules: buildSnapshotMap(payload.commissionRules),
      return_records: buildSnapshotMap(payload.returnRecords),
      pre_opening_entries: buildSnapshotMap(payload.preOpeningEntries),
      historical_payments: buildSnapshotMap(payload.historicalPayments),
      audit_logs: buildSnapshotMap(payload.auditLogs),
    };
    syncedShopSettingsRef.current = JSON.stringify(nextSettings);

    isSupabaseHydratedRef.current = true;

    const resolvedCategories =
      payload.categories.length > 0 ? payload.categories : DEFAULT_PRODUCT_CATEGORIES;
    const resolvedExpenseCategories =
      payload.expenseCategories.length > 0 ? payload.expenseCategories : DEFAULT_EXPENSE_CATEGORIES;

    setAccounts(payload.accounts);
    setCategories(resolvedCategories);
    setExpenseCategories(resolvedExpenseCategories);
    setProducts(payload.products);
    setCustomers(payload.customers);
    setSuppliers(payload.suppliers);
    if (payload.users.length > 0) setUsers(payload.users);
    setSalesInvoices(payload.salesInvoices);
    setPurchaseInvoices(payload.purchaseInvoices);
    setTransactions(sortedTx);
    setExpenses(sortedExpenses);
    setMaintenanceOrders(payload.maintenanceOrders);
    setFawryTransactions(payload.fawryTransactions);
    setDailyClosings(payload.dailyClosings);
    setCommissionRules(payload.commissionRules);
    setReturnRecords(payload.returnRecords);
    setPreOpeningEntries(payload.preOpeningEntries);
    setHistoricalPayments(payload.historicalPayments);
    setAuditLogs(payload.auditLogs);
    setShopSettings(nextSettings);
  };

  const clearInMemoryStore = () => {
    isSupabaseHydratedRef.current = false;
    syncedSnapshotRef.current = {};
    syncedShopSettingsRef.current = '';
    setAccounts([]);
    setCategories([]);
    setExpenseCategories([]);
    setProducts([]);
    setCustomers([]);
    setSuppliers([]);
    setUsers([]);
    setSalesInvoices([]);
    setPurchaseInvoices([]);
    setTransactions([]);
    setExpenses([]);
    setMaintenanceOrders([]);
    setFawryTransactions([]);
    setDailyClosings([]);
    setCommissionRules([]);
    setReturnRecords([]);
    setPreOpeningEntries([]);
    setHistoricalPayments([]);
    setAuditLogs([]);
  };

  const refreshFromSupabase = async () => {
    if (!isSupabaseMode) return;
    const payload = await supabaseDb.fetchAll();
    applySupabaseHydration(payload);
  };

  // Supabase Auth + Hydration + Live Realtime Sync (when VITE_SUPABASE_URL & ANON KEY are set)
  useEffect(() => {
    if (!isSupabaseMode) return;
    const supabase = getSupabaseClient();
    let isMounted = true;
    let unsubRealtime: (() => void) | null = null;

    const handleSession = async (session: any, eventName?: string) => {
      if (!isMounted) return;
      if (eventName === 'PASSWORD_RECOVERY') {
        isRecoveryRef.current = true;
        setIsPasswordRecoveryMode(true);
        setIsLocalAuthenticated(false);
        setIsAuthLoading(false);
        return;
      }
      if (!session?.user) {
        clearInMemoryStore();
        setIsLocalAuthenticated(false);
        setIsAuthLoading(false);
        if (unsubRealtime) {
          unsubRealtime();
          unsubRealtime = null;
        }
        return;
      }
      if (isRecoveryRef.current) {
        setIsLocalAuthenticated(false);
        setIsAuthLoading(false);
        return;
      }

      try {
        setIsAuthLoading(true);
        setSupabaseAuthError(null);
        const ownerUser: User = {
          ...initialUsers[0],
          id: session.user.id,
          email: session.user.email || '',
          name: session.user.user_metadata?.name || 'محمود هلال',
          role: 'admin',
          isActive: true,
        };
        setCurrentUser(ownerUser);

        const payload = await supabaseDb.fetchAll();
        if (!isMounted) return;
        applySupabaseHydration(payload);

        const matchedProfile = payload.users.find(
          (u) => u.email && session.user.email && u.email.toLowerCase() === session.user.email.toLowerCase()
        );
        if (matchedProfile) setCurrentUser(matchedProfile);

        setIsLocalAuthenticated(true);

        // Prompt one-time migration screen if Supabase has no business records yet
        const isDbEmpty =
          payload.products.length === 0 &&
          payload.salesInvoices.length === 0 &&
          payload.transactions.length === 0 &&
          payload.maintenanceOrders.length === 0 &&
          payload.accounts.length === 0;
        if (isDbEmpty) {
          setIsSupabaseMigrationOpen(true);
        }

        if (!unsubRealtime) {
          unsubRealtime = supabaseDb.subscribeRealtime(({ table, eventType, newRow, oldRow }) => {
            if (!isMounted) return;
            if (table === 'sales_invoice_items' || table === 'purchase_invoice_items') {
              return;
            }
            if (table === 'shop_settings') {
              if (newRow?.data) {
                syncedShopSettingsRef.current = JSON.stringify(newRow.data);
                setShopSettings(newRow.data);
              }
              return;
            }

            const itemData = table === 'maintenance_orders' && newRow?.data
              ? migrateLegacyMaintenanceOrder(newRow.data)
              : newRow?.data;
            const targetId = newRow?.id || oldRow?.id || itemData?.id;
            if (!targetId) return;

            const snapMap = syncedSnapshotRef.current[table] || new Map<string, string>();
            if (eventType === 'DELETE') {
              snapMap.delete(targetId);
            } else if (itemData) {
              snapMap.set(targetId, JSON.stringify(itemData));
            }
            syncedSnapshotRef.current[table] = snapMap;

            const applyListUpdate = (setter: React.Dispatch<React.SetStateAction<any[]>>, sortByDate = false) => {
              setter((prev) => {
                let next: any[];
                if (eventType === 'DELETE') {
                  next = prev.filter((x) => x.id !== targetId);
                } else if (itemData) {
                  const exists = prev.some((x) => x.id === targetId);
                  next = exists
                    ? prev.map((x) => (x.id === targetId ? itemData : x))
                    : [itemData, ...prev];
                } else {
                  next = prev;
                }
                if (sortByDate) {
                  next = [...next].sort((a, b) => {
                    const tA = new Date(a.date || a.createdAt || a.timestamp || 0).getTime();
                    const tB = new Date(b.date || b.createdAt || b.timestamp || 0).getTime();
                    return tB - tA;
                  });
                }
                return next;
              });
            };

            switch (table) {
              case 'accounts': applyListUpdate(setAccounts); break;
              case 'categories': applyListUpdate(setCategories); break;
              case 'expense_categories': applyListUpdate(setExpenseCategories); break;
              case 'products': applyListUpdate(setProducts); break;
              case 'customers': applyListUpdate(setCustomers); break;
              case 'suppliers': applyListUpdate(setSuppliers); break;
              case 'store_users': applyListUpdate(setUsers); break;
              case 'sales_invoices': applyListUpdate(setSalesInvoices, true); break;
              case 'purchase_invoices': applyListUpdate(setPurchaseInvoices, true); break;
              case 'transactions': applyListUpdate(setTransactions, true); break;
              case 'expenses': applyListUpdate(setExpenses, true); break;
              case 'maintenance_orders': applyListUpdate(setMaintenanceOrders); break;
              case 'fawry_transactions': applyListUpdate(setFawryTransactions, true); break;
              case 'daily_closings': applyListUpdate(setDailyClosings, true); break;
              case 'commission_rules': applyListUpdate(setCommissionRules); break;
              case 'return_records': applyListUpdate(setReturnRecords, true); break;
              case 'pre_opening_entries': applyListUpdate(setPreOpeningEntries); break;
              case 'historical_payments': applyListUpdate(setHistoricalPayments); break;
              case 'audit_logs': applyListUpdate(setAuditLogs, true); break;
            }
          });
        }
      } catch (err) {
        console.error('[Supabase] Hydration failed:', err);
        if (isMounted) {
          setSupabaseAuthError(formatSupabaseFetchError(err));
        }
      } finally {
        if (isMounted) setIsAuthLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      handleSession(data.session);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      handleSession(session, event);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
      if (unsubRealtime) unsubRealtime();
    };
  }, [isSupabaseMode]);

  // Persist entity-level diffs directly to Supabase whenever local user mutates state
  useEffect(() => {
    if (!isSupabaseMode || !isLocalAuthenticated || !isSupabaseHydratedRef.current) return;

    const parents: KnownParentIds = {
      accountIds: new Set(accounts.map((a) => a.id).filter(Boolean)),
      customerIds: new Set(customers.map((c) => c.id).filter(Boolean)),
      supplierIds: new Set(suppliers.map((s) => s.id).filter(Boolean)),
      productIds: new Set(products.map((p) => p.id).filter(Boolean)),
    };

    const collectionsInOrder: Array<{ table: SupabaseTableName; items: any[] }> = [
      { table: 'accounts', items: accounts },
      { table: 'categories', items: categories },
      { table: 'expense_categories', items: expenseCategories },
      { table: 'products', items: products },
      { table: 'customers', items: customers },
      { table: 'suppliers', items: suppliers },
      { table: 'store_users', items: users },
      { table: 'commission_rules', items: commissionRules },
      { table: 'sales_invoices', items: salesInvoices },
      { table: 'purchase_invoices', items: purchaseInvoices },
      { table: 'maintenance_orders', items: maintenanceOrders },
      { table: 'transactions', items: transactions },
      { table: 'expenses', items: expenses },
      { table: 'fawry_transactions', items: fawryTransactions },
      { table: 'daily_closings', items: dailyClosings },
      { table: 'return_records', items: returnRecords },
      { table: 'pre_opening_entries', items: preOpeningEntries },
      { table: 'historical_payments', items: historicalPayments },
      { table: 'audit_logs', items: auditLogs },
    ];

    const pendingOps: Array<() => Promise<void>> = [];

    const serializedSettings = JSON.stringify(shopSettings);
    if (serializedSettings !== syncedShopSettingsRef.current) {
      syncedShopSettingsRef.current = serializedSettings;
      pendingOps.push(() => supabaseDb.upsertItems('shop_settings', [shopSettings], parents));
    }

    for (const { table, items } of collectionsInOrder) {
      const prevMap = syncedSnapshotRef.current[table] || new Map<string, string>();
      const nextMap = new Map<string, string>();
      const toUpsert: any[] = [];

      for (const item of items) {
        if (!item || !item.id) continue;
        const ser = JSON.stringify(item);
        nextMap.set(item.id, ser);
        if (prevMap.get(item.id) !== ser) {
          toUpsert.push(item);
        }
      }

      const toDelete: string[] = [];
      for (const prevId of prevMap.keys()) {
        if (!nextMap.has(prevId)) {
          toDelete.push(prevId);
        }
      }

      syncedSnapshotRef.current[table] = nextMap;

      if (toUpsert.length > 0) {
        pendingOps.push(() => supabaseDb.upsertItems(table, toUpsert, parents));
      }
      if (toDelete.length > 0) {
        pendingOps.push(() => supabaseDb.deleteIds(table, toDelete));
      }
    }

    if (pendingOps.length === 0) return;

    // Chain onto serialized write queue so rapid mutations never cancel or drop earlier writes
    supabaseWriteQueueRef.current = supabaseWriteQueueRef.current
      .catch(() => {})
      .then(async () => {
        try {
          setSupabaseSyncStatus('syncing');
          for (const op of pendingOps) {
            await op();
          }
          setSupabaseSyncStatus('idle');
        } catch (err) {
          console.error('[Supabase] Sync write error:', err);
          setSupabaseSyncStatus('error');
        }
      });
  }, [
    isSupabaseMode,
    isLocalAuthenticated,
    accounts,
    categories,
    expenseCategories,
    products,
    customers,
    suppliers,
    users,
    commissionRules,
    salesInvoices,
    purchaseInvoices,
    maintenanceOrders,
    transactions,
    expenses,
    fawryTransactions,
    dailyClosings,
    returnRecords,
    preOpeningEntries,
    historicalPayments,
    auditLogs,
    shopSettings,
  ]);

  // Hydrate full store state from SQLite database on mount (Local Desktop mode only)
  useEffect(() => {
    if (isSupabaseMode) return;
    let isMounted = true;
    async function hydrateFromSqlite() {
      try {
        const data = await localApiClient.fetchAllData();
        if (!isMounted || !data) {
          setIsAuthLoading(false);
          return;
        }

        if (Array.isArray(data.accounts) && data.accounts.length > 0) setAccounts(data.accounts);
        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.customers)) setCustomers(data.customers);
        if (Array.isArray(data.suppliers)) setSuppliers(data.suppliers);
        if (Array.isArray(data.transactions)) setTransactions(data.transactions);
        if (Array.isArray(data.expenses)) setExpenses(sortRecordsByDateDesc(data.expenses));
        if (Array.isArray(data.maintenance_orders)) {
          setMaintenanceOrders(
            data.maintenance_orders.map((o: any) =>
              migrateLegacyMaintenanceOrder(o, data.transactions || [], data.accounts || [])
            )
          );
        }
        if (Array.isArray(data.sales_invoices)) setSalesInvoices(data.sales_invoices);
        if (Array.isArray(data.purchase_invoices)) setPurchaseInvoices(data.purchase_invoices);
        if (Array.isArray(data.fawry_transactions)) setFawryTransactions(data.fawry_transactions);
        if (Array.isArray(data.daily_closings)) setDailyClosings(data.daily_closings);
        if (Array.isArray(data.commission_rules)) setCommissionRules(data.commission_rules);
        if (Array.isArray(data.audit_logs) && data.audit_logs.length > 0) setAuditLogs(data.audit_logs);
        if (Array.isArray(data.return_records)) setReturnRecords(data.return_records);
        if (Array.isArray(data.pre_opening_entries)) setPreOpeningEntries(data.pre_opening_entries);
        if (Array.isArray(data.categories) && data.categories.length > 0) setCategories(data.categories);
        if (Array.isArray(data.expense_categories) && data.expense_categories.length > 0) setExpenseCategories(data.expense_categories);
        if (Array.isArray(data.users) && data.users.length > 0) {
          setUsers(data.users);
          const savedUserId = localStorage.getItem('EL_HELAL_ACTIVE_USER_ID');
          const userToSet = data.users.find((u: User) => u.id === savedUserId) || data.users[0];
          if (userToSet) setCurrentUser(userToSet);
        }

        // Verify active server session
        try {
          const meRes = await localApiClient.getMe();
          if (meRes.success && meRes.user) {
            setCurrentUser(meRes.user);
            setIsLocalAuthenticated(true);
            localStorage.removeItem('EL_HELAL_LOCKED_SCREEN');
            if (meRes.token) {
              localStorage.setItem('elhelal_token', meRes.token);
            }
          }
        } catch {
          // offline or no active session
        }

        if (data.shop_settings && typeof data.shop_settings === 'object') {
          setShopSettings((prev) => ({ ...prev, ...data.shop_settings }));
        }
        console.log('✅ Hydrated store state successfully from SQLite database.');
      } catch (e) {
        console.warn('SQLite hydration notice:', e);
      } finally {
        if (isMounted) setIsAuthLoading(false);
      }
    }

    hydrateFromSqlite();
    return () => { isMounted = false; };
  }, []);

  const updateShopSettings = (settings: Partial<ShopSettings>) => {
    setShopSettings((prev) => {
      const updated = { ...prev, ...settings };
      firebaseDb.saveShopSettings(updated).catch(console.warn);
      localApiClient.saveItem('shop_settings', { ...updated, id: 'general' }).catch(console.warn);
      cloudAutoSync.enqueueOperation('shop_settings', 'update', 'general', updated);
      return updated;
    });
  };

  // Sync to localStorage (disabled in Supabase mode)
  useEffect(() => {
    if (isSupabaseMode) return;
    const dataToSave = {
      accounts,
      transactions,
      products,
      customers,
      suppliers,
      maintenanceOrders,
      salesInvoices,
      purchaseInvoices,
      fawryTransactions,
      expenses,
      dailyClosings,
      auditLogs,
      commissionRules,
      shopSettings,
      returnRecords,
      preOpeningEntries,
      categories,
      expenseCategories,
    };
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(dataToSave));
    } catch (e) {
      console.warn('Failed to save to localStorage:', e);
    }
  }, [
    accounts,
    transactions,
    products,
    customers,
    suppliers,
    maintenanceOrders,
    salesInvoices,
    purchaseInvoices,
    fawryTransactions,
    expenses,
    dailyClosings,
    auditLogs,
    commissionRules,
    shopSettings,
    users,
    returnRecords,
    preOpeningEntries,
    categories,
    expenseCategories,
  ]);

  // Debounced auto-save all state changes to local SQLite database (local desktop mode only)
  useEffect(() => {
    if (isSupabaseMode) return;
    const timer = setTimeout(() => {
      localApiClient.saveBatch('accounts', accounts);
      localApiClient.saveBatch('products', products);
      localApiClient.saveBatch('customers', customers);
      localApiClient.saveBatch('suppliers', suppliers);
      localApiClient.saveBatch('transactions', transactions);
      localApiClient.saveBatch('expenses', expenses);
      localApiClient.saveBatch('maintenance_orders', maintenanceOrders);
      localApiClient.saveBatch('sales_invoices', salesInvoices);
      localApiClient.saveBatch('purchase_invoices', purchaseInvoices);
      localApiClient.saveBatch('fawry_transactions', fawryTransactions);
      localApiClient.saveBatch('daily_closings', dailyClosings);
      localApiClient.saveBatch('commission_rules', commissionRules);
      localApiClient.saveBatch('audit_logs', auditLogs);
      localApiClient.saveBatch('return_records', returnRecords);
      localApiClient.saveBatch('pre_opening_entries', preOpeningEntries);
      localApiClient.saveBatch('categories', categories);
      localApiClient.saveBatch('expense_categories', expenseCategories);
      localApiClient.saveBatch('users', users);
      localApiClient.saveItem('shop_settings', { ...shopSettings, id: 'general' });
    }, 1200);

    return () => clearTimeout(timer);
  }, [
    accounts,
    transactions,
    products,
    customers,
    suppliers,
    maintenanceOrders,
    salesInvoices,
    purchaseInvoices,
    fawryTransactions,
    expenses,
    dailyClosings,
    auditLogs,
    commissionRules,
    shopSettings,
    users,
    returnRecords,
    preOpeningEntries,
    categories,
    expenseCategories,
  ]);

  // Subscribe to Firebase Auth and Firestore real-time listeners (disabled in Supabase mode)
  useEffect(() => {
    if (isSupabaseMode) return;
    let unsubs: (() => void)[] = [];

    const unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseAuthUser(fbUser);
      setIsAuthLoading(false);
      if (fbUser) {
        setIsCloudSyncActive(true);
        const userEmail = fbUser.email?.toLowerCase().trim() || '';
        const OWNER_UID = 'lCR4iOOJ1JVQrLBeOwyw6oLWgME2';
        const OWNER_EMAIL = 'mahmoudaltayar35@gmail.com';
        const isOwner = userEmail === OWNER_EMAIL || fbUser.uid === OWNER_UID;

        try {
          const adminDoc = await firebaseDb.getAdmin(fbUser.uid);
          const isAdminUser = isOwner || (adminDoc && adminDoc.role === 'admin');

          if (isAdminUser) {
            const adminUser: User = {
              id: fbUser.uid,
              email: fbUser.email || 'admin@alhelal.com',
              username: 'admin',
              name: 'محمود هلال',
              role: 'admin',
              pin: '1234',
              isActive: true,
              createdAt: new Date().toISOString(),
              permissions: {
                ...initialUsers[0].permissions,
              },
            };
            setCurrentUser(adminUser);
            firebaseDb.saveAdmin({
              uid: fbUser.uid,
              email: fbUser.email || '',
              name: 'محمود هلال',
              role: 'admin',
              updatedAt: new Date().toISOString(),
            }).catch((err) => console.warn('saveAdmin background sync warning:', err));
            firebaseDb.saveUser(adminUser).catch((err) => console.warn('saveUser background sync warning:', err));
          }
        } catch (e) {
          console.warn('Admin check / bootstrap notice:', e);
        }

        // Setup real-time listeners: never overwrite non-empty local SQLite state with empty Firestore collections
        unsubs = [
          firebaseDb.listenAccounts((data) => {
            if (data && data.length > 0) setAccounts(data);
          }),
          firebaseDb.listenProducts((data) => {
            if (data && data.length > 0) setProducts(data);
          }),
          firebaseDb.listenTransactions((data) => {
            if (data && data.length > 0) setTransactions(data);
          }),
          firebaseDb.listenCustomers((data) => {
            if (data && data.length > 0) setCustomers(data);
          }),
          firebaseDb.listenSuppliers((data) => {
            if (data && data.length > 0) setSuppliers(data);
          }),
          firebaseDb.listenExpenses((data) => {
            if (data && data.length > 0) setExpenses(sortRecordsByDateDesc(data));
          }),
          firebaseDb.listenMaintenanceOrders((data) => {
            if (data && data.length > 0) {
              setMaintenanceOrders(data.map((o: any) => migrateLegacyMaintenanceOrder(o)));
            }
          }),
          firebaseDb.listenSalesInvoices((data) => {
            if (data && data.length > 0) setSalesInvoices(data);
          }),
          firebaseDb.listenPurchaseInvoices((data) => {
            if (data && data.length > 0) setPurchaseInvoices(data);
          }),
          firebaseDb.listenFawryTransactions((data) => {
            if (data && data.length > 0) setFawryTransactions(data);
          }),
          firebaseDb.listenDailyClosings((data) => {
            if (data && data.length > 0) setDailyClosings(data);
          }),
          firebaseDb.listenAuditLogs((data) => {
            if (data && data.length > 0) setAuditLogs(data);
          }),
          firebaseDb.listenUsers((data) => {
            if (data && data.length > 0) setUsers(data);
          }),
          firebaseDb.listenShopSettings((data) => {
            if (data) setShopSettings(data);
          }),
          firebaseDb.listenCommissionRules((data) => {
            if (data && data.length > 0) setCommissionRules(data);
          }),
          firebaseDb.listenReturnRecords((data) => {
            if (data && data.length > 0) setReturnRecords(data);
          }),
          firebaseDb.listenPreOpeningEntries((data) => {
            if (data && data.length > 0) setPreOpeningEntries(data);
          }),
          firebaseDb.listenCategories((data) => {
            if (data && data.length > 0) setCategories(data);
          }),
          firebaseDb.listenExpenseCategories((data) => {
            if (data && data.length > 0) setExpenseCategories(data);
          }),
        ];

        // Seed initial clean accounts if Firestore is blank
        firebaseDb.seedIfEmpty(initialAccounts, initialUsers, shopSettings);
      } else {
        setIsCloudSyncActive(false);
        unsubs.forEach((u) => u());
        unsubs = [];
      }
    });

    return () => {
      unsubscribeAuth();
      unsubs.forEach((u) => u());
    };
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
      if (cred.user) {
        addAuditLog('تسجيل دخول بالبريد', `تسجيل دخول ناجح بالبريد: ${cred.user.email}`, 'auth');
      }
    } catch (error) {
      console.error('Email Sign In Error:', error);
      throw error;
    }
  };

  const registerManagerAccount = async (email: string, pass: string, name: string = 'محمود هلال') => {
    try {
      const trimmedEmail = email.trim().toLowerCase();
      if (trimmedEmail !== 'mahmoudaltayar35@gmail.com') {
        throw new Error('غير مصرح بإنشاء حساب مدير بهذا البريد. صلاحيات المدير العام محصورة فقط لحساب المالك: mahmoudaltayar35@gmail.com');
      }
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, pass);
      if (cred.user) {
        await firebaseDb.saveAdmin({
          uid: cred.user.uid,
          email: cred.user.email || '',
          name,
          role: 'admin',
          updatedAt: new Date().toISOString(),
        });
        const adminProfile: User = {
          id: cred.user.uid,
          email: cred.user.email || 'admin@alhelal.com',
          username: 'admin',
          name,
          role: 'admin',
          pin: '1234',
          isActive: true,
          createdAt: new Date().toISOString(),
          permissions: {
            ...initialUsers[0].permissions,
          },
        };
        await firebaseDb.saveUser(adminProfile);
        setCurrentUser(adminProfile);
        addAuditLog('إنشاء حساب مدير', `تم إنشاء وتفعيل حساب المدير بنجاح: ${cred.user.email}`, 'auth');
      }
    } catch (error) {
      console.error('Manager Registration Error:', error);
      throw error;
    }
  };

  const loginWithGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        addAuditLog('تسجيل دخول سحابي', `تسجيل دخول ناجح بالحساب: ${result.user.email}`, 'auth');
      }
    } catch (error) {
      console.error('Google Sign In Error:', error);
      throw error;
    }
  };

  const logoutFirebase = async () => {
    try {
      await signOut(auth);
      setFirebaseAuthUser(null);
      setIsCloudSyncActive(false);
      addAuditLog('تسجيل خروج سحابي', 'تم تسجيل الخروج من السحابة بنجاح', 'auth');
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  };

  const syncAllToCloud = async () => {
    await firebaseDb.saveShopSettings(shopSettings);
    await firebaseDb.saveAccounts(accounts);
    if (products.length > 0) await firebaseDb.saveProducts(products);
    for (const u of users) await firebaseDb.saveUser(u);
    for (const c of customers) await firebaseDb.saveCustomer(c);
    for (const s of suppliers) await firebaseDb.saveSupplier(s);
    for (const e of expenses) await firebaseDb.saveExpense(e);
    for (const m of maintenanceOrders) await firebaseDb.saveMaintenanceOrder(m);
    for (const sl of salesInvoices) await firebaseDb.saveSaleInvoice(sl);
    for (const p of purchaseInvoices) await firebaseDb.savePurchaseInvoice(p);
    for (const f of fawryTransactions) await firebaseDb.saveFawryTransaction(f);
    for (const cl of dailyClosings) await firebaseDb.saveDailyClosing(cl);
    if (categories.length > 0) await firebaseDb.saveCategories(categories);
    if (expenseCategories.length > 0) await firebaseDb.saveExpenseCategories(expenseCategories);
    for (const log of auditLogs) {
      try {
        await firebaseDb.saveAuditLog(log);
      } catch (err) {
        console.warn('Audit log write notice:', log.id, err);
      }
    }
    addAuditLog('مزامنة سحابية شاملة', 'تم رفع وتحديث كافة بيانات المحل في Firebase Firestore بنجاح', 'system');
  };

  const refreshUsers = async (): Promise<User[]> => {
    if (isSupabaseMode) {
      try {
        const payload = await supabaseDb.fetchAll();
        if (Array.isArray(payload.users) && payload.users.length > 0) {
          setUsers(payload.users);
          return payload.users;
        }
      } catch (err) {
        console.warn('refreshUsers (Supabase) error:', err);
      }
      return users;
    }
    try {
      const allUsers = await localApiClient.listUsers();
      if (Array.isArray(allUsers) && allUsers.length > 0) {
        setUsers(allUsers);
        return allUsers;
      }
    } catch (err) {
      console.warn('refreshUsers error:', err);
    }
    return users;
  };

  const addUser = async (userData: any) => {
    if (isSupabaseMode) {
      const newUser: User = {
        id: generateUUID('usr'),
        name: userData.name || '',
        email: userData.email || '',
        username: userData.username || '',
        role: userData.role || 'cashier',
        permissions: userData.permissions || initialUsers[0].permissions,
        isActive: userData.isActive !== false,
        createdAt: new Date().toISOString(),
      };
      setUsers((prev) => [...prev, newUser]);
      addAuditLog('إضافة مستخدم جديد', `تم إنشاء ملف مستخدم جديد: ${newUser.name} (${newUser.email || newUser.username})`, 'auth');
      return;
    }
    try {
      const res = await localApiClient.createUser(userData);
      if (res.success && res.user) {
        setUsers((prev) => [...prev, res.user]);
        firebaseDb.saveUser(res.user).catch(console.warn);
        addAuditLog('إضافة مستخدم جديد', `تم إنشاء مستخدم جديد: ${res.user.name} (${res.user.email || res.user.username})`, 'auth');
      } else {
        throw new Error(res.error || 'فشل إضافة المستخدم');
      }
    } catch (err: any) {
      console.error('addUser error:', err);
      throw err;
    }
  };

  const updateUser = async (id: string, updates: Partial<User>) => {
    if (isSupabaseMode) {
      const target = users.find((u) => u.id === id);
      if (!target) throw new Error('المستخدم غير موجود');
      const updatedUser: User = { ...target, ...updates };
      setUsers((prev) => prev.map((u) => (u.id === id ? updatedUser : u)));
      if (currentUser?.id === id) {
        setCurrentUser(updatedUser);
      }
      addAuditLog('تعديل مستخدم', `تم تعديل بيانات المستخدم: ${updatedUser.name}`, 'auth');
      return;
    }
    try {
      const res = await localApiClient.updateUser(id, updates);
      if (res.success && res.user) {
        setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
        if (currentUser?.id === id) {
          setCurrentUser(res.user);
        }
        firebaseDb.saveUser(res.user).catch(console.warn);
        addAuditLog('تعديل مستخدم', `تم تعديل بيانات المستخدم: ${res.user.name}`, 'auth');
      } else {
        throw new Error(res.error || 'فشل تعديل المستخدم');
      }
    } catch (err: any) {
      console.error('updateUser error:', err);
      throw err;
    }
  };

  const deleteUser = async (id: string) => {
    if (isSupabaseMode) {
      const target = users.find((u) => u.id === id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      addAuditLog('حذف مستخدم', `تم حذف المستخدم: ${target?.name || id}`, 'auth');
      return;
    }
    try {
      const target = users.find((u) => u.id === id);
      const res = await localApiClient.deleteUser(id);
      if (res.success) {
        setUsers((prev) => prev.filter((u) => u.id !== id));
        firebaseDb.deleteUser(id).catch(console.warn);
        addAuditLog('حذف مستخدم', `تم حذف المستخدم: ${target?.name || id}`, 'auth');
      } else {
        throw new Error(res.error || 'فشل حذف المستخدم');
      }
    } catch (err: any) {
      console.error('deleteUser error:', err);
      throw err;
    }
  };

  const addAuditLog = (
    action: string,
    details: string,
    category: AuditLog['category'],
    referenceId?: string,
    meta?: {
      reason?: string;
      source?: 'manual' | 'ai_assistant';
      beforeData?: Record<string, any>;
      afterData?: Record<string, any>;
      status?: 'success' | 'failure';
    }
  ) => {
    const log: AuditLog = {
      id: 'log_' + Date.now() + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      userId: currentUser.id,
      userName: currentUser.name,
      action,
      details,
      category,
      referenceId,
      ...(meta?.reason ? { reason: meta.reason } : {}),
      ...(meta?.source ? { source: meta.source } : {}),
      ...(meta?.beforeData ? { beforeData: meta.beforeData } : {}),
      ...(meta?.afterData ? { afterData: meta.afterData } : {}),
      ...(meta?.status ? { status: meta.status } : {}),
    };
    setAuditLogs((prev) => [log, ...prev]);
    localApiClient.saveItem('audit_logs', log).catch(console.warn);
    firebaseDb.saveAuditLog(log).catch(console.warn);
  };

  const switchUser = (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (target) {
      setCurrentUser(target);
      addAuditLog('تبديل المستخدم', `تم تسجيل الدخول بحساب ${target.name} (${target.role === 'admin' ? 'مدير' : 'موظف'})`, 'auth');
    }
  };

  // 1. السحب من المحفظة (العميل حول للمحل، والمحل أعطاه كاش مع إمكانية سداد دين سابق للعميل)
  const executeWalletCashOut = (data: {
    walletAccountId: string;
    cashAccountId: string;
    amount: number;
    commission: number;
    fee: number;
    referenceNo: string;
    customerName?: string;
    customerId?: string;
    deductCommissionFromCash: boolean;
    settleCustomerDebtAmount?: number;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Number(data.amount);
    const comm = Number(data.commission);
    const fee = Number(data.fee);
    const netProfit = comm - fee;

    // صافي المبلغ المستحق للعميل
    const netCustomerEntitlement = data.deductCommissionFromCash ? amt - comm : amt;

    // سداد مديونية سابقة إن وجدت
    const settleDebt = Math.max(0, Math.min(netCustomerEntitlement, Number(data.settleCustomerDebtAmount || 0)));
    const cashHandedToCustomer = netCustomerEntitlement - settleDebt;

    // أثر الخزنة:
    // إذا خصمت العمولة من الكاش المسلم: يخرج من الخزنة فقط cashHandedToCustomer
    // إذا لم تخصم العمولة من الكاش: العميل يدفع العمولة نقداً باليد (تدخل الخزنة) ويستلم cashHandedToCustomer
    const netCashDelta = data.deductCommissionFromCash
      ? -cashHandedToCustomer
      : comm - cashHandedToCustomer;

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.walletAccountId) {
          return { ...acc, balance: acc.balance + amt };
        }
        if (acc.id === data.cashAccountId) {
          return { ...acc, balance: acc.balance + netCashDelta };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    // سداد مديونية العميل إن وجدت
    if (settleDebt > 0 && data.customerId) {
      setCustomers((prev) => {
        const updated = prev.map((c) => (c.id === data.customerId ? { ...c, balanceDebt: Math.max(0, c.balanceDebt - settleDebt) } : c));
        const target = updated.find((c) => c.id === data.customerId);
        if (target) firebaseDb.saveCustomer(target).catch(console.warn);
        return updated;
      });
    }

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: 'cash_out',
      accountId: data.cashAccountId,
      toAccountId: data.walletAccountId,
      amount: amt,
      commission: comm,
      fee,
      netProfit,
      referenceNo: data.referenceNo,
      customerId: data.customerId,
      customerName: data.customerName || 'عميل محفظة',
      notes: `${data.notes || 'سحب كاش من المحفظة'} (المرجع: ${data.referenceNo})${settleDebt > 0 ? ` [تم سداد ${settleDebt} ج.م من دين العميل - المسلم نقداً: ${cashHandedToCustomer} ج.م]` : ''}`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
      cashDelta: netCashDelta,
      walletDelta: amt,
      debtDelta: settleDebt > 0 ? -settleDebt : 0,
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'سحب محفظة كاش',
      `سحب ${amt} ج.م - عمولة ${comm} ج.م - صافي ربح ${netProfit} ج.م${settleDebt > 0 ? ` (سداد دين: ${settleDebt} ج.م)` : ''}`,
      'wallets',
      tx.id
    );
  };

  // 2. الإيداع في المحفظة (العميل يسلم كاش أو آجل والمحل يحول له من محفظته)
  const executeWalletCashIn = (data: {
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
  }): { success: boolean; error?: string } => {
    const amt = Number(data.amount);
    const comm = Number(data.commission);
    const fee = Number(data.fee);
    const totalRequired = amt + comm; // إجمالي المطلوب من العميل
    const mode = data.paymentMode || 'full';

    // 1. التحقق من صحة المبالغ الأساسية
    if (amt <= 0) {
      return { success: false, error: 'مبلغ التحويل يجب أن يكون أكبر من الصفر.' };
    }

    // 2. التحقق من المحفظة والرصيد المتاح وقاعدة السماح بالسالب (الشرط الثاني للمستخدم)
    const walletAccount = accounts.find((a) => a.id === data.walletAccountId);
    if (!walletAccount) {
      return { success: false, error: 'المحفظة المحول منها غير موجودة في النظام.' };
    }

    const totalWalletDeduction = amt + fee;
    // المحافظ المسموح لها بالسالب: فقط إذا كانت هذه المحفظة مسموحًا لها بالسالب بشكل صريح في إعداداتها
    const allowsNegative = walletAccount.allowNegativeBalance === true;

    if (!allowsNegative && walletAccount.balance < totalWalletDeduction) {
      return {
        success: false,
        error: `رصيد المحفظة «${walletAccount.name}» الحالي (${walletAccount.balance.toLocaleString()} ج.م) غير كافٍ لتنفيذ التحويل (${totalWalletDeduction.toLocaleString()} ج.م شاملة الرسوم)، وهذه المحفظة غير مسموح لها بالرصيد السالب في إعداداتها.`,
      };
    }

    // حساب النقدية المستلمة والدين المتولد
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

    // 3. التحقق الصارم من ربط الديون بالعميل (الشرط الأول للمستخدم):
    // منع حفظ أي عملية دفع جزئي أو آجل بالكامل إذا كان العميل غير مسجل، مع السماح بإنشاء عميل جديد وربط الدين به في نفس العملية
    const existingCustomer = data.customerId ? customers.find((c) => c.id === data.customerId) : null;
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

    // --- إذا اجتازت الشروط، نبدأ العمليات المحاسبية وتعديل الأرصدة وقيد القيود ---
    const now = new Date().toISOString();
    const netProfit = comm - fee;

    // خصم المحفظة: المبلغ المحول + رسوم الشبكة
    // زيادة الخزنة: النقدية الفعلية المستلمة في الدرج
    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.walletAccountId) {
          return { ...acc, balance: acc.balance - totalWalletDeduction };
        }
        if (acc.id === data.cashAccountId) {
          return { ...acc, balance: acc.balance + actualCashReceived };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    let targetCustomerId = existingCustomer ? existingCustomer.id : undefined;
    let targetCustomerName = (
      (existingCustomer ? existingCustomer.name : (data.newCustomerName || data.customerName)) ||
      'عميل إيداع محفظة'
    ).trim();

    // ربط الديون بالأرصدة وقائمة العملاء
    if (debtAmount > 0) {
      if (existingCustomer) {
        // عميل مسجل -> زيادة مديونيته
        targetCustomerId = existingCustomer.id;
        targetCustomerName = existingCustomer.name;
        setCustomers((prev) => {
          const updated = prev.map((c) => (c.id === existingCustomer.id ? { ...c, balanceDebt: c.balanceDebt + debtAmount } : c));
          const target = updated.find((c) => c.id === existingCustomer.id);
          if (target) firebaseDb.saveCustomer(target).catch(console.warn);
          return updated;
        });
      } else {
        // عميل جديد -> تسجيله تلقائياً في قائمة العملاء وربط الدين به في نفس العملية
        const newCust: Customer = {
          id: 'cust_' + Date.now(),
          name: (data.newCustomerName || targetCustomerName).trim(),
          phone: data.customerPhone?.trim() || 'غير مسجل',
          balanceDebt: debtAmount,
          initialDebtCategory: 'wallet_transfer',
          notes: `مديونية تحويل رصيد محفظة مرجع: ${data.referenceNo} (المطلوب: ${totalRequired} ج.م، تم استلام: ${actualCashReceived} ج.م)`,
          createdAt: now,
        };
        targetCustomerId = newCust.id;
        targetCustomerName = newCust.name;
        setCustomers((prev) => [newCust, ...prev]);
        firebaseDb.saveCustomer(newCust).catch(console.warn);
      }
    }

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: 'cash_in',
      accountId: data.walletAccountId,
      toAccountId: data.cashAccountId,
      amount: amt,
      commission: comm,
      fee,
      netProfit,
      referenceNo: data.referenceNo,
      customerId: targetCustomerId,
      customerName: targetCustomerName,
      notes: `${data.notes || 'إيداع محفظة'} - المطلوب: ${totalRequired} ج.م | المستلم نقدًا بالدرج: ${actualCashReceived} ج.م | الآجل دين: ${debtAmount} ج.م`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
      cashDelta: actualCashReceived,
      walletDelta: -totalWalletDeduction,
      debtDelta: debtAmount,
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'إيداع محفظة كاش',
      `إيداع ${amt} ج.م - عمولة ${comm} ج.م - صافي ربح ${netProfit} ج.م (نقدًا: ${actualCashReceived} ج.م | آجل دين: ${debtAmount} ج.م)`,
      'wallets',
      tx.id
    );

    return { success: true };
  };

  // التراجع عن عمليات المحافظ وإنستاباي مع عكس أثر الأرصدة وسجل التدقيق (باستثناء المعاملات الحكومية)
  const rollbackWalletTransaction = (transactionId: string, reason?: string): { success: boolean; error?: string } => {
    const tx = transactions.find((t) => t.id === transactionId);
    if (!tx) {
      return { success: false, error: 'العملية غير موجودة في السجلات.' };
    }
    if (tx.status === 'cancelled' || tx.isRolledBack) {
      return { success: false, error: 'تم التراجع عن هذه العملية مسبقاً.' };
    }

    // استثناء المعاملات والخدمات الحكومية الصريحة
    const isGov =
      tx.isGovernment ||
      (tx as any).serviceType === 'government' ||
      tx.notes?.includes('حكومي') ||
      tx.notes?.includes('خدمات حكومية') ||
      tx.notes?.includes('مرور') ||
      tx.notes?.includes('ضرائب');

    if (isGov) {
      return { success: false, error: 'المعاملات والخدمات الحكومية غير قابلة للإلغاء أو الاسترداد وفق اللوائح المعتمدة.' };
    }

    const eligibleTypes: TransactionType[] = [
      'cash_out',
      'cash_in',
      'transfer',
      'personal_drawing',
      'personal_deposit',
      'debt_payment',
      'purchase',
    ];

    if (!eligibleTypes.includes(tx.type)) {
      return { success: false, error: 'نوع العملية غير مؤهل للإلغاء التلقائي.' };
    }

    const now = new Date().toISOString();
    const rollbackReason = reason?.trim() || 'تراجع عن عملية مسجلة بالخطأ';

    if (tx.type === 'cash_out') {
      const cashAccountId = tx.accountId;
      const walletAccountId = tx.toAccountId;
      const amt = Number(tx.amount || 0);
      const comm = Number(tx.commission || 0);

      // netCashDelta was the amount that entered/exited the cash drawer
      const cashDelta = tx.cashDelta !== undefined ? tx.cashDelta : -(amt - comm);

      setAccounts((prev) => {
        const updated = prev.map((acc) => {
          if (acc.id === walletAccountId) {
            return { ...acc, balance: acc.balance - amt };
          }
          if (acc.id === cashAccountId) {
            return { ...acc, balance: acc.balance - cashDelta };
          }
          return acc;
        });
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });

      // Restore customer debt if this cash out settled a debt
      const debtDelta = tx.debtDelta !== undefined ? tx.debtDelta : 0;
      if (debtDelta < 0 && tx.customerId) {
        const restoredDebt = Math.abs(debtDelta);
        setCustomers((prev) => {
          const updated = prev.map((c) => (c.id === tx.customerId ? { ...c, balanceDebt: c.balanceDebt + restoredDebt } : c));
          const target = updated.find((c) => c.id === tx.customerId);
          if (target) firebaseDb.saveCustomer(target).catch(console.warn);
          return updated;
        });
      }
    } else if (tx.type === 'cash_in') {
      const walletAccountId = tx.accountId;
      const cashAccountId = tx.toAccountId;
      const amt = Number(tx.amount || 0);
      const fee = Number(tx.fee || 0);
      const comm = Number(tx.commission || 0);

      const walletDeduction = tx.walletDelta ? Math.abs(tx.walletDelta) : (amt + fee);
      const cashReceived = tx.cashDelta !== undefined ? tx.cashDelta : (amt + comm);

      setAccounts((prev) => {
        const updated = prev.map((acc) => {
          if (acc.id === walletAccountId) {
            return { ...acc, balance: acc.balance + walletDeduction };
          }
          if (acc.id === cashAccountId) {
            return { ...acc, balance: acc.balance - cashReceived };
          }
          return acc;
        });
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });

      // Reverse customer debt if debt was incurred during cash in
      const debtIncurred = tx.debtDelta !== undefined ? tx.debtDelta : 0;
      if (debtIncurred > 0 && tx.customerId) {
        setCustomers((prev) => {
          const updated = prev.map((c) => (c.id === tx.customerId ? { ...c, balanceDebt: Math.max(0, c.balanceDebt - debtIncurred) } : c));
          const target = updated.find((c) => c.id === tx.customerId);
          if (target) firebaseDb.saveCustomer(target).catch(console.warn);
          return updated;
        });
      }
    } else if (tx.type === 'transfer') {
      const fromAccId = tx.accountId;
      const toAccId = tx.toAccountId;
      const amt = Number(tx.amount || 0);
      const fee = Number(tx.fee || 0);

      setAccounts((prev) => {
        const updated = prev.map((acc) => {
          if (acc.id === fromAccId) {
            return { ...acc, balance: acc.balance + (amt + fee) };
          }
          if (acc.id === toAccId) {
            return { ...acc, balance: acc.balance - amt };
          }
          return acc;
        });
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    } else if (tx.type === 'personal_drawing') {
      const accId = tx.accountId;
      const amt = Number(tx.amount || 0);
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === accId ? { ...acc, balance: acc.balance + amt } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    } else if (tx.type === 'personal_deposit') {
      const accId = tx.accountId;
      const amt = Number(tx.amount || 0);
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === accId ? { ...acc, balance: acc.balance - amt } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    } else if (tx.type === 'debt_payment') {
      const accId = tx.accountId;
      const amt = Number(tx.amount || 0);
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === accId ? { ...acc, balance: acc.balance + amt } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
      if (tx.supplierId) {
        setSuppliers((prev) => {
          const updated = prev.map((s) => (s.id === tx.supplierId ? { ...s, balanceDue: s.balanceDue + amt } : s));
          const target = updated.find((s) => s.id === tx.supplierId);
          if (target) firebaseDb.saveSupplier(target).catch(console.warn);
          return updated;
        });
      }
    } else if (tx.type === 'purchase') {
      const accId = tx.accountId;
      const amt = Number(tx.amount || 0);
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === accId ? { ...acc, balance: acc.balance + amt } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
      if (tx.supplierId) {
        setSuppliers((prev) => {
          const updated = prev.map((s) => (s.id === tx.supplierId ? { ...s, balanceDue: s.balanceDue + amt } : s));
          const target = updated.find((s) => s.id === tx.supplierId);
          if (target) firebaseDb.saveSupplier(target).catch(console.warn);
          return updated;
        });
      }
    }

    // Mark transaction as cancelled and rolled back
    setTransactions((prev) => {
      const updated = prev.map((t) => {
        if (t.id === transactionId) {
          return {
            ...t,
            status: 'cancelled' as const,
            isRolledBack: true,
            rollbackReason,
            rolledBackAt: now,
            rolledBackBy: currentUser.name,
          };
        }
        return t;
      });
      const target = updated.find((t) => t.id === transactionId);
      if (target) firebaseDb.saveTransaction(target).catch(console.warn);
      return updated;
    });

    const txTypeLabels: Record<string, string> = {
      cash_out: 'سحب كاش محفظة',
      cash_in: 'إيداع كاش محفظة',
      transfer: 'تحويل داخلي',
      personal_drawing: 'مسحوبات شخصية',
      personal_deposit: 'إيداع شخصي',
      debt_payment: 'سداد دين مورد',
      purchase: 'مدفوعات مشتريات',
    };

    addAuditLog(
      'تراجع عن عملية محفظة',
      `تم إلغاء عملية ${txTypeLabels[tx.type] || tx.type} رقم ${tx.id} بمبلغ ${tx.amount} ج.م وعكس تأثيرها على الرصيد - السبب: ${rollbackReason}`,
      'wallets',
      tx.id
    );

    return { success: true };
  };

  // 3. التحويل الداخلي بين الحسابات
  const executeTransfer = (data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    fee: number;
    isPersonal?: boolean;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Number(data.amount);
    const fee = Number(data.fee || 0);

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.fromAccountId) {
          return { ...acc, balance: acc.balance - (amt + fee) };
        }
        if (acc.id === data.toAccountId) {
          return { ...acc, balance: acc.balance + amt };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: 'transfer',
      accountId: data.fromAccountId,
      toAccountId: data.toAccountId,
      amount: amt,
      commission: 0,
      fee,
      netProfit: fee > 0 ? -fee : 0,
      isPersonal: data.isPersonal,
      notes: data.notes || 'تحويل أموال داخلي بين الحسابات',
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'تحويل بين الحسابات',
      `تحويل ${amt} ج.م من ${data.fromAccountId} إلى ${data.toAccountId} (رسوم: ${fee} ج.م)`,
      'wallets',
      tx.id
    );
  };

  // 4. الحركات الشخصية
  const executePersonalMovement = (data: {
    accountId: string;
    type: 'drawing' | 'deposit';
    amount: number;
    notes: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Number(data.amount);

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.accountId) {
          return {
            ...acc,
            balance: data.type === 'drawing' ? acc.balance - amt : acc.balance + amt,
          };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: data.type === 'drawing' ? 'personal_drawing' : 'personal_deposit',
      accountId: data.accountId,
      amount: amt,
      isPersonal: true,
      notes: data.notes || (data.type === 'drawing' ? 'مسحوبات شخصية للمالك' : 'إيداع شخصي بالخزنة'),
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      data.type === 'drawing' ? 'مسحوبات شخصية' : 'إيداع شخصي',
      `${data.type === 'drawing' ? 'سحب' : 'إيداع'} مبلغ شخصي بقيمة ${amt} ج.م (لا يدخل في أرباح المحل)`,
      'wallets',
      tx.id
    );
  };

  // 5. خدمات فوري
  const executeFawryService = (data: {
    serviceType: any;
    serviceTitle: string;
    amount: number;
    collectedFromCustomer: number;
    fawryFeeCost: number;
    shopCommission: number;
    referenceNumber: string;
    accountId: string;
    cashAccountId: string;
    notes?: string;
  }) => {
    // Strict Idempotency & Anti-Double-Counting Guard:
    if (data.referenceNumber && data.referenceNumber.trim()) {
      const ref = data.referenceNumber.trim().toLowerCase();
      const isDuplicate = fawryTransactions.some(
        (t) => t.referenceNumber && t.referenceNumber.trim().toLowerCase() === ref
      );
      if (isDuplicate) {
        throw new Error(`العملية برقم مرجعي (${data.referenceNumber}) مسجلة مسبقاً في النظام. يُمنع إعادة ترحيلها لتفادي الازدواج المحاسبي.`);
      }
    }

    const now = new Date().toISOString();
    const amt = Number(data.amount);
    const collected = Number(data.collectedFromCustomer);
    const feeCost = Number(data.fawryFeeCost || 0);
    const commission = Number(data.shopCommission || 0);
    const netProfit = commission - feeCost;

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.accountId) {
          return { ...acc, balance: acc.balance - amt };
        }
        if (acc.id === data.cashAccountId) {
          return { ...acc, balance: acc.balance + collected };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const fawryTx: FawryTransaction = {
      id: 'fawry_' + Date.now(),
      serviceType: data.serviceType,
      serviceTitle: data.serviceTitle,
      date: now,
      amount: amt,
      collectedFromCustomer: collected,
      fawryFeeCost: feeCost,
      shopCommission: commission,
      netProfit,
      referenceNumber: data.referenceNumber,
      accountId: data.accountId,
      cashAccountId: data.cashAccountId,
      notes: data.notes,
      userId: currentUser.id,
      userName: currentUser.name,
      status: 'completed',
    };

    setFawryTransactions((prev) => [fawryTx, ...prev]);
    firebaseDb.saveFawryTransaction(fawryTx).catch(console.warn);

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: 'fawry',
      accountId: data.accountId,
      toAccountId: data.cashAccountId,
      amount: amt,
      commission,
      fee: feeCost,
      netProfit,
      referenceNo: data.referenceNumber,
      notes: `فوري: ${data.serviceTitle} (المرجع: ${data.referenceNumber})`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'خدمة فوري',
      `${data.serviceTitle} بقيمة ${amt} ج.م - تحصيل ${collected} ج.م - صافي ربح ${netProfit} ج.م`,
      'wallets',
      fawryTx.id
    );
  };

  // 6. المبيعات ونقاط البيع POS
  const createSale = (invoiceData: Omit<SaleInvoice, 'id' | 'invoiceNumber' | 'date' | 'profit' | 'userId' | 'userName'>) => {
    const now = new Date().toISOString();
    const invNumber = 'INV-' + (1000 + salesInvoices.length + 1);

    const costOfGoods = invoiceData.items.reduce((sum, item) => sum + item.costPrice * item.quantity, 0);
    const profit = invoiceData.total - costOfGoods;

    // Deduct stock for each item sold and save products
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const item = invoiceData.items.find((i) => i.productId === prod.id);
        if (item) {
          return { ...prod, stockQuantity: Math.max(0, prod.stockQuantity - item.quantity) };
        }
        return prod;
      });
      firebaseDb.saveProducts(updated).catch(console.warn);
      return updated;
    });

    // Add paid amount to payment account and save accounts
    if (invoiceData.paidAmount > 0) {
      if (invoiceData.paymentMethod === 'split' && invoiceData.splitPayments) {
        setAccounts((prev) => {
          const updated = prev.map((acc) => {
            const split = invoiceData.splitPayments?.find((s) => s.accountId === acc.id);
            if (split) {
              return { ...acc, balance: acc.balance + Number(split.amount) };
            }
            return acc;
          });
          firebaseDb.saveAccounts(updated).catch(console.warn);
          return updated;
        });
      } else {
        setAccounts((prev) => {
          const updated = prev.map((acc) => (acc.id === invoiceData.paymentAccountId ? { ...acc, balance: acc.balance + Number(invoiceData.paidAmount) } : acc));
          firebaseDb.saveAccounts(updated).catch(console.warn);
          return updated;
        });
      }
    }

    // If remaining debt, add to customer balance debt and save customer
    if (invoiceData.remainingDebt > 0 && invoiceData.customerId) {
      setCustomers((prev) => {
        const updated = prev.map((c) => (c.id === invoiceData.customerId ? { ...c, balanceDebt: c.balanceDebt + invoiceData.remainingDebt } : c));
        const cust = updated.find((c) => c.id === invoiceData.customerId);
        if (cust) firebaseDb.saveCustomer(cust).catch(console.warn);
        return updated;
      });
    }

    const saleId = generateUUID('inv');
    const newInvoice: SaleInvoice = {
      ...invoiceData,
      id: saleId,
      invoiceNumber: invNumber,
      date: now,
      profit,
      userId: currentUser.id,
      userName: currentUser.name,
    };

    setSalesInvoices((prev) => [newInvoice, ...prev]);
    firebaseDb.saveSaleInvoice(newInvoice).catch(console.warn);
    cloudAutoSync.enqueueOperation('sales_invoices', 'insert', newInvoice.id, newInvoice);

    const txId = generateUUID('tx');
    const tx: Transaction = {
      id: txId,
      date: now,
      type: 'sale',
      accountId: invoiceData.paymentAccountId,
      amount: invoiceData.paidAmount,
      commission: 0,
      fee: 0,
      netProfit: profit,
      orderId: invNumber,
      customerId: invoiceData.customerId,
      customerName: invoiceData.customerName || 'عميل نقدي',
      notes: `فاتورة مبيعات ${invNumber} (${invoiceData.items.length} أصناف)${invoiceData.remainingDebt > 0 ? ` (مسدد: ${invoiceData.paidAmount} ج.م، آجل: ${invoiceData.remainingDebt} ج.م)` : ''}`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    cloudAutoSync.enqueueOperation('transactions', 'insert', tx.id, tx);
    addAuditLog('فاتورة مبيعات', `إصدار فاتورة ${invNumber} بإجمالي ${invoiceData.total} ج.م وربح ${profit} ج.م`, 'sales', newInvoice.id);

    return newInvoice;
  };

  // 7. تعديل فاتورة المبيعات مع السجل المحاسبي وإعادة الاحتساب
  const updateSaleInvoice = (
    invoiceId: string,
    updatedData: Partial<SaleInvoice>,
    editReason: string
  ): { success: boolean; error?: string } => {
    const inv = salesInvoices.find((i) => i.id === invoiceId);
    if (!inv) {
      return { success: false, error: 'لم يتم العثور على فاتورة المبيعات.' };
    }
    if (!editReason || !editReason.trim()) {
      return { success: false, error: 'سبب التعديل إلزامي لتوثيق التغييرات الرقابية.' };
    }

    // منع التعديل الذي يؤدي إلى تعارض مع مرتجعات موجودة
    if (updatedData.items) {
      const existingReturns = returnRecords.filter((r) => r.originalInvoiceId === invoiceId);
      for (const ret of existingReturns) {
        for (const retItem of ret.items) {
          const newItem = updatedData.items.find((i) => i.productId === retItem.productId);
          const newQty = newItem ? newItem.quantity : 0;
          const totalAlreadyReturned = existingReturns
            .flatMap((r) => r.items)
            .filter((i) => i.productId === retItem.productId)
            .reduce((sum, i) => sum + i.quantity, 0);

          if (newQty < totalAlreadyReturned) {
            return {
              success: false,
              error: `تعارض مع المرتجعات: لا يمكن تعديل كمية «${retItem.productName}» إلى (${newQty}) لأن هناك (${totalAlreadyReturned}) قطع مرتجعة بالفعل من هذه الفاتورة.`,
            };
          }
        }
      }
    }

    // فحص ما إذا كانت الفاتورة تابعة لوردية مغلقة
    const isClosedShift = dailyClosings.some(
      (c) => c.status === 'closed' && (c.id === inv.shiftId || c.date === inv.date.split('T')[0])
    );

    const now = new Date().toISOString();
    const oldItems = inv.items;
    const newItems = updatedData.items || oldItems;

    // 1. إعادة احتساب المخزون وفق الفارق
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const oldItem = oldItems.find((i) => i.productId === prod.id);
        const newItem = newItems.find((i) => i.productId === prod.id);
        const oldQty = oldItem ? oldItem.quantity : 0;
        const newQty = newItem ? newItem.quantity : 0;
        const diff = oldQty - newQty; // إذا قلت الكمية المباعة، يزداد المخزون
        if (diff !== 0) {
          return { ...prod, stockQuantity: Math.max(0, prod.stockQuantity + diff) };
        }
        return prod;
      });
      firebaseDb.saveProducts(updated).catch(console.warn);
      return updated;
    });

    // 2. إعادة احتساب الخزنة / المحفظة المدفوع منها
    const oldPaid = Number(inv.paidAmount || 0);
    const newPaid = updatedData.paidAmount !== undefined ? Number(updatedData.paidAmount) : oldPaid;
    const paidDiff = newPaid - oldPaid;

    if (paidDiff !== 0) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => {
          if (acc.id === (updatedData.paymentAccountId || inv.paymentAccountId)) {
            return { ...acc, balance: acc.balance + paidDiff };
          }
          return acc;
        });
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    // 3. إعادة احتساب ديون العميل
    const oldDebt = Number(inv.remainingDebt || 0);
    const newDebt = updatedData.remainingDebt !== undefined ? Number(updatedData.remainingDebt) : oldDebt;
    const debtDiff = newDebt - oldDebt;

    if (debtDiff !== 0 && (updatedData.customerId || inv.customerId)) {
      const cId = updatedData.customerId || inv.customerId;
      setCustomers((prev) => {
        const updated = prev.map((c) => (c.id === cId ? { ...c, balanceDebt: Math.max(0, c.balanceDebt + debtDiff) } : c));
        const cust = updated.find((c) => c.id === cId);
        if (cust) firebaseDb.saveCustomer(cust).catch(console.warn);
        return updated;
      });
    }

    // 4. إعادة احتساب الأرباح
    let newProfit = 0;
    newItems.forEach((item) => {
      newProfit += (item.unitPrice - item.costPrice) * item.quantity;
    });
    const discount = updatedData.discount !== undefined ? Number(updatedData.discount) : inv.discount;
    newProfit = Math.max(0, newProfit - discount);

    // 5. بناء سجل التعديل الكامل
    const editLog: InvoiceEditLog = {
      id: 'edit_' + Date.now(),
      editedAt: now,
      editedBy: currentUser.name,
      reason: editReason.trim(),
      previousValues: {
        items: oldItems,
        total: inv.total,
        paidAmount: inv.paidAmount,
        remainingDebtOrDue: inv.remainingDebt,
        profit: inv.profit,
      },
      newValues: {
        items: newItems,
        total: updatedData.total !== undefined ? Number(updatedData.total) : inv.total,
        paidAmount: newPaid,
        remainingDebtOrDue: newDebt,
        profit: newProfit,
      },
      adjustmentsSummary: `تعديل إجمالي الفاتورة من ${inv.total} إلى ${updatedData.total || inv.total} ج.م (فارق سداد: ${paidDiff} ج.م، فارق مديونية: ${debtDiff} ج.م)${isClosedShift ? ' [تنبيه رقابي: تابعة لوردية مغلقة]' : ''}`,
    };

    const updatedInvoice: SaleInvoice = {
      ...inv,
      ...updatedData,
      profit: newProfit,
      editHistory: [...(inv.editHistory || []), editLog],
    };

    setSalesInvoices((prev) => {
      const list = prev.map((i) => (i.id === invoiceId ? updatedInvoice : i));
      firebaseDb.saveSaleInvoice(updatedInvoice).catch(console.warn);
      return list;
    });

    addAuditLog(
      'تعديل فاتورة مبيعات',
      `تعديل الفاتورة ${inv.invoiceNumber} بواسطة ${currentUser.name} - السبب: ${editReason}. ${editLog.adjustmentsSummary}`,
      'sales',
      invoiceId
    );

    return { success: true };
  };

  // 7.ب. المرتجعات المتقدمة للمبيعات (كاملة أو جزئية بدون حد أقصى للأيام)
  const processSaleReturn = (data: {
    invoiceId: string;
    items: { productId: string; quantity: number; condition: 'good' | 'damaged' }[];
    refundMethod: 'cash_refund' | 'debt_reduction' | 'wallet';
    refundAccountId?: string;
    reason: string;
  }): { success: boolean; error?: string } => {
    const inv = salesInvoices.find((i) => i.id === data.invoiceId);
    if (!inv) return { success: false, error: 'الفاتورة غير موجودة' };
    if (!data.items || data.items.length === 0) return { success: false, error: 'يرجى تحديد أصناف الإرجاع' };

    const existingReturns = returnRecords.filter((r) => r.originalInvoiceId === data.invoiceId);

    // التحقق من الكميات المؤهلة للمرتجع
    for (const retItem of data.items) {
      const orig = inv.items.find((i) => i.productId === retItem.productId);
      if (!orig) return { success: false, error: 'الصنف المرتجع غير موجود بالفاتورة الأصلية' };

      const alreadyReturned = existingReturns
        .flatMap((r) => r.items)
        .filter((i) => i.productId === retItem.productId)
        .reduce((sum, i) => sum + i.quantity, 0);

      const returnable = orig.quantity - alreadyReturned;
      if (retItem.quantity > returnable) {
        return {
          success: false,
          error: `الكمية المطلوب إرجاعها (${retItem.quantity}) أكبر من الكمية المؤهلة للمرتجع (${returnable}) للصنف «${orig.productName}».`,
        };
      }
    }

    let totalRefund = 0;
    const returnItemRecords: ReturnItemRecord[] = data.items.map((i) => {
      const orig = inv.items.find((item) => item.productId === i.productId)!;
      const tot = i.quantity * orig.unitPrice;
      totalRefund += tot;
      return {
        productId: i.productId,
        productName: orig.productName,
        quantity: i.quantity,
        unitPrice: orig.unitPrice,
        total: tot,
        condition: i.condition,
      };
    });

    // التسوية المالية: تخفيض دين العميل أولاً ثم استرداد الكاش
    let debtReduction = 0;
    let cashRefundAmount = 0;

    if (data.refundMethod === 'debt_reduction') {
      debtReduction = totalRefund;
      cashRefundAmount = 0;
    } else {
      debtReduction = Math.min(Number(inv.remainingDebt || 0), totalRefund);
      cashRefundAmount = totalRefund - debtReduction;
    }

    const refundAccId = data.refundAccountId || inv.paymentAccountId || 'acc_cash';
    const targetRefundAcc = accounts.find((a) => a.id === refundAccId) || accounts.find((a) => a.id === 'acc_cash');

    // التحقق الصارم من كفاية الرصيد قبل أي تعديل (منع نزول الخزنة أو الحسابات بالسالب)
    if (cashRefundAmount > 0) {
      if (!targetRefundAcc) {
        return { success: false, error: 'الحساب المالي المخصص لصرف المرتجع غير موجود بالنظام.' };
      }
      if (!targetRefundAcc.allowNegativeBalance && targetRefundAcc.balance < cashRefundAmount) {
        return {
          success: false,
          error: `رصيد «${targetRefundAcc.name}» الحالي (${targetRefundAcc.balance.toLocaleString()} ج.م) غير كافٍ لصرف قيمة المرتجع نقدًا (${cashRefundAmount.toLocaleString()} ج.م). الخزنة النقدية لا يمكن أن تصبح سالبة. يرجى توريد نقدية للخزنة أو اختيار طريقة الإرجاع كتخفيض دين / رصيد للعميل.`,
        };
      }
    }

    const now = new Date().toISOString();
    const returnNumber = 'RET-S-' + (100 + returnRecords.length + 1);

    // 1. تحديث المخزون حسب حالة الصنف (سليم يرجع للبيع، تالف يخرج من الصالح)
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const item = data.items.find((i) => i.productId === prod.id);
        if (item && item.condition === 'good') {
          return { ...prod, stockQuantity: prod.stockQuantity + item.quantity };
        }
        return prod;
      });
      firebaseDb.saveProducts(updated).catch(console.warn);
      return updated;
    });

    // 2. تحديث ديون العميل
    if (debtReduction > 0 && inv.customerId) {
      setCustomers((prev) => {
        const updated = prev.map((c) => (c.id === inv.customerId ? { ...c, balanceDebt: Math.max(0, c.balanceDebt - debtReduction) } : c));
        const cust = updated.find((c) => c.id === inv.customerId);
        if (cust) firebaseDb.saveCustomer(cust).catch(console.warn);
        return updated;
      });
    }

    // 3. خصم النقدية من الحساب المحدد مع حفظ حركة مالية صريحة بالدفتر
    if (cashRefundAmount > 0 && targetRefundAcc) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === targetRefundAcc.id ? { ...acc, balance: acc.balance - cashRefundAmount } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });

      const retTx: Transaction = {
        id: 'tx_ret_' + Date.now(),
        date: now,
        type: 'sale_return',
        accountId: targetRefundAcc.id,
        amount: cashRefundAmount,
        notes: `صرف مرتجع مبيعات نقدًا للفاتورة ${inv.invoiceNumber} (إشعار مرتجع ${returnNumber})`,
        userId: currentUser.id,
        userName: currentUser.name,
        customerName: inv.customerName || 'عميل نقدي',
        customerId: inv.customerId,
        createdAt: now,
        status: 'completed',
      };
      setTransactions((prev) => [retTx, ...prev]);
      firebaseDb.saveTransaction(retTx).catch(console.warn);
    }

    const returnRecord: ReturnRecord = {
      id: 'ret_' + Date.now(),
      returnNumber,
      type: 'sale_return',
      originalInvoiceId: inv.id,
      originalInvoiceNumber: inv.invoiceNumber,
      date: now,
      partyId: inv.customerId,
      partyName: inv.customerName || 'عميل نقدي',
      items: returnItemRecords,
      totalRefundAmount: totalRefund,
      refundMethod: data.refundMethod,
      refundAccountId: targetRefundAcc?.id || refundAccId,
      approvedBy: currentUser.name,
      approvalStatus: 'approved',
      reason: data.reason,
      createdAt: now,
    };

    setReturnRecords((prev) => [returnRecord, ...prev]);
    firebaseDb.saveReturnRecord(returnRecord).catch(console.warn);

    const allReturnsForInv = [...existingReturns, returnRecord];
    const totalReturnedCount = allReturnsForInv
      .flatMap((r) => r.items)
      .reduce((sum, i) => sum + i.quantity, 0);
    const totalOriginalCount = inv.items.reduce((sum, i) => sum + i.quantity, 0);
    const isFullyReturned = totalReturnedCount >= totalOriginalCount;

    const updatedInv: SaleInvoice = {
      ...inv,
      paidAmount: Math.max(0, inv.paidAmount - cashRefundAmount),
      remainingDebt: Math.max(0, inv.remainingDebt - debtReduction),
      isReturned: isFullyReturned,
      returnRecords: [...(inv.returnRecords || []), returnRecord],
    };

    setSalesInvoices((prev) => {
      const list = prev.map((i) => (i.id === inv.id ? updatedInv : i));
      firebaseDb.saveSaleInvoice(updatedInv).catch(console.warn);
      return list;
    });

    addAuditLog(
      'مرتجع مبيعات',
      `إرجاع ${data.items.length} أصناف من الفاتورة ${inv.invoiceNumber} بمبلغ ${totalRefund} ج.م (استرداد نقدي: ${cashRefundAmount} ج.م، تخفيض دين: ${debtReduction} ج.م) بموافقة ${currentUser.name} - السبب: ${data.reason}`,
      'sales',
      returnRecord.id
    );

    return { success: true };
  };

  // مرتجع المبيعات السريع (للتوافق)
  const returnSale = (invoiceId: string, reason: string) => {
    const inv = salesInvoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    processSaleReturn({
      invoiceId,
      items: inv.items.map((i) => ({ productId: i.productId, quantity: i.quantity, condition: 'good' })),
      refundMethod: 'cash_refund',
      reason,
    });
  };

  // 8. المشتريات وفواتير الموردين
  const createPurchase = (invoiceData: Omit<PurchaseInvoice, 'id' | 'invoiceNumber' | 'date' | 'userId' | 'userName'>) => {
    const now = new Date().toISOString();
    const invNumber = 'PUR-' + (500 + purchaseInvoices.length + 1);

    // Update product stock and weighted average cost
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const item = invoiceData.items.find((i) => i.productId === prod.id);
        if (item) {
          const oldQty = prod.stockQuantity;
          const newQty = oldQty + item.quantity;
          const weightedCost = newQty > 0 ? (oldQty * prod.purchaseCost + item.quantity * item.unitCost) / newQty : item.unitCost;

          return {
            ...prod,
            stockQuantity: newQty,
            purchaseCost: Math.round(weightedCost * 100) / 100,
            sellingPrice: item.sellingPrice && item.sellingPrice > 0 ? item.sellingPrice : prod.sellingPrice,
          };
        }
        return prod;
      });
      firebaseDb.saveProducts(updated).catch(console.warn);
      return updated;
    });

    // Deduct paid amount from payment account
    if (invoiceData.paidAmount > 0) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === invoiceData.paymentAccountId ? { ...acc, balance: acc.balance - Number(invoiceData.paidAmount) } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    // Add remaining due to supplier balance
    if (invoiceData.remainingDue > 0 && invoiceData.supplierId) {
      setSuppliers((prev) => {
        const updated = prev.map((s) => (s.id === invoiceData.supplierId ? { ...s, balanceDue: s.balanceDue + Number(invoiceData.remainingDue) } : s));
        const sup = updated.find((s) => s.id === invoiceData.supplierId);
        if (sup) firebaseDb.saveSupplier(sup).catch(console.warn);
        return updated;
      });
    }

    const purId = generateUUID('pur');
    const newInvoice: PurchaseInvoice = {
      ...invoiceData,
      id: purId,
      invoiceNumber: invNumber,
      date: now,
      userId: currentUser.id,
      userName: currentUser.name,
    };

    setPurchaseInvoices((prev) => [newInvoice, ...prev]);
    firebaseDb.savePurchaseInvoice(newInvoice).catch(console.warn);
    cloudAutoSync.enqueueOperation('purchase_invoices', 'insert', newInvoice.id, newInvoice);

    const txId = generateUUID('tx');
    const tx: Transaction = {
      id: txId,
      date: now,
      type: 'purchase',
      accountId: invoiceData.paymentAccountId,
      amount: invoiceData.paidAmount,
      supplierId: invoiceData.supplierId,
      supplierName: invoiceData.supplierName,
      orderId: invNumber,
      notes: `فاتورة مشتريات ${invNumber} من ${invoiceData.supplierName} (المدفوع: ${invoiceData.paidAmount} ج.م، المتبقي: ${invoiceData.remainingDue} ج.م)`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    cloudAutoSync.enqueueOperation('transactions', 'insert', tx.id, tx);
    addAuditLog('فاتورة مشتريات', `تسجيل فاتورة شراء ${invNumber} بقيمة ${invoiceData.total} ج.م`, 'purchases', newInvoice.id);

    return newInvoice;
  };

  // 8.ب. تعديل مباشر على فواتير المشتريات المحفوظة مع سجل كامل وتحديث المخزون والديون
  const updatePurchaseInvoice = (
    invoiceId: string,
    updatedData: Partial<PurchaseInvoice>,
    editReason: string
  ): { success: boolean; error?: string } => {
    const inv = purchaseInvoices.find((i) => i.id === invoiceId);
    if (!inv) return { success: false, error: 'فاتورة المشتريات غير موجودة' };
    if (!editReason || editReason.trim().length === 0) {
      return { success: false, error: 'سبب التعديل إلزامي لأغراض التدقيق المحاسبي والرقابي' };
    }

    // فحص التعارض مع المرتجعات السابقة
    const invReturns = returnRecords.filter(
      (r) => r.originalInvoiceId === invoiceId && r.type === 'purchase_return'
    );
    if (updatedData.items) {
      for (const ret of invReturns) {
        for (const retItem of ret.items) {
          const updatedItem = updatedData.items.find((it) => it.productId === retItem.productId);
          const totalAlreadyReturned = invReturns
            .flatMap((r) => r.items)
            .filter((i) => i.productId === retItem.productId)
            .reduce((sum, i) => sum + i.quantity, 0);

          if (!updatedItem || updatedItem.quantity < totalAlreadyReturned) {
            return {
              success: false,
              error: `تعارض رقابي: لا يمكن تقليل كمية الصنف «${retItem.productName}» إلى أقل من الكمية التي تم إرجاعها بالفعل للمورد (${totalAlreadyReturned}).`,
            };
          }
        }
      }
    }

    // فحص ما إذا كانت الفاتورة تابعة لوردية مغلقة
    const isClosedShift = dailyClosings.some(
      (c) => c.status === 'closed' && new Date(inv.date) <= new Date(c.closedAt)
    );

    // تسوية المخزون وتكلفة البضاعة
    if (updatedData.items) {
      setProducts((prev) => {
        const updated = prev.map((prod) => {
          const oldItem = inv.items.find((i) => i.productId === prod.id);
          const newItem = updatedData.items!.find((i) => i.productId === prod.id);

          const oldQty = oldItem ? oldItem.quantity : 0;
          const newQty = newItem ? newItem.quantity : 0;
          const diffQty = newQty - oldQty;

          if (diffQty !== 0 || (newItem && oldItem && newItem.unitCost !== oldItem.unitCost)) {
            const nextStock = Math.max(0, prod.stockQuantity + diffQty);
            const unitCost = newItem ? newItem.unitCost : prod.purchaseCost;
            return {
              ...prod,
              stockQuantity: nextStock,
              purchaseCost: unitCost,
              sellingPrice: newItem?.sellingPrice && newItem.sellingPrice > 0 ? newItem.sellingPrice : prod.sellingPrice,
            };
          }
          return prod;
        });
        firebaseDb.saveProducts(updated).catch(console.warn);
        return updated;
      });
    }

    // تسوية الخزنة والمحافظ
    const newPaid = updatedData.paidAmount !== undefined ? Number(updatedData.paidAmount) : inv.paidAmount;
    const paidDiff = newPaid - inv.paidAmount;
    const accId = updatedData.paymentAccountId || inv.paymentAccountId;

    if (paidDiff !== 0) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === accId ? { ...acc, balance: acc.balance - paidDiff } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    // تسوية مديونية المورد
    const newDue = updatedData.remainingDue !== undefined ? Number(updatedData.remainingDue) : inv.remainingDue;
    const dueDiff = newDue - inv.remainingDue;
    const supId = updatedData.supplierId || inv.supplierId;

    if (dueDiff !== 0 && supId) {
      setSuppliers((prev) => {
        const updated = prev.map((s) => (s.id === supId ? { ...s, balanceDue: Math.max(0, s.balanceDue + dueDiff) } : s));
        const sup = updated.find((s) => s.id === supId);
        if (sup) firebaseDb.saveSupplier(sup).catch(console.warn);
        return updated;
      });
    }

    const editLog: InvoiceEditLog = {
      id: 'edit_' + Date.now(),
      editedAt: new Date().toISOString(),
      timestamp: new Date().toISOString(),
      date: new Date().toISOString(),
      editedBy: currentUser.name,
      reason: editReason,
      previousValues: {
        items: inv.items,
        total: inv.total,
        paidAmount: inv.paidAmount,
        remainingDebtOrDue: inv.remainingDue,
      },
      newValues: {
        items: updatedData.items || inv.items,
        total: updatedData.total !== undefined ? Number(updatedData.total) : inv.total,
        paidAmount: newPaid,
        remainingDebtOrDue: newDue,
      },
      previousState: {
        items: inv.items,
        total: inv.total,
        paidAmount: inv.paidAmount,
        remainingDebtOrDue: inv.remainingDue,
      },
      newState: {
        items: updatedData.items || inv.items,
        total: updatedData.total !== undefined ? Number(updatedData.total) : inv.total,
        paidAmount: newPaid,
        remainingDebtOrDue: newDue,
      },
      adjustmentsSummary: `تعديل فاتورة مشتريات من ${inv.total} إلى ${updatedData.total || inv.total} ج.م (فارق مدفوع: ${paidDiff} ج.م، فارق مستحق للمورد: ${dueDiff} ج.م)${isClosedShift ? ' [تنبيه رقابي: تابعة لوردية مغلقة]' : ''}`,
    };

    const updatedInvoice: PurchaseInvoice = {
      ...inv,
      ...updatedData,
      editHistory: [...(inv.editHistory || []), editLog],
    };

    setPurchaseInvoices((prev) => {
      const list = prev.map((i) => (i.id === invoiceId ? updatedInvoice : i));
      firebaseDb.savePurchaseInvoice(updatedInvoice).catch(console.warn);
      return list;
    });

    addAuditLog(
      'تعديل فاتورة مشتريات',
      `تعديل الفاتورة ${inv.invoiceNumber} بواسطة ${currentUser.name} - السبب: ${editReason}. ${editLog.adjustmentsSummary}`,
      'purchases',
      invoiceId
    );

    return { success: true };
  };

  // 8.ج. حذف فاتورة مشتريات بالكامل وعكس أثرها على المخزون والخزينة وحساب المورد
  const deletePurchaseInvoice = (
    invoiceId: string,
    reason: string = 'حذف فاتورة مشتريات بطلب المستخدم'
  ): { success: boolean; error?: string } => {
    const inv = purchaseInvoices.find((i) => i.id === invoiceId);
    if (!inv) return { success: false, error: 'فاتورة المشتريات غير موجودة' };

    // فحص التعارض مع المرتجعات السابقة
    const hasReturns = returnRecords.some(
      (r) => r.originalInvoiceId === invoiceId && r.type === 'purchase_return'
    );
    if (hasReturns) {
      return {
        success: false,
        error: 'لا يمكن حذف الفاتورة لوجود مرتجعات مسجلة عليها بالفعل. يرجى إلغاء المرتجعات أولاً.',
      };
    }

    // 1. عكس كميات المخزون
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const item = inv.items.find((i) => i.productId === prod.id);
        if (item) {
          const newQty = Math.max(0, prod.stockQuantity - item.quantity);
          return {
            ...prod,
            stockQuantity: newQty,
          };
        }
        return prod;
      });
      firebaseDb.saveProducts(updated).catch(console.warn);
      return updated;
    });

    // 2. إعادة المبلغ المدفوع نقدًا إلى حساب الدفع (الخزينة / المحفظة)
    if (inv.paidAmount > 0 && inv.paymentAccountId) {
      setAccounts((prev) => {
        const updated = prev.map((acc) =>
          acc.id === inv.paymentAccountId
            ? { ...acc, balance: acc.balance + Number(inv.paidAmount) }
            : acc
        );
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    // 3. تخفيض مديونية المورد بمقدار المتبقي الآجل
    if (inv.remainingDue > 0 && inv.supplierId) {
      setSuppliers((prev) => {
        const updated = prev.map((s) =>
          s.id === inv.supplierId
            ? { ...s, balanceDue: Math.max(0, s.balanceDue - Number(inv.remainingDue)) }
            : s
        );
        const sup = updated.find((s) => s.id === inv.supplierId);
        if (sup) firebaseDb.saveSupplier(sup).catch(console.warn);
        return updated;
      });
    }

    // 4. حذف الفاتورة من الحالة وقاعدة البيانات
    setPurchaseInvoices((prev) => prev.filter((i) => i.id !== invoiceId));
    firebaseDb.deletePurchaseInvoice(invoiceId).catch(console.warn);
    cloudAutoSync.enqueueOperation('purchase_invoices', 'delete', invoiceId, null);

    // 5. إلغاء المعاملة المالية المرتبطة
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.orderId === inv.invoiceNumber
          ? {
              ...tx,
              status: 'cancelled',
              isRolledBack: true,
              rollbackReason: reason,
              rolledBackAt: new Date().toISOString(),
              rolledBackBy: currentUser.name,
            }
          : tx
      )
    );

    // 6. تسجيل في سجل التدقيق
    addAuditLog(
      'حذف فاتورة مشتريات',
      `حذف الفاتورة ${inv.invoiceNumber} للمورد ${inv.supplierName} بقيمة ${inv.total} ج.م وعكس أثرها المالي والمخزني بالكامل - السبب: ${reason}`,
      'purchases',
      invoiceId
    );

    return { success: true };
  };

  // 8.د. مرتجع مشتريات للمورد (كامل أو جزئي بدون حد أقصى للأيام) بموافقة المالك
  const processPurchaseReturn = (data: {
    invoiceId: string;
    items: { productId: string; quantity: number }[];
    refundMethod: 'cash_refund' | 'debt_reduction' | 'wallet';
    refundAccountId?: string;
    reason: string;
  }): { success: boolean; error?: string } => {
    const inv = purchaseInvoices.find((i) => i.id === data.invoiceId);
    if (!inv) return { success: false, error: 'فاتورة المشتريات غير موجودة' };
    if (!data.items || data.items.length === 0) return { success: false, error: 'يرجى تحديد أصناف الإرجاع' };

    const existingReturns = returnRecords.filter((r) => r.originalInvoiceId === data.invoiceId);

    // التحقق من الكميات المؤهلة للمرتجع
    for (const retItem of data.items) {
      const orig = inv.items.find((i) => i.productId === retItem.productId);
      if (!orig) return { success: false, error: 'الصنف المرتجع غير موجود بفاتورة الشراء الأصلية' };

      const alreadyReturned = existingReturns
        .flatMap((r) => r.items)
        .filter((i) => i.productId === retItem.productId)
        .reduce((sum, i) => sum + i.quantity, 0);

      const returnable = orig.quantity - alreadyReturned;
      if (retItem.quantity > returnable) {
        return {
          success: false,
          error: `الكمية المطلوب إرجاعها للمورد (${retItem.quantity}) أكبر من الكمية المؤهلة للمرتجع (${returnable}) للصنف «${orig.productName}».`,
        };
      }
    }

    const now = new Date().toISOString();
    const returnNumber = 'RET-P-' + (100 + returnRecords.length + 1);

    // إنقاص المخزون
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const item = data.items.find((i) => i.productId === prod.id);
        if (item) {
          return { ...prod, stockQuantity: Math.max(0, prod.stockQuantity - item.quantity) };
        }
        return prod;
      });
      firebaseDb.saveProducts(updated).catch(console.warn);
      return updated;
    });

    let totalRefund = 0;
    const returnItemRecords: ReturnItemRecord[] = data.items.map((i) => {
      const orig = inv.items.find((item) => item.productId === i.productId)!;
      const tot = i.quantity * orig.unitCost;
      totalRefund += tot;
      return {
        productId: i.productId,
        productName: orig.productName,
        quantity: i.quantity,
        unitPrice: orig.unitCost,
        total: tot,
        condition: 'good',
      };
    });

    // التسوية المالية: تخفيض مستحقات المورد أولاً ثم استرداد نقدي
    const dueReduction = Math.min(Number(inv.remainingDue || 0), totalRefund);
    const cashRefundAmount = totalRefund - dueReduction;

    if (dueReduction > 0 && inv.supplierId) {
      setSuppliers((prev) => {
        const updated = prev.map((s) => (s.id === inv.supplierId ? { ...s, balanceDue: Math.max(0, s.balanceDue - dueReduction) } : s));
        const sup = updated.find((s) => s.id === inv.supplierId);
        if (sup) firebaseDb.saveSupplier(sup).catch(console.warn);
        return updated;
      });
    }

    const refundAccId = data.refundAccountId || inv.paymentAccountId;
    if (cashRefundAmount > 0) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === refundAccId ? { ...acc, balance: acc.balance + cashRefundAmount } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    const returnRecord: ReturnRecord = {
      id: 'ret_p_' + Date.now(),
      returnNumber,
      type: 'purchase_return',
      originalInvoiceId: inv.id,
      originalInvoiceNumber: inv.invoiceNumber,
      date: now,
      partyId: inv.supplierId,
      partyName: inv.supplierName || 'مورد عام',
      items: returnItemRecords,
      totalRefundAmount: totalRefund,
      refundMethod: data.refundMethod,
      refundAccountId: refundAccId,
      approvedBy: currentUser.name,
      approvalStatus: 'approved',
      reason: data.reason,
      createdAt: now,
    };

    setReturnRecords((prev) => [returnRecord, ...prev]);
    firebaseDb.saveReturnRecord(returnRecord).catch(console.warn);

    const allReturnsForInv = [...existingReturns, returnRecord];
    const totalReturnedCount = allReturnsForInv
      .flatMap((r) => r.items)
      .reduce((sum, i) => sum + i.quantity, 0);
    const totalOriginalCount = inv.items.reduce((sum, i) => sum + i.quantity, 0);
    const isFullyReturned = totalReturnedCount >= totalOriginalCount;

    const updatedInv: PurchaseInvoice = {
      ...inv,
      paidAmount: Math.max(0, inv.paidAmount - (data.refundMethod === 'cash_refund' ? cashRefundAmount : 0)),
      remainingDue: Math.max(0, inv.remainingDue - dueReduction),
      isReturned: isFullyReturned,
      returnRecords: [...(inv.returnRecords || []), returnRecord],
    };

    setPurchaseInvoices((prev) => {
      const list = prev.map((i) => (i.id === inv.id ? updatedInv : i));
      firebaseDb.savePurchaseInvoice(updatedInv).catch(console.warn);
      return list;
    });

    addAuditLog(
      'مرتجع مشتريات',
      `إرجاع ${data.items.length} أصناف من فاتورة الشراء ${inv.invoiceNumber} بمبلغ ${totalRefund} ج.م بموافقة ${currentUser.name} - السبب: ${data.reason}`,
      'purchases',
      returnRecord.id
    );

    return { success: true };
  };

  // 10. إدخال المصروفات السابقة والتأسيس (Pre-Opening & Store Establishment)
  const addPreOpeningEntry = (entry: Omit<PreOpeningEntry, 'id'>): PreOpeningEntry => {
    const newEntry: PreOpeningEntry = {
      ...entry,
      id: 'pre_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPreOpeningEntries((prev) => {
      const updated = [newEntry, ...prev];
      localApiClient.saveItem('pre_opening_entries', newEntry).catch(console.warn);
      firebaseDb.savePreOpeningEntry(newEntry).catch(console.warn);
      return updated;
    });

    addAuditLog(
      'إضافة بند تأسيس',
      `تمت إضافة بند تأسيس جديد: «${newEntry.title}» بمبلغ ${newEntry.amount.toLocaleString()} ج.م (${newEntry.category || newEntry.type})`,
      'system',
      newEntry.id
    );

    return newEntry;
  };

  const updatePreOpeningEntry = async (id: string, updates: Partial<PreOpeningEntry>) => {
    let oldTitle = '';
    let oldAmount = 0;
    setPreOpeningEntries((prev) => {
      const updated = prev.map((e) => {
        if (e.id === id) {
          oldTitle = e.title;
          oldAmount = e.amount;
          return { ...e, ...updates, updatedAt: new Date().toISOString() };
        }
        return e;
      });
      const target = updated.find((e) => e.id === id);
      if (target) {
        localApiClient.saveItem('pre_opening_entries', target).catch(console.warn);
        firebaseDb.savePreOpeningEntry(target).catch(console.warn);
      }
      return updated;
    });

    addAuditLog(
      'تعديل بند تأسيس',
      `تم تعديل بند التأسيس: «${updates.title || oldTitle}» (المبلغ: ${(updates.amount ?? oldAmount).toLocaleString()} ج.م)`,
      'system',
      id
    );
  };

  const deletePreOpeningEntry = async (id: string) => {
    const target = preOpeningEntries.find((e) => e.id === id);
    setPreOpeningEntries((prev) => prev.filter((e) => e.id !== id));
    localApiClient.deleteItem('pre_opening_entries', id).catch(console.warn);

    addAuditLog(
      'حذف بند تأسيس',
      `تم حذف بند التأسيس: «${target?.title || id}» بقيمة ${(target?.amount || 0).toLocaleString()} ج.م`,
      'system',
      id
    );
  };

  const splitPreOpeningEntry = async (
    id: string,
    splitItems: Array<Omit<PreOpeningEntry, 'id'>>
  ) => {
    const target = preOpeningEntries.find((e) => e.id === id);
    if (!target) throw new Error('البند غير موجود في السجلات');

    const sumSplit = splitItems.reduce((acc, it) => acc + Number(it.amount || 0), 0);
    if (Math.abs(sumSplit - target.amount) > 0.01) {
      throw new Error(`مجموع البنود المقسمة (${sumSplit.toLocaleString()} ج.م) يجب أن يساوي تماماً المبلغ الأصلي (${target.amount.toLocaleString()} ج.م)`);
    }

    const createdEntries: PreOpeningEntry[] = splitItems.map((item, idx) => ({
      ...item,
      id: `pre_split_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      parentEntryId: id,
      isSplit: true,
      splitDetails: {
        originalAmount: target.amount,
        splitReason: `ناتج عن تقسيم بند: ${target.title}`,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    setPreOpeningEntries((prev) => {
      const remaining = prev.filter((e) => e.id !== id);
      const combined = [...createdEntries, ...remaining];
      localApiClient.deleteItem('pre_opening_entries', id).catch(console.warn);
      localApiClient.saveBatch('pre_opening_entries', createdEntries).catch(console.warn);
      createdEntries.forEach((c) => firebaseDb.savePreOpeningEntry(c).catch(console.warn));
      return combined;
    });

    addAuditLog(
      'تقسيم بند تأسيس',
      `تم تقسيم بند «${target.title}» (${target.amount.toLocaleString()} ج.م) إلى ${createdEntries.length} بنود فرعية تفصيلية`,
      'system',
      id
    );
  };

  const loadInitialEstablishmentItems = async () => {
    const defaultEstablishmentPresets: Array<Omit<PreOpeningEntry, 'id'>> = [
      {
        title: 'خط موبايل للمحل',
        amount: 230,
        category: 'establishment_expense',
        type: 'establishment_expense',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'خط محمول مخصص لاتصالات المحل والمبيعات والتأسيس',
        accountingNotes: 'مصروفات ما قبل التشغيل (تأسيس) - لا تُخصم من الخزنة الحالية',
      },
      {
        title: 'جهاز DVR للكاميرات',
        amount: 1400,
        category: 'fixed_asset',
        type: 'fixed_asset',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'جهاز تسجيل ومراقبة أمني للمحل',
        accountingNotes: 'أصل ثابت وتجهيزات أمنية ورأسمالية للمحل',
      },
      {
        title: 'كاميرات وأسلاك المراقبة',
        amount: 1875,
        category: 'fixed_asset',
        type: 'fixed_asset',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'كاميرات مراقبة وتمديدات الأسلاك ووصلات التشغيل',
        accountingNotes: 'أصول ثابتة وتجهيزات رقابة وتأمين رأسمالية',
      },
      {
        title: 'تأمين ماكينة فوري',
        amount: 600,
        category: 'refundable_deposit',
        type: 'machine_deposit',
        paymentStatus: 'refundable',
        isRefundable: true,
        fundingSource: 'owner_equity',
        notes: 'مبلغ تأمين ماكينة فوري لدى الشركة قابل للاسترداد عند إنهاء الخدمة',
        accountingNotes: 'أصل متداول (تأمينات وأمانات مستردة) - ليس مصروفاً نهائياً',
      },
      {
        title: 'مستلزمات كاميرات وأسلاك إضافية',
        amount: 330,
        category: 'fixed_asset',
        type: 'fixed_asset',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'مستلزمات تكميلية وشواحن وعلب تجميع لشبكة الكاميرات',
        accountingNotes: 'أصل ثابت وتجهيزات ملحقة بمنظومة الكاميرات',
      },
      {
        title: 'خرطوم مياه وتجهيزات نظافة',
        amount: 150,
        category: 'establishment_expense',
        type: 'establishment_expense',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'خرطوم مياه وتجهيزات أساسية لتنظيف المحل ومحيطه',
        accountingNotes: 'تجهيزات ومصروفات تأسيس للمحل',
      },
      {
        title: 'جمعية شهور 7 و8 و9 و10',
        amount: 8000,
        category: 'liability_payment',
        type: 'gamya_liability',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'أقساط جمعية مسددة عن 4 شهور (7، 8، 9، 10) لتمويل بداية نشاط المحل',
        accountingNotes: 'سداد التزامات تمويلية سابقة لتمويل رأس مال المحل',
      },
      {
        title: 'أقساط ماكينة فوري المسددة',
        amount: 10000,
        category: 'liability_payment',
        type: 'installment_liability',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'أقساط تملك وسداد ماكينة فوري المسددة مسبقاً',
        accountingNotes: 'سداد التزام شراء أصل ثابت (ماكينة فوري) - ليست مصروفاً تشغيلياً مستهلكاً',
      },
      {
        title: 'شراء بضاعة وموجودات المحل في البداية',
        amount: 43000,
        category: 'opening_inventory',
        type: 'opening_inventory',
        paymentStatus: 'paid',
        fundingSource: 'owner_equity',
        notes: 'شراء بضاعة وموجودات المحل الافتتاحية (قابلة للتقسيم لمخزون بضاعة وأصول منفصلة)',
        accountingNotes: 'بضاعة أول المدة وموجودات المحل الافتتاحية - لا تؤثر سلباً على أرباح اليوم',
      },
    ];

    const newItems: PreOpeningEntry[] = defaultEstablishmentPresets.map((p, idx) => ({
      ...p,
      id: `pre_init_${Date.now()}_${idx}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    setPreOpeningEntries((prev) => {
      const existingTitles = new Set(prev.map((e) => e.title.trim()));
      const itemsToAdd = newItems.filter((i) => !existingTitles.has(i.title.trim()));
      if (itemsToAdd.length === 0) return prev;

      const combined = [...itemsToAdd, ...prev];
      localApiClient.saveBatch('pre_opening_entries', itemsToAdd).catch(console.warn);
      itemsToAdd.forEach((i) => firebaseDb.savePreOpeningEntry(i).catch(console.warn));
      return combined;
    });

    addAuditLog(
      'إدراج بنود التأسيس المبدئية',
      `تم إدراج بنود التأسيس والموجودات الأولية (${defaultEstablishmentPresets.length} بنود بإجمالي 65,585 ج.م)`,
      'system'
    );
  };

  const savePreOpeningSetup = async (
    entries: PreOpeningEntry[],
    finalOpeningBalances?: { cash?: number; voda?: number; instapay?: number; fawry?: number }
  ) => {
    setPreOpeningEntries(entries);
    localApiClient.saveBatch('pre_opening_entries', entries).catch(console.warn);
    await firebaseDb.savePreOpeningEntries(entries);

    // معالجة القروض والديون السابقة: إنشاء حساب مستقل لكل دائن
    for (const item of entries) {
      const cName = item.creditorName || item.creditorOrPersonName;
      if ((item.type === 'loan_borrowed' || item.type === 'borrowed_loan') && cName) {
        const existingSup = suppliers.find((s) => s.name.trim() === cName.trim());
        if (!existingSup) {
          const newCreditor: Supplier = {
            id: 'creditor_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
            name: cName,
            phone: '',
            balanceDue: Number(item.amount || item.totalAmount || 0),
            createdAt: item.date || new Date().toISOString(),
          };
          setSuppliers((prev) => {
            const list = [...prev, newCreditor];
            firebaseDb.saveSupplier(newCreditor).catch(console.warn);
            return list;
          });
        }
      }
    }

    // تحديث الأرصدة الافتتاحية إن تم تحديدها مع الحفاظ على قاعدة عدم خصم مصاريف التأسيس القديمة من رصيد الخزنة الحالي
    if (finalOpeningBalances) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => {
          if (acc.type === 'cash' && finalOpeningBalances.cash !== undefined) {
            return { ...acc, balance: finalOpeningBalances.cash };
          }
          if (acc.name.includes('فودافون') && finalOpeningBalances.voda !== undefined) {
            return { ...acc, balance: finalOpeningBalances.voda };
          }
          if (acc.name.includes('انستاباي') && finalOpeningBalances.instapay !== undefined) {
            return { ...acc, balance: finalOpeningBalances.instapay };
          }
          if (acc.type === 'fawry' && finalOpeningBalances.fawry !== undefined) {
            return { ...acc, balance: finalOpeningBalances.fawry };
          }
          return acc;
        });
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    addAuditLog(
      'تحديث بيانات التأسيس والمصروفات السابقة',
      `تم حفظ وتصنيف ${entries.length} بند تأسيس ومصروفات سابقة وقروض بنجاح`,
      'system'
    );
  };

  // 11. تنفيذ العمليات المجهزة من المساعد الذكي بعد المراجعة والاعتماد الصريح
  const executeAIStagedAction = async (
    action: AIStagedAction
  ): Promise<{ success: boolean; message: string; createdEntity?: any }> => {
    try {
      const p = action.payload || {};
      const actionKind = action.actionType || action.type;
      if (!actionKind) {
        return { success: false, message: 'نوع الإجراء غير محدد' };
      }

      // 0. فحص صلاحيات المستخدم قبل أي تنفيذ محاسبي
      const permCheck = checkAssistantPermission(currentUser, actionKind);
      if (!permCheck.allowed) {
        addAuditLog(
          'رفض تنفيذ إجراء مساعد ذكي',
          `محاولة غير مصرح بها لتنفيذ «${permCheck.label || actionKind}» بواسطة ${currentUser.name}`,
          'system',
          undefined,
          { source: 'ai_assistant', status: 'failure' }
        );
        return {
          success: false,
          message: permCheck.reason || 'ليس لديك صلاحية تنفيذ هذا الإجراء.',
        };
      }

      if (actionKind === 'expense') {
        const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
        const amt = Number(p.amount) || 0;
        if (amt <= 0) {
          return { success: false, message: 'مبلغ المصروف يجب أن يكون أكبر من صفر' };
        }
        addExpense({
          title: p.title || p.notes || action.summary || 'مصروف عام',
          amount: amt,
          category: p.category || 'other',
          accountId: p.accountId || cashAcc?.id || 'acc_cash',
          notes: p.notes || `مصروف مسجل عبر المساعد الذكي: ${action.summary}`,
        });
        return { success: true, message: `تم تسجيل المصروف بقيمة ${amt} ج.م بنجاح` };
      }

      if (actionKind === 'sale') {
        const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
        const rawItems = Array.isArray(p.items) ? p.items : [];
        if (rawItems.length === 0) return { success: false, message: 'لا توجد أصناف في الفاتورة' };

        // مطابقة الأصناف مع مخزون المحل الفعلي بالاسم أو الباركود أو المعرف
        const resolvedItems = rawItems.map((it: any) => {
          let matchedProd = products.find((pr) => pr.id === it.productId);
          if (!matchedProd && it.productName) {
            const cleanName = it.productName.trim().toLowerCase();
            matchedProd =
              products.find((pr) => pr.name.trim().toLowerCase() === cleanName) ||
              products.find((pr) => pr.barcode && it.barcode && pr.barcode === it.barcode) ||
              products.find(
                (pr) =>
                  pr.name.trim().toLowerCase().includes(cleanName) ||
                  cleanName.includes(pr.name.trim().toLowerCase())
              );
          }

          const qty = Math.max(1, Number(it.quantity) || 1);
          const uPrice = Number(it.unitPrice !== undefined ? it.unitPrice : (it.sellingPrice !== undefined ? it.sellingPrice : (matchedProd?.sellingPrice || 0)));
          const cPrice = Number(it.costPrice !== undefined ? it.costPrice : (it.unitCost !== undefined ? it.unitCost : (matchedProd?.purchaseCost || 0)));

          return {
            productId: matchedProd?.id || it.productId || ('custom_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5)),
            productName: matchedProd?.name || it.productName || 'صنف غير محدد',
            quantity: qty,
            unitPrice: uPrice,
            costPrice: cPrice,
            total: qty * uPrice,
          };
        });

        const itemsSubtotal = resolvedItems.reduce((sum: number, item: any) => sum + item.total, 0);
        const subtotal = Number(p.subtotal !== undefined ? p.subtotal : itemsSubtotal);
        const discount = Number(p.discount || 0);
        const total = Number(p.total !== undefined ? p.total : Math.max(0, subtotal - discount));

        // إصلاح خطأ Falsy الحرج: دعم الدفع 0 (آجل كامل)
        const paidAmount = p.paidAmount !== undefined && p.paidAmount !== null && p.paidAmount !== ''
          ? Number(p.paidAmount)
          : total;

        const remainingDebt = p.remainingDebt !== undefined && p.remainingDebt !== null
          ? Number(p.remainingDebt)
          : Math.max(0, total - paidAmount);

        // تدقيق الديون: منع تسجيل أي دين دون ربطه بعميل محدد
        let finalCustomerId = p.customerId;
        let finalCustomerName = p.customerName;

        if (remainingDebt > 0) {
          if (!finalCustomerId && finalCustomerName) {
            const matchedCust = customers.find(
              (c) => c.name.trim().toLowerCase() === finalCustomerName.trim().toLowerCase()
            );
            if (matchedCust) {
              finalCustomerId = matchedCust.id;
              finalCustomerName = matchedCust.name;
            }
          }

          if (!finalCustomerId) {
            return {
              success: false,
              message: `لا يمكن حفظ فاتورة مبيعات بها آجل أو دين متبقي (${remainingDebt} ج.م) بدون تحديد العميل. يرجى اختيار العميل أو إضافته أولاً.`,
            };
          }
        }

        const invoice = createSale({
          customerId: finalCustomerId,
          customerName: finalCustomerName || (finalCustomerId ? customers.find((c) => c.id === finalCustomerId)?.name : 'عميل نقدي'),
          items: resolvedItems,
          subtotal,
          discount,
          total,
          paidAmount,
          remainingDebt,
          paymentMethod: p.paymentMethod || (remainingDebt > 0 && paidAmount === 0 ? 'debt' : (remainingDebt > 0 ? 'split' : 'cash')),
          paymentAccountId: p.paymentAccountId || cashAcc?.id || 'acc_cash',
          splitPayments: p.splitPayments,
          notes: p.notes || `فاتورة بيع مسجلة عبر المساعد الذكي: ${action.summary}`,
        });

        return {
          success: true,
          message: `تم إصدار فاتورة المبيعات ${invoice.invoiceNumber} بنجاح (المسدد: ${paidAmount} ج.م، الآجل: ${remainingDebt} ج.م)`,
        };
      }

      if (actionKind === 'purchase') {
        const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
        const rawItems = Array.isArray(p.items) ? p.items : [];
        if (rawItems.length === 0) return { success: false, message: 'لا توجد أصناف في فاتورة الشراء' };

        // مطابقة الأصناف وتوحيد مسميات تكلفة الشراء
        const resolvedItems = rawItems.map((it: any) => {
          let matchedProd = products.find((pr) => pr.id === it.productId);
          if (!matchedProd && it.productName) {
            const cleanName = it.productName.trim().toLowerCase();
            matchedProd =
              products.find((pr) => pr.name.trim().toLowerCase() === cleanName) ||
              products.find((pr) => pr.barcode && it.barcode && pr.barcode === it.barcode) ||
              products.find(
                (pr) =>
                  pr.name.trim().toLowerCase().includes(cleanName) ||
                  cleanName.includes(pr.name.trim().toLowerCase())
              );
          }

          const qty = Math.max(1, Number(it.quantity) || 1);
          // توحيد قراءة التكلفة من unitCost أو costPrice أو unitPrice
          const uCost = Number(it.unitCost !== undefined ? it.unitCost : (it.costPrice !== undefined ? it.costPrice : (it.unitPrice !== undefined ? it.unitPrice : (matchedProd?.purchaseCost || 0))));
          const sPrice = Number(it.sellingPrice !== undefined && Number(it.sellingPrice) > 0 ? it.sellingPrice : (matchedProd?.sellingPrice || Math.round(uCost * 1.35)));

          return {
            productId: matchedProd?.id || it.productId || ('prod_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5)),
            productName: matchedProd?.name || it.productName || 'صنف غير محدد',
            quantity: qty,
            unitCost: uCost,
            sellingPrice: sPrice,
            total: qty * uCost,
          };
        });

        // منع حفظ صنف بتكلفة صفر دون تحديد يدوي
        const zeroCostItem = resolvedItems.find((it: any) => it.unitCost <= 0);
        if (zeroCostItem) {
          return {
            success: false,
            message: `لا يمكن حفظ فاتورة الشراء لأن الصنف «${zeroCostItem.productName}» تكلفة شرائه 0 ج.م أو غير محددة. يرجى إدخال سعر الشراء في المعاينة أولاً.`,
          };
        }

        const itemsSubtotal = resolvedItems.reduce((sum: number, item: any) => sum + item.total, 0);
        const subtotal = Number(p.subtotal !== undefined ? p.subtotal : itemsSubtotal);
        const discount = Number(p.discount || 0);
        const total = Number(p.total !== undefined ? p.total : Math.max(0, subtotal - discount));

        // إصلاح خطأ Falsy الحرج: دعم الشراء الآجل الكامل 0
        const paidAmount = p.paidAmount !== undefined && p.paidAmount !== null && p.paidAmount !== ''
          ? Number(p.paidAmount)
          : total;

        const remainingDue = p.remainingDue !== undefined && p.remainingDue !== null
          ? Number(p.remainingDue)
          : Math.max(0, total - paidAmount);

        // تدقيق المورد: منع مديونية أو آجل شراء دون ربطه بمورد محدد
        let finalSupplierId = p.supplierId;
        let finalSupplierName = p.supplierName;

        if (remainingDue > 0) {
          if (!finalSupplierId && finalSupplierName) {
            const matchedSup = suppliers.find(
              (s) => s.name.trim().toLowerCase() === finalSupplierName.trim().toLowerCase()
            );
            if (matchedSup) {
              finalSupplierId = matchedSup.id;
              finalSupplierName = matchedSup.name;
            }
          }

          if (!finalSupplierId) {
            return {
              success: false,
              message: `لا يمكن حفظ فاتورة مشتريات بها آجل أو متبقي للمورد (${remainingDue} ج.م) بدون تحديد المورد وربط الحساب. يرجى اختيار المورد أولاً.`,
            };
          }
        }

        const invoice = createPurchase({
          supplierId: finalSupplierId,
          supplierName: finalSupplierName || (finalSupplierId ? suppliers.find((s) => s.id === finalSupplierId)?.name : 'مورد عام'),
          items: resolvedItems,
          subtotal,
          discount,
          total,
          paidAmount,
          remainingDue,
          paymentAccountId: p.paymentAccountId || cashAcc?.id || 'acc_cash',
          notes: p.notes || `فاتورة شراء مسجلة عبر المساعد الذكي: ${action.summary}`,
        });

        return {
          success: true,
          message: `تم إصدار فاتورة المشتريات ${invoice.invoiceNumber} بنجاح (المسدد: ${paidAmount} ج.م، الآجل: ${remainingDue} ج.م)`,
        };
      }

      if (actionKind === 'debt_collection') {
        const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
        let custId = p.customerId;
        if (!custId && p.customerName) {
          const matchedCust = customers.find(
            (c) => c.name.trim().toLowerCase() === p.customerName.trim().toLowerCase()
          );
          if (matchedCust) custId = matchedCust.id;
        }

        if (!custId) {
          return { success: false, message: 'يرجى تحديد العميل المراد تحصيل الدين منه' };
        }

        const amt = Number(p.amount) || 0;
        if (amt <= 0) {
          return { success: false, message: 'مبلغ التحصيل يجب أن يكون أكبر من صفر' };
        }

        collectCustomerDebt(
          custId,
          amt,
          p.accountId || cashAcc?.id || 'acc_cash',
          p.notes || `تحصيل دين عميل عبر المساعد الذكي: ${action.summary}`
        );
        return { success: true, message: `تم تحصيل مبلغ ${amt} ج.م من العميل بنجاح` };
      }

      if (actionKind === 'debt_payment') {
        const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
        let supId = p.supplierId;
        if (!supId && p.supplierName) {
          const matchedSup = suppliers.find(
            (s) => s.name.trim().toLowerCase() === p.supplierName.trim().toLowerCase()
          );
          if (matchedSup) supId = matchedSup.id;
        }

        if (!supId) {
          return { success: false, message: 'يرجى تحديد المورد المراد سداد دينه' };
        }

        const amt = Number(p.amount) || 0;
        if (amt <= 0) {
          return { success: false, message: 'مبلغ السداد يجب أن يكون أكبر من صفر' };
        }

        paySupplierDebt(
          supId,
          amt,
          p.accountId || cashAcc?.id || 'acc_cash',
          p.notes || `سداد دين مورد عبر المساعد الذكي: ${action.summary}`
        );
        return { success: true, message: `تم سداد مبلغ ${amt} ج.م للمورد بنجاح` };
      }

      if (actionKind === 'wallet_cash_out') {
        const cashAcc = accounts.find((a) => a.id === p.cashAccountId) || accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash') || accounts[0];
        const walletAcc = accounts.find((a) => a.id === p.walletAccountId) || accounts.find((a) => !a.isArchived && a.type !== 'cash' && !a.id.startsWith('acc_fawry') && a.id !== 'acc_yellow_card');
        const amt = Number(p.amount) || 0;
        if (amt <= 0) return { success: false, message: 'مبلغ سحب المحفظة يجب أن يكون أكبر من صفر' };

        const comm = Number(p.commission !== undefined ? p.commission : 0);
        const fee = Number(p.fee !== undefined ? p.fee : 0);

        executeWalletCashOut({
          walletAccountId: walletAcc?.id || 'acc_voda_cash',
          cashAccountId: cashAcc?.id || 'acc_cash',
          amount: amt,
          commission: comm,
          fee,
          referenceNo: p.referenceNumber || p.referenceNo || ('AI-W-' + Date.now().toString().slice(-6)),
          customerName: p.customerName || 'عميل سحب محفظة',
          customerId: p.customerId,
          deductCommissionFromCash: p.deductCommissionFromCash !== undefined ? p.deductCommissionFromCash : true,
          settleCustomerDebtAmount: Number(p.settleCustomerDebtAmount || 0),
          notes: p.notes || `سحب كاش عبر المساعد الذكي: ${action.summary}`,
        });
        return { success: true, message: `تم تسجيل سحب كاش محفظة بمبلغ ${amt} ج.م وعمولة ${comm} ج.م بنجاح` };
      }

      if (actionKind === 'wallet_cash_in') {
        const cashAcc = accounts.find((a) => a.id === p.cashAccountId) || accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash') || accounts[0];
        const walletAcc = accounts.find((a) => a.id === p.walletAccountId) || accounts.find((a) => !a.isArchived && a.type !== 'cash' && !a.id.startsWith('acc_fawry') && a.id !== 'acc_yellow_card');
        const amt = Number(p.amount) || 0;
        if (amt <= 0) return { success: false, message: 'مبلغ إيداع المحفظة يجب أن يكون أكبر من صفر' };

        const comm = Number(p.commission !== undefined ? p.commission : 0);
        const fee = Number(p.fee !== undefined ? p.fee : 0);

        const result = executeWalletCashIn({
          walletAccountId: walletAcc?.id || 'acc_voda_cash',
          cashAccountId: cashAcc?.id || 'acc_cash',
          amount: amt,
          commission: comm,
          fee,
          referenceNo: p.referenceNumber || p.referenceNo || ('AI-IN-' + Date.now().toString().slice(-6)),
          customerName: p.customerName,
          customerId: p.customerId,
          newCustomerName: p.newCustomerName,
          paymentMode: p.paymentMode || (p.remainingDebt > 0 ? 'partial' : 'full'),
          paidCashAmount: p.paidCashAmount !== undefined ? p.paidCashAmount : (amt + comm),
          notes: p.notes || `إيداع محفظة عبر المساعد الذكي: ${action.summary}`,
        });

        if (!result.success) {
          return { success: false, message: result.error || 'فشل إيداع المحفظة' };
        }
        return { success: true, message: `تم تسجيل تحويل إيداع محفظة بمبلغ ${amt} ج.م بنجاح` };
      }

      if (actionKind === 'fawry_transfer') {
        const amt = Number(p.amount) || 0;
        if (amt <= 0) return { success: false, message: 'مبلغ التحويل يجب أن يكون أكبر من صفر' };
        executeFawryInternalTransfer({
          fromAccountId: p.fromAccountId || 'acc_yellow_card',
          toAccountId: p.toAccountId || 'acc_fawry_main',
          amount: amt,
          fee: Number(p.fee || 0),
          notes: p.notes || `تحويل فوري داخلي عبر المساعد الذكي: ${action.summary}`,
        });
        return { success: true, message: `تم تنفيذ تحويل فوري داخلي بمبلغ ${amt} ج.م بنجاح` };
      }

      if (actionKind === 'fawry_recharge') {
        const amt = Number(p.amount) || 0;
        if (amt <= 0) return { success: false, message: 'مبلغ شحن فوري يجب أن يكون أكبر من صفر' };
        executeRepresentativeRecharge({
          beneficiaryAccountId: p.beneficiaryAccountId || 'acc_fawry_main',
          amount: amt,
          paymentStatus: p.paymentStatus || 'paid_cash',
          representativeName: p.representativeName || 'مندوب فوري',
          supplierId: p.supplierId,
          notes: p.notes || `شحن رصيد ماكينة فوري عبر المساعد الذكي: ${action.summary}`,
        });
        return { success: true, message: `تم شحن رصيد فوري بمبلغ ${amt} ج.م من المندوب بنجاح` };
      }

      if (actionKind === 'yellow_card_atm') {
        const amt = Number(p.amount) || 0;
        if (amt <= 0) return { success: false, message: 'مبلغ السحب يجب أن يكون أكبر من صفر' };
        executeYellowCardAtmWithdrawal({
          yellowAccountId: p.yellowAccountId || 'acc_yellow_card',
          cashAccountId: p.cashAccountId || 'acc_cash',
          amount: amt,
          fee: Number(p.fee || 0),
          notes: p.notes || `سحب ATM كارت أصفر عبر المساعد الذكي: ${action.summary}`,
        });
        return { success: true, message: `تم سحب نقدية من ATM بالكارت الأصفر بمبلغ ${amt} ج.م وتوريدها للدرج بنجاح` };
      }

      if (actionKind === 'maintenance') {
        const customerPrice = Number(p.customerPrice ?? p.finalPrice ?? p.preliminaryPrice ?? p.price ?? 0);
        const paid = Number(p.paidAmount || 0);
        const order = createMaintenanceOrder({
          customerId: p.customerId,
          customerName: p.customerName,
          customerPhone: p.customerPhone || '',
          deviceType: p.deviceType || p.brand || '',
          model: p.model || '',
          deviceState: p.deviceState === 'dead' || p.powersOn === false ? 'dead' : 'working',
          reportedDefect: p.reportedDefect || p.issueDescription || p.problem || '',
          maintenanceType: p.maintenanceType,
          serviceLocation: p.serviceLocation === 'external' ? 'external' : 'internal',
          serviceDetails: p.serviceDetails,
          supplierId: p.supplierId,
          supplierName: p.supplierName,
          cost: Number(p.cost || 0),
          customerPrice,
          paidAmount: paid,
          paymentAccountId: p.paymentAccountId || 'acc_cash',
          notes: p.notes || `أمر صيانة مسجل عبر المساعد الذكي: ${action.summary}`,
        });
        return { success: true, message: `تم إصدار أمر استلام الصيانة رقم ${order.orderNumber} بنجاح`, createdEntity: order };
      }

      if (actionKind === 'add_customer') {
        const custName = (p.name || p.customerName || '').trim();
        if (!custName) {
          return { success: false, message: 'يرجى تحديد اسم العميل لإضافته' };
        }
        const debtAmt = Number(p.initialDebt || p.debtAmount || p.amount || 0);
        const debtCat = p.initialDebtCategory || p.category || 'goods';
        const newCust = addCustomer({
          name: custName,
          phone: p.phone || p.customerPhone || 'غير مسجل',
          initialDebt: debtAmt,
          initialDebtCategory: debtCat,
          notes: p.notes || `تمت الإضافة عبر المساعد الذكي: ${action.summary}`,
        });
        return {
          success: true,
          createdEntity: newCust,
          message: `تمت إضافة العميل «${newCust.name}» بنجاح${debtAmt > 0 ? ` وتسجيل مديونية افتتاحية بقيمة ${debtAmt.toLocaleString()} ج.م` : ''}`,
        };
      }

      if (actionKind === 'add_supplier') {
        const supName = (p.name || p.supplierName || '').trim();
        if (!supName) {
          return { success: false, message: 'يرجى تحديد اسم المورد لإضافته' };
        }
        const dueAmt = Number(p.initialBalanceDue || p.balanceDue || p.amount || p.initialDebt || 0);
        const newSup = addSupplier({
          name: supName,
          phone: p.phone || p.supplierPhone || '',
          initialDebt: dueAmt,
          notes: p.notes || `تمت الإضافة عبر المساعد الذكي: ${action.summary}`,
        });
        return {
          success: true,
          createdEntity: newSup,
          message: `تمت إضافة المورد «${newSup.name}» بنجاح${dueAmt > 0 ? ` وتسجيل رصيد افتتاحي مستحق بقيمة ${dueAmt.toLocaleString()} ج.م` : ''}`,
        };
      }

      if (actionKind === 'add_customer_debt' || actionKind === 'record_debt') {
        let custId = p.customerId;
        if (!custId && p.customerName) {
          const matched = customers.find((c) => c.name.trim().toLowerCase() === p.customerName.trim().toLowerCase());
          if (matched) custId = matched.id;
        }
        const amt = Number(p.amount) || 0;
        if (!custId) {
          const newCust = addCustomer({
            name: p.name || p.customerName || 'عميل مديونية',
            phone: p.phone || 'غير مسجل',
            initialDebt: Math.max(0, amt),
            initialDebtCategory: 'goods',
            notes: p.notes || action.summary,
          });
          return {
            success: true,
            createdEntity: newCust,
            message: `تمت إضافة العميل «${newCust.name}» وتسجيل مديونية ${amt} ج.م`,
          };
        }
        const targetCust = customers.find((c) => c.id === custId);
        const beforeDebt = targetCust?.balanceDebt ?? 0;
        const res = addManualCustomerDebt(custId, amt, p.notes || action.summary, 'goods');
        if (!res.success) return { success: false, message: res.error || 'فشل تسجيل المديونية' };
        addAuditLog(
          'مديونية عميل (المساعد الذكي)',
          `تسجيل مديونية ${amt} ج.م على العميل ${targetCust?.name || p.customerName || custId}`,
          'customers',
          custId,
          {
            source: 'ai_assistant',
            reason: p.notes || action.summary,
            beforeData: { balanceDebt: beforeDebt },
            afterData: { balanceDebt: beforeDebt + amt },
          }
        );
        return { success: true, message: `تم تسجيل مديونية بقيمة ${amt} ج.م على العميل بنجاح` };
      }

      if (actionKind === 'adjust_stock') {
        const prodId = p.productId;
        const prod = products.find((pr) => pr.id === prodId || pr.name.trim().toLowerCase() === (p.productName || '').trim().toLowerCase());
        if (!prod) return { success: false, message: 'لم يتم العثور على الصنف بالمخزون' };
        const newQty = Number(p.newQuantity);
        if (isNaN(newQty) || newQty < 0) return { success: false, message: 'كمية المخزون الجديدة غير صالحة' };
        const reason = String(p.reason || '').trim();
        if (!reason) return { success: false, message: 'يرجى ذكر سبب تعديل المخزون للتوثيق في سجل الرقابة' };
        const prevQty = prod.stockQuantity;
        addStockAdjustment(prod.id, newQty, reason);
        addAuditLog(
          'تعديل مخزون (المساعد الذكي)',
          `تعديل رصيد صنف «${prod.name}» من ${prevQty} إلى ${newQty} قطعة (السبب: ${reason})`,
          'inventory',
          prod.id,
          {
            source: 'ai_assistant',
            reason,
            beforeData: { stockQuantity: prevQty },
            afterData: { stockQuantity: newQty },
          }
        );
        return { success: true, message: `تم تعديل رصيد مخزون «${prod.name}» إلى ${newQty} قطعة بنجاح` };
      }

      if (actionKind === 'update_sale') {
        const inv = salesInvoices.find((s) => s.id === p.invoiceId || s.invoiceNumber === p.invoiceNumber);
        if (!inv) return { success: false, message: 'لم يتم العثور على فاتورة المبيعات المطلوب تعديلها' };
        const reason = String(p.editReason || p.reason || '').trim();
        if (!reason) return { success: false, message: 'سبب التعديل إلزامي لتعديل فاتورة المبيعات' };
        const beforeSnap = { total: inv.total, paidAmount: inv.paidAmount, remainingDebt: inv.remainingDebt };
        const updates: Partial<SaleInvoice> = {};
        if (p.total !== undefined) updates.total = Number(p.total);
        if (p.paidAmount !== undefined) updates.paidAmount = Number(p.paidAmount);
        if (p.remainingDebt !== undefined) updates.remainingDebt = Number(p.remainingDebt);
        if (p.discount !== undefined) updates.discount = Number(p.discount);
        if (Array.isArray(p.items)) updates.items = p.items;
        const res = updateSaleInvoice(inv.id, updates, reason);
        if (!res.success) return { success: false, message: res.error || 'فشل تعديل الفاتورة' };
        addAuditLog(
          'تعديل فاتورة مبيعات (المساعد الذكي)',
          `تعديل الفاتورة ${inv.invoiceNumber} — السبب: ${reason}`,
          'sales',
          inv.id,
          {
            source: 'ai_assistant',
            reason,
            beforeData: beforeSnap,
            afterData: {
              total: updates.total ?? inv.total,
              paidAmount: updates.paidAmount ?? inv.paidAmount,
              remainingDebt: updates.remainingDebt ?? inv.remainingDebt,
            },
          }
        );
        return { success: true, message: `تم تعديل الفاتورة ${inv.invoiceNumber} وتحديث الحسابات بنجاح` };
      }

      if (actionKind === 'update_expense') {
        const exp = expenses.find((e) => e.id === (p.expenseId || p.id));
        if (!exp) return { success: false, message: 'لم يتم العثور على المصروف المطلوب تعديله' };
        const reason = String(p.reason || '').trim();
        if (!reason) return { success: false, message: 'سبب التعديل إلزامي لتعديل المصروف' };
        const beforeSnap = { title: exp.title, amount: exp.amount, accountId: exp.accountId };
        const updates: Partial<Expense> = p.updates || {
          ...(p.title ? { title: p.title } : {}),
          ...(p.amount !== undefined ? { amount: Number(p.amount) } : {}),
          ...(p.category ? { category: p.category } : {}),
        };
        const res = updateExpense(exp.id, updates, reason);
        if (!res.success) return { success: false, message: res.error || 'فشل تعديل المصروف' };
        addAuditLog(
          'تعديل مصروف (المساعد الذكي)',
          `تعديل المصروف «${exp.title}» — السبب: ${reason}`,
          'adjustment',
          exp.id,
          {
            source: 'ai_assistant',
            reason,
            beforeData: beforeSnap,
            afterData: updates as Record<string, any>,
          }
        );
        return { success: true, message: `تم تعديل المصروف «${updates.title || exp.title}» بنجاح` };
      }

      if (actionKind === 'return_sale') {
        const invId = p.invoiceId;
        const inv = salesInvoices.find((s) => s.id === invId || s.invoiceNumber === p.invoiceNumber);
        if (!inv) return { success: false, message: 'لم يتم العثور على الفاتورة المراد إرجاعها' };
        if (inv.isReturned) return { success: false, message: 'هذه الفاتورة تم إرجاعها بالفعل مسبقاً' };
        const reason = String(p.reason || 'مرتجع عبر المساعد الذكي').trim();
        returnSale(inv.id, reason);
        addAuditLog(
          'مرتجع مبيعات (المساعد الذكي)',
          `تسجيل مرتجع كامل للفاتورة ${inv.invoiceNumber} بمبلغ ${inv.total} ج.م`,
          'sales',
          inv.id,
          {
            source: 'ai_assistant',
            reason,
            beforeData: { isReturned: false, total: inv.total },
            afterData: { isReturned: true, refundedTotal: inv.total },
          }
        );
        return { success: true, message: `تم تسجيل مرتجع الفاتورة رقم ${inv.invoiceNumber} واسترداد المبلغ بنجاح` };
      }

      if (actionKind === 'cancel_transaction') {
        const targetType = p.targetType || 'expense';
        const targetId = p.targetId || p.id;
        const reason = String(p.reason || 'إلغاء عبر المساعد الذكي').trim();
        if (targetType === 'expense') {
          const exp = expenses.find((e) => e.id === targetId);
          const res = cancelExpense(targetId, reason);
          if (!res.success) return { success: false, message: res.error || 'فشل إلغاء المصروف' };
          addAuditLog(
            'إلغاء مصروف (المساعد الذكي)',
            `إلغاء المصروف ${exp?.title || targetId} (السبب: ${reason})`,
            'adjustment',
            targetId,
            {
              source: 'ai_assistant',
              reason,
              beforeData: exp ? { status: exp.status || 'active', amount: exp.amount } : undefined,
              afterData: { status: 'cancelled' },
            }
          );
          return { success: true, message: 'تم إلغاء المصروف ورد المبلغ للحساب بنجاح' };
        }
        if (targetType === 'wallet_tx' || targetType === 'transaction') {
          const tx = transactions.find((t) => t.id === targetId);
          const res = rollbackWalletTransaction(targetId, reason);
          if (!res.success) return { success: false, message: res.error || 'فشل إلغاء العملية' };
          addAuditLog(
            'إلغاء معاملة مالية (المساعد الذكي)',
            `إلغاء المعاملة ${targetId} (السبب: ${reason})`,
            'adjustment',
            targetId,
            {
              source: 'ai_assistant',
              reason,
              beforeData: tx ? { status: tx.status || 'completed', amount: tx.amount } : undefined,
              afterData: { status: 'cancelled' },
            }
          );
          return { success: true, message: 'تم إلغاء المعاملة وعكس أثرها المالي بنجاح' };
        }
        return { success: false, message: 'نوع العملية غير مدعوم للإلغاء المباشر' };
      }

      return { success: false, message: `نوع العملية غير معروف: ${actionKind}` };
    } catch (err: any) {
      console.error('Error executing AI action:', err);
      return { success: false, message: `فشل التنفيذ: ${err.message || 'خطأ غير معروف'}` };
    }
  };

  // 9. سداد دين مورد
  const paySupplierDebt = (supplierId: string, amount: number, accountId: string, notes?: string) => {
    const amt = Number(amount);
    const now = new Date().toISOString();
    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) return;

    setSuppliers((prev) => {
      const updated = prev.map((s) => (s.id === supplierId ? { ...s, balanceDue: Math.max(0, s.balanceDue - amt) } : s));
      const targetSup = updated.find((s) => s.id === supplierId);
      if (targetSup) firebaseDb.saveSupplier(targetSup).catch(console.warn);
      return updated;
    });

    setAccounts((prev) => {
      const updated = prev.map((acc) => (acc.id === accountId ? { ...acc, balance: acc.balance - amt } : acc));
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: 'debt_payment',
      accountId,
      amount: amt,
      supplierId,
      supplierName: sup.name,
      notes: notes || `سداد دفعة حساب للمورد: ${sup.name}`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog('سداد مورد', `سداد ${amt} ج.م للمورد ${sup.name}`, 'purchases', tx.id);
  };

  // 10. تحصيل دين عميل
  const collectCustomerDebt = (customerId: string, amount: number, accountId: string, notes?: string) => {
    const amt = Number(amount);
    const now = new Date().toISOString();
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;

    setCustomers((prev) => {
      const updated = prev.map((c) => (c.id === customerId ? { ...c, balanceDebt: Math.max(0, c.balanceDebt - amt) } : c));
      const targetCust = updated.find((c) => c.id === customerId);
      if (targetCust) firebaseDb.saveCustomer(targetCust).catch(console.warn);
      return updated;
    });

    setAccounts((prev) => {
      const updated = prev.map((acc) => (acc.id === accountId ? { ...acc, balance: acc.balance + amt } : acc));
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: now,
      type: 'debt_payment',
      accountId,
      amount: amt,
      customerId,
      customerName: cust.name,
      notes: notes || `تحصيل دفعة مديونية من العميل: ${cust.name}`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog('تحصيل دين عميل', `تحصيل ${amt} ج.م من العميل ${cust.name}`, 'sales', tx.id);
  };

  const addManualCustomerDebt = (
    customerId: string,
    amount: number,
    reason: string,
    category?: DebtCategory,
    customDescription?: string
  ): { success: boolean; error?: string } => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return { success: false, error: 'يرجى إدخال مبلغ صحيح أكبر من الصفر' };
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return { success: false, error: 'العميل غير موجود' };

    const now = new Date().toISOString();
    setCustomers((prev) => {
      const updated = prev.map((c) =>
        c.id === customerId ? { ...c, balanceDebt: (c.balanceDebt || 0) + amt } : c
      );
      const target = updated.find((c) => c.id === customerId);
      if (target) firebaseDb.saveCustomer(target).catch(console.warn);
      return updated;
    });

    const finalDescription = (category === 'other' && customDescription?.trim())
      ? customDescription.trim()
      : (reason?.trim() || (category === 'other' ? 'أخرى / وصف مخصص' : 'تسجيل مديونية يدوية'));

    const tx: Transaction = {
      id: 'tx_debt_' + Date.now(),
      date: now,
      type: 'adjustment',
      accountId: 'acc_cash',
      amount: amt,
      customerId,
      customerName: cust.name,
      notes: `سند قيد مديونية: ${finalDescription}`,
      debtCategory: category,
      customDebtDescription: category === 'other' ? customDescription?.trim() : undefined,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'تسجيل مديونية يدوية',
      `تسجيل سند مدين بقيمة ${amt} ج.م للعميل «${cust.name}» - البيان: ${finalDescription}`,
      'customers',
      tx.id
    );

    return { success: true };
  };

  // 11. نظام الصيانة الجديد الموحد
  const createMaintenanceOrder = (input: CreateMaintenanceInput): MaintenanceOrder => {
    const res = createMaintenanceOrderState(input, {
      accounts,
      suppliers,
      customers,
      maintenanceOrders,
      currentUser,
    });

    if (res.accounts !== accounts) {
      setAccounts(res.accounts);
      firebaseDb.saveAccounts(res.accounts).catch(console.warn);
    }
    if (res.suppliers !== suppliers) {
      setSuppliers(res.suppliers);
      res.suppliers.forEach((s) => {
        if (s.id === res.newOrder.supplierId || s.id === res.createdSupplier?.id) {
          firebaseDb.saveSupplier(s).catch(console.warn);
          cloudAutoSync.enqueueOperation('suppliers', res.createdSupplier?.id === s.id ? 'insert' : 'update', s.id, s);
        }
      });
    }
    if (res.newTransactions.length > 0) {
      setTransactions((prev) => [...res.newTransactions, ...prev]);
      res.newTransactions.forEach((tx) => {
        firebaseDb.saveTransaction(tx).catch(console.warn);
        cloudAutoSync.enqueueOperation('transactions', 'insert', tx.id, tx);
      });
    }

    setMaintenanceOrders((prev) => [res.newOrder, ...prev]);
    firebaseDb.saveMaintenanceOrder(res.newOrder).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'insert', res.newOrder.id, res.newOrder);

    res.auditLogs.forEach((log) => addAuditLog(log.action, log.details, log.category, log.targetId));
    return res.newOrder;
  };

  const updateMaintenanceStatus = (orderId: string, status: MaintenanceStatus, note?: string) => {
    const order = maintenanceOrders.find((o) => o.id === orderId);
    if (!order || order.status === 'cancelled') return;
    const now = new Date().toISOString();
    const res = updateMaintenanceOrderState(
      orderId,
      { status },
      { accounts, suppliers, customers, maintenanceOrders, currentUser, now }
    );
    if (!res.updatedOrder) return;

    const finalOrder = note
      ? {
          ...res.updatedOrder,
          statusHistory: res.updatedOrder.statusHistory.map((h, idx, arr) =>
            idx === arr.length - 1 ? { ...h, note } : h
          ),
        }
      : res.updatedOrder;

    setMaintenanceOrders((prev) => prev.map((o) => (o.id === orderId ? finalOrder : o)));
    firebaseDb.saveMaintenanceOrder(finalOrder).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'update', finalOrder.id, finalOrder);
    res.auditLogs.forEach((log) => addAuditLog(log.action, log.details, log.category, log.targetId));
  };

  const updateMaintenanceOrder = (orderId: string, updates: Partial<MaintenanceOrder>) => {
    const res = updateMaintenanceOrderState(orderId, updates, {
      accounts,
      suppliers,
      customers,
      maintenanceOrders,
      currentUser,
    });
    if (!res.updatedOrder) return;

    setMaintenanceOrders(res.maintenanceOrders);
    firebaseDb.saveMaintenanceOrder(res.updatedOrder).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'update', res.updatedOrder.id, res.updatedOrder);

    if (res.suppliers !== suppliers) {
      setSuppliers(res.suppliers);
      res.suppliers.forEach((s) => {
        const old = suppliers.find((x) => x.id === s.id);
        if (!old || old.balanceDue !== s.balanceDue) {
          firebaseDb.saveSupplier(s).catch(console.warn);
          cloudAutoSync.enqueueOperation('suppliers', !old ? 'insert' : 'update', s.id, s);
        }
      });
    }

    res.auditLogs.forEach((log) => addAuditLog(log.action, log.details, log.category, log.targetId));
  };

  const recordMaintenanceCustomerPayment = (
    orderId: string,
    payment: {
      amount: number;
      accountId: string;
      paymentKind?: 'deposit' | 'partial' | 'full';
      notes?: string;
      markAsDelivered?: boolean;
      recordRemainingAsDebt?: boolean;
      customerId?: string;
    }
  ) => {
    const res = applyMaintenanceCustomerPayment(orderId, payment, {
      accounts,
      suppliers,
      customers,
      maintenanceOrders,
      currentUser,
    });
    if (!res.updatedOrder) return;

    if (res.accounts !== accounts) {
      setAccounts(res.accounts);
      firebaseDb.saveAccounts(res.accounts).catch(console.warn);
    }
    if (res.customers !== customers) {
      setCustomers(res.customers);
      const targetCustId = res.updatedOrder.customerId || res.createdCustomer?.id;
      const targetCust = res.customers.find((c) => c.id === targetCustId);
      if (targetCust) {
        firebaseDb.saveCustomer(targetCust).catch(console.warn);
        cloudAutoSync.enqueueOperation('customers', res.createdCustomer ? 'insert' : 'update', targetCust.id, targetCust);
      }
    }
    if (res.newTransactions.length > 0) {
      setTransactions((prev) => [...res.newTransactions, ...prev]);
      res.newTransactions.forEach((tx) => {
        firebaseDb.saveTransaction(tx).catch(console.warn);
        cloudAutoSync.enqueueOperation('transactions', 'insert', tx.id, tx);
      });
    }

    setMaintenanceOrders(res.maintenanceOrders);
    firebaseDb.saveMaintenanceOrder(res.updatedOrder).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'update', res.updatedOrder.id, res.updatedOrder);
    res.auditLogs.forEach((log) => addAuditLog(log.action, log.details, log.category, log.targetId));
  };

  const recordMaintenanceSupplierPayment = (
    orderId: string,
    payment: {
      amount: number;
      accountId: string;
      supplierId?: string;
      supplierName?: string;
      notes?: string;
    }
  ) => {
    const res = applyMaintenanceSupplierPayment(orderId, payment, {
      accounts,
      suppliers,
      customers,
      maintenanceOrders,
      currentUser,
    });
    if (!res.updatedOrder) return;

    setAccounts(res.accounts);
    firebaseDb.saveAccounts(res.accounts).catch(console.warn);

    if (res.suppliers !== suppliers) {
      setSuppliers(res.suppliers);
      const targetSup = res.suppliers.find((s) => s.id === res.updatedOrder?.supplierId);
      if (targetSup) {
        firebaseDb.saveSupplier(targetSup).catch(console.warn);
        cloudAutoSync.enqueueOperation('suppliers', res.createdSupplier ? 'insert' : 'update', targetSup.id, targetSup);
      }
    }

    if (res.newTransactions.length > 0) {
      setTransactions((prev) => [...res.newTransactions, ...prev]);
      res.newTransactions.forEach((tx) => {
        firebaseDb.saveTransaction(tx).catch(console.warn);
        cloudAutoSync.enqueueOperation('transactions', 'insert', tx.id, tx);
      });
    }

    setMaintenanceOrders(res.maintenanceOrders);
    firebaseDb.saveMaintenanceOrder(res.updatedOrder).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'update', res.updatedOrder.id, res.updatedOrder);
    res.auditLogs.forEach((log) => addAuditLog(log.action, log.details, log.category, log.targetId));
  };

  const cancelMaintenanceOrder = (
    orderId: string,
    input: CancelMaintenanceInput
  ): { success: boolean; error?: string } => {
    const res = cancelMaintenanceOrderState(orderId, input, {
      accounts,
      suppliers,
      customers,
      maintenanceOrders,
      currentUser,
    });
    if (!res.success || !res.updatedOrder) {
      return { success: false, error: res.error || 'تعذر إلغاء أمر الصيانة' };
    }

    if (res.accounts !== accounts) {
      setAccounts(res.accounts);
      firebaseDb.saveAccounts(res.accounts).catch(console.warn);
    }
    if (res.suppliers !== suppliers) {
      setSuppliers(res.suppliers);
      const targetSup = res.suppliers.find((s) => s.id === res.updatedOrder?.supplierId);
      if (targetSup) {
        firebaseDb.saveSupplier(targetSup).catch(console.warn);
        cloudAutoSync.enqueueOperation('suppliers', 'update', targetSup.id, targetSup);
      }
    }
    if (res.newTransactions.length > 0) {
      setTransactions((prev) => [...res.newTransactions, ...prev]);
      res.newTransactions.forEach((tx) => {
        firebaseDb.saveTransaction(tx).catch(console.warn);
        cloudAutoSync.enqueueOperation('transactions', 'insert', tx.id, tx);
      });
    }
    if (res.newExpenses.length > 0) {
      setExpenses((prev) => [...res.newExpenses, ...prev]);
      res.newExpenses.forEach((exp) => {
        firebaseDb.saveExpense(exp).catch(console.warn);
        cloudAutoSync.enqueueOperation('expenses', 'insert', exp.id, exp);
      });
    }

    setMaintenanceOrders(res.maintenanceOrders);
    firebaseDb.saveMaintenanceOrder(res.updatedOrder).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'update', res.updatedOrder.id, res.updatedOrder);
    res.auditLogs.forEach((log) => addAuditLog(log.action, log.details, log.category, log.targetId));

    return { success: true };
  };

  // حذف أمر صيانة فقط لو لم يمس أي حركة مالية
  const deleteMaintenanceOrder = (orderId: string): { success: boolean; error?: string } => {
    const order = maintenanceOrders.find((o) => o.id === orderId);
    if (!order) {
      return { success: false, error: 'أمر الصيانة غير موجود بالسجلات' };
    }

    const hasFinancialTx = transactions.some(
      (t) => t.orderId === order.orderNumber && t.status !== 'cancelled' && !t.isRolledBack
    );
    const hasMoney =
      Number(order.paidAmount || 0) > 0 ||
      Number(order.supplierPaidAmount || 0) > 0 ||
      Number(order.cost || 0) > 0;

    if (hasMoney || hasFinancialTx) {
      return {
        success: false,
        error: 'لا يمكن حذف عملية لها حركات مالية أو تكلفة مسجلة. استخدم "إلغاء الاستلام" بدلاً من الحذف.',
      };
    }

    setMaintenanceOrders((prev) => prev.filter((o) => o.id !== orderId));
    firebaseDb.deleteMaintenanceOrder(orderId).catch(console.warn);
    cloudAutoSync.enqueueOperation('maintenance_orders', 'delete', orderId, null);

    addAuditLog('حذف أمر صيانة', `تم حذف أمر الصيانة رقم ${order.orderNumber} للعميل ${order.customerName}`, 'maintenance', orderId);
    return { success: true };
  };

  // 13. المصروفات
  const addExpense = (expenseData: Omit<Expense, 'id' | 'userId' | 'userName' | 'date'> & { date?: string }) => {
    const now = new Date().toISOString();
    const effectiveDate = expenseData.date
      ? (expenseData.date.includes('T') ? expenseData.date : new Date(expenseData.date + 'T12:00:00').toISOString())
      : now;
    const amt = Number(expenseData.amount);

    // ربط المصروف بالتصنيف وطبيعته المحاسبية
    const matchedCategory = expenseCategories.find(
      (c) => c.id === expenseData.category || c.code === expenseData.category || c.name === expenseData.category
    );
    const categoryName = expenseData.categoryName || matchedCategory?.name || expenseData.category;
    const accountingType: ExpenseAccountingType = expenseData.accountingType || matchedCategory?.accountingType || 'operating';

    setAccounts((prev) => {
      const updated = prev.map((acc) => (acc.id === expenseData.accountId ? { ...acc, balance: acc.balance - amt } : acc));
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const newExpense: Expense = {
      ...expenseData,
      id: 'exp_' + Date.now(),
      category: matchedCategory?.id || expenseData.category,
      categoryName,
      accountingType,
      amount: amt,
      date: effectiveDate,
      userId: currentUser.id,
      userName: currentUser.name,
    };

    setExpenses((prev) => [newExpense, ...prev]);
    firebaseDb.saveExpense(newExpense).catch(console.warn);

    const tx: Transaction = {
      id: 'tx_' + Date.now(),
      date: effectiveDate,
      type: 'expense',
      accountId: expenseData.accountId,
      amount: amt,
      notes: `مصروف: ${expenseData.title} (${categoryName})${accountingType !== 'operating' ? ` [${accountingType === 'asset' ? 'أصل رأسمالي' : accountingType === 'deposit_security' ? 'تأمين' : accountingType === 'loan_repayment' ? 'سداد التزام' : 'مسحوبات شخصية'}]` : ''}`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog('تسجيل مصروف', `مصروف ${expenseData.title} بقيمة ${amt} ج.م [تصنيف: ${categoryName}]`, 'system', newExpense.id);
  };

  const updateExpense = (id: string, updates: Partial<Expense>, reason?: string): { success: boolean; error?: string } => {
    const oldExp = expenses.find((e) => e.id === id);
    if (!oldExp) return { success: false, error: 'المصروف غير موجود' };
    if (oldExp.status === 'cancelled') return { success: false, error: 'لا يمكن تعديل مصروف ملغى مسبقاً' };

    const oldAmt = Number(oldExp.amount);
    const newAmt = updates.amount !== undefined ? Number(updates.amount) : oldAmt;
    const oldAccountId = oldExp.accountId;
    const newAccountId = updates.accountId || oldAccountId;

    // تصحيح الأرصدة المالية تلقائياً عند تغيير المبلغ أو الحساب المسدد منه
    if (oldAccountId !== newAccountId || oldAmt !== newAmt) {
      setAccounts((prev) => {
        const updated = prev.map((acc) => {
          let bal = acc.balance;
          if (acc.id === oldAccountId) {
            bal += oldAmt; // رد المبلغ القديم
          }
          if (acc.id === newAccountId) {
            bal -= newAmt; // خصم المبلغ الجديد
          }
          return { ...acc, balance: bal };
        });
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    // مطابقة اسم وتصنيف المصروف عند تغييره
    let catName = updates.categoryName || oldExp.categoryName;
    let accType = updates.accountingType || oldExp.accountingType;
    if (updates.category && updates.category !== oldExp.category) {
      const matched = expenseCategories.find(
        (c) => c.id === updates.category || c.code === updates.category || c.name === updates.category
      );
      if (matched) {
        catName = matched.name;
        accType = matched.accountingType;
      }
    }

    const editLog = {
      timestamp: new Date().toISOString(),
      userId: currentUser.id,
      userName: currentUser.name,
      reason: reason || 'تعديل بيانات المصروف وتصحيح القيود',
      oldAmount: oldAmt,
      newAmount: newAmt,
      oldAccountId,
      newAccountId,
      oldTitle: oldExp.title,
      newTitle: updates.title || oldExp.title,
    };

    const updatedExpense: Expense = {
      ...oldExp,
      ...updates,
      amount: newAmt,
      accountId: newAccountId,
      categoryName: catName,
      accountingType: accType,
      editHistory: [editLog, ...(oldExp.editHistory || [])],
    };

    setExpenses((prev) => {
      const updated = prev.map((e) => (e.id === id ? updatedExpense : e));
      firebaseDb.saveExpense(updatedExpense).catch(console.warn);
      return updated;
    });

    addAuditLog(
      'تعديل مصروف',
      `تعديل مصروف ${oldExp.title} (المبلغ: من ${oldAmt} إلى ${newAmt} ج.م - الحساب: ${newAccountId}) - السبب: ${reason || 'تصحيح بيانات'}`,
      'system',
      id
    );

    return { success: true };
  };

  const cancelExpense = (id: string, reason: string): { success: boolean; error?: string } => {
    const exp = expenses.find((e) => e.id === id);
    if (!exp) return { success: false, error: 'المصروف غير موجود' };
    if (exp.status === 'cancelled') return { success: false, error: 'المصروف ملغى بالفعل' };

    const amt = Number(exp.amount);
    const now = new Date().toISOString();

    // رد المبلغ كاملاً إلى الخزنة أو المحفظة التي دُفع منها المصروف
    setAccounts((prev) => {
      const updated = prev.map((acc) => (acc.id === exp.accountId ? { ...acc, balance: acc.balance + amt } : acc));
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const cancelledExpense: Expense = {
      ...exp,
      status: 'cancelled',
      cancelledAt: now,
      cancelledBy: currentUser.name,
      cancelReason: reason || 'إلغاء المصروف وتصحيح رصيد الخزنة',
    };

    setExpenses((prev) => {
      const updated = prev.map((e) => (e.id === id ? cancelledExpense : e));
      firebaseDb.saveExpense(cancelledExpense).catch(console.warn);
      return updated;
    });

    // تسجيل قيد استرداد
    const refundTx: Transaction = {
      id: 'tx_refund_' + Date.now(),
      date: now,
      type: 'personal_deposit',
      accountId: exp.accountId,
      amount: amt,
      notes: `استرداد إلغاء مصروف: ${exp.title} (السبب: ${reason || 'تصحيح رصيد'})`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [refundTx, ...prev]);
    firebaseDb.saveTransaction(refundTx).catch(console.warn);

    addAuditLog(
      'إلغاء مصروف',
      `تم إلغاء المصروف ${exp.title} ورد مبلغ ${amt} ج.م إلى الحساب (${exp.accountId}) - السبب: ${reason || 'إلغاء وتصحيح'}`,
      'system',
      id
    );

    return { success: true };
  };

  const deleteExpense = (id: string, reason?: string): { success: boolean; error?: string } => {
    const exp = expenses.find((e) => e.id === id);
    if (!exp) return { success: false, error: 'المصروف غير موجود' };

    // إذا كان المصروف نشطاً ولم يُلغَ مسبقاً، نرد المبلغ أولاً للخزنة لتصحيح الرصيد
    if (exp.status !== 'cancelled') {
      const amt = Number(exp.amount);
      setAccounts((prev) => {
        const updated = prev.map((acc) => (acc.id === exp.accountId ? { ...acc, balance: acc.balance + amt } : acc));
        firebaseDb.saveAccounts(updated).catch(console.warn);
        return updated;
      });
    }

    setExpenses((prev) => prev.filter((e) => e.id !== id));
    firebaseDb.deleteExpense(id).catch(console.warn);

    addAuditLog(
      'حذف سجل مصروف',
      `تم حذف المصروف ${exp.title} بقيمة ${exp.amount} ج.م - السبب: ${reason || 'حذف بناءً على طلب المستخدم'}`,
      'system',
      id
    );

    return { success: true };
  };

  // 14. إغلاق اليومية
  const performDailyClosing = (reconciliations: DailyShiftClosing['accountsReconciliation'], notes?: string) => {
    const now = new Date().toISOString();

    const totalSales = salesInvoices.reduce((sum, inv) => sum + inv.total, 0);
    const totalPurchases = purchaseInvoices.reduce((sum, inv) => sum + inv.total, 0);
    const totalExpenses = expenses.filter((e) => e.status !== 'cancelled').reduce((sum, exp) => sum + exp.amount, 0);
    // الفصل محاسبياً: المصروفات التشغيلية فقط (غير الملغاة وغير الخاصة بما قبل الافتتاح) هي التي تخصم من صافي أرباح المحل
    const totalOperatingExpenses = expenses
      .filter((exp) => (!exp.accountingType || exp.accountingType === 'operating') && exp.status !== 'cancelled' && !exp.isPreOpening)
      .reduce((sum, exp) => sum + exp.amount, 0);
    const totalCommissions = transactions
      .filter((t) => t.commission && t.commission > 0)
      .reduce((sum, t) => sum + (t.commission || 0), 0);
    const totalMaintenanceProfit = maintenanceOrders.reduce((sum, m) => sum + m.profit, 0);

    const salesProfit = salesInvoices.reduce((sum, inv) => sum + inv.profit, 0);
    const netProfit = salesProfit + totalCommissions + totalMaintenanceProfit - totalOperatingExpenses;

    const closing: DailyShiftClosing = {
      id: 'closing_' + Date.now(),
      shiftNumber: dailyClosings.length + 1,
      date: now.split('T')[0],
      openedAt: now,
      closedAt: now,
      openedBy: currentUser.name,
      closedBy: currentUser.name,
      status: 'closed',
      accountsReconciliation: reconciliations,
      totalSales,
      totalPurchases,
      totalExpenses,
      totalCommissions,
      totalMaintenanceProfit,
      netProfit,
      notes,
    };

    setDailyClosings((prev) => [closing, ...prev]);
    firebaseDb.saveDailyClosing(closing).catch(console.warn);
    addAuditLog('إغلاق اليومية', `تم إغلاق الوردية رقم ${closing.shiftNumber} بنجاح وتسجيل الفروقات`, 'closing', closing.id);
  };

  const reopenShift = (closingId: string) => {
    setDailyClosings((prev) => {
      const updated = prev.map((c) => (c.id === closingId ? { ...c, status: 'open' as const } : c));
      const targetClosing = updated.find((c) => c.id === closingId);
      if (targetClosing) firebaseDb.saveDailyClosing(targetClosing).catch(console.warn);
      return updated;
    });
    addAuditLog('إعادة فتح اليومية', `تم إعادة فتح اليومية ${closingId} بصلاحية المدير`, 'closing', closingId);
  };

  // 15. إدارة المنتجات والمخزون
  const addProduct = (prodData: Omit<Product, 'id'>): Product => {
    const newProd: Product = {
      ...prodData,
      id: 'prod_' + Date.now(),
    };
    setProducts((prev) => [newProd, ...prev]);
    firebaseDb.saveProduct(newProd).catch(console.warn);
    addAuditLog('إضافة صنف مخزون', `إضافة ${prodData.name} بسعر بيع ${prodData.sellingPrice} ج.م`, 'system', newProd.id);
    return newProd;
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    setProducts((prev) => {
      const updated = prev.map((p) => (p.id === id ? { ...p, ...updates } : p));
      const targetProd = updated.find((p) => p.id === id);
      if (targetProd) firebaseDb.saveProduct(targetProd).catch(console.warn);
      return updated;
    });
    addAuditLog('تعديل صنف', `تعديل بيانات الصنف ${id}`, 'system', id);
  };

  const archiveProduct = (id: string) => {
    const prod = products.find((p) => p.id === id);
    if (!prod) return { success: false, message: 'الصنف غير موجود' };
    const updated = { ...prod, isArchived: true, archivedAt: new Date().toISOString() };
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    firebaseDb.saveProduct(updated).catch(console.warn);
    addAuditLog('أرشفة صنف مخزون', `تمت أرشفة وإخفاء الصنف «${prod.name}» مع الحفاظ على الفواتير القديمة`, 'inventory', id);
    return { success: true, message: `تمت أرشفة الصنف «${prod.name}» بنجاح.` };
  };

  const unarchiveProduct = (id: string) => {
    const prod = products.find((p) => p.id === id);
    if (!prod) return { success: false, message: 'الصنف غير موجود' };
    const updated = { ...prod, isArchived: false, archivedAt: undefined };
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    firebaseDb.saveProduct(updated).catch(console.warn);
    addAuditLog('إلغاء أرشفة صنف مخزون', `تمت استعادة وتفعيل الصنف «${prod.name}»`, 'inventory', id);
    return { success: true, message: `تمت استعادة الصنف «${prod.name}» للمخزون النشط.` };
  };

  const deleteProductSafely = (id: string) => {
    const prod = products.find((p) => p.id === id);
    if (!prod) return { success: false, error: 'الصنف غير موجود' };

    const usedInSales = salesInvoices.some((inv) => inv.items.some((i) => i.productId === id));
    const usedInPurchases = purchaseInvoices.some((inv) => inv.items.some((i) => i.productId === id));

    if (usedInSales || usedInPurchases) {
      return {
        success: false,
        error: `لا يمكن الحذف النهائي للصنف «${prod.name}» لوجود فواتير بيع أو شراء سابقة مسجلة به. استخدم زر «أرشفة الصنف» لإخفائه بأمان دون إفساد الحسابات.`,
      };
    }

    setProducts((prev) => prev.filter((p) => p.id !== id));
    firebaseDb.deleteProduct(id).catch(console.warn);
    addAuditLog('حذف صنف نهائياً', `تم حذف الصنف «${prod.name}» لعدم وجود فواتير تاريخية له`, 'inventory', id);
    return { success: true };
  };

  const addStockAdjustment = (productId: string, newQuantity: number, reason: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const diff = newQuantity - prod.stockQuantity;

    setProducts((prev) => {
      const updated = prev.map((p) => (p.id === productId ? { ...p, stockQuantity: newQuantity } : p));
      const targetProd = updated.find((p) => p.id === productId);
      if (targetProd) firebaseDb.saveProduct(targetProd).catch(console.warn);
      return updated;
    });
    addAuditLog('تسوية جرد مخزون', `تسوية كمية ${prod.name} من ${prod.stockQuantity} إلى ${newQuantity} (فرق: ${diff}) - السبب: ${reason}`, 'adjustment', productId);
  };

  // 15.ب. إدارة التصنيفات الرئيسية
  const addCategory = (name: string, code?: string): CategoryItem => {
    const trimmedName = name.trim();
    const catCode = code ? code.trim().toLowerCase() : 'cat_' + Date.now().toString(36);
    const existing = categories.find((c) => c.name.toLowerCase() === trimmedName.toLowerCase() || c.code === catCode);
    if (existing) return existing;

    const newCat: CategoryItem = {
      id: 'cat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
      name: trimmedName,
      code: catCode,
      isCustom: true,
      color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
      createdAt: new Date().toISOString(),
    };

    setCategories((prev) => {
      const updated = [...prev, newCat];
      firebaseDb.saveCategory(newCat).catch(console.warn);
      return updated;
    });

    addAuditLog('إضافة تصنيف منتجات', `إضافة تصنيف رئيسي جديد للمخزون: ${trimmedName}`, 'system', newCat.id);
    return newCat;
  };

  const updateCategory = (id: string, updates: Partial<CategoryItem>) => {
    setCategories((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, ...updates } : c));
      const target = updated.find((c) => c.id === id);
      if (target) firebaseDb.saveCategory(target).catch(console.warn);
      return updated;
    });
    addAuditLog('تعديل تصنيف منتجات', `تعديل بيانات التصنيف: ${id}`, 'system', id);
  };

  const deleteCategory = (id: string): boolean => {
    const target = categories.find((c) => c.id === id);
    if (!target) return false;

    // إعادة تعيين الأصناف المرتبطة بالتصنيف المحذوف إلى أخرى
    setProducts((prev) => {
      const hasMatched = prev.some((p) => p.category === target.code || p.category === target.name);
      if (!hasMatched) return prev;
      const remapped = prev.map((p) => (p.category === target.code || p.category === target.name ? { ...p, category: 'other' } : p));
      firebaseDb.saveProducts(remapped).catch(console.warn);
      return remapped;
    });

    setCategories((prev) => prev.filter((c) => c.id !== id));
    firebaseDb.deleteCategory(id).catch(console.warn);
    addAuditLog('حذف تصنيف منتجات', `حذف التصنيف: ${target.name}`, 'system', id);
    return true;
  };

  // 15.ج. إدارة تصنيفات وأنواع المصروفات (مفصولة محاسبياً ومحفوظة سحابياً)
  const addExpenseCategory = (data: { name: string; accountingType?: ExpenseAccountingType; code?: string }): { success: boolean; category?: ExpenseCategoryItem; error?: string } => {
    const trimmedName = data.name.trim();
    if (!trimmedName) {
      return { success: false, error: 'يرجى كتابة اسم نوع المصروف' };
    }

    const isDuplicate = expenseCategories.some(
      (c) => c.name.trim().toLowerCase() === trimmedName.toLowerCase() && !c.isArchived
    );
    if (isDuplicate) {
      return { success: false, error: `نوع المصروف «${trimmedName}» مسجل بالفعل.` };
    }

    const catCode = data.code ? data.code.trim().toLowerCase() : 'exp_cat_' + Date.now().toString(36);
    const newCategory: ExpenseCategoryItem = {
      id: 'exp_cat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      name: trimmedName,
      code: catCode,
      accountingType: data.accountingType || 'operating',
      isActive: true,
      isArchived: false,
      isSystem: false,
      createdAt: new Date().toISOString(),
    };

    setExpenseCategories((prev) => {
      const updated = [...prev, newCategory];
      firebaseDb.saveExpenseCategory(newCategory).catch(console.warn);
      return updated;
    });

    addAuditLog('إضافة نوع مصروف', `تم إنشاء تصنيف مصروف جديد: ${trimmedName} (${newCategory.accountingType})`, 'system', newCategory.id);
    return { success: true, category: newCategory };
  };

  const updateExpenseCategory = (id: string, updates: Partial<ExpenseCategoryItem>): { success: boolean; error?: string } => {
    const target = expenseCategories.find((c) => c.id === id);
    if (!target) return { success: false, error: 'التصنيف غير موجود' };

    if (updates.name && updates.name.trim()) {
      const newName = updates.name.trim();
      const duplicate = expenseCategories.some(
        (c) => c.id !== id && c.name.trim().toLowerCase() === newName.toLowerCase() && !c.isArchived
      );
      if (duplicate) {
        return { success: false, error: `يوجد نوع مصروف آخر بنفس الاسم «${newName}»` };
      }
    }

    setExpenseCategories((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, ...updates } : c));
      const targetItem = updated.find((c) => c.id === id);
      if (targetItem) firebaseDb.saveExpenseCategory(targetItem).catch(console.warn);
      return updated;
    });

    // ملاحظة مهمة: تعديل اسم التصنيف لا يغير أرصدة الخزنة أو المحافظ أو مبالغ المصروفات السابقة
    if (updates.name) {
      setExpenses((prev) => {
        const hasMatched = prev.some((e) => e.category === id || e.category === target.code || e.category === target.name);
        if (!hasMatched) return prev;
        const remapped = prev.map((e) => {
          if (e.category === id || e.category === target.code || e.category === target.name) {
            return { ...e, categoryName: updates.name };
          }
          return e;
        });
        return remapped;
      });
    }

    addAuditLog('تعديل نوع مصروف', `تعديل تصنيف المصروف: ${updates.name || target.name}`, 'system', id);
    return { success: true };
  };

  const toggleExpenseCategoryStatus = (id: string): { success: boolean; error?: string } => {
    const target = expenseCategories.find((c) => c.id === id);
    if (!target) return { success: false, error: 'التصنيف غير موجود' };

    const newActiveState = !target.isActive;
    setExpenseCategories((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, isActive: newActiveState } : c));
      const item = updated.find((c) => c.id === id);
      if (item) firebaseDb.saveExpenseCategory(item).catch(console.warn);
      return updated;
    });

    addAuditLog('تغيير حالة نوع مصروف', `${newActiveState ? 'تفعيل' : 'إيقاف'} نوع المصروف: ${target.name}`, 'system', id);
    return { success: true };
  };

  const deleteExpenseCategory = (id: string): { success: boolean; archived?: boolean; message: string } => {
    const target = expenseCategories.find((c) => c.id === id);
    if (!target) return { success: false, message: 'التصنيف غير موجود' };

    // فحص ما إذا كان مرتبطاً بمصروفات مسجلة سابقاً
    const isLinkedToExpenses = expenses.some(
      (e) => e.category === id || e.category === target.code || e.category === target.name
    );

    if (isLinkedToExpenses) {
      // تتم الأرشفة بدلاً من الحذف للحفاظ على دقة السجلات التاريخية
      setExpenseCategories((prev) => {
        const updated = prev.map((c) => (c.id === id ? { ...c, isArchived: true, isActive: false } : c));
        const item = updated.find((c) => c.id === id);
        if (item) firebaseDb.saveExpenseCategory(item).catch(console.warn);
        return updated;
      });

      addAuditLog('أرشفة نوع مصروف', `أرشفة تصنيف المصروف «${target.name}» لارتباطه بمصروفات سابقة`, 'system', id);
      return {
        success: true,
        archived: true,
        message: `تمت أرشفة نوع المصروف «${target.name}» بنجاح والاحتفاظ بجميع سجلاته ومصروفاته السابقة دون أي تغيير.`,
      };
    }

    // إذا لم يكن مرتبطاً بأي مصروف: حذف نهائي
    setExpenseCategories((prev) => prev.filter((c) => c.id !== id));
    firebaseDb.deleteExpenseCategory(id).catch(console.warn);
    addAuditLog('حذف نوع مصروف', `حذف نوع المصروف نهائياً: ${target.name}`, 'system', id);
    return {
      success: true,
      archived: false,
      message: `تم حذف نوع المصروف «${target.name}» نهائياً بنجاح.`,
    };
  };

  // 16. العملاء والموردين
  const addCustomer = (customerData: Omit<Customer, 'id' | 'createdAt' | 'balanceDebt'> & { initialDebt?: number; initialDebtCategory?: DebtCategory; initialDebtCustomDescription?: string }) => {
    const initDebt = Number(customerData.initialDebt || 0);
    const newCustId = generateUUID('cust');
    const newCust: Customer = {
      ...customerData,
      id: newCustId,
      balanceDebt: initDebt,
      initialDebt: initDebt,
      initialDebtCategory: customerData.initialDebtCategory || 'goods',
      initialDebtCustomDescription: customerData.initialDebtCategory === 'other' ? customerData.initialDebtCustomDescription?.trim() : undefined,
      isArchived: false,
      createdAt: new Date().toISOString(),
    };
    setCustomers((prev) => [newCust, ...prev]);
    firebaseDb.saveCustomer(newCust).catch(console.warn);
    cloudAutoSync.enqueueOperation('customers', 'insert', newCust.id, newCust);
    addAuditLog('إضافة عميل', `إضافة العميل ${customerData.name}${initDebt > 0 ? ` (مديونية افتتاحية: ${initDebt} ج.م - تصنيف: ${customerData.initialDebtCategory || 'بضاعة'})` : ''}`, 'sales', newCust.id);
    return newCust;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    setCustomers((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, ...updates } : c));
      const target = updated.find((c) => c.id === id);
      if (target) {
        firebaseDb.saveCustomer(target).catch(console.warn);
        cloudAutoSync.enqueueOperation('customers', 'update', id, target);
      }
      return updated;
    });
  };

  const toggleCustomerStatus = (id: string): { success: boolean; isArchived?: boolean } => {
    const cust = customers.find((c) => c.id === id);
    if (!cust) return { success: false };
    const nextArchived = !cust.isArchived;
    updateCustomer(id, { isArchived: nextArchived });
    addAuditLog(
      nextArchived ? 'تعطيل عميل' : 'تنشيط عميل',
      `تم ${nextArchived ? 'تعطيل' : 'إعادة تنشيط'} حساب العميل «${cust.name}»`,
      'customers',
      id
    );
    return { success: true, isArchived: nextArchived };
  };

  const deleteCustomer = (id: string, force: boolean = false): { success: boolean; error?: string } => {
    const cust = customers.find((c) => c.id === id);
    if (!cust) return { success: false, error: 'العميل غير موجود' };

    const hasInvoices = salesInvoices.some((inv) => inv.customerId === id);
    const hasTransactions = transactions.some((t) => t.customerId === id);
    const hasBalance = Boolean(cust.balanceDebt && Math.abs(cust.balanceDebt) > 0.01);

    if (!force && (hasInvoices || hasTransactions || hasBalance)) {
      return {
        success: false,
        error: `العميل «${cust.name}» لديه ${hasBalance ? `مديونية قائمة (${cust.balanceDebt.toLocaleString()} ج.م)` : ''}${hasInvoices || hasTransactions ? ' وحركات مالية وفواتير مسجلة' : ''}. لحماية وتوثيق السجل المالي، يُرجى استخدام خيار «تعطيل العميل» بدلاً من الحذف.`,
      };
    }

    setCustomers((prev) => prev.filter((c) => c.id !== id));
    firebaseDb.deleteCustomer(id).catch(console.warn);
    cloudAutoSync.enqueueOperation('customers', 'delete', id, null);
    addAuditLog('حذف عميل', `تم حذف العميل «${cust.name}» نهائياً من النظام`, 'customers', id);
    return { success: true };
  };

  const addSupplier = (supplierData: Omit<Supplier, 'id' | 'createdAt' | 'balanceDue'> & { initialDebt?: number }) => {
    const initDebt = Number(supplierData.initialDebt || 0);
    const newSupId = generateUUID('sup');
    const newSup: Supplier = {
      ...supplierData,
      id: newSupId,
      balanceDue: initDebt,
      initialDebt: initDebt,
      createdAt: new Date().toISOString(),
    };
    setSuppliers((prev) => [newSup, ...prev]);
    firebaseDb.saveSupplier(newSup).catch(console.warn);
    cloudAutoSync.enqueueOperation('suppliers', 'insert', newSup.id, newSup);
    addAuditLog('إضافة مورد', `إضافة المورد ${supplierData.name}${initDebt > 0 ? ` (مديونية افتتاحية مستحقة: ${initDebt} ج.م)` : ''}`, 'purchases', newSup.id);
    return newSup;
  };

  const deleteSupplier = (id: string, force: boolean = false): { success: boolean; error?: string } => {
    const sup = suppliers.find((s) => s.id === id);
    if (!sup) return { success: false, error: 'المورد غير موجود' };

    const hasInvoices = purchaseInvoices.some((inv) => inv.supplierId === id);
    const hasBalance = Boolean(sup.balanceDue && Math.abs(sup.balanceDue) > 0.01);

    if (!force && (hasInvoices || hasBalance)) {
      return {
        success: false,
        error: `المورد «${sup.name}» لديه ${hasBalance ? `مستحقات معلقة (${sup.balanceDue.toLocaleString()} ج.م)` : ''}${hasInvoices && hasBalance ? ' و' : ''}${hasInvoices ? 'فواتير مشتريات مسجلة' : ''}. يرجى تأكيد الحذف.`,
      };
    }

    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    firebaseDb.deleteSupplier(id).catch(console.warn);
    cloudAutoSync.enqueueOperation('suppliers', 'delete', id, null);
    addAuditLog('حذف مورد', `تم حذف المورد «${sup.name}» نهائياً من النظام`, 'purchases', id);
    return { success: true };
  };

  // 17. الحسابات
  const addAccount = (accountData: Omit<Account, 'id' | 'balance'>) => {
    const initBal = Number(accountData.initialBalance || 0);
    const newAccId = generateUUID('acc');
    const newAcc: Account = {
      ...accountData,
      id: newAccId,
      balance: initBal,
      initialBalance: initBal,
    };
    setAccounts((prev) => [...prev, newAcc]);
    firebaseDb.saveAccount(newAcc).catch(console.warn);
    cloudAutoSync.enqueueOperation('accounts', 'insert', newAcc.id, newAcc);
    addAuditLog('إضافة حساب مالي', `إضافة محفظة/حساب جديد: ${accountData.name} (رصيد افتتاحي: ${initBal} ج.م)`, 'system', newAcc.id);
  };

  const updateAccount = (accountId: string, updates: Partial<Account>) => {
    setAccounts((prev) => {
      const updated = prev.map((a) => (a.id === accountId ? { ...a, ...updates } : a));
      const target = updated.find((a) => a.id === accountId);
      if (target) {
        firebaseDb.saveAccount(target).catch(console.warn);
        cloudAutoSync.enqueueOperation('accounts', 'update', accountId, target);
      }
      return updated;
    });
    addAuditLog('تعديل حساب مالي', `تعديل بيانات الحساب: ${accountId}`, 'system', accountId);
  };

  const deleteAccount = (accountId: string): boolean => {
    // الخزنة النقدية الأساسية حساب ثابت لا يُحذف
    if (accountId === 'acc_cash') {
      return false;
    }
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return false;

    // مراجعة المحافظ قبل إزالتها: عدم حذف أي محفظة مرتبطة بعمليات أو رصيد، وتأرشفة الحساب بدلاً من الحذف
    const hasTransactions = transactions.some((t) => t.accountId === accountId || t.toAccountId === accountId);
    if (hasTransactions || acc.balance !== 0) {
      updateAccount(accountId, { isArchived: true });
      addAuditLog('أرشفة حساب مالي', `تمت أرشفة الحساب ${acc.name} بدلاً من الحذف لوجود رصيد أو حركات سابقة`, 'system', accountId);
      return true;
    }

    setAccounts((prev) => prev.filter((a) => a.id !== accountId));
    firebaseDb.deleteAccount(accountId).catch(console.warn);
    cloudAutoSync.enqueueOperation('accounts', 'delete', accountId, { id: accountId });
    addAuditLog('حذف حساب مالي', `تم حذف الحساب: ${acc.name}`, 'system', accountId);
    return true;
  };

  // 18. إدارة قواعد العمولات المرنة
  const addCommissionRule = (ruleData: Omit<CommissionRule, 'id' | 'createdAt'>) => {
    const newRule: CommissionRule = {
      ...ruleData,
      id: 'rule_' + Date.now(),
      createdAt: new Date().toISOString(),
    };
    setCommissionRules((prev) => [newRule, ...prev]);
    firebaseDb.saveCommissionRule(newRule).catch(console.warn);
    addAuditLog('إضافة قاعدة عمولة', `إنشاء قاعدة عمولة: ${newRule.name}`, 'system', newRule.id);
  };

  const updateCommissionRule = (id: string, updates: Partial<CommissionRule>) => {
    setCommissionRules((prev) => {
      const updated = prev.map((r) => (r.id === id ? { ...r, ...updates } : r));
      const target = updated.find((r) => r.id === id);
      if (target) firebaseDb.saveCommissionRule(target).catch(console.warn);
      return updated;
    });
    addAuditLog('تعديل قاعدة عمولة', `تعديل قاعدة عمولة: ${id}`, 'system', id);
  };

  const deleteCommissionRule = (id: string) => {
    setCommissionRules((prev) => prev.filter((r) => r.id !== id));
    firebaseDb.deleteCommissionRule(id).catch(console.warn);
    addAuditLog('حذف قاعدة عمولة', `حذف قاعدة عمولة: ${id}`, 'system', id);
  };

  const calculateCommission = (params: {
    serviceCategory: ServiceCategory;
    operationType: OperationType;
    amount: number;
    accountId?: string;
    customerId?: string;
  }): { commission: number; rule?: CommissionRule } => {
    const { serviceCategory, operationType, amount, accountId, customerId } = params;
    if (!amount || amount <= 0) return { commission: 0 };

    const activeRules = commissionRules.filter((r) => r.isActive && r.serviceCategory === serviceCategory);

    // الأولوية للقاعدة الأكثر تخصيصاً:
    // 1. عميل محدد + محفظة محددة
    let matchingRule = activeRules.find(
      (r) => customerId && accountId && r.specificCustomerId === customerId && r.specificAccountId === accountId && (r.operationType === operationType || r.operationType === 'all')
    );

    // 2. عميل محدد فقط
    if (!matchingRule && customerId) {
      matchingRule = activeRules.find(
        (r) => r.specificCustomerId === customerId && !r.specificAccountId && (r.operationType === operationType || r.operationType === 'all')
      );
    }

    // 3. محفظة محددة فقط
    if (!matchingRule && accountId) {
      matchingRule = activeRules.find(
        (r) => r.specificAccountId === accountId && !r.specificCustomerId && (r.operationType === operationType || r.operationType === 'all')
      );
    }

    // 4. نوع العملية المحدد عاماً
    if (!matchingRule) {
      matchingRule = activeRules.find(
        (r) => !r.specificCustomerId && !r.specificAccountId && r.operationType === operationType
      );
    }

    // 5. كافة العمليات (all)
    if (!matchingRule) {
      matchingRule = activeRules.find(
        (r) => !r.specificCustomerId && !r.specificAccountId && r.operationType === 'all'
      );
    }

    // عند عدم وجود قاعدة تكون العمولة صفراً افتراضياً مع إمكانية التعديل يدوياً
    if (!matchingRule) {
      return { commission: 0 };
    }

    // إعفاء العميل من العمولة
    if (matchingRule.isExempt) {
      return { commission: 0, rule: matchingRule };
    }

    let calculated = 0;
    if (matchingRule.commissionType === 'percentage') {
      calculated = (amount * Number(matchingRule.value)) / 100;
    } else if (matchingRule.commissionType === 'fixed') {
      calculated = Number(matchingRule.value);
    } else if (matchingRule.commissionType === 'per_thousand') {
      calculated = (amount / 1000) * Number(matchingRule.value);
    }

    if (matchingRule.minCommission && calculated < matchingRule.minCommission) {
      calculated = matchingRule.minCommission;
    }
    if (matchingRule.maxCommission && calculated > matchingRule.maxCommission) {
      calculated = matchingRule.maxCommission;
    }

    return {
      commission: Math.round(calculated * 100) / 100,
      rule: matchingRule,
    };
  };

  // 19. تحويلات فوري الداخلية
  const executeFawryInternalTransfer = (data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    fee?: number;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Number(data.amount);
    const fee = Number(data.fee || 0);

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.fromAccountId) {
          return { ...acc, balance: acc.balance - (amt + fee) };
        }
        if (acc.id === data.toAccountId) {
          return { ...acc, balance: acc.balance + amt };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const tx: Transaction = {
      id: 'tx_fw_tr_' + Date.now(),
      date: now,
      type: 'fawry_transfer',
      accountId: data.fromAccountId,
      toAccountId: data.toAccountId,
      amount: amt,
      commission: 0,
      fee,
      netProfit: 0, // التحويلات الداخلية لا تُحسب أرباحاً
      notes: data.notes || 'تحويل داخلي بين حسابات فوري',
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'تحويل فوري داخلي',
      `تحويل ${amt} ج.م بين حسابات فوري (من ${data.fromAccountId} إلى ${data.toAccountId})`,
      'wallets',
      tx.id
    );
  };

  // 20. شحن رصيد ماكينة فوري من المندوب (الحساب الرئيسي أو كارت وهوا)
  const executeRepresentativeRecharge = (data: {
    beneficiaryAccountId: string;
    amount: number;
    paymentStatus: 'paid_cash' | 'due_to_supplier';
    representativeName?: string;
    supplierId?: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Number(data.amount);
    if (amt <= 0) return;

    // 1. زيادة رصيد الحساب المستفيد (الرئيسي أو كارت وهوا)
    // 2. إذا كان السداد كاش: يُخصم المبلغ من الخزنة النقدية acc_cash
    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.beneficiaryAccountId) {
          return { ...acc, balance: acc.balance + amt };
        }
        if (data.paymentStatus === 'paid_cash' && acc.id === 'acc_cash') {
          return { ...acc, balance: acc.balance - amt };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    // إذا كان السداد مستحق آجل للمندوب: تسجيل المديونية في حساب المورد/المندوب
    if (data.paymentStatus === 'due_to_supplier' && data.supplierId) {
      setSuppliers((prev) => {
        const updated = prev.map((s) => (s.id === data.supplierId ? { ...s, balanceDue: s.balanceDue + amt } : s));
        const sup = updated.find((s) => s.id === data.supplierId);
        if (sup) firebaseDb.saveSupplier(sup).catch(console.warn);
        return updated;
      });
    }

    const benAcc = accounts.find((a) => a.id === data.beneficiaryAccountId);
    const benName = benAcc?.name || 'حساب فوري';

    const tx: Transaction = {
      id: 'tx_rep_chg_' + Date.now(),
      date: now,
      type: 'fawry',
      accountId: data.beneficiaryAccountId,
      toAccountId: data.paymentStatus === 'paid_cash' ? 'acc_cash' : undefined,
      amount: amt,
      commission: 0,
      fee: 0,
      netProfit: 0, // تغذية رصيد ليست ربحاً ولا خسارة
      supplierName: data.representativeName || 'مندوب فوري',
      notes:
        data.notes ||
        `شحن رصيد ${benName} بمبلغ ${amt} ج.م من المندوب (${data.representativeName || 'المندوب'}) - طريقة السداد: ${
          data.paymentStatus === 'paid_cash' ? 'سداد كاش فوراً من الخزنة' : 'مستحق آجل للمندوب'
        }`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'شحن فوري من مندوب',
      `شحن ${amt} ج.م لحساب ${benName} من المندوب (${data.representativeName || 'المندوب'}) [${
        data.paymentStatus === 'paid_cash' ? 'سداد كاش' : 'آجل'
      }]`,
      'wallets',
      tx.id
    );
  };

  // 21. سحب ATM بالكارت الأصفر (معطل كمسار افتراضي للحفاظ على الضوابط المعتمدة)
  const executeYellowCardAtmWithdrawal = (data: {
    yellowAccountId: string;
    cashAccountId: string;
    amount: number;
    fee?: number;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Number(data.amount);
    const fee = Number(data.fee || 0);

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.yellowAccountId) {
          return { ...acc, balance: acc.balance - (amt + fee) };
        }
        if (acc.id === data.cashAccountId) {
          return { ...acc, balance: acc.balance + amt };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const tx: Transaction = {
      id: 'tx_atm_' + Date.now(),
      date: now,
      type: 'transfer',
      accountId: data.yellowAccountId,
      toAccountId: data.cashAccountId,
      amount: amt,
      commission: 0,
      fee,
      netProfit: fee > 0 ? -fee : 0,
      notes: data.notes || `سحب نقدية ATM بالكارت الأصفر وإيداع بالخزنة (رسوم سحب: ${fee} ج.م)`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);
    addAuditLog(
      'سحب ATM كارت أصفر',
      `سحب ${amt} ج.م من ATM بالكارت الأصفر وإيداعها بالخزنة النقدية`,
      'wallets',
      tx.id
    );
  };

  // 21. عمليات سحب الفيزا بالحالات الثلاث
  const executeVisaCashOut = (data: {
    cashoutAccountId: string;
    payoutAccountId: string;
    scenario: 'above_amount' | 'from_amount' | 'instapay_payout';
    baseAmount: number;
    machineFee: number;
    shopCommission: number;
    clientReceivesAmount: number;
    referenceNumber: string;
    notes?: string;
    customerName?: string;
    customerId?: string;
  }) => {
    const now = new Date().toISOString();
    const baseAmt = Number(data.baseAmount);
    const comm = Number(data.shopCommission);
    const payoutAmt = Number(data.clientReceivesAmount);
    const machineFee = Number(data.machineFee || 0);

    // الحالة 1: العملية على الماكينة = baseAmt + comm. كاش أوت يزيد (baseAmt + comm). المسلم payoutAmt.
    // الحالة 2: العملية على الماكينة = baseAmt. كاش أوت يزيد baseAmt. المسلم payoutAmt.
    // الحالة 3: العملية على الماكينة = baseAmt. كاش أوت يزيد baseAmt. المسلم من إنستاباي payoutAmt.
    const cashoutIncrease = data.scenario === 'above_amount' ? (baseAmt + comm) : baseAmt;

    setAccounts((prev) => {
      const updated = prev.map((acc) => {
        if (acc.id === data.cashoutAccountId) {
          return { ...acc, balance: acc.balance + cashoutIncrease };
        }
        if (acc.id === data.payoutAccountId) {
          return { ...acc, balance: acc.balance - payoutAmt };
        }
        return acc;
      });
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    const fawryTx: FawryTransaction = {
      id: 'fawry_visa_' + Date.now(),
      serviceType: 'visa_cash_out',
      serviceTitle: `سحب فيزا (${data.scenario === 'above_amount' ? 'عمولة فوق المبلغ' : data.scenario === 'from_amount' ? 'عمولة من المبلغ' : 'تسليم إنستاباي'})`,
      date: now,
      amount: baseAmt,
      collectedFromCustomer: payoutAmt,
      fawryFeeCost: 0, // لا تسجل رسوم فوري كمصروف إذا كانت تخصم من بطاقة العميل
      shopCommission: comm,
      netProfit: comm,
      referenceNumber: data.referenceNumber,
      accountId: data.cashoutAccountId,
      cashAccountId: data.payoutAccountId,
      visaScenario: data.scenario,
      machineFeePaidByCustomer: machineFee,
      notes: data.notes,
      userId: currentUser.id,
      userName: currentUser.name,
      status: 'completed',
    };

    setFawryTransactions((prev) => [fawryTx, ...prev]);
    firebaseDb.saveFawryTransaction(fawryTx).catch(console.warn);

    const tx: Transaction = {
      id: 'tx_visa_' + Date.now(),
      date: now,
      type: 'fawry',
      accountId: data.cashoutAccountId,
      toAccountId: data.payoutAccountId,
      amount: baseAmt,
      commission: comm,
      fee: 0,
      netProfit: comm,
      referenceNo: data.referenceNumber,
      customerName: data.customerName || 'عميل سحب فيزا',
      customerId: data.customerId,
      notes: `سحب فيزا POS: مبلغ الماكينة ${cashoutIncrease} ج.م - استلم العميل ${payoutAmt} ج.م - عمولة المحل ${comm} ج.م`,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: now,
      status: 'completed',
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseDb.saveTransaction(tx).catch(console.warn);

    addAuditLog(
      'سحب فيزا POS',
      `سحب فيزا بمبلغ ${baseAmt} ج.م (عمولة المحل: ${comm} ج.م، المسلم: ${payoutAmt} ج.م) - مرجع: ${data.referenceNumber}`,
      'wallets',
      fawryTx.id
    );
  };

  // --- هيكل بيانات مستقل لنظام فوري (مفصول تماماً عن المحافظ الإلكترونية) ---
  const fawrySystem = useMemo<FawrySystemState>(() => {
    const mainAcc = accounts.find((a) => a.id === 'acc_fawry_main' || a.type === 'fawry_main' || a.id === 'acc_fawry');
    const hawaAcc = accounts.find((a) => a.id === 'acc_fawry_hawa' || a.type === 'fawry_hawa');
    const cashoutAcc = accounts.find((a) => a.id === 'acc_fawry_cashout' || a.type === 'fawry_cashout');
    const yellowAcc = accounts.find((a) => a.id === 'acc_yellow_card' || a.id === 'acc_fawry_yellow' || a.type === 'fawry_yellow');

    const main: FawryAccountDetail = {
      id: mainAcc?.id || 'acc_fawry_main',
      key: 'main',
      name: mainAcc?.name || 'فوري: الحساب الرئيسي',
      type: 'fawry_main',
      balance: Number(mainAcc?.balance ?? 0),
      initialBalance: Number(mainAcc?.initialBalance ?? 0),
      accountNumber: mainAcc?.accountNumber || 'FAWRY-MAIN',
      allowNegativeBalance: true, // الحساب الرئيسي فقط مسموح له بالسالب
      notes: mainAcc?.notes || 'حساب فوري الأساسي للفواتير والخدمات والمرافق العامة',
      color: '#f59e0b',
      category: 'machine_operational',
      description: 'فواتير ومرافق عامة وكهرباء ومحافظ وأقساط',
    };

    const hawa: FawryAccountDetail = {
      id: hawaAcc?.id || 'acc_fawry_hawa',
      key: 'hawa',
      name: hawaAcc?.name || 'فوري: كارت والهوا',
      type: 'fawry_hawa',
      balance: Number(hawaAcc?.balance ?? 0),
      initialBalance: Number(hawaAcc?.initialBalance ?? 0),
      accountNumber: hawaAcc?.accountNumber || 'FAWRY-HAWA',
      allowNegativeBalance: false, // ممنوع السالب
      notes: hawaAcc?.notes || 'رصيد فوري المخصص لشحن الكروت والباقات الهوائية',
      color: '#06b6d4',
      category: 'machine_operational',
      description: 'شحن كروت الرصيد، الباقات، والتحويلات الهوائية',
    };

    const cashout: FawryAccountDetail = {
      id: cashoutAcc?.id || 'acc_fawry_cashout',
      key: 'cashout',
      name: cashoutAcc?.name || 'فوري: الكاش أوت',
      type: 'fawry_cashout',
      balance: Number(cashoutAcc?.balance ?? 0),
      initialBalance: Number(cashoutAcc?.initialBalance ?? 0),
      accountNumber: cashoutAcc?.accountNumber || 'FAWRY-CASHOUT',
      allowNegativeBalance: false, // ممنوع السالب
      notes: cashoutAcc?.notes || 'حساب سحب الكاش والفيزا عبر ماكينة فوري POS',
      color: '#8b5cf6',
      category: 'machine_operational',
      description: 'سحب الفيزا ومحافظ العملاء POS والمشتريات',
    };

    const yellowCard: FawryAccountDetail = {
      id: yellowAcc?.id || 'acc_yellow_card',
      key: 'yellow_card',
      name: yellowAcc?.name || 'الكارت الأصفر (خارجي)',
      type: 'fawry_yellow',
      balance: Number(yellowAcc?.balance ?? 0),
      initialBalance: Number(yellowAcc?.initialBalance ?? 0),
      accountNumber: yellowAcc?.accountNumber || 'YELLOW-CARD',
      allowNegativeBalance: false, // ممنوع السالب
      notes: yellowAcc?.notes || 'حساب الكارت الأصفر الخارجي المستقل المرتبط بفوري',
      color: '#eab308',
      category: 'external_card',
      description: 'حساب بنكي خارجي مستقل مرتبط بماكينة فوري وسحب ATM',
    };

    const totalOperationalBalance = main.balance + hawa.balance + cashout.balance;
    const totalYellowCardBalance = yellowCard.balance;
    const totalFawryLiquidity = totalOperationalBalance + totalYellowCardBalance;

    return {
      main,
      hawa,
      cashout,
      yellowCard,
      yellow_card: yellowCard,
      totalOperationalBalance,
      totalYellowCardBalance,
      totalFawryLiquidity,
      accountsList: [main, hawa, cashout, yellowCard],
    };
  }, [accounts]);

  // تحديث رصيد أي من حسابات فوري الأربعة المستقلة مباشرة
  const updateFawryAccountBalance = (key: FawryAccountKey, newBalance: number) => {
    const target = fawrySystem[key];
    if (!target) return;
    const balanceNum = Number(newBalance);

    // التحقق من قاعدة الرصيد السالب: الحساب الرئيسي فقط مسموح له بالسالب
    if (key !== 'main' && balanceNum < 0) {
      console.warn(`قاعدة فوري الصارمة: لا يمكن تعيين رصيد سالب لحساب فوري «${target.name}»`);
      return;
    }

    setAccounts((prev) => {
      const exists = prev.some((a) => a.id === target.id);
      let updated: Account[];
      if (exists) {
        updated = prev.map((a) => (a.id === target.id ? { ...a, balance: balanceNum } : a));
      } else {
        const newAcc: Account = {
          id: target.id,
          name: target.name,
          type: target.type,
          balance: balanceNum,
          initialBalance: 0,
          allowNegativeBalance: target.allowNegativeBalance,
          accountNumber: target.accountNumber,
          color: target.color,
          notes: target.notes,
        };
        updated = [...prev, newAcc];
      }
      firebaseDb.saveAccounts(updated).catch(console.warn);
      return updated;
    });

    addAuditLog('تحديث رصيد فوري', `تعديل رصيد حساب «${target.name}» إلى ${balanceNum} ج.م`, 'wallets', target.id);
  };

  // 18. النسخ الاحتياطي والاستعادة
  const exportBackup = () => {
    const data = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      shopName: shopSettings?.shopName || 'الهلال ستور - EL HELAL STORE',
      accounts,
      transactions,
      products,
      customers,
      suppliers,
      maintenanceOrders,
      salesInvoices,
      purchaseInvoices,
      fawryTransactions,
      expenses,
      dailyClosings,
      auditLogs,
      commissionRules,
      returnRecords,
      preOpeningEntries,
      expenseCategories,
      historicalPayments,
      shopSettings,
      users,
      categories,
    };
    return JSON.stringify(data, null, 2);
  };

  const importBackup = (jsonStr: string): boolean => {
    try {
      const parsed = JSON.parse(jsonStr);
      const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!data || typeof data !== 'object') return false;

      const pick = (camel: string, snake?: string) => data[camel] ?? (snake ? data[snake] : undefined);

      const accountsList = pick('accounts');
      const txList = pick('transactions');
      const productsList = pick('products');
      const categoriesList = pick('categories');
      const expCatsList = pick('expenseCategories', 'expense_categories');
      const customersList = pick('customers');
      const suppliersList = pick('suppliers');
      const maintList = pick('maintenanceOrders', 'maintenance_orders');
      const salesList = pick('salesInvoices', 'sales_invoices');
      const purchList = pick('purchaseInvoices', 'purchase_invoices');
      const fawryList = pick('fawryTransactions', 'fawry_transactions');
      const expensesList = pick('expenses');
      const closingsList = pick('dailyClosings', 'daily_closings');
      const auditList = pick('auditLogs', 'audit_logs');
      const rulesList = pick('commissionRules', 'commission_rules');
      const returnsList = pick('returnRecords', 'return_records');
      const preOpeningList = pick('preOpeningEntries', 'pre_opening_entries');
      const histList = pick('historicalPayments', 'historical_payments');
      const settingsObj = pick('shopSettings', 'shop_settings');
      const usersList = pick('users', 'store_users');

      if (Array.isArray(accountsList)) setAccounts(accountsList);
      if (Array.isArray(txList)) setTransactions(sortRecordsByDateDesc(txList));
      if (Array.isArray(productsList)) setProducts(productsList);
      if (Array.isArray(categoriesList) && categoriesList.length > 0) setCategories(categoriesList);
      if (Array.isArray(expCatsList) && expCatsList.length > 0) setExpenseCategories(expCatsList);
      if (Array.isArray(customersList)) setCustomers(customersList);
      if (Array.isArray(suppliersList)) setSuppliers(suppliersList);
      if (Array.isArray(maintList)) {
        setMaintenanceOrders(
          maintList.map((o: any) =>
            migrateLegacyMaintenanceOrder(
              o,
              Array.isArray(txList) ? txList : [],
              Array.isArray(accountsList) ? accountsList : []
            )
          )
        );
      }
      if (Array.isArray(salesList)) setSalesInvoices(salesList);
      if (Array.isArray(purchList)) setPurchaseInvoices(purchList);
      if (Array.isArray(fawryList)) setFawryTransactions(fawryList);
      if (Array.isArray(expensesList)) setExpenses(sortRecordsByDateDesc(expensesList));
      if (Array.isArray(closingsList)) setDailyClosings(closingsList);
      if (Array.isArray(auditList)) setAuditLogs(auditList);
      if (Array.isArray(rulesList)) setCommissionRules(rulesList);
      if (Array.isArray(returnsList)) setReturnRecords(returnsList);
      if (Array.isArray(preOpeningList)) setPreOpeningEntries(preOpeningList);
      if (Array.isArray(histList)) setHistoricalPayments(histList);
      if (settingsObj && typeof settingsObj === 'object') setShopSettings(settingsObj);
      if (Array.isArray(usersList) && usersList.length > 0) setUsers(usersList);
      addAuditLog('استعادة نسخة احتياطية', 'تمت استعادة البيانات بنجاح من ملف خارجي شامل', 'system');
      return true;
    } catch (e) {
      console.error('Import failed:', e);
      return false;
    }
  };

  const resetToDefaults = () => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setAccounts(initialAccounts);
    setTransactions(initialTransactions);
    setProducts(initialProducts);
    setCategories(DEFAULT_PRODUCT_CATEGORIES);
    setCustomers(initialCustomers);
    setSuppliers(initialSuppliers);
    setMaintenanceOrders(initialMaintenanceOrders);
    setSalesInvoices([]);
    setPurchaseInvoices([]);
    setFawryTransactions([]);
    setExpenses(initialExpenses);
    setDailyClosings([]);
    setAuditLogs(initialAuditLogs);
    setShopSettings({
      shopName: 'الهلال ستور - EL HELAL STORE',
      shopPhone: '01012345678',
      shopAddress: 'محل الهلال ستور للموبايل والإكسسوارات والصيانة',
      isInitialSetupCompleted: false,
    });
    addAuditLog('إعادة ضبط النظام', 'تمت إعادة تعيين البيانات إلى الحالة الافتراضية الصفرية', 'system');
  };

  const executeCompleteDataWipe = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const ownerEmail = firebaseAuthUser?.email || currentUser.email || 'mahmoudaltayar35@gmail.com';
      await firebaseDb.wipeAllTestData(ownerEmail);

      localStorage.removeItem(LOCAL_STORAGE_KEY);
      localStorage.removeItem('elhelal_hide_numbers');
      localStorage.setItem('elhelal_zeroed_confirmed_v1', 'true');

      setAccounts(initialAccounts);
      setTransactions([]);
      setProducts([]);
      setCategories(DEFAULT_PRODUCT_CATEGORIES);
      setExpenseCategories(DEFAULT_EXPENSE_CATEGORIES);
      setCustomers([]);
      setSuppliers([]);
      setMaintenanceOrders([]);
      setSalesInvoices([]);
      setPurchaseInvoices([]);
      setFawryTransactions([]);
      setExpenses([]);
      setDailyClosings([]);
      setReturnRecords([]);
      setPreOpeningEntries([]);
      setAuditLogs(initialAuditLogs);
      setShopSettings({
        shopName: 'الهلال ستور - EL HELAL STORE',
        shopPhone: '01012345678',
        shopAddress: 'محل الهلال ستور للموبايل والإكسسوارات والصيانة',
        isInitialSetupCompleted: false,
      });

      return {
        success: true,
        message: 'تم تصفير جميع البيانات التجريبية نهائياً من سحابة Firestore والتخزين المحلي. الأرصدة الآن صفر تماماً والسجلات جاهزة للتشغيل الفعلي.',
      };
    } catch (err: any) {
      console.error('Wipe error:', err);
      return { success: false, message: err?.message || 'فشل تصفير البيانات' };
    }
  };

  const saveInitialSetup = (data: {
    cash: number;
    voda: number;
    vodaNumber?: string;
    instapay: number;
    instapayAddress?: string;
    fawry: number;
    shopPhone?: string;
    shopAddress?: string;
    initialProducts?: Array<{
      name: string;
      category: ProductCategory;
      purchaseCost: number;
      sellingPrice: number;
      stockQuantity: number;
      minAlertStock?: number;
      barcode?: string;
    }>;
  }) => {
    const updatedAccounts = accounts.map((acc) => {
      if (acc.id === 'acc_cash') {
        return { ...acc, balance: data.cash, initialBalance: data.cash };
      }
      if (acc.id === 'acc_voda_cash' || acc.id === 'acc_voda') {
        return {
          ...acc,
          balance: data.voda,
          initialBalance: data.voda,
          accountNumber: data.vodaNumber || acc.accountNumber,
        };
      }
      if (acc.id === 'acc_insta' || acc.id === 'acc_instapay') {
        return {
          ...acc,
          balance: data.instapay,
          initialBalance: data.instapay,
          accountNumber: data.instapayAddress || acc.accountNumber,
        };
      }
      if (acc.id === 'acc_fawry_main' || acc.id === 'acc_fawry') {
        return { ...acc, balance: data.fawry, initialBalance: data.fawry };
      }
      return acc;
    });
    setAccounts(updatedAccounts);
    firebaseDb.saveAccounts(updatedAccounts).catch(console.warn);

    let newItems: Product[] = [];
    if (data.initialProducts && data.initialProducts.length > 0) {
      newItems = data.initialProducts.map((p, idx) => ({
        id: 'prod_' + Date.now() + '_' + idx,
        name: p.name,
        category: p.category,
        purchaseCost: p.purchaseCost,
        sellingPrice: p.sellingPrice,
        stockQuantity: p.stockQuantity,
        minAlertStock: p.minAlertStock ?? 3,
        barcode: p.barcode || '',
      }));
      setProducts((prev) => [...prev, ...newItems]);
      firebaseDb.saveProducts(newItems).catch(console.warn);
    }

    const updatedSettings: ShopSettings = {
      ...shopSettings,
      shopPhone: data.shopPhone || shopSettings.shopPhone,
      shopAddress: data.shopAddress || shopSettings.shopAddress,
      isInitialSetupCompleted: true,
    };
    setShopSettings(updatedSettings);
    firebaseDb.saveShopSettings(updatedSettings).catch(console.warn);

    addAuditLog(
      'تهيئة النظام والأرصدة الافتتاحية',
      `تم تسجيل الأرصدة الافتتاحية: الخزنة (${data.cash} ج.م)، فودافون كاش (${data.voda} ج.م)، إنستاباي (${data.instapay} ج.م)، فوري (${data.fawry} ج.م)` +
        (newItems.length > 0
          ? `، مع إضافة ${newItems.length} صنف بالمخزون`
          : ''),
      'system'
    );
  };

  const loginLocal = async (identifier: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    if (isSupabaseMode) {
      setSupabaseAuthError(null);
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.auth.signInWithPassword({
          email: identifier.trim(),
          password: pass,
        });
        if (error) {
          return {
            success: false,
            error:
              error.message === 'Invalid login credentials'
                ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
                : error.message,
          };
        }
        if (data?.user) {
          return { success: true };
        }
        return { success: false, error: 'تعذر تسجيل الدخول' };
      } catch (err: any) {
        return { success: false, error: err.message || 'تعذر الاتصال بخادم Supabase' };
      }
    }

    try {
      const res = await localApiClient.login(identifier, pass);
      if (res.success && res.user) {
        setCurrentUser(res.user);
        setIsLocalAuthenticated(true);
        localStorage.setItem('EL_HELAL_ACTIVE_USER_ID', res.user.id);
        localStorage.removeItem('EL_HELAL_LOCKED_SCREEN');
        if (res.token) {
          localStorage.setItem('elhelal_token', res.token);
        }
        // Refresh users list in store
        const allUsers = await localApiClient.listUsers();
        if (Array.isArray(allUsers) && allUsers.length > 0) {
          setUsers(allUsers);
        }
        addAuditLog('تسجيل دخول محلي', `تسجيل دخول ناجح للمستخدم: ${res.user.name} (${res.user.role})`, 'auth');
        return { success: true };
      }
      return { success: false, error: res.error || 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل' };
    } catch (err: any) {
      return { success: false, error: err.message || 'تعذر الاتصال بخادم النظام' };
    }
  };

  const logoutLocal = async () => {
    if (isSupabaseMode) {
      setSupabaseAuthError(null);
      try {
        const supabase = getSupabaseClient();
        await supabase.auth.signOut();
      } catch {
        // ignore
      }
      clearInMemoryStore();
      setIsLocalAuthenticated(false);
      return;
    }

    try {
      await localApiClient.logout();
    } catch {
      // ignore
    }
    setIsLocalAuthenticated(false);
    localStorage.setItem('EL_HELAL_LOCKED_SCREEN', 'true');
    localStorage.removeItem('elhelal_token');
    addAuditLog('تسجيل الخروج', `تم تسجيل خروج المستخدم: ${currentUser.name}`, 'auth');
  };

  const sendPasswordResetEmail = async (email: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseMode) {
      return { success: false, error: 'استعادة الباسورد بالبريد متاحة في وضع Supabase فقط' };
    }
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'تعذر إرسال رابط الاستعادة' };
    }
  };

  const completePasswordRecovery = async (newPassword: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseMode) {
      return { success: false, error: 'متاح في وضع Supabase فقط' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'يجب أن تكون كلمة المرور 6 أحرف على الأقل' };
    }
    setSupabaseAuthError(null);
    let passwordUpdated = false;
    const exitRecoveryMode = () => {
      isRecoveryRef.current = false;
      setIsPasswordRecoveryMode(false);
      if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { success: false, error: error.message };
      }
      passwordUpdated = true;
      if (data?.user) {
        await refreshFromSupabase();
        setIsLocalAuthenticated(true);
      }
      exitRecoveryMode();
      return { success: true };
    } catch (err: any) {
      if (passwordUpdated) {
        exitRecoveryMode();
        return {
          success: false,
          error: `تم تحديث كلمة المرور بنجاح، لكن تعذر تحميل البيانات: ${formatSupabaseFetchError(err)}`,
        };
      }
      return { success: false, error: err.message || 'تعذر تحديث كلمة المرور' };
    }
  };

  const resetUserPassword = async (id: string, newPass: string) => {
    if (isSupabaseMode) {
      return {
        success: false,
        error: 'في وضع Supabase السحابي، يتم تغيير كلمة المرور عبر رابط استعادة كلمة المرور على البريد الإلكتروني.',
      };
    }
    return await localApiClient.resetUserPassword(id, newPass);
  };

  const hasPermission = (permissionKey: string): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    const perms = (currentUser.permissions || {}) as any;
    return Boolean(perms[permissionKey]);
  };

  const loginWithPin = (pin: string): boolean => {
    const matched = users.find((u) => u.pin === pin.trim() || (!u.pin && pin.trim() === '1234' && u.role === 'admin'));
    if (matched) {
      setCurrentUser(matched);
      localStorage.setItem('EL_HELAL_ACTIVE_USER_ID', matched.id);
      setIsLocalAuthenticated(true);
      localStorage.removeItem('EL_HELAL_LOCKED_SCREEN');
      addAuditLog('تسجيل دخول محلي', `تسجيل دخول برمز PIN للمستخدم: ${matched.name} (${matched.role})`, 'auth');
      // Background session sync
      localApiClient.login(matched.email || matched.username || matched.name, pin.trim())
        .then((res) => {
          if (res.success && res.token) {
            localStorage.setItem('elhelal_token', res.token);
          }
        })
        .catch(() => {});
      return true;
    }
    return false;
  };

  const lockScreen = () => {
    setIsLocalAuthenticated(false);
    localStorage.setItem('EL_HELAL_LOCKED_SCREEN', 'true');
    addAuditLog('قفل الشاشة', `تم قفل الشاشة بواسطة: ${currentUser.name}`, 'auth');
  };

  const listSqliteBackups = async () => {
    return await localApiClient.listBackups();
  };

  const createSqliteBackup = async (type: 'startup' | 'scheduled' | 'manual' = 'manual') => {
    const res = await localApiClient.createBackup(type);
    addAuditLog('نسخ احتياطي محلي', `تم إنشاء نسخة احتياطية لقاعدة بيانات SQLite (${type})`, 'system');
    return res;
  };

  const restoreSqliteBackup = async (filename: string): Promise<boolean> => {
    const ok = await localApiClient.restoreBackup(filename);
    if (ok) {
      const freshData = await localApiClient.fetchAllData();
      if (freshData) {
        if (Array.isArray(freshData.accounts)) setAccounts(freshData.accounts);
        if (Array.isArray(freshData.products)) setProducts(freshData.products);
        if (Array.isArray(freshData.customers)) setCustomers(freshData.customers);
        if (Array.isArray(freshData.suppliers)) setSuppliers(freshData.suppliers);
        if (Array.isArray(freshData.transactions)) setTransactions(freshData.transactions);
        if (Array.isArray(freshData.expenses)) setExpenses(freshData.expenses);
        if (Array.isArray(freshData.maintenance_orders)) {
          setMaintenanceOrders(
            freshData.maintenance_orders.map((o: any) =>
              migrateLegacyMaintenanceOrder(o, freshData.transactions || [], freshData.accounts || [])
            )
          );
        }
        if (Array.isArray(freshData.sales_invoices)) setSalesInvoices(freshData.sales_invoices);
        if (Array.isArray(freshData.purchase_invoices)) setPurchaseInvoices(freshData.purchase_invoices);
        if (Array.isArray(freshData.fawry_transactions)) setFawryTransactions(freshData.fawry_transactions);
        if (Array.isArray(freshData.daily_closings)) setDailyClosings(freshData.daily_closings);
        if (Array.isArray(freshData.commission_rules)) setCommissionRules(freshData.commission_rules);
        if (Array.isArray(freshData.audit_logs)) setAuditLogs(freshData.audit_logs);
        if (Array.isArray(freshData.return_records)) setReturnRecords(freshData.return_records);
        if (Array.isArray(freshData.pre_opening_entries)) setPreOpeningEntries(freshData.pre_opening_entries);
        if (Array.isArray(freshData.categories) && freshData.categories.length > 0) {
          setCategories(freshData.categories);
        }
        if (Array.isArray(freshData.expense_categories) && freshData.expense_categories.length > 0) {
          setExpenseCategories(freshData.expense_categories);
        }
        if (Array.isArray(freshData.users)) setUsers(freshData.users);
        if (freshData.shop_settings) setShopSettings(freshData.shop_settings);
      }
      addAuditLog('استعادة نسخة احتياطية', `تم استعادة النسخة الاحتياطية بنجاح من: ${filename}`, 'system');
    }
    return ok;
  };

  return (
    <StoreContext.Provider
      value={{
        accounts,
        transactions,
        products,
        customers,
        suppliers,
        maintenanceOrders,
        salesInvoices,
        purchaseInvoices,
        fawryTransactions,
        expenses,
        dailyClosings,
        auditLogs,
        currentUser,
        users,
        activeTab,
        setActiveTab,
        dateFilter,
        setDateFilter,
        switchUser,
        executeWalletCashOut,
        executeWalletCashIn,
        rollbackWalletTransaction,
        executeTransfer,
        executePersonalMovement,
        executeFawryService,
        createSale,
        updateSaleInvoice,
        returnSale,
        processSaleReturn,
        createPurchase,
        updatePurchaseInvoice,
        deletePurchaseInvoice,
        processPurchaseReturn,
        returnRecords,
        preOpeningEntries,
        historicalPayments,
        setHistoricalPayments,
        addPreOpeningEntry,
        updatePreOpeningEntry,
        deletePreOpeningEntry,
        splitPreOpeningEntry,
        loadInitialEstablishmentItems,
        savePreOpeningSetup,
        executeAIStagedAction,
        paySupplierDebt,
        collectCustomerDebt,
        addManualCustomerDebt,
        createMaintenanceOrder,
        updateMaintenanceStatus,
        updateMaintenanceOrder,
        recordMaintenanceCustomerPayment,
        recordMaintenanceSupplierPayment,
        cancelMaintenanceOrder,
        deleteMaintenanceOrder,
        addExpense,
        updateExpense,
        cancelExpense,
        deleteExpense,
        performDailyClosing,
        reopenShift,
        addProduct,
        updateProduct,
        archiveProduct,
        unarchiveProduct,
        deleteProductSafely,
        addStockAdjustment,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        expenseCategories,
        addExpenseCategory,
        updateExpenseCategory,
        toggleExpenseCategoryStatus,
        deleteExpenseCategory,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        toggleCustomerStatus,
        addSupplier,
        deleteSupplier,
        addAccount,
        updateAccount,
        deleteAccount,
        exportBackup,
        importBackup,
        resetToDefaults,
        commissionRules,
        addCommissionRule,
        updateCommissionRule,
        deleteCommissionRule,
        calculateCommission,
        executeFawryInternalTransfer,
        executeRepresentativeRecharge,
        executeYellowCardAtmWithdrawal,
        executeVisaCashOut,
        fawrySystem,
        updateFawryAccountBalance,
        shopSettings,
        updateShopSettings,
        isInitialSetupOpen,
        setIsInitialSetupOpen,
        saveInitialSetup,
        firebaseAuthUser,
        isAuthLoading,
        isCloudSyncActive,
        isCloudModalOpen,
        setIsCloudModalOpen,
        isUsersModalOpen,
        setIsUsersModalOpen,
        loginWithEmail,
        registerManagerAccount,
        loginWithGoogle,
        logoutFirebase,
        syncAllToCloud,
        refreshUsers,
        addUser,
        deleteUser,
        updateUser,
        executeCompleteDataWipe,
        isLocalAuthenticated,
        loginLocal,
        logoutLocal,
        resetUserPassword,
        hasPermission,
        loginWithPin,
        lockScreen,
        listSqliteBackups,
        createSqliteBackup,
        restoreSqliteBackup,
        syncEngineState,
        triggerManualSync,
        retryFailedSync,
        clearSyncedQueue,
        createCloudBackupSnapshot,
        isSupabaseMode,
        isSupabaseMigrationOpen,
        setIsSupabaseMigrationOpen,
        refreshFromSupabase,
        supabaseSyncStatus,
        supabaseAuthError,
        clearSupabaseAuthError,
        isPasswordRecoveryMode,
        sendPasswordResetEmail,
        completePasswordRecovery,
        theme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
