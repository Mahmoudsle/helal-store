import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { generateUUID } from '../utils/uuid.ts';
import { User, AuditLog, UserPermissions } from '../types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');
const dataDir = path.resolve(rootDir, 'data');
const backupsDir = path.resolve(rootDir, 'backups');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(backupsDir)) {
  fs.mkdirSync(backupsDir, { recursive: true });
}

const dbPath = process.env.ALHELAL_DB_PATH
  ? path.resolve(rootDir, process.env.ALHELAL_DB_PATH)
  : path.resolve(dataDir, 'alhelal.sqlite');
console.log(`[SQLite] Initializing database at: ${dbPath}`);

export const db = new DatabaseSync(dbPath);

// Enable WAL mode & crash resilience
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

// All ERP Collections
export const COLLECTIONS = [
  'accounts',
  'products',
  'customers',
  'suppliers',
  'transactions',
  'expenses',
  'maintenance_orders',
  'sales_invoices',
  'purchase_invoices',
  'fawry_transactions',
  'daily_closings',
  'commission_rules',
  'audit_logs',
  'return_records',
  'pre_opening_entries',
  'categories',
  'expense_categories',
  'users',
  'shop_settings',
] as const;

export type CollectionName = typeof COLLECTIONS[number];

// Create tables for each collection
for (const col of COLLECTIONS) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "${col}" (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

// Metadata table
db.exec(`
  CREATE TABLE IF NOT EXISTS "app_metadata" (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// 1. Offline Sync Queue table for Cloud Auto-Sync
db.exec(`
  CREATE TABLE IF NOT EXISTS "sync_queue" (
    id TEXT PRIMARY KEY,
    collection TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL,
    synced_at TEXT
  );
  CREATE INDEX IF NOT EXISTS "idx_sync_queue_status" ON "sync_queue" (status, created_at);
  CREATE INDEX IF NOT EXISTS "idx_sync_queue_entity" ON "sync_queue" (collection, entity_id);
`);

// 2. Sync Logs table
db.exec(`
  CREATE TABLE IF NOT EXISTS "sync_logs" (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    details TEXT,
    timestamp TEXT NOT NULL,
    status TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS "idx_sync_logs_timestamp" ON "sync_logs" (timestamp DESC);
`);

// 3. Fawry Incoming Webhooks table (Strict Idempotency & Offline Storage)
db.exec(`
  CREATE TABLE IF NOT EXISTS "fawry_incoming_webhooks" (
    reference_no TEXT PRIMARY KEY,
    provider TEXT NOT NULL DEFAULT 'fawry',
    status TEXT NOT NULL,
    amount REAL NOT NULL,
    payload TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    processed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    processed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS "idx_fawry_webhooks_processed" ON "fawry_incoming_webhooks" (processed, created_at);
`);

// 4. Fawry Statement Records (Offline-First Reconciliation & Statement Auditing)
db.exec(`
  CREATE TABLE IF NOT EXISTS "fawry_statement_records" (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL,
    reference_no TEXT NOT NULL,
    transaction_date TEXT,
    service_type TEXT,
    amount REAL NOT NULL,
    commission REAL NOT NULL DEFAULT 0,
    net_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    match_status TEXT NOT NULL DEFAULT 'UNMATCHED',
    matched_ref TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS "idx_fawry_statement_batch" ON "fawry_statement_records" (batch_id);
  CREATE INDEX IF NOT EXISTS "idx_fawry_statement_ref" ON "fawry_statement_records" (reference_no);
`);

// 5. User Sessions Table (Stateful Server-Managed Sessions)
db.exec(`
  CREATE TABLE IF NOT EXISTS "user_sessions" (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS "idx_sessions_user" ON "user_sessions" (user_id);
  CREATE INDEX IF NOT EXISTS "idx_sessions_expires" ON "user_sessions" (expires_at);
`);

export interface SyncQueueItem {
  id: string;
  collection: string;
  action: 'insert' | 'update' | 'delete';
  entity_id: string;
  payload: any;
  status: 'pending' | 'in_progress' | 'synced' | 'failed';
  attempts: number;
  last_error: string | null;
  created_at: string;
  synced_at: string | null;
}

export interface SyncLogEntry {
  id: string;
  type: string;
  message: string;
  details?: string | null;
  timestamp: string;
  status: 'success' | 'error' | 'info';
}

export interface FawryIncomingWebhook {
  reference_no: string;
  provider: string;
  status: string;
  amount: number;
  payload: any;
  verified: number;
  processed: number;
  created_at: string;
  processed_at: string | null;
}

export const localDatabase = {
  db,

  // Get all items in a collection
  getAll<T = any>(collection: CollectionName): T[] {
    const orderBy = collection === 'transactions' || collection === 'audit_logs' || collection === 'fawry_transactions'
      ? 'updated_at DESC'
      : 'updated_at ASC';
    const stmt = db.prepare(`SELECT data FROM "${collection}" ORDER BY ${orderBy}`);
    const rows = stmt.all() as { data: string }[];
    return rows.map((r) => JSON.parse(r.data));
  },

  // Get item by ID
  getById<T = any>(collection: CollectionName, id: string): T | null {
    const stmt = db.prepare(`SELECT data FROM "${collection}" WHERE id = ?`);
    const row = stmt.get(id) as { data: string } | undefined;
    return row ? JSON.parse(row.data) : null;
  },

  // Insert or Update one item
  save(collection: CollectionName, item: { id: string; [key: string]: any }): void {
    if (!item || !item.id) {
      throw new Error(`Item must have an id to save in ${collection}`);
    }
    const stmt = db.prepare(`
      INSERT INTO "${collection}" (id, data, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        data = excluded.data,
        updated_at = excluded.updated_at
    `);
    stmt.run(item.id, JSON.stringify(item), new Date().toISOString());
  },

  // Batch Save items
  saveBatch(collection: CollectionName, items: Array<{ id: string; [key: string]: any }>): void {
    if (!items || items.length === 0) return;
    const stmt = db.prepare(`
      INSERT INTO "${collection}" (id, data, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        data = excluded.data,
        updated_at = excluded.updated_at
    `);

    db.exec('BEGIN TRANSACTION');
    try {
      const now = new Date().toISOString();
      for (const item of items) {
        if (item && item.id) {
          stmt.run(item.id, JSON.stringify(item), now);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  // Delete item by ID
  delete(collection: CollectionName, id: string): boolean {
    const stmt = db.prepare(`DELETE FROM "${collection}" WHERE id = ?`);
    stmt.run(id);
    return true;
  },

  // Wipe collection
  wipeCollection(collection: CollectionName): void {
    db.exec(`DELETE FROM "${collection}"`);
  },

  // Dump entire database as JSON
  dumpAll(): Record<string, any> {
    const dump: Record<string, any> = {};
    for (const col of COLLECTIONS) {
      if (col === 'shop_settings') {
        const item = this.getById('shop_settings', 'general');
        dump[col] = item || {
          shopName: 'الهلال ستور - EL HELAL STORE',
          shopPhone: '01012345678',
          shopAddress: 'محل الهلال ستور للموبايل والإكسسوارات والصيانة',
          isInitialSetupCompleted: false,
        };
      } else {
        dump[col] = this.getAll(col);
      }
    }
    return dump;
  },

  // Restore entire database from JSON dump (supports both snake_case and camelCase export keys)
  restoreDump(rawDump: Record<string, any>): void {
    const dump = rawDump?.data && typeof rawDump.data === 'object' ? rawDump.data : rawDump || {};
    const camelAliases: Partial<Record<CollectionName, string>> = {
      maintenance_orders: 'maintenanceOrders',
      sales_invoices: 'salesInvoices',
      purchase_invoices: 'purchaseInvoices',
      fawry_transactions: 'fawryTransactions',
      daily_closings: 'dailyClosings',
      commission_rules: 'commissionRules',
      audit_logs: 'auditLogs',
      return_records: 'returnRecords',
      pre_opening_entries: 'preOpeningEntries',
      expense_categories: 'expenseCategories',
      shop_settings: 'shopSettings',
      users: 'store_users',
    };

    db.exec('BEGIN TRANSACTION');
    try {
      for (const col of COLLECTIONS) {
        db.exec(`DELETE FROM "${col}"`);
        const alias = camelAliases[col];
        const items = dump[col] ?? (alias ? dump[alias] : undefined);
        if (col === 'shop_settings') {
          const settingsObj = Array.isArray(items) ? items[0] : items;
          const settings = settingsObj && typeof settingsObj === 'object' ? settingsObj : { id: 'general' };
          const stmt = db.prepare(`INSERT INTO "shop_settings" (id, data, updated_at) VALUES (?, ?, ?)`);
          stmt.run('general', JSON.stringify({ ...settings, id: 'general' }), new Date().toISOString());
        } else if (Array.isArray(items)) {
          const stmt = db.prepare(`INSERT INTO "${col}" (id, data, updated_at) VALUES (?, ?, ?)`);
          const now = new Date().toISOString();
          const seenIds = new Set<string>();
          for (const item of items) {
            if (item && typeof item.id === 'string' && item.id.trim() && !seenIds.has(item.id)) {
              seenIds.add(item.id);
              stmt.run(item.id, JSON.stringify(item), now);
            }
          }
        }
      }
      db.exec('COMMIT');
      console.log('[SQLite] Full database restored successfully from JSON.');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  // Safely restore from another SQLite backup file without overwriting the open WAL file handle
  restoreFromSqliteFile(filePath: string): void {
    const backupDb = new DatabaseSync(filePath, { readOnly: true });
    try {
      const existingTables = new Set(
        (backupDb.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as { name: string }[]).map(
          (r) => r.name
        )
      );
      const dump: Record<string, any> = {};
      for (const col of COLLECTIONS) {
        if (!existingTables.has(col)) continue;
        const rows = backupDb.prepare(`SELECT data FROM "${col}"`).all() as { data: string }[];
        if (col === 'shop_settings') {
          dump[col] = rows[0] ? JSON.parse(rows[0].data) : { id: 'general' };
        } else {
          dump[col] = rows.map((r) => JSON.parse(r.data));
        }
      }
      this.restoreDump(dump);
    } finally {
      backupDb.close();
    }
  },

  // Seed initial clean accounts, categories and users if blank
  seedIfEmpty(): void {
    const users = this.getAll('users');
    if (users.length === 0) {
      console.log('[SQLite] Seeding initial users...');
      this.saveBatch('users', [
        {
          id: 'usr_admin',
          username: 'admin',
          name: 'محمود هلال',
          role: 'admin',
          pin: '1234',
          permissions: {
            canViewProfits: true,
            canCloseDay: true,
            canManageUsers: true,
            canViewLocks: true,
            canDoAdjustments: true,
            canEditCommissions: true,
            canManageExpenses: true,
          },
        },
        {
          id: 'usr_cashier',
          username: 'cashier',
          name: 'محمود النجار',
          role: 'cashier',
          pin: '5678',
          permissions: {
            canViewProfits: false,
            canCloseDay: false,
            canManageUsers: false,
            canViewLocks: false,
            canDoAdjustments: false,
            canEditCommissions: false,
            canManageExpenses: true,
          },
        },
      ]);
    }

    const accounts = this.getAll('accounts');
    if (accounts.length === 0) {
      console.log('[SQLite] Seeding initial clean accounts...');
      this.saveBatch('accounts', [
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
          allowNegativeBalance: true,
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
      ]);
    }

    const settings = this.getById('shop_settings', 'general');
    if (!settings) {
      this.save('shop_settings', {
        id: 'general',
        shopName: 'الهلال ستور - EL HELAL STORE',
        shopPhone: '01012345678',
        shopAddress: 'محل الهلال ستور للموبايل والإكسسوارات والصيانة',
        isInitialSetupCompleted: false,
      });
    }

    const categories = this.getAll('categories');
    if (categories.length === 0) {
      this.saveBatch('categories', [
        { id: 'cat_earbuds', name: 'إيربودز', code: 'earbuds', icon: 'Headphones', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
        { id: 'cat_cables', name: 'كابلات', code: 'cables', icon: 'Cable', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
        { id: 'cat_covers', name: 'كفرات', code: 'covers', icon: 'Shield', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
        { id: 'cat_chargers', name: 'شواحن', code: 'chargers', icon: 'Zap', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
        { id: 'cat_screens', name: 'اسكرينات', code: 'screens', icon: 'Smartphone', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' },
        { id: 'cat_phones', name: 'موبايلات', code: 'phones', icon: 'Phone', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
        { id: 'cat_accessories', name: 'إكسسوارات أخرى', code: 'accessories', icon: 'Sparkles', color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' },
        { id: 'cat_spare_parts', name: 'قطع غيار', code: 'spare_parts', icon: 'Wrench', color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' },
        { id: 'cat_other', name: 'أخرى', code: 'other', icon: 'Layers', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' },
      ]);
    }

    const expCats = this.getAll('expense_categories');
    if (expCats.length === 0) {
      this.saveBatch('expense_categories', [
        { id: 'exp_cat_rent', name: 'إيجار المحل', code: 'rent', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_electricity', name: 'فاتورة الكهرباء', code: 'electricity', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_internet', name: 'فاتورة الإنترنت', code: 'internet', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_salaries', name: 'رواتب وأجور العمالة', code: 'salaries', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_transport', name: 'نقل ومشاوير', code: 'transport', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_tools', name: 'أدوات ومستهلكات صيانة', code: 'tools', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_hospitality', name: 'بوفيه وضيافة', code: 'hospitality', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_other', name: 'نثريات ومصاريف عامة', code: 'other', accountingType: 'operating', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_owner_drawing', name: 'مسحوبات صاحب المحل', code: 'personal_drawing', accountingType: 'personal_drawing', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'exp_cat_decor_assets', name: 'أصول وديكورات وتجهيزات', code: 'assets_decor', accountingType: 'asset', isSystem: true, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' },
      ]);
    }

    const logs = this.getAll('audit_logs');
    if (logs.length === 0) {
      this.saveBatch('audit_logs', [
        {
          id: 'log_init_sqlite',
          timestamp: new Date().toISOString(),
          userId: 'usr_admin',
          userName: 'محمود هلال',
          action: 'تهيئة قاعدة البيانات المحلية (SQLite)',
          details: 'تم تجهيز قاعدة البيانات المحلية وتأمين الجداول والأرصدة للعمل أوفلاين بنسبة 100% بدون إنترنت',
          category: 'system',
        },
      ]);
    }
  },

  // Create an automated or manual backup
  createBackup(type: 'startup' | 'scheduled' | 'manual' = 'manual'): { jsonFile: string; sqliteFile: string } {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const baseName = `elhelal_backup_${type}_${timestamp}`;

    // 1. JSON dump
    const jsonPath = path.join(backupsDir, `${baseName}.json`);
    const dump = this.dumpAll();
    const payload = {
      timestamp: new Date().toISOString(),
      type,
      totalCollections: COLLECTIONS.length,
      data: dump,
    };
    fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf8');

    // 2. Safe SQLite File copy (checkpoint WAL first)
    try {
      db.exec('PRAGMA wal_checkpoint(PASSIVE);');
    } catch (e) {
      console.warn('WAL checkpoint warning:', e);
    }

    const sqlitePath = path.join(backupsDir, `${baseName}.sqlite`);
    try {
      fs.copyFileSync(dbPath, sqlitePath);
    } catch (copyErr) {
      console.warn('SQLite file copy warning:', copyErr);
    }

    // Retain only latest 30 backups to save disk
    this.cleanOldBackups();

    console.log(`[Backup] Successfully created backup: ${baseName}`);
    return { jsonFile: `${baseName}.json`, sqliteFile: `${baseName}.sqlite` };
  },

  // List existing backups
  listBackups(): Array<{ name: string; sizeBytes: number; createdAt: string; type: string }> {
    if (!fs.existsSync(backupsDir)) return [];
    const files = fs.readdirSync(backupsDir);
    return files
      .filter((f) => f.endsWith('.json') || f.endsWith('.sqlite'))
      .map((f) => {
        const fullPath = path.join(backupsDir, f);
        const stat = fs.statSync(fullPath);
        return {
          name: f,
          sizeBytes: stat.size,
          createdAt: stat.birthtime.toISOString(),
          type: f.endsWith('.json') ? 'json' : 'sqlite',
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  // Clean old backups keeping the latest 30
  cleanOldBackups(): void {
    try {
      const files = fs.readdirSync(backupsDir)
        .filter((f) => f.startsWith('elhelal_backup_'))
        .map((f) => ({
          name: f,
          path: path.join(backupsDir, f),
          time: fs.statSync(path.join(backupsDir, f)).mtimeMs,
        }))
        .sort((a, b) => b.time - a.time);

      if (files.length > 60) {
        for (let i = 60; i < files.length; i++) {
          try {
            fs.unlinkSync(files[i].path);
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore
    }
  },

  // --- SYNC QUEUE OPERATIONS ---

  enqueueSync(item: {
    id?: string;
    collection: string;
    action: 'insert' | 'update' | 'delete';
    entityId: string;
    payload: any;
  }): SyncQueueItem {
    const id = item.id || generateUUID('sq');
    const now = new Date().toISOString();
    const payloadStr = typeof item.payload === 'string' ? item.payload : JSON.stringify(item.payload);

    // Merge pending/failed updates for the same entity to prevent redundant requests
    const checkStmt = db.prepare(`
      SELECT id, attempts FROM "sync_queue"
      WHERE collection = ? AND entity_id = ? AND status IN ('pending', 'failed')
    `);
    const existing = checkStmt.get(item.collection, item.entityId) as { id: string; attempts: number } | undefined;

    if (existing) {
      const updateStmt = db.prepare(`
        UPDATE "sync_queue"
        SET action = ?, payload = ?, status = 'pending', created_at = ?, last_error = NULL
        WHERE id = ?
      `);
      updateStmt.run(item.action, payloadStr, now, existing.id);
      return {
        id: existing.id,
        collection: item.collection,
        action: item.action,
        entity_id: item.entityId,
        payload: item.payload,
        status: 'pending',
        attempts: existing.attempts,
        last_error: null,
        created_at: now,
        synced_at: null,
      };
    }

    const insertStmt = db.prepare(`
      INSERT INTO "sync_queue" (id, collection, action, entity_id, payload, status, attempts, last_error, created_at, synced_at)
      VALUES (?, ?, ?, ?, ?, 'pending', 0, NULL, ?, NULL)
    `);
    insertStmt.run(id, item.collection, item.action, item.entityId, payloadStr, now);

    return {
      id,
      collection: item.collection,
      action: item.action,
      entity_id: item.entityId,
      payload: item.payload,
      status: 'pending',
      attempts: 0,
      last_error: null,
      created_at: now,
      synced_at: null,
    };
  },

  getPendingSyncQueue(limit = 100): SyncQueueItem[] {
    const stmt = db.prepare(`
      SELECT id, collection, action, entity_id, payload, status, attempts, last_error, created_at, synced_at
      FROM "sync_queue"
      WHERE status IN ('pending', 'failed')
      ORDER BY created_at ASC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as any[];
    return rows.map((r) => ({
      ...r,
      payload: JSON.parse(r.payload || '{}'),
    }));
  },

  getAllSyncQueue(limit = 150): SyncQueueItem[] {
    const stmt = db.prepare(`
      SELECT id, collection, action, entity_id, payload, status, attempts, last_error, created_at, synced_at
      FROM "sync_queue"
      ORDER BY created_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as any[];
    return rows.map((r) => ({
      ...r,
      payload: JSON.parse(r.payload || '{}'),
    }));
  },

  updateSyncQueueStatus(
    id: string,
    status: 'pending' | 'in_progress' | 'synced' | 'failed',
    error?: string
  ): void {
    const now = new Date().toISOString();
    if (status === 'synced') {
      const stmt = db.prepare(`
        UPDATE "sync_queue"
        SET status = 'synced', synced_at = ?, last_error = NULL
        WHERE id = ?
      `);
      stmt.run(now, id);
    } else if (status === 'failed') {
      const stmt = db.prepare(`
        UPDATE "sync_queue"
        SET status = 'failed', attempts = attempts + 1, last_error = ?
        WHERE id = ?
      `);
      stmt.run(error || 'Unknown sync failure', id);
    } else {
      const stmt = db.prepare(`
        UPDATE "sync_queue"
        SET status = ?
        WHERE id = ?
      `);
      stmt.run(status, id);
    }
  },

  clearSyncedQueue(): number {
    db.exec(`DELETE FROM "sync_queue" WHERE status = 'synced'`);
    return 1;
  },

  retryFailedQueue(): number {
    db.exec(`UPDATE "sync_queue" SET status = 'pending', last_error = NULL WHERE status = 'failed'`);
    return 1;
  },

  getQueueStats(): { pending: number; synced: number; failed: number; total: number } {
    const stmt = db.prepare(`
      SELECT
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
        COUNT(CASE WHEN status = 'synced' THEN 1 END) as synced,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
        COUNT(*) as total
      FROM "sync_queue"
    `);
    const row = stmt.get() as any;
    return {
      pending: row?.pending || 0,
      synced: row?.synced || 0,
      failed: row?.failed || 0,
      total: row?.total || 0,
    };
  },

  // --- SYNC LOGS OPERATIONS ---

  addSyncLog(
    type: string,
    message: string,
    details?: string,
    status: 'success' | 'error' | 'info' = 'info'
  ): void {
    const id = 'slog_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO "sync_logs" (id, type, message, details, timestamp, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, type, message, details || null, now, status);

    // Prune logs keeping newest 250
    db.exec(`
      DELETE FROM "sync_logs"
      WHERE id NOT IN (
        SELECT id FROM "sync_logs" ORDER BY timestamp DESC LIMIT 250
      )
    `);
  },

  getSyncLogs(limit = 100): SyncLogEntry[] {
    const stmt = db.prepare(`
      SELECT id, type, message, details, timestamp, status
      FROM "sync_logs"
      ORDER BY timestamp DESC
      LIMIT ?
    `);
    return stmt.all(limit) as unknown as SyncLogEntry[];
  },

  clearSyncLogs(): void {
    db.exec(`DELETE FROM "sync_logs"`);
  },

  // --- FAWRY INCOMING WEBHOOKS (IDEMPOTENT & OFFLINE-FIRST) ---

  saveFawryIncomingWebhook(record: {
    referenceNo: string;
    provider?: string;
    status: string;
    amount: number;
    payload: any;
    verified: boolean;
  }): { success: boolean; duplicate?: boolean; item?: any } {
    if (!record.referenceNo) {
      throw new Error('Reference number is required for Fawry transactions');
    }

    // Check duplicate reference for idempotency
    const checkStmt = db.prepare(`
      SELECT reference_no, status, amount, verified, processed, created_at
      FROM "fawry_incoming_webhooks"
      WHERE reference_no = ?
    `);
    const existing = checkStmt.get(record.referenceNo) as any;
    if (existing) {
      return {
        success: true,
        duplicate: true,
        item: existing,
      };
    }

    const now = new Date().toISOString();
    const payloadStr = typeof record.payload === 'string' ? record.payload : JSON.stringify(record.payload);
    const stmt = db.prepare(`
      INSERT INTO "fawry_incoming_webhooks" (reference_no, provider, status, amount, payload, verified, processed, created_at, processed_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, NULL)
    `);
    stmt.run(
      record.referenceNo,
      record.provider || 'fawry',
      record.status,
      record.amount,
      payloadStr,
      record.verified ? 1 : 0,
      now
    );

    return {
      success: true,
      duplicate: false,
      item: {
        reference_no: record.referenceNo,
        status: record.status,
        amount: record.amount,
        verified: record.verified ? 1 : 0,
        processed: 0,
        created_at: now,
      },
    };
  },

  getFawryIncomingWebhooks(limit = 50): any[] {
    const stmt = db.prepare(`
      SELECT reference_no, provider, status, amount, payload, verified, processed, created_at, processed_at
      FROM "fawry_incoming_webhooks"
      ORDER BY created_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as any[];
    return rows.map((r) => ({
      ...r,
      payload: JSON.parse(r.payload || '{}'),
    }));
  },

  markFawryWebhookProcessed(referenceNo: string): boolean {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      UPDATE "fawry_incoming_webhooks"
      SET processed = 1, processed_at = ?
      WHERE reference_no = ?
    `);
    stmt.run(now, referenceNo);
    return true;
  },

  // --- FAWRY STATEMENT RECORDS & BATCHES ---

  saveFawryStatementBatch(batchId: string, records: any[]): { inserted: number; duplicates: number } {
    let inserted = 0;
    let duplicates = 0;
    const now = new Date().toISOString();

    const checkStmt = db.prepare(`SELECT id FROM "fawry_statement_records" WHERE reference_no = ?`);
    const insertStmt = db.prepare(`
      INSERT INTO "fawry_statement_records" (
        id, batch_id, reference_no, transaction_date, service_type,
        amount, commission, net_amount, status, match_status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNMATCHED', ?, ?)
    `);

    db.exec('BEGIN TRANSACTION;');
    try {
      for (const r of records) {
        if (!r.referenceNo) continue;
        const ref = String(r.referenceNo).trim();
        const exists = checkStmt.get(ref);
        if (exists) {
          duplicates++;
          continue;
        }
        insertStmt.run(
          r.id || `fstmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          batchId,
          ref,
          r.transactionDate || now,
          r.serviceType || 'خدمة عامة',
          Number(r.amount) || 0,
          Number(r.commission) || 0,
          Number(r.netAmount) || (Number(r.amount) - Number(r.commission || 0)),
          r.status || 'SUCCESS',
          r.notes || '',
          now
        );
        inserted++;
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
    return { inserted, duplicates };
  },

  getFawryStatementRecords(batchId?: string, limit = 100): any[] {
    if (batchId) {
      const stmt = db.prepare(`
        SELECT * FROM "fawry_statement_records"
        WHERE batch_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `);
      return stmt.all(batchId, limit) as any[];
    }
    const stmt = db.prepare(`
      SELECT * FROM "fawry_statement_records"
      ORDER BY created_at DESC
      LIMIT ?
    `);
    return stmt.all(limit) as any[];
  },

  checkFawryReferenceExists(referenceNo: string): boolean {
    const s1 = db.prepare(`SELECT 1 FROM "fawry_incoming_webhooks" WHERE reference_no = ? LIMIT 1`).get(referenceNo);
    if (s1) return true;
    const s2 = db.prepare(`SELECT 1 FROM "fawry_statement_records" WHERE reference_no = ? LIMIT 1`).get(referenceNo);
    return Boolean(s2);
  },

  // Checkpoint WAL and close
  checkpoint(): void {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {
      console.warn('Checkpoint error:', e);
    }
  },

  // --- Secure Authentication & Sessions ---

  migrateUsersToSecureAuth(): void {
    try {
      const stmt = db.prepare(`SELECT data FROM "users"`);
      const rows = stmt.all() as { data: string }[];
      if (!rows || rows.length === 0) return;

      const now = new Date().toISOString();
      for (const row of rows) {
        let user: any;
        try {
          user = JSON.parse(row.data);
        } catch {
          continue;
        }

        let modified = false;

        // 1. Password hashing via bcrypt (cost factor 10)
        if (!user.passwordHash) {
          const rawPin = user.pin || (user.role === 'admin' ? '1234' : '5678');
          user.passwordHash = bcrypt.hashSync(String(rawPin), 10);
          delete user.pin; // remove plaintext PIN
          modified = true;
        }

        // 2. Email uniqueness
        if (!user.email) {
          if (user.role === 'admin' || user.username === 'admin') {
            user.email = 'admin@alhelal.com';
          } else if (user.role === 'cashier' || user.username === 'cashier') {
            user.email = 'cashier@alhelal.com';
          } else {
            user.email = `${user.username || user.id}@alhelal.local`;
          }
          modified = true;
        }

        // 3. Status and creation date
        if (typeof user.isActive !== 'boolean') {
          user.isActive = true;
          modified = true;
        }
        if (!user.createdAt) {
          user.createdAt = now;
          modified = true;
        }

        // 4. Granular Permissions (all 15 permissions)
        const currentPerms = user.permissions || {};
        if (user.role === 'admin') {
          user.permissions = {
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
          };
          modified = true;
        } else if (user.role === 'cashier') {
          user.permissions = {
            view_sales: true,
            create_sale: true,
            execute_collection: true,
            view_inventory: true,
            view_customers: true,
            edit_sale: false,
            cancel_sale: false,
            edit_inventory: false,
            manage_customers: false,
            view_treasury: false,
            view_reports: false,
            view_profits: false,
            manage_users: false,
            manage_settings: false,
            backup_restore: false,
            canViewProfits: false,
            canCloseDay: false,
            canManageUsers: false,
            canViewLocks: false,
            canDoAdjustments: false,
            canEditCommissions: false,
            canManageExpenses: true,
          };
          modified = true;
        } else {
          // Employee / Staff
          user.permissions = {
            view_sales: Boolean(currentPerms.view_sales),
            create_sale: Boolean(currentPerms.create_sale),
            edit_sale: Boolean(currentPerms.edit_sale),
            cancel_sale: Boolean(currentPerms.cancel_sale),
            view_inventory: Boolean(currentPerms.view_inventory),
            edit_inventory: Boolean(currentPerms.edit_inventory),
            view_customers: Boolean(currentPerms.view_customers),
            manage_customers: Boolean(currentPerms.manage_customers),
            view_treasury: Boolean(currentPerms.view_treasury),
            view_reports: Boolean(currentPerms.view_reports),
            view_profits: Boolean(currentPerms.view_profits),
            execute_collection: Boolean(currentPerms.execute_collection),
            manage_users: false,
            manage_settings: false,
            backup_restore: false,
            canViewProfits: Boolean(currentPerms.canViewProfits),
            canCloseDay: Boolean(currentPerms.canCloseDay),
            canManageUsers: false,
            canViewLocks: false,
            canDoAdjustments: false,
            canEditCommissions: false,
            canManageExpenses: Boolean(currentPerms.canManageExpenses),
          };
          modified = true;
        }

        if (modified) {
          const updateStmt = db.prepare(`
            UPDATE "users" SET data = ?, updated_at = ? WHERE id = ?
          `);
          updateStmt.run(JSON.stringify(user), now, user.id);
        }
      }
    } catch (err) {
      console.warn('[SQLite] User auth migration check:', err);
    }
  },

  hashPassword(password: string): string {
    return bcrypt.hashSync(password, 10);
  },

  comparePassword(password: string, hash: string): boolean {
    if (!password || !hash) return false;
    return bcrypt.compareSync(password, hash);
  },

  createSession(userId: string, durationMs = 30 * 24 * 60 * 60 * 1000): string {
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMs).toISOString();
    const stmt = db.prepare(`
      INSERT INTO "user_sessions" (token, user_id, created_at, expires_at)
      VALUES (?, ?, ?, ?)
    `);
    stmt.run(token, userId, now.toISOString(), expiresAt);
    return token;
  },

  getSession(token: string): { token: string; user: User } | null {
    if (!token) return null;
    const stmt = db.prepare(`
      SELECT user_id, expires_at FROM "user_sessions" WHERE token = ?
    `);
    const row = stmt.get(token) as { user_id: string; expires_at: string } | undefined;
    if (!row) return null;

    const user = this.getById<User>('users', row.user_id);
    if (!user || user.isActive === false) {
      this.deleteSession(token);
      return null;
    }

    const now = Date.now();
    const expiryTime = new Date(row.expires_at).getTime();

    // Check if session has exceeded maximum inactivity (30 days)
    const MAX_INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000;
    if (expiryTime < now && now - expiryTime > MAX_INACTIVITY_MS) {
      this.deleteSession(token);
      return null;
    }

    // Sliding session window: extend expires_at by 30 days on each active access
    const renewedExpiresAt = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
    try {
      const updateStmt = db.prepare(`UPDATE "user_sessions" SET expires_at = ? WHERE token = ?`);
      updateStmt.run(renewedExpiresAt, token);
    } catch {
      // ignore
    }

    return { token, user };
  },

  deleteSession(token: string): void {
    if (!token) return;
    const stmt = db.prepare(`DELETE FROM "user_sessions" WHERE token = ?`);
    stmt.run(token);
  },

  deleteUserSessions(userId: string): void {
    if (!userId) return;
    const stmt = db.prepare(`DELETE FROM "user_sessions" WHERE user_id = ?`);
    stmt.run(userId);
  },

  cleanExpiredSessions(): void {
    const now = new Date().toISOString();
    const stmt = db.prepare(`DELETE FROM "user_sessions" WHERE expires_at < ?`);
    stmt.run(now);
  },

  getUserByEmailOrUsername(identifier: string): User | null {
    if (!identifier) return null;
    const trimmed = identifier.trim().toLowerCase();
    const allUsers = this.getAll<User>('users');
    return (
      allUsers.find(
        (u) =>
          u.email?.toLowerCase() === trimmed ||
          u.username?.toLowerCase() === trimmed
      ) || null
    );
  },

  getActiveAdminsCount(): number {
    const allUsers = this.getAll<User>('users');
    return allUsers.filter((u) => u.role === 'admin' && u.isActive !== false).length;
  },

  logAuditEntry(entry: {
    userId: string;
    userName: string;
    action: string;
    details: string;
    category: AuditLog['category'];
    status?: 'success' | 'failure';
    affectedEntity?: string;
    referenceId?: string;
  }): void {
    const logItem: AuditLog = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      userId: entry.userId || 'system',
      userName: entry.userName || 'النظام',
      action: entry.action,
      details: entry.details,
      category: entry.category,
      status: entry.status || 'success',
      affectedEntity: entry.affectedEntity,
      referenceId: entry.referenceId,
    };
    this.save('audit_logs', logItem);
  },
};

// Seed and Migrate on module load
localDatabase.seedIfEmpty();
localDatabase.migrateUsersToSecureAuth();

// Graceful cleanup on shutdown (checkpointing WAL without abrupt exit)
process.on('SIGINT', () => {
  localDatabase.checkpoint();
});

process.on('SIGTERM', () => {
  localDatabase.checkpoint();
});
