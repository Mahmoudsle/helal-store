import type {
  Account,
  Customer,
  Expense,
  MaintenanceCancellationInfo,
  MaintenanceCustomerPayment,
  MaintenanceOrder,
  MaintenanceStatus,
  MaintenanceSupplierPayment,
  Supplier,
  Transaction,
  User,
  CreateMaintenanceInput,
  CancelMaintenanceInput,
} from '../types/index.ts';
import {
  MAINTENANCE_STATUS_LABELS,
  computeMaintenanceProfit,
} from '../utils/maintenanceMigration.ts';

export interface MaintenanceEngineContext {
  accounts: Account[];
  suppliers: Supplier[];
  customers: Customer[];
  maintenanceOrders: MaintenanceOrder[];
  currentUser: Pick<User, 'id' | 'name'>;
  now?: string;
}

function makeUniqueId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

export function generateNextOrderNumber(orders: MaintenanceOrder[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 100;
  for (const o of orders) {
    const match = String(o.orderNumber || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxSeq) {
        maxSeq = n;
      }
    }
  }
  return `MO-${year}-${maxSeq + 1}`;
}

export function resolveOrCreateSupplier(
  suppliers: Supplier[],
  supplierId: string | undefined,
  supplierName: string | undefined,
  shouldCreate: boolean,
  now: string
): { supplier?: Supplier; createdSupplier?: Supplier } {
  if (supplierId) {
    const byId = suppliers.find((s) => s.id === supplierId);
    if (byId) return { supplier: byId };
  }
  const cleanName = (supplierName || '').trim();
  if (!cleanName) return {};

  const byName = suppliers.find(
    (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (byName) return { supplier: byName };

  if (!shouldCreate) return {};

  const newSup: Supplier = {
    id: makeUniqueId('sup'),
    name: cleanName,
    phone: 'غير مسجل',
    balanceDue: 0,
    initialDebt: 0,
    notes: 'مورد / فني صيانة',
    createdAt: now,
  };
  return { supplier: newSup, createdSupplier: newSup };
}

function getAccountName(accounts: Account[], accountId?: string): string {
  const acc = accounts.find((a) => a.id === accountId);
  return acc?.name || (accountId === 'acc_cash' ? 'خزنة المحل' : accountId || 'خزنة المحل');
}

export function createMaintenanceOrderState(
  input: CreateMaintenanceInput,
  ctx: MaintenanceEngineContext
): {
  newOrder: MaintenanceOrder;
  accounts: Account[];
  suppliers: Supplier[];
  createdSupplier?: Supplier;
  newTransactions: Transaction[];
  auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'suppliers'; targetId?: string }>;
} {
  const now = ctx.now || new Date().toISOString();
  const orderNumber = generateNextOrderNumber(ctx.maintenanceOrders);

  const customerName = (input.customerName || '').trim() || 'عميل نقدي';
  const customerPhone = (input.customerPhone || '').trim();
  const deviceType = (input.deviceType || '').trim();
  const model = (input.model || '').trim();
  const deviceState = input.deviceState === 'dead' ? 'dead' : 'working';
  const reportedDefect = (input.reportedDefect || '').trim();
  const serviceLocation = input.serviceLocation === 'external' ? 'external' : 'internal';
  const serviceDetails = (input.serviceDetails || '').trim() || undefined;

  const cost = Math.max(0, Number(input.cost || 0));
  const customerPrice = Math.max(0, Number(input.customerPrice || 0));
  const initialCustomerPaid = Math.max(0, Number(input.paidAmount || 0));
  const initialSupplierPaid = Math.min(cost, Math.max(0, Number(input.supplierPaidAmount || 0)));

  const shouldCreateSup = Boolean(
    (input.supplierName || '').trim() && (cost > 0 || initialSupplierPaid > 0 || serviceLocation === 'external')
  );
  const { supplier: resolvedSup, createdSupplier } = resolveOrCreateSupplier(
    ctx.suppliers,
    input.supplierId,
    input.supplierName,
    shouldCreateSup,
    now
  );

  let nextSuppliers = createdSupplier ? [createdSupplier, ...ctx.suppliers] : [...ctx.suppliers];
  let nextAccounts = [...ctx.accounts];
  const newTransactions: Transaction[] = [];
  const auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'suppliers'; targetId?: string }> = [];

  const hasSupplier = Boolean(resolvedSup || (input.supplierName || '').trim());
  const supplierRemainingDue = hasSupplier ? Math.max(0, cost - initialSupplierPaid) : 0;
  if (supplierRemainingDue > 0 && resolvedSup) {
    nextSuppliers = nextSuppliers.map((s) =>
      s.id === resolvedSup.id ? { ...s, balanceDue: (s.balanceDue || 0) + supplierRemainingDue } : s
    );
    auditLogs.push({
      action: 'مستحق مورد صيانة',
      details: `تسجيل مبلغ ${supplierRemainingDue} ج.م مستحق للمورد ${resolvedSup.name} لأمر صيانة ${orderNumber}`,
      category: 'suppliers',
      targetId: resolvedSup.id,
    });
  }

  const supplierPayments: MaintenanceSupplierPayment[] = [];
  if (initialSupplierPaid > 0) {
    const supAccId = input.supplierPaymentAccountId || 'acc_cash';
    nextAccounts = nextAccounts.map((acc) =>
      acc.id === supAccId ? { ...acc, balance: acc.balance - initialSupplierPaid } : acc
    );
    const supTx: Transaction = {
      id: makeUniqueId('tx_msup'),
      date: now,
      type: resolvedSup ? 'debt_payment' : 'purchase',
      accountId: supAccId,
      amount: initialSupplierPaid,
      supplierId: resolvedSup?.id,
      supplierName: resolvedSup?.name || (input.supplierName || '').trim() || 'مورد / فني',
      orderId: orderNumber,
      notes: `سداد تكلفة صيانة أمر ${orderNumber}${serviceDetails ? ` (${serviceDetails})` : ''}`,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
      createdAt: now,
      status: 'completed',
    };
    newTransactions.push(supTx);
    supplierPayments.push({
      id: makeUniqueId('sp'),
      amount: initialSupplierPaid,
      supplierId: resolvedSup?.id,
      supplierName: supTx.supplierName || 'مورد / فني',
      accountId: supAccId,
      accountName: getAccountName(ctx.accounts, supAccId),
      date: now,
      transactionId: supTx.id,
      notes: supTx.notes,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
    });
  }

  const customerPayments: MaintenanceCustomerPayment[] = [];
  if (initialCustomerPaid > 0) {
    const custAccId = input.paymentAccountId || 'acc_cash';
    nextAccounts = nextAccounts.map((acc) =>
      acc.id === custAccId ? { ...acc, balance: acc.balance + initialCustomerPaid } : acc
    );
    const custTx: Transaction = {
      id: makeUniqueId('tx_mcust'),
      date: now,
      type: 'maintenance',
      accountId: custAccId,
      amount: initialCustomerPaid,
      customerId: input.customerId,
      customerName,
      orderId: orderNumber,
      notes: `تحصيل صيانة (${customerPrice > 0 && initialCustomerPaid >= customerPrice ? 'كامل' : 'عربون'}) أمر ${orderNumber}`,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
      createdAt: now,
      status: 'completed',
    };
    newTransactions.push(custTx);
    customerPayments.push({
      id: makeUniqueId('cp'),
      amount: initialCustomerPaid,
      paymentKind: customerPrice > 0 && initialCustomerPaid >= customerPrice ? 'full' : 'deposit',
      accountId: custAccId,
      accountName: getAccountName(ctx.accounts, custAccId),
      date: now,
      transactionId: custTx.id,
      notes: custTx.notes,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
    });
  }

  const remainingAmount = Math.max(0, customerPrice - initialCustomerPaid);
  const profit = computeMaintenanceProfit('received', customerPrice, cost);
  const newOrderId = makeUniqueId('maint');

  const newOrder: MaintenanceOrder = {
    id: newOrderId,
    orderNumber,
    intakeDate: now,
    customerId: input.customerId,
    customerName,
    customerPhone,
    deviceType,
    model,
    deviceState,
    reportedDefect,
    maintenanceType: input.maintenanceType,
    serviceLocation,
    serviceDetails,
    supplierId: resolvedSup?.id,
    supplierName: resolvedSup?.name || (input.supplierName || '').trim() || undefined,
    cost,
    supplierPaidAmount: initialSupplierPaid,
    supplierRemainingDue,
    supplierPayments,
    customerPrice,
    paidAmount: initialCustomerPaid,
    remainingAmount,
    customerPayments,
    remainingDebtRecorded: false,
    profit,
    status: 'received',
    statusHistory: [
      {
        status: 'received',
        timestamp: now,
        userId: ctx.currentUser.id,
        userName: ctx.currentUser.name,
        note: 'تم استلام الجهاز',
      },
    ],
    notes: (input.notes || '').trim() || undefined,
    userId: ctx.currentUser.id,
    userName: ctx.currentUser.name,
  };

  const deviceSummary = [deviceType, model].filter(Boolean).join(' ') || 'جهاز';
  auditLogs.push({
    action: 'استلام صيانة',
    details: `استلام ${deviceSummary} للعميل ${customerName} (${orderNumber})`,
    category: 'maintenance',
    targetId: newOrder.id,
  });

  return {
    newOrder,
    accounts: nextAccounts,
    suppliers: nextSuppliers,
    createdSupplier,
    newTransactions,
    auditLogs,
  };
}

export function updateMaintenanceOrderState(
  orderId: string,
  updates: Partial<MaintenanceOrder>,
  ctx: MaintenanceEngineContext
): {
  updatedOrder?: MaintenanceOrder;
  maintenanceOrders: MaintenanceOrder[];
  suppliers: Supplier[];
  createdSupplier?: Supplier;
  auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'suppliers'; targetId?: string }>;
} {
  const now = ctx.now || new Date().toISOString();
  const oldOrder = ctx.maintenanceOrders.find((o) => o.id === orderId);
  if (!oldOrder) {
    return {
      maintenanceOrders: ctx.maintenanceOrders,
      suppliers: ctx.suppliers,
      auditLogs: [],
    };
  }

  let nextSuppliers = [...ctx.suppliers];
  let createdSupplier: Supplier | undefined;
  const auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'suppliers'; targetId?: string }> = [];

  const nextCost =
    updates.cost !== undefined ? Math.max(0, Number(updates.cost || 0)) : oldOrder.cost;
  const nextCustomerPrice =
    updates.customerPrice !== undefined
      ? Math.max(0, Number(updates.customerPrice || 0))
      : oldOrder.customerPrice;

  // Resolve supplier if changed or named
  let nextSupplierId = updates.supplierId !== undefined ? updates.supplierId : oldOrder.supplierId;
  let nextSupplierName =
    updates.supplierName !== undefined
      ? (updates.supplierName || '').trim() || undefined
      : oldOrder.supplierName;

  if (
    oldOrder.status !== 'cancelled' &&
    (updates.supplierId !== undefined || updates.supplierName !== undefined || updates.cost !== undefined)
  ) {
    const shouldCreate = Boolean(nextSupplierName && nextCost > 0 && !nextSupplierId);
    const resolved = resolveOrCreateSupplier(
      nextSuppliers,
      nextSupplierId,
      nextSupplierName,
      shouldCreate,
      now
    );
    if (resolved.createdSupplier) {
      createdSupplier = resolved.createdSupplier;
      nextSuppliers = [createdSupplier, ...nextSuppliers];
    }
    if (resolved.supplier) {
      nextSupplierId = resolved.supplier.id;
      nextSupplierName = resolved.supplier.name;
    }

    const oldDue = Math.max(0, oldOrder.cost - oldOrder.supplierPaidAmount);
    const newDue = Math.max(0, nextCost - oldOrder.supplierPaidAmount);

    if (oldOrder.supplierId === nextSupplierId) {
      const delta = newDue - oldDue;
      if (nextSupplierId && delta !== 0) {
        nextSuppliers = nextSuppliers.map((s) =>
          s.id === nextSupplierId
            ? { ...s, balanceDue: Math.max(0, (s.balanceDue || 0) + delta) }
            : s
        );
      }
    } else {
      if (oldOrder.supplierId && oldDue > 0) {
        nextSuppliers = nextSuppliers.map((s) =>
          s.id === oldOrder.supplierId
            ? { ...s, balanceDue: Math.max(0, (s.balanceDue || 0) - oldDue) }
            : s
        );
      }
      if (nextSupplierId && newDue > 0) {
        nextSuppliers = nextSuppliers.map((s) =>
          s.id === nextSupplierId
            ? { ...s, balanceDue: (s.balanceDue || 0) + newDue }
            : s
        );
      }
    }
  }

  const nextStatus: MaintenanceStatus =
    updates.status && oldOrder.status !== 'cancelled' ? updates.status : oldOrder.status;

  const statusChanged = nextStatus !== oldOrder.status;
  const nextHistory = statusChanged
    ? [
        ...oldOrder.statusHistory,
        {
          status: nextStatus,
          timestamp: now,
          userId: ctx.currentUser.id,
          userName: ctx.currentUser.name,
          note: `تغيير الحالة إلى: ${MAINTENANCE_STATUS_LABELS[nextStatus]}`,
        },
      ]
    : oldOrder.statusHistory;

  const nextCustomerName =
    updates.customerName !== undefined
      ? updates.customerName.trim() || 'عميل نقدي'
      : oldOrder.customerName;

  const hasSupplier = Boolean(nextSupplierId || nextSupplierName);
  const supplierRemainingDue = hasSupplier ? Math.max(0, nextCost - oldOrder.supplierPaidAmount) : 0;
  const remainingAmount =
    nextStatus === 'cancelled'
      ? 0
      : Math.max(0, nextCustomerPrice - oldOrder.paidAmount);
  const profit = computeMaintenanceProfit(
    nextStatus,
    nextCustomerPrice,
    nextCost,
    oldOrder.cancellation?.customerKeptAmount || 0
  );

  const updatedOrder: MaintenanceOrder = {
    ...oldOrder,
    ...updates,
    customerName: nextCustomerName,
    supplierId: nextSupplierId,
    supplierName: nextSupplierName,
    cost: nextCost,
    supplierRemainingDue,
    customerPrice: nextCustomerPrice,
    remainingAmount,
    status: nextStatus,
    statusHistory: nextHistory,
    profit,
    deliveredAt:
      nextStatus === 'delivered' && !oldOrder.deliveredAt ? now : oldOrder.deliveredAt,
    deliveredBy:
      nextStatus === 'delivered' && !oldOrder.deliveredBy
        ? ctx.currentUser.name
        : oldOrder.deliveredBy,
  };

  const nextOrders = ctx.maintenanceOrders.map((o) =>
    o.id === orderId ? updatedOrder : o
  );

  auditLogs.push({
    action: statusChanged ? 'تحديث حالة صيانة' : 'تعديل أمر صيانة',
    details: statusChanged
      ? `تغيير حالة ${oldOrder.orderNumber} إلى ${MAINTENANCE_STATUS_LABELS[nextStatus]}`
      : `تحديث بيانات أمر الصيانة ${oldOrder.orderNumber}`,
    category: 'maintenance',
    targetId: orderId,
  });

  return {
    updatedOrder,
    maintenanceOrders: nextOrders,
    suppliers: nextSuppliers,
    createdSupplier,
    auditLogs,
  };
}

export function applyMaintenanceCustomerPayment(
  orderId: string,
  payment: {
    amount: number;
    accountId: string;
    paymentKind?: 'deposit' | 'partial' | 'full';
    notes?: string;
    markAsDelivered?: boolean;
    recordRemainingAsDebt?: boolean;
    customerId?: string;
  },
  ctx: MaintenanceEngineContext
): {
  updatedOrder?: MaintenanceOrder;
  maintenanceOrders: MaintenanceOrder[];
  accounts: Account[];
  customers: Customer[];
  createdCustomer?: Customer;
  newTransactions: Transaction[];
  auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'customers'; targetId?: string }>;
} {
  const now = ctx.now || new Date().toISOString();
  const order = ctx.maintenanceOrders.find((o) => o.id === orderId);
  if (!order || order.status === 'cancelled') {
    return {
      maintenanceOrders: ctx.maintenanceOrders,
      accounts: ctx.accounts,
      customers: ctx.customers,
      newTransactions: [],
      auditLogs: [],
    };
  }

  const amt = Math.max(0, Number(payment.amount || 0));
  const accId = payment.accountId || 'acc_cash';
  let nextAccounts = [...ctx.accounts];
  let nextCustomers = [...ctx.customers];
  let createdCustomer: Customer | undefined;
  const newTransactions: Transaction[] = [];
  const auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'customers'; targetId?: string }> = [];

  let nextCustomerPayments = [...(order.customerPayments || [])];
  if (amt > 0) {
    nextAccounts = nextAccounts.map((acc) =>
      acc.id === accId ? { ...acc, balance: acc.balance + amt } : acc
    );
    const kind =
      payment.paymentKind ||
      (order.customerPrice > 0 && order.paidAmount + amt >= order.customerPrice
        ? 'full'
        : order.paidAmount === 0
        ? 'deposit'
        : 'partial');

    const kindLabel = kind === 'deposit' ? 'عربون' : kind === 'full' ? 'سداد كامل' : 'دفعة';
    const tx: Transaction = {
      id: makeUniqueId('tx_mcust'),
      date: now,
      type: 'maintenance',
      accountId: accId,
      amount: amt,
      customerId: payment.customerId || order.customerId,
      customerName: order.customerName,
      orderId: order.orderNumber,
      notes: payment.notes?.trim() || `تحصيل صيانة (${kindLabel}) أمر ${order.orderNumber}`,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
      createdAt: now,
      status: 'completed',
    };
    newTransactions.push(tx);
    nextCustomerPayments.push({
      id: makeUniqueId('cp'),
      amount: amt,
      paymentKind: kind,
      accountId: accId,
      accountName: getAccountName(ctx.accounts, accId),
      date: now,
      transactionId: tx.id,
      notes: tx.notes,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
    });
  }

  const newPaid = order.paidAmount + amt;
  // If customerPrice wasn't set yet and customer paid more than customerPrice, align or keep customerPrice
  const effectivePrice = order.customerPrice > 0 ? order.customerPrice : newPaid;
  const newRemaining = Math.max(0, effectivePrice - newPaid);

  let nextCustomerId = payment.customerId || order.customerId;
  let remainingDebtRecorded = Boolean(order.remainingDebtRecorded);

  if (payment.markAsDelivered && newRemaining > 0 && payment.recordRemainingAsDebt) {
    const matched = nextCustomerId
      ? nextCustomers.find((c) => c.id === nextCustomerId)
      : order.customerName !== 'عميل نقدي'
      ? nextCustomers.find(
          (c) =>
            (order.customerPhone && c.phone === order.customerPhone) ||
            c.name.trim() === order.customerName.trim()
        )
      : undefined;

    if (matched) {
      nextCustomerId = matched.id;
      nextCustomers = nextCustomers.map((c) =>
        c.id === matched.id ? { ...c, balanceDebt: (c.balanceDebt || 0) + newRemaining } : c
      );
      remainingDebtRecorded = true;
      auditLogs.push({
        action: 'تسجيل دين صيانة',
        details: `تسجيل متبقي صيانة ${newRemaining} ج.م كدين على العميل ${matched.name} (${order.orderNumber})`,
        category: 'customers',
        targetId: matched.id,
      });
    } else if (order.customerName && order.customerName !== 'عميل نقدي') {
      createdCustomer = {
        id: makeUniqueId('cust'),
        name: order.customerName,
        phone: order.customerPhone || 'غير مسجل',
        balanceDebt: newRemaining,
        initialDebtCategory: 'other',
        notes: `متبقي صيانة أمر ${order.orderNumber}`,
        createdAt: now,
      };
      nextCustomerId = createdCustomer.id;
      nextCustomers = [createdCustomer, ...nextCustomers];
      remainingDebtRecorded = true;
      auditLogs.push({
        action: 'إضافة عميل ودين صيانة',
        details: `إضافة العميل ${createdCustomer.name} وتسجيل متبقي صيانة ${newRemaining} ج.م`,
        category: 'customers',
        targetId: createdCustomer.id,
      });
    }
  }

  const nextStatus: MaintenanceStatus = payment.markAsDelivered ? 'delivered' : order.status;
  const statusChanged = nextStatus !== order.status;
  const nextHistory = statusChanged
    ? [
        ...order.statusHistory,
        {
          status: 'delivered' as MaintenanceStatus,
          timestamp: now,
          userId: ctx.currentUser.id,
          userName: ctx.currentUser.name,
          note: `تم تسليم الجهاز للعميل${amt > 0 ? ` وتحصيل ${amt} ج.م` : ''}${newRemaining > 0 ? ` (متبقي: ${newRemaining} ج.م)` : ''}`,
        },
      ]
    : order.statusHistory;

  const updatedOrder: MaintenanceOrder = {
    ...order,
    customerId: nextCustomerId,
    customerPrice: effectivePrice,
    paidAmount: newPaid,
    remainingAmount: newRemaining,
    customerPayments: nextCustomerPayments,
    remainingDebtRecorded,
    status: nextStatus,
    statusHistory: nextHistory,
    profit: computeMaintenanceProfit(nextStatus, effectivePrice, order.cost),
    deliveredAt: payment.markAsDelivered ? order.deliveredAt || now : order.deliveredAt,
    deliveredBy: payment.markAsDelivered ? order.deliveredBy || ctx.currentUser.name : order.deliveredBy,
  };

  const nextOrders = ctx.maintenanceOrders.map((o) => (o.id === orderId ? updatedOrder : o));

  if (amt > 0 || payment.markAsDelivered) {
    auditLogs.push({
      action: payment.markAsDelivered ? 'تسليم صيانة' : 'تحصيل صيانة',
      details: `${payment.markAsDelivered ? 'تسليم' : 'تحصيل'} أمر ${order.orderNumber} — مبلغ ${amt} ج.م${newRemaining > 0 ? ` (متبقي ${newRemaining} ج.م)` : ''}`,
      category: 'maintenance',
      targetId: orderId,
    });
  }

  return {
    updatedOrder,
    maintenanceOrders: nextOrders,
    accounts: nextAccounts,
    customers: nextCustomers,
    createdCustomer,
    newTransactions,
    auditLogs,
  };
}

export function applyMaintenanceSupplierPayment(
  orderId: string,
  payment: {
    amount: number;
    accountId: string;
    supplierId?: string;
    supplierName?: string;
    notes?: string;
  },
  ctx: MaintenanceEngineContext
): {
  updatedOrder?: MaintenanceOrder;
  maintenanceOrders: MaintenanceOrder[];
  accounts: Account[];
  suppliers: Supplier[];
  createdSupplier?: Supplier;
  newTransactions: Transaction[];
  auditLogs: Array<{ action: string; details: string; category: 'maintenance' | 'suppliers'; targetId?: string }>;
} {
  const now = ctx.now || new Date().toISOString();
  const order = ctx.maintenanceOrders.find((o) => o.id === orderId);
  const amt = Math.max(0, Number(payment.amount || 0));
  if (!order || order.status === 'cancelled' || amt <= 0) {
    return {
      maintenanceOrders: ctx.maintenanceOrders,
      accounts: ctx.accounts,
      suppliers: ctx.suppliers,
      newTransactions: [],
      auditLogs: [],
    };
  }

  const accId = payment.accountId || 'acc_cash';
  const resolved = resolveOrCreateSupplier(
    ctx.suppliers,
    payment.supplierId || order.supplierId,
    payment.supplierName || order.supplierName,
    Boolean((payment.supplierName || order.supplierName || '').trim()),
    now
  );

  let nextSuppliers = resolved.createdSupplier
    ? [resolved.createdSupplier, ...ctx.suppliers]
    : [...ctx.suppliers];

  const supId = resolved.supplier?.id;
  const supName =
    resolved.supplier?.name ||
    (payment.supplierName || order.supplierName || '').trim() ||
    'مورد / فني';

  // Deduct from the chosen safe/wallet
  const nextAccounts = ctx.accounts.map((acc) =>
    acc.id === accId ? { ...acc, balance: acc.balance - amt } : acc
  );

  const newSupplierPaid = order.supplierPaidAmount + amt;
  const nextCost = Math.max(order.cost, newSupplierPaid);
  // Only reduce supplier balanceDue by the portion of this order's recorded debt (prevents eating unrelated debts)
  const debtReduction = Math.min(amt, Math.max(0, order.cost - order.supplierPaidAmount));
  if (supId && debtReduction > 0) {
    nextSuppliers = nextSuppliers.map((s) =>
      s.id === supId ? { ...s, balanceDue: Math.max(0, (s.balanceDue || 0) - debtReduction) } : s
    );
  }

  const tx: Transaction = {
    id: makeUniqueId('tx_msup'),
    date: now,
    type: supId ? 'debt_payment' : 'purchase',
    accountId: accId,
    amount: amt,
    supplierId: supId,
    supplierName: supName,
    orderId: order.orderNumber,
    notes:
      payment.notes?.trim() ||
      `سداد صيانة للمورد ${supName} - أمر ${order.orderNumber}`,
    userId: ctx.currentUser.id,
    userName: ctx.currentUser.name,
    createdAt: now,
    status: 'completed',
  };

  const spRecord: MaintenanceSupplierPayment = {
    id: makeUniqueId('sp'),
    amount: amt,
    supplierId: supId,
    supplierName: supName,
    accountId: accId,
    accountName: getAccountName(ctx.accounts, accId),
    date: now,
    transactionId: tx.id,
    notes: tx.notes,
    userId: ctx.currentUser.id,
    userName: ctx.currentUser.name,
  };

  const nextRemainingDue = Math.max(0, nextCost - newSupplierPaid);
  const updatedOrder: MaintenanceOrder = {
    ...order,
    supplierId: supId || order.supplierId,
    supplierName: supName,
    cost: nextCost,
    supplierPaidAmount: newSupplierPaid,
    supplierRemainingDue: nextRemainingDue,
    supplierPayments: [...(order.supplierPayments || []), spRecord],
    profit: computeMaintenanceProfit(order.status, order.customerPrice, nextCost),
  };

  const nextOrders = ctx.maintenanceOrders.map((o) => (o.id === orderId ? updatedOrder : o));

  return {
    updatedOrder,
    maintenanceOrders: nextOrders,
    accounts: nextAccounts,
    suppliers: nextSuppliers,
    createdSupplier: resolved.createdSupplier,
    newTransactions: [tx],
    auditLogs: [
      {
        action: 'سداد مورد صيانة',
        details: `سداد ${amt} ج.م للمورد ${supName} من ${getAccountName(ctx.accounts, accId)} لأمر ${order.orderNumber}`,
        category: 'suppliers',
        targetId: supId || orderId,
      },
    ],
  };
}

export function cancelMaintenanceOrderState(
  orderId: string,
  input: CancelMaintenanceInput,
  ctx: MaintenanceEngineContext
): {
  success: boolean;
  error?: string;
  updatedOrder?: MaintenanceOrder;
  maintenanceOrders: MaintenanceOrder[];
  accounts: Account[];
  suppliers: Supplier[];
  newTransactions: Transaction[];
  newExpenses: Expense[];
  auditLogs: Array<{ action: string; details: string; category: 'maintenance'; targetId?: string }>;
} {
  const now = ctx.now || new Date().toISOString();
  const order = ctx.maintenanceOrders.find((o) => o.id === orderId);
  if (!order) {
    return {
      success: false,
      error: 'أمر الصيانة غير موجود',
      maintenanceOrders: ctx.maintenanceOrders,
      accounts: ctx.accounts,
      suppliers: ctx.suppliers,
      newTransactions: [],
      newExpenses: [],
      auditLogs: [],
    };
  }
  if (order.status === 'cancelled') {
    return {
      success: false,
      error: 'أمر الصيانة ملغى بالفعل',
      maintenanceOrders: ctx.maintenanceOrders,
      accounts: ctx.accounts,
      suppliers: ctx.suppliers,
      newTransactions: [],
      newExpenses: [],
      auditLogs: [],
    };
  }

  let nextAccounts = [...ctx.accounts];
  let nextSuppliers = [...ctx.suppliers];
  const newTransactions: Transaction[] = [];
  const newExpenses: Expense[] = [];

  const totalCost = Math.max(0, Number(order.cost || 0));
  const supplierPaid = Math.max(0, Number(order.supplierPaidAmount || 0));
  const supplierDue = Math.max(0, totalCost - supplierPaid);

  const hasSupplierPart = totalCost > 0 || supplierPaid > 0;
  const partResolution = hasSupplierPart
    ? input.partResolution || 'not_returned'
    : 'none';

  let supplierRefundedAmount = 0;
  let supplierRefundAccountId: string | undefined;
  let supplierDebtReversed = 0;
  let lossExpenseAmount = 0;
  let lossExpenseId: string | undefined;

  if (hasSupplierPart) {
    const defaultPaidAcc =
      order.supplierPayments?.[order.supplierPayments.length - 1]?.accountId || 'acc_cash';

    if (partResolution === 'returned_to_supplier') {
      supplierRefundedAmount = Math.min(
        supplierPaid,
        Math.max(0, Number(input.supplierRefundedAmount ?? supplierPaid))
      );
      supplierDebtReversed = Math.min(
        supplierDue,
        Math.max(0, Number(input.supplierDebtReversed ?? supplierDue))
      );
      lossExpenseAmount = Math.max(
        0,
        totalCost - (supplierRefundedAmount + supplierDebtReversed)
      );

      if (supplierRefundedAmount > 0) {
        supplierRefundAccountId = input.supplierRefundAccountId || defaultPaidAcc;
        nextAccounts = nextAccounts.map((acc) =>
          acc.id === supplierRefundAccountId
            ? { ...acc, balance: acc.balance + supplierRefundedAmount }
            : acc
        );
        newTransactions.push({
          id: makeUniqueId('tx_mref_sup'),
          date: now,
          type: 'purchase_return',
          accountId: supplierRefundAccountId,
          amount: supplierRefundedAmount,
          supplierId: order.supplierId,
          supplierName: order.supplierName,
          orderId: order.orderNumber,
          notes: `استرداد قيمة قطعة ملغاة من المورد ${order.supplierName || ''} - أمر ${order.orderNumber}`,
          userId: ctx.currentUser.id,
          userName: ctx.currentUser.name,
          createdAt: now,
          status: 'completed',
        });
      }

      if (supplierDebtReversed > 0 && order.supplierId) {
        nextSuppliers = nextSuppliers.map((s) =>
          s.id === order.supplierId
            ? { ...s, balanceDue: Math.max(0, (s.balanceDue || 0) - supplierDebtReversed) }
            : s
        );
      }

      if (lossExpenseAmount > 0) {
        lossExpenseId = makeUniqueId('exp_mloss');
        newExpenses.push({
          id: lossExpenseId,
          title: `فرق/خصم إرجاع قطعة صيانة - ${order.orderNumber}`,
          amount: lossExpenseAmount,
          category: 'exp_cat_tools',
          categoryName: 'أدوات ومستهلكات صيانة',
          accountingType: 'operating',
          accountId: defaultPaidAcc,
          date: now,
          notes: `خصم المورد عند إرجاع قطعة لأمر صيانة ${order.orderNumber} (${order.deviceType} ${order.model})`,
          userId: ctx.currentUser.id,
          userName: ctx.currentUser.name,
          status: 'active',
        });
      }
    } else if (partResolution === 'not_returned') {
      // Payment & supplier account stay as is; record cost as expense/loss tied to the order
      if (totalCost > 0) {
        lossExpenseAmount = totalCost;
        lossExpenseId = makeUniqueId('exp_mloss');
        newExpenses.push({
          id: lossExpenseId,
          title: `خسارة قطعة/تكلفة صيانة ملغاة - ${order.orderNumber}`,
          amount: totalCost,
          category: 'exp_cat_tools',
          categoryName: 'أدوات ومستهلكات صيانة',
          accountingType: 'operating',
          accountId: defaultPaidAcc,
          date: now,
          notes: `قطعة/خدمة صيانة لم تُرد للمورد لأمر ${order.orderNumber} (${order.deviceType} ${order.model})`,
          userId: ctx.currentUser.id,
          userName: ctx.currentUser.name,
          status: 'active',
        });
      }
    }
  }

  // Customer deposit handling
  const custPaid = Math.max(0, Number(order.paidAmount || 0));
  const customerRefundedAmount = Math.min(
    custPaid,
    Math.max(0, Number(input.customerRefundedAmount ?? 0))
  );
  const customerKeptAmount = Math.max(0, custPaid - customerRefundedAmount);
  let customerRefundAccountId: string | undefined;

  if (customerRefundedAmount > 0) {
    customerRefundAccountId =
      input.customerRefundAccountId ||
      order.customerPayments?.[order.customerPayments.length - 1]?.accountId ||
      'acc_cash';
    nextAccounts = nextAccounts.map((acc) =>
      acc.id === customerRefundAccountId
        ? { ...acc, balance: acc.balance - customerRefundedAmount }
        : acc
    );
    newTransactions.push({
      id: makeUniqueId('tx_mref_cust'),
      date: now,
      type: 'sale_return',
      accountId: customerRefundAccountId,
      amount: customerRefundedAmount,
      customerId: order.customerId,
      customerName: order.customerName,
      orderId: order.orderNumber,
      notes: `رد عربون صيانة ملغاة للعميل ${order.customerName} - أمر ${order.orderNumber}`,
      userId: ctx.currentUser.id,
      userName: ctx.currentUser.name,
      createdAt: now,
      status: 'completed',
    });
  }

  const cancellation: MaintenanceCancellationInfo = {
    cancelledAt: now,
    cancelledBy: ctx.currentUser.name,
    reason: (input.reason || '').trim() || undefined,
    partResolution,
    supplierRefundedAmount,
    supplierRefundAccountId,
    supplierDebtReversed,
    lossExpenseAmount,
    lossExpenseId,
    customerPaidBeforeCancel: custPaid,
    customerRefundedAmount,
    customerRefundAccountId,
    customerKeptAmount,
  };

  const summaryParts: string[] = ['تم إلغاء الاستلام'];
  if (partResolution === 'returned_to_supplier') {
    summaryParts.push(
      `اتردّت للمورد (مسترد: ${supplierRefundedAmount + supplierDebtReversed} ج.م${lossExpenseAmount > 0 ? `، مصروف فرق: ${lossExpenseAmount} ج.م` : ''})`
    );
  } else if (partResolution === 'not_returned' && lossExpenseAmount > 0) {
    summaryParts.push(`لم تُرد — سُجلت خسارة ${lossExpenseAmount} ج.م`);
  }
  if (custPaid > 0) {
    summaryParts.push(
      `عربون العميل (${custPaid} ج.م): رُد ${customerRefundedAmount} ج.م، احتُفظ بـ ${customerKeptAmount} ج.م`
    );
  }

  const updatedOrder: MaintenanceOrder = {
    ...order,
    status: 'cancelled',
    remainingAmount: 0,
    supplierRemainingDue:
      partResolution === 'returned_to_supplier'
        ? Math.max(0, supplierDue - supplierDebtReversed)
        : supplierDue,
    profit: computeMaintenanceProfit('cancelled', order.customerPrice, totalCost, customerKeptAmount),
    cancellation,
    statusHistory: [
      ...order.statusHistory,
      {
        status: 'cancelled',
        timestamp: now,
        userId: ctx.currentUser.id,
        userName: ctx.currentUser.name,
        note: summaryParts.join(' | '),
      },
    ],
  };

  const nextOrders = ctx.maintenanceOrders.map((o) => (o.id === orderId ? updatedOrder : o));

  return {
    success: true,
    updatedOrder,
    maintenanceOrders: nextOrders,
    accounts: nextAccounts,
    suppliers: nextSuppliers,
    newTransactions,
    newExpenses,
    auditLogs: [
      {
        action: 'إلغاء استلام صيانة',
        details: `${order.orderNumber} (${order.customerName}) — ${summaryParts.join(' | ')}`,
        category: 'maintenance',
        targetId: orderId,
      },
    ],
  };
}
