import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Search,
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
  Percent,
  History,
  Sparkles,
  LayoutDashboard,
  ShieldCheck,
  Cloud,
  SlidersHorizontal,
  X,
  Database,
  ArrowRight,
  HandCoins,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface QuickSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tabId: string) => void;
  onOpenQuickSale?: () => void;
  onOpenQuickWallet?: () => void;
  onOpenQuickRepair?: () => void;
}

interface NavSectionItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  badge?: string | number | null;
  badgeColor?: string;
  keywords: string;
  action?: () => void;
  isRestricted?: boolean;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectTab,
  onOpenQuickSale,
  onOpenQuickWallet,
  onOpenQuickRepair,
}) => {
  const {
    products,
    customers,
    maintenanceOrders,
    currentUser,
    setIsCloudModalOpen,
    setIsUsersModalOpen,
    createSqliteBackup,
  } = useStore();

  const [query, setQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
      setToastMessage(null);
    }
  }, [isOpen]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Live counts for status badges
  const activeRepairsCount = useMemo(() => {
    return maintenanceOrders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
  }, [maintenanceOrders]);

  const lowStockCount = useMemo(() => {
    return products.filter((p) => p.stockQuantity <= p.minAlertStock).length;
  }, [products]);

  // Full System Navigation Board Structure: 4 Balanced Groups × 5 Tiles = 20 Full Destinations
  const systemCategories = useMemo(() => {
    const categories: { name: string; description: string; items: NavSectionItem[] }[] = [
      {
        name: 'العمليات ونقاط البيع والخدمات',
        description: 'الفواتير، المحافظ، خدمات فوري، والصيانة الفنية',
        items: [
          {
            id: 'pos',
            title: 'نقطة البيع (POS)',
            subtitle: 'كاشير وفواتير مبيعات سريعة مع باركود',
            category: 'العمليات ونقاط البيع والخدمات',
            icon: ShoppingCart,
            iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
            iconColor: 'text-emerald-600 dark:text-emerald-400',
            keywords: 'بيع كاشير فاتورة باركود صنف دفع كاش خصم pos مبيعات مرتجع شاشة بيع',
          },
          {
            id: 'wallets',
            title: 'المحافظ والتحويلات',
            subtitle: 'سحب وإيداع فودافون كاش، انستاباي والمحافظ',
            category: 'العمليات ونقاط البيع والخدمات',
            icon: Wallet,
            iconBg: 'bg-rose-50 dark:bg-rose-950/50',
            iconColor: 'text-rose-600 dark:text-rose-400',
            keywords: 'فودافون كاش انستاباي تحويل سحب ايداع محفظة رصيد عمولة اورانج اتصالات وي تحويلات',
          },
          {
            id: 'fawry',
            title: 'خدمات ودفع فوري',
            subtitle: 'شحن رصيد، فواتير مرافق، كروت، ودفع بورتال',
            category: 'العمليات ونقاط البيع والخدمات',
            icon: Zap,
            iconBg: 'bg-amber-50 dark:bg-amber-950/50',
            iconColor: 'text-amber-600 dark:text-amber-400',
            keywords: 'فوري كارت هوا شحن رصيد باقات فواتير اقساط بورتال كهرباء مياه غاز مصاريف مدارس ماكينة',
          },
          {
            id: 'maintenance',
            title: 'الصيانة والأجهزة',
            subtitle: 'استلام الأجهزة، قطع الغيار، ومتابعة الإصلاح',
            category: 'العمليات ونقاط البيع والخدمات',
            icon: Wrench,
            iconBg: 'bg-blue-50 dark:bg-blue-950/50',
            iconColor: 'text-blue-600 dark:text-blue-400',
            badge: activeRepairsCount > 0 ? `${activeRepairsCount} قيد العمل` : null,
            badgeColor: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
            keywords: 'صيانة تصليح جهاز شاشة باغة تسليم قطع غيار فني صيانة هاتف موبايل تكت اجهزة',
          },
          {
            id: 'dashboard',
            title: 'لوحة التحكم الرئيسية',
            subtitle: 'المؤشرات المالية، رصيد الخزنة، وملخص اليوم',
            category: 'العمليات ونقاط البيع والخدمات',
            icon: LayoutDashboard,
            iconBg: 'bg-slate-100 dark:bg-slate-800',
            iconColor: 'text-slate-700 dark:text-slate-300',
            keywords: 'رئيسية لوحة تحكم داشبورد مؤشرات احصائيات ملخص ارباح مبيعات كروت كاشير',
          },
        ],
      },
      {
        name: 'المخزون والمشتريات والعملاء',
        description: 'إدارة البضائع، الموردين، حسابات الآجل، وسجلات العملاء',
        items: [
          {
            id: 'inventory',
            title: 'المنتجات والمخزون',
            subtitle: 'إدارة الأصناف، الأسعار، الباركود، والجرد الدوري',
            category: 'المخزون والمشتريات والعملاء',
            icon: Boxes,
            iconBg: 'bg-indigo-50 dark:bg-indigo-950/50',
            iconColor: 'text-indigo-600 dark:text-indigo-400',
            badge: lowStockCount > 0 ? `${lowStockCount} ناقص` : null,
            badgeColor: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
            keywords: 'مخزن اصناف منتجات نواقص باركود جرد اسعار تكلفة سعر بيع كميات فئات',
          },
          {
            id: 'purchases',
            title: 'المشتريات والموردين',
            subtitle: 'فواتير المشتريات، كشوف الموردين، والمستحقات',
            category: 'المخزون والمشتريات والعملاء',
            icon: Truck,
            iconBg: 'bg-teal-50 dark:bg-teal-950/50',
            iconColor: 'text-teal-600 dark:text-teal-400',
            keywords: 'شراء موردين فواتير شراء مستحقات بضاعة وارد حساب مورد توريد فواتير',
          },
          {
            id: 'customers',
            title: 'العملاء والمديونيات',
            subtitle: 'سجل العملاء، كشف حساب ديون، وسندات التحصيل',
            category: 'المخزون والمشتريات والعملاء',
            icon: Users,
            iconBg: 'bg-cyan-50 dark:bg-cyan-950/50',
            iconColor: 'text-cyan-600 dark:text-cyan-400',
            keywords: 'عملاء كشف حساب ديون مديونية تحصيل اجل عميل رصيد مدين سند قبض دفتر',
          },
          {
            id: 'customer_debts_quick',
            title: 'سندات التحصيل والقبض',
            subtitle: 'سداد مديونيات العملاء وتوريد النقدية للخزنة',
            category: 'المخزون والمشتريات والعملاء',
            icon: HandCoins,
            iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
            iconColor: 'text-emerald-600 dark:text-emerald-400',
            keywords: 'تحصيل قبض مديونية سداد دفعة عميل توريد نقدية كاش ديون',
            action: () => {
              onSelectTab('customers');
            },
          },
        ],
      },
      {
        name: 'المالية والحسابات والترحيل',
        description: 'أرصدة الخزائن، المصروفات، إغلاق الوردية، والتقارير الختامية',
        items: [
          {
            id: 'accounts',
            title: 'الخزنة والحسابات',
            subtitle: 'درج النقدية، الحسابات البنكية، والتحويل بين الخزن',
            category: 'المالية والحسابات والترحيل',
            icon: Landmark,
            iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
            iconColor: 'text-emerald-700 dark:text-emerald-400',
            keywords: 'خزينة درج كاش حسابات بنكية ارصدة بنك تحويل خزن نقدية رصيد فعلي عهدة',
          },
          {
            id: 'expenses',
            title: 'المصروفات اليومية',
            subtitle: 'تسجيل النثريات، مصاريف التشغيل، والإيجارات',
            category: 'المالية والحسابات والترحيل',
            icon: Receipt,
            iconBg: 'bg-violet-50 dark:bg-violet-950/50',
            iconColor: 'text-violet-600 dark:text-violet-400',
            keywords: 'مصاريف ايجار كهرباء نثريات بوفيه رواتب مصروفات فواتير صيانة محل نفقات',
          },
          {
            id: 'closing',
            title: 'إغلاق اليومية والترحيل',
            subtitle: 'جرد الخزائن، مطابقة العجز والزيادة، وتقفيل الوردية',
            category: 'المالية والحسابات والترحيل',
            icon: CalendarCheck2,
            iconBg: 'bg-orange-50 dark:bg-orange-950/50',
            iconColor: 'text-orange-600 dark:text-orange-400',
            keywords: 'تقفيل وردية جرد عجز زيادة تسليم اقفال ترحيل نهاية اليوم مطابقة شفت تسوية',
          },
          {
            id: 'reports',
            title: 'التقارير والأرباح',
            subtitle: 'قوائم الدخل، صافي الأرباح، وحركة المبيعات',
            category: 'المالية والحسابات والترحيل',
            icon: BarChart3,
            iconBg: 'bg-purple-50 dark:bg-purple-950/50',
            iconColor: 'text-purple-600 dark:text-purple-400',
            isRestricted: !currentUser?.permissions?.canViewProfits,
            badge: !currentUser?.permissions?.canViewProfits ? '🔒 محمي' : null,
            keywords: 'ارباح مبيعات تقرير احصائيات قوائم مالية دخل تحليلات تدفق نقدي ارباح صافي',
          },
          {
            id: 'commissions',
            title: 'قواعد ونسب العمولات',
            subtitle: 'تخصيص نسب وشرائح عمولات المحافظ وفوري',
            category: 'المالية والحسابات والترحيل',
            icon: Percent,
            iconBg: 'bg-amber-50 dark:bg-amber-950/50',
            iconColor: 'text-amber-600 dark:text-amber-400',
            keywords: 'عمولات نسب شرائح موظف فودافون فوري ارباح تحويلات نسبة عمولة',
          },
        ],
      },
      {
        name: 'الضبط والرقابة والإدارة السحابية',
        description: 'صلاحيات الموظفين، الذكاء الاصطناعي، المزامنة، والنسخ الاحتياطي',
        items: [
          {
            id: 'ai_tools',
            title: 'المساعد الذكي (AI)',
            subtitle: 'تحليل رسائل SMS وفواتير الشراء واستخراج المعاملات',
            category: 'الضبط والرقابة والإدارة السحابية',
            icon: Sparkles,
            iconBg: 'bg-indigo-50 dark:bg-indigo-950/50',
            iconColor: 'text-indigo-600 dark:text-indigo-400',
            badge: 'AI ذكي',
            badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
            keywords: 'ذكاء اصطناعي تحليل رسائل sms فواتير مساعد الذكي ai تفريغ صوت نص استخراج',
          },
          {
            id: 'audit_log',
            title: 'سجل الرقابة والتدقيق',
            subtitle: 'تتبع شامل لكافة العمليات والتعديلات والحذف الأمني',
            category: 'الضبط والرقابة والإدارة السحابية',
            icon: History,
            iconBg: 'bg-slate-100 dark:bg-slate-800',
            iconColor: 'text-slate-600 dark:text-slate-300',
            keywords: 'سجل حركات حذف تعديل تتبع امان رقابة تدقيق log audit عمليات تتبع امني',
          },
          {
            id: 'users',
            title: 'المستخدمون والصلاحيات',
            subtitle: 'إدارة حسابات الكاشير، المحاسب، وكلمات المرور',
            category: 'الضبط والرقابة والإدارة السحابية',
            icon: ShieldCheck,
            iconBg: 'bg-blue-50 dark:bg-blue-950/50',
            iconColor: 'text-blue-600 dark:text-blue-400',
            keywords: 'مستخدمين كاشير محاسب مدير صلاحيات امان كلمة مرور موظفين حسابات ادوار',
            action: () => setIsUsersModalOpen(true),
          },
          {
            id: 'cloud',
            title: 'المزامنة السحابية',
            subtitle: 'حالة الربط السحابي ومزامنة Firebase اللحظية',
            category: 'الضبط والرقابة والإدارة السحابية',
            icon: Cloud,
            iconBg: 'bg-teal-50 dark:bg-teal-950/50',
            iconColor: 'text-teal-600 dark:text-teal-400',
            keywords: 'سحابي كلاود مزامنة باك اب backup فايربيس فلاشة نسخ استعادة قاعدة بيانات ربط',
            action: () => setIsCloudModalOpen(true),
          },
          {
            id: 'backup_sqlite',
            title: 'النسخ الاحتياطي الفوري',
            subtitle: 'حفظ نسخة أمان محلية SQLite بنقرة واحدة',
            category: 'الضبط والرقابة والإدارة السحابية',
            icon: Database,
            iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
            iconColor: 'text-emerald-600 dark:text-emerald-400',
            keywords: 'نسخ احتياطي قاعدة بيانات سيكوالايت sqlite حفظ استرجاع نسخة ملف أمان',
            action: async () => {
              try {
                await createSqliteBackup('manual');
                showToast('تم إنشاء نسخة احتياطية محلية (SQLite) بنجاح');
              } catch {
                showToast('تعذر إنشاء النسخة الاحتياطية');
              }
            },
          },
        ],
      },
    ];

    return categories;
  }, [
    activeRepairsCount,
    lowStockCount,
    currentUser,
    setIsUsersModalOpen,
    setIsCloudModalOpen,
    createSqliteBackup,
    onSelectTab,
  ]);

  // Flattened items for comprehensive search
  const allSectionItems = useMemo(() => {
    return systemCategories.flatMap((c) => c.items);
  }, [systemCategories]);

  // Filtered Sections
  const filteredSections = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    return allSectionItems.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q)
    );
  }, [query, allSectionItems]);

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    if (!query.trim() || query.length < 2) return [];
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone?.includes(q))
      .slice(0, 6);
  }, [query, customers]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    if (!query.trim() || query.length < 2) return [];
    const q = query.trim().toLowerCase();
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.barcode?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, products]);

  // Item Click Handler
  const handleItemClick = (item: NavSectionItem) => {
    if (item.action) {
      item.action();
    } else {
      onSelectTab(item.id);
    }
    onClose();
  };

  const hasSearchQuery = Boolean(query.trim());
  const hasSearchResults =
    filteredSections.length > 0 ||
    filteredCustomers.length > 0 ||
    filteredProducts.length > 0;

  if (!isOpen) return null;

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div
        className="w-[92vw] sm:w-[88vw] lg:w-[85vw] max-w-6xl h-[84vh] max-h-[850px] min-h-[520px] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-scale-up text-right select-none font-['Cairo',sans-serif]"
        style={{ direction: 'rtl' }}
      >
        {/* Top Header & Search Area */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
          {/* Header Row: Title & Close Button */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                🌙
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight">
                  لوحة التنقل والبحث الشامل
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  نظام الهلال ستور ERP • وصول فوري لجميع الأقسام والوظائف (20 قسماً)
                </p>
              </div>
            </div>

            {/* Clear, High-Contrast Close Button with ESC badge */}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750 transition cursor-pointer text-xs font-bold shadow-2xs"
              title="إغلاق لوحة التنقل (ESC)"
            >
              <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600">
                ESC
              </span>
              <span>إغلاق</span>
              <X className="w-4 h-4 text-slate-400 hover:text-slate-700 dark:hover:text-white" />
            </button>
          </div>

          {/* Full-Width Search Input Bar */}
          <div className="flex items-center gap-3 bg-white dark:bg-slate-850 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/10 transition-all">
            <Search className="w-5 h-5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن أي قسم، عملية، عميل، صنف، أو وظيفة بالنظام... (مثال: بيع، فودافون، مخزون، مورد)"
              className="flex-1 bg-transparent border-none text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                title="مسح البحث"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <span className="hidden md:inline-flex text-[11px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
              Ctrl + K
            </span>
          </div>

          {/* Toast Notification if any */}
          {toastMessage && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold animate-in fade-in">
              ✓ {toastMessage}
            </div>
          )}
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Case 1: When user is NOT searching -> Show Quick Actions Bar + Categorized Sections Board */}
          {!hasSearchQuery && (
            <>
              {/* Quick Operations Bar (Top Most-Used Operations) */}
              <div>
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <span className="text-xs font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    عمليات شائعة سريعة (تشغيل فوري بضغطة واحدة)
                  </span>
                  <span className="text-2xs text-slate-400 font-medium">وصول مباشر</span>
                </div>

                {/* Desktop: 6 columns | Tablet: 3 columns | Mobile: Horizontal Scrollable Strip */}
                <div className="flex sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenQuickSale) onOpenQuickSale();
                      else onSelectTab('pos');
                      onClose();
                    }}
                    className="flex-1 min-w-[130px] sm:min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-emerald-50/40 hover:bg-emerald-50 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-700 transition cursor-pointer text-right group shadow-2xs shrink-0"
                  >
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <ShoppingCart className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">فاتورة بيع</div>
                      <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 truncate">كاشير سريع</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenQuickWallet) onOpenQuickWallet();
                      else onSelectTab('wallets');
                      onClose();
                    }}
                    className="flex-1 min-w-[130px] sm:min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-rose-50/40 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-700 transition cursor-pointer text-right group shadow-2xs shrink-0"
                  >
                    <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">تحويل كاش</div>
                      <div className="text-[10.5px] text-rose-700 dark:text-rose-400 truncate">سحب وإيداع</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab('fawry');
                      onClose();
                    }}
                    className="flex-1 min-w-[130px] sm:min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-amber-50/40 hover:bg-amber-50 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 hover:border-amber-300 dark:hover:border-amber-700 transition cursor-pointer text-right group shadow-2xs shrink-0"
                  >
                    <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">خدمات فوري</div>
                      <div className="text-[10.5px] text-amber-700 dark:text-amber-400 truncate">شحن وفواتير</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenQuickRepair) onOpenQuickRepair();
                      else onSelectTab('maintenance');
                      onClose();
                    }}
                    className="flex-1 min-w-[130px] sm:min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-blue-50/40 hover:bg-blue-50 dark:bg-blue-950/20 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-700 transition cursor-pointer text-right group shadow-2xs shrink-0"
                  >
                    <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">استلام صيانة</div>
                      <div className="text-[10.5px] text-blue-700 dark:text-blue-400 truncate">تذكرة إصلاح</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab('expenses');
                      onClose();
                    }}
                    className="flex-1 min-w-[130px] sm:min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-violet-50/40 hover:bg-violet-50 dark:bg-violet-950/20 dark:hover:bg-violet-950/40 hover:border-violet-300 dark:hover:border-violet-700 transition cursor-pointer text-right group shadow-2xs shrink-0"
                  >
                    <div className="w-8 h-8 rounded-xl bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">تسجيل مصروف</div>
                      <div className="text-[10.5px] text-violet-700 dark:text-violet-400 truncate">نثريات وفواتير</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsCloudModalOpen(true);
                      onClose();
                    }}
                    className="flex-1 min-w-[130px] sm:min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-teal-50/40 hover:bg-teal-50 dark:bg-teal-950/20 dark:hover:bg-teal-950/40 hover:border-teal-300 dark:hover:border-teal-700 transition cursor-pointer text-right group shadow-2xs shrink-0"
                  >
                    <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Cloud className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">مزامنة سحابية</div>
                      <div className="text-[10.5px] text-teal-700 dark:text-teal-400 truncate">نسخ احتياطي</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Categorized Sections Grid (The Comprehensive Navigation Board) */}
              <div className="space-y-6 pt-1">
                {systemCategories.map((cat, catIdx) => (
                  <div key={catIdx} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 px-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">
                          {cat.name}
                        </h4>
                        <span className="text-xs text-slate-400 font-normal hidden sm:inline">
                          — {cat.description}
                        </span>
                      </div>
                      <span className="text-2xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                        {cat.items.length} أقسام
                      </span>
                    </div>

                    {/* Exactly 5 items per row on Desktop: lg:grid-cols-5 */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                      {cat.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleItemClick(item)}
                            className="group relative flex flex-col justify-between p-3.5 sm:p-4 rounded-2xl border text-right transition-all duration-200 cursor-pointer bg-slate-50/70 hover:bg-white dark:bg-slate-850 dark:hover:bg-slate-800 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] min-h-[110px]"
                          >
                            <div className="flex items-start justify-between gap-2 mb-2 w-full">
                              <div
                                className={`w-9 h-9 rounded-xl ${item.iconBg} ${item.iconColor} flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}
                              >
                                <Icon className="w-5 h-5" />
                              </div>

                              {item.badge && (
                                <span
                                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                                    item.badgeColor ||
                                    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </div>

                            <div className="w-full">
                              <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors leading-tight">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-1 font-medium">
                                {item.subtitle}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Case 2: When user IS searching -> Show Matching Sections, Customers, Products */}
          {hasSearchQuery && (
            <div className="space-y-6">
              {/* Matching Sections */}
              {filteredSections.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 px-1">
                    <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span>أقسام ووظائف النظام المطابقة</span>
                      <span className="text-2xs font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 rounded-md">
                        {filteredSections.length}
                      </span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {filteredSections.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleItemClick(item)}
                          className="group relative flex flex-col justify-between p-3.5 sm:p-4 rounded-2xl border text-right transition-all duration-200 cursor-pointer bg-white hover:bg-slate-50 dark:bg-slate-850 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-600 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] min-h-[110px]"
                        >
                          <div className="flex items-start justify-between gap-2 mb-2 w-full">
                            <div
                              className={`w-9 h-9 rounded-xl ${item.iconBg} ${item.iconColor} flex items-center justify-center shrink-0`}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="text-2xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                              {item.category}
                            </span>
                          </div>

                          <div className="w-full">
                            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors leading-tight">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-1 font-medium">
                              {item.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Matching Customers */}
              {filteredCustomers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 px-1">
                    <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span>العملاء والحسابات</span>
                      <span className="text-2xs font-bold text-cyan-700 bg-cyan-50 dark:bg-cyan-950/60 dark:text-cyan-300 px-2 py-0.5 rounded-md">
                        {filteredCustomers.length}
                      </span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('customers');
                        onClose();
                      }}
                      className="text-xs font-bold text-cyan-600 hover:text-cyan-700 flex items-center gap-1 cursor-pointer"
                    >
                      <span>عرض الكل في قسم العملاء</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onSelectTab('customers');
                          onClose();
                        }}
                        className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 transition text-right cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-600 dark:bg-cyan-950/50 dark:text-cyan-300 flex items-center justify-center shrink-0">
                            <Users className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">
                              {c.name}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">
                              {c.phone || 'بدون هاتف'}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg shrink-0">
                          مديونية: {c.balanceDebt || 0} ج.م
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Matching Products */}
              {filteredProducts.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 px-1">
                    <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span>الأصناف والمخزون</span>
                      <span className="text-2xs font-bold text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300 px-2 py-0.5 rounded-md">
                        {filteredProducts.length}
                      </span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('inventory');
                        onClose();
                      }}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                    >
                      <span>عرض الكل في قسم المخزون</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectTab('inventory');
                          onClose();
                        }}
                        className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 transition text-right cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300 flex items-center justify-center shrink-0">
                            <Boxes className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">
                              كود: {p.barcode || '—'}
                            </div>
                          </div>
                        </div>
                        <div className="text-left shrink-0">
                          <div className="text-xs font-black text-emerald-600 font-mono">
                            {p.sellingPrice} ج.م
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium">
                            رصيد: {p.stockQuantity}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* No Search Results */}
              {!hasSearchResults && (
                <div className="py-14 flex flex-col items-center justify-center text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                    <Search className="w-7 h-7" />
                  </div>
                  <div>
                    <h5 className="text-sm font-black text-slate-800 dark:text-slate-200">
                      لم يتم العثور على أي نتائج مطابقة لـ "{query}"
                    </h5>
                    <p className="text-xs text-slate-400 mt-1 max-w-sm">
                      تأكد من كتابة الكلمات بشكل صحيح، أو ابحث باسم القسم، العميل، الصنف، أو وظيفة بالنظام
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 font-bold text-xs transition cursor-pointer"
                  >
                    مسح البحث وإظهار كافة الأقسام
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Navigation Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-2xs text-slate-400 font-medium">
          <div className="flex items-center gap-2">
            <span>💡 تلميح: انقر على أي كارت للانتقال المباشر للقسم</span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">اضغط ESC أو انقر خارج النافذة للإغلاق السريع</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-600 dark:text-slate-400">
              الهلال ستور ERP • لوحة التحكم والتنقل الشاملة (20 قسماً ووظيفة)
            </span>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
