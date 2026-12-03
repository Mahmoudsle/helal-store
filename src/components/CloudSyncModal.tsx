import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Cloud,
  CheckCircle2,
  AlertCircle,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Database,
  Smartphone,
  Laptop,
  Download,
  FolderArchive,
  RotateCcw,
  Clock,
  HardDrive,
  X,
  ListOrdered,
  FileText,
  AlertTriangle,
  Play,
  Trash2,
  CreditCard,
  Wifi,
  WifiOff,
  Server,
  KeyRound,
  ExternalLink,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { localApiClient } from '../services/localApiClient';
import { fawryIntegrationService, FawryConfigStatus, FawryIncomingTransaction } from '../services/fawryIntegrationService';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({ isOpen, onClose }) => {
  const {
    firebaseAuthUser,
    isCloudSyncActive,
    loginWithGoogle,
    logoutFirebase,
    syncEngineState,
    triggerManualSync,
    retryFailedSync,
    clearSyncedQueue,
    createCloudBackupSnapshot,
    listSqliteBackups,
    createSqliteBackup,
    restoreSqliteBackup,
    theme,
  } = useStore();

  const isDark = theme === 'dark';

  const [activeTab, setActiveTab] = useState<'overview' | 'queue' | 'logs' | 'backups' | 'fawry'>('overview');
  const [backupsList, setBackupsList] = useState<any[]>([]);
  const [cloudBackupsList, setCloudBackupsList] = useState<any[]>([]);
  const [queueItems, setQueueItems] = useState<any[]>([]);
  const [syncLogs, setSyncLogs] = useState<any[]>([]);
  const [fawryStatus, setFawryStatus] = useState<FawryConfigStatus | null>(null);
  const [fawryTransactions, setFawryTransactions] = useState<FawryIncomingTransaction[]>([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [selectedBackupForRestore, setSelectedBackupForRestore] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showMsg = (text: string, type: 'success' | 'error' = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const loadData = async () => {
    try {
      const [localBks, cloudBks, qData, logs, fStatus, fTx] = await Promise.all([
        listSqliteBackups(),
        localApiClient.getCloudBackups(),
        localApiClient.getSyncQueue('all'),
        localApiClient.getSyncLogs(60),
        fawryIntegrationService.getConfigStatus(),
        fawryIntegrationService.getIncomingTransactions(30),
      ]);

      setBackupsList(localBks || []);
      setCloudBackupsList(cloudBks || []);
      setQueueItems(qData.items || []);
      setSyncLogs(logs || []);
      setFawryStatus(fStatus);
      setFawryTransactions(fTx || []);
    } catch (e) {
      console.warn('[SyncModal] Data fetch notice:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleManualSyncNow = async () => {
    try {
      setIsSyncing(true);
      const success = await triggerManualSync();
      await loadData();
      if (success) {
        showMsg('تمت المزامنة التلقائية بنجاح لجميع العمليات المعلقة ✓');
      } else {
        showMsg('اكتملت المزامنة مع وجود بعض العمليات المتعثرة، يرجى مراجعة الطابور', 'error');
      }
    } catch {
      showMsg('تعثرت عملية المزامنة السحابية', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRetryFailed = async () => {
    try {
      setIsSyncing(true);
      await retryFailedSync();
      await loadData();
      showMsg('تمت إعادة إدراج العمليات المتعثرة في طابور المزامنة');
    } catch {
      showMsg('فشل إعادة إدراج العمليات المتعثرة', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearSynced = async () => {
    try {
      await clearSyncedQueue();
      await loadData();
      showMsg('تم تفريغ العمليات المكتملة بنجاح من طابور المزامنة');
    } catch {
      showMsg('فشل تفريغ الطابور', 'error');
    }
  };

  const handleCreateLocalBackup = async () => {
    try {
      setIsBackingUp(true);
      await createSqliteBackup('manual');
      await loadData();
      showMsg('تم إنشاء نسخة احتياطية محلية (SQLite + JSON) بنجاح');
    } catch {
      showMsg('فشل في إنشاء النسخة الاحتياطية', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleCreateCloudBackup = async () => {
    try {
      setIsBackingUp(true);
      await createCloudBackupSnapshot({ type: 'manual_cloud_snapshot' });
      await loadData();
      showMsg('تم إنشاء وحفظ نسخة احتياطية سحابية كاملة بنجاح ✓');
    } catch (e: any) {
      showMsg(e?.message || 'فشل إنشاء النسخة الاحتياطية السحابية', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleConfirmRestore = async (filename: string) => {
    try {
      setIsRestoring(true);
      const ok = await restoreSqliteBackup(filename);
      if (ok) {
        showMsg('تمت استعادة قاعدة البيانات بنجاح من النسخة الاحتياطية!');
        setSelectedBackupForRestore(null);
        await loadData();
      } else {
        showMsg('فشل في استعادة النسخة الاحتياطية', 'error');
      }
    } catch (err: any) {
      showMsg(err?.message || 'حدث خطأ أثناء استعادة النسخة الاحتياطية', 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const getStatusBadge = () => {
    switch (syncEngineState?.status) {
      case 'syncing':
        return {
          icon: <RefreshCw className="w-4 h-4 text-amber-500 animate-spin" />,
          title: 'جاري المزامنة التلقائية...',
          desc: 'يتم الآن رفع وتحديث العمليات المعلقة مع السحابة',
          badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
        };
      case 'offline':
        return {
          icon: <WifiOff className="w-4 h-4 text-slate-500" />,
          title: 'النظام يعمل أوفلاين (غير متصل)',
          desc: 'البيانات تُحفظ بالكامل في SQLite وستتم المزامنة تلقائياً فور عودة الإنترنت',
          badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
        };
      case 'error':
        return {
          icon: <AlertCircle className="w-4 h-4 text-rose-500" />,
          title: 'يوجد خطأ في المزامنة',
          desc: syncEngineState?.lastError || 'تعثرت بعض العمليات في الطابور، انقر لإعادة المحاولة',
          badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        };
      case 'synced':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-500" />,
          title: 'تمت المزامنة بالكامل',
          desc: 'كافة البيانات المحلية متطابقة ومحفوظة سحابياً بنسبة 100%',
          badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        };
      case 'online':
      default:
        return {
          icon: <Wifi className="w-4 h-4 text-teal-500" />,
          title: 'متصل بالإنترنت',
          desc: 'الاتصال مستقر ومحرك المزامنة جاهز لاستقبال وإرسال أي تغييرات فوراً',
          badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
        };
    }
  };

  const statusBadge = getStatusBadge();

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div
        className={`${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        } border rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right`}
      >
        {/* Header */}
        <div
          className={`p-4 sm:p-5 border-b ${
            isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'
          } flex items-center justify-between`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                  مركز المزامنة السحابية وبوابة فوري (Auto Sync)
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border flex items-center gap-1.5 ${statusBadge.badgeClass}`}
                >
                  {statusBadge.icon}
                  <span>{statusBadge.title}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                نظام Offline-First مع قاعدة بيانات SQLite ومزامنة سحابية تلقائية وتكامل فوري
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`w-9 h-9 rounded-full ${
              isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-400' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            } flex items-center justify-center transition cursor-pointer`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div
            className={`p-3 text-xs font-bold border-b flex items-center justify-between animate-fade-in ${
              statusMessage.type === 'error'
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {statusMessage.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button type="button" onClick={() => setStatusMessage(null)} className="px-2 font-bold cursor-pointer">
              ✕
            </button>
          </div>
        )}

        {/* Tab Navigation */}
        <div
          className={`px-4 sm:px-6 pt-3 flex gap-2 border-b ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-100/50'
          } overflow-x-auto`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`pb-3 px-3 text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Cloud className="w-4 h-4" />
            <span>نظرة عامة والمزامنة</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`pb-3 px-3 text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'queue'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ListOrdered className="w-4 h-4" />
            <span>طابور العمليات (Sync Queue)</span>
            {syncEngineState?.pendingCount > 0 && (
              <span className="px-2 py-0.2 rounded-full text-xs font-mono bg-amber-500 text-white font-black animate-pulse">
                {syncEngineState.pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`pb-3 px-3 text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'logs'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>سجل المزامنة والتدقيق</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('backups')}
            className={`pb-3 px-3 text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'backups'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>النسخ الاحتياطي (محلي وسحابي)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fawry')}
            className={`pb-3 px-3 text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'fawry'
                ? 'border-amber-600 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4 text-amber-500" />
            <span>بوابة فوري (Fawry Layer)</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-sm">
          {/* TAB 1: OVERVIEW & AUTO SYNC */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Quick Status Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div
                  className={`p-4 rounded-2xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-slate-400 text-xs font-bold mb-1">
                    <span>حالة الاتصال</span>
                    {syncEngineState?.isOnline ? (
                      <Wifi className="w-4 h-4 text-teal-500" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-rose-500" />
                    )}
                  </div>
                  <div className="text-lg font-black">{syncEngineState?.isOnline ? 'متصل بالإنترنت' : 'غير متصل (Offline)'}</div>
                  <div className="text-xs text-slate-400 mt-1">تزامن تلقائي فور عودة النت</div>
                </div>

                <div
                  className={`p-4 rounded-2xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-slate-400 text-xs font-bold mb-1">
                    <span>العمليات المعلقة</span>
                    <Clock className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-2xl font-black font-mono text-amber-500">
                    {syncEngineState?.pendingCount || 0}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">بانتظار التأكيد السحابي</div>
                </div>

                <div
                  className={`p-4 rounded-2xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-slate-400 text-xs font-bold mb-1">
                    <span>العمليات المكتملة</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-black font-mono text-emerald-500">
                    {syncEngineState?.syncedCount || 0}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">تمت مزامنتها بنجاح</div>
                </div>

                <div
                  className={`p-4 rounded-2xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-slate-400 text-xs font-bold mb-1">
                    <span>آخر مزامنة ناجحة</span>
                    <RefreshCw className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="text-sm font-bold font-mono">
                    {syncEngineState?.lastSyncTime
                      ? new Date(syncEngineState.lastSyncTime).toLocaleTimeString('ar-EG', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })
                      : 'لم تتم مزامنة بعد'}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">تحديث دائم تلقائي</div>
                </div>
              </div>

              {/* Action Controls */}
              <div
                className={`p-5 rounded-3xl border ${
                  isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                } flex flex-col sm:flex-row items-center justify-between gap-4`}
              >
                <div>
                  <h3 className="font-bold text-base mb-1">المزامنة التلقائية واليدوية</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    يقوم النظام بالمزامنة في الخلفية دون أي تدخل يدوي. يمكنك أيضاً بدء المزامنة يدوياً في أي وقت.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleManualSyncNow}
                    disabled={isSyncing}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'جاري المزامنة...' : 'مزامنة السحابة الآن'}</span>
                  </button>

                  {syncEngineState?.failedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleRetryFailed}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>إعادة محاولة المتعثرة ({syncEngineState.failedCount})</span>
                    </button>
                  )}

                  {syncEngineState?.syncedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSynced}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border ${
                        isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      } font-semibold transition cursor-pointer`}
                      title="تنظيف السجلات المكتملة من الطابور المحلي"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>تفريغ المكتمل</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Cloud Account & Owner Authentication */}
              <div
                className={`p-5 rounded-3xl border ${
                  isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                } flex flex-col sm:flex-row items-center justify-between gap-4`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base">
                      {firebaseAuthUser ? `حساب المالك متصل: ${firebaseAuthUser.email}` : 'الحساب السحابي غير مسجل'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {firebaseAuthUser
                        ? 'مفعل المزامنة مع السحابة المركزية والتخزين المحلي المزدوج في SQLite'
                        : 'يمكنك تسجيل الدخول بحساب Google لربط النسخ السحابي مع Firebase'}
                    </p>
                  </div>
                </div>

                <div>
                  {firebaseAuthUser ? (
                    <button
                      type="button"
                      onClick={logoutFirebase}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl border ${
                        isDark ? 'border-rose-900/50 text-rose-400 hover:bg-rose-950/40' : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                      } font-bold transition cursor-pointer`}
                    >
                      <LogOut className="w-4 h-4" />
                      <span>تسجيل الخروج السحابي</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={loginWithGoogle}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <LogIn className="w-4 h-4 text-emerald-400" />
                      <span>تسجيل الدخول بواسطة Google</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SYNC QUEUE */}
          {activeTab === 'queue' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base">طابور العمليات المعلقة (Sync Queue)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    العمليات التي يتم إنشاؤها أوفلاين تُسجل هنا أولاً بمعرف UUID فريد لمنع التكرار تماماً
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadData}
                    className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 hover:text-slate-900 dark:text-slate-400 cursor-pointer"
                    title="تحديث القائمة"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {queueItems.length === 0 ? (
                <div
                  className={`p-10 text-center rounded-2xl border ${
                    isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                  <p className="font-bold text-base">طابور المزامنة فارغ تماماً</p>
                  <p className="text-xs text-slate-500 mt-1">كافة الفواتير والمعاملات المحلية متطابقة مع السحابة</p>
                </div>
              ) : (
                <div
                  className={`rounded-2xl border ${
                    isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
                  } overflow-x-auto`}
                >
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className={`${isDark ? 'bg-slate-800/60' : 'bg-slate-100/70'} text-xs font-bold text-slate-500`}>
                        <th className="p-3">معرف العملية (UUID)</th>
                        <th className="p-3">الجدول / المجموعة</th>
                        <th className="p-3">نوع الإجراء</th>
                        <th className="p-3">الحالة</th>
                        <th className="p-3">المحاولات</th>
                        <th className="p-3">تاريخ الإنشاء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                      {queueItems.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-3 font-mono font-bold text-[11px] text-indigo-600 dark:text-indigo-400">
                            {item.id}
                          </td>
                          <td className="p-3 font-semibold">{item.collection}</td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.action === 'insert'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : item.action === 'update'
                                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {item.action === 'insert' ? 'إضافة' : item.action === 'update' ? 'تعديل' : 'حذف'}
                            </span>
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.status === 'synced'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : item.status === 'failed'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {item.status === 'synced' ? 'تمت المزامنة' : item.status === 'failed' ? 'متعثر' : 'معلق'}
                            </span>
                            {item.last_error && (
                              <span className="block text-[10px] text-rose-500 mt-0.5 truncate max-w-xs" title={item.last_error}>
                                {item.last_error}
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-mono font-bold">{item.attempts}</td>
                          <td className="p-3 font-mono text-[11px] text-slate-400">
                            {new Date(item.created_at).toLocaleTimeString('ar-EG')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SYNC LOGS & AUDIT */}
          {activeTab === 'logs' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base">سجل أحداث المزامنة والتدقيق (Sync Audit Trail)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    تسجيل حي ودائم لكل محاولات المزامنة والاتصال وفك التعارض
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadData}
                  className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 hover:text-slate-900 cursor-pointer"
                  title="تحديث السجل"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              {syncLogs.length === 0 ? (
                <div
                  className={`p-10 text-center rounded-2xl border ${
                    isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <p className="text-slate-500 font-bold">لا توجد سجلات مزامنة مسجلة بعد</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {syncLogs.map((log) => (
                    <div
                      key={log.id}
                      className={`p-3 rounded-2xl border flex items-start justify-between gap-3 ${
                        isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                            log.status === 'success'
                              ? 'bg-emerald-500'
                              : log.status === 'error'
                              ? 'bg-rose-500'
                              : 'bg-indigo-500'
                          }`}
                        />
                        <div>
                          <p className="font-bold text-xs sm:text-sm">{log.message}</p>
                          {log.details && (
                            <p className="text-xs text-slate-400 font-mono mt-0.5 break-all">{log.details}</p>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {new Date(log.timestamp).toLocaleTimeString('ar-EG')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BACKUPS (LOCAL & CLOUD) */}
          {activeTab === 'backups' && (
            <div className="space-y-6">
              {/* Actions Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-base">النسخ الاحتياطي (محلي وسحابي)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    إنشاء لقطة كاملة لقاعدة بيانات SQLite وملفات JSON واستعادتها بأمان تام
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateLocalBackup}
                    disabled={isBackingUp}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Database className="w-4 h-4 text-emerald-400" />
                    <span>نسخة محلية (SQLite)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCreateCloudBackup}
                    disabled={isBackingUp || !syncEngineState?.isOnline}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer shadow-xs disabled:opacity-50"
                    title={!syncEngineState?.isOnline ? 'يتطلب اتصالاً بالإنترنت' : ''}
                  >
                    <Cloud className="w-4 h-4" />
                    <span>نسخة سحابية (Cloud Snapshot)</span>
                  </button>
                </div>
              </div>

              {/* Backups List */}
              <div className="space-y-3">
                <h4 className="font-bold text-xs text-slate-400 uppercase tracking-wider">
                  سجل النسخ الاحتياطية المتوفرة على القرص المحلي والسحابة ({backupsList.length + cloudBackupsList.length})
                </h4>

                {backupsList.length === 0 && cloudBackupsList.length === 0 ? (
                  <div className="p-8 text-center border rounded-2xl text-slate-500 text-xs">
                    لم يتم العثور على ملفات نسخ احتياطي سابقة
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl border ${
                      isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
                    } overflow-hidden divide-y divide-slate-200 dark:divide-slate-800`}
                  >
                    {backupsList.map((bk) => (
                      <div key={bk.name} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600">
                            {bk.type === 'sqlite' ? <Database className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                          </div>
                          <div>
                            <div className="font-mono font-bold text-slate-800 dark:text-slate-200">{bk.name}</div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                              <span>الحجم: {Math.round((bk.sizeBytes / 1024) * 10) / 10} KB</span>
                              <span>•</span>
                              <span>{new Date(bk.createdAt).toLocaleString('ar-EG')}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <a
                            href={`/api/backups/download/${encodeURIComponent(bk.name)}`}
                            download
                            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 hover:text-slate-900 dark:text-slate-400"
                            title="تنزيل الملف"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>

                          <button
                            type="button"
                            onClick={() => setSelectedBackupForRestore(bk.name)}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-bold text-xs cursor-pointer hover:bg-rose-500/25"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>استعادة</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Restore Confirmation Dialog */}
              {selectedBackupForRestore && (
                <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs">
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                    <span>
                      هل أنت متأكد من استعادة قاعدة البيانات من الملف <strong>{selectedBackupForRestore}</strong>؟ سيتم
                      أخذ لقطة أمان احتياطية تلقائياً قبل الاستعادة.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleConfirmRestore(selectedBackupForRestore)}
                      disabled={isRestoring}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
                    >
                      {isRestoring ? 'جاري الاستعادة...' : 'تأكيد الاستعادة'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBackupForRestore(null)}
                      className="px-3 py-1.5 rounded-xl border border-slate-400 text-slate-600 text-xs cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: FAWRY INTEGRATION LAYER */}
          {activeTab === 'fawry' && (
            <div className="space-y-6">
              {/* Fawry Architecture Info Card */}
              <div
                className={`p-5 rounded-3xl border ${
                  isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                } space-y-4`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
                      <CreditCard className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base">طبقة تكامل فوري الرسمية (Fawry Official Gateway)</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        طبقة مستقلة مجهزة لاستقبال المعاملات عبر Webhook أو API الرسمي مع حفظها محلياً أولاً
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      fawryStatus?.status === 'configured'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {fawryStatus?.status === 'configured' ? 'بيانات الاعتماد مفعلة' : 'جاهز للربط الرسمي فور استلام الوثائق'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div
                    className={`p-3 rounded-xl border ${
                      isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <span className="text-slate-400 block mb-1">مسار استقبال الـ Webhook:</span>
                    <span className="font-mono font-bold text-indigo-500">/api/fawry/webhook</span>
                  </div>

                  <div
                    className={`p-3 rounded-xl border ${
                      isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <span className="text-slate-400 block mb-1">تأمين المفاتيح السرية:</span>
                    <span className="font-bold text-emerald-600 flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>محفوظة على السيرفر في .env</span>
                    </span>
                  </div>

                  <div
                    className={`p-3 rounded-xl border ${
                      isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <span className="text-slate-400 block mb-1">حظر التكرار (Idempotency):</span>
                    <span className="font-bold text-teal-600">مفعل برقم مرجعي فريد في SQLite</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-700 dark:text-indigo-300 space-y-1">
                  <p className="font-bold">✓ القواعد الصارمة المطبقة في طبقة فوري:</p>
                  <p>1. تخزين المعاملات الواردة محلياً في SQLite أولاً قبل أي شيء.</p>
                  <p>2. التحقق من نجاح المعاملة (Status: SUCCESS/PAID) قبل تسجيل أي قيد مالي في الخزائن والمحافظ.</p>
                  <p>3. منع التكرار تماماً باستخدام الرقم المرجعي الفريد (Unique Reference No).</p>
                  <p>4. مزامنة المعاملات للسحابة تلقائياً فور توفر الاتصال بالإنترنت.</p>
                </div>
              </div>

              {/* Incoming Fawry Transactions Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm">
                    المعاملات الواردة من فوري المسجلة محلياً في SQLite ({fawryTransactions.length})
                  </h4>
                  <button
                    type="button"
                    onClick={loadData}
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500"
                    title="تحديث"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {fawryTransactions.length === 0 ? (
                  <div className="p-8 text-center border rounded-2xl text-slate-500 text-xs">
                    لم يتم تسجيل معاملات فوري خارجية حتى الآن. الطبقة جاهزة لاستقبال المعاملات على الرابط المخصص.
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl border ${
                      isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
                    } overflow-x-auto`}
                  >
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className={`${isDark ? 'bg-slate-800/60' : 'bg-slate-100/70'} text-slate-500 font-bold`}>
                          <th className="p-3">الرقم المرجعي (Reference No)</th>
                          <th className="p-3">المبلغ</th>
                          <th className="p-3">حالة فوري</th>
                          <th className="p-3">التحقق المحاسبي</th>
                          <th className="p-3">تاريخ الاستلام</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {fawryTransactions.map((tx) => (
                          <tr key={tx.reference_no} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="p-3 font-mono font-bold text-amber-600 dark:text-amber-400">
                              {tx.reference_no}
                            </td>
                            <td className="p-3 font-mono font-bold">{tx.amount} ج.م</td>
                            <td className="p-3 font-semibold">{tx.status}</td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  tx.verified === 1
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {tx.verified === 1 ? 'معتمد وناجح ✓' : 'غير معتمد / معلق'}
                              </span>
                            </td>
                            <td className="p-3 font-mono text-slate-400">
                              {new Date(tx.created_at).toLocaleString('ar-EG')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
};
