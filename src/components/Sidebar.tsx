import React, { useState, useEffect } from 'react';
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
  Shield,
  Cloud,
  Percent,
  ChevronDown,
  Settings2,
  SlidersHorizontal,
  X,
  Headphones,
  Info,
  LogOut,
} from 'lucide-react';

interface SidebarProps {
  isMobile?: boolean;
  onCloseMobile?: () => void;
  onOpenHelp?: () => void;
  onOpenAbout?: () => void;
  onLogout?: () => void;
}

interface NavSubItem {
  id: string;
  label: string;
  badge?: string | number | null;
  badgeColor?: string;
  isModal: boolean;
  action?: () => void;
  visible?: boolean;
}

interface NavGroup {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavSubItem[];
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
    setIsCloudModalOpen,
    setIsUsersModalOpen,
    logoutLocal,
  } = useStore();

  const activeRepairsCount = maintenanceOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;

  const lowStockCount = products.filter((p) => p.stockQuantity <= p.minAlertStock).length;

  const isAdmin = currentUser?.role === 'admin';
  const canViewProfits = currentUser?.permissions?.canViewProfits ?? true;

  // Accordion open/close state for the groups
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    return {
      sales_services: true,
      inventory_purchasing: false,
      accounts_customers: false,
      reports_oversight: false,
      admin_settings: false,
    };
  });

  // Automatically expand group containing active tab
  useEffect(() => {
    if (['pos', 'fawry', 'wallets', 'maintenance'].includes(activeTab)) {
      setOpenGroups((prev) => ({ ...prev, sales_services: true }));
    } else if (['inventory', 'purchases'].includes(activeTab)) {
      setOpenGroups((prev) => ({ ...prev, inventory_purchasing: true }));
    } else if (['accounts', 'expenses', 'customers', 'closing'].includes(activeTab)) {
      setOpenGroups((prev) => ({ ...prev, accounts_customers: true }));
    } else if (['reports', 'audit_log', 'commissions'].includes(activeTab)) {
      setOpenGroups((prev) => ({ ...prev, reports_oversight: true }));
    } else if (['modal_users', 'modal_settings', 'modal_cloud', 'ai_tools'].includes(activeTab)) {
      setOpenGroups((prev) => ({ ...prev, admin_settings: true }));
    }
  }, [activeTab]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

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

  // Nav Groups matching the reference layout
  const navigationGroups: NavGroup[] = [
    {
      id: 'sales_services',
      title: 'المبيعات والخدمات',
      icon: ShoppingCart,
      items: [
        {
          id: 'pos',
          label: 'نقطة البيع (POS)',
          badge: null,
          isModal: false,
        },
        {
          id: 'fawry',
          label: 'خدمات فوري',
          badge: null,
          isModal: false,
        },
        {
          id: 'wallets',
          label: 'المحافظ والتحويلات',
          badge: null,
          isModal: false,
        },
        {
          id: 'maintenance',
          label: 'الصيانة والأجهزة',
          badge: activeRepairsCount > 0 ? `${activeRepairsCount}` : null,
          badgeColor: 'bg-blue-500 text-white',
          isModal: false,
        },
      ],
    },
    {
      id: 'inventory_purchasing',
      title: 'المخزون والمشتريات',
      icon: Boxes,
      items: [
        {
          id: 'inventory',
          label: 'المنتجات والمخزون',
          badge: lowStockCount > 0 ? `${lowStockCount}` : null,
          badgeColor: 'bg-rose-500 text-white',
          isModal: false,
        },
        {
          id: 'purchases',
          label: 'المشتريات والموردين',
          badge: null,
          isModal: false,
        },
      ],
    },
    {
      id: 'accounts_customers',
      title: 'الحسابات والعملاء',
      icon: Wallet,
      items: [
        {
          id: 'accounts',
          label: 'الخزنة والحسابات',
          badge: null,
          isModal: false,
        },
        {
          id: 'expenses',
          label: 'المصروفات اليومية',
          badge: null,
          isModal: false,
        },
        {
          id: 'customers',
          label: 'العملاء والمديونيات',
          badge: null,
          isModal: false,
        },
        {
          id: 'closing',
          label: 'إغلاق اليومية والترحيل',
          badge: null,
          isModal: false,
        },
      ],
    },
    {
      id: 'reports_oversight',
      title: 'التقارير والرقابة',
      icon: BarChart3,
      items: [
        {
          id: 'reports',
          label: 'التقارير والأرباح',
          badge: !canViewProfits ? 'محمي' : null,
          badgeColor: 'bg-slate-700 text-slate-200',
          isModal: false,
          visible: canViewProfits,
        },
        {
          id: 'audit_log',
          label: 'سجل الرقابة والتدقيق',
          badge: null,
          isModal: false,
          visible: isAdmin,
        },
        {
          id: 'commissions',
          label: 'قواعد العمولات',
          badge: null,
          isModal: false,
          visible: isAdmin,
        },
      ],
    },
    {
      id: 'admin_settings',
      title: 'الإدارة والإعدادات',
      icon: Settings2,
      items: [
        {
          id: 'modal_users',
          label: 'المستخدمون والصلاحيات',
          badge: null,
          isModal: true,
          action: () => setIsUsersModalOpen(true),
          visible: isAdmin,
        },
        {
          id: 'modal_settings',
          label: 'إعدادات النظام',
          badge: null,
          isModal: false,
          visible: isAdmin,
        },
        {
          id: 'modal_cloud',
          label: 'النسخ الاحتياطي والاستعادة',
          badge: isCloudSyncActive ? 'متصل' : null,
          badgeColor: 'bg-emerald-500 text-white',
          isModal: true,
          action: () => setIsCloudModalOpen(true),
          visible: isAdmin,
        },
        {
          id: 'ai_tools',
          label: 'المساعد الذكي (AI)',
          badge: 'AI',
          badgeColor: 'bg-indigo-500 text-white',
          isModal: false,
        },
      ],
    },
  ];

  return (
    <aside
      id="helal-sidebar"
      aria-label="القائمة الجانبية للنظام"
      className="select-none flex flex-col h-full w-full bg-[#0c1427] text-white border-l border-slate-800/80 shadow-2xl relative transition-all duration-300 font-['Cairo',sans-serif]"
    >
      {/* Top Header / Brand Logo Section */}
      <div className="flex flex-col items-center justify-center pt-6 pb-5 px-4 border-b border-slate-800/80 relative shrink-0">
        {/* Mobile close button */}
        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="absolute top-4 left-4 p-1.5 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer"
            title="إغلاق القائمة"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Crescent Moon Logo Matching Reference */}
        <div
          onClick={() => {
            setActiveTab('dashboard');
            if (isMobile && onCloseMobile) onCloseMobile();
          }}
          className="cursor-pointer flex flex-col items-center group text-center"
          title="الهلال ستور - العودة للرئيسية"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#172036] border border-amber-400/40 flex items-center justify-center text-3xl shadow-[0_0_20px_rgba(251,191,36,0.18)] group-hover:scale-105 transition-transform duration-200">
            <span className="drop-shadow-[0_2px_8px_rgba(251,191,36,0.6)]">🌙</span>
          </div>

          <div className="flex items-center gap-1.5 mt-3">
            <span className="brand-title font-black text-xl text-white tracking-tight leading-none group-hover:text-blue-400 transition-colors">
              الهلال ستور
            </span>
          </div>

          <p className="brand-subtitle text-[11px] text-slate-300 font-medium mt-1.5 leading-none text-center">
            نظام الإدارة والمحاسبة المتكامل
          </p>
        </div>
      </div>

      {/* Main Navigation Scroll Area */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-2 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
        {/* 1. Dashboard (الرئيسية) Button matching reference solid blue active */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('dashboard');
            if (isMobile && onCloseMobile) onCloseMobile();
          }}
          className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-bold transition-all duration-150 cursor-pointer ${
            activeTab === 'dashboard'
              ? 'active-dashboard bg-[#2563eb] text-white shadow-lg shadow-blue-600/30 font-black'
              : 'group-header text-slate-200 hover:bg-slate-800/80 hover:text-white'
          }`}
        >
          <div className="flex items-center gap-3">
            <LayoutDashboard className={`w-5 h-5 ${activeTab === 'dashboard' ? 'text-white' : 'text-blue-400'}`} />
            <span>الرئيسية</span>
          </div>
          {activeTab === 'dashboard' && (
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          )}
        </button>

        {/* 2. Expandable Accordion Groups */}
        <div className="pt-2 space-y-1.5">
          {navigationGroups.map((group) => {
            const GroupIcon = group.icon;
            const isOpen = Boolean(openGroups[group.id]);
            const visibleItems = group.items.filter((item) => item.visible !== false);
            if (visibleItems.length === 0) return null;

            const hasActiveChild = visibleItems.some((item) => !item.isModal && activeTab === item.id);

            return (
              <div key={group.id} className="rounded-xl overflow-hidden">
                {/* Group Accordion Header */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`group-header w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
                    hasActiveChild
                      ? 'text-blue-400 bg-slate-800/60'
                      : 'text-slate-200 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GroupIcon className={`w-4 h-4 shrink-0 ${hasActiveChild ? 'text-blue-400' : 'text-slate-400'}`} />
                    <span className="truncate">{group.title}</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-blue-400' : ''
                    }`}
                  />
                </button>

                {/* Subitems List when Open */}
                {isOpen && (
                  <div className="mr-3 pr-2.5 my-1 space-y-1 border-r border-slate-800/90">
                    {visibleItems.map((item) => {
                      const isActive = !item.isModal && activeTab === item.id;
                      const itemAction = (item as any).action;

                      const handleClick = () => {
                        if (item.isModal && typeof itemAction === 'function') {
                          itemAction();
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
                          className={`group-subitem w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer ${
                            isActive
                              ? 'active-subitem bg-blue-600 text-white font-bold shadow-xs'
                              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                          }`}
                        >
                          <span className="truncate">{item.label}</span>

                          {item.badge && (
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full shrink-0 ${
                                item.badgeColor || 'bg-slate-700 text-slate-200'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Footer Section Matching Reference */}
      <div className="p-3 border-t border-slate-800/80 bg-[#090f1d] shrink-0 space-y-1">
        {/* الدعم والمساعدة */}
        <button
          type="button"
          onClick={() => {
            if (onOpenHelp) onOpenHelp();
            else alert('فريق الدعم الفني لنظام الهلال ستور جاهز لخدمتكم:\nالهاتف: 01000000000\nالبريد: support@alhelal.com');
          }}
          className="footer-button w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/60 transition cursor-pointer"
        >
          <Headphones className="w-4 h-4 text-slate-400" />
          <span>الدعم والمساعدة</span>
        </button>

        {/* عن النظام */}
        <button
          type="button"
          onClick={() => {
            if (onOpenAbout) onOpenAbout();
            else alert('الهلال ستور ERP v2.5\nنظام إدارة ومحاسبة متكامل\nيعمل بتقنية Offline-First وقاعدة بيانات SQLite الآمنة.');
          }}
          className="footer-button w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/60 transition cursor-pointer"
        >
          <Info className="w-4 h-4 text-slate-400" />
          <span>عن النظام</span>
        </button>

        {/* تسجيل الخروج */}
        <button
          type="button"
          onClick={handleLogoutClick}
          className="logout-button w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold bg-[#141d33] hover:bg-rose-950/50 text-rose-300 hover:text-rose-200 border border-slate-800 transition cursor-pointer mt-1"
          title="تسجيل الخروج من النظام"
        >
          <div className="flex items-center gap-2.5">
            <LogOut className="w-4 h-4 text-rose-400" />
            <span>تسجيل الخروج</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            {currentUser?.role === 'admin' ? 'مدير' : 'كاشير'}
          </span>
        </button>
      </div>
    </aside>
  );
};
