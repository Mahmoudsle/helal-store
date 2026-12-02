import type {
  MaintenanceOrder,
  MaintenanceStatus,
  MaintenanceServiceType,
  MaintenanceCustomerPayment,
  MaintenanceSupplierPayment,
  Transaction,
  Account,
} from '../types/index.ts';

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  received: 'مستلم',
  in_progress: 'شغال',
  done: 'خلص',
  delivered: 'اتسلم',
  cancelled: 'ملغي',
};

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceServiceType, string> = {
  screen: 'تغيير شاشة',
  software: 'Software',
  battery: 'بطارية',
  charging_port: 'سوكت شحن',
  speaker: 'سماعة',
  other: 'أي خدمة أخرى',
};

export function mapLegacyMaintenanceStatus(status?: string): MaintenanceStatus {
  switch (status) {
    case 'received':
      return 'received';
    case 'inspecting':
    case 'waiting_approval':
    case 'in_progress':
    case 'waiting_parts':
      return 'in_progress';
    case 'repaired':
    case 'ready':
    case 'done':
      return 'done';
    case 'delivered':
      return 'delivered';
    case 'cancelled':
    case 'unrepairable':
      return 'cancelled';
    default:
      return 'received';
  }
}

export function inferMaintenanceType(defect?: string): MaintenanceServiceType | undefined {
  const d = (defect || '').toLowerCase();
  if (!d) return undefined;
  if (/شاش[هة]|باغ[هة]|تاتش|screen/.test(d)) return 'screen';
  if (/سوفت|software|برمج|فرمت|فلاش/.test(d)) return 'software';
  if (/بطاري[هة]|battery/.test(d)) return 'battery';
  if (/سوكت|شحن|charging|port/.test(d)) return 'charging_port';
  if (/سماع[هة]|مايك|صوت|speaker|mic/.test(d)) return 'speaker';
  return 'other';
}

export function computeMaintenanceProfit(
  status: MaintenanceStatus,
  customerPrice: number,
  cost: number,
  customerKeptAmount: number = 0
): number {
  if (status === 'cancelled') {
    return Math.max(0, Number(customerKeptAmount || 0));
  }
  if (customerPrice > 0 || status === 'done' || status === 'delivered') {
    return Number(customerPrice || 0) - Number(cost || 0);
  }
  return 0;
}

export function isLegacyMaintenanceOrder(raw: any): boolean {
  if (!raw || typeof raw !== 'object') return false;
  return (
    'spareParts' in raw ||
    'preliminaryPrice' in raw ||
    'finalPrice' in raw ||
    'lockType' in raw ||
    'accessoriesReceived' in raw ||
    !Array.isArray(raw.customerPayments) ||
    !Array.isArray(raw.supplierPayments)
  );
}

export function migrateLegacyMaintenanceOrder(
  raw: any,
  transactions: Transaction[] = [],
  accounts: Account[] = []
): MaintenanceOrder {
  if (!isLegacyMaintenanceOrder(raw)) {
    const status = mapLegacyMaintenanceStatus(raw.status);
    const cost = Math.max(0, Number(raw.cost || 0));
    const customerPrice = Math.max(0, Number(raw.customerPrice || 0));
    const paidAmount = Math.max(0, Number(raw.paidAmount || 0));
    const supplierPaidAmount = Math.max(0, Number(raw.supplierPaidAmount || 0));
    return {
      ...raw,
      customerName: (raw.customerName || '').trim() || 'عميل نقدي',
      customerPhone: (raw.customerPhone || '').trim(),
      deviceType: (raw.deviceType || '').trim(),
      model: (raw.model || '').trim(),
      deviceState: raw.deviceState === 'dead' ? 'dead' : 'working',
      reportedDefect: (raw.reportedDefect || '').trim(),
      serviceLocation: raw.serviceLocation === 'external' ? 'external' : 'internal',
      cost,
      supplierPaidAmount,
      supplierRemainingDue: raw.supplierId || raw.supplierName ? Math.max(0, cost - supplierPaidAmount) : 0,
      supplierPayments: raw.supplierPayments || [],
      customerPrice,
      paidAmount,
      remainingAmount: status === 'cancelled' ? 0 : Math.max(0, customerPrice - paidAmount),
      customerPayments: raw.customerPayments || [],
      status,
      profit:
        status === 'cancelled'
          ? Math.max(0, Number(raw.cancellation?.customerKeptAmount ?? raw.profit ?? 0))
          : computeMaintenanceProfit(status, customerPrice, cost),
    };
  }

  const status = mapLegacyMaintenanceStatus(raw.status);
  const spareParts: any[] = Array.isArray(raw.spareParts) ? raw.spareParts : [];
  const partsCost = spareParts.reduce(
    (sum, p) => sum + Number(p.cost || 0) * Number(p.quantity || 1),
    0
  );

  const paidAmount = Math.max(0, Number(raw.paidAmount || 0));
  const rawFinal = Number(raw.finalPrice || 0);
  const rawPrelim = Number(raw.preliminaryPrice || 0);
  const discount = Number(raw.discount || 0);

  // Recover customerPrice accurately (handles old bug where MO-2026-105 had finalPrice=0 but paidAmount=600)
  let customerPrice = Math.max(0, (rawFinal || rawPrelim) - discount);
  if (customerPrice === 0 && paidAmount > 0) {
    customerPrice = paidAmount;
  }

  // Cost calculation:
  // If spare parts exist, actual external/part cost is partsCost (technicianFee in old records like MO-2026-105 was shop labor profit!).
  // If no spare parts exist, legacy technicianFee/otherExpenses was recorded cost (e.g. MO-2026-101, 102, 103).
  const legacyTechFee = Number(raw.technicianFee || 0);
  const legacyOther = Number(raw.otherExpenses || 0);
  const cost =
    partsCost > 0
      ? partsCost + legacyOther
      : Math.max(0, legacyTechFee + legacyOther);

  const firstPartWithSupplier = spareParts.find((p) => p.supplierId || p.supplierName);
  const supplierId = raw.supplierId || firstPartWithSupplier?.supplierId;
  const supplierName = raw.supplierName || firstPartWithSupplier?.supplierName;
  const serviceDetails =
    raw.serviceDetails ||
    (spareParts.length > 0 ? spareParts.map((p) => p.name).filter(Boolean).join(' + ') : undefined);

  const supplierPaidFromParts = spareParts.reduce((sum, p) => {
    if (p.paidAmount !== undefined) return sum + Number(p.paidAmount || 0);
    if (p.paymentStatus === 'cash') return sum + Number(p.cost || 0) * Number(p.quantity || 1);
    return sum;
  }, 0);

  const orderNo = raw.orderNumber || '';
  const relatedTxns = transactions.filter(
    (t) => t.orderId === orderNo && t.status !== 'cancelled' && !t.isRolledBack
  );

  const getAccName = (accId?: string) =>
    accounts.find((a) => a.id === accId)?.name || (accId === 'acc_cash' ? 'خزنة المحل' : accId || 'خزنة المحل');

  const customerPayments: MaintenanceCustomerPayment[] = relatedTxns
    .filter((t) => t.type === 'maintenance')
    .map((t) => ({
      id: `cp_${t.id}`,
      amount: Number(t.amount || 0),
      paymentKind:
        customerPrice > 0 && Number(t.amount || 0) >= customerPrice ? 'full' : 'deposit',
      accountId: t.accountId || 'acc_cash',
      accountName: getAccName(t.accountId),
      date: t.date || t.createdAt || raw.intakeDate,
      transactionId: t.id,
      notes: t.notes,
      userId: t.userId || raw.userId || 'usr_admin',
      userName: t.userName || raw.userName || 'النظام',
    }));

  // If paidAmount > 0 but no matching transaction was found, keep paidAmount accurate without creating fake transactions
  const supplierPayments: MaintenanceSupplierPayment[] = relatedTxns
    .filter((t) => t.type === 'purchase' || (t.type === 'debt_payment' && t.supplierId))
    .map((t) => ({
      id: `sp_${t.id}`,
      amount: Number(t.amount || 0),
      supplierId: t.supplierId || supplierId,
      supplierName: t.supplierName || supplierName || 'مورد',
      accountId: t.accountId || 'acc_cash',
      accountName: getAccName(t.accountId),
      date: t.date || t.createdAt || raw.intakeDate,
      transactionId: t.id,
      notes: t.notes,
      userId: t.userId || raw.userId || 'usr_admin',
      userName: t.userName || raw.userName || 'النظام',
    }));

  const supplierPaidAmount =
    supplierPayments.length > 0
      ? supplierPayments.reduce((s, p) => s + p.amount, 0)
      : supplierPaidFromParts;

  const hasSupplier = Boolean(supplierId || supplierName);
  const supplierRemainingDue = hasSupplier ? Math.max(0, cost - supplierPaidAmount) : 0;
  const remainingAmount = status === 'cancelled' ? 0 : Math.max(0, customerPrice - paidAmount);

  const deviceType = (raw.deviceType || raw.brand || '').trim();
  const model = (raw.model || '').trim();
  const deviceState =
    raw.deviceState === 'dead' || raw.powersOn === false ? 'dead' : 'working';

  const statusHistory = Array.isArray(raw.statusHistory)
    ? raw.statusHistory.map((h: any) => ({
        status: mapLegacyMaintenanceStatus(h.status),
        timestamp: h.timestamp || raw.intakeDate,
        userId: h.userId || raw.userId || 'usr_admin',
        userName: h.userName || raw.userName || 'النظام',
        note: h.note,
      }))
    : [
        {
          status,
          timestamp: raw.intakeDate || new Date().toISOString(),
          userId: raw.userId || 'usr_admin',
          userName: raw.userName || 'النظام',
          note: 'ترحيل من نظام الصيانة السابق',
        },
      ];

  return {
    id: raw.id,
    orderNumber: raw.orderNumber,
    intakeDate: raw.intakeDate,
    customerId: raw.customerId,
    customerName: (raw.customerName || '').trim() || 'عميل نقدي',
    customerPhone: (raw.customerPhone || '').trim(),
    deviceType,
    model,
    deviceState,
    reportedDefect: (raw.reportedDefect || '').trim(),
    maintenanceType: raw.maintenanceType || inferMaintenanceType(raw.reportedDefect),
    serviceLocation: raw.serviceLocation === 'external' ? 'external' : 'internal',
    serviceDetails,
    supplierId,
    supplierName,
    cost,
    supplierPaidAmount,
    supplierRemainingDue,
    supplierPayments,
    customerPrice,
    paidAmount,
    remainingAmount,
    customerPayments,
    remainingDebtRecorded: Boolean(raw.remainingDebtRecorded),
    profit: computeMaintenanceProfit(status, customerPrice, cost),
    status,
    statusHistory,
    deliveredAt: raw.deliveredAt,
    deliveredBy: raw.deliveredBy,
    notes: raw.notes || undefined,
    userId: raw.userId || 'usr_admin',
    userName: raw.userName || 'النظام',
  };
}
