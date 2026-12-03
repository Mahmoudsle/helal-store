import React from 'react';
import { useStore } from '../context/StoreContext';
import {
  LayoutDashboard,
  ShoppingCart,
  Wallet,
  Zap,
  Wrench,
  Boxes,
  Truck,
  Users,
  Landmark,
  Receipt,
  CalendarCheck2,
  BarChart3,
  Sparkles,
  History,
  Cloud,
  Percent,
  Settings2,
  UserCog,
  X,
  Headphones,
  Info,
  LogOut,
  Moon,
} from 'lucide-react';

interface SidebarProps {
  isMobile?: boolean;
  onCloseMobile?: () => void;
  onOpenHelp?: () => void;
  onOpenAbout?: () => void;
  onLogout?: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | null;
  badgeVariant?: 'gold' | 'danger' | 'success' | 'muted';
  isModal?: boolean;
  action?: () => void;
  visible?: boolean;
}

interface NavSection {
  id: string;
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  isMobile = false,
  onCloseMobile,
  onOpenHelp,
  onOpenAbout,
  onLogout,
}) => {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    maintenanceOrders,
    products,
    isCloudSyncActive,
    isSupabaseMode,
    setIsCloudModalOpen,
    setIsUsersModalOpen,
    logoutLocal,
  } = useStore();

  const activeRepairsCount = maintenanceOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;

  const lowStockCount = products.filter((p) => !p.isArchived && p.stockQuantity <= p.minAlertStock).length;

  const isAdmin = currentUser?.role === 'admin';
  const canViewProfits = currentUser?.permissions?.canViewProfits ?? true;

  const handleLogoutClick = () => {
    if (onLogout) {
      onLogout();
    } else {
      logoutLocal();
    }
    if (isMobile && onCloseMobile) {
      onCloseMobile();
    }
  };

  const navSections: NavSection[] = [
    {
      id: 'operations',
      title: 'العمليات ونشاط البيع',
      items: [
        { id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard },
        { id: 'pos', label: 'نقطة البيع (POS)', icon: ShoppingCart },
        { id: 'wallets', label: 'المحافظ والتحويلات', icon: Wallet },
        { id: 'fawry', label: 'خدمات فوري', icon: Zap },
      ],
    },
    {
      id: 'inventory_maintenance',
      title: 'المخزون والصيانة',
      items: [
        {
          id: 'maintenance',
          label: 'الصيانة والأجهزة',
          icon: Wrench,
          badge: activeRepairsCount > 0 ? `${activeRepairsCount} أجهزة` : null,
          badgeVariant: 'gold',
        },
        {
          id: 'inventory',
          label: 'المنتجات والمخزون',
          icon: Boxes,
          badge: lowStockCount > 0 ? `${lowStockCount} نواقص` : null,
          badgeVariant: 'danger',
        },
        { id: 'purchases', label: 'المشتريات والموردين', icon: Truck },
      ],
    },
    {
      id: 'finance_accounts',
      title: 'المالية وإدارة الحسابات',
      items: [
        { id: 'accounts', label: 'الخزنة والحسابات', icon: Landmark },
        { id: 'customers', label: 'العملاء والمديونيات', icon: Users },
        { id: 'expenses', label: 'المصروفات اليومية', icon: Receipt },
        { id: 'closing', label: 'إغلاق اليومية والترحيل', icon: CalendarCheck2 },
        {
          id: 'reports',
          label: 'التقارير والأرباح',
          icon: BarChart3,
          badge: !canViewProfits ? 'محمي' : null,
          badgeVariant: 'muted',
          visible: canViewProfits,
        },
      ],
    },
    {
      id: 'oversight_system',
      title: 'الضبط والرقابة',
      items: [
        { id: 'commissions', label: 'قواعد العمولات', icon: Percent, visible: isAdmin },
        { id: 'audit_log', label: 'سجل الرقابة والتدقيق', icon: History, visible: isAdmin },
        { id: 'ai_tools', label: 'المساعد الذكي (AI)', icon: Sparkles, badge: 'AI', badgeVariant: 'gold' },
        {
          id: 'modal_users',
          label: 'المستخدمون والصلاحيات',
          icon: UserCog,
          isModal: true,
          action: () => setIsUsersModalOpen(true),
          visible: isAdmin,
        },
        { id: 'modal_settings', label: 'إعدادات النظام', icon: Settings2, visible: isAdmin },
        {
          id: 'modal_cloud',
          label: 'النسخ الاحتياطي والسحابة',
          icon: Cloud,
          badge: isSupabaseMode || isCloudSyncActive ? 'متصل' : null,
          badgeVariant: 'success',
          isModal: true,
          action: () => setIsCloudModalOpen(true),
          visible: isAdmin,
        },
      ],
    },
  ];

  const getBadgeClasses = (variant?: NavItem['badgeVariant']) => {
    switch (variant) {
      case 'gold':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25';
      case 'danger':
        return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25';
      case 'success':
        return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25';
      default:
        return 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
    }
  };

  return (
    <aside
      id="helal-sidebar"
      aria-label="القائمة الجانبية للنظام"
      className="select-none flex flex-col h-full w-full bg-white dark:bg-[#0f1117] text-slate-800 dark:text-slate-100 border-l border-slate-200 dark:border-[#1e2330] shadow-xl relative transition-colors duration-200 font-['Cairo',sans-serif]"
    >
      {/* Top Brand Logo Header */}
      <div className="px-4 py-4 border-b border-slate-200 dark:border-[#1e2330] relative shrink-0">
        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="absolute top-4 left-4 p-1.5 rounded-xl bg-slate-100 dark:bg-[#171b26] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            title="إغلاق القائمة"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setActiveTab('dashboard');
            if (isMobile && onCloseMobile) onCloseMobile();
          }}
          className="w-full flex items-center gap-3 text-right group cursor-pointer"
          title="الهلال ستور - العودة للرئيسية"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#f2d06b]/20 to-[#ca8a04]/10 border border-amber-500/40 flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(234,179,8,0.16)] group-hover:scale-105 transition-transform">
            <Moon className="w-5 h-5 text-amber-500 dark:text-amber-400 fill-amber-400/25" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-black text-lg text-slate-900 dark:text-white tracking-tight leading-tight group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
              الهلال ستور
            </div>
            <div className="text-[10px] font-bold tracking-wider text-amber-600/80 dark:text-amber-400/75 uppercase truncate mt-0.5">
              EL HELAL STORE • ERP
            </div>
          </div>
        </button>
      </div>

      {/* Main Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 scrollbar-thin">
        {navSections.map((section) => {
          const visibleItems = section.items.filter((item) => item.visible !== false);
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.id} className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-extrabold text-slate-400 dark:text-slate-500 tracking-wide">
                {section.title}
              </div>

              {visibleItems.map((item) => {
                const ItemIcon = item.icon;
                const isActive =
                  !item.isModal &&
                  (activeTab === item.id || (item.id === 'modal_settings' && activeTab === 'settings'));

                const handleClick = () => {
                  if (item.isModal && typeof item.action === 'function') {
                    item.action();
                  } else {
                    setActiveTab(item.id);
                  }
                  if (isMobile && onCloseMobile) {
                    onCloseMobile();
                  }
                };

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={handleClick}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all duration-150 cursor-pointer relative ${
                      isActive
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-extrabold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171a24] hover:text-slate-900 dark:hover:text-white border border-transparent font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ItemIcon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge ? (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${getBadgeClasses(
                          item.badgeVariant
                        )}`}
                      >
                        {item.badge}
                      </span>
                    ) : isActive ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Bottom Footer Section */}
      <div className="p-3 border-t border-slate-200 dark:border-[#1e2330] bg-slate-50/80 dark:bg-[#0c0e14] shrink-0 space-y-1">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (onOpenHelp) onOpenHelp();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#171a24] transition cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>الدعم</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenAbout) onOpenAbout();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#171a24] transition cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>عن النظام</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleLogoutClick}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#151822] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-slate-200 dark:border-[#232838] transition cursor-pointer"
          title="تسجيل الخروج من النظام"
        >
          <div className="flex items-center gap-2">
            <LogOut className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
            <span>تسجيل الخروج</span>
          </div>
          <span className="text-[10px] text-slate-400 font-semibold">
            {currentUser?.role === 'admin' ? 'مدير' : 'كاشير'}
          </span>
        </button>
      </div>
    </aside>
  );
};
