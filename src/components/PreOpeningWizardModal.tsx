import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { PreOpeningEntry, PreOpeningItemType } from '../types';
import {
  Sparkles,
  Landmark,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Trash2,
  Plus,
  AlertTriangle,
  Building,
  Coins,
  CreditCard,
  User,
  Layers,
  HelpCircle,
  X,
  FileSpreadsheet,
} from 'lucide-react';

interface PreOpeningWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PreOpeningWizardModal: React.FC<PreOpeningWizardModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { preOpeningEntries, savePreOpeningSetup, suppliers, setActiveTab: setStoreActiveTab } = useStore();

  const [activeTab, setActiveTab] = useState<
    'summary' | 'assets' | 'deposits' | 'historical_expenses' | 'loans' | 'equity' | 'review'
  >('summary');

  const [entries, setEntries] = useState<PreOpeningEntry[]>(preOpeningEntries || []);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form states for adding items
  const [itemType, setItemType] = useState<PreOpeningItemType>('fixed_asset');
  const [itemTitle, setItemTitle] = useState('');
  const [itemAmount, setItemAmount] = useState('');
  const [itemDate, setItemDate] = useState('');
  const [creditorName, setCreditorName] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [isRefundable, setIsRefundable] = useState(false);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleAddEntry = (typeOverride?: PreOpeningItemType) => {
    const type = typeOverride || itemType;
    const amount = parseFloat(itemAmount) || 0;
    if (!itemTitle.trim() || amount <= 0) {
      showToast('يرجى كتابة بيان البند والمبلغ بشكل صحيح');
      return;
    }

    if (type === 'loan_borrowed' && !creditorName.trim()) {
      showToast('يجب كتابة اسم الدائن / الشخص المستلف منه لإنشاء حساب مستقل له');
      return;
    }

    const newEntry: PreOpeningEntry = {
      id: 'pre_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      type,
      title: itemTitle.trim(),
      amount,
      date: itemDate || undefined,
      creditorName: creditorName.trim() || undefined,
      isRefundable: type === 'machine_deposit' ? true : isRefundable,
      notes: itemNotes.trim() || undefined,
      isAmbiguous: false,
    };

    setEntries((prev) => [newEntry, ...prev]);
    showToast(`تمت إضافة البند «${itemTitle}» بنجاح`);

    // Reset fields
    setItemTitle('');
    setItemAmount('');
    setItemDate('');
    setCreditorName('');
    setItemNotes('');
    setIsRefundable(false);
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleUpdateEntryType = (id: string, newType: PreOpeningItemType) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, type: newType, isAmbiguous: false } : e))
    );
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      await savePreOpeningSetup(entries);
      showToast('تم حفظ وتوثيق بيانات التأسيس والمصروفات السابقة بنجاح!');
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (e: any) {
      console.error(e);
      showToast('حدث خطأ أثناء الحفظ');
    } finally {
      setIsSaving(false);
    }
  };

  // Calculations
  const totalAssets = entries
    .filter((e) => e.type === 'fixed_asset')
    .reduce((s, e) => s + e.amount, 0);

  const totalHistoricalCosts = entries
    .filter((e) => e.type === 'operating_cost')
    .reduce((s, e) => s + e.amount, 0);

  const totalMachineDeposits = entries
    .filter((e) => e.type === 'machine_deposit')
    .reduce((s, e) => s + e.amount, 0);

  const totalLoans = entries
    .filter((e) => e.type === 'loan_borrowed')
    .reduce((s, e) => s + e.amount, 0);

  const totalInstallments = entries
    .filter((e) => e.type === 'installment_liability')
    .reduce((s, e) => s + e.amount, 0);

  const totalEquity = entries
    .filter((e) => e.type === 'owner_equity')
    .reduce((s, e) => s + e.amount, 0);

  const ambiguousCount = entries.filter((e) => e.isAmbiguous).length;

  const getTypeLabel = (t: PreOpeningItemType) => {
    switch (t) {
      case 'fixed_asset':
        return 'أصول وتجهيزات المحل';
      case 'machine_deposit':
        return 'تأمين ماكينة مسترد';
      case 'operating_cost':
        return 'مصاريف تشغيل سابقة';
      case 'loan_borrowed':
        return 'سلف وقروض من أشخاص';
      case 'installment_liability':
        return 'جمعيات وأقساط والتزامات';
      case 'owner_equity':
        return 'رأس مال صاحب المحل';
      default:
        return 'بند آخر';
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right">
      {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                إدخال وتوثيق المصروفات السابقة والتأسيس
              </h2>
              <p className="text-xs text-slate-400">
                تسجيل تكاليف ما قبل الافتتاح، الأصول، التأمينات، السلفيات، والجمعيات
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                setStoreActiveTab('establishment');
              }}
              className="text-[11px] px-3 py-1.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300 hover:bg-teal-500/25 transition font-bold"
            >
              الانتقال للشاشة المستقلة ↗
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Accounting Rule Banner */}
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
          <span>
            <strong>قاعدة محاسبية سليمة:</strong> جميع المصروفات وتجهيزات المحل المسجلة هنا تخص فترة ما قبل بدء النظام، وبالتالي <strong>لن تُخصم</strong> من رصيد الخزنة الحالي لأنها دُفعت مسبقاً قبل الرصيد الافتتاحي.
          </span>
        </div>

        {/* Toast */}
        {toastMessage && (
          <div className="mx-4 mt-3 p-3 bg-teal-500/15 border border-teal-500/30 rounded-xl text-teal-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 p-3 border-b border-slate-800 bg-slate-950/30 overflow-x-auto text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
              activeTab === 'summary'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            الملخص والميزانية
          </button>
          <button
            type="button"
            onClick={() => {
              setItemType('fixed_asset');
              setActiveTab('assets');
            }}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
              activeTab === 'assets'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            تجهيزات وأصول ({totalAssets.toLocaleString()} ج.م)
          </button>
          <button
            type="button"
            onClick={() => {
              setItemType('machine_deposit');
              setActiveTab('deposits');
            }}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
              activeTab === 'deposits'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            تأمينات الماكينات ({totalMachineDeposits.toLocaleString()} ج.م)
          </button>
          <button
            type="button"
            onClick={() => {
              setItemType('operating_cost');
              setActiveTab('historical_expenses');
            }}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
              activeTab === 'historical_expenses'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            تشغيل وإيجارات قديمة ({totalHistoricalCosts.toLocaleString()} ج.م)
          </button>
          <button
            type="button"
            onClick={() => {
              setItemType('loan_borrowed');
              setActiveTab('loans');
            }}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
              activeTab === 'loans'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            قروض وسلفيات وجمعيات ({(totalLoans + totalInstallments).toLocaleString()} ج.م)
          </button>
          <button
            type="button"
            onClick={() => {
              setItemType('owner_equity');
              setActiveTab('equity');
            }}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
              activeTab === 'equity'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            رأس مال المالك ({totalEquity.toLocaleString()} ج.م)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1 ${
              activeTab === 'review'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <span>المراجعة والتصنيف</span>
            {ambiguousCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                {ambiguousCount}
              </span>
            )}
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Summary Tab */}
          {activeTab === 'summary' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800">
                  <div className="flex items-center gap-2 text-sky-400 mb-1 text-xs font-bold">
                    <Building className="w-4 h-4" />
                    <span>أصول وتجهيزات المحل</span>
                  </div>
                  <div className="text-xl font-black text-white">{totalAssets.toLocaleString()} ج.م</div>
                  <div className="text-[11px] text-slate-400 mt-1">ديكورات، فاترينة، يافطة، أجهزة، أرفف</div>
                </div>

                <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800">
                  <div className="flex items-center gap-2 text-teal-400 mb-1 text-xs font-bold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>تأمينات الماكينات المستردة</span>
                  </div>
                  <div className="text-xl font-black text-white">
                    {totalMachineDeposits.toLocaleString()} ج.م
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">تأمين فوري، أمان، ماكينات نقاط بيع POS</div>
                </div>

                <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800">
                  <div className="flex items-center gap-2 text-amber-400 mb-1 text-xs font-bold">
                    <Coins className="w-4 h-4" />
                    <span>مصاريف التشغيل السابقة</span>
                  </div>
                  <div className="text-xl font-black text-white">
                    {totalHistoricalCosts.toLocaleString()} ج.م
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">إيجارات سابقة، كهرباء، تراخيص، انتقالات</div>
                </div>

                <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800">
                  <div className="flex items-center gap-2 text-rose-400 mb-1 text-xs font-bold">
                    <CreditCard className="w-4 h-4" />
                    <span>القروض والسلف من أشخاص</span>
                  </div>
                  <div className="text-xl font-black text-white">{totalLoans.toLocaleString()} ج.م</div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    ديون والتزامات مع إنشاء حساب مستقل لكل دائن
                  </div>
                </div>

                <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800">
                  <div className="flex items-center gap-2 text-purple-400 mb-1 text-xs font-bold">
                    <Layers className="w-4 h-4" />
                    <span>الجمعيات والأقساط</span>
                  </div>
                  <div className="text-xl font-black text-white">
                    {totalInstallments.toLocaleString()} ج.م
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">التزامات وأقساط مستحقة الدفع لاحقاً</div>
                </div>

                <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800">
                  <div className="flex items-center gap-2 text-emerald-400 mb-1 text-xs font-bold">
                    <User className="w-4 h-4" />
                    <span>رأس مال المالك المباشر</span>
                  </div>
                  <div className="text-xl font-black text-white">{totalEquity.toLocaleString()} ج.م</div>
                  <div className="text-[11px] text-slate-400 mt-1">أموال صاحب المحل الذاتية المدفوعة</div>
                </div>
              </div>

              {ambiguousCount > 0 && (
                <div className="p-4 bg-amber-500/15 border border-amber-500/30 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-xs text-amber-300">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                    <span>
                      يوجد <strong>{ambiguousCount}</strong> بنود تحتاج تدقيقاً واختيار التصنيف المحاسبي المناسب (سلفة أم مصروف أم أصل).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('review')}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition"
                  >
                    مراجعة البنود
                  </button>
                </div>
              )}

              <div className="bg-slate-950/40 p-4 rounded-2xl border border-slate-800 text-xs text-slate-300 space-y-2">
                <h4 className="font-bold text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-teal-400" />
                  <span>كيف تضمن هذه الشاشة دقة الحسابات؟</span>
                </h4>
                <p>
                  1. <strong>المبالغ المستلفة من أشخاص:</strong> سيقوم البرنامج تلقائياً بإنشاء حساب مستقل لكل دائن باسمه في قائمة الموردين/الدائنين، ليتسنى لك سداد الدفعات له لاحقاً دون تداخل.
                </p>
                <p>
                  2. <strong>تأمينات الماكينات القابلة للاسترداد:</strong> تُسجل كأصل مالي للمحل (قابلة للاسترداد) ولا تضيع كأنها مصروف تشغيل هالك.
                </p>
                <p>
                  3. <strong>التجهيزات والأصول:</strong> تُحسب ضمن أصول وممتلكات المحل لتقييم رأس المال الكلي بدقة.
                </p>
              </div>
            </div>
          )}

          {/* Form for adding items */}
          {activeTab !== 'summary' && activeTab !== 'review' && (
            <div className="space-y-6">
              <div className="bg-slate-950/60 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-teal-400" />
                  <span>إضافة بند جديد إلى: {getTypeLabel(itemType)}</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">بيان البند / الوصف *:</label>
                    <input
                      type="text"
                      value={itemTitle}
                      onChange={(e) => setItemTitle(e.target.value)}
                      placeholder={
                        itemType === 'fixed_asset'
                          ? 'فاترينة عرض خشب وزجاج'
                          : itemType === 'machine_deposit'
                          ? 'تأمين ماكينة فوري الصفراء'
                          : itemType === 'operating_cost'
                          ? 'إيجار شهرين قبل الافتتاح'
                          : itemType === 'loan_borrowed'
                          ? 'سلفة تمويل البضاعة'
                          : 'بيان البند'
                      }
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">المبلغ (ج.م) *:</label>
                    <input
                      type="number"
                      value={itemAmount}
                      onChange={(e) => setItemAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-teal-300 focus:outline-hidden focus:border-teal-500"
                    />
                  </div>

                  {itemType === 'loan_borrowed' && (
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        اسم الدائن / المقرض * (حساب مستقل):
                      </label>
                      <input
                        type="text"
                        value={creditorName}
                        onChange={(e) => setCreditorName(e.target.value)}
                        placeholder="الحاج إبراهيم / أستاذ محمد"
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-rose-300 font-bold focus:outline-hidden focus:border-teal-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">تاريخ العملية (اختياري):</label>
                    <input
                      type="date"
                      value={itemDate}
                      onChange={(e) => setItemDate(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-hidden"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">ملاحظات إضافية:</label>
                    <input
                      type="text"
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                      placeholder="ملاحظات توثيقية أو شروط السداد"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => handleAddEntry()}
                    className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة البند للقائمة</span>
                  </button>
                </div>
              </div>

              {/* Items Table for this category */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-300">
                  البنود المسجلة في {getTypeLabel(itemType)} ({entries.filter((e) => e.type === itemType).length}):
                </h4>

                <div className="w-full max-w-full overflow-x-auto border border-slate-800 rounded-xl sm:rounded-2xl min-w-0">
                  <table className="w-full min-w-[500px] text-xs text-right">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3">البيان</th>
                        <th className="py-2.5 px-3">المبلغ</th>
                        {itemType === 'loan_borrowed' && <th className="py-2.5 px-3">اسم الدائن</th>}
                        <th className="py-2.5 px-3">التاريخ</th>
                        <th className="py-2.5 px-3">ملاحظات</th>
                        <th className="py-2.5 px-3 text-center">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                      {entries
                        .filter((e) => e.type === itemType)
                        .map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-800/40">
                            <td className="py-2.5 px-3 font-bold text-white">{entry.title}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-teal-400">
                              {entry.amount.toLocaleString()} ج.م
                            </td>
                            {itemType === 'loan_borrowed' && (
                              <td className="py-2.5 px-3 text-rose-300 font-bold">
                                {entry.creditorName || '-'}
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-slate-400">{entry.date || '-'}</td>
                            <td className="py-2.5 px-3 text-slate-400">{entry.notes || '-'}</td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveEntry(entry.id)}
                                className="text-rose-400 hover:text-rose-300 p-1"
                                title="حذف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      {entries.filter((e) => e.type === itemType).length === 0 && (
                        <tr>
                          <td
                            colSpan={itemType === 'loan_borrowed' ? 6 : 5}
                            className="py-6 text-center text-slate-500"
                          >
                            لا توجد بنود مسجلة في هذا القسم بعد.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Review & Classification Tab */}
          {activeTab === 'review' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-300 font-bold">
                  إجمالي بنود التأسيس المسجلة: {entries.length} بند بقيمة إجمالية{' '}
                  <strong className="text-teal-400 font-mono">
                    {entries.reduce((s, e) => s + e.amount, 0).toLocaleString()} ج.م
                  </strong>
                </span>
                <span className="text-slate-400">
                  يمكنك هنا تعديل تصنيف أي بند بكل حرية قبل الاعتماد النهائي
                </span>
              </div>

              <div className="w-full max-w-full overflow-x-auto border border-slate-800 rounded-xl sm:rounded-2xl min-w-0">
                <table className="w-full min-w-[500px] text-xs text-right">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">البيان</th>
                      <th className="py-2.5 px-3">المبلغ</th>
                      <th className="py-2.5 px-3">التصنيف المحاسبي</th>
                      <th className="py-2.5 px-3">الدائن / التفاصيل</th>
                      <th className="py-2.5 px-3 text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                    {entries.map((entry) => (
                      <tr
                        key={entry.id}
                        className={entry.isAmbiguous ? 'bg-amber-500/10' : 'hover:bg-slate-800/40'}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-white">{entry.title}</div>
                          {entry.notes && (
                            <div className="text-[10px] text-slate-400">{entry.notes}</div>
                          )}
                          {entry.isAmbiguous && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-amber-400 font-bold mt-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              <span>بند ملتبس - يُرجى التحقق من التصنيف</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-teal-400">
                          {entry.amount.toLocaleString()} ج.م
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={entry.type}
                            onChange={(e) =>
                              handleUpdateEntryType(entry.id, e.target.value as PreOpeningItemType)
                            }
                            className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-hidden focus:border-teal-500"
                          >
                            <option value="fixed_asset">أصول وتجهيزات محل</option>
                            <option value="machine_deposit">تأمين ماكينة مسترد</option>
                            <option value="operating_cost">مصاريف تشغيل سابقة (إيجار/كهرباء)</option>
                            <option value="loan_borrowed">سلفة / قرض من شخص</option>
                            <option value="installment_liability">جمعية أو قسط</option>
                            <option value="owner_equity">رأس مال صاحب المحل</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">
                          {entry.creditorName ? (
                            <span className="font-bold text-rose-300">
                              دائن: {entry.creditorName}
                            </span>
                          ) : (
                            <span className="text-slate-500">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveEntry(entry.id)}
                            className="text-rose-400 hover:text-rose-300 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {entries.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          لم يتم إدخال أي بنود تأسيس حتى الآن.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-950/70 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-400 text-center sm:text-right">
            المجموع الكلي: <strong className="text-white font-mono">{entries.reduce((s, e) => s + e.amount, 0).toLocaleString()} ج.م</strong> | لن يؤثر على رصيد الخزنة الحالي
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
            >
              إغلاق
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="flex-1 sm:flex-none px-6 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-lg shadow-teal-600/20 transition flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSaving ? 'جارٍ الحفظ والتوثيق...' : 'حفظ واعتماد التأسيس'}</span>
            </button>
          </div>
        </div>
      </div>
  );
};
