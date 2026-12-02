import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createMaintenanceOrderState,
  updateMaintenanceOrderState,
  applyMaintenanceCustomerPayment,
  applyMaintenanceSupplierPayment,
  cancelMaintenanceOrderState,
} from '../src/services/maintenanceEngine.ts';
import { migrateLegacyMaintenanceOrder } from '../src/utils/maintenanceMigration.ts';
import type { Account, Customer, MaintenanceOrder, Supplier } from '../src/types/index.ts';

const baseUser = { id: 'usr_1', name: 'محمود هلال' };

function makeAccounts(): Account[] {
  return [
    { id: 'acc_cash', name: 'خزنة المحل', type: 'cash', balance: 1000, initialBalance: 1000 },
    { id: 'acc_voda', name: 'فودافون كاش', type: 'vodafone_cash', balance: 2000, initialBalance: 2000 },
  ];
}

function makeSuppliers(): Supplier[] {
  return [
    { id: 'sup_1', name: 'أبو رائد', phone: '010', balanceDue: 0, createdAt: '2026-01-01T00:00:00Z' },
  ];
}

test('1. Intake allows all empty fields and defaults customerName to عميل نقدي without fake transactions', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();
  const res = createMaintenanceOrderState(
    {},
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );

  assert.equal(res.newOrder.customerName, 'عميل نقدي');
  assert.equal(res.newOrder.status, 'received');
  assert.equal(res.newOrder.cost, 0);
  assert.equal(res.newOrder.customerPrice, 0);
  assert.equal(res.newOrder.paidAmount, 0);
  assert.equal(res.newOrder.profit, 0);
  assert.equal(res.newTransactions.length, 0);
  assert.equal(res.accounts[0].balance, 1000);
});

test('2. Status workflow: received -> in_progress -> done -> delivered', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();
  const c = createMaintenanceOrderState(
    { customerName: 'أحمد', deviceType: 'Samsung', model: 'A54' },
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );

  const u1 = updateMaintenanceOrderState(
    c.newOrder.id,
    { status: 'in_progress' },
    { accounts, suppliers, customers: [], maintenanceOrders: [c.newOrder], currentUser: baseUser }
  );
  assert.equal(u1.updatedOrder?.status, 'in_progress');

  const u2 = updateMaintenanceOrderState(
    c.newOrder.id,
    { status: 'done', customerPrice: 300 },
    { accounts, suppliers, customers: [], maintenanceOrders: u1.maintenanceOrders, currentUser: baseUser }
  );
  assert.equal(u2.updatedOrder?.status, 'done');
  assert.equal(u2.updatedOrder?.profit, 300);

  const d = applyMaintenanceCustomerPayment(
    c.newOrder.id,
    { amount: 300, accountId: 'acc_cash', markAsDelivered: true },
    { accounts, suppliers, customers: [], maintenanceOrders: u2.maintenanceOrders, currentUser: baseUser }
  );
  assert.equal(d.updatedOrder?.status, 'delivered');
  assert.equal(d.updatedOrder?.paidAmount, 300);
  assert.equal(d.updatedOrder?.remainingAmount, 0);
  assert.equal(d.accounts.find((a) => a.id === 'acc_cash')?.balance, 1300);
});

test('3. External maintenance (iPhone 11, Software, خارج المحل, أيمن, 400) + supplier payment from wallet', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();
  const c = createMaintenanceOrderState(
    {
      deviceType: 'iPhone',
      model: 'iPhone 11',
      maintenanceType: 'software',
      serviceLocation: 'external',
      supplierName: 'أيمن',
      cost: 400,
      customerPrice: 650,
    },
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );

  assert.equal(c.newOrder.serviceLocation, 'external');
  assert.equal(c.newOrder.supplierName, 'أيمن');
  assert.equal(c.newOrder.supplierRemainingDue, 400);
  assert.equal(c.newOrder.profit, 250);

  const ayman = c.suppliers.find((s) => s.name === 'أيمن');
  assert.ok(ayman, 'Supplier أيمن should be created and linked');
  assert.equal(ayman.balanceDue, 400);

  // Pay 400 to أيمن from Vodafone Cash
  const sp = applyMaintenanceSupplierPayment(
    c.newOrder.id,
    { amount: 400, accountId: 'acc_voda' },
    {
      accounts: c.accounts,
      suppliers: c.suppliers,
      customers: [],
      maintenanceOrders: [c.newOrder],
      currentUser: baseUser,
    }
  );

  assert.equal(sp.accounts.find((a) => a.id === 'acc_voda')?.balance, 1600);
  assert.equal(sp.suppliers.find((s) => s.id === ayman.id)?.balanceDue, 0);
  assert.equal(sp.updatedOrder?.supplierPaidAmount, 400);
  assert.equal(sp.updatedOrder?.supplierRemainingDue, 0);
  assert.equal(sp.newTransactions[0].orderId, c.newOrder.orderNumber);
  assert.equal(sp.newTransactions[0].supplierId, ayman.id);
});

test('4. Screen replacement (cost 450, customerPrice 700 -> profit 250) + immediate payment from safe', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();
  const c = createMaintenanceOrderState(
    {
      deviceType: 'Samsung',
      model: 'A15',
      maintenanceType: 'screen',
      serviceDetails: 'شاشة OLED',
      supplierId: 'sup_1',
      supplierName: 'أبو رائد',
      cost: 450,
      supplierPaidAmount: 450,
      supplierPaymentAccountId: 'acc_cash',
      customerPrice: 700,
    },
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );

  assert.equal(c.newOrder.profit, 250);
  assert.equal(c.newOrder.supplierPaidAmount, 450);
  assert.equal(c.newOrder.supplierRemainingDue, 0);
  assert.equal(c.accounts.find((a) => a.id === 'acc_cash')?.balance, 550);
  assert.equal(c.suppliers.find((s) => s.id === 'sup_1')?.balanceDue, 0);
});

test('5. Cancellation: empty order creates zero financial transactions', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();
  const c = createMaintenanceOrderState(
    { customerName: 'عميل' },
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );

  const cancelRes = cancelMaintenanceOrderState(
    c.newOrder.id,
    { reason: 'غير رأيه' },
    { accounts, suppliers, customers: [], maintenanceOrders: [c.newOrder], currentUser: baseUser }
  );

  assert.equal(cancelRes.success, true);
  assert.equal(cancelRes.updatedOrder?.status, 'cancelled');
  assert.equal(cancelRes.newTransactions.length, 0);
  assert.equal(cancelRes.newExpenses.length, 0);
  assert.equal(cancelRes.accounts[0].balance, 1000);
});

test('6. Cancellation Option A: returned to supplier (full refund & partial deduction)', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();

  // Case 6a: Full refund of 450
  const c1 = createMaintenanceOrderState(
    {
      maintenanceType: 'screen',
      supplierId: 'sup_1',
      cost: 450,
      supplierPaidAmount: 450,
      supplierPaymentAccountId: 'acc_cash',
      customerPrice: 700,
    },
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );
  assert.equal(c1.accounts.find((a) => a.id === 'acc_cash')?.balance, 550);

  const r1 = cancelMaintenanceOrderState(
    c1.newOrder.id,
    { partResolution: 'returned_to_supplier', supplierRefundedAmount: 450, supplierRefundAccountId: 'acc_cash' },
    { accounts: c1.accounts, suppliers: c1.suppliers, customers: [], maintenanceOrders: [c1.newOrder], currentUser: baseUser }
  );
  assert.equal(r1.accounts.find((a) => a.id === 'acc_cash')?.balance, 1000);
  assert.equal(r1.newExpenses.length, 0);
  assert.equal(r1.updatedOrder?.profit, 0);

  // Case 6b: Partial deduction (supplier kept 50, refunded 400)
  const r2 = cancelMaintenanceOrderState(
    c1.newOrder.id,
    { partResolution: 'returned_to_supplier', supplierRefundedAmount: 400, supplierRefundAccountId: 'acc_cash' },
    { accounts: c1.accounts, suppliers: c1.suppliers, customers: [], maintenanceOrders: [c1.newOrder], currentUser: baseUser }
  );
  assert.equal(r2.accounts.find((a) => a.id === 'acc_cash')?.balance, 950);
  assert.equal(r2.newExpenses.length, 1);
  assert.equal(r2.newExpenses[0].amount, 50);
  assert.equal(r2.updatedOrder?.profit, 0);
});

test('7. Cancellation Option B (not returned) + Customer deposit (refunded + kept)', () => {
  const accounts = makeAccounts();
  const suppliers = makeSuppliers();

  const c = createMaintenanceOrderState(
    {
      maintenanceType: 'screen',
      supplierId: 'sup_1',
      cost: 450,
      supplierPaidAmount: 450,
      supplierPaymentAccountId: 'acc_cash',
      customerPrice: 700,
      paidAmount: 200,
      paymentAccountId: 'acc_cash',
    },
    { accounts, suppliers, customers: [], maintenanceOrders: [], currentUser: baseUser }
  );
  // cash: 1000 - 450 + 200 = 750
  assert.equal(c.accounts.find((a) => a.id === 'acc_cash')?.balance, 750);

  const cancelRes = cancelMaintenanceOrderState(
    c.newOrder.id,
    {
      partResolution: 'not_returned',
      customerRefundedAmount: 150,
      customerRefundAccountId: 'acc_cash',
    },
    { accounts: c.accounts, suppliers: c.suppliers, customers: [], maintenanceOrders: [c.newOrder], currentUser: baseUser }
  );

  // cash: 750 - 150 = 600 (net: -450 part + 50 kept deposit = -400 -> 1000 - 400 = 600)
  assert.equal(cancelRes.accounts.find((a) => a.id === 'acc_cash')?.balance, 600);
  assert.equal(cancelRes.newExpenses.length, 1);
  assert.equal(cancelRes.newExpenses[0].amount, 450);
  assert.equal(cancelRes.updatedOrder?.cancellation?.customerKeptAmount, 50);
  assert.equal(cancelRes.updatedOrder?.profit, 50);
});

test('8. Legacy migration preserves all 6 real maintenance orders and fixes MO-2026-105', () => {
  const backupPath = 'backups/pre_maintenance_v2/full_backup_2026-12-02T09-30-57-085Z.json';
  const rawBackup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const legacyOrders = rawBackup.data.maintenance_orders;
  const txns = rawBackup.data.transactions;
  const accounts = rawBackup.data.accounts;

  assert.equal(legacyOrders.length, 6);
  const migrated: MaintenanceOrder[] = legacyOrders.map((o: any) =>
    migrateLegacyMaintenanceOrder(o, txns, accounts)
  );

  const mo105 = migrated.find((m) => m.orderNumber === 'MO-2026-105');
  assert.ok(mo105);
  assert.equal(mo105.cost, 350);
  assert.equal(mo105.customerPrice, 600);
  assert.equal(mo105.paidAmount, 600);
  assert.equal(mo105.profit, 250);
  assert.equal(mo105.supplierRemainingDue, 350);
  assert.equal(mo105.supplierName, 'ابو راىد');

  const mo106 = migrated.find((m) => m.orderNumber === 'MO-2026-106');
  assert.ok(mo106);
  assert.equal(mo106.status, 'received');
  assert.equal(mo106.deviceState, 'dead');
  assert.equal(mo106.customerPrice, 600);
  assert.equal(mo106.remainingAmount, 600);
});
