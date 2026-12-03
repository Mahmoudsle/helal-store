import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { DailyShiftClosing } from '../types';
import {
  CalendarCheck2,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  Printer,
  Coins,
  TrendingUp,
  Receipt,
  HelpCircle,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { getLocalDateISO } from '../utils/date';

export const DailyClosingView: React.FC = () => {
  const {
    accounts,
    transactions,
    dailyClosings,
    currentUser,
    performDailyClosing,
    reopenShift,
  } = useStore();

  const [activeShiftClosing, setActiveShiftClosing] = useState<DailyShiftClosing | null>(null);
  const [showClosingModal, setShowClosingModal] = useState(false);
  const [closingNotes, setClosingNotes] = useState('');
  const [closingToast, setClosingToast] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const showToast = (text: string, type: 'error' | 'success' = 'error') => {
    setClosingToast({ text, type });
    setTimeout(() => setClosingToast(null), 4000);
  };

  // Physical counts state keyed by accountId
  const [physicalCounts, setPhysicalCounts] = useState<{ [accountId: string]: string }>(() => {
    const init: { [id: string]: string } = {};
    accounts.forEach((acc) => {
      init[acc.id] = acc.balance.toString();
    });
    return init;
  });

  const [discrepancyNotes, setDiscrepancyNotes] = useState<{ [accountId: string]: string }>({});

  // Compute movements for today
  const todayStr = getLocalDateISO();
  const todayTransactions = transactions.filter((t) => t.date.startsWith(todayStr));

  // Reconciliation data preparation
  const reconciliations = accounts.map((acc) => {
    const openingBalance = acc.initialBalance;

    // Calculate Inflow & Outflow for this account today
    let cashIn = 0;
    let cashOut = 0;

    todayTransactions.forEach((tx) => {
      // Incoming to this account
      if (tx.toAccountId === acc.id) {
        cashIn += tx.amount;
      }
      if (tx.accountId === acc.id) {
        if (
          tx.type === 'sale' ||
          tx.type === 'cash_in' ||
          tx.type === 'personal_deposit' ||
          (tx.type === 'debt_payment' && tx.customerId) ||
          tx.type === 'maintenance' ||
          tx.type === 'purchase_return'
        ) {
          cashIn += tx.amount;
        } else if (
          tx.type === 'cash_out' ||
          tx.type === 'expense' ||
          tx.type === 'purchase' ||
          tx.type === 'sale_return' ||
          tx.type === 'fawry' ||
          tx.type === 'personal_drawing' ||
          (tx.type === 'debt_payment' && tx.supplierId)
        ) {
          cashOut += tx.amount;
        }
      }
    });

    const expectedBalance = acc.balance; // current automated ledger balance
    const actualPhysicalBalance = parseFloat(physicalCounts[acc.id]) || expectedBalance;
    const discrepancy = actualPhysicalBalance - expectedBalance;

    return {
      accountId: acc.id,
      accountName: acc.name,
      openingBalance,
      cashIn,
      cashOut,
      expectedBalance,
      actualPhysicalBalance,
      discrepancy,
      notes: discrepancyNotes[acc.id] || '',
    };
  });

  const totalDiscrepancy = reconciliations.reduce((sum, r) => sum + r.discrepancy, 0);

  const handleExecuteClosing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser.permissions.canCloseDay && currentUser.role !== 'admin') {
      showToast('إغلاق اليومية بصلاحية المدير فقط');
      return;
    }

    performDailyClosing(reconciliations, closingNotes);
    showToast('تم إغلاق الوردية اليومية بنجاح واعتماد الفروقات المحاسبية وأرشفة التقرير!', 'success');
    setShowClosingModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {closingToast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between animate-fade-in ${
            closingToast.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {closingToast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{closingToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setClosingToast(null)}
            className="text-slate-400 hover:text-white px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">إغلاق اليومية ومطابقة الأرصدة الفعلية</h1>
            <p className="text-xs text-slate-400">
              مطابقة النقدية بالدرج والمحافظ • احتساب الرصيد المتوقع بدقة • توثيق العجز والزيادة
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowClosingModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-black transition shadow-lg shadow-amber-600/20 active:scale-95 self-start sm:self-auto"
        >
          <Lock className="w-4 h-4" />
          <span>بدء إغلاق الوردية الحالية</span>
        </button>
      </div>

      {/* Accounting Formula Banner */}
      <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
          <HelpCircle className="w-4 h-4" />
          <span>معادلة المطابقة المحاسبية الإلزامية بنظام الهلال ستور:</span>
        </div>
        <p className="text-xs text-slate-300 font-mono bg-slate-950/70 p-3 rounded-xl border border-slate-800">
          الرصيد المتوقع = الرصيد الافتتاحي + إجمالي الحركات المدينة (الوارد) - إجمالي الحركات الدائنة (المنصرف).
          <br />
          الفرق (عجز / زيادة) = الرصيد الفعلي المعدود باليد - الرصيد المتوقع المحسوب.
        </p>
      </div>

      {/* Live Reconciliation Table */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-400" />
            جدول مطابقة الخزائن والمحافظ اليومية
          </h3>
          <span className="text-xs text-slate-400">اليوم: {new Date().toLocaleDateString('ar-EG')}</span>
        </div>

        <div className="w-full max-w-full overflow-x-auto min-w-0">
          <table className="w-full min-w-[650px] text-right text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/40">
                <th className="py-3 px-3">اسم الخزنة / المحفظة</th>
                <th className="py-3 px-3">الرصيد الدفتري المتوقع</th>
                <th className="py-3 px-3">الرصيد الفعلي (العد اليدوي)</th>
                <th className="py-3 px-3">الفرق (عجز / زيادة)</th>
                <th className="py-3 px-3">توثيق وملاحظات الفروقات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {reconciliations.map((rec) => {
                const isDiscrepant = rec.discrepancy !== 0;
                return (
                  <tr key={rec.accountId} className="hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-bold text-white">{rec.accountName}</td>
                    <td className="py-3 px-3 font-mono text-emerald-400 font-bold">
                      {rec.expectedBalance.toLocaleString()} ج.م
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <input
                        type="number"
                        step="any"
                        value={physicalCounts[rec.accountId] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPhysicalCounts((prev) => ({ ...prev, [rec.accountId]: val }));
                        }}
                        className="w-28 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white text-left focus:outline-hidden"
                      />
                    </td>
                    <td className="py-3 px-3 font-mono font-bold">
                      {rec.discrepancy === 0 ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>مطابق (0)</span>
                        </span>
                      ) : rec.discrepancy > 0 ? (
                        <span className="text-cyan-400">+{rec.discrepancy.toLocaleString()} ج.م (زيادة)</span>
                      ) : (
                        <span className="text-rose-400 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{rec.discrepancy.toLocaleString()} ج.م (عجز)</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        placeholder="سبب الفرق إن وجد..."
                        value={discrepancyNotes[rec.accountId] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDiscrepancyNotes((prev) => ({ ...prev, [rec.accountId]: val }));
                        }}
                        className="w-full bg-slate-800/60 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-hidden"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historical Closings */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-sm">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <CalendarCheck2 className="w-4 h-4 text-amber-400" />
          سجل الورديات المقفلة سابقاً
        </h3>

        <div className="w-full max-w-full overflow-x-auto min-w-0">
          <table className="w-full min-w-[650px] text-right text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/40">
                <th className="py-3 px-3">رقم الوردية</th>
                <th className="py-3 px-3">تاريخ الإغلاق</th>
                <th className="py-3 px-3">المبيعات</th>
                <th className="py-3 px-3">عمولات المحافظ</th>
                <th className="py-3 px-3">المصروفات</th>
                <th className="py-3 px-3">صافي ربح الوردية</th>
                <th className="py-3 px-3">الحالة والموظف</th>
                <th className="py-3 px-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {dailyClosings.map((c) => (
                <tr key={c.id} className="hover:bg-slate-800/40">
                  <td className="py-3 px-3 font-mono font-bold text-amber-400">وردية #{c.shiftNumber}</td>
                  <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">{c.date}</td>
                  <td className="py-3 px-3 font-mono">{c.totalSales.toLocaleString()} ج.م</td>
                  <td className="py-3 px-3 font-mono text-emerald-400">+{c.totalCommissions.toLocaleString()} ج.م</td>
                  <td className="py-3 px-3 font-mono text-rose-400">-{c.totalExpenses.toLocaleString()} ج.م</td>
                  <td className="py-3 px-3 font-bold font-mono text-emerald-400">
                    {currentUser.permissions.canViewProfits ? `+${c.netProfit.toLocaleString()} ج.م` : '***'}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        c.status === 'closed'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      }`}
                    >
                      {c.status === 'closed' ? 'مقفلة نهائياً' : 'مفتوحة'}
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-0.5">{c.closedBy}</span>
                  </td>
                  <td className="py-3 px-3">
                    {currentUser.role === 'admin' && c.status === 'closed' && (
                      <button
                        type="button"
                        onClick={() => {
                          reopenShift(c.id);
                        }}
                        className="text-[11px] text-amber-400 hover:text-amber-300 underline cursor-pointer"
                      >
                        إعادة فتح الوردية
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {dailyClosings.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-6 text-slate-500">
                    لا توجد ورديات سابقة مقفلة بعد. اضغط على "بدء إغلاق الوردية الحالية" لإجراء الإغلاق اليومي الأول.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Perform Closing Confirmation */}
      {showClosingModal && (
        <ModalPortal isOpen={showClosingModal} onClose={() => setShowClosingModal(false)}>
          <form
            onSubmit={handleExecuteClosing}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-lg space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400" />
              تأكيد إغلاق الوردية ومطابقة النقدية نهائياً
            </h3>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">إجمالي فروقات النقدية (عجز / زيادة):</span>
                <span className={`font-bold font-mono ${totalDiscrepancy === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {totalDiscrepancy === 0 ? 'مطابق تماماً' : `${totalDiscrepancy} ج.م`}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                بعد الإغلاق، سيتم قفل العمليات الخاصة بهذه الوردية على الموظفين لمنع التلاعب.
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات المدير وإقرار الإغلاق:</label>
              <textarea
                rows={2}
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                placeholder="تم مراجعة الدرج النقدي والمحافظ ومطابقة الأرصدة..."
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-xs font-black text-slate-950 rounded-xl shadow-lg shadow-amber-600/20"
              >
                اعتماد إغلاق الوردية وقفل الحسابات
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </div>
  );
};
