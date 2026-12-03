import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import {
  extractLegacyBrowserBackup,
  hasLegacyBrowserData,
  downloadBackupJson,
} from '../utils/browserBackup';
import { supabaseDb, type MigrationResult } from '../services/supabaseDb';
import { localApiClient } from '../services/localApiClient';
import { getLocalDateISO } from '../utils/date';
import {
  Database,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  X,
  ArrowRightLeft,
  Loader2,
  HardDrive,
} from 'lucide-react';

interface SupabaseMigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupabaseMigrationModal: React.FC<SupabaseMigrationModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { refreshFromSupabase, exportBackup } = useStore();

  const [parsedPayload, setParsedPayload] = useState<any | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [isMigrating, setIsMigrating] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [migrationResult, setMigrationResult] = useState<MigrationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [localSqliteAvailable, setLocalSqliteAvailable] = useState(false);
  const [isSyncingSqlite, setIsSyncingSqlite] = useState(false);

  const browserHasLegacy = useMemo(() => hasLegacyBrowserData(), [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    localApiClient
      .fetchAllData()
      .then((data) => {
        if (!active) return;
        const isSqlite = Boolean(
          data && typeof data === 'object' && Array.isArray(data.accounts) && Array.isArray(data.products)
        );
        setLocalSqliteAvailable(isSqlite);
      })
      .catch(() => {
        if (active) setLocalSqliteAvailable(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const previewCounts = useMemo(() => {
    if (!parsedPayload) return null;
    const d = parsedPayload.data || parsedPayload;
    const len = (k1: string, k2?: string) => {
      const v = d[k1] ?? (k2 ? d[k2] : undefined);
      return Array.isArray(v) ? v.length : 0;
    };
    const sales = d.salesInvoices ?? d.sales_invoices ?? [];
    const purchases = d.purchaseInvoices ?? d.purchase_invoices ?? [];
    const saleItemsCount = Array.isArray(sales)
      ? sales.reduce((s: number, inv: any) => s + (Array.isArray(inv?.items) ? inv.items.length : 0), 0)
      : 0;
    const purchaseItemsCount = Array.isArray(purchases)
      ? purchases.reduce((s: number, inv: any) => s + (Array.isArray(inv?.items) ? inv.items.length : 0), 0)
      : 0;

    return [
      { label: 'المنتجات والمخزون', count: len('products') },
      { label: 'تصنيفات المنتجات', count: len('categories') },
      { label: 'تصنيفات المصروفات', count: len('expenseCategories', 'expense_categories') },
      { label: 'فواتير المبيعات', count: len('salesInvoices', 'sales_invoices') },
      { label: 'بنود المبيعات', count: saleItemsCount },
      { label: 'فواتير المشتريات', count: len('purchaseInvoices', 'purchase_invoices') },
      { label: 'بنود المشتريات', count: purchaseItemsCount },
      { label: 'الموردون', count: len('suppliers') },
      { label: 'العملاء', count: len('customers') },
      { label: 'الخزنة والمحافظ', count: len('accounts') },
      { label: 'حركات الخزنة والمحافظ', count: len('transactions') },
      { label: 'المصروفات', count: len('expenses') },
      { label: 'عمليات الصيانة', count: len('maintenanceOrders', 'maintenance_orders') },
      { label: 'المدفوعات السابقة', count: len('historicalPayments', 'historical_payments') },
    ];
  }, [parsedPayload]);

  if (!isOpen) return null;

  const handleExportBrowserJson = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const legacy = extractLegacyBrowserBackup();
    if (legacy) {
      downloadBackupJson(legacy, `elhelal-browser-backup-${getLocalDateISO()}.json`);
      return;
    }
    const activeJson = exportBackup();
    downloadBackupJson(activeJson, `elhelal-backup-${getLocalDateISO()}.json`);
  };

  const handleLoadFromSqliteDirectly = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setMigrationResult(null);
    setIsSyncingSqlite(true);
    try {
      const sqliteData = await localApiClient.fetchAllData();
      if (!sqliteData || !Array.isArray(sqliteData.accounts)) {
        setErrorMsg('تعذر الوصول لقاعدة بيانات SQLite المحلية — تأكد من تشغيل السيرفر المحلي (start.bat).');
        return;
      }
      downloadBackupJson(sqliteData, `elhelal-sqlite-backup-${getLocalDateISO()}.json`);
      setParsedPayload(sqliteData);
      setFileName('قاعدة بيانات SQLite المحلية (تم تنزيل نسخة JSON احتياطية)');
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر سحب البيانات من SQLite المحلي');
    } finally {
      setIsSyncingSqlite(false);
    }
  };

  const handleMirrorSupabaseToSqlite = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (
      !window.confirm(
        'سيتم حفظ/تحديث نسخة Supabase الحالية داخل قاعدة SQLite المحلية على جهازك (مع تنزيل نسخة احتياطية JSON قبل التنفيذ). هل تريد المتابعة؟'
      )
    ) {
      return;
    }
    setIsSyncingSqlite(true);
    try {
      const currentSqlite = await localApiClient.fetchAllData();
      if (currentSqlite) {
        downloadBackupJson(currentSqlite, `elhelal-sqlite-before-sync-${getLocalDateISO()}.json`);
      }
      const backupObj = JSON.parse(exportBackup());
      const pairs: Array<[string, any[]]> = [
        ['accounts', backupObj.accounts],
        ['categories', backupObj.categories],
        ['expense_categories', backupObj.expenseCategories],
        ['products', backupObj.products],
        ['customers', backupObj.customers],
        ['suppliers', backupObj.suppliers],
        ['users', backupObj.users],
        ['commission_rules', backupObj.commissionRules],
        ['sales_invoices', backupObj.salesInvoices],
        ['purchase_invoices', backupObj.purchaseInvoices],
        ['maintenance_orders', backupObj.maintenanceOrders],
        ['transactions', backupObj.transactions],
        ['expenses', backupObj.expenses],
        ['fawry_transactions', backupObj.fawryTransactions],
        ['daily_closings', backupObj.dailyClosings],
        ['return_records', backupObj.returnRecords],
        ['pre_opening_entries', backupObj.preOpeningEntries],
        ['audit_logs', backupObj.auditLogs],
      ];
      for (const [col, list] of pairs) {
        if (Array.isArray(list) && list.length > 0) {
          await localApiClient.saveBatch(col, list);
        }
      }
      if (backupObj.shopSettings) {
        await localApiClient.saveItem('shop_settings', { ...backupObj.shopSettings, id: 'general' });
      }
      setSuccessMsg('تم حفظ نسخة متطابقة من بيانات Supabase داخل SQLite المحلي بنجاح.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر حفظ البيانات في SQLite المحلي');
    } finally {
      setIsSyncingSqlite(false);
    }
  };

  const handleLoadFromBrowserDirectly = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setMigrationResult(null);
    const legacy = extractLegacyBrowserBackup();
    if (!legacy) {
      setErrorMsg('لا توجد بيانات محفوظة حالياً في localStorage بهذا المتصفح.');
      return;
    }
    // Also download a safety JSON copy automatically before importing
    downloadBackupJson(legacy, `elhelal-browser-backup-${getLocalDateISO()}.json`);
    setParsedPayload(legacy);
    setFileName('بيانات المتصفح الحالية (تم تنزيل نسخة JSON احتياطية)');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setMigrationResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result || '{}'));
        setParsedPayload(json);
        setFileName(file.name);
      } catch {
        setErrorMsg('تعذر قراءة الملف — تأكد أنه ملف JSON صحيح مُصدَّر من النظام.');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleStartMigration = async () => {
    if (!parsedPayload) {
      setErrorMsg('يرجى اختيار ملف التصدير (JSON) أولاً.');
      return;
    }
    setIsMigrating(true);
    setErrorMsg(null);
    setProgressMsg('جاري بدء الهجرة الآمنة إلى Supabase...');
    try {
      const res = await supabaseDb.importFullBackupToSupabase(parsedPayload, (msg) => {
        setProgressMsg(msg);
      });
      setMigrationResult(res);
      if (res.success) {
        try {
          await refreshFromSupabase();
          setSuccessMsg('تم استيراد النسخة الاحتياطية ومزامنتها مع Supabase بنجاح.');
        } catch (refreshErr: any) {
          setErrorMsg(
            `تم رفع البيانات إلى Supabase بنجاح، لكن تعذر تحديث الواجهة تلقائياً: ${refreshErr?.message || 'أعد تحميل الصفحة'}`
          );
        }
      } else {
        setErrorMsg(res.error || 'لم تكتمل مطابقة جميع الجداول بعد الاستيراد — راجع الجدول أدناه.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ أثناء الترحيل');
    } finally {
      setIsMigrating(false);
      setProgressMsg('');
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 space-y-5 text-right shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">شاشة الهجرة إلى قاعدة بيانات Supabase</h2>
            <p className="text-xs text-slate-400">
              نقل النسخة الاحتياطية (JSON) إلى Supabase مرة واحدة مع مطابقة أعداد السجلات قبل وبعد
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Step 1: Export JSON Backup from Browser or Local SQLite */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <div className="text-xs font-black text-blue-400">1. تصدير أو سحب البيانات المحلية (SQLite / المتصفح)</div>
        <p className="text-[11px] text-slate-400">
          احتفظ بملف نسخة احتياطية كاملة على جهازك قبل أي استيراد أو مطابقة.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportBrowserJson}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-blue-400" />
            <span>تصدير نسخة كاملة (JSON)</span>
          </button>

          {localSqliteAvailable && (
            <>
              <button
                type="button"
                disabled={isSyncingSqlite}
                onClick={handleLoadFromSqliteDirectly}
                className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 text-amber-300 text-xs font-bold border border-amber-500/30 flex items-center gap-2 cursor-pointer"
              >
                <HardDrive className="w-4 h-4" />
                <span>سحب قاعدة SQLite المحلية للمطابقة</span>
              </button>

              <button
                type="button"
                disabled={isSyncingSqlite}
                onClick={handleMirrorSupabaseToSqlite}
                className="px-4 py-2.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 disabled:opacity-50 text-teal-300 text-xs font-bold border border-teal-500/30 flex items-center gap-2 cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>حفظ بيانات Supabase في SQLite المحلي</span>
              </button>
            </>
          )}

          {browserHasLegacy && (
            <button
              type="button"
              onClick={handleLoadFromBrowserDirectly}
              className="px-4 py-2.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold border border-indigo-500/30 flex items-center gap-2 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>سحب بيانات المتصفح الحالية + تنزيل نسخة</span>
            </button>
          )}
        </div>
      </div>

      {/* Step 2: Upload JSON File */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="text-xs font-black text-emerald-400">2. استيراد ملف التصدير (JSON) إلى Supabase</div>
        <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-900/60 text-xs text-slate-300 font-bold cursor-pointer transition">
          <Upload className="w-4 h-4 text-emerald-400" />
          <span>{fileName ? `الملف المحدد: ${fileName}` : 'اضغط لاختيار ملف النسخة الاحتياطية (.json)'}</span>
          <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
        </label>

        {previewCounts && !migrationResult && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-300">معاينة أعداد السجلات قبل الهجرة:</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {previewCounts.map((row) => (
                <div key={row.label} className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 text-[11px]">{row.label}</span>
                  <span className="font-mono font-black text-white">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={!parsedPayload || isMigrating}
          onClick={handleStartMigration}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-black flex items-center justify-center gap-2 cursor-pointer"
        >
          {isMigrating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{progressMsg || 'جاري الهجرة...'}</span>
            </>
          ) : (
            <>
              <Database className="w-4 h-4" />
              <span>استيراد إلى Supabase ومطابقة السجلات</span>
            </>
          )}
        </button>
      </div>

      {/* Step 3: Before vs After Verification Table */}
      {migrationResult && (
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black">
              {migrationResult.success ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-emerald-400">
                    تمت الهجرة بنجاح — أعداد السجلات متطابقة بالكامل ({migrationResult.totalBefore} ← {migrationResult.totalAfter})
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-5 h-5 text-amber-400" />
                  <span className="text-amber-400">تقرير مطابقة السجلات بعد الاستيراد</span>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-800 rounded-xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-900 text-slate-400 sticky top-0">
                <tr>
                  <th className="py-2 px-3">الجدول</th>
                  <th className="py-2 px-3 text-center">قبل الهجرة (JSON)</th>
                  <th className="py-2 px-3 text-center">بعد الهجرة (Supabase)</th>
                  <th className="py-2 px-3 text-center">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {migrationResult.rows.map((r) => (
                  <tr key={r.table} className="text-slate-200">
                    <td className="py-1.5 px-3 font-bold">{r.label}</td>
                    <td className="py-1.5 px-3 text-center font-mono">{r.beforeCount}</td>
                    <td className="py-1.5 px-3 text-center font-mono">{r.afterCount}</td>
                    <td className="py-1.5 px-3 text-center">
                      {r.matched ? (
                        <span className="text-emerald-400 font-bold">متطابق</span>
                      ) : (
                        <span className="text-rose-400 font-bold">غير متطابق</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer"
          >
            متابعة العمل على النظام
          </button>
        </div>
      )}
    </div>
  );
};
