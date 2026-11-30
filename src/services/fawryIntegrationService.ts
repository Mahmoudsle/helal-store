/**
 * Independent Fawry Integration Service (Offline-First, Audited & Decoupled)
 *
 * Requirements:
 * 1. Independent layer ready to receive official Fawry transactions via API or Webhooks.
 * 2. Fallback CSV / Excel Statement Importer with header auto-detection (Arabic & English).
 * 3. Offline-First: All transactions & statement batches stored in local SQLite first.
 * 4. Strictly verifies transaction success before registering any financial operation.
 * 5. Guarantees Idempotency: Prevents duplicate transactions using unique reference number.
 * 6. Automated Reconciliation Engine: Compares Fawry statements against store transactions.
 * 7. Safe Gatekeeper: FAILED or PENDING transactions are strictly blocked from altering ledger balances.
 * 8. Zero secrets in frontend: All API keys / secrets are managed securely on the backend.
 */

import { localApiClient } from './localApiClient';
import { cloudAutoSync } from './cloudAutoSyncService';

export type FawryTxStatus = 'SUCCESS' | 'FAILED' | 'PENDING' | 'REFUNDED';

export interface FawryConfigStatus {
  status: 'configured' | 'ready_for_credentials' | 'offline' | 'unavailable';
  hasMerchantCode: boolean;
  hasSecurityKey: boolean;
  hasWebhookSecret: boolean;
  environment: 'sandbox' | 'production';
  webhookUrl: string;
}

export interface FawryIncomingTransaction {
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

export interface FawryStatementRecord {
  id: string;
  batchId: string;
  referenceNo: string;
  transactionDate: string;
  serviceType: string;
  amount: number;
  commission: number;
  netAmount: number;
  status: FawryTxStatus;
  rawStatus: string;
  notes?: string;
  lineNumber: number;
  isValid: boolean;
  validationError?: string;
}

export interface StatementParseResult {
  batchId: string;
  fileName: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  records: FawryStatementRecord[];
  errors: { line: number; error: string; rawText: string }[];
}

export type ReconciliationStatus =
  | 'MATCHED'
  | 'AMOUNT_DISCREPANCY'
  | 'MISSING_IN_STORE'
  | 'MISSING_IN_FAWRY'
  | 'FAILED_OR_PENDING';

export interface ReconciliationMatchItem {
  referenceNo: string;
  status: ReconciliationStatus;
  fawryRecord?: Partial<FawryStatementRecord>;
  storeRecord?: any;
  discrepancyDetails?: string;
  amountDiff?: number;
  canBePosted: boolean;
}

export interface ReconciliationReport {
  summary: {
    totalStatementRecords: number;
    totalStoreRecords: number;
    matchedCount: number;
    matchedTotalAmount: number;
    discrepancyCount: number;
    missingInStoreCount: number;
    missingInStoreTotalAmount: number;
    missingInFawryCount: number;
    failedOrPendingCount: number;
  };
  items: ReconciliationMatchItem[];
}

/**
 * Normalizes any raw Fawry status into standard 4 enum values
 */
export function normalizeFawryStatus(raw: string): FawryTxStatus {
  if (!raw) return 'PENDING';
  const clean = String(raw).trim().toUpperCase();

  // Success variants (Arabic & English)
  if (
    clean === 'SUCCESS' ||
    clean === 'PAID' ||
    clean === 'COMPLETED' ||
    clean === 'SUCCESSFUL' ||
    clean === 'OK' ||
    clean === '1' ||
    clean === 'ناجحة' ||
    clean === 'ناجح' ||
    clean === 'مدفوعة' ||
    clean === 'مكتملة' ||
    clean === 'تمت'
  ) {
    return 'SUCCESS';
  }

  // Failed variants
  if (
    clean === 'FAILED' ||
    clean === 'DECLINED' ||
    clean === 'REJECTED' ||
    clean === 'CANCELLED' ||
    clean === 'CANCELED' ||
    clean === 'ERROR' ||
    clean === '0' ||
    clean === 'فاشلة' ||
    clean === 'مرفوضة' ||
    clean === 'ملغاة' ||
    clean === 'خطأ' ||
    clean === 'فشل'
  ) {
    return 'FAILED';
  }

  // Refunded / Reversal variants (Arabic & English)
  if (
    clean === 'REFUNDED' ||
    clean === 'REVERSED' ||
    clean === 'RETURNED' ||
    clean === 'مرتجع' ||
    clean === 'مرتجعة' ||
    clean === 'مسترد' ||
    clean === 'مستردة' ||
    clean === 'استرداد' ||
    clean === 'استرجاع' ||
    clean === 'عكسي' ||
    clean === 'معكوسة' ||
    clean === 'رد'
  ) {
    return 'REFUNDED';
  }

  return 'PENDING';
}

/**
 * Split a CSV line respecting quotes
 */
function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result.map((col) => col.replace(/^["']|["']$/g, '').trim());
}

/**
 * Pure function: Parse CSV/TSV/Excel statement text with auto header detection
 */
export function parseFawryStatementText(rawText: string, fileName = 'fawry_statement.csv'): StatementParseResult {
  const batchId = `fbatch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      batchId,
      fileName,
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      duplicateRows: 0,
      records: [],
      errors: [{ line: 1, error: 'الملف فارغ تماماً', rawText: '' }],
    };
  }

  // Detect delimiter from first non-empty line
  const headerLine = lines[0];
  let delimiter = ',';
  if (headerLine.includes('\t')) {
    delimiter = '\t';
  } else if ((headerLine.match(/;/g) || []).length > (headerLine.match(/,/g) || []).length) {
    delimiter = ';';
  }

  const rawHeaders = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase().trim());

  // Header mapping dictionary (Arabic & English)
  let refCol = -1;
  let dateCol = -1;
  let serviceCol = -1;
  let amountCol = -1;
  let commCol = -1;
  let netCol = -1;
  let statusCol = -1;

  rawHeaders.forEach((h, idx) => {
    if (
      h.includes('مرجع') ||
      h.includes('مرجعي') ||
      h.includes('عملية') ||
      h.includes('معاملة') ||
      h.includes('ref') ||
      h.includes('reference') ||
      h.includes('fawryref') ||
      h.includes('id') ||
      h.includes('كود')
    ) {
      if (refCol === -1) refCol = idx;
    }
    if (
      h.includes('تاريخ') ||
      h.includes('وقت') ||
      h.includes('date') ||
      h.includes('time') ||
      h.includes('created')
    ) {
      if (dateCol === -1) dateCol = idx;
    }
    if (
      h.includes('خدمة') ||
      h.includes('نوع') ||
      h.includes('اسم') ||
      h.includes('service') ||
      h.includes('type')
    ) {
      if (serviceCol === -1) serviceCol = idx;
    }
    if (
      h.includes('مبلغ') ||
      h.includes('قيمة') ||
      h.includes('amount') ||
      h.includes('total') ||
      h.includes('payment')
    ) {
      if (amountCol === -1) amountCol = idx;
    }
    if (
      h.includes('عمولة') ||
      h.includes('رسوم') ||
      h.includes('مصاريف') ||
      h.includes('commission') ||
      h.includes('fee')
    ) {
      if (commCol === -1) commCol = idx;
    }
    if (
      h.includes('صافي') ||
      h.includes('net')
    ) {
      if (netCol === -1) netCol = idx;
    }
    if (
      h.includes('حالة') ||
      h.includes('status') ||
      h.includes('state')
    ) {
      if (statusCol === -1) statusCol = idx;
    }
  });

  // Default fallback column positions if headers weren't named
  if (refCol === -1) refCol = 0;
  if (dateCol === -1) dateCol = 1;
  if (serviceCol === -1) serviceCol = 2;
  if (amountCol === -1) amountCol = 3;
  if (commCol === -1) commCol = 4;
  if (netCol === -1) netCol = 5;
  if (statusCol === -1) statusCol = 6;

  const records: FawryStatementRecord[] = [];
  const errors: { line: number; error: string; rawText: string }[] = [];
  const seenRefs = new Set<string>();
  let duplicateRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNum = i + 1;
    const cols = splitCsvLine(rawLine, delimiter);

    const ref = (cols[refCol] || '').trim();
    if (!ref) {
      errors.push({ line: lineNum, error: 'الرقم المرجعي مفقود أو فارغ', rawText: rawLine });
      continue;
    }

    // Clean amounts (supports currency symbols 'EGP'/'ج.م', thousand separators, negative numbers -100 or accounting parenthesis (100))
    const cleanNum = (str?: string) => {
      if (!str) return 0;
      const trimmed = str.trim();
      const isParenthesisNegative = trimmed.startsWith('(') && trimmed.endsWith(')');
      // Remove currencies, spaces, and commas used as thousand separators
      const sanitized = trimmed
        .replace(/ج\.م|EGP|LE|جنيه/gi, '')
        .replace(/\s+/g, '')
        .replace(/,/g, '');
      const parsed = parseFloat(sanitized.replace(/[^\d.-]/g, ''));
      if (isNaN(parsed)) return NaN;
      return isParenthesisNegative ? -Math.abs(parsed) : parsed;
    };

    const rawAmt = cols[amountCol] || '';
    const parsedAmt = cleanNum(rawAmt);
    if (isNaN(parsedAmt) || (parsedAmt === 0 && rawAmt.trim() !== '0' && rawAmt.trim() !== '0.00')) {
      errors.push({ line: lineNum, error: `مبلغ المعاملة (${rawAmt}) غير صالح أو غير رقمي`, rawText: rawLine });
      continue;
    }

    // In-batch duplicate detection (Idempotency)
    if (seenRefs.has(ref)) {
      duplicateRows++;
      errors.push({
        line: lineNum,
        error: `الرقم المرجعي (${ref}) مكرر داخل نفس الملف الكشف`,
        rawText: rawLine,
      });
      continue;
    }
    seenRefs.add(ref);

    // Negative amounts represent reversals/refunds
    const isNegativeReversal = parsedAmt < 0;
    const amount = Math.abs(parsedAmt);

    const commission = Math.abs(cleanNum(cols[commCol]) || 0);
    let net = cleanNum(cols[netCol]);
    if (isNaN(net) || net === 0) {
      net = amount - commission;
    } else {
      net = Math.abs(net);
    }

    let rawStatus = (cols[statusCol] || (isNegativeReversal ? 'REFUNDED' : 'SUCCESS')).trim();
    if (isNegativeReversal && !rawStatus.toUpperCase().includes('REFUND') && !rawStatus.includes('مرتجع')) {
      rawStatus = 'REFUNDED';
    }
    const status = normalizeFawryStatus(rawStatus);
    const serviceType = (cols[serviceCol] || 'خدمة فوري عامة').trim();
    const transactionDate = (cols[dateCol] || new Date().toISOString()).trim();

    records.push({
      id: `fstmt_${Date.now()}_${i}`,
      batchId,
      referenceNo: ref,
      transactionDate,
      serviceType,
      amount,
      commission,
      netAmount: net,
      status,
      rawStatus,
      lineNumber: lineNum,
      isValid: true,
    });
  }

  return {
    batchId,
    fileName,
    totalRows: lines.length - 1,
    validRows: records.length,
    invalidRows: errors.length,
    duplicateRows,
    records,
    errors,
  };
}

/**
 * Pure function: Reconcile imported statement records against store records
 */
export function reconcileTransactions(
  statementRecords: FawryStatementRecord[],
  storeTransactions: any[]
): ReconciliationReport {
  const storeMap = new Map<string, any>();
  const fawryStoreTxList: any[] = [];

  // Index store transactions by reference number
  for (const tx of storeTransactions) {
    const isFawryTx =
      tx.type === 'fawry' ||
      tx.serviceType ||
      (tx.accountId && tx.accountId.includes('fawry')) ||
      (tx.toAccountId && tx.toAccountId.includes('fawry')) ||
      (tx.notes && tx.notes.includes('فوري'));

    if (isFawryTx) {
      fawryStoreTxList.push(tx);
    }

    const ref = (tx.referenceNumber || tx.referenceNo || '').trim();
    if (ref) {
      storeMap.set(ref, tx);
    }
  }

  const items: ReconciliationMatchItem[] = [];
  const matchedStoreRefs = new Set<string>();

  let matchedCount = 0;
  let matchedTotalAmount = 0;
  let discrepancyCount = 0;
  let missingInStoreCount = 0;
  let missingInStoreTotalAmount = 0;
  let failedOrPendingCount = 0;

  for (const stmt of statementRecords) {
    // 1. If statement transaction is FAILED, PENDING, or REFUNDED
    if (stmt.status !== 'SUCCESS') {
      failedOrPendingCount++;
      items.push({
        referenceNo: stmt.referenceNo,
        status: 'FAILED_OR_PENDING',
        fawryRecord: stmt,
        discrepancyDetails: `حالة المعاملة في كشف فوري هي (${stmt.rawStatus || stmt.status}) - يُمنع ترحيلها للخزنة أو الحسابات.`,
        canBePosted: false,
      });
      continue;
    }

    // 2. Look for exact match by reference number
    const matchedStoreTx = storeMap.get(stmt.referenceNo);

    if (matchedStoreTx) {
      matchedStoreRefs.add(stmt.referenceNo);
      const storeAmt = Number(matchedStoreTx.amount || 0);
      const diff = Math.abs(stmt.amount - storeAmt);

      if (diff < 0.05) {
        // Perfect match
        matchedCount++;
        matchedTotalAmount += stmt.amount;
        items.push({
          referenceNo: stmt.referenceNo,
          status: 'MATCHED',
          fawryRecord: stmt,
          storeRecord: matchedStoreTx,
          canBePosted: false, // Already recorded in store
        });
      } else {
        // Amount discrepancy
        discrepancyCount++;
        items.push({
          referenceNo: stmt.referenceNo,
          status: 'AMOUNT_DISCREPANCY',
          fawryRecord: stmt,
          storeRecord: matchedStoreTx,
          amountDiff: stmt.amount - storeAmt,
          discrepancyDetails: `اختلاف في المبلغ: كشف فوري (${stmt.amount} ج.م) vs مسجل بالنظام (${storeAmt} ج.م)`,
          canBePosted: false,
        });
      }
    } else {
      // 3. Not found in store by reference: Missing in store
      missingInStoreCount++;
      missingInStoreTotalAmount += stmt.amount;
      items.push({
        referenceNo: stmt.referenceNo,
        status: 'MISSING_IN_STORE',
        fawryRecord: stmt,
        discrepancyDetails: 'معاملة فوري ناجحة ومؤكدة بالكشف لكن لم يتم تسجيلها في دفاتر النظام.',
        canBePosted: true, // Eligible for controlled manual approval
      });
    }
  }

  // 4. Find store transactions that were NOT matched by any statement item
  let missingInFawryCount = 0;
  for (const storeTx of fawryStoreTxList) {
    const ref = (storeTx.referenceNumber || storeTx.referenceNo || '').trim();
    if (ref && !matchedStoreRefs.has(ref)) {
      missingInFawryCount++;
      items.push({
        referenceNo: ref,
        status: 'MISSING_IN_FAWRY',
        storeRecord: storeTx,
        discrepancyDetails: 'معاملة مسجلة بالنظام بحساب فوري لكن لا أثر لها في كشف فوري المستورد.',
        canBePosted: false,
      });
    }
  }

  return {
    summary: {
      totalStatementRecords: statementRecords.length,
      totalStoreRecords: fawryStoreTxList.length,
      matchedCount,
      matchedTotalAmount,
      discrepancyCount,
      missingInStoreCount,
      missingInStoreTotalAmount,
      missingInFawryCount,
      failedOrPendingCount,
    },
    items,
  };
}

export const fawryIntegrationService = {
  /**
   * Check Fawry server-side credentials status safely (Secrets remain on server)
   */
  async getConfigStatus(): Promise<FawryConfigStatus> {
    try {
      const data = await localApiClient.getFawryStatus();
      return {
        status: data.status || 'ready_for_credentials',
        hasMerchantCode: Boolean(data.hasMerchantCode),
        hasSecurityKey: Boolean(data.hasSecurityKey),
        hasWebhookSecret: Boolean(data.hasWebhookSecret),
        environment: data.environment || 'sandbox',
        webhookUrl: data.webhookUrl || '/api/fawry/webhook',
      };
    } catch {
      return {
        status: 'offline',
        hasMerchantCode: false,
        hasSecurityKey: false,
        hasWebhookSecret: false,
        environment: 'sandbox',
        webhookUrl: '/api/fawry/webhook',
      };
    }
  },

  /**
   * Fetch incoming webhooks stored locally in SQLite
   */
  async getIncomingTransactions(limit: number = 50): Promise<FawryIncomingTransaction[]> {
    try {
      return await localApiClient.getFawryIncomingWebhooks(limit);
    } catch (err) {
      console.warn('[FawryService] Failed to fetch incoming webhooks:', err);
      return [];
    }
  },

  /**
   * Parse statement text (CSV/Excel exported text)
   */
  parseStatementText(csvText: string, fileName?: string): StatementParseResult {
    return parseFawryStatementText(csvText, fileName);
  },

  /**
   * Import and persist statement records into SQLite with idempotency
   */
  async importStatement(
    parsedResult: StatementParseResult
  ): Promise<{ success: boolean; inserted: number; duplicates: number; error?: string }> {
    try {
      if (parsedResult.records.length === 0) {
        return { success: false, inserted: 0, duplicates: 0, error: 'لا توجد سجلات صالحة للاستيراد' };
      }

      const res = await localApiClient.importFawryStatement(
        parsedResult.batchId,
        parsedResult.records,
        parsedResult.fileName
      );

      if (res && res.success) {
        return {
          success: true,
          inserted: res.inserted || 0,
          duplicates: res.duplicates || 0,
        };
      }

      return {
        success: false,
        inserted: 0,
        duplicates: 0,
        error: res?.error || 'فشل حفظ الكشف في قاعدة البيانات المحلية',
      };
    } catch (err: any) {
      return { success: false, inserted: 0, duplicates: 0, error: err.message };
    }
  },

  /**
   * Fetch previously imported statement records from SQLite
   */
  async getStatementRecords(batchId?: string, limit = 100): Promise<FawryStatementRecord[]> {
    try {
      const rows = await localApiClient.getFawryStatementRecords(batchId, limit);
      return rows.map((r: any) => ({
        id: r.id,
        batchId: r.batch_id,
        referenceNo: r.reference_no,
        transactionDate: r.transaction_date,
        serviceType: r.service_type,
        amount: Number(r.amount) || 0,
        commission: Number(r.commission) || 0,
        netAmount: Number(r.net_amount) || 0,
        status: r.status as FawryTxStatus,
        rawStatus: r.status,
        notes: r.notes,
        lineNumber: 0,
        isValid: true,
      }));
    } catch {
      return [];
    }
  },

  /**
   * Reconcile statement records with store transactions
   */
  reconcile(statementRecords: FawryStatementRecord[], storeTransactions: any[]): ReconciliationReport {
    return reconcileTransactions(statementRecords, storeTransactions);
  },

  /**
   * Process and verify an incoming transaction before applying to store finances
   * Enforces:
   * 1. Must be verified (Status is SUCCESS / PAID).
   * 2. Must not have been processed previously (Strict Idempotency).
   * 3. Cannot alter balances if status is FAILED or PENDING.
   */
  async processVerifiedTransaction(
    item: FawryIncomingTransaction,
    applyToStoreState: (data: {
      accountKey: 'fawry_main' | 'fawry_hawa' | 'fawry_cashout';
      amount: number;
      referenceNo: string;
      notes: string;
    }) => Promise<boolean>
  ): Promise<{ success: boolean; error?: string }> {
    if (!item.reference_no) {
      return { success: false, error: 'الرقم المرجعي للمعاملة مفقود' };
    }

    if (item.processed === 1) {
      return { success: false, error: 'هذه المعاملة تم تسجيلها ومعالجتها بالفعل سابقاً (مكررة)' };
    }

    if (item.verified !== 1) {
      return {
        success: false,
        error: `لا يمكن تسجيل المعاملة مالياً لأن حالتها غير مكتملة بنجاح (${item.status})`,
      };
    }

    try {
      const accountKey: 'fawry_main' | 'fawry_hawa' | 'fawry_cashout' = 'fawry_main';

      const applied = await applyToStoreState({
        accountKey,
        amount: item.amount,
        referenceNo: item.reference_no,
        notes: `معاملة فوري رسمية معتمدة برقم مرجعي: ${item.reference_no}`,
      });

      if (applied) {
        // Enqueue cloud sync
        cloudAutoSync.enqueueOperation('fawry_transactions', 'insert', item.reference_no, {
          referenceNo: item.reference_no,
          amount: item.amount,
          status: 'SUCCESS',
          date: new Date().toISOString(),
        });

        return { success: true };
      }

      return { success: false, error: 'فشل تطبيق المعاملة على دفاتر الحسابات المحلية' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'خطأ أثناء تسجيل المعاملة' };
    }
  },
};
