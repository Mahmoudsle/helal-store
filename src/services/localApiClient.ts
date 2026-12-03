// Client service to communicate with the local SQLite ERP backend

export interface BackupItem {
  name: string;
  sizeBytes: number;
  createdAt: string;
  type: 'json' | 'sqlite';
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  try {
    const token = localStorage.getItem('elhelal_token');
    if (token && token.trim()) {
      headers['Authorization'] = `Bearer ${token.trim()}`;
      headers['x-auth-token'] = token.trim();
    }
    const activeUserId = localStorage.getItem('EL_HELAL_ACTIVE_USER_ID');
    if (activeUserId && activeUserId.trim()) {
      headers['x-user-id'] = activeUserId.trim();
    }
  } catch {
    // ignore
  }
  return headers;
}

async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const authHeaders = getAuthHeaders();
  const mergedHeaders = {
    ...authHeaders,
    ...(options.headers || {}),
  };

  const finalOptions: RequestInit = {
    ...options,
    headers: mergedHeaders,
    credentials: 'include',
  };

  const res = await fetch(url, finalOptions);

  // If server sent a refreshed token header, persist it
  const newToken = res.headers.get('x-new-token');
  if (newToken) {
    try {
      localStorage.setItem('elhelal_token', newToken);
    } catch {}
  }

  return res;
}

export const localApiClient = {
  async fetchAllData(): Promise<any> {
    try {
      const res = await authFetch('/api/db/all');
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const json = await res.json();
      return json.data;
    } catch (err) {
      console.warn('[LocalAPI] fetchAllData failed (server might be offline or starting):', err);
      return null;
    }
  },

  async saveItem(collection: string, item: any): Promise<boolean> {
    try {
      const res = await authFetch(`/api/db/${collection}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      return res.ok;
    } catch (err) {
      console.warn(`[LocalAPI] saveItem failed for ${collection}:`, err);
      return false;
    }
  },

  async saveBatch(collection: string, items: any[]): Promise<boolean> {
    try {
      const res = await authFetch(`/api/db/${collection}/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      return res.ok;
    } catch (err) {
      console.warn(`[LocalAPI] saveBatch failed for ${collection}:`, err);
      return false;
    }
  },

  async deleteItem(collection: string, id: string): Promise<boolean> {
    try {
      const res = await authFetch(`/api/db/${collection}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return res.ok;
    } catch (err) {
      console.warn(`[LocalAPI] deleteItem failed for ${collection}:`, err);
      return false;
    }
  },

  async createBackup(type: 'startup' | 'scheduled' | 'manual' = 'manual'): Promise<any> {
    try {
      const res = await authFetch('/api/backups/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      return await res.json();
    } catch (err) {
      console.error('[LocalAPI] createBackup failed:', err);
      throw err;
    }
  },

  async listBackups(): Promise<BackupItem[]> {
    try {
      const res = await authFetch('/api/backups');
      if (!res.ok) return [];
      const json = await res.json();
      return json.backups || [];
    } catch (err) {
      console.warn('[LocalAPI] listBackups failed:', err);
      return [];
    }
  },

  async restoreBackup(filename: string): Promise<boolean> {
    const res = await authFetch('/api/backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success !== true) {
      throw new Error(json?.error || `فشل استعادة النسخة الاحتياطية (HTTP ${res.status})`);
    }
    return true;
  },

  // --- SYNC QUEUE CLIENT ---
  async getSyncQueue(status?: string): Promise<{ items: any[]; stats: any }> {
    try {
      const url = status ? `/api/sync/queue?status=${encodeURIComponent(status)}` : '/api/sync/queue';
      const res = await fetch(url);
      if (!res.ok) return { items: [], stats: { pending: 0, synced: 0, failed: 0, total: 0 } };
      const json = await res.json();
      return { items: json.items || [], stats: json.stats || { pending: 0, synced: 0, failed: 0, total: 0 } };
    } catch (err) {
      console.warn('[LocalAPI] getSyncQueue failed:', err);
      return { items: [], stats: { pending: 0, synced: 0, failed: 0, total: 0 } };
    }
  },

  async enqueueSync(item: { collection: string; action: string; entityId: string; payload: any }): Promise<any> {
    try {
      const res = await fetch('/api/sync/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      return await res.json();
    } catch (err) {
      console.warn('[LocalAPI] enqueueSync failed:', err);
      return null;
    }
  },

  async updateSyncQueueStatus(id: string, status: string, error?: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/sync/queue/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, error }),
      });
      return res.ok;
    } catch (err) {
      console.warn('[LocalAPI] updateSyncQueueStatus failed:', err);
      return false;
    }
  },

  async clearSyncedQueue(): Promise<boolean> {
    try {
      const res = await fetch('/api/sync/queue/clear-synced', { method: 'POST' });
      return res.ok;
    } catch (err) {
      console.warn('[LocalAPI] clearSyncedQueue failed:', err);
      return false;
    }
  },

  async retryFailedQueue(): Promise<boolean> {
    try {
      const res = await fetch('/api/sync/queue/retry-failed', { method: 'POST' });
      return res.ok;
    } catch (err) {
      console.warn('[LocalAPI] retryFailedQueue failed:', err);
      return false;
    }
  },

  async getSyncStats(): Promise<any> {
    try {
      const res = await fetch('/api/sync/stats');
      if (!res.ok) return { pending: 0, synced: 0, failed: 0, total: 0 };
      const json = await res.json();
      return json.stats || { pending: 0, synced: 0, failed: 0, total: 0 };
    } catch (err) {
      return { pending: 0, synced: 0, failed: 0, total: 0 };
    }
  },

  async getSyncLogs(limit: number = 100): Promise<any[]> {
    try {
      const res = await fetch(`/api/sync/logs?limit=${limit}`);
      if (!res.ok) return [];
      const json = await res.json();
      return json.logs || [];
    } catch (err) {
      console.warn('[LocalAPI] getSyncLogs failed:', err);
      return [];
    }
  },

  async addSyncLog(type: string, message: string, details?: string, status: string = 'info'): Promise<boolean> {
    try {
      const res = await fetch('/api/sync/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, message, details, status }),
      });
      return res.ok;
    } catch (err) {
      return false;
    }
  },

  async getCloudBackups(): Promise<any[]> {
    try {
      const res = await fetch('/api/sync/cloud-backups');
      if (!res.ok) return [];
      const json = await res.json();
      return json.backups || [];
    } catch (err) {
      return [];
    }
  },

  async saveCloudBackup(name: string, data: any, meta: any): Promise<any> {
    try {
      const res = await fetch('/api/sync/cloud-backups/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, data, meta }),
      });
      return await res.json();
    } catch (err) {
      console.error('[LocalAPI] saveCloudBackup failed:', err);
      throw err;
    }
  },

  async getFawryStatus(): Promise<any> {
    try {
      const res = await fetch('/api/fawry/status');
      if (!res.ok) return { success: false, status: 'unavailable' };
      return await res.json();
    } catch (err) {
      return { success: false, status: 'offline' };
    }
  },

  async getFawryIncomingWebhooks(limit: number = 50): Promise<any[]> {
    try {
      const res = await fetch(`/api/fawry/incoming?limit=${limit}`);
      if (!res.ok) return [];
      const json = await res.json();
      return json.items || [];
    } catch (err) {
      return [];
    }
  },

  async importFawryStatement(batchId: string, records: any[], fileName?: string): Promise<any> {
    try {
      const res = await fetch('/api/fawry/statement/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchId, records, fileName }),
      });
      return await res.json();
    } catch (err) {
      console.warn('[LocalAPI] importFawryStatement failed:', err);
      return { success: false, error: 'تعذر الاتصال بالخادم المحلي لاستيراد الكشف' };
    }
  },

  async getFawryStatementRecords(batchId?: string, limit: number = 100): Promise<any[]> {
    try {
      const url = batchId
        ? `/api/fawry/statement/records?batchId=${encodeURIComponent(batchId)}&limit=${limit}`
        : `/api/fawry/statement/records?limit=${limit}`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      return json.records || [];
    } catch (err) {
      return [];
    }
  },

  async checkFawryReference(referenceNo: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/fawry/reference/check/${encodeURIComponent(referenceNo)}`);
      if (!res.ok) return false;
      const json = await res.json();
      return Boolean(json.exists);
    } catch {
      return false;
    }
  },

  // ==========================================
  // Authentication & Users API
  // ==========================================
  async login(identifier: string, password: string): Promise<{ success: boolean; user?: any; token?: string; error?: string }> {
    try {
      const res = await authFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (data.success && data.token) {
        try {
          localStorage.setItem('elhelal_token', data.token);
        } catch {}
      }
      return data;
    } catch (err: any) {
      return { success: false, error: 'تعذر الاتصال بخادم النظام المحلي' };
    }
  },

  async logout(): Promise<boolean> {
    try {
      const res = await authFetch('/api/auth/logout', { method: 'POST' });
      try {
        localStorage.removeItem('elhelal_token');
      } catch {}
      return res.ok;
    } catch {
      try {
        localStorage.removeItem('elhelal_token');
      } catch {}
      return false;
    }
  },

  async getMe(): Promise<{ success: boolean; user?: any; token?: string }> {
    try {
      const res = await authFetch('/api/auth/me');
      if (!res.ok) return { success: false };
      const data = await res.json();
      if (data.token) {
        try {
          localStorage.setItem('elhelal_token', data.token);
        } catch {}
      }
      return data;
    } catch {
      return { success: false };
    }
  },

  async listUsers(): Promise<any[]> {
    try {
      const res = await authFetch('/api/users');
      if (!res.ok) {
        console.warn('[LocalAPI] listUsers response status:', res.status);
        return [];
      }
      const json = await res.json();
      return json.users || [];
    } catch (err) {
      console.warn('[LocalAPI] listUsers error:', err);
      return [];
    }
  },

  async createUser(userData: any): Promise<{ success: boolean; user?: any; error?: string }> {
    try {
      const res = await authFetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async updateUser(id: string, updates: any): Promise<{ success: boolean; user?: any; error?: string }> {
    try {
      const res = await authFetch(`/api/users/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async resetUserPassword(id: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await authFetch(`/api/users/${encodeURIComponent(id)}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async deleteUser(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await authFetch(`/api/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },
};
