import React, { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import {
  MaintenanceDeviceState,
  MaintenanceLocation,
  MaintenanceOrder,
  MaintenanceServiceType,
  MaintenanceStatus,
} from '../types';
import {
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
} from '../utils/maintenanceMigration';
import {
  Wrench,
  Plus,
  Search,
  Smartphone,
  User,
  Phone,
  CheckCircle2,
  X,
  AlertTriangle,
  Printer,
  MessageSquare,
  DollarSign,
  Building2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Ban,
  Edit3,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface MaintenanceViewProps {
  onPrintTicket?: (order: MaintenanceOrder) => void;
}

const STATUS_FLOW: MaintenanceStatus[] = ['received', 'in_progress', 'done', 'delivered'];

const SERVICE_TYPES: Array<{ id: MaintenanceServiceType; label: string }> = [
  { id: 'screen', label: 'تغيير شاشة' },
  { id: 'software', label: 'Software' },
  { id: 'battery', label: 'بطارية' },
  { id: 'charging_port', label: 'سوكت شحن' },
  { id: 'speaker', label: 'سماعة' },
  { id: 'other', label: 'أي خدمة أخرى' },
];

const STATUS_BADGE_STYLES: Record<MaintenanceStatus, string> = {
  received: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  in_progress: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  done: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  delivered: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  cancelled: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

const NEXT_STATUS_ACTION: Partial<Record<MaintenanceStatus, { next: MaintenanceStatus; label: string }>> = {
  received: { next: 'in_progress', label: 'بدء العمل (شغال)' },
  in_progress: { next: 'done', label: 'خلصت الصيانة' },
  done: { next: 'delivered', label: 'تسليم العميل (اتسلم)' },
};

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({ onPrintTicket }) => {
  const {
    maintenanceOrders,
    accounts,
    suppliers,
    currentUser,
    createMaintenanceOrder,
    updateMaintenanceStatus,
    updateMaintenanceOrder,
    recordMaintenanceCustomerPayment,
    recordMaintenanceSupplierPayment,
    cancelMaintenanceOrder,
    deleteMaintenanceOrder,
  } = useStore();

  const canViewProfits = currentUser?.permissions?.canViewProfits ?? true;
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const defaultAccountId = activeAccounts.find((a) => a.id === 'acc_cash')?.id || activeAccounts[0]?.id || 'acc_cash';

  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | MaintenanceStatus>('active');
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Intake Modal State
  const [showIntakeModal, setShowIntakeModal] = useState(false);
  const [showIntakeFinancials, setShowIntakeFinancials] = useState(false);
  const [intakeCustomerName, setIntakeCustomerName] = useState('');
  const [intakeCustomerPhone, setIntakeCustomerPhone] = useState('');
  const [intakeDeviceType, setIntakeDeviceType] = useState('');
  const [intakeModel, setIntakeModel] = useState('');
  const [intakeDeviceState, setIntakeDeviceState] = useState<MaintenanceDeviceState>('working');
  const [intakeDefect, setIntakeDefect] = useState('');
  const [intakeType, setIntakeType] = useState<MaintenanceServiceType | undefined>(undefined);
  const [intakeLocation, setIntakeLocation] = useState<MaintenanceLocation>('internal');
  const [intakeServiceDetails, setIntakeServiceDetails] = useState('');
  const [intakeSupplierId, setIntakeSupplierId] = useState('');
  const [intakeSupplierName, setIntakeSupplierName] = useState('');
  const [intakeCost, setIntakeCost] = useState('');
  const [intakePaySupplierNow, setIntakePaySupplierNow] = useState(false);
  const [intakeSupplierAccId, setIntakeSupplierAccId] = useState(defaultAccountId);
  const [intakeCustomerPrice, setIntakeCustomerPrice] = useState('');
  const [intakeCustomerPaid, setIntakeCustomerPaid] = useState('');
  const [intakeCustomerAccId, setIntakeCustomerAccId] = useState(defaultAccountId);

  // Detail / Edit Modal State
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const selectedOrder = useMemo(
    () => maintenanceOrders.find((o) => o.id === detailOrderId) || null,
    [maintenanceOrders, detailOrderId]
  );
  const [editForm, setEditForm] = useState<{
    customerName: string;
    customerPhone: string;
    deviceType: string;
    model: string;
    deviceState: MaintenanceDeviceState;
    reportedDefect: string;
    maintenanceType?: MaintenanceServiceType;
    serviceLocation: MaintenanceLocation;
    serviceDetails: string;
    supplierId: string;
    supplierName: string;
    cost: string;
    customerPrice: string;
    notes: string;
  } | null>(null);

  // Customer Payment Modal
  const [custPayOrder, setCustPayOrder] = useState<MaintenanceOrder | null>(null);
  const [custPayAmount, setCustPayAmount] = useState('');
  const [custPayAccountId, setCustPayAccountId] = useState(defaultAccountId);
  const [custPayKind, setCustPayKind] = useState<'deposit' | 'partial' | 'full'>('partial');
  const [custPayMarkDelivered, setCustPayMarkDelivered] = useState(false);
  const [custPayRecordDebt, setCustPayRecordDebt] = useState(false);

  // Supplier Payment Modal
  const [supPayOrder, setSupPayOrder] = useState<MaintenanceOrder | null>(null);
  const [supPayAmount, setSupPayAmount] = useState('');
  const [supPayAccountId, setSupPayAccountId] = useState(defaultAccountId);
  const [supPaySupplierId, setSupPaySupplierId] = useState('');
  const [supPaySupplierName, setSupPaySupplierName] = useState('');
  const [supPayNotes, setSupPayNotes] = useState('');

  // Cancel Modal
  const [cancelOrder, setCancelOrder] = useState<MaintenanceOrder | null>(null);
  const [cancelPartRes, setCancelPartRes] = useState<'returned_to_supplier' | 'not_returned'>('returned_to_supplier');
  const [cancelSupRefundAmt, setCancelSupRefundAmt] = useState('');
  const [cancelSupRefundAccId, setCancelSupRefundAccId] = useState(defaultAccountId);
  const [cancelSupDebtRev, setCancelSupDebtRev] = useState('');
  const [cancelCustRefundAmt, setCancelCustRefundAmt] = useState('');
  const [cancelCustRefundAccId, setCancelCustRefundAccId] = useState(defaultAccountId);
  const [cancelReason, setCancelReason] = useState('');

  const showMsg = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const resetIntakeForm = () => {
    setIntakeCustomerName('');
    setIntakeCustomerPhone('');
    setIntakeDeviceType('');
    setIntakeModel('');
    setIntakeDeviceState('working');
    setIntakeDefect('');
    setIntakeType(undefined);
    setIntakeLocation('internal');
    setIntakeServiceDetails('');
    setIntakeSupplierId('');
    setIntakeSupplierName('');
    setIntakeCost('');
    setIntakePaySupplierNow(false);
    setIntakeSupplierAccId(defaultAccountId);
    setIntakeCustomerPrice('');
    setIntakeCustomerPaid('');
    setIntakeCustomerAccId(defaultAccountId);
    setShowIntakeFinancials(false);
  };

  const openDetailModal = (order: MaintenanceOrder) => {
    setDetailOrderId(order.id);
    setEditForm({
      customerName: order.customerName === 'عميل نقدي' ? '' : order.customerName,
      customerPhone: order.customerPhone || '',
      deviceType: order.deviceType || '',
      model: order.model || '',
      deviceState: order.deviceState || 'working',
      reportedDefect: order.reportedDefect || '',
      maintenanceType: order.maintenanceType,
      serviceLocation: order.serviceLocation || 'internal',
      serviceDetails: order.serviceDetails || '',
      supplierId: order.supplierId || '',
      supplierName: order.supplierName || '',
      cost: order.cost ? String(order.cost) : '',
      customerPrice: order.customerPrice ? String(order.customerPrice) : '',
      notes: order.notes || '',
    });
  };

  const openCustomerPayModal = (order: MaintenanceOrder, forDelivery: boolean = false) => {
    const rem = Math.max(0, Number(order.remainingAmount || 0));
    setCustPayOrder(order);
    setCustPayAmount(rem > 0 ? String(rem) : '');
    setCustPayAccountId(defaultAccountId);
    setCustPayKind(rem > 0 && order.paidAmount > 0 ? 'full' : order.paidAmount === 0 && !forDelivery ? 'deposit' : 'full');
    setCustPayMarkDelivered(forDelivery);
    setCustPayRecordDebt(false);
  };

  const openSupplierPayModal = (order: MaintenanceOrder) => {
    const due = Math.max(0, Number(order.supplierRemainingDue || 0));
    const fallbackAmt = due > 0 ? due : Number(order.cost || 0);
    setSupPayOrder(order);
    setSupPayAmount(fallbackAmt > 0 ? String(fallbackAmt) : '');
    setSupPayAccountId(defaultAccountId);
    setSupPaySupplierId(order.supplierId || '');
    setSupPaySupplierName(order.supplierName || '');
    setSupPayNotes('');
  };

  const openCancelModal = (order: MaintenanceOrder) => {
    const supPaid = Number(order.supplierPaidAmount || 0);
    const supDue = Math.max(0, Number(order.supplierRemainingDue || 0));
    const lastSupAcc = order.supplierPayments?.[order.supplierPayments.length - 1]?.accountId || defaultAccountId;
    const custPaid = Number(order.paidAmount || 0);
    const lastCustAcc = order.customerPayments?.[order.customerPayments.length - 1]?.accountId || defaultAccountId;

    setCancelOrder(order);
    setCancelPartRes('returned_to_supplier');
    setCancelSupRefundAmt(supPaid > 0 ? String(supPaid) : '0');
    setCancelSupRefundAccId(lastSupAcc);
    setCancelSupDebtRev(supDue > 0 ? String(supDue) : '0');
    setCancelCustRefundAmt(custPaid > 0 ? String(custPaid) : '0');
    setCancelCustRefundAccId(lastCustAcc);
    setCancelReason('');
  };

  const handleIntakeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = Math.max(0, parseFloat(intakeCost) || 0);
    const custPriceNum = Math.max(0, parseFloat(intakeCustomerPrice) || 0);
    const custPaidNum = Math.max(0, parseFloat(intakeCustomerPaid) || 0);

    const order = createMaintenanceOrder({
      customerName: intakeCustomerName,
      customerPhone: intakeCustomerPhone,
      deviceType: intakeDeviceType,
      model: intakeModel,
      deviceState: intakeDeviceState,
      reportedDefect: intakeDefect,
      maintenanceType: intakeType,
      serviceLocation: intakeLocation,
      serviceDetails: intakeServiceDetails,
      supplierId: intakeSupplierId || undefined,
      supplierName: intakeSupplierName || undefined,
      cost: costNum,
      supplierPaidAmount: intakePaySupplierNow ? costNum : 0,
      supplierPaymentAccountId: intakePaySupplierNow ? intakeSupplierAccId : undefined,
      customerPrice: custPriceNum,
      paidAmount: custPaidNum,
      paymentAccountId: custPaidNum > 0 ? intakeCustomerAccId : undefined,
    });

    setShowIntakeModal(false);
    resetIntakeForm();
    showMsg(`تم استلام الجهاز بنجاح (${order.orderNumber})`);
  };

  const handleSaveDetailEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !editForm) return;
    updateMaintenanceOrder(selectedOrder.id, {
      customerName: editForm.customerName.trim() || 'عميل نقدي',
      customerPhone: editForm.customerPhone.trim(),
      deviceType: editForm.deviceType.trim(),
      model: editForm.model.trim(),
      deviceState: editForm.deviceState,
      reportedDefect: editForm.reportedDefect.trim(),
      maintenanceType: editForm.maintenanceType,
      serviceLocation: editForm.serviceLocation,
      serviceDetails: editForm.serviceDetails.trim() || undefined,
      supplierId: editForm.supplierId || undefined,
      supplierName: editForm.supplierName.trim() || undefined,
      cost: Math.max(0, parseFloat(editForm.cost) || 0),
      customerPrice: Math.max(0, parseFloat(editForm.customerPrice) || 0),
      notes: editForm.notes.trim() || undefined,
    });
    showMsg(`تم حفظ تعديلات ${selectedOrder.orderNumber}`);
  };

  const handleCustomerPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custPayOrder) return;
    const amt = Math.max(0, parseFloat(custPayAmount) || 0);
    if (amt <= 0 && !custPayMarkDelivered) {
      showMsg('يرجى إدخال مبلغ صحيح أكبر من الصفر', 'error');
      return;
    }

    recordMaintenanceCustomerPayment(custPayOrder.id, {
      amount: amt,
      accountId: custPayAccountId,
      paymentKind: custPayKind,
      markAsDelivered: custPayMarkDelivered,
      recordRemainingAsDebt: custPayRecordDebt,
    });

    showMsg(
      custPayMarkDelivered
        ? `تم تسليم الجهاز (${custPayOrder.orderNumber})${amt > 0 ? ` وتحصيل ${amt} ج.م` : ''}`
        : `تم تسجيل دفعة العميل (${amt} ج.م)`
    );
    setCustPayOrder(null);
  };

  const handleSupplierPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supPayOrder) return;
    const amt = Math.max(0, parseFloat(supPayAmount) || 0);
    if (amt <= 0) {
      showMsg('يرجى إدخال مبلغ سداد صحيح أكبر من الصفر', 'error');
      return;
    }

    recordMaintenanceSupplierPayment(supPayOrder.id, {
      amount: amt,
      accountId: supPayAccountId,
      supplierId: supPaySupplierId || undefined,
      supplierName: supPaySupplierName.trim() || undefined,
      notes: supPayNotes.trim() || undefined,
    });

    showMsg(`تم سداد ${amt} ج.م للمورد وربطها بأمر ${supPayOrder.orderNumber}`);
    setSupPayOrder(null);
  };

  const handleCancelConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelOrder) return;
    const hasPart = Number(cancelOrder.cost || 0) > 0 || Number(cancelOrder.supplierPaidAmount || 0) > 0;
    const res = cancelMaintenanceOrder(cancelOrder.id, {
      reason: cancelReason,
      partResolution: hasPart ? cancelPartRes : 'none',
      supplierRefundedAmount:
        hasPart && cancelPartRes === 'returned_to_supplier'
          ? Math.max(0, parseFloat(cancelSupRefundAmt) || 0)
          : 0,
      supplierRefundAccountId: cancelSupRefundAccId,
      supplierDebtReversed:
        hasPart && cancelPartRes === 'returned_to_supplier'
          ? Math.max(0, parseFloat(cancelSupDebtRev) || 0)
          : 0,
      customerRefundedAmount:
        Number(cancelOrder.paidAmount || 0) > 0
          ? Math.max(0, parseFloat(cancelCustRefundAmt) || 0)
          : 0,
      customerRefundAccountId: cancelCustRefundAccId,
    });

    if (!res.success) {
      showMsg(res.error || 'تعذر الإلغاء', 'error');
      return;
    }

    showMsg(`تم إلغاء الاستلام (${cancelOrder.orderNumber}) وتسوية الحسابات`);
    setCancelOrder(null);
    if (detailOrderId === cancelOrder.id) setDetailOrderId(null);
  };

  const handleQuickAdvance = (order: MaintenanceOrder) => {
    const nextAction = NEXT_STATUS_ACTION[order.status];
    if (!nextAction) return;
    if (nextAction.next === 'delivered') {
      if (order.remainingAmount > 0) {
        openCustomerPayModal(order, true);
      } else {
        recordMaintenanceCustomerPayment(order.id, {
          amount: 0,
          accountId: defaultAccountId,
          markAsDelivered: true,
        });
        showMsg(`تم تسليم الجهاز (${order.orderNumber})`);
      }
    } else {
      updateMaintenanceStatus(order.id, nextAction.next);
      showMsg(`تم تحديث الحالة إلى: ${MAINTENANCE_STATUS_LABELS[nextAction.next]}`);
    }
  };

  const handleWhatsApp = (ord: MaintenanceOrder) => {
    let phone = ord.customerPhone || '';
    if (!phone) {
      const inputPhone = window.prompt('أدخل رقم واتساب العميل:', '01');
      if (!inputPhone) return;
      phone = inputPhone;
    }
    let clean = phone.replace(/[^0-9]/g, '');
    if (clean.startsWith('0')) clean = '2' + clean;
    else if (!clean.startsWith('20') && clean.length === 10) clean = '20' + clean;

    const dev = [ord.deviceType, ord.model].filter(Boolean).join(' ') || 'الجهاز';
    const msg =
      `مرحباً ${ord.customerName}، بخصوص صيانة ${dev} (رقم ${ord.orderNumber}):\n` +
      `الحالة الحالية: ${MAINTENANCE_STATUS_LABELS[ord.status]}\n` +
      (ord.customerPrice > 0 ? `الإجمالي: ${ord.customerPrice} ج.م | المدفوع: ${ord.paidAmount} ج.م | المتبقي: ${ord.remainingAmount} ج.م` : '');
    window.open(`https://wa.me/${clean}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return maintenanceOrders
      .filter((o) => {
        if (statusFilter === 'active') {
          if (o.status === 'delivered' || o.status === 'cancelled') return false;
        } else if (statusFilter !== 'all' && o.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.customerPhone || '').toLowerCase().includes(q) ||
          (o.deviceType || '').toLowerCase().includes(q) ||
          (o.model || '').toLowerCase().includes(q) ||
          (o.reportedDefect || '').toLowerCase().includes(q) ||
          (o.supplierName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.intakeDate).getTime() - new Date(a.intakeDate).getTime());
  }, [maintenanceOrders, statusFilter, searchTerm]);

  const stats = useMemo(() => {
    const activeCount = maintenanceOrders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const customerReceivables = maintenanceOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((s, o) => s + Math.max(0, Number(o.remainingAmount || 0)), 0);
    const supplierPayables = maintenanceOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((s, o) => s + Math.max(0, Number(o.supplierRemainingDue || 0)), 0);
    return { activeCount, customerReceivables, supplierPayables };
  }, [maintenanceOrders]);

  const intakeCostNum = Math.max(0, parseFloat(intakeCost) || 0);
  const intakePriceNum = Math.max(0, parseFloat(intakeCustomerPrice) || 0);
  const intakeProfitPreview = intakePriceNum - intakeCostNum;

  return (
    <div className="space-y-4">
      {/* Toast */}
      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            toast.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="px-2">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white">الصيانة</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              استلام سريع • متابعة الحالة • سداد المورد • تحصيل العميل
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            resetIntakeForm();
            setShowIntakeModal(true);
          }}
          className="w-full sm:w-auto px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>استلام جهاز</span>
        </button>
      </div>

      {/* Compact Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">أجهزة نشطة</div>
          <div className="text-lg font-black text-blue-500 mt-0.5">{stats.activeCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">متبقي على العملاء</div>
          <div className="text-lg font-black text-emerald-500 font-mono mt-0.5">
            {stats.customerReceivables.toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">مستحق للموردين</div>
          <div className="text-lg font-black text-amber-500 font-mono mt-0.5">
            {stats.supplierPayables.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث بالعميل، الهاتف، الجهاز، الموديل، المورد، أو رقم العملية..."
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pr-9 pl-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'active', label: 'نشط' },
            { id: 'received', label: 'مستلم' },
            { id: 'in_progress', label: 'شغال' },
            { id: 'done', label: 'خلص' },
            { id: 'delivered', label: 'اتسلم' },
            { id: 'cancelled', label: 'ملغي' },
            { id: 'all', label: 'الكل' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-3">
        {filteredOrders.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
            لا توجد عمليات صيانة مطابقة للبحث أو الفلتر الحالي.
          </div>
        )}

        {filteredOrders.map((order) => {
          const nextAction = NEXT_STATUS_ACTION[order.status];
          const deviceLabel = [order.deviceType, order.model].filter(Boolean).join(' ') || 'جهاز بدون اسم';
          const isCancelled = order.status === 'cancelled';

          return (
            <div
              key={order.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
            >
              {/* Card Top Row */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-black text-blue-500">
                      {order.orderNumber}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${STATUS_BADGE_STYLES[order.status]}`}
                    >
                      {MAINTENANCE_STATUS_LABELS[order.status]}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        order.deviceState === 'dead'
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {order.deviceState === 'dead' ? 'فاصل' : 'شغال'}
                    </span>
                    {order.maintenanceType && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400">
                        {MAINTENANCE_TYPE_LABELS[order.maintenanceType]}
                      </span>
                    )}
                    {order.serviceLocation === 'external' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">
                        خارج المحل
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-black text-slate-900 dark:text-white">
                    <span className="flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-slate-400" />
                      {deviceLabel}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      {order.customerName}
                    </span>
                    {order.customerPhone && (
                      <span className="flex items-center gap-1 text-xs font-mono text-slate-500">
                        <Phone className="w-3 h-3" />
                        {order.customerPhone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 font-mono">
                  {new Date(order.intakeDate).toLocaleDateString('ar-EG')}
                </div>
              </div>

              {/* Defect / Service Details / Supplier */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 rounded-xl px-3 py-2">
                <span>
                  <strong className="text-slate-500">العطل:</strong>{' '}
                  {order.reportedDefect || 'غير محدد'}
                </span>
                {order.serviceDetails && (
                  <span>
                    <strong className="text-slate-500">الخدمة/الشاشة:</strong> {order.serviceDetails}
                  </span>
                )}
                {order.supplierName && (
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-amber-400" />
                    <strong className="text-slate-500">المورد/الفني:</strong> {order.supplierName}
                  </span>
                )}
              </div>

              {/* Financial Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-2">
                  <div className="text-[10px] text-slate-500">التكلفة</div>
                  <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {order.cost.toLocaleString()} ج.م
                  </div>
                  {order.supplierRemainingDue > 0 && !isCancelled && (
                    <div className="text-[10px] text-amber-400 font-bold">
                      متبقي للمورد: {order.supplierRemainingDue}
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-2">
                  <div className="text-[10px] text-slate-500">سعر العميل</div>
                  <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {order.customerPrice.toLocaleString()} ج.م
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-2">
                  <div className="text-[10px] text-slate-500">المدفوع</div>
                  <div className="font-mono font-bold text-emerald-500">
                    {order.paidAmount.toLocaleString()} ج.م
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-2">
                  <div className="text-[10px] text-slate-500">المتبقي</div>
                  <div
                    className={`font-mono font-bold ${
                      order.remainingAmount > 0 ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {order.remainingAmount.toLocaleString()} ج.م
                  </div>
                </div>

                {canViewProfits && (
                  <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-2 col-span-2 sm:col-span-1">
                    <div className="text-[10px] text-slate-500">الربح</div>
                    <div
                      className={`font-mono font-black ${
                        order.profit >= 0 ? 'text-cyan-400' : 'text-rose-400'
                      }`}
                    >
                      {order.profit.toLocaleString()} ج.م
                    </div>
                  </div>
                )}
              </div>

              {/* Cancellation summary if cancelled */}
              {isCancelled && order.cancellation && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5 text-xs text-rose-300 space-y-0.5">
                  <div className="font-bold">ملخص إلغاء الاستلام:</div>
                  {order.cancellation.partResolution === 'returned_to_supplier' && (
                    <div>
                      • القطعة اتردّت للمورد (مسترد: {(order.cancellation.supplierRefundedAmount || 0) + (order.cancellation.supplierDebtReversed || 0)} ج.م
                      {(order.cancellation.lossExpenseAmount || 0) > 0
                        ? ` — فرق مسجل كمصروف: ${order.cancellation.lossExpenseAmount} ج.م`
                        : ' — بدون خسارة'}
                      )
                    </div>
                  )}
                  {order.cancellation.partResolution === 'not_returned' && (order.cancellation.lossExpenseAmount || 0) > 0 && (
                    <div>• لم تُرد للمورد — سُجلت خسارة/مصروف: {order.cancellation.lossExpenseAmount} ج.م</div>
                  )}
                  {(order.cancellation.customerPaidBeforeCancel || 0) > 0 && (
                    <div>
                      • عربون العميل ({order.cancellation.customerPaidBeforeCancel} ج.م): رُد{' '}
                      {order.cancellation.customerRefundedAmount || 0} ج.م — احتُفظ بـ{' '}
                      {order.cancellation.customerKeptAmount || 0} ج.م
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {nextAction && (
                  <button
                    type="button"
                    onClick={() => handleQuickAdvance(order)}
                    className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {nextAction.label}
                  </button>
                )}

                {!isCancelled && (
                  <button
                    type="button"
                    onClick={() => openCustomerPayModal(order, false)}
                    className="px-3 py-2 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>فلوس العميل</span>
                  </button>
                )}

                {!isCancelled && (
                  <button
                    type="button"
                    onClick={() => openSupplierPayModal(order)}
                    className="px-3 py-2 rounded-xl bg-amber-600/15 hover:bg-amber-600/25 text-amber-400 border border-amber-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>سداد للمورد</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openDetailModal(order)}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تفاصيل</span>
                </button>

                {!isCancelled && order.status !== 'delivered' && (
                  <button
                    type="button"
                    onClick={() => openCancelModal(order)}
                    className="px-3 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>إلغاء الاستلام</span>
                  </button>
                )}

                <div className="flex items-center gap-1 mr-auto">
                  {onPrintTicket && (
                    <button
                      type="button"
                      onClick={() => onPrintTicket(order)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-white cursor-pointer"
                      title="طباعة"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleWhatsApp(order)}
                    className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 cursor-pointer"
                    title="واتساب"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal 1: استلام جهاز */}
      <ModalPortal isOpen={showIntakeModal} onClose={() => setShowIntakeModal(false)}>
        <form
          onSubmit={handleIntakeSubmit}
          className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 space-y-4 text-right shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-black text-white">استلام جهاز صيانة</h2>
              <p className="text-[11px] text-slate-400">كل الحقول اختيارية — يمكن الحفظ فوراً</p>
            </div>
            <button
              type="button"
              onClick={() => setShowIntakeModal(false)}
              className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1. بيانات الاستلام */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم العميل (اختياري)</label>
              <input
                type="text"
                value={intakeCustomerName}
                onChange={(e) => setIntakeCustomerName(e.target.value)}
                placeholder="اتركه فارغاً = عميل نقدي"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-hidden focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم الهاتف (اختياري)</label>
              <input
                type="tel"
                value={intakeCustomerPhone}
                onChange={(e) => setIntakeCustomerPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-hidden focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">نوع الجهاز (اختياري)</label>
              <input
                type="text"
                value={intakeDeviceType}
                onChange={(e) => setIntakeDeviceType(e.target.value)}
                placeholder="مثال: iPhone / Samsung / Oppo"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-hidden focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">الموديل (اختياري)</label>
              <input
                type="text"
                value={intakeModel}
                onChange={(e) => setIntakeModel(e.target.value)}
                placeholder="مثال: iPhone 11 / A15"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-hidden focus:border-blue-500"
              />
            </div>
          </div>

          {/* حالة الجهاز */}
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">حالة الجهاز</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIntakeDeviceState('working')}
                className={`py-2.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                  intakeDeviceState === 'working'
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                شغال
              </button>
              <button
                type="button"
                onClick={() => setIntakeDeviceState('dead')}
                className={`py-2.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                  intakeDeviceState === 'dead'
                    ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                فاصل
              </button>
            </div>
          </div>

          {/* وصف العطل */}
          <div>
            <label className="block text-xs text-slate-400 mb-1">وصف العطل (اختياري)</label>
            <input
              type="text"
              value={intakeDefect}
              onChange={(e) => setIntakeDefect(e.target.value)}
              placeholder="مثال: كسر شاشة، لا يشحن، سوفت وير..."
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-hidden focus:border-blue-500"
            />
          </div>

          {/* 2. نوع الصيانة من نفس الشاشة */}
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">نوع الصيانة (اختياري)</label>
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_TYPES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setIntakeType(intakeType === st.id ? undefined : st.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    intakeType === st.id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. التكلفة والمورد والفلوس عند الحاجة */}
          <div className="border border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowIntakeFinancials((prev) => !prev)}
              className="w-full px-4 py-3 bg-slate-950/60 flex items-center justify-between text-xs font-bold text-slate-300 cursor-pointer"
            >
              <span>التكلفة / المورد / السعر / العربون (اختياري)</span>
              {showIntakeFinancials ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showIntakeFinancials && (
              <div className="p-3.5 space-y-3 bg-slate-950/30">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIntakeLocation('internal')}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      intakeLocation === 'internal'
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    داخل المحل
                  </button>
                  <button
                    type="button"
                    onClick={() => setIntakeLocation('external')}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      intakeLocation === 'external'
                        ? 'bg-amber-600/20 border-amber-500 text-amber-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    خارج المحل
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {intakeType === 'screen' ? 'نوع الشاشة (اختياري)' : 'تفاصيل الخدمة / القطعة (اختياري)'}
                  </label>
                  <input
                    type="text"
                    value={intakeServiceDetails}
                    onChange={(e) => setIntakeServiceDetails(e.target.value)}
                    placeholder={intakeType === 'screen' ? 'مثال: OLED / أصلي / INCELL' : 'مثال: تخطي حساب / بطارية أصلية'}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">المورد / الفني (اختياري)</label>
                    <select
                      value={intakeSupplierId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setIntakeSupplierId(id);
                        const found = suppliers.find((s) => s.id === id);
                        setIntakeSupplierName(found ? found.name : '');
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white mb-1.5"
                    >
                      <option value="">-- اختر مورد مسجل أو اكتب بالأسفل --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {!intakeSupplierId && (
                      <input
                        type="text"
                        value={intakeSupplierName}
                        onChange={(e) => setIntakeSupplierName(e.target.value)}
                        placeholder="أو اكتب اسم المورد / الفني (مثال: أيمن)"
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">التكلفة الفعلية (ج.م)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={intakeCost}
                      onChange={(e) => setIntakeCost(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                {intakeCostNum > 0 && (
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={intakePaySupplierNow}
                        onChange={(e) => setIntakePaySupplierNow(e.target.checked)}
                        className="rounded"
                      />
                      <span>تم سداد التكلفة ({intakeCostNum} ج.م) للمورد الآن</span>
                    </label>
                    {intakePaySupplierNow && (
                      <select
                        value={intakeSupplierAccId}
                        onChange={(e) => setIntakeSupplierAccId(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        {activeAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.balance.toLocaleString()} ج.م)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">سعر العميل (ج.م)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={intakeCustomerPrice}
                      onChange={(e) => setIntakeCustomerPrice(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">عربون / مدفوع الآن (ج.م)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={intakeCustomerPaid}
                      onChange={(e) => setIntakeCustomerPaid(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                {parseFloat(intakeCustomerPaid) > 0 && (
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">دخل في حساب (الخزنة / المحفظة):</label>
                    <select
                      value={intakeCustomerAccId}
                      onChange={(e) => setIntakeCustomerAccId(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      {activeAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.balance.toLocaleString()} ج.م)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {canViewProfits && (intakePriceNum > 0 || intakeCostNum > 0) && (
                  <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">الربح المحسوب:</span>
                    <span className={`font-mono font-black ${intakeProfitPreview >= 0 ? 'text-cyan-400' : 'text-rose-400'}`}>
                      {intakeProfitPreview.toLocaleString()} ج.م
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm cursor-pointer"
            >
              حفظ الاستلام
            </button>
            <button
              type="button"
              onClick={() => setShowIntakeModal(false)}
              className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300 text-sm font-bold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </form>
      </ModalPortal>

      {/* Modal 2: تفاصيل وتعديل العملية */}
      <ModalPortal isOpen={!!selectedOrder && !!editForm} onClose={() => setDetailOrderId(null)} zIndexClass="z-[9998]">
        {selectedOrder && editForm && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 space-y-4 text-right shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-black text-blue-400">{selectedOrder.orderNumber}</span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${STATUS_BADGE_STYLES[selectedOrder.status]}`}>
                    {MAINTENANCE_STATUS_LABELS[selectedOrder.status]}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  تاريخ الاستلام: {new Date(selectedOrder.intakeDate).toLocaleString('ar-EG')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrderId(null)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Stepper */}
            {selectedOrder.status !== 'cancelled' && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-400">حالة العملية:</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {STATUS_FLOW.map((st) => {
                    const isCurrent = selectedOrder.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          if (st === selectedOrder.status) return;
                          if (st === 'delivered' && selectedOrder.remainingAmount > 0) {
                            openCustomerPayModal(selectedOrder, true);
                          } else if (st === 'delivered') {
                            recordMaintenanceCustomerPayment(selectedOrder.id, {
                              amount: 0,
                              accountId: defaultAccountId,
                              markAsDelivered: true,
                            });
                            showMsg('تم تسليم الجهاز وإغلاق العملية');
                          } else {
                            updateMaintenanceStatus(selectedOrder.id, st);
                            showMsg(`تم تغيير الحالة إلى: ${MAINTENANCE_STATUS_LABELS[st]}`);
                          }
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                          isCurrent
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {MAINTENANCE_STATUS_LABELS[st]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Edit Form */}
            <form onSubmit={handleSaveDetailEdits} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">اسم العميل</label>
                  <input
                    type="text"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.customerName}
                    onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })}
                    placeholder="عميل نقدي"
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">رقم الهاتف</label>
                  <input
                    type="tel"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.customerPhone}
                    onChange={(e) => setEditForm({ ...editForm, customerPhone: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">نوع الجهاز</label>
                  <input
                    type="text"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.deviceType}
                    onChange={(e) => setEditForm({ ...editForm, deviceType: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الموديل</label>
                  <input
                    type="text"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.model}
                    onChange={(e) => setEditForm({ ...editForm, model: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={selectedOrder.status === 'cancelled'}
                  onClick={() => setEditForm({ ...editForm, deviceState: 'working' })}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    editForm.deviceState === 'working'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  حالة الجهاز: شغال
                </button>
                <button
                  type="button"
                  disabled={selectedOrder.status === 'cancelled'}
                  onClick={() => setEditForm({ ...editForm, deviceState: 'dead' })}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    editForm.deviceState === 'dead'
                      ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  حالة الجهاز: فاصل
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">وصف العطل</label>
                <input
                  type="text"
                  disabled={selectedOrder.status === 'cancelled'}
                  value={editForm.reportedDefect}
                  onChange={(e) => setEditForm({ ...editForm, reportedDefect: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">نوع الصيانة</label>
                <div className="flex flex-wrap gap-1.5">
                  {SERVICE_TYPES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={selectedOrder.status === 'cancelled'}
                      onClick={() =>
                        setEditForm({
                          ...editForm,
                          maintenanceType: editForm.maintenanceType === st.id ? undefined : st.id,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                        editForm.maintenanceType === st.id
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={selectedOrder.status === 'cancelled'}
                  onClick={() => setEditForm({ ...editForm, serviceLocation: 'internal' })}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    editForm.serviceLocation === 'internal'
                      ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  داخل المحل
                </button>
                <button
                  type="button"
                  disabled={selectedOrder.status === 'cancelled'}
                  onClick={() => setEditForm({ ...editForm, serviceLocation: 'external' })}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    editForm.serviceLocation === 'external'
                      ? 'bg-amber-600/20 border-amber-500 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  خارج المحل
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {editForm.maintenanceType === 'screen' ? 'نوع الشاشة' : 'تفاصيل الخدمة'}
                  </label>
                  <input
                    type="text"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.serviceDetails}
                    onChange={(e) => setEditForm({ ...editForm, serviceDetails: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">المورد / الفني</label>
                  <select
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.supplierId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const found = suppliers.find((s) => s.id === id);
                      setEditForm({
                        ...editForm,
                        supplierId: id,
                        supplierName: found ? found.name : '',
                      });
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white mb-1"
                  >
                    <option value="">-- بدون / اكتب اسماً جديداً --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {!editForm.supplierId && (
                    <input
                      type="text"
                      disabled={selectedOrder.status === 'cancelled'}
                      value={editForm.supplierName}
                      onChange={(e) => setEditForm({ ...editForm, supplierName: e.target.value })}
                      placeholder="اسم المورد أو الفني"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">التكلفة الفعلية (ج.م)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.cost}
                    onChange={(e) => setEditForm({ ...editForm, cost: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">سعر العميل (ج.م)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={selectedOrder.status === 'cancelled'}
                    value={editForm.customerPrice}
                    onChange={(e) => setEditForm({ ...editForm, customerPrice: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {canViewProfits && selectedOrder.status !== 'cancelled' && (
                <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400">الربح التلقائي (سعر العميل - التكلفة):</span>
                  <span className="font-mono font-black text-cyan-400">
                    {((parseFloat(editForm.customerPrice) || 0) - (parseFloat(editForm.cost) || 0)).toLocaleString()} ج.م
                  </span>
                </div>
              )}

              {selectedOrder.status !== 'cancelled' && (
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer"
                >
                  حفظ التعديلات
                </button>
              )}
            </form>

            {/* Payments History & Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              {/* Customer Payments */}
              <div className="bg-slate-950/50 border border-slate-800 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-400">فلوس العميل</span>
                  {selectedOrder.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => openCustomerPayModal(selectedOrder, false)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      + تسجيل دفعة
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  مدفوع: <strong className="text-emerald-400 font-mono">{selectedOrder.paidAmount}</strong> | متبقي:{' '}
                  <strong className="text-rose-400 font-mono">{selectedOrder.remainingAmount}</strong>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {(selectedOrder.customerPayments || []).map((cp) => (
                    <div key={cp.id} className="text-[11px] flex justify-between bg-slate-900 px-2 py-1 rounded-lg">
                      <span className="text-slate-300">{cp.accountName}</span>
                      <span className="font-mono font-bold text-emerald-400">+{cp.amount} ج.م</span>
                    </div>
                  ))}
                  {(!selectedOrder.customerPayments || selectedOrder.customerPayments.length === 0) && (
                    <div className="text-[11px] text-slate-500">لا توجد مدفوعات من العميل</div>
                  )}
                </div>
              </div>

              {/* Supplier Payments */}
              <div className="bg-slate-950/50 border border-slate-800 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-400">سداد المورد</span>
                  {selectedOrder.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => openSupplierPayModal(selectedOrder)}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      + سداد للمورد
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  مدفوع: <strong className="text-amber-400 font-mono">{selectedOrder.supplierPaidAmount}</strong> | متبقي:{' '}
                  <strong className="text-rose-400 font-mono">{selectedOrder.supplierRemainingDue}</strong>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {(selectedOrder.supplierPayments || []).map((sp) => (
                    <div key={sp.id} className="text-[11px] flex justify-between bg-slate-900 px-2 py-1 rounded-lg">
                      <span className="text-slate-300">
                        {sp.supplierName} ({sp.accountName})
                      </span>
                      <span className="font-mono font-bold text-amber-400">-{sp.amount} ج.م</span>
                    </div>
                  ))}
                  {(!selectedOrder.supplierPayments || selectedOrder.supplierPayments.length === 0) && (
                    <div className="text-[11px] text-slate-500">لم يتم السداد للمورد بعد</div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Actions: Cancel / Delete */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              {selectedOrder.status !== 'cancelled' && selectedOrder.status !== 'delivered' && (
                <button
                  type="button"
                  onClick={() => openCancelModal(selectedOrder)}
                  className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  <span>إلغاء الاستلام</span>
                </button>
              )}

              {selectedOrder.cost === 0 &&
                selectedOrder.paidAmount === 0 &&
                selectedOrder.supplierPaidAmount === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = deleteMaintenanceOrder(selectedOrder.id);
                      if (res.success) {
                        setDetailOrderId(null);
                        showMsg('تم حذف السجل');
                      } else {
                        showMsg(res.error || 'تعذر الحذف', 'error');
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 text-rose-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف (بدون حركات مالية)</span>
                  </button>
                )}
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Modal 3: فلوس العميل / تسليم */}
      <ModalPortal isOpen={!!custPayOrder} onClose={() => setCustPayOrder(null)} zIndexClass="z-[10002]">
        {custPayOrder && (
          <form
            onSubmit={handleCustomerPaySubmit}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black text-white">
                {custPayMarkDelivered ? 'تسليم الجهاز وتحصيل المتبقي' : 'تسجيل فلوس العميل'} ({custPayOrder.orderNumber})
              </h3>
              <button type="button" onClick={() => setCustPayOrder(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/60 rounded-xl p-2.5 text-xs">
              <div>
                <div className="text-[10px] text-slate-400">السعر</div>
                <div className="font-mono font-bold text-white">{custPayOrder.customerPrice}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">المدفوع</div>
                <div className="font-mono font-bold text-emerald-400">{custPayOrder.paidAmount}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">المتبقي</div>
                <div className="font-mono font-bold text-rose-400">{custPayOrder.remainingAmount}</div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">المبلغ المدفوع من العميل (ج.م)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={custPayAmount}
                onChange={(e) => setCustPayAmount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">نوع الدفعة</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'deposit', label: 'عربون' },
                  { id: 'partial', label: 'دفعة' },
                  { id: 'full', label: 'كامل' },
                ].map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setCustPayKind(k.id as any)}
                    className={`py-2 rounded-xl text-xs font-bold border ${
                      custPayKind === k.id
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">الخزنة أو المحفظة المستلمة</label>
              <select
                value={custPayAccountId}
                onChange={(e) => setCustPayAccountId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white"
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.balance.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={custPayMarkDelivered}
                onChange={(e) => setCustPayMarkDelivered(e.target.checked)}
              />
              <span>إغلاق العملية وتسليم الجهاز (اتسلم)</span>
            </label>

            {custPayMarkDelivered &&
              Math.max(0, custPayOrder.remainingAmount - (parseFloat(custPayAmount) || 0)) > 0 &&
              custPayOrder.customerName !== 'عميل نقدي' && (
                <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={custPayRecordDebt}
                    onChange={(e) => setCustPayRecordDebt(e.target.checked)}
                  />
                  <span>
                    تسجيل المتبقي ({Math.max(0, custPayOrder.remainingAmount - (parseFloat(custPayAmount) || 0))} ج.م) كدين على حساب العميل
                  </span>
                </label>
              )}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black cursor-pointer"
            >
              تأكيد
            </button>
          </form>
        )}
      </ModalPortal>

      {/* Modal 4: سداد للمورد */}
      <ModalPortal isOpen={!!supPayOrder} onClose={() => setSupPayOrder(null)} zIndexClass="z-[10002]">
        {supPayOrder && (
          <form
            onSubmit={handleSupplierPaySubmit}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black text-white">سداد للمورد ({supPayOrder.orderNumber})</h3>
              <button type="button" onClick={() => setSupPayOrder(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">المورد / الفني</label>
              <select
                value={supPaySupplierId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSupPaySupplierId(id);
                  const found = suppliers.find((s) => s.id === id);
                  setSupPaySupplierName(found ? found.name : '');
                }}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white mb-1.5"
              >
                <option value="">-- اختر مورد أو اكتب اسماً بالأسفل --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (مستحق: {s.balanceDue.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
              {!supPaySupplierId && (
                <input
                  type="text"
                  value={supPaySupplierName}
                  onChange={(e) => setSupPaySupplierName(e.target.value)}
                  placeholder="اسم المورد أو الفني"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">المبلغ المدفوع (ج.م)</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={supPayAmount}
                onChange={(e) => setSupPayAmount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">يُخصم من الخزنة أو المحفظة:</label>
              <select
                value={supPayAccountId}
                onChange={(e) => setSupPayAccountId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white"
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.balance.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات (اختياري)</label>
              <input
                type="text"
                value={supPayNotes}
                onChange={(e) => setSupPayNotes(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-black cursor-pointer"
            >
              تأكيد السداد للمورد
            </button>
          </form>
        )}
      </ModalPortal>

      {/* Modal 5: إلغاء الاستلام */}
      <ModalPortal isOpen={!!cancelOrder} onClose={() => setCancelOrder(null)} zIndexClass="z-[10004]">
        {cancelOrder && (
          <form
            onSubmit={handleCancelConfirm}
            className="bg-slate-900 border border-rose-500/40 rounded-3xl w-full max-w-md max-h-[92vh] overflow-y-auto p-5 space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black text-rose-400 flex items-center gap-2">
                <Ban className="w-4 h-4" />
                <span>إلغاء الاستلام ({cancelOrder.orderNumber})</span>
              </h3>
              <button type="button" onClick={() => setCancelOrder(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            {cancelOrder.cost === 0 && cancelOrder.supplierPaidAmount === 0 && cancelOrder.paidAmount === 0 && (
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-300">
                لا توجد أي مدفوعات أو قطع مسجلة على هذه العملية. سيتم إلغاء الاستلام بدون أي حركة مالية ولن يتأثر أي حساب.
              </div>
            )}

            {/* Supplier / Part resolution if cost > 0 or supplierPaid > 0 */}
            {(cancelOrder.cost > 0 || cancelOrder.supplierPaidAmount > 0) && (
              <div className="space-y-3 bg-slate-950/60 border border-slate-800 rounded-2xl p-3">
                <div className="text-xs font-black text-amber-400">
                  تسوية القطعة / المورد (التكلفة: {cancelOrder.cost} ج.م | المدفوع: {cancelOrder.supplierPaidAmount} ج.م)
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setCancelPartRes('returned_to_supplier')}
                    className={`p-3 rounded-xl border text-right text-xs cursor-pointer ${
                      cancelPartRes === 'returned_to_supplier'
                        ? 'bg-emerald-600/15 border-emerald-500 text-emerald-300'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="font-black">أ) اتردّت للمورد</div>
                    <div className="text-[11px] opacity-80">
                      يرجع المبلغ المسترد للخزنة/المحفظة ويتعدل حساب المورد، ولو المورد خصم جزءاً يُسجل الفرق فقط كمصروف.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCancelPartRes('not_returned')}
                    className={`p-3 rounded-xl border text-right text-xs cursor-pointer ${
                      cancelPartRes === 'not_returned'
                        ? 'bg-rose-600/15 border-rose-500 text-rose-300'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="font-black">ب) لم تُرد</div>
                    <div className="text-[11px] opacity-80">
                      يبقى السداد كما هو ويُسجل مبلغ {cancelOrder.cost} ج.م كمصروف/خسارة مرتبطة بالعملية.
                    </div>
                  </button>
                </div>

                {cancelPartRes === 'returned_to_supplier' && (
                  <div className="space-y-2 pt-1">
                    {cancelOrder.supplierPaidAmount > 0 && (
                      <>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            المبلغ المسترد من المورد (بحد أقصى {cancelOrder.supplierPaidAmount} ج.م)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max={cancelOrder.supplierPaidAmount}
                            step="any"
                            value={cancelSupRefundAmt}
                            onChange={(e) => setCancelSupRefundAmt(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">يرجع إلى الخزنة / المحفظة:</label>
                          <select
                            value={cancelSupRefundAccId}
                            onChange={(e) => setCancelSupRefundAccId(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                          >
                            {activeAccounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {cancelOrder.supplierRemainingDue > 0 && (
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          المخصوم من مديونية المورد (بحد أقصى {cancelOrder.supplierRemainingDue} ج.م)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={cancelOrder.supplierRemainingDue}
                          step="any"
                          value={cancelSupDebtRev}
                          onChange={(e) => setCancelSupDebtRev(e.target.value)}
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                      </div>
                    )}

                    {(() => {
                      const refCash = Math.min(cancelOrder.supplierPaidAmount, parseFloat(cancelSupRefundAmt) || 0);
                      const revDebt = Math.min(cancelOrder.supplierRemainingDue, parseFloat(cancelSupDebtRev) || 0);
                      const diff = Math.max(0, cancelOrder.cost - (refCash + revDebt));
                      return diff > 0 ? (
                        <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2">
                          الفرق ({diff} ج.م) سيتم تسجيله كمصروف فقط.
                        </div>
                      ) : (
                        <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2">
                          استرداد كامل — لا تُسجل أي خسارة.
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* Customer deposit resolution if paidAmount > 0 */}
            {cancelOrder.paidAmount > 0 && (
              <div className="space-y-2 bg-slate-950/60 border border-slate-800 rounded-2xl p-3">
                <div className="text-xs font-black text-emerald-400">
                  تسوية عربون العميل (دفع: {cancelOrder.paidAmount} ج.م)
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    المبلغ المردود للعميل (بحد أقصى {cancelOrder.paidAmount} ج.م)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={cancelOrder.paidAmount}
                    step="any"
                    value={cancelCustRefundAmt}
                    onChange={(e) => setCancelCustRefundAmt(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>

                {(parseFloat(cancelCustRefundAmt) || 0) > 0 && (
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">يُرد من الخزنة / المحفظة:</label>
                    <select
                      value={cancelCustRefundAccId}
                      onChange={(e) => setCancelCustRefundAccId(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      {activeAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="text-[11px] text-slate-300">
                  المحتفظ به للورشة:{' '}
                  <strong className="font-mono text-cyan-400">
                    {Math.max(0, cancelOrder.paidAmount - Math.min(cancelOrder.paidAmount, parseFloat(cancelCustRefundAmt) || 0))} ج.م
                  </strong>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">سبب الإلغاء (اختياري)</label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="مثال: العميل تراجع عن الصيانة"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
              >
                تأكيد إلغاء الاستلام
              </button>
              <button
                type="button"
                onClick={() => setCancelOrder(null)}
                className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </form>
        )}
      </ModalPortal>
    </div>
  );
};
