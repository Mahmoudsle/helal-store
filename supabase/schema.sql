-- ============================================================================
-- EL HELAL STORE ERP - Supabase PostgreSQL Schema, Foreign Keys, RLS & Realtime
-- Safe, idempotent migration script (NO DROP / NO RESET / NO DEMO DATA)
-- ============================================================================

-- Helper trigger function to maintain updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Shop Settings
CREATE TABLE IF NOT EXISTS public.shop_settings (
  id TEXT PRIMARY KEY DEFAULT 'general',
  shop_name TEXT NOT NULL DEFAULT 'الهلال ستور - EL HELAL STORE',
  shop_phone TEXT DEFAULT '',
  shop_address TEXT DEFAULT '',
  activity_start_date TEXT DEFAULT '',
  is_initial_setup_completed BOOLEAN NOT NULL DEFAULT FALSE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Accounts (Safe / Wallets / Fawry / Bank)
CREATE TABLE IF NOT EXISTS public.accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  balance NUMERIC NOT NULL DEFAULT 0,
  initial_balance NUMERIC NOT NULL DEFAULT 0,
  account_number TEXT,
  is_personal BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  allow_negative_balance BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  color TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Product Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Expense Categories
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT,
  accounting_type TEXT NOT NULL DEFAULT 'operating',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Products & Inventory
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  barcode TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  purchase_cost NUMERIC NOT NULL DEFAULT 0,
  selling_price NUMERIC NOT NULL DEFAULT 0,
  stock_quantity NUMERIC NOT NULL DEFAULT 0,
  min_alert_stock NUMERIC NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (barcode);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);

-- 6. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  balance_debt NUMERIC NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (phone);

-- 7. Suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  balance_due NUMERIC NOT NULL DEFAULT 0,
  initial_debt NUMERIC NOT NULL DEFAULT 0,
  created_at TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Store Users (ERP profiles/permissions; authentication handled by Supabase Auth)
CREATE TABLE IF NOT EXISTS public.store_users (
  id TEXT PRIMARY KEY,
  username TEXT,
  email TEXT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Sales Invoices
CREATE TABLE IF NOT EXISTS public.sales_invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  date TEXT NOT NULL,
  customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT,
  account_id TEXT REFERENCES public.accounts(id) ON DELETE SET NULL,
  payment_method TEXT,
  subtotal NUMERIC NOT NULL DEFAULT 0,
  discount NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL DEFAULT 0,
  paid_amount NUMERIC NOT NULL DEFAULT 0,
  remaining_debt NUMERIC NOT NULL DEFAULT 0,
  profit NUMERIC NOT NULL DEFAULT 0,
  is_returned BOOLEAN NOT NULL DEFAULT FALSE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_date ON public.sales_invoices (date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_customer ON public.sales_invoices (customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_account ON public.sales_invoices (account_id);

-- 10. Sales Invoice Items
CREATE TABLE IF NOT EXISTS public.sales_invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit_price NUMERIC NOT NULL DEFAULT 0,
  cost_price NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_items_invoice ON public.sales_invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_sales_items_product ON public.sales_invoice_items (product_id);

-- 11. Purchase Invoices
CREATE TABLE IF NOT EXISTS public.purchase_invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  date TEXT NOT NULL,
  supplier_id TEXT REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name TEXT,
  account_id TEXT REFERENCES public.accounts(id) ON DELETE SET NULL,
  subtotal NUMERIC NOT NULL DEFAULT 0,
  discount NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL DEFAULT 0,
  paid_amount NUMERIC NOT NULL DEFAULT 0,
  remaining_debt NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_date ON public.purchase_invoices (date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_supplier ON public.purchase_invoices (supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_account ON public.purchase_invoices (account_id);

-- 12. Purchase Invoice Items
CREATE TABLE IF NOT EXISTS public.purchase_invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES public.purchase_invoices(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit_cost NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchase_items_invoice ON public.purchase_invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON public.purchase_invoice_items (product_id);

-- 13. Financial Transactions (Safe & Wallets movements)
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  account_id TEXT REFERENCES public.accounts(id) ON DELETE SET NULL,
  to_account_id TEXT REFERENCES public.accounts(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
  supplier_id TEXT REFERENCES public.suppliers(id) ON DELETE SET NULL,
  order_id TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  net_profit NUMERIC DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON public.transactions (date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON public.transactions (account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON public.transactions (type);

-- 14. Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  category TEXT,
  accounting_type TEXT NOT NULL DEFAULT 'operating',
  account_id TEXT REFERENCES public.accounts(id) ON DELETE SET NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses (date DESC);

-- 15. Maintenance Orders (Unified v2 schema)
CREATE TABLE IF NOT EXISTS public.maintenance_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  intake_date TEXT NOT NULL,
  customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  supplier_id TEXT REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name TEXT,
  status TEXT NOT NULL DEFAULT 'received',
  cost NUMERIC NOT NULL DEFAULT 0,
  customer_price NUMERIC NOT NULL DEFAULT 0,
  paid_amount NUMERIC NOT NULL DEFAULT 0,
  remaining_amount NUMERIC NOT NULL DEFAULT 0,
  profit NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maintenance_status ON public.maintenance_orders (status);
CREATE INDEX IF NOT EXISTS idx_maintenance_intake_date ON public.maintenance_orders (intake_date DESC);

-- 16. Fawry Transactions
CREATE TABLE IF NOT EXISTS public.fawry_transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  account_id TEXT REFERENCES public.accounts(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Daily Shift Closings
CREATE TABLE IF NOT EXISTS public.daily_closings (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'closed',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Commission Rules
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  service_category TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Return Records
CREATE TABLE IF NOT EXISTS public.return_records (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Pre-Opening Entries
CREATE TABLE IF NOT EXISTS public.pre_opening_entries (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Historical Payments
CREATE TABLE IF NOT EXISTS public.historical_payments (
  id TEXT PRIMARY KEY,
  date TEXT,
  amount NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  category TEXT NOT NULL,
  action TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON public.audit_logs (timestamp DESC);

-- ============================================================================
-- updated_at Triggers
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'shop_settings','accounts','categories','expense_categories','products',
    'customers','suppliers','store_users','sales_invoices','sales_invoice_items',
    'purchase_invoices','purchase_invoice_items','transactions','expenses',
    'maintenance_orders','fawry_transactions','daily_closings','commission_rules',
    'return_records','pre_opening_entries','historical_payments','audit_logs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', tbl, tbl);
  END LOOP;
END $$;

-- ============================================================================
-- Row Level Security (RLS) & Table Privileges - Authenticated Owner Only
-- Unauthenticated visitors (anon) have ZERO read/write access on all tables.
-- Explicit GRANTs are required alongside RLS so authenticated users do not hit
-- "permission denied for table ..." when querying via PostgREST.
-- ============================================================================
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'shop_settings','accounts','categories','expense_categories','products',
    'customers','suppliers','store_users','sales_invoices','sales_invoice_items',
    'purchase_invoices','purchase_invoice_items','transactions','expenses',
    'maintenance_orders','fawry_transactions','daily_closings','commission_rules',
    'return_records','pre_opening_entries','historical_payments','audit_logs'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated', tbl);
    EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role', tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Authenticated users full access" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "Authenticated users full access" ON public.%I FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL)',
      tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- Enable Supabase Realtime across all operational tables for multi-device sync
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'shop_settings','accounts','categories','expense_categories','products',
    'customers','suppliers','store_users','sales_invoices','sales_invoice_items',
    'purchase_invoices','purchase_invoice_items','transactions','expenses',
    'maintenance_orders','fawry_transactions','daily_closings','commission_rules',
    'return_records','pre_opening_entries','historical_payments','audit_logs'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;
