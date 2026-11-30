import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { HistoricalPaymentItem, HistoricalPaymentCategory } from '../types';
import {
  History,
  ShieldCheck,
  ShieldAlert,
  Search,
  Filter,
  Download,
  Printer,
  Calendar,
  Layers,
  Landmark,
  Coins,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Link,
  DollarSign,
  TrendingUp,
  Receipt,
  User,
  Zap,
} from 'lucide-react';

export const HistoricalPaymentsReportView: React.FC = () => {
  const { historicalPayments } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | HistoricalPaymentCategory | 'unpaid'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'paid' | 'partially_paid' | 'refundable'>('all');

  // Summary Metrics calculations
  const totals = useMemo(() => {
    let totalPaymentsPaid = 0;
    let totalOperatingExpenses = 0;
    let totalFixedAssets = 0;
    let totalOtherExpenses = 0;
    let totalRefundableDeposits = 0;
    let totalGamya = 0;
    let totalLiabilitiesRepaid = 0;
    let totalOwnerDrawings = 0;
    let totalUnpaidRemaining = 0;
    let grandTotalAmount = 0;

    historicalPayments.forEach((item) => {
      grandTotalAmount += item.amount;
      totalPaymentsPaid += item.paidAmount;
      totalUnpaidRemaining += item.remainingAmount;

      switch (item.category) {
        case 'operating_expense':
          totalOperatingExpenses += item.paidAmount;
          break;
        case 'fixed_asset':
          totalFixedAssets += item.paidAmount;
          break;
        case 'other_expense':
          totalOtherExpenses += item.paidAmount;
          break;
        case 'refundable_deposit':
          totalRefundableDeposits += item.paidAmount;
          break;
        case 'gamya_account':
          totalGamya += item.paidAmount;
          break;
        case 'liability_repayment':
          totalLiabilitiesRepaid += item.paidAmount;
          break;
        case 'owner_drawing':
          totalOwnerDrawings += item.amount; // 18,640 (total committed drawings)
          break;
      }
    });

    return {
      totalPaymentsPaid, // 43,885
      totalOperatingExpenses, // 5,410 (إيجار 4500 + كهرباء 910)
      totalFixedAssets, // 3,605
      totalOtherExpenses, // 380 (خط موبايل 230 + خرطوم 150)
      totalEquipmentAndOther: totalFixedAssets + totalOtherExpenses, // 3,985
      totalRefundableDeposits, // 600
      totalGamya, // 8,000
      totalLiabilitiesRepaid, // 8,000 (أقساط الموتوسيكل)
      totalOwnerDrawings, // 18,640
      totalUnpaidRemaining, // 750 (أشعة طبية)
      grandTotalAmount, // 44,635
    };
  }, [historicalPayments]);

  // Filtered items
  const filteredItems = useMemo(() => {
    return historicalPayments.filter((item) => {
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesNotes = item.notes?.toLowerCase().includes(q) || false;
        const matchesMonth = item.month?.toLowerCase().includes(q) || false;
        if (!matchesTitle && !matchesNotes && !matchesMonth) return false;
      }

      // Category filter
      if (selectedCategory === 'unpaid') {
        if (item.remainingAmount <= 0) return false;
      } else if (selectedCategory !== 'all') {
        if (item.category !== selectedCategory) return false;
      }

      // Status filter
      if (selectedStatus !== 'all') {
        if (item.paymentStatus !== selectedStatus) return false;
      }

      return true;
    });
  }, [historicalPayments, searchQuery, selectedCategory, selectedStatus]);

  // Export CSV / Excel
  const handleExportCSV = () => {
    const headers = [
      '#',
      'بيان البند',
      'التصنيف المحاسبي',
      'الشهر / التاريخ',
      'المبلغ الكلي (ج.م)',
      'المدفوع (ج.م)',
      'المتبقي (ج.م)',
      'الحالة',
      'ملاحظات والتوجيه المحاسبي',
    ];

    const rows = filteredItems.map((item, idx) => [
      idx + 1,
      `"${item.title.replace(/"/g, '""')}"`,
      `"${item.categoryLabel}"`,
      `"${item.month || item.date || '—'}"`,
      item.amount,
      item.paidAmount,
      item.remainingAmount,
      item.paymentStatus === 'paid' ? 'مدفوع' : item.paymentStatus === 'refundable' ? 'تأمين مسترد' : 'متبقي غير مسدد',
      `"${(item.notes || item.accountingImpact).replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      '\uFEFF' + // UTF-8 BOM for Arabic Excel support
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `تقرير_المصاريف_التاريخية_الهلال_ستور_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Trigger print
  const handlePrint = () => {
    window.print();
  };

  const getCategoryBadgeClass = (category: HistoricalPaymentCategory) => {
    switch (category) {
      case 'operating_expense':
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800';
      case 'fixed_asset':
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';
      case 'other_expense':
        return 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800';
      case 'refundable_deposit':
        return 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-800';
      case 'gamya_account':
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800';
      case 'liability_repayment':
        return 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800';
      case 'owner_drawing':
        return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800';
      default:
        return 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-800';
    }
  };

  return (
    <div dir="rtl" className="space-y-6 text-right font-['Cairo',sans-serif] animate-in fade-in duration-200">
      {/* 1. Header & Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              <History className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  تقرير المصاريف والمدفوعات التاريخية
                </h1>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  حتى 6 نوفمبر 2026
                </span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  35 بند مفصل
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                سجل شامل وتفصيلي للمصروفات التشغيلية، التجهيزات، التأمينات، الجمعيات، أقساط الموتوسيكل، والمسحوبات الشخصية السابقة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="تصدير جدول البيانات بصيغة Excel CSV"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>تصدير Excel</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:bg-slate-800 dark:hover:bg-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="طباعة التقرير الرسمي"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة التقرير</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Mandatory Accounting Isolation Alert Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 text-xs text-amber-900 dark:text-amber-200 shadow-2xs space-y-1">
        <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
          <span>ضوابط محاسبية ملزمة لتقرير المصروفات التاريخية:</span>
        </div>
        <p className="text-[11px] leading-relaxed text-amber-800/90 dark:text-amber-300/90 pr-6">
          • <strong>حماية رصيد الخزنة:</strong> هذه مبالغ ونفقات تاريخية دُفعت حتى 6 نوفمبر 2026 ولا تُخصم إطلاقاً من رصيد الخزنة النقدية الحالي (الدرج).<br />
          • <strong>فصل الأرباح التشغيلية:</strong> لا تُعامل الأصول والتجهيزات، التأمينات المستردة، حساب الجمعية، سداد الالتزامات (الموتوسيكل)، أو مسحوبات المالك كخسائر تشغيلية للمحل.<br />
          • <strong>المبالغ المتبقية:</strong> مبلغ <strong>750 ج.م</strong> المتبقي للأشعة الطبية مسجل كالتزام مؤجل ولم يُخصم من الخزنة قبل سداده فعلياً.
        </p>
      </div>

      {/* 3. The 8 Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {/* Card 1: Total Payments Paid */}
        <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-1 flex items-center justify-between">
            <span>إجمالي المدفوع</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-emerald-900 dark:text-emerald-100">
            {totals.totalPaymentsPaid.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">من أصل 44,635 ج.م</div>
        </div>

        {/* Card 2: Operating Expenses */}
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300 mb-1 flex items-center justify-between">
            <span>مصروفات تشغيل</span>
            <Receipt className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-amber-900 dark:text-amber-100">
            {totals.totalOperatingExpenses.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">إيجار (4,500) + كهرباء (910)</div>
        </div>

        {/* Card 3: Fixed Assets & Equipment */}
        <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-blue-700 dark:text-blue-300 mb-1 flex items-center justify-between">
            <span>أصول وتجهيزات</span>
            <Layers className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-blue-900 dark:text-blue-100">
            {totals.totalFixedAssets.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">DVR، كاميرات، مستلزمات</div>
        </div>

        {/* Card 4: Refundable Deposits */}
        <div className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-teal-700 dark:text-teal-300 mb-1 flex items-center justify-between">
            <span>تأمينات مستردة</span>
            <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-teal-900 dark:text-teal-100">
            {totals.totalRefundableDeposits.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">تأمين ماكينة فوري (أصل متداول)</div>
        </div>

        {/* Card 5: Gamya Account */}
        <div className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 mb-1 flex items-center justify-between">
            <span>حساب الجمعية</span>
            <Landmark className="w-3.5 h-3.5 text-purple-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-purple-900 dark:text-purple-100">
            {totals.totalGamya.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">شهور 7، 8، 9، 10 (4 × 2,000)</div>
        </div>

        {/* Card 6: Liability Repayments (Motorcycle) */}
        <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 mb-1 flex items-center justify-between">
            <span>سداد التزامات</span>
            <Coins className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-indigo-900 dark:text-indigo-100">
            {totals.totalLiabilitiesRepaid.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">أقساط الموتوسيكل (3 شهور)</div>
        </div>

        {/* Card 7: Owner Drawings */}
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300 mb-1 flex items-center justify-between">
            <span>مسحوبات المالك</span>
            <User className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-rose-900 dark:text-rose-100">
            {totals.totalOwnerDrawings.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">مدفوع: 17,890 ج.م</div>
        </div>

        {/* Card 8: Unpaid Remaining Due */}
        <div className="bg-white dark:bg-slate-900 border border-red-300 dark:border-red-900 rounded-2xl p-3.5 shadow-2xs bg-red-50/20">
          <div className="text-[11px] font-bold text-red-700 dark:text-red-400 mb-1 flex items-center justify-between">
            <span>مبالغ غير مسددة</span>
            <AlertCircle className="w-3.5 h-3.5 text-red-500" />
          </div>
          <div className="text-base sm:text-lg font-black font-mono text-red-700 dark:text-red-400">
            {totals.totalUnpaidRemaining.toLocaleString()}
          </div>
          <div className="text-[10px] text-red-500/80 mt-0.5">متبقي الأشعة الطبية (التزام)</div>
        </div>
      </div>

      {/* 4. Search & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم البند أو البيان أو الشهر..."
              className="w-full pr-9 pl-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-2 self-start md:self-auto text-xs w-full md:w-auto">
            <span className="text-slate-500 text-[11px] shrink-0">حالة السداد:</span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold focus:outline-none"
            >
              <option value="all">كافة الحالات</option>
              <option value="paid">مسدد بالكامل</option>
              <option value="partially_paid">متبقي غير مسدد (آجل)</option>
              <option value="refundable">تأمين مسترد</option>
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-thin">
          {[
            { id: 'all', label: 'الكل', count: historicalPayments.length },
            { id: 'operating_expense', label: 'مصروفات تشغيل', count: 14 },
            { id: 'fixed_asset', label: 'أصول وتجهيزات', count: 3 },
            { id: 'other_expense', label: 'مصروفات أخرى', count: 2 },
            { id: 'refundable_deposit', label: 'تأمينات مستردة', count: 1 },
            { id: 'gamya_account', label: 'حساب الجمعية', count: 4 },
            { id: 'liability_repayment', label: 'سداد التزامات', count: 3 },
            { id: 'owner_drawing', label: 'مسحوبات المالك', count: 8 },
            { id: 'unpaid', label: 'غير مسدد (أشعة)', count: 1 },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  selectedCategory === cat.id
                    ? 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {cat.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 5. Detailed Items Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs bg-slate-50/50 dark:bg-slate-800/30">
          <div className="font-bold text-slate-800 dark:text-slate-200">
            جدول البنود المسجلة ({filteredItems.length} بند معروض)
          </div>
          <div className="text-slate-500 font-mono">
            إجمالي المدفوع المعروض: {filteredItems.reduce((sum, it) => sum + it.paidAmount, 0).toLocaleString()} ج.م
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs min-w-[850px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 font-bold">
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-3">بيان البند والتفاصيل</th>
                <th className="py-3 px-3">التصنيف المحاسبي</th>
                <th className="py-3 px-3">الشهر / التاريخ</th>
                <th className="py-3 px-3 text-left font-mono">المبلغ الكلي</th>
                <th className="py-3 px-3 text-left font-mono">المدفوع</th>
                <th className="py-3 px-3 text-left font-mono">المتبقي</th>
                <th className="py-3 px-3 text-center">الحالة</th>
                <th className="py-3 px-3">التوجيه المحاسبي ومنع الازدواج</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300 font-sans">
              {filteredItems.map((item, index) => {
                const badgeCls = getCategoryBadgeClass(item.category);
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition group"
                  >
                    <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                      {index + 1}
                    </td>

                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-1.5">
                        <span>{item.title}</span>
                      </div>
                      {item.notes && (
                        <span className="text-[10px] text-slate-400 block font-normal mt-0.5">
                          {item.notes}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}>
                        {item.categoryLabel}
                      </span>
                    </td>

                    <td className="py-3 px-3 font-mono text-slate-500 text-[11px]">
                      {item.month || item.date || '—'}
                    </td>

                    <td className="py-3 px-3 text-left font-mono font-bold text-slate-900 dark:text-slate-100">
                      {item.amount.toLocaleString()} <span className="text-[10px] text-slate-400 font-sans">ج.م</span>
                    </td>

                    <td className="py-3 px-3 text-left font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {item.paidAmount.toLocaleString()} <span className="text-[10px] text-slate-400 font-sans">ج.م</span>
                    </td>

                    <td className="py-3 px-3 text-left font-mono font-bold">
                      {item.remainingAmount > 0 ? (
                        <span className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded-lg border border-red-200 dark:border-red-800">
                          {item.remainingAmount.toLocaleString()} ج.م
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-center">
                      {item.paymentStatus === 'paid' && (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 text-[10px] font-bold">
                          مدفوع
                        </span>
                      )}
                      {item.paymentStatus === 'partially_paid' && (
                        <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 text-[10px] font-bold animate-pulse">
                          متبقي غير مسدد
                        </span>
                      )}
                      {item.paymentStatus === 'refundable' && (
                        <span className="px-2 py-0.5 rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400 text-[10px] font-bold">
                          تأمين مسترد
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
                      <div>{item.accountingImpact}</div>
                      {item.isDuplicateAlert && (
                        <div className="flex items-center gap-1 text-[10px] text-indigo-600 dark:text-indigo-400 font-bold mt-1">
                          <Link className="w-3 h-3" />
                          <span>مطابق ومدرج في بيانات التأسيس الافتتاحية للمحل</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 dark:bg-slate-800/60 font-bold border-t-2 border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100">
                <td colSpan={4} className="py-3 px-4 text-left">
                  المجموع الإجمالي للبنود المعروضة:
                </td>
                <td className="py-3 px-3 text-left font-mono text-sm">
                  {filteredItems.reduce((sum, it) => sum + it.amount, 0).toLocaleString()} ج.م
                </td>
                <td className="py-3 px-3 text-left font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                  {filteredItems.reduce((sum, it) => sum + it.paidAmount, 0).toLocaleString()} ج.م
                </td>
                <td className="py-3 px-3 text-left font-mono text-red-600 dark:text-red-400 text-sm">
                  {filteredItems.reduce((sum, it) => sum + it.remainingAmount, 0).toLocaleString()} ج.م
                </td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
