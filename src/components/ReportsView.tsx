import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Transaction } from '../types';
import {
  BarChart3,
  TrendingUp,
  Receipt,
  Download,
  Printer,
  Calendar,
  DollarSign,
  Coins,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  Wrench,
  Boxes,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Layers,
  Landmark,
  Users,
  History,
} from 'lucide-react';
import { HistoricalPaymentsReportView } from './HistoricalPaymentsReportView';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

export const ReportsView: React.FC = () => {
  const {
    salesInvoices,
    purchaseInvoices,
    transactions,
    maintenanceOrders,
    expenses,
    products,
    accounts,
    customers,
    suppliers,
    currentUser,
    dateFilter,
    setDateFilter,
  } = useStore();

  const [activeReportTab, setActiveReportTab] = useState<'charts' | 'pnl' | 'cfo_advisor' | 'sales' | 'inventory' | 'historical'>('charts');
  const [chartMode, setChartMode] = useState<'area' | 'bar' | 'cumulative'>('area');

  // Month & Year for the Daily Analytics
  const today = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());

  if (!currentUser.permissions.canViewProfits && currentUser.role !== 'admin') {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center max-w-xl mx-auto space-y-4">
        <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-white">صلاحية محجوبة عن حساب الموظف</h2>
        <p className="text-xs text-slate-400">
          وفق ضوابط الأمان المحاسبية للنظام، الاطلاع على تقارير صافي الأرباح وقوائم الدخل مقتصر على حساب المالك أو المدير.
        </p>
      </div>
    );
  }

  // Safe Date Parser
  const parseDateSafe = (d: any): Date | null => {
    if (!d) return null;
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? null : dt;
  };

  // Calculations for current date filter (for traditional tabs)
  const filterByDate = (dateStr: string) => {
    if (dateFilter === 'all') return true;
    const itemDate = new Date(dateStr);
    const now = new Date();

    if (dateFilter === 'today') {
      return (
        itemDate.getFullYear() === now.getFullYear() &&
        itemDate.getMonth() === now.getMonth() &&
        itemDate.getDate() === now.getDate()
      );
    }
    if (dateFilter === 'week') {
      const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return itemDate >= oneWeekAgo;
    }
    if (dateFilter === 'month') {
      return (
        itemDate.getFullYear() === now.getFullYear() &&
        itemDate.getMonth() === now.getMonth()
      );
    }
    return true;
  };

  const filteredSales = salesInvoices.filter((s) => !s.isReturned && filterByDate(s.date));
  const filteredPurchases = purchaseInvoices.filter((p) => filterByDate(p.date));
  const filteredExpenses = expenses.filter((e) => filterByDate(e.date));
  const filteredTransactions = transactions.filter((t) => filterByDate(t.date));
  const filteredMaintenance = maintenanceOrders.filter((m) => filterByDate(m.intakeDate));

  // Revenues for Traditional P&L
  const totalSalesRevenue = filteredSales.reduce((sum, s) => sum + s.total, 0);
  const totalSalesCost = filteredSales.reduce(
    (sum, s) => sum + s.items.reduce((isum, item) => isum + item.costPrice * item.quantity, 0),
    0
  );
  const grossSalesProfit = totalSalesRevenue - totalSalesCost;

  // Wallet Commissions
  const walletProfits = filteredTransactions
    .filter(
      (t) =>
        !t.isRolledBack &&
        !t.isPersonal &&
        t.status !== 'cancelled' &&
        (t.type === 'cash_in' || t.type === 'cash_out' || t.type === 'fawry') &&
        t.netProfit
    )
    .reduce((sum, t) => sum + (t.netProfit || 0), 0);

  // Maintenance Profit
  const maintenanceRevenues = filteredMaintenance.reduce(
    (sum, m) =>
      sum +
      (m.status === 'cancelled'
        ? Number(m.cancellation?.customerKeptAmount || 0)
        : Number(m.customerPrice || 0)),
    0
  );
  const maintenanceProfits = filteredMaintenance.reduce((sum, m) => sum + Number(m.profit || 0), 0);

  // Total Gross Revenue & Profit
  const totalGrossProfits = grossSalesProfit + walletProfits + maintenanceProfits;

  // Operating Expenses
  const operatingExpensesList = filteredExpenses.filter(
    (e) => (!e.accountingType || e.accountingType === 'operating') && e.status !== 'cancelled' && !e.isPreOpening
  );
  const totalOperatingExpenses = operatingExpensesList.reduce((sum, e) => sum + e.amount, 0);

  const personalDrawings = filteredExpenses
    .filter((e) => e.accountingType === 'personal_drawing' && e.status !== 'cancelled' && !e.isPreOpening)
    .reduce((sum, e) => sum + e.amount, 0);

  const netOperatingProfit = totalGrossProfits - totalOperatingExpenses;
  const netCashSurplusAfterDrawings = netOperatingProfit - personalDrawings;

  // Inventory Valuation
  const activeProductsForValuation = products.filter((p) => !p.isArchived);
  const totalInventoryCost = activeProductsForValuation.reduce((sum, p) => sum + p.purchaseCost * p.stockQuantity, 0);
  const totalInventoryExpectedSale = activeProductsForValuation.reduce((sum, p) => sum + p.sellingPrice * p.stockQuantity, 0);
  const expectedInventoryProfit = totalInventoryExpectedSale - totalInventoryCost;

  // Financial Position: Cash Vault, Liquidity, Receivables & Payables
  const cashVault = useMemo(
    () => accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash'),
    [accounts]
  );
  const cashVaultBalance = cashVault?.balance || 0;

  const totalActualLiquidCash = useMemo(() => {
    return accounts.reduce((sum, a) => {
      if (a.isArchived) return sum;
      return sum + (a.balance || 0);
    }, 0);
  }, [accounts]);

  const totalCustomerDebts = useMemo(
    () => customers.reduce((sum, c) => sum + (c.balanceDebt || 0), 0),
    [customers]
  );

  const totalSupplierDues = useMemo(
    () => suppliers.reduce((sum, s) => sum + (s.balanceDue || 0), 0),
    [suppliers]
  );

  // ==========================================
  // Daily Trend & Charts Engine (Current Month)
  // ==========================================
  const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const monthName = new Date(selectedYear, selectedMonth, 1).toLocaleDateString('ar-EG', {
    month: 'long',
    year: 'numeric',
  });

  const dailyChartData = useMemo(() => {
    const data: {
      day: number;
      dayLabel: string;
      dateKey: string;
      sales: number;
      salesCost: number;
      salesProfit: number;
      walletProfits: number;
      maintenanceProfits: number;
      grossProfit: number;
      operatingExpenses: number;
      netProfit: number;
      invoiceCount: number;
      cumulativeSales: number;
      cumulativeNetProfit: number;
    }[] = [];

    let runningSales = 0;
    let runningNetProfit = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      // Day sales
      const daySales = salesInvoices.filter((s) => {
        if (s.isReturned) return false;
        const dt = parseDateSafe(s.date);
        return (
          dt &&
          dt.getFullYear() === selectedYear &&
          dt.getMonth() === selectedMonth &&
          dt.getDate() === day
        );
      });

      const sales = daySales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
      const salesCost = daySales.reduce(
        (sum, s) =>
          sum +
          (s.items || []).reduce(
            (isum, it) => isum + (Number(it.costPrice || 0) * (Number(it.quantity) || 1)),
            0
          ),
        0
      );
      const salesProfit = Math.max(0, sales - salesCost);

      // Wallet / Fawry profits
      const dayWalletProfits = transactions
        .filter((t) => {
          if (t.isRolledBack || t.isPersonal || t.status === 'cancelled') return false;
          const dt = parseDateSafe(t.date || t.createdAt);
          return (
            dt &&
            dt.getFullYear() === selectedYear &&
            dt.getMonth() === selectedMonth &&
            dt.getDate() === day &&
            (t.type === 'cash_in' || t.type === 'cash_out' || t.type === 'fawry') &&
            t.netProfit
          );
        })
        .reduce((sum, t) => sum + (Number(t.netProfit) || 0), 0);

      // Maintenance profits
      const dayMaintenanceProfits = maintenanceOrders
        .filter((m) => {
          const dt = parseDateSafe(m.intakeDate || m.deliveredAt);
          return (
            dt &&
            dt.getFullYear() === selectedYear &&
            dt.getMonth() === selectedMonth &&
            dt.getDate() === day
          );
        })
        .reduce((sum, m) => sum + (Number(m.profit) || 0), 0);

      const grossProfit = salesProfit + dayWalletProfits + dayMaintenanceProfits;

      // Operating expenses
      const dayOperatingExpenses = expenses
        .filter((e) => {
          if (e.status === 'cancelled' || e.isPreOpening) return false;
          if (e.accountingType && e.accountingType !== 'operating') return false;
          const dt = parseDateSafe(e.date);
          return (
            dt &&
            dt.getFullYear() === selectedYear &&
            dt.getMonth() === selectedMonth &&
            dt.getDate() === day
          );
        })
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

      const netProfit = grossProfit - dayOperatingExpenses;

      runningSales += sales;
      runningNetProfit += netProfit;

      data.push({
        day,
        dayLabel: `${day}`,
        dateKey: `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        sales: Math.round(sales),
        salesCost: Math.round(salesCost),
        salesProfit: Math.round(salesProfit),
        walletProfits: Math.round(dayWalletProfits),
        maintenanceProfits: Math.round(dayMaintenanceProfits),
        grossProfit: Math.round(grossProfit),
        operatingExpenses: Math.round(dayOperatingExpenses),
        netProfit: Math.round(netProfit),
        invoiceCount: daySales.length,
        cumulativeSales: Math.round(runningSales),
        cumulativeNetProfit: Math.round(runningNetProfit),
      });
    }

    return data;
  }, [salesInvoices, transactions, maintenanceOrders, expenses, selectedMonth, selectedYear, daysInMonth]);

  // Month Totals & KPIs
  const monthTotalSales = dailyChartData.reduce((sum, d) => sum + d.sales, 0);
  const monthTotalCost = dailyChartData.reduce((sum, d) => sum + d.salesCost, 0);
  const monthTotalGrossProfit = dailyChartData.reduce((sum, d) => sum + d.grossProfit, 0);
  const monthTotalExpenses = dailyChartData.reduce((sum, d) => sum + d.operatingExpenses, 0);
  const monthTotalNetProfit = dailyChartData.reduce((sum, d) => sum + d.netProfit, 0);
  const monthInvoicesCount = dailyChartData.reduce((sum, d) => sum + d.invoiceCount, 0);

  const activeDaysWithSales = dailyChartData.filter((d) => d.sales > 0).length || 1;
  const avgDailySales = Math.round(monthTotalSales / activeDaysWithSales);
  const profitMargin = monthTotalSales > 0 ? ((monthTotalNetProfit / monthTotalSales) * 100).toFixed(1) : '0';

  const peakSalesDay = [...dailyChartData].sort((a, b) => b.sales - a.sales)[0];
  const peakProfitDay = [...dailyChartData].sort((a, b) => b.netProfit - a.netProfit)[0];

  // Month navigation
  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((prev) => prev - 1);
    } else {
      setSelectedMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((prev) => prev + 1);
    } else {
      setSelectedMonth((prev) => prev + 1);
    }
  };

  const handleCurrentMonth = () => {
    setSelectedMonth(today.getMonth());
    setSelectedYear(today.getFullYear());
  };

  const isCurrentMonth = selectedMonth === today.getMonth() && selectedYear === today.getFullYear();

  const handlePrintReport = () => {
    window.print();
  };

  // Custom Chart Tooltip
  const CustomChartTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900/95 border border-slate-700/80 p-3.5 rounded-xl shadow-2xl text-xs space-y-2 backdrop-blur-md min-w-[210px] text-right">
          <div className="font-bold text-white border-b border-slate-800 pb-1.5 flex items-center justify-between">
            <span className="text-teal-400 font-mono">{data.dateKey}</span>
            <span className="text-slate-400">يوم {data.day}</span>
          </div>
          <div className="flex justify-between items-center text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>المبيعات اليومية:</span>
            </span>
            <strong className="text-emerald-400 font-mono">{data.sales.toLocaleString()} ج.م</strong>
          </div>
          <div className="flex justify-between items-center text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              <span>تكلفة البضاعة:</span>
            </span>
            <span className="text-amber-300 font-mono">{data.salesCost.toLocaleString()} ج.م</span>
          </div>
          <div className="flex justify-between items-center text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
              <span>مجمل الربح:</span>
            </span>
            <span className="text-cyan-400 font-mono">{data.grossProfit.toLocaleString()} ج.م</span>
          </div>
          <div className="flex justify-between items-center text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-400"></span>
              <span>المصروفات:</span>
            </span>
            <span className="text-rose-400 font-mono">{data.operatingExpenses.toLocaleString()} ج.م</span>
          </div>
          <div className="flex justify-between items-center border-t border-slate-800 pt-1.5 font-bold text-white">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              <span>صافي الربح:</span>
            </span>
            <strong className={`font-mono ${data.netProfit >= 0 ? 'text-teal-300' : 'text-rose-400'}`}>
              {data.netProfit > 0 ? `+${data.netProfit.toLocaleString()}` : data.netProfit.toLocaleString()} ج.م
            </strong>
          </div>
          {data.invoiceCount > 0 && (
            <div className="text-[10px] text-slate-500 pt-0.5 border-t border-slate-800/60">
              عدد الفواتير المنفذة: {data.invoiceCount} فاتورة
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  // CFO & Audit Integrity checks
  const negativeAccounts = useMemo(() => accounts.filter((a) => (Number(a.balance) || 0) < 0), [accounts]);

  const duplicateAlerts = useMemo(() => {
    const alerts: Transaction[] = [];
    for (let i = 0; i < transactions.length; i++) {
      for (let j = i + 1; j < Math.min(transactions.length, i + 15); j++) {
        const t1 = transactions[i];
        const t2 = transactions[j];
        if (
          t1.id !== t2.id &&
          t1.accountId === t2.accountId &&
          Math.abs(t1.amount - t2.amount) < 0.001 &&
          t1.type === t2.type &&
          t1.date &&
          t2.date &&
          t1.date.slice(0, 16) === t2.date.slice(0, 16)
        ) {
          alerts.push(t1);
        }
      }
    }
    return alerts;
  }, [transactions]);

  const unsettledDeliveredRepairs = useMemo(() => {
    return maintenanceOrders.filter(
      (o) => o.status === 'delivered' && (Number(o.remainingAmount) || 0) > 0 && !o.customerId
    );
  }, [maintenanceOrders]);

  const totalCurrentAssets = totalActualLiquidCash + totalInventoryCost + totalCustomerDebts;
  const netShopWealth = totalCurrentAssets - totalSupplierDues;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span>التقارير المحاسبية والرسوم البيانية</span>
              <span className="text-[10px] px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full font-bold">
                تحليل يومي وشهري
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              حركة المبيعات اليومية • صافي الأرباح المحققة • تفريق الأصول والمسحوبات • قائمة الدخل (P&L)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {/* Period Selector (Traditional Tabs) */}
          {activeReportTab !== 'charts' && (
            <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-xl border border-slate-800 text-xs">
              {[
                { id: 'today', label: 'اليوم' },
                { id: 'week', label: 'الأسبوع' },
                { id: 'month', label: 'الشهر' },
                { id: 'all', label: 'الكل' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setDateFilter(p.id as any)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    dateFilter === p.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handlePrintReport}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
            title="طباعة التقرير"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 gap-2 overflow-x-auto text-xs font-bold">
        <button
          onClick={() => setActiveReportTab('charts')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 transition shrink-0 cursor-pointer ${
            activeReportTab === 'charts'
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-400" />
          <span>الرسوم البيانية وحركة الشهر اليومية</span>
        </button>

        <button
          onClick={() => setActiveReportTab('pnl')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 transition shrink-0 cursor-pointer ${
            activeReportTab === 'pnl'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Coins className="w-4 h-4 text-indigo-400" />
          <span>قائمة الأرباح والخسائر الشاملة (P&L)</span>
        </button>

        <button
          onClick={() => setActiveReportTab('cfo_advisor')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 transition shrink-0 cursor-pointer ${
            activeReportTab === 'cfo_advisor'
              ? 'border-cyan-500 text-cyan-400 bg-cyan-500/5 font-bold'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span>المدير المالي ومراقب الأخطاء</span>
        </button>

        <button
          onClick={() => setActiveReportTab('sales')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 transition shrink-0 cursor-pointer ${
            activeReportTab === 'sales'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-cyan-400" />
          <span>أرباح المبيعات وتكلفة البضاعة</span>
        </button>

        <button
          onClick={() => setActiveReportTab('inventory')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 transition shrink-0 cursor-pointer ${
            activeReportTab === 'inventory'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Boxes className="w-4 h-4 text-amber-400" />
          <span>تقرير قيمة وتقييم المخزون</span>
        </button>

        <button
          onClick={() => setActiveReportTab('historical')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 transition shrink-0 cursor-pointer ${
            activeReportTab === 'historical'
              ? 'border-teal-500 text-teal-400 bg-teal-500/5 font-bold'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <History className="w-4 h-4 text-teal-400" />
          <span>المصاريف والمدفوعات التاريخية</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: INTERACTIVE DAILY CHARTS & RECHARTS ANALYTICS */}
      {/* ======================================================== */}
      {activeReportTab === 'charts' && (
        <div className="space-y-6">
          {/* Month Selector Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-400" />
              <div>
                <span className="text-xs text-slate-400 block">عرض حركة مبيعات وأرباح:</span>
                <strong className="text-base text-white font-black">{monthName}</strong>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 hover:bg-slate-800 text-slate-300 rounded-lg transition cursor-pointer"
                  title="الشهر السابق"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleCurrentMonth}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isCurrentMonth ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  الشهر الحالي
                </button>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 hover:bg-slate-800 text-slate-300 rounded-lg transition cursor-pointer"
                  title="الشهر التالي"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              {/* Chart Mode Toggle */}
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setChartMode('area')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    chartMode === 'area' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  مساحي انسيابي
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('bar')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    chartMode === 'bar' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  أعمدة مقارنة
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('cumulative')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    chartMode === 'cumulative' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  النمو التراكمي
                </button>
              </div>
            </div>
          </div>

          {/* Month Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {/* 1. Total Sales */}
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500"></div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block mb-1">إجمالي مبيعات الشهر:</span>
                <div className="text-lg sm:text-xl font-black text-white font-mono">
                  {monthTotalSales.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
                </div>
              </div>
              <div className="text-[10px] text-emerald-400 mt-2 flex items-center justify-between font-bold">
                <span className="flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  <span>{monthInvoicesCount} فاتورة بيع</span>
                </span>
                <span className="text-slate-400 font-normal font-mono">متوسط: {avgDailySales.toLocaleString()} ج.م</span>
              </div>
            </div>

            {/* 2. Net Profit */}
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-indigo-500"></div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block mb-1">صافي أرباح الشهر:</span>
                <div className="text-lg sm:text-xl font-black text-teal-300 font-mono">
                  {monthTotalNetProfit > 0 ? `+${monthTotalNetProfit.toLocaleString()}` : monthTotalNetProfit.toLocaleString()}{' '}
                  <span className="text-xs font-normal text-slate-400">ج.م</span>
                </div>
              </div>
              <div className="text-[10px] text-teal-400 mt-2 flex items-center justify-between font-bold">
                <span className="flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" />
                  <span>هامش الربح: {profitMargin}%</span>
                </span>
                <span className="text-rose-400 font-normal font-mono">مصروفات: {monthTotalExpenses.toLocaleString()} ج.م</span>
              </div>
            </div>

            {/* 3. Cash Vault & Liquidity */}
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-teal-500"></div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block mb-1">رصيد الخزنة (الدرج):</span>
                <div className="text-lg sm:text-xl font-black text-teal-300 font-mono">
                  {cashVaultBalance.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
                </div>
              </div>
              <div className="text-[10px] text-slate-400 mt-2 flex items-center justify-between">
                <span className="flex items-center gap-1 font-semibold text-teal-400">
                  <Landmark className="w-3 h-3" />
                  <span>كاش سائل</span>
                </span>
                <span className="font-mono">السيولة: {totalActualLiquidCash.toLocaleString()} ج.م</span>
              </div>
            </div>

            {/* 4. Customer Debts & Supplier Dues */}
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-amber-500"></div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block mb-1">مديونيات العملاء:</span>
                <div className="text-lg sm:text-xl font-black text-amber-300 font-mono">
                  {totalCustomerDebts.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
                </div>
              </div>
              <div className="text-[10px] text-slate-400 mt-2 flex items-center justify-between">
                <span className="flex items-center gap-1 font-semibold text-amber-400">
                  <Users className="w-3 h-3" />
                  <span>مستحق للتحصيل</span>
                </span>
                <span className="font-mono">موردين: {totalSupplierDues.toLocaleString()} ج.م</span>
              </div>
            </div>
          </div>

          {/* Main Chart Container */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-black text-white">
                  {chartMode === 'area' && 'المنحنى الانسيابي لحركة المبيعات وصافي الأرباح اليومية'}
                  {chartMode === 'bar' && 'مقارنة إيرادات المبيعات مقابل تكلفة البضاعة وصافي الربح يومياً'}
                  {chartMode === 'cumulative' && 'مسار النمو التراكمي للمبيعات والأرباح على مدار الشهر'}
                </h3>
              </div>

              <div className="flex items-center gap-4 text-xs font-bold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
                  <span>المبيعات</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-indigo-500"></span>
                  <span>صافي الربح</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500"></span>
                  <span>المصروفات</span>
                </span>
              </div>
            </div>

            {/* Recharts Render */}
            <div className="w-full h-80 sm:h-96 min-w-0" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'area' ? (
                  <AreaChart data={dailyChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.6} />
                    <XAxis
                      dataKey="day"
                      stroke="#64748b"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                      tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                    />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      name="المبيعات"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#salesGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="netProfit"
                      name="صافي الربح"
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#profitGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="operatingExpenses"
                      name="المصروفات"
                      stroke="#f43f5e"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fillOpacity={1}
                      fill="url(#expGrad)"
                    />
                  </AreaChart>
                ) : chartMode === 'bar' ? (
                  <BarChart data={dailyChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.6} />
                    <XAxis
                      dataKey="day"
                      stroke="#64748b"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                      tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                    />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Bar dataKey="sales" name="المبيعات" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="salesCost" name="التكلفة" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="netProfit" name="صافي الربح" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                ) : (
                  <LineChart data={dailyChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.6} />
                    <XAxis
                      dataKey="day"
                      stroke="#64748b"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                      tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                    />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Line
                      type="monotone"
                      dataKey="cumulativeSales"
                      name="المبيعات التراكمية"
                      stroke="#10b981"
                      strokeWidth={3}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="cumulativeNetProfit"
                      name="صافي الأرباح التراكمية"
                      stroke="#6366f1"
                      strokeWidth={3}
                      dot={false}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Daily Breakdown Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <h4 className="text-xs font-black text-white">
                  جدول تفاصيل الحركة اليومية لشهر {monthName}
                </h4>
              </div>
              <span className="text-[11px] text-slate-400">
                إجمالي الأيام: {daysInMonth} يوم
              </span>
            </div>

            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full text-xs text-right min-w-[700px]">
                <thead className="bg-slate-950/60 text-slate-400 text-[11px] border-b border-slate-800">
                  <tr>
                    <th className="p-2.5">اليوم والتاريخ</th>
                    <th className="p-2.5 text-center">الفواتير</th>
                    <th className="p-2.5 text-center">المبيعات</th>
                    <th className="p-2.5 text-center">تكلفة البضاعة</th>
                    <th className="p-2.5 text-center">عمولات المحافظ/فوري</th>
                    <th className="p-2.5 text-center">أرباح الصيانة</th>
                    <th className="p-2.5 text-center">المصروفات</th>
                    <th className="p-2.5 text-center">صافي الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {dailyChartData.map((d) => (
                    <tr
                      key={d.day}
                      className={`hover:bg-slate-800/40 transition ${
                        d.sales > 0 || d.netProfit !== 0 ? 'text-slate-200' : 'text-slate-600'
                      }`}
                    >
                      <td className="p-2.5 font-sans font-bold text-white flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-slate-800 text-slate-300 flex items-center justify-center text-[10px]">
                          {d.day}
                        </span>
                        <span>{d.dateKey}</span>
                      </td>
                      <td className="p-2.5 text-center">{d.invoiceCount > 0 ? d.invoiceCount : '-'}</td>
                      <td className="p-2.5 text-center text-emerald-400 font-bold">
                        {d.sales > 0 ? `${d.sales.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="p-2.5 text-center text-slate-400">
                        {d.salesCost > 0 ? `${d.salesCost.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="p-2.5 text-center text-cyan-400">
                        {d.walletProfits > 0 ? `+${d.walletProfits.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="p-2.5 text-center text-indigo-400">
                        {d.maintenanceProfits > 0 ? `+${d.maintenanceProfits.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="p-2.5 text-center text-rose-400">
                        {d.operatingExpenses > 0 ? `${d.operatingExpenses.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="p-2.5 text-center font-bold">
                        {d.netProfit !== 0 ? (
                          <span className={d.netProfit > 0 ? 'text-teal-300' : 'text-rose-400'}>
                            {d.netProfit > 0 ? `+${d.netProfit.toLocaleString()}` : d.netProfit.toLocaleString()} ج.م
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: P&L Statement */}
      {/* ======================================================== */}
      {activeReportTab === 'pnl' && (
        <div className="bg-slate-900 rounded-3xl border border-slate-800 p-6 space-y-6 shadow-sm">
          <div className="border-b border-slate-800 pb-4">
            <h3 className="text-base font-black text-white">
              قائمة الدخل والأرباح الصافية لمحل الهلال ستور
            </h3>
            <span className="text-xs text-slate-400">
              الفترة المحددة: {dateFilter === 'today' ? 'اليوم' : dateFilter === 'week' ? 'آخر 7 أيام' : dateFilter === 'month' ? 'هذا الشهر' : 'كل الفترات'}
            </span>
          </div>

          {/* Core P&L Breakdown */}
          <div className="space-y-4 text-xs">
            {/* 1. Revenues Section */}
            <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 space-y-2.5">
              <span className="font-bold text-emerald-400 text-sm block">1. إيرادات النشاط التشغيلي:</span>
              <div className="flex items-center justify-between text-slate-300">
                <span>إجمالي مبيعات البضاعة والإكسسوارات والهواتف:</span>
                <span className="font-mono font-bold text-white text-sm">{totalSalesRevenue.toLocaleString()} ج.م</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>يُخصم: تكلفة البضاعة المباعة (سعر شراء الأصناف):</span>
                <span className="font-mono text-rose-400">-{totalSalesCost.toLocaleString()} ج.م</span>
              </div>
              <div className="border-t border-slate-800/80 pt-2 flex items-center justify-between text-emerald-400 font-bold">
                <span>مجمل ربح مبيعات البضاعة:</span>
                <span className="font-mono text-sm">+{grossSalesProfit.toLocaleString()} ج.م</span>
              </div>
              <div className="flex items-center justify-between text-slate-300 pt-1">
                <span>صافي عمولات تحويلات المحافظ (فودافون كاش وإنستاباي وفوري):</span>
                <span className="font-mono font-bold text-cyan-400">+{walletProfits.toLocaleString()} ج.م</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>أرباح خدمات الصيانة والإصلاح (بعد خصم تكلفة قطع الغيار):</span>
                <span className="font-mono font-bold text-cyan-400">+{maintenanceProfits.toLocaleString()} ج.م</span>
              </div>
              <div className="border-t border-slate-800 pt-2 flex items-center justify-between text-white font-black text-sm">
                <span>إجمالي الأرباح التشغيلية المجملة (Gross Profit):</span>
                <span className="font-mono text-emerald-400 text-base">+{totalGrossProfits.toLocaleString()} ج.م</span>
              </div>
            </div>

            {/* 2. Expenses Section */}
            <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 space-y-2.5">
              <span className="font-bold text-rose-400 text-sm block">2. مصروفات التشغيل الدورية المخصومة من الأرباح:</span>
              <div className="flex items-center justify-between text-slate-300">
                <span>مصروفات النشاط الدورية (إيجار، كهرباء، نظافة، بوفيه، مرتبات، صيانة محل):</span>
                <span className="font-mono text-rose-400 font-bold">-{totalOperatingExpenses.toLocaleString()} ج.م</span>
              </div>
              <p className="text-[11px] text-slate-500">
                * تم استبعاد الأصول الثابتة والمسحوبات الشخصية وتأمينات الماكينات المستردة من قائمة الأرباح طبقاً للمعايير المحاسبية.
              </p>
            </div>

            {/* 3. Final Net Operating Profit */}
            <div className="bg-emerald-500/10 border border-emerald-500/30 p-5 rounded-2xl space-y-2 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-emerald-300 font-bold block">صافي ربح النشاط الفعلي (Net Operating Profit):</span>
                  <span className="text-[11px] text-slate-400">
                    المعادلة: الأرباح المجملة ({totalGrossProfits.toLocaleString()} ج.م) - مصروفات التشغيل ({totalOperatingExpenses.toLocaleString()} ج.م)
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono text-emerald-400">
                  {netOperatingProfit > 0 ? `+${netOperatingProfit.toLocaleString()}` : netOperatingProfit.toLocaleString()} ج.م
                </div>
              </div>
            </div>

            {/* 4. Owner Drawings & Net Cash Surplus */}
            <div className="bg-slate-950/40 p-4 rounded-2xl border border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between text-slate-300">
                <span>المسحوبات الشخصية لصاحب المحل خلال الفترة:</span>
                <span className="font-mono font-bold text-amber-400">-{personalDrawings.toLocaleString()} ج.م</span>
              </div>
              <div className="border-t border-slate-800 pt-2 flex items-center justify-between text-white font-bold">
                <span>الفائض النقدي المتبقي بعد المسحوبات:</span>
                <span className="font-mono text-teal-300 text-sm">{netCashSurplusAfterDrawings.toLocaleString()} ج.م</span>
              </div>
            </div>

            {/* 5. Financial Position: Cash Vault & Debts Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="bg-slate-950/60 p-4 rounded-2xl border border-teal-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-teal-400" />
                    <span className="font-bold text-teal-300 text-sm">رصيد الخزنة والسيولة النقدية:</span>
                  </div>
                  <span className="text-[11px] text-slate-400">أرصدة الخزائن والمحافظ</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-300">رصيد الخزنة النقدية (الدرج):</span>
                  <span className="font-mono font-black text-teal-400 text-base">{cashVaultBalance.toLocaleString()} ج.م</span>
                </div>
                <div className="border-t border-slate-800/80 pt-2 flex items-center justify-between text-slate-400 text-[11px]">
                  <span>إجمالي السيولة النقدية المتاحة (كافة الحسابات):</span>
                  <span className="font-mono font-bold text-slate-200 text-xs">{totalActualLiquidCash.toLocaleString()} ج.م</span>
                </div>
              </div>

              <div className="bg-slate-950/60 p-4 rounded-2xl border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" />
                    <span className="font-bold text-amber-300 text-sm">مديونيات العملاء ومستحقات الموردين:</span>
                  </div>
                  <span className="text-[11px] text-slate-400">أرصدة الآجل والتحصيل</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-300">مديونيات العملاء (مستحق للتحصيل):</span>
                  <span className="font-mono font-black text-amber-400 text-base">{totalCustomerDebts.toLocaleString()} ج.م</span>
                </div>
                <div className="border-t border-slate-800/80 pt-2 flex items-center justify-between text-slate-400 text-[11px]">
                  <span>مستحقات الموردين (واجبة السداد للمحل):</span>
                  <span className="font-mono font-bold text-rose-400 text-xs">{totalSupplierDues.toLocaleString()} ج.م</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB: SMART CFO ADVISOR & FINANCIAL INTEGRITY MONITOR */}
      {/* ======================================================== */}
      {activeReportTab === 'cfo_advisor' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-cyan-950/40 via-indigo-950/30 to-slate-900 border border-cyan-500/30 p-5 rounded-3xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 text-cyan-400 font-black text-base">
                <Sparkles className="w-5 h-5 text-amber-300" />
                <span>المدير المالي الذكي ومراقب السلامة المحاسبية (Smart CFO)</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                تحليل لحظي دقيق للمركز المالي وثروة المحل الصافية (الأصول - الالتزامات)، مع كشف الفروق المحاسبية، وتنبيهات العمليات المكررة، ومطابقة السيولة بدون اختلاق أي أرصدة تاريخية.
              </p>
            </div>
            <div className="bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 rounded-2xl text-right shrink-0">
              <span className="text-[11px] text-emerald-300 font-bold block">مؤشر السلامة المحاسبية:</span>
              <span className="text-xl font-black text-emerald-400 font-mono">
                {duplicateAlerts.length === 0 && negativeAccounts.length === 0 ? '100% ممتاز' : 'تنبيهات تدقيق'}
              </span>
            </div>
          </div>

          {/* Balance Sheet: Real Assets vs Liabilities Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400 block">1. السيولة النقدية الحاضرة:</span>
              <div className="text-xl font-black text-emerald-400 font-mono">
                {totalActualLiquidCash.toLocaleString()} ج.م
              </div>
              <span className="text-[10px] text-slate-500 block">خزنة المحل + المحافظ + فوري</span>
            </div>

            <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400 block">2. قيمة بضاعة المخزون (بالتكلفة):</span>
              <div className="text-xl font-black text-cyan-400 font-mono">
                {totalInventoryCost.toLocaleString()} ج.م
              </div>
              <span className="text-[10px] text-slate-500 block">حسب التكلفة المرجحة الفعلية</span>
            </div>

            <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400 block">3. مستحقات ديون العملاء:</span>
              <div className="text-xl font-black text-violet-400 font-mono">
                {totalCustomerDebts.toLocaleString()} ج.م
              </div>
              <span className="text-[10px] text-slate-500 block">مديونيات آجلة مستحقة بالسوق</span>
            </div>

            <div className="bg-slate-900 p-4 rounded-2xl border border-rose-500/30 space-y-1">
              <span className="text-xs text-rose-400 block">4. التزامات ومستحقات الموردين:</span>
              <div className="text-xl font-black text-rose-400 font-mono">
                {totalSupplierDues.toLocaleString()} ج.م
              </div>
              <span className="text-[10px] text-slate-500 block">آجل مشتريات وقطع غيار مستحق</span>
            </div>
          </div>

          {/* Net Wealth & Working Capital Highlight Card */}
          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs text-slate-400">إجمالي الأصول المتداولة:</span>
              <div className="text-2xl font-black text-white font-mono">
                {(totalActualLiquidCash + totalInventoryCost + totalCustomerDebts).toLocaleString()} ج.م
              </div>
              <span className="text-[11px] text-slate-500">السيولة + المخزون + ديون العملاء</span>
            </div>

            <div className="h-10 w-px bg-slate-800 hidden md:block" />

            <div className="space-y-1 text-center md:text-right">
              <span className="text-xs text-cyan-300 font-bold">صافي رأس المال وثروة المحل الصافية (Equity):</span>
              <div className="text-3xl font-black text-emerald-400 font-mono">
                {(totalActualLiquidCash + totalInventoryCost + totalCustomerDebts - totalSupplierDues).toLocaleString()} ج.م
              </div>
              <span className="text-[11px] text-slate-500">بعد تصفية كافة ديون الموردين والالتزامات</span>
            </div>

            <div className="h-10 w-px bg-slate-800 hidden md:block" />

            <div className="bg-slate-950/80 p-3.5 rounded-2xl border border-slate-800 text-xs space-y-1 font-mono">
              <div className="text-slate-400">نسبة تغطية السيولة للديون:</div>
              <div className="text-base font-bold text-white">
                {totalSupplierDues > 0
                  ? `${Math.round((totalActualLiquidCash / totalSupplierDues) * 100)}%`
                  : 'تغطية كاملة (لا توجد ديون)'}
              </div>
            </div>
          </div>

          {/* Anomaly & Discrepancy Detection Table */}
          <div className="bg-slate-900 rounded-3xl border border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
                <h4 className="font-bold text-sm text-white">مراقب الفروق المحاسبية والأخطاء اللحظية</h4>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                فحص آلي على مدار الساعة
              </span>
            </div>

            <div className="space-y-2.5">
              {/* Negative accounts check */}
              {negativeAccounts.length > 0 ? (
                <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/30 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-rose-300">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>تنبيه: يوجد {negativeAccounts.length} حسابات برصيد سالب ({negativeAccounts.map(a => `${a.name}: ${a.balance}`).join(', ')})</span>
                  </div>
                  <span className="text-[10px] text-rose-400 font-mono">تتطلب تسوية</span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>لا توجد حسابات سالبة: كافة أرصدة الخزنة والمحافظ في النطاق الآمن.</span>
                </div>
              )}

              {/* Duplicate check */}
              {duplicateAlerts.length > 0 ? (
                <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/30 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>اكتشاف {duplicateAlerts.length} معاملات مشتبه بتكرارها في نفس الدقيقة بمبالغ متطابقة</span>
                  </div>
                  <span className="text-[10px] text-amber-400 font-mono">مراجعة المعاملات</span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>سلامة القيود: لم يتم رصد أي عمليات مالية مكررة أو قيود مزدوجة.</span>
                </div>
              )}

              {/* Unsettled delivered repairs check */}
              {unsettledDeliveredRepairs.length > 0 ? (
                <div className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-500/30 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-purple-300">
                    <AlertTriangle className="w-4 h-4 text-purple-400 shrink-0" />
                    <span>تنبيه صيانة: يوجد {unsettledDeliveredRepairs.length} أجهزة تم تسليمها للعميل مع وجود متبقي مالي ({unsettledDeliveredRepairs.reduce((s, o) => s + (o.remainingAmount || 0), 0)} ج.م)</span>
                  </div>
                  <span className="text-[10px] text-purple-300 font-mono">تأكيد قيد الدين</span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>أجهزة الصيانة: كافة الأجهزة المسلمة تمت تسوية مبالغها أو ربطها بمديونيات العملاء بنجاح.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: Sales Analysis */}
      {/* ======================================================== */}
      {activeReportTab === 'sales' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">سجل فواتير المبيعات والأرباح المحققة</h3>
            <span className="text-xs text-slate-400">عدد الفواتير: {filteredSales.length}</span>
          </div>

          <div className="w-full max-w-full overflow-x-auto min-w-0">
            <table className="w-full min-w-[650px] text-right text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/40">
                  <th className="py-2.5 px-3">التاريخ</th>
                  <th className="py-2.5 px-3">رقم الفاتورة</th>
                  <th className="py-2.5 px-3">العميل</th>
                  <th className="py-2.5 px-3">إجمالي البيع</th>
                  <th className="py-2.5 px-3">سعر التكلفة</th>
                  <th className="py-2.5 px-3">صافي الربح</th>
                  <th className="py-2.5 px-3">هامش الربح</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {filteredSales.map((inv) => {
                  const cost = inv.items.reduce((s, i) => s + (Number(i.costPrice || 0) * (Number(i.quantity) || 1)), 0);
                  const marginPct = inv.total > 0 ? ((inv.profit / inv.total) * 100).toFixed(1) : '0';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 text-slate-400">{new Date(inv.date).toLocaleDateString('ar-EG')}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-teal-400">{inv.invoiceNumber}</td>
                      <td className="py-2.5 px-3">{inv.customerName || 'عميل نقدي'}</td>
                      <td className="py-2.5 px-3 font-mono font-bold">{inv.total.toLocaleString()} ج.م</td>
                      <td className="py-2.5 px-3 font-mono text-slate-400">{cost.toLocaleString()} ج.م</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">+{inv.profit.toLocaleString()} ج.م</td>
                      <td className="py-2.5 px-3 font-mono text-teal-400">{marginPct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: Inventory Valuation */}
      {/* ======================================================== */}
      {activeReportTab === 'inventory' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-xl">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-800 pb-4">
            <div>
              <span className="text-slate-400 text-xs block">قيمة المخزون الحالي بالتكلفة:</span>
              <span className="text-xl font-bold text-white mt-1">{totalInventoryCost.toLocaleString()} ج.م</span>
            </div>
            <div>
              <span className="text-slate-400 text-xs block">قيمة البيع المتوقعة للجمهور:</span>
              <span className="text-xl font-bold text-emerald-400 mt-1">{totalInventoryExpectedSale.toLocaleString()} ج.م</span>
            </div>
            <div>
              <span className="text-slate-400 text-xs block">هامش الربح المتوقع عند بيع المخزون:</span>
              <span className="text-xl font-bold text-cyan-400 mt-1">+{expectedInventoryProfit.toLocaleString()} ج.م</span>
            </div>
          </div>

          <div className="w-full max-w-full overflow-x-auto min-w-0">
            <table className="w-full min-w-[650px] text-right text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/40">
                  <th className="py-2.5 px-3">اسم الصنف</th>
                  <th className="py-2.5 px-3">الكمية المتاحة</th>
                  <th className="py-2.5 px-3">تكلفة القطعة</th>
                  <th className="py-2.5 px-3">إجمالي رأس المال المحبوس</th>
                  <th className="py-2.5 px-3">سعر البيع</th>
                  <th className="py-2.5 px-3">إجمالي البيع المتوقع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-bold text-white">{p.name}</td>
                    <td className="py-2.5 px-3 font-mono font-bold">{p.stockQuantity}</td>
                    <td className="py-2.5 px-3 font-mono">{p.purchaseCost} ج.م</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-rose-400">
                      {(p.purchaseCost * p.stockQuantity).toLocaleString()} ج.م
                    </td>
                    <td className="py-2.5 px-3 font-mono text-emerald-400">{p.sellingPrice} ج.م</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                      {(p.sellingPrice * p.stockQuantity).toLocaleString()} ج.م
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: HISTORICAL EXPENSES & PAYMENTS REPORT */}
      {/* ======================================================== */}
      {activeReportTab === 'historical' && <HistoricalPaymentsReportView />}
    </div>
  );
};
