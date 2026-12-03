import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Search,
  Moon,
  Sun,
  Bell,
  Database,
  Download,
  Users,
  Lock,
  LogOut,
  ChevronDown,
  Menu,
  Plus,
  Sparkles,
  Boxes,
  User as UserIcon,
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
  onToggleMobileMenu,
  onSelectTab,
  onOpenAI,
  onOpenQuickSale,
}) => {
  const {
    currentUser,
    exportBackup,
    setIsUsersModalOpen,
    logoutLocal,
    lockScreen,
    theme,
    toggleTheme,
    maintenanceOrders,
    products,
    isSupabaseMode,
    setIsSupabaseMigrationOpen,
    supabaseSyncStatus,
  } = useStore();

  const isDark = theme === 'dark';

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [headerToast, setHeaderToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const lowStockAlerts = products.filter((p) => !p.isArchived && p.stockQuantity <= p.minAlertStock).length;
  const activeRepairs = maintenanceOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;
  const unreadAlertsCount = (lowStockAlerts > 0 ? 1 : 0) + (activeRepairs > 0 ? 1 : 0) + 1;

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
    showToast('تم تصدير ملف النسخة الاحتياطية بنجاح');
  };

  const connectionLabel = isSupabaseMode
    ? supabaseSyncStatus === 'syncing'
      ? 'جاري المزامنة'
      : supabaseSyncStatus === 'error'
      ? 'تنبيه مزامنة'
      : 'سحابي متصل'
    : 'محلي متصل';

  const connectionDotClass = isSupabaseMode
    ? supabaseSyncStatus === 'syncing'
      ? 'bg-amber-400 animate-pulse'
      : supabaseSyncStatus === 'error'
      ? 'bg-rose-500'
      : 'bg-emerald-400'
    : 'bg-emerald-400';

  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 dark:bg-[#11131a]/95 border-b border-slate-200 dark:border-[#1e2330] backdrop-blur-md transition-colors duration-200">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3 w-full">
          {/* Right Side in RTL: Mobile Menu Toggle + Quick Search */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            {onToggleMobileMenu && (
              <button
                type="button"
                onClick={onToggleMobileMenu}
                className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-[#232838] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181c28] transition cursor-pointer shrink-0"
                title="فتح القائمة الجانبية"
                aria-label="القائمة الجانبية"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="flex items-center justify-between gap-3 w-full max-w-xs px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#171a24] border border-slate-200 dark:border-[#232838] text-slate-500 dark:text-slate-400 hover:border-amber-500/40 hover:text-slate-800 dark:hover:text-slate-200 text-xs transition-all cursor-pointer"
              title="البحث السريع في النظام (Ctrl + K)"
            >
              <div className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span className="truncate font-medium">ابحث في النظام...</span>
              </div>
              <kbd className="hidden sm:inline-block font-mono text-[10px] font-bold bg-white dark:bg-[#11131a] px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#282e40] text-slate-400">
                Ctrl+K
              </kbd>
            </button>
          </div>

          {/* Left Side in RTL: Gold CTA + Quick Pills + Status + Profile */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Primary Gold CTA: + فاتورة بيع */}
            <button
              type="button"
              onClick={() => onOpenQuickSale?.()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-l from-[#f2d06b] via-[#eab308] to-[#d99b1e] hover:brightness-105 text-[#111319] text-xs font-black shadow-md shadow-amber-500/15 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>فاتورة بيع</span>
            </button>

            {/* Quick Pill: البضاعة والتوريدات */}
            <button
              type="button"
              onClick={() => onSelectTab?.('purchases')}
              className="hidden xl:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#171a24] hover:bg-slate-200/70 dark:hover:bg-[#1e2330] border border-slate-200 dark:border-[#242938] text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <Boxes className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>البضاعة والتوريدات</span>
            </button>

            {/* Quick Pill: المساعد الذكي */}
            <button
              type="button"
              onClick={() => (onOpenAI ? onOpenAI() : onSelectTab?.('ai_tools'))}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#171a24] hover:bg-slate-200/70 dark:hover:bg-[#1e2330] border border-slate-200 dark:border-[#242938] text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>المساعد الذكي</span>
            </button>

            {/* Connection Status Pill */}
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#171a24] border border-slate-200 dark:border-[#242938] text-[11px] font-bold text-slate-600 dark:text-slate-300"
              title={isSupabaseMode ? 'متصل بقاعدة بيانات Supabase' : 'قاعدة بيانات SQLite المحلية'}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${connectionDotClass}`} />
              <span>{connectionLabel}</span>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-[#242938] bg-slate-100 hover:bg-slate-200/70 dark:bg-[#171a24] dark:hover:bg-[#1e2330] text-slate-600 dark:text-amber-400 transition cursor-pointer"
              title={isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي'}
              aria-label="تبديل مظهر النظام"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotificationsMenu(!showNotificationsMenu);
                  setShowUserMenu(false);
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-[#242938] bg-slate-100 hover:bg-slate-200/70 dark:bg-[#171a24] dark:hover:bg-[#1e2330] text-slate-600 dark:text-slate-300 transition cursor-pointer relative"
                title="التنبيهات والإشعارات"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-[#111319] text-[10px] font-black flex items-center justify-center font-mono">
                  {unreadAlertsCount}
                </span>
              </button>

              {showNotificationsMenu && (
                <div className="absolute left-0 mt-2 w-80 bg-white dark:bg-[#141720] border border-slate-200 dark:border-[#242938] rounded-2xl shadow-2xl p-3 z-50 text-right text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#202532] mb-2">
                    <span className="font-bold text-slate-900 dark:text-white">التنبيهات الحديثة</span>
                    <span className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold">
                      {unreadAlertsCount} تنبيهات
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#1a1e29] border border-slate-100 dark:border-[#242938]">
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">نواقص المخزون</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        يوجد {lowStockAlerts} أصناف قاربت على النفاد وتحتاج لإعادة طلب.
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#1a1e29] border border-slate-100 dark:border-[#242938]">
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">أجهزة الصيانة</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        يوجد {activeRepairs} أجهزة صيانة قيد المتابعة بالورشة.
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#1a1e29] border border-slate-100 dark:border-[#242938]">
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">حالة قاعدة البيانات</div>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
                        {isSupabaseMode
                          ? 'متصلة بقاعدة بيانات Supabase المشتركة.'
                          : 'قاعدة بيانات SQLite محلية مؤمنة بنسبة 100%.'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(!showUserMenu);
                  setShowNotificationsMenu(false);
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#171a24] hover:bg-slate-200/70 dark:hover:bg-[#1e2330] border border-slate-200 dark:border-[#242938] transition cursor-pointer group"
                title={`المستخدم الحالي: ${currentUser?.name || 'محمود هلال'}`}
              >
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <UserIcon className="w-3.5 h-3.5" />
                </div>

                <div className="hidden sm:flex flex-col text-right leading-tight">
                  <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                    {currentUser?.name || 'محمود هلال'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                    {currentUser?.role === 'admin' ? 'صاحب المحل (المدير)' : 'موظف / كاشير'}
                  </span>
                </div>

                <ChevronDown className="hidden sm:inline w-3.5 h-3.5 text-slate-400" />
              </button>

              {showUserMenu && (
                <div className="absolute left-0 mt-2 w-64 bg-white dark:bg-[#141720] border border-slate-200 dark:border-[#242938] rounded-2xl shadow-2xl p-2 z-50 text-right text-xs">
                  <div className="px-3 py-2.5 border-b border-slate-100 dark:border-[#202532] mb-1">
                    <div className="font-black text-sm text-slate-900 dark:text-white">
                      {currentUser?.name || 'محمود هلال'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
                      {currentUser?.email || currentUser?.phone || 'admin@alhelal.com'}
                    </div>
                  </div>

                  {currentUser?.role === 'admin' && (
                    <button
                      onClick={() => {
                        setIsUsersModalOpen(true);
                        setShowUserMenu(false);
                      }}
                      className="w-full flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1c212e] p-2.5 rounded-xl transition cursor-pointer"
                    >
                      <span>إدارة المستخدمين والصلاحيات</span>
                      <Users className="w-4 h-4 text-amber-500" />
                    </button>
                  )}

                  <button
                    onClick={() => {
                      handleExport();
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1c212e] p-2.5 rounded-xl transition cursor-pointer font-bold"
                  >
                    <span>تصدير نسخة كاملة (JSON)</span>
                    <Download className="w-4 h-4 text-amber-500" />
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
                      <Lock className="w-4 h-4 text-amber-500" />
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-100 dark:border-[#202532]" />

                  <button
                    onClick={() => {
                      logoutLocal();
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-2.5 rounded-xl transition cursor-pointer font-bold"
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
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold ${
            headerToast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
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
