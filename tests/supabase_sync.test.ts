import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildRowForTable,
  buildSaleItemRows,
  buildPurchaseItemRows,
  stripFkColumnsFromRows,
  type KnownParentIds,
} from '../src/services/supabaseDb.ts';
import { normalizeSupabaseUrl } from '../src/services/supabaseClient.ts';
import { extractLegacyBrowserBackup, hasLegacyBrowserData } from '../src/utils/browserBackup.ts';
import { getLocalDateISO } from '../src/utils/date.ts';
import {
  findCashAccount,
  findVodafoneAccount,
  findInstapayAccount,
  findFawryMainAccount,
} from '../src/utils/accounts.ts';
import { DEFAULT_PRODUCT_CATEGORIES, DEFAULT_EXPENSE_CATEGORIES } from '../src/types/index.ts';

test('1. supabase/schema.sql covers all ERP tables, FKs, RLS, and Realtime', () => {
  const sql = fs.readFileSync('supabase/schema.sql', 'utf8');

  const requiredTables = [
    'shop_settings',
    'accounts',
    'categories',
    'expense_categories',
    'products',
    'customers',
    'suppliers',
    'store_users',
    'sales_invoices',
    'sales_invoice_items',
    'purchase_invoices',
    'purchase_invoice_items',
    'transactions',
    'expenses',
    'maintenance_orders',
    'fawry_transactions',
    'daily_closings',
    'commission_rules',
    'return_records',
    'pre_opening_entries',
    'historical_payments',
    'audit_logs',
  ];

  for (const tbl of requiredTables) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}`), `Missing table ${tbl}`);
    assert.match(sql, new RegExp(`'${tbl}'`), `Table ${tbl} missing from RLS/Realtime loop`);
  }

  assert.match(sql, /REFERENCES public\.sales_invoices\(id\) ON DELETE CASCADE/);
  assert.match(sql, /REFERENCES public\.purchase_invoices\(id\) ON DELETE CASCADE/);
  assert.match(sql, /GRANT USAGE ON SCHEMA public TO authenticated, service_role/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.%I FROM PUBLIC, anon/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.%I TO authenticated/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /TO authenticated USING \(auth\.uid\(\) IS NOT NULL\)/);
  assert.match(sql, /ALTER PUBLICATION supabase_realtime ADD TABLE/);
});

test('2. No hardcoded Supabase keys or service_role references exist in src/', () => {
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  };

  for (const file of walk('src')) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('service_role'), false, `Found forbidden service_role in ${file}`);
    assert.equal(/https:\/\/[a-z0-9]+\.supabase\.co/i.test(content), false, `Found hardcoded Supabase URL in ${file}`);
  }
});

test('3. Relational invoice & item mapping preserves FKs and safely handles deleted parent IDs', () => {
  const parents: KnownParentIds = {
    accountIds: new Set(['acc_cash']),
    customerIds: new Set(['cust_1']),
    supplierIds: new Set(['sup_1']),
    productIds: new Set(['prod_1']),
  };

  const saleInv: any = {
    id: 'sale_1',
    invoiceNumber: 'INV-101',
    date: '2026-12-02T10:00:00Z',
    customerId: 'cust_1',
    customerName: 'محمد',
    paymentAccountId: 'acc_cash',
    paymentMethod: 'cash',
    subtotal: 500,
    discount: 0,
    total: 500,
    paidAmount: 500,
    remainingDebt: 0,
    profit: 150,
    items: [
      { productId: 'prod_1', productName: 'جراب', quantity: 2, unitPrice: 250, costPrice: 175, total: 500 },
      { productId: 'prod_deleted', productName: 'صنف قديم', quantity: 1, unitPrice: 50, costPrice: 30, total: 50 },
    ],
  };

  const invRow = buildRowForTable('sales_invoices', saleInv, parents);
  assert.equal(invRow.customer_id, 'cust_1');
  assert.equal(invRow.account_id, 'acc_cash');
  assert.equal(invRow.profit, 150);

  const itemRows = buildSaleItemRows(saleInv, parents);
  assert.equal(itemRows.length, 2);
  assert.equal(itemRows[0].invoice_id, 'sale_1');
  assert.equal(itemRows[0].product_id, 'prod_1');
  assert.equal(itemRows[1].product_id, null);
  assert.equal(itemRows[1].data.productId, 'prod_deleted');

  const purchInv: any = {
    id: 'purch_1',
    invoiceNumber: 'PINV-1',
    date: '2026-12-02T11:00:00Z',
    supplierId: 'sup_1',
    supplierName: 'المورد',
    paymentAccountId: 'acc_cash',
    subtotal: 300,
    discount: 0,
    total: 300,
    paidAmount: 300,
    remainingDue: 0,
    items: [{ productId: 'prod_1', productName: 'جراب', quantity: 2, unitCost: 150, total: 300 }],
  };
  const pRow = buildRowForTable('purchase_invoices', purchInv, parents);
  assert.equal(pRow.supplier_id, 'sup_1');
  const pItems = buildPurchaseItemRows(purchInv, parents);
  assert.equal(pItems[0].invoice_id, 'purch_1');
  assert.equal(pItems[0].product_id, 'prod_1');
});

test('4. Browser localStorage backup extractor reads legacy data accurately without modifying localStorage', () => {
  const storeMap = new Map<string, string>();
  const sampleBackup = {
    accounts: [{ id: 'acc_cash', name: 'الخزنة', type: 'cash', balance: 5000, initialBalance: 5000 }],
    products: [{ id: 'p1', name: 'شاحن', category: 'chargers', purchaseCost: 100, sellingPrice: 180, stockQuantity: 10, minAlertStock: 2 }],
    salesInvoices: [{ id: 's1', invoiceNumber: 'INV-1', date: '2026-12-01', items: [{ productId: 'p1', productName: 'شاحن', quantity: 1, unitPrice: 180, costPrice: 100, total: 180 }], subtotal: 180, discount: 0, total: 180, paidAmount: 180, remainingDebt: 0, profit: 80 }],
    maintenanceOrders: [{ id: 'm1', orderNumber: 'MO-1', intakeDate: '2026-12-01', customerName: 'عميل', model: 'A15', reportedDefect: 'شاشة', preliminaryPrice: 500, finalPrice: 500, paidAmount: 500, remainingAmount: 0, status: 'delivered', spareParts: [], technicianFee: 0, otherExpenses: 0, discount: 0 }],
    transactions: [],
  };
  storeMap.set('EL_HELAL_STORE_DATA_V3_LIVE', JSON.stringify(sampleBackup));

  (globalThis as any).localStorage = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => storeMap.set(k, v),
  };

  assert.equal(hasLegacyBrowserData(), true);
  const extracted = extractLegacyBrowserBackup();
  assert.ok(extracted);
  assert.equal(extracted.accounts.length, 1);
  assert.equal(extracted.products.length, 1);
  assert.equal(extracted.salesInvoices.length, 1);
  assert.equal(extracted.maintenanceOrders.length, 1);
  assert.equal(extracted.maintenanceOrders[0].customerPrice, 500);
  assert.equal(extracted.maintenanceOrders[0].profit, 500);

  delete (globalThis as any).localStorage;
});

test('5. normalizeSupabaseUrl returns clean base origin without trailing slash, path, or quotes', () => {
  assert.equal(normalizeSupabaseUrl('https://demo123.supabase.co'), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://demo123.supabase.co/'), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://demo123.supabase.co/rest/v1'), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://demo123.supabase.co/auth/v1/'), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl('"https://demo123.supabase.co/rest/v1"'), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl("'https://demo123.supabase.co/'"), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl('demo123.supabase.co/rest/v1'), 'https://demo123.supabase.co');
  assert.equal(normalizeSupabaseUrl(''), '');
});

test('6. Local date helper, account lookup helpers, and default category fallbacks work accurately', () => {
  assert.equal(getLocalDateISO(new Date(2026, 11, 3, 0, 30, 0)), '2026-12-03');
  assert.equal(getLocalDateISO(new Date(2026, 0, 5, 23, 59, 0)), '2026-01-05');

  const accounts: any[] = [
    { id: 'acc_cash', name: 'الخزنة', type: 'cash', balance: 1000, initialBalance: 1000 },
    { id: 'acc_voda_cash', name: 'فودافون', type: 'vodafone_cash', balance: 2000, initialBalance: 2000 },
    { id: 'acc_insta', name: 'إنستاباي', type: 'instapay', balance: 3000, initialBalance: 3000 },
    { id: 'acc_fawry_main', name: 'فوري', type: 'fawry', balance: 4000, initialBalance: 4000 },
  ];
  assert.equal(findCashAccount(accounts)?.id, 'acc_cash');
  assert.equal(findVodafoneAccount(accounts)?.id, 'acc_voda_cash');
  assert.equal(findInstapayAccount(accounts)?.id, 'acc_insta');
  assert.equal(findFawryMainAccount(accounts)?.id, 'acc_fawry_main');

  assert.ok(DEFAULT_PRODUCT_CATEGORIES.length >= 9);
  assert.ok(DEFAULT_EXPENSE_CATEGORIES.length >= 8);
});

test('7. FK fallback nulls conflicting relational column while preserving original data JSONB', () => {
  const parents: KnownParentIds = {
    accountIds: new Set(['acc_cash']),
    customerIds: new Set(['cust_1']),
    supplierIds: new Set([]),
    productIds: new Set([]),
  };

  const txWithMissingCustomer = buildRowForTable(
    'transactions',
    {
      id: 'tx_1',
      date: '2026-12-03T10:00:00Z',
      type: 'debt_payment',
      accountId: 'acc_cash',
      customerId: 'cust_deleted',
      amount: 200,
    },
    parents
  );
  assert.equal(txWithMissingCustomer.customer_id, null);
  assert.equal(txWithMissingCustomer.account_id, 'acc_cash');
  assert.equal(txWithMissingCustomer.data.customerId, 'cust_deleted');

  const txWithCustomer = buildRowForTable(
    'transactions',
    {
      id: 'tx_2',
      date: '2026-12-03T10:00:00Z',
      type: 'debt_payment',
      accountId: 'acc_cash',
      customerId: 'cust_1',
      amount: 300,
    },
    parents
  );
  const stripped = stripFkColumnsFromRows(
    [txWithCustomer],
    'insert or update on table "transactions" violates foreign key constraint "transactions_customer_id_fkey"'
  );
  assert.equal(stripped[0].customer_id, null);
  assert.equal(stripped[0].account_id, 'acc_cash');
  assert.equal(stripped[0].data.customerId, 'cust_1');
});
