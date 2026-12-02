export type AccountType = 
  | 'cash' 
  | 'vodafone_cash' 
  | 'instapay' 
  | 'fawry' 
  | 'fawry_main'     // الحساب الرئيسي لماكينة فوري
  | 'fawry_hawa'     // كارت هوا
  | 'fawry_cashout'  // كاش أوت ومشتريات (سحب فيزا)
  | 'fawry_yellow'   // الكارت الأصفر (سحب ATM)
  | 'bank' 
  | 'other';

export type CommissionType = 'percentage' | 'fixed' | 'per_thousand';
export type ServiceCategory = 'vodafone_cash' | 'instapay' | 'fawry' | 'visa_cash_out' | 'other';
export type OperationType = 'cash_in' | 'cash_out' | 'transfer' | 'all';

export interface CommissionRule {
  id: string;
  name: string;
  serviceCategory: ServiceCategory; // فودافون كاش، إنستاباي، فوري، سحب فيزا
  operationType: OperationType;      // إيداع، سحب، تحويل، الكل
  commissionType: CommissionType;   // نسبة مئوية، مبلغ ثابت، لكل 1000 جنيه
  value: number;                    // القيمة (مثلاً 1.5% أو 10 ج.م أو 15 ج.م لكل ألف)
  minCommission?: number;           // حد أدنى للعمولة
  maxCommission?: number;           // حد أقصى للعمولة
  specificAccountId?: string;       // لمحفظة معينة فقط (اختياري)
  specificCustomerId?: string;      // لعميل معين فقط (اختياري)
  isExempt?: boolean;               // إعفاء عميل معين من العمولة (0 عمولة)
  isActive: boolean;
  notes?: string;
  createdAt: string;
}

export type DebtCategory = 'goods' | 'cash_advance' | 'wallet_transfer' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  initialBalance: number;
  accountNumber?: string;
  isPersonal?: boolean;
  isArchived?: boolean;
  allowNegativeBalance?: boolean; // السماح بالرصيد السالب بشكل صريح
  notes?: string;
  color?: string;
}

export type TransactionType =
  | 'sale'
  | 'sale_return'      // مرتجع مبيعات
  | 'purchase'
  | 'purchase_return'  // مرتجع مشتريات
  | 'cash_in'          // إيداع محفظة (العميل أعطى كاش والمحل حول من محفظته)
  | 'cash_out'         // سحب محفظة (العميل حول للمحل والمحل أعطاه كاش)
  | 'transfer'         // تحويل بين الحسابات
  | 'fawry'            // خدمة فوري
  | 'fawry_transfer'   // تحويل داخلي بين حسابات فوري
  | 'maintenance'      // تحصيل صيانة
  | 'debt_payment'     // سداد دين عميل أو مورد
  | 'expense'          // مصروف
  | 'adjustment'       // تسوية رصيد
  | 'personal_drawing' // مسحوبات شخصية
  | 'personal_deposit';// إيداع شخصي

export interface Transaction {
  id: string;
  date: string;
  type: TransactionType;
  accountId: string;          // الحساب الرئيسي المتأثر
  toAccountId?: string;       // في حالة التحويل بين الحسابات
  amount: number;             // المبلغ الأساسي
  commission?: number;        // عمولة المحل (ربح)
  fee?: number;               // رسوم شركة الخدمة (تكلفة)
  netProfit?: number;         // صافي الربح من العملية
  isPersonal?: boolean;       // حركة شخصية لا تدخل في أرباح المحل
  referenceNo?: string;       // رقم المرجع أو كود التحويل
  customerId?: string;
  customerName?: string;
  supplierId?: string;
  supplierName?: string;
  orderId?: string;           // رقم الفاتورة أو أمر الصيانة
  isGovernment?: boolean;     // معاملة حكومية غير قابلة للإلغاء
  notes?: string;
  userId: string;
  userName: string;
  createdAt: string;
  status: 'completed' | 'cancelled' | 'reconciled';
  isRolledBack?: boolean;     // هل تم التراجع عن العملية
  rollbackReason?: string;    // سبب التراجع
  rolledBackAt?: string;      // تاريخ التراجع
  rolledBackBy?: string;      // المستخدم الذي تراجع عن العملية
  cashDelta?: number;         // صافي التأثير المالي على الخزنة النقدية
  walletDelta?: number;       // صافي التأثير على المحفظة
  debtDelta?: number;         // صافي التأثير على ديون العميل
  debtCategory?: DebtCategory; // تصنيف المديونية (بضاعة، سلفة نقدية، تحويل محفظة، أخرى)
  customDebtDescription?: string; // وصف مخصص للمديونية (عند اختيار أخرى / وصف مخصص)
}

export type ProductCategory =
  | 'earbuds'       // إيربودز
  | 'cables'        // كابلات
  | 'covers'        // كفرات
  | 'chargers'      // شواحن
  | 'screens'       // اسكرينات
  | 'phones'        // موبايلات
  | 'accessories'   // إكسسوارات أخرى
  | 'spare_parts'   // قطع غيار
  | 'other'         // أخرى
  | string;

export interface CategoryItem {
  id: string;
  name: string;        // اسم التصنيف بالعربية (مثل: إيربودز، كابلات، كفرات)
  code: string;        // كود التصنيف (مثل: earbuds, cables)
  icon?: string;
  color?: string;
  itemCount?: number;
  isCustom?: boolean;
  createdAt?: string;
}

export const DEFAULT_PRODUCT_CATEGORIES: CategoryItem[] = [
  { id: 'cat_earbuds', name: 'إيربودز', code: 'earbuds', icon: 'Headphones', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
  { id: 'cat_cables', name: 'كابلات', code: 'cables', icon: 'Cable', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  { id: 'cat_covers', name: 'كفرات', code: 'covers', icon: 'Shield', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  { id: 'cat_chargers', name: 'شواحن', code: 'chargers', icon: 'Zap', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  { id: 'cat_screens', name: 'اسكرينات', code: 'screens', icon: 'Smartphone', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' },
  { id: 'cat_phones', name: 'موبايلات', code: 'phones', icon: 'Phone', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
  { id: 'cat_accessories', name: 'إكسسوارات أخرى', code: 'accessories', icon: 'Sparkles', color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' },
  { id: 'cat_spare_parts', name: 'قطع غيار', code: 'spare_parts', icon: 'Wrench', color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' },
  { id: 'cat_other', name: 'أخرى', code: 'other', icon: 'Layers', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' },
];

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  barcode?: string;
  purchaseCost: number;      // تكلفة الشراء (متوسط التكلفة)
  sellingPrice: number;      // سعر البيع للجمهور
  stockQuantity: number;     // الكمية المتاحة
  minAlertStock: number;     // حد التنبيه
  supplierId?: string;
  supplierName?: string;
  imeiOrSerial?: string;     // اختياري للموبايلات
  isArchived?: boolean;      // أرشفة الصنف وإخفاؤه دون إفساد الفواتير القديمة
  archivedAt?: string;       // تاريخ الأرشفة
  notes?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  balanceDebt: number;       // المديونية المستحقة على العميل للمحل
  initialDebt?: number;      // مديونية افتتاحية
  initialDebtCategory?: DebtCategory; // بضاعة، سلفة نقدية، تحويل محفظة، أخرى
  initialDebtCustomDescription?: string; // وصف مخصص للمديونية الافتتاحية
  isArchived?: boolean;      // تعطيل الحساب لحماية السجل المالي
  notes?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  balanceDue: number;        // المبلغ المستحق للمورد على المحل
  initialDebt?: number;      // مديونية افتتاحية مستحقة للمورد
  notes?: string;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  total: number;
}

export interface InvoiceEditLog {
  id?: string;
  editedAt?: string;
  timestamp?: string;
  date?: string;
  editedBy: string;
  reason: string;
  previousValues?: {
    items?: any[];
    total: number;
    paidAmount: number;
    remainingDebtOrDue: number;
    profit?: number;
  };
  previousState?: {
    items?: any[];
    total: number;
    paidAmount: number;
    remainingDebtOrDue: number;
    profit?: number;
  };
  newValues?: {
    items?: any[];
    total: number;
    paidAmount: number;
    remainingDebtOrDue: number;
    profit?: number;
  };
  newState?: {
    items?: any[];
    total: number;
    paidAmount: number;
    remainingDebtOrDue: number;
    profit?: number;
  };
  adjustmentsSummary: string;
}

export interface ReturnItemRecord {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  condition: 'good' | 'damaged'; // good: يعود للمخزون الصالح للبيع; damaged: تالف/هالك
}

export interface ReturnRecord {
  id: string;
  returnNumber: string;
  type: 'sale_return' | 'purchase_return';
  originalInvoiceId: string;
  originalInvoiceNumber: string;
  date: string;
  partyId?: string; // customerId or supplierId
  partyName?: string;
  items: ReturnItemRecord[];
  totalRefundAmount: number;
  refundMethod: 'cash_refund' | 'debt_reduction' | 'wallet';
  refundAccountId?: string;
  approvedBy: string;
  approvalStatus: 'approved' | 'pending';
  reason?: string;
  notes?: string;
  createdAt: string;
}

export interface SaleInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  remainingDebt: number;
  paymentMethod: 'cash' | 'vodafone_cash' | 'instapay' | 'split' | 'debt';
  paymentAccountId: string;
  splitPayments?: { accountId: string; amount: number }[];
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  profit: number;
  userId: string;
  userName: string;
  notes?: string;
  isReturned?: boolean;
  editHistory?: InvoiceEditLog[];
  returnRecords?: ReturnRecord[];
  shiftId?: string;
  isShiftClosed?: boolean;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  sellingPrice?: number;
  total: number;
}

export interface PurchaseInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  remainingDue: number;
  paymentAccountId: string;
  notes?: string;
  userId: string;
  userName: string;
  isReturned?: boolean;
  editHistory?: InvoiceEditLog[];
  returnRecords?: ReturnRecord[];
  shiftId?: string;
  isShiftClosed?: boolean;
}

export type HistoricalPaymentCategory =
  | 'operating_expense'      // مصروفات تشغيل (إيجار، كهرباء)
  | 'fixed_asset'            // أصول وتجهيزات (كاميرات، DVR، مستلزمات)
  | 'other_expense'          // مصروفات أخرى وتأسيس (خط موبايل، خرطوم)
  | 'refundable_deposit'     // تأمينات وأصول مستردة (تأمين ماكينة فوري)
  | 'gamya_account'          // حساب الجمعية (حساب مستقل)
  | 'liability_repayment'    // سداد التزامات (أقساط الموتوسيكل)
  | 'owner_drawing';         // مسحوبات المالك (مصاريف شخصية)

export interface HistoricalPaymentItem {
  id: string;
  title: string;
  category: HistoricalPaymentCategory;
  categoryLabel: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: 'paid' | 'partially_paid' | 'unpaid' | 'refundable';
  date?: string;
  month?: string;
  notes?: string;
  linkedToPreOpeningId?: string;
  isDuplicateAlert?: boolean;
  accountingImpact: string;
}

export type PreOpeningCategory =
  | 'establishment_expense' // مصروفات تأسيس
  | 'fixed_asset'           // أصول وتجهيزات
  | 'refundable_deposit'    // تأمينات مستردة
  | 'liability_payment'     // مدفوعات والتزامات
  | 'opening_inventory';    // مخزون افتتاحي

export type PreOpeningPaymentStatus = 'paid' | 'payable' | 'refundable';

export type PreOpeningFundingSource =
  | 'owner_equity'     // رأس مال المالك / تمويل شخصي
  | 'personal_funds'   // سلفة / تمويل شخصي خارجي
  | 'opening_cash'     // الخزنة الافتتاحية
  | 'deferred_credit'  // آجل / مستحق لمورد أو دائن
  | 'other';           // أخرى

export type PreOpeningItemType =
  | 'establishment_expense' // مصروفات تأسيس
  | 'operating_expense'     // إيجارات، كهرباء، مصاريف تشغيل سابقة
  | 'operating_cost'
  | 'fixed_asset'           // أصول وتجهيزات (ديكور، واجهة، تكييف، أرفف)
  | 'refundable_deposit'    // تأمينات مستردة
  | 'refundable_insurance'  // تأمينات مستردة (تأمين ماكينة فوري، تأمين عداد، تأمين مقر)
  | 'machine_deposit'
  | 'liability_payment'     // مدفوعات والتزامات
  | 'gamya_liability'       // جمعية وأقساط التزامات
  | 'installment_liability'
  | 'opening_inventory'     // مخزون افتتاحي
  | 'borrowed_loan'         // مبالغ مستلفة من أشخاص (قروض دائنين)
  | 'loan_borrowed'
  | 'owner_equity'          // رأس مال صاحب المحل
  | 'other_pre_opening';

export interface PreOpeningEntry {
  id: string;
  type?: PreOpeningItemType;
  category?: PreOpeningCategory;
  title: string;
  amount: number;
  paymentStatus?: PreOpeningPaymentStatus;
  fundingSource?: PreOpeningFundingSource;
  fundingSourceDetail?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  creditorName?: string;
  creditorOrPersonName?: string; // اسم الدائن أو الشخص المستلف منه
  date?: string;
  notes?: string;
  accountingCategory?: 'asset' | 'liability' | 'equity' | 'historical_cost';
  requiresReview?: boolean; // بنود ملتبسة كالجمعيات والقروض
  reviewStatus?: 'reviewed' | 'pending';
  isAmbiguous?: boolean;
  isRefundable?: boolean;
  isSplit?: boolean;
  parentEntryId?: string;
  splitDetails?: {
    originalAmount: number;
    splitReason?: string;
  };
  accountingNotes?: string;
  isPosted?: boolean;
  postedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PreOpeningSummary {
  cashVaultOpening: number;
  walletsOpening: { id: string; name: string; balance: number }[];
  fawryOpening: { id: string; name: string; balance: number }[];
  totalAssets: number;
  totalRefundableDeposits: number;
  totalPreOpeningExpenses: number;
  totalLiabilities: number;
  totalOwnerEquity: number;
  entries: PreOpeningEntry[];
}

export type AIActionType =
  | 'sale'
  | 'purchase'
  | 'expense'
  | 'wallet_cash_in'
  | 'wallet_cash_out'
  | 'fawry_transfer'
  | 'fawry_recharge'
  | 'yellow_card_atm'
  | 'maintenance'
  | 'debt_collection'
  | 'debt_payment'
  | 'add_customer'
  | 'add_customer_debt'
  | 'record_debt'
  | 'add_supplier'
  | 'show_customer_statement'
  | 'adjust_stock'
  | 'return_sale'
  | 'update_sale'
  | 'update_expense'
  | 'cancel_transaction';

export interface AIStagedAction {
  id?: string;
  type?: AIActionType;
  actionType?: AIActionType;
  summary: string;
  payload: any;
  requiresReview?: boolean;
  requiresReason?: boolean;
  impactPreview?: {
    accountsDelta?: Array<{ accountId: string; accountName: string; delta: number }>;
    stockDelta?: Array<{ productId?: string; productName: string; beforeQty?: number; afterQty?: number }>;
    customerDebtDelta?: { customerName: string; beforeDebt?: number; afterDebt?: number };
    supplierDueDelta?: { supplierName: string; beforeDue?: number; afterDue?: number };
    beforeSnapshot?: Record<string, any>;
    afterSnapshot?: Record<string, any>;
  };
  confidenceScore?: number;
  confidence?: number;
  status?: 'pending' | 'approved' | 'rejected';
}

export type MaintenanceStatus =
  | 'received'     // مستلم
  | 'in_progress'  // شغال
  | 'done'         // خلص
  | 'delivered'    // اتسلم
  | 'cancelled';   // ملغي

export type MaintenanceServiceType =
  | 'screen'         // تغيير شاشة
  | 'software'       // Software
  | 'battery'        // بطارية
  | 'charging_port'  // سوكت شحن
  | 'speaker'        // سماعة
  | 'other';         // أي خدمة أخرى

export type MaintenanceLocation = 'internal' | 'external';
export type MaintenanceDeviceState = 'working' | 'dead';

export interface MaintenanceCustomerPayment {
  id: string;
  amount: number;
  paymentKind: 'deposit' | 'partial' | 'full';
  accountId: string;
  accountName: string;
  date: string;
  transactionId: string;
  notes?: string;
  userId: string;
  userName: string;
}

export interface MaintenanceSupplierPayment {
  id: string;
  amount: number;
  supplierId?: string;
  supplierName: string;
  accountId: string;
  accountName: string;
  date: string;
  transactionId: string;
  notes?: string;
  userId: string;
  userName: string;
}

export interface MaintenanceCancellationInfo {
  cancelledAt: string;
  cancelledBy: string;
  reason?: string;
  partResolution?: 'none' | 'returned_to_supplier' | 'not_returned';
  supplierRefundedAmount?: number;
  supplierRefundAccountId?: string;
  supplierDebtReversed?: number;
  lossExpenseAmount?: number;
  lossExpenseId?: string;
  customerPaidBeforeCancel?: number;
  customerRefundedAmount?: number;
  customerRefundAccountId?: string;
  customerKeptAmount?: number;
}

export interface MaintenanceOrder {
  id: string;
  orderNumber: string;
  intakeDate: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  deviceType: string;
  model: string;
  deviceState: MaintenanceDeviceState;
  reportedDefect: string;
  maintenanceType?: MaintenanceServiceType;
  serviceLocation: MaintenanceLocation;
  serviceDetails?: string;
  supplierId?: string;
  supplierName?: string;
  cost: number;
  supplierPaidAmount: number;
  supplierRemainingDue: number;
  supplierPayments: MaintenanceSupplierPayment[];
  customerPrice: number;
  paidAmount: number;
  remainingAmount: number;
  customerPayments: MaintenanceCustomerPayment[];
  remainingDebtRecorded?: boolean;
  profit: number;
  status: MaintenanceStatus;
  statusHistory: {
    status: MaintenanceStatus;
    timestamp: string;
    userId: string;
    userName: string;
    note?: string;
  }[];
  deliveredAt?: string;
  deliveredBy?: string;
  cancellation?: MaintenanceCancellationInfo;
  notes?: string;
  userId: string;
  userName: string;
}

export interface CreateMaintenanceInput {
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  deviceType?: string;
  model?: string;
  deviceState?: MaintenanceDeviceState;
  reportedDefect?: string;
  maintenanceType?: MaintenanceServiceType;
  serviceLocation?: MaintenanceLocation;
  serviceDetails?: string;
  supplierId?: string;
  supplierName?: string;
  cost?: number;
  supplierPaidAmount?: number;
  supplierPaymentAccountId?: string;
  customerPrice?: number;
  paidAmount?: number;
  paymentAccountId?: string;
  notes?: string;
}

export interface CancelMaintenanceInput {
  reason?: string;
  partResolution?: 'none' | 'returned_to_supplier' | 'not_returned';
  supplierRefundedAmount?: number;
  supplierRefundAccountId?: string;
  supplierDebtReversed?: number;
  customerRefundedAmount?: number;
  customerRefundAccountId?: string;
}

export type FawryServiceType =
  | 'recharge'            // شحن رصيد
  | 'package_renewal'     // تجديد باقات
  | 'bill_payment'        // دفع فواتير
  | 'installment'         // سداد أقساط
  | 'visa_cash_out'       // سحب فيزا
  | 'other';              // خدمات أخرى

export interface FawryTransaction {
  id: string;
  serviceType: FawryServiceType;
  serviceTitle: string;
  date: string;
  amount: number;
  collectedFromCustomer: number;
  fawryFeeCost: number;
  shopCommission: number;
  netProfit: number;
  referenceNumber: string;
  accountId: string;      // حساب فوري المخصوم منه
  cashAccountId: string;  // حساب الكاش أو إنستاباي
  visaScenario?: 'above_amount' | 'from_amount' | 'instapay_payout';
  machineFeePaidByCustomer?: number;
  appliedRuleId?: string;
  appliedRuleName?: string;
  notes?: string;
  userId: string;
  userName: string;
  status: 'completed' | 'cancelled';
}

export type FawryAccountKey = 'main' | 'hawa' | 'cashout' | 'yellow_card';

export interface FawryAccountDetail {
  id: string;
  key: FawryAccountKey;
  name: string;
  type: 'fawry_main' | 'fawry_hawa' | 'fawry_cashout' | 'fawry_yellow';
  balance: number;
  initialBalance: number;
  accountNumber?: string;
  allowNegativeBalance: boolean; // الحساب الرئيسي فقط مسموح له بالسالب
  notes?: string;
  color: string;
  category: 'machine_operational' | 'external_card';
  description: string;
}

export interface FawrySystemState {
  main: FawryAccountDetail;
  hawa: FawryAccountDetail;
  cashout: FawryAccountDetail;
  yellowCard: FawryAccountDetail;
  yellow_card: FawryAccountDetail; // للوصول المباشر بواسطة FawryAccountKey
  totalOperationalBalance: number; // الحساب الرئيسي + كارت وهوا + الكاش أوت
  totalYellowCardBalance: number;  // الكارت الأصفر المستقل
  totalFawryLiquidity: number;     // إجمالي سيولة فوري (التشغيلية + الكارت الأصفر)
  accountsList: FawryAccountDetail[];
}

export type ExpenseAccountingType =
  | 'operating'         // مصروف تشغيل دوري (يؤثر على صافي أرباح المحل)
  | 'asset'             // أصل رأسمالي وتجهيزات للمحل
  | 'deposit_security'  // تأمين مسترد (محل / عداد)
  | 'loan_repayment'    // سداد قرض / التزام مالي
  | 'gamya'             // أقساط جمعيات والتزامات دورية
  | 'personal_drawing'  // مسحوبات شخصية للمالك
  | 'pre_opening';      // مصروفات ما قبل الافتتاح والتأسيس

export interface ExpenseCategoryItem {
  id: string;
  name: string;             // اسم التصنيف بالعربية (مثال: إيجار المحل، أدوات صيانة، دعاية وإعلان...)
  code: string;             // كود أو معرف التصنيف
  accountingType: ExpenseAccountingType; // طبيعة المصروف المحاسبية
  isSystem?: boolean;       // هل هو تصنيف أساسي افتراضي
  isActive: boolean;        // نشط أم موقوف
  isArchived?: boolean;     // مؤرشف عند الارتباط بمصروفات سابقة
  createdAt: string;
}

export const DEFAULT_EXPENSE_CATEGORIES: ExpenseCategoryItem[] = [
  { id: 'exp_cat_rent', name: 'إيجار المحل', code: 'rent', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_electricity', name: 'كهرباء وطاقة', code: 'electricity', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_internet', name: 'إنترنت واتصالات', code: 'internet', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_salaries', name: 'رواتب وأجور عاملين', code: 'salaries', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_transport', name: 'شحن ومواصلات', code: 'transport', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_tools', name: 'أدوات ومستلزمات صيانة', code: 'tools', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_hospitality', name: 'ضيافة وبوفيه', code: 'hospitality', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_other', name: 'مصروفات تشغيلية أخرى', code: 'other', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_owner_drawing', name: 'مسحوبات شخصية للمالك', code: 'personal_drawing', accountingType: 'personal_drawing', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_decor_assets', name: 'تجهيزات وديكور وأصول', code: 'assets_decor', accountingType: 'asset', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_shop_deposit', name: 'تأمينات مستردة للمحل', code: 'shop_deposit', accountingType: 'deposit_security', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_loan_gamya', name: 'سداد قروض وأقساط جمعيات', code: 'loans_gamya', accountingType: 'gamya', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'exp_cat_pre_opening', name: 'مصروفات تأسيس قبل الافتتاح', code: 'pre_opening_costs', accountingType: 'pre_opening', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
];

export interface ExpenseEditLog {
  timestamp: string;
  userId: string;
  userName: string;
  reason?: string;
  oldAmount: number;
  newAmount: number;
  oldAccountId: string;
  newAccountId: string;
  oldTitle: string;
  newTitle: string;
}

export interface Expense {
  id: string;
  title: string;
  category: string; // id or code or custom string
  categoryName?: string; // الاسم العربي الكامل للتصنيف
  accountingType?: ExpenseAccountingType; // طبيعة المصروف المحاسبية
  amount: number;
  date: string;
  accountId: string;
  notes?: string;
  userId: string;
  userName: string;
  isPreOpening?: boolean; // هل هو مصروف تأسيس ما قبل الافتتاح
  isRecurring?: boolean; // هل هو مصروف دوري متكرر
  recurringFrequency?: 'daily' | 'weekly' | 'monthly' | 'yearly'; // تكرار الصرف
  nextDueDate?: string; // تاريخ الاستحقاق القادم
  status?: 'active' | 'cancelled'; // حالة المصروف
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  editHistory?: ExpenseEditLog[];
}

export interface DailyShiftClosing {
  id: string;
  shiftNumber: number;
  date: string;
  openedAt: string;
  closedAt: string;
  openedBy: string;
  closedBy: string;
  status: 'open' | 'closed';
  accountsReconciliation: {
    accountId: string;
    accountName: string;
    openingBalance: number;
    cashIn: number;
    cashOut: number;
    expectedBalance: number;
    actualPhysicalBalance: number;
    discrepancy: number; // actual - expected
    notes?: string;
  }[];
  totalSales: number;
  totalPurchases: number;
  totalExpenses: number;
  totalCommissions: number;
  totalMaintenanceProfit: number;
  netProfit: number;
  notes?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  category: 'auth' | 'sales' | 'purchases' | 'wallets' | 'maintenance' | 'closing' | 'adjustment' | 'system' | 'users' | 'inventory' | 'suppliers' | 'customers';
  referenceId?: string;
  status?: 'success' | 'failure';
  affectedEntity?: string;
  reason?: string;
  source?: 'manual' | 'ai_assistant';
  beforeData?: Record<string, any>;
  afterData?: Record<string, any>;
}

export type UserRole = 'admin' | 'cashier' | 'employee' | 'staff';

export interface UserPermissions {
  // Financial & Reports (المالية والتقارير)
  view_reports: boolean;
  view_profits: boolean;
  view_treasury: boolean;
  execute_collection: boolean;

  // Sales (المبيعات)
  view_sales: boolean;
  create_sale: boolean;
  edit_sale: boolean;
  cancel_sale: boolean;

  // Inventory (المخزون)
  view_inventory: boolean;
  edit_inventory: boolean;

  // Customers & Suppliers (العملاء والموردين)
  view_customers: boolean;
  manage_customers: boolean;

  // Administration (الإدارة والرقابة)
  manage_users: boolean;
  manage_settings: boolean;
  backup_restore: boolean;

  // Backward compatibility legacy aliases
  canViewProfits?: boolean;
  canCloseDay?: boolean;
  canManageUsers?: boolean;
  canViewLocks?: boolean;
  canDoAdjustments?: boolean;
  canEditCommissions?: boolean;
  canManageExpenses?: boolean;
}

export interface User {
  id: string;
  email: string;
  username: string;
  name: string;
  role: UserRole;
  passwordHash?: string;
  pin?: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
  phone?: string;
  permissions: UserPermissions;
}

export interface ShopSettings {
  id?: string;
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  isInitialSetupCompleted: boolean;
  activityStartDate?: string;
  updatedAt?: string;
}

