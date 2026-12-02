import React, { useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { POSView } from './components/POSView';
import { WalletsView } from './components/WalletsView';
import { FawryView } from './components/FawryView';
import { MaintenanceView } from './components/MaintenanceView';
import { InventoryView } from './components/InventoryView';
import { PurchasesView } from './components/PurchasesView';
import { CustomersView } from './components/CustomersView';
import { AccountsView } from './components/AccountsView';
import { ExpensesView } from './components/ExpensesView';
import { DailyClosingView } from './components/DailyClosingView';
import { CommissionRulesView } from './components/CommissionRulesView';
import { ReportsView } from './components/ReportsView';
import { AIToolsView } from './components/AIToolsView';
import { AuditLogView } from './components/AuditLogView';
import { SettingsView } from './components/SettingsView';
import { PrintReceiptModal } from './components/PrintReceiptModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { SupabaseMigrationModal } from './components/SupabaseMigrationModal';
import { UsersManagementModal } from './components/UsersManagementModal';
import { AuthScreen } from './components/AuthScreen';
import { ModalPortal } from './components/ModalPortal';
import { Sidebar } from './components/Sidebar';
import { AIFloatingWidget } from './components/AIFloatingWidget';
import { SaleInvoice, MaintenanceOrder } from './types';
import {
  LayoutDashboard,
  ShoppingCart,
  Wallet,
  Wrench,
  CalendarCheck2,
  Sparkles,
  Headphones,
  Info,
  LogOut,
  X,
  Phone,
  Mail,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

const MainAppContent: React.FC = () => {
  const {
    isLocalAuthenticated,
    isAuthLoading,
    activeTab,
    setActiveTab,
    isCloudModalOpen,
    setIsCloudModalOpen,
    isUsersModalOpen,
    setIsUsersModalOpen,
    isSupabaseMode,
    isSupabaseMigrationOpen,
    setIsSupabaseMigrationOpen,
    logoutLocal,
    currentUser,
    theme,
  } = useStore();

  const [printInvoice, setPrintInvoice] = useState<SaleInvoice | null>(null);
  const [printOrder, setPrintOrder] = useState<MaintenanceOrder | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // While SQLite hydrates local store state
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#0c1427] text-slate-100 flex flex-col items-center justify-center font-['Cairo',sans-serif]">
        <div className="w-14 h-14 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mb-4" />
        <p className="text-base font-bold text-slate-200">جاري تحميل نظام الهلال ستور...</p>
        <p className="text-xs text-slate-400 mt-1">قاعدة بيانات محلية فائقة الأمان (SQLite WAL)</p>
      </div>
    );
  }

  // If locked or logged out -> show unlock screen
  if (!isLocalAuthenticated) {
    return <AuthScreen />;
  }

  const isDark = theme === 'dark';

  return (
    <div
      dir="rtl"
      className={`min-h-screen ${
        isDark ? 'bg-[#090e1a] text-slate-100' : 'bg-[#f4f7fc] text-slate-800'
      } flex flex-row font-['Cairo',sans-serif] w-full max-w-full antialiased relative selection:bg-blue-600 selection:text-white transition-colors duration-200`}
    >
      {/* 1. Desktop Fixed Sidebar (Far Right in RTL) */}
      <div className="hidden lg:block fixed right-0 top-0 bottom-0 w-64 xl:w-68 h-screen z-40 shrink-0">
        <Sidebar
          isMobile={false}
          onOpenHelp={() => setIsHelpModalOpen(true)}
          onOpenAbout={() => setIsAboutModalOpen(true)}
          onLogout={() => setIsLogoutConfirmOpen(true)}
        />
      </div>

      {/* 2. Mobile Drawer Sidebar (Shown on small screens) */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          {/* Drawer */}
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            <Sidebar
              isMobile={true}
              onCloseMobile={() => setIsMobileSidebarOpen(false)}
              onOpenHelp={() => {
                setIsMobileSidebarOpen(false);
                setIsHelpModalOpen(true);
              }}
              onOpenAbout={() => {
                setIsMobileSidebarOpen(false);
                setIsAboutModalOpen(true);
              }}
              onLogout={() => {
                setIsMobileSidebarOpen(false);
                setIsLogoutConfirmOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* 3. Main Workspace Area: Independent Scroll, Dedicated Right Margin on Desktop */}
      <div className="flex-1 flex flex-col min-w-0 w-full lg:mr-64 xl:lg:mr-68 min-h-screen">
        {/* Fixed / Sticky Header */}
        <Header
          isMobileMenuOpen={isMobileSidebarOpen}
          onToggleMobileMenu={() => setIsMobileSidebarOpen((prev) => !prev)}
          onSelectTab={(tabId) => setActiveTab(tabId)}
          onOpenAI={() => setActiveTab('ai_tools')}
          onOpenQuickSale={() => setActiveTab('pos')}
          onOpenQuickWallet={() => setActiveTab('wallets')}
          onOpenQuickRepair={() => setActiveTab('maintenance')}
        />

        {/* Content Body: Independent Scroll Container */}
        <main className="flex-1 w-full max-w-full px-4 sm:px-6 lg:px-8 py-5 min-w-0 pb-20 lg:pb-8">
          {activeTab === 'dashboard' && (
            <Dashboard
              onOpenQuickSale={() => setActiveTab('pos')}
              onOpenQuickWallet={() => setActiveTab('wallets')}
              onOpenQuickRepair={() => setActiveTab('maintenance')}
              onOpenAI={() => setActiveTab('ai_tools')}
            />
          )}

          {activeTab === 'pos' && (
            <POSView onPrintInvoice={(inv) => setPrintInvoice(inv)} />
          )}

          {activeTab === 'wallets' && <WalletsView />}

          {activeTab === 'fawry' && <FawryView />}
          {activeTab === 'commissions' && <CommissionRulesView />}

          {activeTab === 'maintenance' && (
            <MaintenanceView onPrintTicket={(ord) => setPrintOrder(ord)} />
          )}

          {activeTab === 'inventory' && <InventoryView />}

          {activeTab === 'purchases' && <PurchasesView />}

          {activeTab === 'customers' && <CustomersView />}

          {activeTab === 'accounts' && <AccountsView />}

          {activeTab === 'expenses' && <ExpensesView />}

          {activeTab === 'closing' && <DailyClosingView />}

          {activeTab === 'reports' && <ReportsView />}

          {activeTab === 'ai_tools' && <AIToolsView />}

          {activeTab === 'audit_log' && <AuditLogView />}

          {(activeTab === 'modal_settings' || activeTab === 'settings') && <SettingsView />}
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#0c1427]/95 backdrop-blur-md border-t border-slate-800 flex items-center justify-around py-2 px-1 z-30">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
            activeTab === 'dashboard' ? 'text-blue-400 font-black' : 'text-slate-400'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>الرئيسية</span>
        </button>

        <button
          onClick={() => setActiveTab('pos')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
            activeTab === 'pos' ? 'text-blue-400 font-black' : 'text-slate-400'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>البيع</span>
        </button>

        <button
          onClick={() => setActiveTab('wallets')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
            activeTab === 'wallets' ? 'text-blue-400 font-black' : 'text-slate-400'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>المحافظ</span>
        </button>

        <button
          onClick={() => setActiveTab('maintenance')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
            activeTab === 'maintenance' ? 'text-blue-400 font-black' : 'text-slate-400'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>الصيانة</span>
        </button>

        <button
          onClick={() => setActiveTab('closing')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
            activeTab === 'closing' ? 'text-blue-400 font-black' : 'text-slate-400'
          }`}
        >
          <CalendarCheck2 className="w-4 h-4" />
          <span>اليومية</span>
        </button>

        <button
          onClick={() => setActiveTab('ai_tools')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
            activeTab === 'ai_tools' ? 'text-amber-400 font-black' : 'text-slate-400'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>الذكاء</span>
        </button>
      </nav>

      {/* ========================================================= */}
      {/* Modals & Dialogs                                         */}
      {/* ========================================================= */}

      {/* Help Modal */}
      {isHelpModalOpen && (
        <ModalPortal isOpen={isHelpModalOpen} onClose={() => setIsHelpModalOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 dark:text-white">الدعم والمساعدة</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">فريق الدعم الفني في خدمتكم</p>
                </div>
              </div>
              <button
                onClick={() => setIsHelpModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 flex items-center gap-3">
                <Phone className="w-4 h-4 text-emerald-600" />
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">الهاتف وواتساب</div>
                  <div className="text-slate-500 font-mono mt-0.5">01000000000</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 flex items-center gap-3">
                <Mail className="w-4 h-4 text-blue-600" />
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">البريد الإلكتروني</div>
                  <div className="text-slate-500 font-mono mt-0.5">support@alhelal.com</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 text-blue-800 dark:text-blue-300">
                <p className="leading-relaxed">
                  نظام الهلال ستور يعمل محلياً بالكامل بصيغة Offline-First، ويضمن بقاء كافة بياناتك ومبيعاتك مشفرة ومحفوظة حتى في حال انقطاع الإنترنت.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <button
                onClick={() => setIsHelpModalOpen(false)}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-xs hover:bg-slate-800 transition"
              >
                إغلاق
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* About Modal */}
      {isAboutModalOpen && (
        <ModalPortal isOpen={isAboutModalOpen} onClose={() => setIsAboutModalOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center text-xl">
                  🌙
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 dark:text-white">الهلال ستور ERP</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">الإصدار 2.5 (معتمد وموثق)</p>
                </div>
              </div>
              <button
                onClick={() => setIsAboutModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-600 font-bold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>محرك محاسبي محلي فائق الأمان (SQLite)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  حفظ تلقائي لجميع الفواتير والمدفوعات والمصروفات والعملاء دون الحاجة لإنترنت مستمر.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 space-y-1.5">
                <div className="flex items-center gap-2 text-blue-600 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تكامل كامل مع خدمات فوري والمحافظ والمخزون</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  مطابقة كشوف الحساب ومنع الازدواج المحاسبي وإدارة الصيانة والأرباح اليومية.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <button
                onClick={() => setIsAboutModalOpen(false)}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-xs hover:bg-slate-800 transition"
              >
                إغلاق
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Logout Confirmation Modal */}
      {isLogoutConfirmOpen && (
        <ModalPortal isOpen={isLogoutConfirmOpen} onClose={() => setIsLogoutConfirmOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl text-right">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="font-black text-center text-base text-slate-900 dark:text-white">
              تأكيد تسجيل الخروج
            </h3>
            <p className="text-xs text-center text-slate-500 dark:text-slate-400 mt-1 mb-5">
              هل أنت متأكد من رغبتك في تسجيل الخروج من حساب ({currentUser?.name})؟
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  setIsLogoutConfirmOpen(false);
                  logoutLocal();
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition shadow-md shadow-rose-600/30"
              >
                تسجيل الخروج
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Thermal & Maintenance Receipt Print Modal */}
      {Boolean(printInvoice || printOrder) && (
        <ModalPortal isOpen={Boolean(printInvoice || printOrder)} onClose={() => { setPrintInvoice(null); setPrintOrder(null); }}>
          <PrintReceiptModal
            invoice={printInvoice || undefined}
            order={printOrder || undefined}
            onClose={() => {
              setPrintInvoice(null);
              setPrintOrder(null);
            }}
          />
        </ModalPortal>
      )}

      {/* Cloud Sync & Firebase Status Modal */}
      {isCloudModalOpen && (
        <ModalPortal isOpen={isCloudModalOpen} onClose={() => setIsCloudModalOpen(false)}>
          <CloudSyncModal
            isOpen={isCloudModalOpen}
            onClose={() => setIsCloudModalOpen(false)}
          />
        </ModalPortal>
      )}

      {/* One-Time Supabase Data Migration Modal */}
      {isSupabaseMode && isSupabaseMigrationOpen && (
        <ModalPortal isOpen={isSupabaseMigrationOpen} onClose={() => setIsSupabaseMigrationOpen(false)}>
          <SupabaseMigrationModal
            isOpen={isSupabaseMigrationOpen}
            onClose={() => setIsSupabaseMigrationOpen(false)}
          />
        </ModalPortal>
      )}

      {/* Users & Staff Permissions Management Modal */}
      {isUsersModalOpen && (
        <ModalPortal isOpen={isUsersModalOpen} onClose={() => setIsUsersModalOpen(false)}>
          <UsersManagementModal
            isOpen={isUsersModalOpen}
            onClose={() => setIsUsersModalOpen(false)}
          />
        </ModalPortal>
      )}

      {/* Persistent Global Floating AI Assistant Widget (hidden inside standalone assistant screen) */}
      {activeTab !== 'ai_tools' && <AIFloatingWidget />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <StoreProvider>
      <MainAppContent />
    </StoreProvider>
  );
};

export default App;
