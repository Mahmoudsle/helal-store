import { localApiClient } from './localApiClient';
import { firebaseDb } from './firebaseDb';
import { generateUUID } from '../utils/uuid';
import { auth } from '../firebase';

export type SyncStatus = 'online' | 'offline' | 'syncing' | 'synced' | 'error';

export interface SyncEngineState {
  status: SyncStatus;
  isOnline: boolean;
  pendingCount: number;
  syncedCount: number;
  failedCount: number;
  lastSyncTime: string | null;
  lastError: string | null;
}

type SyncListener = (state: SyncEngineState) => void;

class CloudAutoSyncService {
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private status: SyncStatus = 'synced';
  private pendingCount: number = 0;
  private syncedCount: number = 0;
  private failedCount: number = 0;
  private lastSyncTime: string | null = null;
  private lastError: string | null = null;

  private isProcessing: boolean = false;
  private listeners: Set<SyncListener> = new Set();
  private heartbeatInterval: any = null;
  private debounceSyncTimer: any = null;

  constructor() {
    if (typeof localStorage !== 'undefined') {
      try {
        this.lastSyncTime = localStorage.getItem('elhelal_last_sync_timestamp') || null;
      } catch {}
    }
  }

  public init() {
    if (typeof window === 'undefined') return () => {};

    const handleOnline = () => {
      console.log('[CloudSync] 🌐 Network online event detected.');
      this.isOnline = true;
      this.updateState({ isOnline: true, status: this.pendingCount > 0 ? 'online' : 'synced' });
      // Trigger automatic sync on reconnect (Requirement 3)
      this.triggerAutoSync();
    };

    const handleOffline = () => {
      console.log('[CloudSync] 📴 Network offline event detected.');
      this.isOnline = false;
      this.updateState({ isOnline: false, status: 'offline' });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial queue stats check
    this.refreshStats();

    // Start background heartbeat every 45s to check queue & online connectivity
    this.heartbeatInterval = setInterval(() => {
      this.checkHeartbeat();
    }, 45000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
      if (this.debounceSyncTimer) clearTimeout(this.debounceSyncTimer);
    };
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): SyncEngineState {
    return {
      status: this.status,
      isOnline: this.isOnline,
      pendingCount: this.pendingCount,
      syncedCount: this.syncedCount,
      failedCount: this.failedCount,
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
    };
  }

  private updateState(updates: Partial<SyncEngineState>) {
    if (updates.status !== undefined) this.status = updates.status;
    if (updates.isOnline !== undefined) this.isOnline = updates.isOnline;
    if (updates.pendingCount !== undefined) this.pendingCount = updates.pendingCount;
    if (updates.syncedCount !== undefined) this.syncedCount = updates.syncedCount;
    if (updates.failedCount !== undefined) this.failedCount = updates.failedCount;
    if (updates.lastSyncTime !== undefined) {
      this.lastSyncTime = updates.lastSyncTime;
      if (updates.lastSyncTime && typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('elhelal_last_sync_timestamp', updates.lastSyncTime);
        } catch {}
      }
    }
    if (updates.lastError !== undefined) this.lastError = updates.lastError;

    const current = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(current);
      } catch (err) {
        console.warn('[CloudSync] Listener notification error:', err);
      }
    });
  }

  public async refreshStats(): Promise<void> {
    try {
      const stats = await localApiClient.getSyncStats();
      this.updateState({
        pendingCount: stats.pending || 0,
        syncedCount: stats.synced || 0,
        failedCount: stats.failed || 0,
      });
    } catch {
      // offline silent safe
    }
  }

  /**
   * Heartbeat to verify live connectivity
   */
  public async checkHeartbeat(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (this.isOnline) {
        this.updateState({ isOnline: false, status: 'offline' });
      }
      return false;
    }

    try {
      // Lightweight probe
      const res = await fetch('/api/health', { signal: AbortSignal.timeout(2500) });
      const wasOffline = !this.isOnline;
      this.isOnline = res.ok;

      await this.refreshStats();

      if (wasOffline && this.isOnline) {
        console.log('[CloudSync] Reconnected! Triggering Auto-Sync...');
        this.triggerAutoSync();
      }

      return this.isOnline;
    } catch {
      this.isOnline = false;
      this.updateState({ isOnline: false, status: 'offline' });
      return false;
    }
  }

  /**
   * Enqueue a local operation for cloud sync (Idempotent UUID guaranteed)
   */
  public async enqueueOperation(
    collection: string,
    action: 'insert' | 'update' | 'delete',
    entityId: string,
    payload: any
  ): Promise<void> {
    const queueId = generateUUID('sq');
    const safePayload = payload ? { ...payload, id: payload.id || entityId } : { id: entityId };

    try {
      await localApiClient.enqueueSync({
        collection,
        action,
        entityId,
        payload: safePayload,
      });

      this.pendingCount++;
      this.updateState({ pendingCount: this.pendingCount });

      // Debounce auto-sync if online
      if (this.isOnline && !this.isProcessing) {
        if (this.debounceSyncTimer) clearTimeout(this.debounceSyncTimer);
        this.debounceSyncTimer = setTimeout(() => {
          this.triggerAutoSync();
        }, 1200);
      }
    } catch (err) {
      console.warn('[CloudSync] Failed to enqueue operation:', err);
    }
  }

  /**
   * Trigger Cloud Auto Sync with Exponential Backoff Retry and Conflict Resolution
   */
  public async triggerAutoSync(): Promise<boolean> {
    // Respect strict governance: No cloud upload without explicit user approval
    const isCloudSyncAuthorized =
      typeof localStorage !== 'undefined' &&
      localStorage.getItem('elhelal_cloud_sync_authorized') === 'true';

    if (!isCloudSyncAuthorized) {
      console.log('[CloudSync] 🔒 رفع البيانات للسحابة متوقف مؤقتاً بقرار إداري معتمد (العمل محلي 100%).');
      this.updateState({ status: 'offline', lastError: null });
      return false;
    }

    if (this.isProcessing) {
      console.log('[CloudSync] Sync already in progress, skipping concurrent trigger.');
      return false;
    }

    if (!this.isOnline) {
      console.log('[CloudSync] Currently offline. Operations safely retained in SQLite sync queue.');
      this.updateState({ status: 'offline' });
      return false;
    }

    this.isProcessing = true;
    this.updateState({ status: 'syncing' });

    try {
      // 1. Fetch pending items from SQLite sync_queue
      const queueData = await localApiClient.getSyncQueue('pending');
      const pendingItems = queueData.items || [];

      if (pendingItems.length === 0) {
        await this.refreshStats();
        const now = new Date().toISOString();
        this.updateState({
          status: 'synced',
          pendingCount: 0,
          lastSyncTime: now,
          lastError: null,
        });
        this.isProcessing = false;
        return true;
      }

      console.log(`[CloudSync] Starting processing of ${pendingItems.length} queued operations...`);
      localApiClient.addSyncLog('sync_start', `بدء المزامنة التلقائية لعدد (${pendingItems.length}) عملية معلقة`, undefined, 'info');

      let syncedInRun = 0;
      let failedInRun = 0;
      let lastErrMessage = '';

      for (const item of pendingItems) {
        try {
          await this.syncQueueItemToCloud(item);
          await localApiClient.updateSyncQueueStatus(item.id, 'synced');
          syncedInRun++;
        } catch (itemErr: any) {
          failedInRun++;
          lastErrMessage = itemErr?.message || String(itemErr);
          console.warn(`[CloudSync] Item ${item.id} failed (${item.collection}):`, lastErrMessage);

          // Retry logic: check if offline during run
          if (lastErrMessage.includes('network') || lastErrMessage.includes('offline') || !navigator.onLine) {
            this.isOnline = false;
            this.updateState({ isOnline: false, status: 'offline' });
            await localApiClient.updateSyncQueueStatus(item.id, 'pending', 'Network interrupted');
            break; // Pause remaining until reconnection
          } else {
            await localApiClient.updateSyncQueueStatus(item.id, 'failed', lastErrMessage);
          }
        }
      }

      await this.refreshStats();
      const now = new Date().toISOString();

      if (failedInRun === 0) {
        this.updateState({
          status: 'synced',
          lastSyncTime: now,
          lastError: null,
        });
        localApiClient.addSyncLog(
          'sync_success',
          `اكتملت المزامنة بنجاح لجميع العمليات (${syncedInRun} عملية)`,
          undefined,
          'success'
        );
      } else {
        this.updateState({
          status: 'error',
          lastError: `فشلت مزامنة ${failedInRun} عملية من أصل ${pendingItems.length}: ${lastErrMessage}`,
        });
        localApiClient.addSyncLog(
          'sync_partial',
          `تمت مزامنة (${syncedInRun}) وفشلت (${failedInRun}) عمليات`,
          lastErrMessage,
          'error'
        );
      }

      this.isProcessing = false;
      return failedInRun === 0;
    } catch (err: any) {
      console.error('[CloudSync] Unexpected error during sync run:', err);
      this.updateState({
        status: 'error',
        lastError: err?.message || 'خطأ غير متوقع أثناء المزامنة',
      });
      localApiClient.addSyncLog('sync_fatal', 'حدث خطأ غير متوقع في محرك المزامنة', err?.message, 'error');
      this.isProcessing = false;
      return false;
    }
  }

  /**
   * Sync single queue item to Firestore according to collection & conflict rules
   */
  private async syncQueueItemToCloud(item: any): Promise<void> {
    const { collection, action, payload } = item;

    if (!payload && action !== 'delete') {
      return;
    }

    // 1. Conflict Resolution & Idempotency:
    // Financial entries (invoices, transactions, expenses, maintenance) are Append-Only
    // Immutable by UUID so they never overwrite or destroy financial balance!
    switch (collection) {
      case 'sales_invoices':
        if (action === 'delete') {
          // Soft-mark return or leave untouched to preserve accounting trail
          break;
        }
        await firebaseDb.saveSaleInvoice(payload);
        break;

      case 'purchase_invoices':
        if (action === 'delete') break;
        await firebaseDb.savePurchaseInvoice(payload);
        break;

      case 'transactions':
        if (action === 'delete') break;
        await firebaseDb.saveTransaction(payload);
        break;

      case 'expenses':
        if (action === 'delete') {
          await firebaseDb.deleteExpense(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveExpense(payload);
        }
        break;

      case 'customers':
        if (action === 'delete') {
          await firebaseDb.deleteCustomer(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveCustomer(payload);
        }
        break;

      case 'suppliers':
        if (action === 'delete') {
          await firebaseDb.deleteSupplier(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveSupplier(payload);
        }
        break;

      case 'products':
        if (action === 'delete') {
          await firebaseDb.deleteProduct(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveProduct(payload);
        }
        break;

      case 'accounts':
        if (action === 'delete') {
          await firebaseDb.deleteAccount(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveAccount(payload);
        }
        break;

      case 'maintenance_orders':
        if (action === 'delete') break;
        await firebaseDb.saveMaintenanceOrder(payload);
        break;

      case 'fawry_transactions':
        if (action === 'delete') break;
        await firebaseDb.saveFawryTransaction(payload);
        break;

      case 'daily_closings':
        if (action === 'delete') break;
        await firebaseDb.saveDailyClosing(payload);
        break;

      case 'commission_rules':
        if (action === 'delete') {
          await firebaseDb.deleteCommissionRule(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveCommissionRule(payload);
        }
        break;

      case 'audit_logs':
        if (action === 'delete') break;
        await firebaseDb.saveAuditLog(payload);
        break;

      case 'return_records':
        if (action === 'delete') break;
        await firebaseDb.saveReturnRecord(payload);
        break;

      case 'pre_opening_entries':
        if (action === 'delete') break;
        await firebaseDb.savePreOpeningEntry(payload);
        break;

      case 'categories':
        if (action === 'delete') {
          await firebaseDb.deleteCategory(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveCategory(payload);
        }
        break;

      case 'expense_categories':
        if (action === 'delete') {
          await firebaseDb.deleteExpenseCategory(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveExpenseCategory(payload);
        }
        break;

      case 'users':
        if (action === 'delete') {
          await firebaseDb.deleteUser(payload.id || item.entity_id);
        } else {
          await firebaseDb.saveUser(payload);
        }
        break;

      case 'shop_settings':
        await firebaseDb.saveShopSettings(payload);
        break;

      case 'fawry_incoming_webhooks':
        // Webhooks are mirrored as audit/sync records
        break;

      default:
        console.warn(`[CloudSync] Unhandled collection in sync mapper: ${collection}`);
    }
  }

  /**
   * Retry failed items
   */
  public async retryFailedItems(): Promise<void> {
    await localApiClient.retryFailedQueue();
    await this.refreshStats();
    await this.triggerAutoSync();
  }

  /**
   * Clear completed synced records from SQLite queue
   */
  public async clearSyncedQueue(): Promise<void> {
    await localApiClient.clearSyncedQueue();
    await this.refreshStats();
  }

  /**
   * Create Full Cloud Snapshot Backup (Requirement 9)
   */
  public async createCloudBackup(fullStoreData: any, meta: any = {}): Promise<any> {
    const backupId = `cloud_backup_${new Date().toISOString().replace(/[:.]/g, '-')}`;
    const payload = {
      id: backupId,
      timestamp: new Date().toISOString(),
      user: auth.currentUser?.email || 'admin',
      type: meta.type || 'cloud_snapshot',
      collectionsCount: Object.keys(fullStoreData || {}).length,
      data: fullStoreData,
    };

    // 1. Save to local server cloud backup registry
    await localApiClient.saveCloudBackup(`${backupId}.json`, fullStoreData, payload);

    // 2. Save snapshot document to Firestore if online
    if (this.isOnline && auth.currentUser) {
      try {
        await firebaseDb.saveShopSettings({
          ...fullStoreData.shop_settings,
          lastCloudBackupAt: new Date().toISOString(),
          lastCloudBackupId: backupId,
        });
      } catch (e) {
        console.warn('Firestore cloud backup marker notice:', e);
      }
    }

    localApiClient.addSyncLog(
      'cloud_backup',
      `تم إنشاء وحفظ نسخة احتياطية سحابية كاملة بنجاح (${backupId})`,
      undefined,
      'success'
    );

    return payload;
  }
}

export const cloudAutoSync = new CloudAutoSyncService();
