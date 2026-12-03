import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  ShoppingCart,
  Wallet,
  Zap,
  Wrench,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ChevronLeft,
  Calendar,
  Clock,
  Eye,
  EyeOff,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { FastBalanceTransferModal } from './FastBalanceTransferModal';
import { getLocalDateISO } from '../utils/date';

interface DashboardProps {
  onOpenQuickSale?: () => void;
  onOpenQuickWallet?: () => void;
  onOpenQuickRepair?: () => void;
  onOpenAI?: () => void;
}

const TX_TYPE_META: Record<
  string,
  { label: string; badgeClass: string; isOutflow?: boolean }
> = {
  sale: {
    label: 'بيع كاش',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25',
  },
  cash_in: {
    label: 'إيداع محفظة',
    badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25',
  },
  cash_out: {
    label: 'سحب كاش',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/25',
    isOutflow: true,
  },
  transfer: {
    label: 'تحويل أرصدة',
    badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25',
  },
  fawry: {
    label: 'خدمة فوري',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/25',
  },
  maintenance: {
    label: 'استلام صيانة',
    badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/25',
  },
  debt_payment: {
    label: 'تحصيل مديونية',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25',
  },
  expense: {
    label: 'مصروف',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25',
    isOutflow: true,
  },
  purchase: {
    label: 'مشتريات',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25',
    isOutflow: true,
  },
  sale_return: {
    label: 'مرتجع بيع',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25',
    isOutflow: true,
  },
};

export const Dashboard: React.FC<DashboardProps> = ({
  onOpenQuickSale,
  onOpenQuickWallet,
  onOpenQuickRepair,
}) => {
  const {
    accounts,
    salesInvoices,
    expenses,
    transactions,
    setActiveTab,
    theme,
  } = useStore();

  const isDark = theme === 'dark';

  // Privacy toggle (Hide / Show numbers)
  const [hideNumbers, setHideNumbers] = useState<boolean>(() => {
    return localStorage.getItem('elhelal_hide_numbers') === 'true';
  });
  const [isFastTransferOpen, setIsFastTransferOpen] = useState(false);

  const toggleHideNumbers = () => {
    setHideNumbers((prev) => {
      const next = !prev;
      localStorage.setItem('elhelal_hide_numbers', String(next));
      return next;
    });
  };

  const formatNumber = (num: number): string => {
    if (hideNumbers) return '••••••';
    const valid = Number(num);
    if (isNaN(valid)) return '0';
    return Math.round(valid).toLocaleString('en-US');
  };

  // Live Clock & Arabic Date
  const [currentTimeStr, setCurrentTimeStr] = useState<string>(() =>
    new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true })
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTimeStr(
        new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true })
      );
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const currentDateStr = useMemo(
    () =>
      new Date().toLocaleDateString('ar-EG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    []
  );

  const todayStr = useMemo(() => getLocalDateISO(), []);

  // Real Account Balances (active, non-personal business accounts)
  const liquidityStats = useMemo(() => {
    const activeBiz = accounts.filter((a) => !a.isArchived && !a.isPersonal);
    const cashBalance = activeBiz
      .filter((a) => a.type === 'cash')
      .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

    const vodafoneBalance = activeBiz
      .filter((a) => a.type === 'vodafone_cash')
      .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

    const instapayBalance = activeBiz
      .filter((a) => a.type === 'instapay')
      .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

    const bankBalance = activeBiz
      .filter((a) => a.type === 'bank')
      .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

    const walletsBalance = vodafoneBalance + instapayBalance + bankBalance;

    const fawryBalance = activeBiz
      .filter((a) =>
        ['fawry', 'fawry_main', 'fawry_hawa', 'fawry_cashout', 'fawry_yellow'].includes(a.type)
      )
      .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

    const totalLiquidity = cashBalance + walletsBalance + fawryBalance;

    return {
      cashBalance,
      walletsBalance,
      vodafoneBalance,
      instapayBalance,
      fawryBalance,
      totalLiquidity,
    };
  }, [accounts]);

  // Today's Commissions (Transfers + Fawry) & Today's Sales / Net Profit
  const todayMetrics = useMemo(() => {
    const txCommission = transactions
      .filter((t) => {
        const d = t.date || t.createdAt || '';
        return (
          d.startsWith(todayStr) &&
          !t.isRolledBack &&
          !t.isPersonal &&
          t.status !== 'cancelled' &&
          ['cash_in', 'cash_out', 'transfer', 'fawry'].includes(t.type)
        );
      })
      .reduce((sum, t) => sum + Math.max(0, Number(t.commission ?? t.netProfit ?? 0)), 0);

    const todayInvoices = salesInvoices.filter(
      (inv) => (inv.date || '').startsWith(todayStr) && !inv.isReturned
    );
    const todaySales = todayInvoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
    const todayInvoiceProfit = todayInvoices.reduce((sum, inv) => sum + (Number(inv.profit) || 0), 0);
    const todayExpenses = expenses
      .filter(
        (e) =>
          (e.date || '').startsWith(todayStr) &&
          e.status !== 'cancelled' &&
          !e.isPreOpening &&
          (!e.accountingType || e.accountingType === 'operating')
      )
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    return {
      todayCommissions: txCommission,
      todaySales,
      todayNetProfit: Math.max(0, todayInvoiceProfit + txCommission - todayExpenses),
    };
  }, [transactions, salesInvoices, expenses, todayStr]);

  // 7-Day Cashflow & Sales Chart (Real data per day)
  const weeklyChartData = useMemo(() => {
    const arabicDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const result: Array<{ name: string; amount: number; sales: number }> = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateIso = getLocalDateISO(d);

      const daySales = salesInvoices
        .filter((inv) => (inv.date || '').startsWith(dateIso) && !inv.isReturned)
        .reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);

      const dayTxFlow = transactions
        .filter((t) => {
          const td = t.date || t.createdAt || '';
          return (
            td.startsWith(dateIso) &&
            !t.isRolledBack &&
            !t.isPersonal &&
            t.status !== 'cancelled' &&
            ['cash_in', 'cash_out', 'fawry', 'maintenance', 'debt_payment'].includes(t.type)
          );
        })
        .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);

      result.push({
        name: arabicDays[d.getDay()],
        amount: Math.round(daySales + dayTxFlow),
        sales: Math.round(daySales),
      });
    }

    return result;
  }, [salesInvoices, transactions]);

  const weeklyTotalFlow = useMemo(
    () => weeklyChartData.reduce((sum, d) => sum + d.amount, 0),
    [weeklyChartData]
  );

  // Recent Operations Table (Live from transactions, invoices & expenses)
  const recentOperations = useMemo(() => {
    const rows: Array<{
      id: string;
      sortKey: string;
      timeLabel: string;
      typeLabel: string;
      badgeClass: string;
      details: string;
      amount: number;
      isOutflow: boolean;
    }> = [];

    const formatTime = (iso: string) => {
      if (!iso) return '—';
      const parsed = new Date(iso);
      if (!isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
      }
      return iso.length >= 16 ? iso.slice(11, 16) : iso.slice(0, 10);
    };

    transactions.forEach((tx) => {
      if (tx.isRolledBack || tx.status === 'cancelled') return;
      const meta = TX_TYPE_META[tx.type] || {
        label: tx.type,
        badgeClass: 'bg-slate-500/15 text-slate-500 dark:text-slate-300 border border-slate-500/25',
      };
      const rawDate = tx.date || tx.createdAt || '';
      const detailParts = [tx.notes, tx.customerName, tx.supplierName, tx.referenceNo].filter(Boolean);
      rows.push({
        id: `tx_${tx.id}`,
        sortKey: rawDate,
        timeLabel: formatTime(rawDate),
        typeLabel: meta.label,
        badgeClass: meta.badgeClass,
        details: detailParts[0] || meta.label,
        amount: Number(tx.amount) || 0,
        isOutflow: Boolean(meta.isOutflow),
      });
    });

    salesInvoices.forEach((inv) => {
      // Avoid duplicating if a matching sale transaction exists for this invoice
      const hasLinkedTx = transactions.some((t) => t.orderId === inv.id);
      if (hasLinkedTx) return;
      const rawDate = inv.date || '';
      rows.push({
        id: `inv_${inv.id}`,
        sortKey: rawDate,
        timeLabel: formatTime(rawDate),
        typeLabel: TX_TYPE_META.sale.label,
        badgeClass: TX_TYPE_META.sale.badgeClass,
        details: `فاتورة #${inv.invoiceNumber || inv.id.slice(-4)}${inv.customerName ? ` - ${inv.customerName}` : ''}`,
        amount: Number(inv.total) || 0,
        isOutflow: false,
      });
    });

    expenses.forEach((exp) => {
      if (exp.status === 'cancelled') return;
      const rawDate = exp.date || '';
      rows.push({
        id: `exp_${exp.id}`,
        sortKey: rawDate,
        timeLabel: formatTime(rawDate),
        typeLabel: TX_TYPE_META.expense.label,
        badgeClass: TX_TYPE_META.expense.badgeClass,
        details: exp.title || 'مصروفات تشغيلية',
        amount: Number(exp.amount) || 0,
        isOutflow: true,
      });
    });

    rows.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
    return rows.slice(0, 7);
  }, [transactions, salesInvoices, expenses]);

  const quickActions = [
    {
      label: 'سحب كاش',
      icon: ArrowUpRight,
      onClick: () => (onOpenQuickWallet ? onOpenQuickWallet() : setActiveTab('wallets')),
    },
    {
      label: 'إيداع محفظة',
      icon: ArrowDownLeft,
      onClick: () => (onOpenQuickWallet ? onOpenQuickWallet() : setActiveTab('wallets')),
    },
    {
      label: 'بيع كاش',
      icon: ShoppingCart,
      onClick: () => (onOpenQuickSale ? onOpenQuickSale() : setActiveTab('pos')),
    },
    {
      label: 'نقل رصيد سريع',
      icon: ArrowLeftRight,
      onClick: () => setIsFastTransferOpen(true),
    },
    {
      label: 'استلام صيانة',
      icon: Wrench,
      onClick: () => (onOpenQuickRepair ? onOpenQuickRepair() : setActiveTab('maintenance')),
    },
    {
      label: 'شحن فوري',
      icon: Zap,
      onClick: () => setActiveTab('fawry'),
    },
  ];

  return (
    <div className="space-y-5 max-w-full font-['Cairo',sans-serif]">
      {/* Page Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              لوحة التحكم
            </h1>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              • إدارة الخزنة، المحافظ، والعمليات اليومية
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 dark:text-slate-400 font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>{currentDateStr}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Clock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>{currentTimeStr}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleHideNumbers}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-[#242938] text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-amber-500/40 transition cursor-pointer"
          title={hideNumbers ? 'إظهار الأرقام' : 'إخفاء الأرقام للخصوصية'}
        >
          {hideNumbers ? (
            <EyeOff className="w-3.5 h-3.5 text-rose-500" />
          ) : (
            <Eye className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          )}
          <span>{hideNumbers ? 'الأرقام مخفية' : 'إخفاء الأرقام'}</span>
        </button>
      </div>

      {/* 1. Five KPI Liquidity Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Card 1: رصيد الخزنة (الدرج) */}
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className="text-right bg-white dark:bg-[#141720] hover:border-amber-500/40 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-[#222736] transition-all cursor-pointer flex flex-col justify-between min-h-[118px]"
        >
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            رصيد الخزنة (الدرج)
          </span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              {formatNumber(liquidityStats.cashBalance)}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
          </div>
          <span className="mt-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            السيولة النقدية بالمحل
          </span>
        </button>

        {/* Card 2: رصيد المحافظ */}
        <button
          type="button"
          onClick={() => setActiveTab('wallets')}
          className="text-right bg-white dark:bg-[#141720] hover:border-amber-500/40 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-[#222736] transition-all cursor-pointer flex flex-col justify-between min-h-[118px]"
        >
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">رصيد المحافظ</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              {formatNumber(liquidityStats.walletsBalance)}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
          </div>
          <span className="mt-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 truncate">
            فودافون ({formatNumber(liquidityStats.vodafoneBalance)}) • إنستاباي ({formatNumber(liquidityStats.instapayBalance)})
          </span>
        </button>

        {/* Card 3: عمولة تحويلات اليوم */}
        <button
          type="button"
          onClick={() => setActiveTab('commissions')}
          className="text-right bg-white dark:bg-[#141720] hover:border-amber-500/40 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-[#222736] transition-all cursor-pointer flex flex-col justify-between min-h-[118px]"
        >
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            عمولة تحويلات اليوم
          </span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              {formatNumber(todayMetrics.todayCommissions)}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
          </div>
          <span className="mt-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            مبيعات اليوم: {formatNumber(todayMetrics.todaySales)} ج.م
          </span>
        </button>

        {/* Card 4: أرصدة فوري */}
        <button
          type="button"
          onClick={() => setActiveTab('fawry')}
          className="text-right bg-white dark:bg-[#141720] hover:border-amber-500/40 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-[#222736] transition-all cursor-pointer flex flex-col justify-between min-h-[118px]"
        >
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">أرصدة فوري</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              {formatNumber(liquidityStats.fawryBalance)}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
          </div>
          <span className="mt-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            حسابات الماكينة والكروت
          </span>
        </button>

        {/* Card 5: Highlighted Gold Card — إجمالي السيولة المتاحة */}
        <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#f6d977] via-[#eab308] to-[#c78b0c] text-[#111319] shadow-lg shadow-amber-500/15 flex flex-col justify-between min-h-[118px]">
          <span className="text-xs font-extrabold text-[#111319]/80">
            إجمالي السيولة المتاحة
          </span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-black text-[#111319]">
              {formatNumber(liquidityStats.totalLiquidity)}
            </span>
            <span className="text-xs font-black text-[#111319]/85">ج.م</span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-[11px] font-extrabold text-[#111319]/85">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>صافي أرباح اليوم: {formatNumber(todayMetrics.todayNetProfit)} ج.م</span>
          </div>
        </div>
      </div>

      {/* 2. Middle Row: 7-Day Cashflow Chart + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Right (7 cols): حركة الخزنة آخر 7 أيام */}
        <div className="lg:col-span-7 bg-white dark:bg-[#141720] rounded-2xl p-5 border border-slate-200 dark:border-[#222736] flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                حركة الخزنة آخر 7 أيام
              </h2>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-xl font-black text-amber-600 dark:text-amber-400">
                  {formatNumber(weeklyTotalFlow)}
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  ج.م إجمالي الأسبوع
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 flex items-center gap-1 transition cursor-pointer"
            >
              <span>التقارير</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklyChartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f2d06b" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#a16207" stopOpacity={0.35} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? '#222736' : '#f1f5f9'}
                />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: 'bold' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : String(val))}
                  tick={{ fill: isDark ? '#64748b' : '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(234,179,8,0.06)' : 'rgba(234,179,8,0.1)' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="bg-[#11131a] text-white p-3 rounded-xl shadow-2xl text-xs text-right border border-amber-500/30 space-y-1">
                          <p className="font-bold text-slate-300">{d.name}</p>
                          <p className="text-amber-400 font-mono font-bold">
                            الحركة الكلية: {formatNumber(d.amount)} ج.م
                          </p>
                          <p className="text-emerald-400 font-mono font-bold">
                            المبيعات: {formatNumber(d.sales)} ج.م
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar
                  dataKey="amount"
                  fill="url(#goldBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                />
                <Line
                  type="monotone"
                  dataKey="amount"
                  stroke="#f5d56e"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#f5d56e', stroke: '#141720', strokeWidth: 1.5 }}
                  activeDot={{ r: 5.5, fill: '#eab308', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Left (5 cols): العمليات السريعة */}
        <div className="lg:col-span-5 bg-white dark:bg-[#141720] rounded-2xl p-5 border border-slate-200 dark:border-[#222736] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              العمليات السريعة
            </h2>
            <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              وصول سريع
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 flex-1">
            {quickActions.map((act) => {
              const IconComp = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="bg-slate-50 dark:bg-[#191d28] hover:bg-amber-500/10 dark:hover:bg-[#1f2433] border border-slate-200 dark:border-[#252b3b] hover:border-amber-500/45 rounded-xl p-3.5 flex flex-col items-center justify-center gap-2 text-center transition-all group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#13161f] border border-slate-200 dark:border-[#2a3042] group-hover:border-amber-500/40 text-slate-600 dark:text-amber-400 flex items-center justify-center transition-colors">
                    <IconComp className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                    {act.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Bottom Full-Width Table: آخر العمليات */}
      <div className="bg-white dark:bg-[#141720] rounded-2xl p-5 border border-slate-200 dark:border-[#222736] space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#202532]">
          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            آخر العمليات
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('audit_log')}
            className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 flex items-center gap-1 transition cursor-pointer"
          >
            <span>كل العمليات</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentOperations.length === 0 ? (
          <div className="py-10 text-center text-xs font-semibold text-slate-400 dark:text-slate-500">
            لا توجد عمليات مسجلة بعد — ابدأ بإنشاء فاتورة بيع أو حركة محفظة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="text-slate-400 dark:text-slate-500 font-bold border-b border-slate-100 dark:border-[#202532]">
                  <th className="py-2.5 px-2">الوقت</th>
                  <th className="py-2.5 px-2">النوع</th>
                  <th className="py-2.5 px-2">التفاصيل</th>
                  <th className="py-2.5 px-2 text-left">المبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1e2330] font-medium">
                {recentOperations.map((op) => (
                  <tr
                    key={op.id}
                    className="hover:bg-slate-50 dark:hover:bg-[#191d28] transition-colors"
                  >
                    <td className="py-3 px-2 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                      {op.timeLabel}
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${op.badgeClass}`}
                      >
                        {op.typeLabel}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-slate-800 dark:text-slate-200 font-bold max-w-[260px] truncate">
                      {op.details}
                    </td>
                    <td
                      className={`py-3 px-2 text-left font-mono font-black whitespace-nowrap ${
                        op.isOutflow
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {hideNumbers
                        ? '••••••'
                        : `${op.isOutflow ? '-' : '+'}${formatNumber(op.amount)} ج.م`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fast Balance Transfer Modal */}
      <FastBalanceTransferModal
        isOpen={isFastTransferOpen}
        onClose={() => setIsFastTransferOpen(false)}
      />
    </div>
  );
};
