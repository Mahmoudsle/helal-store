import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  getDoc,
  getDocs,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import {
  Account,
  Transaction,
  Product,
  Customer,
  Supplier,
  Expense,
  MaintenanceOrder,
  SaleInvoice,
  PurchaseInvoice,
  FawryTransaction,
  DailyShiftClosing,
  AuditLog,
  User,
  ShopSettings,
  CommissionRule,
  ReturnRecord,
  PreOpeningEntry,
  CategoryItem,
  ExpenseCategoryItem,
} from '../types';

// Helper to remove undefined fields from objects before saving to Firestore
function sanitizePayload<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    if (obj[key] !== undefined) {
      result[key] = obj[key];
    }
  }
  return result;
}

export const firebaseDb = {
  // Store Settings
  async saveShopSettings(settings: ShopSettings): Promise<void> {
    const path = 'store_settings';
    try {
      await setDoc(doc(db, path, 'general'), sanitizePayload(settings), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/general`);
    }
  },

  listenShopSettings(onData: (settings: ShopSettings) => void): Unsubscribe {
    const path = 'store_settings';
    return onSnapshot(
      doc(db, path, 'general'),
      (snap) => {
        if (snap.exists()) {
          onData(snap.data() as ShopSettings);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `${path}/general`);
      }
    );
  },

  // Accounts
  async saveAccount(account: Account): Promise<void> {
    const path = 'accounts';
    try {
      await setDoc(doc(db, path, account.id), sanitizePayload(account), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${account.id}`);
    }
  },

  async saveAccounts(accounts: Account[]): Promise<void> {
    const path = 'accounts';
    try {
      const batch = writeBatch(db);
      for (const acc of accounts) {
        batch.set(doc(db, path, acc.id), sanitizePayload(acc), { merge: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteAccount(accountId: string): Promise<void> {
    const path = 'accounts';
    try {
      await deleteDoc(doc(db, path, accountId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${accountId}`);
    }
  },

  listenAccounts(onData: (accounts: Account[]) => void): Unsubscribe {
    const path = 'accounts';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Account);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Products
  async saveProduct(product: Product): Promise<void> {
    const path = 'products';
    try {
      await setDoc(doc(db, path, product.id), sanitizePayload(product), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${product.id}`);
    }
  },

  async saveProducts(products: Product[]): Promise<void> {
    const path = 'products';
    try {
      const batch = writeBatch(db);
      for (const p of products) {
        batch.set(doc(db, path, p.id), sanitizePayload(p), { merge: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteProduct(productId: string): Promise<void> {
    const path = 'products';
    try {
      await deleteDoc(doc(db, path, productId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${productId}`);
    }
  },

  listenProducts(onData: (products: Product[]) => void): Unsubscribe {
    const path = 'products';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Product);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Transactions
  async saveTransaction(tx: Transaction): Promise<void> {
    const path = 'transactions';
    try {
      await setDoc(doc(db, path, tx.id), sanitizePayload(tx));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${tx.id}`);
    }
  },

  listenTransactions(onData: (transactions: Transaction[]) => void): Unsubscribe {
    const path = 'transactions';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Transaction);
        list.sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Customers
  async saveCustomer(customer: Customer): Promise<void> {
    const path = 'customers';
    try {
      await setDoc(doc(db, path, customer.id), sanitizePayload(customer), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${customer.id}`);
    }
  },

  async deleteCustomer(customerId: string): Promise<void> {
    const path = 'customers';
    try {
      await deleteDoc(doc(db, path, customerId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${customerId}`);
    }
  },

  listenCustomers(onData: (customers: Customer[]) => void): Unsubscribe {
    const path = 'customers';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Customer);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Suppliers
  async saveSupplier(supplier: Supplier): Promise<void> {
    const path = 'suppliers';
    try {
      await setDoc(doc(db, path, supplier.id), sanitizePayload(supplier), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${supplier.id}`);
    }
  },

  async deleteSupplier(supplierId: string): Promise<void> {
    const path = 'suppliers';
    try {
      await deleteDoc(doc(db, path, supplierId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${supplierId}`);
    }
  },

  listenSuppliers(onData: (suppliers: Supplier[]) => void): Unsubscribe {
    const path = 'suppliers';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Supplier);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Expenses
  async saveExpense(expense: Expense): Promise<void> {
    const path = 'expenses';
    try {
      await setDoc(doc(db, path, expense.id), sanitizePayload(expense), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${expense.id}`);
    }
  },

  async deleteExpense(id: string): Promise<void> {
    const path = 'expenses';
    try {
      await deleteDoc(doc(db, path, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
    }
  },

  listenExpenses(onData: (expenses: Expense[]) => void): Unsubscribe {
    const path = 'expenses';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Expense);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Maintenance Orders
  async saveMaintenanceOrder(order: MaintenanceOrder): Promise<void> {
    const path = 'maintenance';
    try {
      await setDoc(doc(db, path, order.id), sanitizePayload(order), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${order.id}`);
    }
  },

  async deleteMaintenanceOrder(orderId: string): Promise<void> {
    const path = 'maintenance';
    try {
      await deleteDoc(doc(db, path, orderId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${orderId}`);
    }
  },

  listenMaintenanceOrders(onData: (orders: MaintenanceOrder[]) => void): Unsubscribe {
    const path = 'maintenance';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MaintenanceOrder);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Sales Invoices
  async saveSaleInvoice(invoice: SaleInvoice): Promise<void> {
    const path = 'sales';
    try {
      await setDoc(doc(db, path, invoice.id), sanitizePayload(invoice), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${invoice.id}`);
    }
  },

  listenSalesInvoices(onData: (invoices: SaleInvoice[]) => void): Unsubscribe {
    const path = 'sales';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SaleInvoice);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Purchase Invoices
  async savePurchaseInvoice(invoice: PurchaseInvoice): Promise<void> {
    const path = 'purchases';
    try {
      await setDoc(doc(db, path, invoice.id), sanitizePayload(invoice), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${invoice.id}`);
    }
  },

  async deletePurchaseInvoice(invoiceId: string): Promise<void> {
    const path = 'purchases';
    try {
      await deleteDoc(doc(db, path, invoiceId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${invoiceId}`);
    }
  },

  listenPurchaseInvoices(onData: (invoices: PurchaseInvoice[]) => void): Unsubscribe {
    const path = 'purchases';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PurchaseInvoice);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Fawry Transactions
  async saveFawryTransaction(tx: FawryTransaction): Promise<void> {
    const path = 'fawry_transactions';
    try {
      await setDoc(doc(db, path, tx.id), sanitizePayload(tx), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${tx.id}`);
    }
  },

  listenFawryTransactions(onData: (txs: FawryTransaction[]) => void): Unsubscribe {
    const path = 'fawry_transactions';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FawryTransaction);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Daily Closings
  async saveDailyClosing(closing: DailyShiftClosing): Promise<void> {
    const path = 'daily_closings';
    try {
      await setDoc(doc(db, path, closing.id), sanitizePayload(closing), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${closing.id}`);
    }
  },

  listenDailyClosings(onData: (closings: DailyShiftClosing[]) => void): Unsubscribe {
    const path = 'daily_closings';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DailyShiftClosing);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Commission Rules (قواعد العمولات المرنة)
  async saveCommissionRule(rule: CommissionRule): Promise<void> {
    const path = 'commission_rules';
    try {
      await setDoc(doc(db, path, rule.id), sanitizePayload(rule), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${rule.id}`);
    }
  },

  async saveCommissionRules(rules: CommissionRule[]): Promise<void> {
    const path = 'commission_rules';
    try {
      const batch = writeBatch(db);
      for (const r of rules) {
        batch.set(doc(db, path, r.id), sanitizePayload(r), { merge: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteCommissionRule(ruleId: string): Promise<void> {
    const path = 'commission_rules';
    try {
      await deleteDoc(doc(db, path, ruleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${ruleId}`);
    }
  },

  listenCommissionRules(onData: (rules: CommissionRule[]) => void): Unsubscribe {
    const path = 'commission_rules';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CommissionRule);
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Audit Logs (Immutable, append-only)
  async saveAuditLog(log: AuditLog): Promise<void> {
    const path = 'audit_logs';
    try {
      const ref = doc(db, path, log.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, sanitizePayload(log));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${log.id}`);
    }
  },

  listenAuditLogs(onData: (logs: AuditLog[]) => void): Unsubscribe {
    const path = 'audit_logs';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AuditLog);
        list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Admin Profile & Identity
  async saveAdmin(adminData: { uid: string; email: string; name: string; role: string; updatedAt: string }): Promise<void> {
    const path = 'admins';
    try {
      await setDoc(doc(db, path, adminData.uid), sanitizePayload(adminData), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${adminData.uid}`);
    }
  },

  async getAdmin(uid: string): Promise<any | null> {
    const path = 'admins';
    try {
      const snap = await getDoc(doc(db, path, uid));
      return snap.exists() ? snap.data() : null;
    } catch (error) {
      const errStr = error instanceof Error ? error.message : String(error);
      if (errStr.includes('offline') || errStr.includes('client is offline')) {
        console.warn('Firestore offline while fetching admin info, falling back to local session');
        return null;
      }
      handleFirestoreError(error, OperationType.GET, `${path}/${uid}`);
      return null;
    }
  },

  // Users Management
  async saveUser(user: User): Promise<void> {
    const path = 'users';
    try {
      await setDoc(doc(db, path, user.id), sanitizePayload(user), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${user.id}`);
    }
  },

  async deleteUser(userId: string): Promise<void> {
    const path = 'users';
    try {
      await deleteDoc(doc(db, path, userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${userId}`);
    }
  },

  listenUsers(onData: (users: User[]) => void): Unsubscribe {
    const path = 'users';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as User);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Returns Management
  async saveReturnRecord(record: ReturnRecord): Promise<void> {
    const path = 'returns';
    try {
      await setDoc(doc(db, path, record.id), sanitizePayload(record), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${record.id}`);
    }
  },

  listenReturnRecords(onData: (records: ReturnRecord[]) => void): Unsubscribe {
    const path = 'returns';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ReturnRecord);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Pre-Opening & Historical Setup
  async savePreOpeningEntry(entry: PreOpeningEntry): Promise<void> {
    const path = 'pre_opening';
    try {
      await setDoc(doc(db, path, entry.id), sanitizePayload(entry), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${entry.id}`);
    }
  },

  async savePreOpeningEntries(entries: PreOpeningEntry[]): Promise<void> {
    const path = 'pre_opening';
    try {
      const batch = writeBatch(db);
      for (const entry of entries) {
        batch.set(doc(db, path, entry.id), sanitizePayload(entry), { merge: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  listenPreOpeningEntries(onData: (entries: PreOpeningEntry[]) => void): Unsubscribe {
    const path = 'pre_opening';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PreOpeningEntry);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Categories (إدارة التصنيفات الرئيسية)
  async saveCategory(category: CategoryItem): Promise<void> {
    const path = 'categories';
    try {
      await setDoc(doc(db, path, category.id), sanitizePayload(category), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${category.id}`);
    }
  },

  async saveCategories(categories: CategoryItem[]): Promise<void> {
    const path = 'categories';
    try {
      const batch = writeBatch(db);
      for (const cat of categories) {
        batch.set(doc(db, path, cat.id), sanitizePayload(cat), { merge: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteCategory(categoryId: string): Promise<void> {
    const path = 'categories';
    try {
      await deleteDoc(doc(db, path, categoryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${categoryId}`);
    }
  },

  listenCategories(onData: (cats: CategoryItem[]) => void): Unsubscribe {
    const path = 'categories';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list: CategoryItem[] = [];
        snap.forEach((d) => list.push(d.data() as CategoryItem));
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Expense Categories (إدارة تصنيفات وأنواع المصروفات)
  async saveExpenseCategory(category: ExpenseCategoryItem): Promise<void> {
    const path = 'expense_categories';
    try {
      await setDoc(doc(db, path, category.id), sanitizePayload(category), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/${category.id}`);
    }
  },

  async saveExpenseCategories(categories: ExpenseCategoryItem[]): Promise<void> {
    const path = 'expense_categories';
    try {
      const batch = writeBatch(db);
      for (const cat of categories) {
        batch.set(doc(db, path, cat.id), sanitizePayload(cat), { merge: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteExpenseCategory(categoryId: string): Promise<void> {
    const path = 'expense_categories';
    try {
      await deleteDoc(doc(db, path, categoryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/${categoryId}`);
    }
  },

  listenExpenseCategories(onData: (cats: ExpenseCategoryItem[]) => void): Unsubscribe {
    const path = 'expense_categories';
    return onSnapshot(
      collection(db, path),
      (snap) => {
        const list: ExpenseCategoryItem[] = [];
        snap.forEach((d) => list.push(d.data() as ExpenseCategoryItem));
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  // Seed initial data if database is empty
  async seedIfEmpty(initialAccounts: Account[], initialUsers: User[], initialSettings: ShopSettings): Promise<void> {
    try {
      const snap = await getDocs(collection(db, 'accounts'));
      if (snap.empty) {
        console.log('Seeding initial clean store state to Firestore...');
        const batch = writeBatch(db);
        for (const acc of initialAccounts) {
          batch.set(doc(db, 'accounts', acc.id), sanitizePayload(acc));
        }
        for (const u of initialUsers) {
          batch.set(doc(db, 'users', u.id), sanitizePayload(u));
        }
        await batch.commit();
      }
    } catch (e) {
      console.warn('Seed skipped or pending auth:', e);
    }
  },

  // Wipes all mock / test business data permanently from Firestore with owner authorization
  async wipeAllTestData(ownerEmail?: string | null): Promise<{ success: boolean; deletedSummary: Record<string, number> }> {
    const OWNER_EMAIL = 'mahmoudaltayar35@gmail.com';
    const currentEmail = (ownerEmail || auth.currentUser?.email || '').toLowerCase().trim();
    if (currentEmail && currentEmail !== OWNER_EMAIL) {
      throw new Error('غير مصرح لك بتصفير البيانات، فقط مالك المتجر المعتمد هو المصرح له.');
    }

    const collectionsToPurge = [
      'sales',
      'sales_invoices',
      'purchases',
      'purchase_invoices',
      'returns',
      'return_records',
      'products',
      'customers',
      'suppliers',
      'expenses',
      'maintenance',
      'transactions',
      'fawry_transactions',
      'daily_closings',
      'pre_opening',
      'expense_categories',
    ];

    const deletedSummary: Record<string, number> = {};

    for (const colName of collectionsToPurge) {
      try {
        const snap = await getDocs(collection(db, colName));
        deletedSummary[colName] = snap.size;
        if (!snap.empty) {
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 450) {
            const batch = writeBatch(db);
            const chunk = docs.slice(i, i + 450);
            for (const d of chunk) {
              batch.delete(doc(db, colName, d.id));
            }
            await batch.commit();
          }
        }
      } catch (err) {
        console.warn(`Purge collection ${colName} notice:`, err);
      }
    }

    // Zero out baseline financial accounts
    const baselineAccounts: Account[] = [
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
        type: 'fawry',
        balance: 0,
        initialBalance: 0,
        accountNumber: 'FAWRY-MAIN',
        notes: 'حساب فوري الأساسي للفواتير والخدمات والمرافق العامة',
        color: '#f59e0b',
      },
      {
        id: 'acc_fawry_hawa',
        name: 'فوري: كارت والهوا',
        type: 'fawry',
        balance: 0,
        initialBalance: 0,
        accountNumber: 'FAWRY-HAWA',
        notes: 'رصيد فوري المخصص لشحن الكروت والباقات الهوائية',
        color: '#06b6d4',
      },
      {
        id: 'acc_fawry_cashout',
        name: 'فوري: الكاش أوت',
        type: 'fawry',
        balance: 0,
        initialBalance: 0,
        accountNumber: 'FAWRY-CASHOUT',
        notes: 'حساب سحب الكاش والفيزا عبر ماكينة فوري POS',
        color: '#8b5cf6',
      },
      {
        id: 'acc_yellow_card',
        name: 'الكارت الأصفر (خارجي)',
        type: 'bank',
        balance: 0,
        initialBalance: 0,
        accountNumber: 'YELLOW-CARD',
        notes: 'حساب الكارت الأصفر الخارجي المستقل للتحويل للرئيسي (0 رسوم)',
        color: '#eab308',
      },
    ];

    try {
      const accSnap = await getDocs(collection(db, 'accounts'));
      const batch = writeBatch(db);
      for (const d of accSnap.docs) {
        if (!baselineAccounts.some(b => b.id === d.id)) {
          batch.delete(doc(db, 'accounts', d.id));
        }
      }
      for (const bAcc of baselineAccounts) {
        batch.set(doc(db, 'accounts', bAcc.id), sanitizePayload(bAcc));
      }
      await batch.commit();
    } catch (e) {
      console.warn('Accounts reset error:', e);
    }

    // Reset store settings to clean uninitialized state
    try {
      await setDoc(doc(db, 'store_settings', 'general'), {
        shopName: 'الهلال ستور - EL HELAL STORE',
        shopPhone: '01012345678',
        shopAddress: 'محل الهلال ستور للموبايل والإكسسوارات والصيانة',
        isInitialSetupCompleted: false,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    } catch (e) {
      console.warn('Store settings reset error:', e);
    }

    return { success: true, deletedSummary };
  },
};
