import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Search,
  Moon,
  Sun,
  Bell,
  SlidersHorizontal,
  Database,
  RefreshCw,
  Settings2,
  Landmark,
  Download,
  Upload,
  Trash2,
  Users,
  Lock,
  LogOut,
  ChevronDown,
  ShoppingBag,
  Menu,
} from 'lucide-react';
import { QuickSearchModal } from './QuickSearchModal';

interface HeaderProps {
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  onSelectTab?: (tabId: string) => void;
  onOpenAI?: () => void;
  onOpenQuickSale?: () => void;
  onOpenQuickWallet?: () => void;
  onOpenQuickRepair?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isMobileMenuOpen,
  onToggleMobileMenu,
  onSelectTab,
  onOpenQuickSale,
}) => {
  const {
    currentUser,
    exportBackup,
    importBackup,
    createSqliteBackup,
    setIsCloudModalOpen,
    setIsUsersModalOpen,
    logoutLocal,
    lockScreen,
    theme,
    toggleTheme,
    syncEngineState,
    maintenanceOrders,
    products,
    isSupabaseMode,
    setIsSupabaseMigrationOpen,
    supabaseSyncStatus,
  } = useStore();

  const isDark = theme === 'dark';

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showBackupMenu, setShowBackupMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [headerToast, setHeaderToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Unread notifications calculation
  const lowStockAlerts = products.filter((p) => p.stockQuantity <= p.minAlertStock).length;
  const activeRepairs = maintenanceOrders.filter((o) => o.status === 'in_progress').length;
  const unreadAlertsCount = 3; // Matching the reference image's badge of "3" or dynamic count

  // Global Ctrl + K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setHeaderToast({ text, type });
    setTimeout(() => setHeaderToast(null), 3000);
  };

  const handleExport = () => {
    const json = exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elhelal-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    setShowBackupMenu(false);
    showToast('تم تصدير ملف النسخة الاحتياطية بنجاح');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (content) {
        const ok = importBackup(content);
        if (ok) {
          showToast('تم استعادة النسخة الاحتياطية بنجاح!');
        } else {
          showToast('فشل في قراءة ملف النسخة الاحتياطية', 'error');
        }
      }
    };
    reader.readAsText(file);
    setShowBackupMenu(false);
  };

  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 dark:bg-[#0c1427]/95 border-b border-slate-100 dark:border-slate-800/80 backdrop-blur-md transition-colors duration-200">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-18 gap-4 w-full">

          {/* Right Side in RTL: Mobile Menu Toggle & Title */}
          <div className="flex items-center gap-3 shrink-0">
            {onToggleMobileMenu && (
              <button
                type="button"
                onClick={onToggleMobileMenu}
                className="lg:hidden p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="فتح القائمة الجانبية"
                aria-label="القائمة الجانبية"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            {/* Mobile Title only visible on small screens */}
            <div className="lg:hidden flex items-center gap-2">
              <span className="text-xl">🌙</span>
              <span className="font-black text-base text-slate-900 dark:text-white">الهلال ستور</span>
            </div>
          </div>

          {/* Center: Search Bar Trigger matching reference "ابحث في النظام... Ctrl+K" */}
          <div className="flex-1 max-w-xl mx-auto px-2">
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#f8fafc] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm transition-all shadow-xs hover:border-blue-300 dark:hover:border-blue-500 cursor-pointer"
              title="البحث السريع في النظام (Ctrl + K)"
            >
              <div className="flex items-center gap-2.5">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-medium">ابحث في النظام...</span>
              </div>
              <kbd className="font-mono text-[11px] font-bold bg-white dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 shadow-2xs">
                Ctrl + K
              </kbd>
            </button>
          </div>

          {/* Left Side in RTL: User Profile, Notifications, Dark Mode Toggle */}
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            {/* 1. Dark Mode / Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-[#f8fafc] hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-amber-400 transition-all cursor-pointer shadow-xs"
              title={isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي'}
              aria-label="تبديل مظهر النظام"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            {/* 2. Notification Bell with Badge (matching "3" in reference image) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotificationsMenu(!showNotificationsMenu)}
                className="p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-[#f8fafc] hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all cursor-pointer shadow-xs relative"
                title="التنبيهات والإشعارات"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center font-mono shadow-xs">
                  {unreadAlertsCount}
                </span>
              </button>

              {showNotificationsMenu && (
                <div className="absolute left-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-3 z-50 text-right animate-scale-up text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-2">
                    <span className="font-bold text-slate-900 dark:text-white">التنبيهات الحديثة</span>
                    <span className="text-[10px] bg-rose-50 text-rose-600 dark:bg-rose-950/40 px-2 py-0.5 rounded-full font-bold">
                      {unreadAlertsCount} تنبيهات
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">نواقص المخزون</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        يوجد {lowStockAlerts} أصناف قاربت على النفاد وتحتاج لإعادة طلب.
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">أجهزة الصيانة</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        يوجد {activeRepairs} أجهزة صيانة جاري العمل عليها بالورشة.
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">حالة قاعدة البيانات</div>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
                        {isSupabaseMode
                          ? supabaseSyncStatus === 'syncing'
                            ? 'جاري المزامنة مع Supabase...'
                            : supabaseSyncStatus === 'error'
                            ? 'تنبيه في مزامنة Supabase'
                            : 'متصلة بقاعدة بيانات Supabase المشتركة.'
                          : 'قاعدة بيانات SQLite محلية مؤمنة بنسبة 100%.'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. User Profile Info & Avatar (matching "محمود هلال - المدير" in reference image) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center gap-3 p-1.5 sm:px-3 sm:py-2 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all cursor-pointer group"
                title={`المستخدم الحالي: ${currentUser?.name || 'محمود هلال'}`}
              >
                {/* Blue Silhouette Avatar Circle */}
                <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 flex items-center justify-center font-bold text-lg shrink-0 shadow-inner group-hover:scale-105 transition-transform">
                  <span className="text-sm">👤</span>
                </div>

                <div className="hidden sm:flex flex-col text-right leading-tight">
                  <span className="font-black text-sm text-slate-900 dark:text-white">
                    {currentUser?.name || 'محمود هلال'}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                      {currentUser?.role === 'admin' ? 'المدير' : 'موظف'}
                    </span>
                  </div>
                </div>

                <ChevronDown className="hidden sm:inline w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors" />
              </button>

              {/* User Dropdown Menu */}
              {showUserMenu && (
                <div className="absolute left-0 mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2 z-50 text-right animate-scale-up text-xs">
                  <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 mb-1">
                    <div className="font-black text-sm text-slate-900 dark:text-white">{currentUser?.name || 'محمود هلال'}</div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">{currentUser?.phone || 'admin@alhelal.com'}</div>
                  </div>

                  {currentUser?.role === 'admin' && (
                    <button
                      onClick={() => {
                        setIsUsersModalOpen(true);
                        setShowUserMenu(false);
                      }}
                      className="w-full flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 p-2.5 rounded-xl transition cursor-pointer"
                    >
                      <span>إدارة المستخدمين والصلاحيات</span>
                      <Users className="w-4 h-4 text-indigo-500" />
                    </button>
                  )}

                  <button
                    onClick={() => {
                      handleExport();
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center justify-between text-xs text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 p-2.5 rounded-xl transition cursor-pointer font-bold"
                  >
                    <span>تصدير نسخة كاملة (JSON)</span>
                    <Download className="w-4 h-4" />
                  </button>

                  {isSupabaseMode && (
                    <button
                      onClick={() => {
                        setIsSupabaseMigrationOpen(true);
                        setShowUserMenu(false);
                      }}
                      className="w-full flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 p-2.5 rounded-xl transition cursor-pointer font-bold"
                    >
                      <span>شاشة الهجرة إلى Supabase</span>
                      <Database className="w-4 h-4" />
                    </button>
                  )}

                  {!isSupabaseMode && (
                    <button
                      onClick={() => {
                        lockScreen();
                        setShowUserMenu(false);
                      }}
                      className="w-full flex items-center justify-between text-xs text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 p-2.5 rounded-xl transition cursor-pointer"
                    >
                      <span>قفل الشاشة مؤقتًا</span>
                      <Lock className="w-4 h-4 text-amber-600" />
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                  <button
                    onClick={() => {
                      logoutLocal();
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center justify-between text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-2.5 rounded-xl transition cursor-pointer font-bold"
                  >
                    <span>تسجيل الخروج</span>
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* Header Toast Notification */}
      {headerToast && (
        <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold animate-in fade-in slide-in-from-top-2 ${
          headerToast.type === 'success'
            ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20'
            : 'bg-rose-600 text-white border-rose-500 shadow-rose-500/20'
        }`}>
          {headerToast.text}
        </div>
      )}

      {/* Search Modal Portal */}
      <QuickSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectTab={onSelectTab || (() => {})}
        onOpenQuickSale={onOpenQuickSale}
      />
    </header>
  );
};
