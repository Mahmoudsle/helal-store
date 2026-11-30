import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import {
  PreOpeningEntry,
  PreOpeningCategory,
  PreOpeningPaymentStatus,
  PreOpeningFundingSource,
} from '../types';
import {
  Landmark,
  ShieldCheck,
  ShieldAlert,
  Coins,
  Package,
  Layers,
  FileSpreadsheet,
  Plus,
  Edit2,
  Trash2,
  Split,
  Calendar,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  TrendingUp,
  CreditCard,
  Building,
  User,
  X,
  FileCheck,
  BookOpen,
  Sparkles,
} from 'lucide-react';

export const StoreEstablishmentView: React.FC = () => {
  const {
    preOpeningEntries,
    addPreOpeningEntry,
    updatePreOpeningEntry,
    deletePreOpeningEntry,
    splitPreOpeningEntry,
    loadInitialEstablishmentItems,
    shopSettings,
    updateShopSettings,
    currentUser,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'items' | 'journal'>('items');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PreOpeningCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PreOpeningPaymentStatus>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Activity start date state
  const [activityStartDate, setActivityStartDate] = useState(
    shopSettings?.activityStartDate || '2026-07-01'
  );

  // Modals state
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);

  // Form states for Add / Edit
  const [formData, setFormData] = useState<{
    title: string;
    amount: string;
    category: PreOpeningCategory;
    paymentStatus: PreOpeningPaymentStatus;
    fundingSource: PreOpeningFundingSource;
    fundingSourceDetail: string;
    date: string;
    notes: string;
  }>({
    title: '',
    amount: '',
    category: 'fixed_asset',
    paymentStatus: 'paid',
    fundingSource: 'owner_equity',
    fundingSourceDetail: '',
    date: activityStartDate,
    notes: '',
  });

  // Split Modal State
  const [splitModalEntry, setSplitModalEntry] = useState<PreOpeningEntry | null>(null);
  const [splitParts, setSplitParts] = useState<
    Array<{
      title: string;
      amount: string;
      category: PreOpeningCategory;
      notes: string;
    }>
  >([
    { title: 'بضاعة ومخزون تجاري', amount: '35000', category: 'opening_inventory', notes: 'مخزون بضاعة أول المدة' },
    { title: 'موجودات وتجهيزات ثابتة', amount: '8000', category: 'fixed_asset', notes: 'موجودات وأصول ثابتة للمحل' },
  ]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSaveStartDate = () => {
    updateShopSettings({ activityStartDate });
    showFeedback('success', `تم تحديث تاريخ بداية نشاط المحل إلى: ${activityStartDate}`);
  };

  // Calculations for summary metrics
  const totals = useMemo(() => {
    let establishmentExpenses = 0;
    let fixedAssets = 0;
    let refundableDeposits = 0;
    let liabilityPayments = 0;
    let openingInventory = 0;
    let totalPaid = 0;
    let totalPayable = 0;

    preOpeningEntries.forEach((entry) => {
      const amt = Number(entry.amount) || 0;
      const cat = entry.category || (entry.type as any);

      if (cat === 'establishment_expense' || cat === 'operating_expense' || cat === 'operating_cost') {
        establishmentExpenses += amt;
      } else if (cat === 'fixed_asset') {
        fixedAssets += amt;
      } else if (cat === 'refundable_deposit' || cat === 'refundable_insurance' || cat === 'machine_deposit') {
        refundableDeposits += amt;
      } else if (cat === 'liability_payment' || cat === 'gamya_liability' || cat === 'installment_liability' || cat === 'borrowed_loan') {
        liabilityPayments += amt;
      } else if (cat === 'opening_inventory') {
        openingInventory += amt;
      }

      if (entry.paymentStatus === 'payable') {
        totalPayable += amt;
      } else {
        totalPaid += amt;
      }
    });

    const grandTotal =
      establishmentExpenses + fixedAssets + refundableDeposits + liabilityPayments + openingInventory;

    return {
      establishmentExpenses,
      fixedAssets,
      refundableDeposits,
      liabilityPayments,
      openingInventory,
      grandTotal,
      totalPaid,
      totalPayable,
    };
  }, [preOpeningEntries]);

  // Filtered entries
  const filteredEntries = useMemo(() => {
    return preOpeningEntries.filter((entry) => {
      const cat = entry.category || (entry.type as any);
      if (categoryFilter !== 'all') {
        if (categoryFilter === 'establishment_expense') {
          if (cat !== 'establishment_expense' && cat !== 'operating_expense' && cat !== 'operating_cost') return false;
        } else if (categoryFilter === 'refundable_deposit') {
          if (cat !== 'refundable_deposit' && cat !== 'refundable_insurance' && cat !== 'machine_deposit') return false;
        } else if (categoryFilter === 'liability_payment') {
          if (cat !== 'liability_payment' && cat !== 'gamya_liability' && cat !== 'installment_liability' && cat !== 'borrowed_loan') return false;
        } else if (cat !== categoryFilter) {
          return false;
        }
      }

      if (statusFilter !== 'all' && entry.paymentStatus !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [preOpeningEntries, categoryFilter, statusFilter]);

  // Open Add modal
  const handleOpenAdd = () => {
    setEditingEntryId(null);
    setFormData({
      title: '',
      amount: '',
      category: 'fixed_asset',
      paymentStatus: 'paid',
      fundingSource: 'owner_equity',
      fundingSourceDetail: '',
      date: activityStartDate,
      notes: '',
    });
    setIsAddEditModalOpen(true);
  };

  // Open Edit modal
  const handleOpenEdit = (entry: PreOpeningEntry) => {
    setEditingEntryId(entry.id);
    setFormData({
      title: entry.title,
      amount: String(entry.amount),
      category: (entry.category || entry.type || 'fixed_asset') as PreOpeningCategory,
      paymentStatus: entry.paymentStatus || (entry.isRefundable ? 'refundable' : 'paid'),
      fundingSource: entry.fundingSource || 'owner_equity',
      fundingSourceDetail: entry.fundingSourceDetail || entry.creditorName || '',
      date: entry.date || activityStartDate,
      notes: entry.notes || '',
    });
    setIsAddEditModalOpen(true);
  };

  // Submit Add / Edit
  const handleSubmitAddEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(formData.amount);
    if (!formData.title.trim() || isNaN(amountNum) || amountNum <= 0) {
      showFeedback('error', 'يرجى إدخال اسم البند ومبلغ صالح أكبر من صفر');
      return;
    }

    try {
      if (editingEntryId) {
        await updatePreOpeningEntry(editingEntryId, {
          title: formData.title.trim(),
          amount: amountNum,
          category: formData.category,
          type: formData.category as any,
          paymentStatus: formData.paymentStatus,
          isRefundable: formData.paymentStatus === 'refundable' || formData.category === 'refundable_deposit',
          fundingSource: formData.fundingSource,
          fundingSourceDetail: formData.fundingSourceDetail.trim() || undefined,
          date: formData.date || activityStartDate,
          notes: formData.notes.trim() || undefined,
        });
        showFeedback('success', `تم تعديل البند «${formData.title}» بنجاح`);
      } else {
        addPreOpeningEntry({
          title: formData.title.trim(),
          amount: amountNum,
          category: formData.category,
          type: formData.category as any,
          paymentStatus: formData.paymentStatus,
          isRefundable: formData.paymentStatus === 'refundable' || formData.category === 'refundable_deposit',
          fundingSource: formData.fundingSource,
          fundingSourceDetail: formData.fundingSourceDetail.trim() || undefined,
          date: formData.date || activityStartDate,
          notes: formData.notes.trim() || undefined,
        });
        showFeedback('success', `تمت إضافة بند التأسيس «${formData.title}» بنجاح`);
      }
      setIsAddEditModalOpen(false);
    } catch (err: any) {
      showFeedback('error', err.message || 'حدث خطأ أثناء حفظ البند');
    }
  };

  // Handle Delete
  const handleDelete = async (entry: PreOpeningEntry) => {
    if (!window.confirm(`هل أنت متأكد من حذف بند «${entry.title}» بقيمة ${entry.amount.toLocaleString()} ج.م؟`)) {
      return;
    }
    try {
      await deletePreOpeningEntry(entry.id);
      showFeedback('success', `تم حذف بند «${entry.title}» بنجاح`);
    } catch (err: any) {
      showFeedback('error', err.message || 'فشل حذف البند');
    }
  };

  // Open Split modal
  const handleOpenSplit = (entry: PreOpeningEntry) => {
    setSplitModalEntry(entry);
    // Provide sensible default half/half or 80/20 breakdown
    const half = Math.round(entry.amount / 2);
    setSplitParts([
      {
        title: `${entry.title} - مخزون وبضاعة`,
        amount: String(entry.amount >= 43000 ? 35000 : half),
        category: 'opening_inventory',
        notes: 'مخزون بضاعة أول المدة',
      },
      {
        title: `${entry.title} - أصول وتجهيزات`,
        amount: String(entry.amount >= 43000 ? 8000 : entry.amount - half),
        category: 'fixed_asset',
        notes: 'تجهيزات وموجودات رأسمالية للمحل',
      },
    ]);
  };

  // Submit Split
  const handleSubmitSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitModalEntry) return;

    const sumSplit = splitParts.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0);
    if (Math.abs(sumSplit - splitModalEntry.amount) > 0.01) {
      showFeedback(
        'error',
        `مجموع الأجزاء (${sumSplit.toLocaleString()} ج.م) لا يساوي المبلغ الأصلي (${splitModalEntry.amount.toLocaleString()} ج.م)`
      );
      return;
    }

    try {
      const itemsToCreate = splitParts.map((p) => ({
        title: p.title.trim(),
        amount: parseFloat(p.amount),
        category: p.category,
        type: p.category as any,
        paymentStatus: splitModalEntry.paymentStatus || 'paid',
        fundingSource: splitModalEntry.fundingSource || 'owner_equity',
        date: splitModalEntry.date || activityStartDate,
        notes: p.notes.trim() || undefined,
      }));

      await splitPreOpeningEntry(splitModalEntry.id, itemsToCreate);
      showFeedback(
        'success',
        `تم تقسيم بند «${splitModalEntry.title}» بنجاح إلى ${splitParts.length} أجزاء تفصيلية`
      );
      setSplitModalEntry(null);
    } catch (err: any) {
      showFeedback('error', err.message || 'فشل تقسيم البند');
    }
  };

  // Category labels and badges
  const getCategoryBadge = (cat?: PreOpeningCategory | string) => {
    switch (cat) {
      case 'establishment_expense':
      case 'operating_expense':
      case 'operating_cost':
        return { label: 'مصروفات تأسيس', color: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800' };
      case 'fixed_asset':
        return { label: 'أصول وتجهيزات', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800' };
      case 'refundable_deposit':
      case 'refundable_insurance':
      case 'machine_deposit':
        return { label: 'تأمينات مستردة', color: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800' };
      case 'liability_payment':
      case 'gamya_liability':
      case 'installment_liability':
      case 'borrowed_loan':
        return { label: 'مدفوعات والتزامات', color: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800' };
      case 'opening_inventory':
        return { label: 'مخزون افتتاحي', color: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-800' };
      default:
        return { label: 'بند عام', color: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-800' };
    }
  };

  const getStatusBadge = (status?: PreOpeningPaymentStatus | string) => {
    switch (status) {
      case 'paid':
        return { label: 'مدفوع', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400' };
      case 'payable':
        return { label: 'مستحق / آجل', color: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 font-bold' };
      case 'refundable':
        return { label: 'تأمين مسترد', color: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400' };
      default:
        return { label: 'مدفوع', color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
    }
  };

  const getFundingSourceLabel = (src?: PreOpeningFundingSource) => {
    switch (src) {
      case 'owner_equity':
        return 'رأس مال المالك / تمويل شخصي';
      case 'personal_funds':
        return 'سلفة / تمويل شخصي خارجي';
      case 'opening_cash':
        return 'الخزنة الافتتاحية';
      case 'deferred_credit':
        return 'آجل لمورد / دائن';
      default:
        return 'تمويل شخصي للتأسيس';
    }
  };

  return (
    <div dir="rtl" className="space-y-6 text-right font-['Cairo',sans-serif] pb-12 animate-in fade-in duration-200">
      {/* 1. Header & Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              <Landmark className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>بيانات تأسيس المحل والأرصدة الافتتاحية</span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  فترة ما قبل التشغيل
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                إدخال وتوثيق المصروفات والتجهيزات، الأصول، والتأمينات المدفوعة عند بداية النشاط لضبط الميزانية والتقارير
              </p>
            </div>
          </div>

          {/* Actions & Start Date */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Start Date Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-slate-500 dark:text-slate-400">تاريخ بدء النشاط:</span>
              <input
                type="date"
                value={activityStartDate}
                onChange={(e) => setActivityStartDate(e.target.value)}
                className="bg-transparent font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveStartDate}
                className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline mr-1"
                title="حفظ التاريخ"
              >
                حفظ
              </button>
            </div>

            {preOpeningEntries.length === 0 && (
              <button
                type="button"
                onClick={loadInitialEstablishmentItems}
                className="px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold hover:bg-teal-100 dark:hover:bg-teal-900/40 transition flex items-center gap-1.5 shadow-2xs"
              >
                <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>تحميل بنود التأسيس المبدئية (9 بنود)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة بند تأسيس</span>
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`mt-4 p-3 rounded-xl border flex items-center gap-2 text-xs animate-in fade-in ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-800 dark:text-red-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* 2. Mandatory Accounting Rules Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 text-xs text-amber-900 dark:text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold block">قواعد وضوابط محاسبية إلزامية لبيانات التأسيس:</span>
            <span className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed block">
              1. <strong>لا تُخصم هذه المبالغ إطلاقاً من رصيد الخزنة الحالي</strong> لأنها نفقات تاريخية دُفعت عند تأسيس المحل. • 
              2. <strong>لا تُضاف لمصروفات اليوم التشغيلية</strong> ولا تؤثر على الأرباح اليومية. • 
              3. التأمين المسترد يُعد أصلاً متداولاً وليس مصروفاً، وأقساط الماكينة سداد لشراء أصل رأسمالي.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'items' ? 'journal' : 'items')}
            className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-500 transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{activeTab === 'items' ? 'عرض القيود المحاسبية المقترحة' : 'العودة لجدول البنود'}</span>
          </button>
        </div>
      </div>

      {/* 3. Five Distinct Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Card 1: Establishment Expenses */}
        <div className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 mb-1">
            مصروفات التأسيس
          </div>
          <div className="text-lg font-black font-mono text-purple-900 dark:text-purple-100">
            {totals.establishmentExpenses.toLocaleString()}{' '}
            <span className="text-[10px] font-sans font-normal text-slate-400">ج.م</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">نثريات، اتصالات، مستلزمات</div>
        </div>

        {/* Card 2: Fixed Assets & Equipment */}
        <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-1">
            أصول وتجهيزات
          </div>
          <div className="text-lg font-black font-mono text-emerald-900 dark:text-emerald-100">
            {totals.fixedAssets.toLocaleString()}{' '}
            <span className="text-[10px] font-sans font-normal text-slate-400">ج.م</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">DVR، كاميرات، أجهزة</div>
        </div>

        {/* Card 3: Refundable Deposits */}
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300 mb-1">
            تأمينات وأمانات مستردة
          </div>
          <div className="text-lg font-black font-mono text-amber-900 dark:text-amber-100">
            {totals.refundableDeposits.toLocaleString()}{' '}
            <span className="text-[10px] font-sans font-normal text-slate-400">ج.م</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">تأمين ماكينة فوري (أصل متداول)</div>
        </div>

        {/* Card 4: Liabilities & Installments */}
        <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-blue-700 dark:text-blue-300 mb-1">
            مدفوعات والتزامات
          </div>
          <div className="text-lg font-black font-mono text-blue-900 dark:text-blue-100">
            {totals.liabilityPayments.toLocaleString()}{' '}
            <span className="text-[10px] font-sans font-normal text-slate-400">ج.م</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">أقساط الماكينة + الجمعيات</div>
        </div>

        {/* Card 5: Opening Inventory */}
        <div className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-900/50 rounded-2xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-teal-700 dark:text-teal-300 mb-1">
            مخزون وبضاعة البداية
          </div>
          <div className="text-lg font-black font-mono text-teal-900 dark:text-teal-100">
            {totals.openingInventory.toLocaleString()}{' '}
            <span className="text-[10px] font-sans font-normal text-slate-400">ج.م</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">بضاعة وموجودات أولية</div>
        </div>

        {/* Card 6: Grand Total */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-900 text-white rounded-2xl p-3.5 shadow-xs border border-slate-700">
          <div className="text-[11px] font-bold text-teal-300 mb-1">إجمالي تكاليف التأسيس</div>
          <div className="text-lg font-black font-mono text-white">
            {totals.grandTotal.toLocaleString()}{' '}
            <span className="text-[10px] font-sans font-normal text-slate-300">ج.م</span>
          </div>
          <div className="text-[10px] text-slate-300 mt-1 flex justify-between">
            <span>مدفوع: {totals.totalPaid.toLocaleString()}</span>
            {totals.totalPayable > 0 && <span className="text-rose-300">آجل: {totals.totalPayable.toLocaleString()}</span>}
          </div>
        </div>
      </div>

      {/* 4. Main Body: TAB 1 (Items Table) vs TAB 2 (Proposed Journal Entries) */}
      {activeTab === 'items' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold text-slate-600 dark:text-slate-400 ml-1">التصنيف:</span>
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  categoryFilter === 'all'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                الكل ({preOpeningEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('establishment_expense')}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  categoryFilter === 'establishment_expense'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                مصروفات تأسيس
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('fixed_asset')}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  categoryFilter === 'fixed_asset'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                أصول وتجهيزات
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('refundable_deposit')}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  categoryFilter === 'refundable_deposit'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                تأمينات مستردة
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('liability_payment')}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  categoryFilter === 'liability_payment'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                مدفوعات والتزامات
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('opening_inventory')}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  categoryFilter === 'opening_inventory'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                مخزون افتتاحي
              </button>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">الحالة:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">كافة الحالات</option>
                <option value="paid">مدفوع</option>
                <option value="payable">مستحق / آجل</option>
                <option value="refundable">تأمين مسترد</option>
              </select>
            </div>
          </div>

          {/* Items List */}
          {filteredEntries.length === 0 ? (
            <div className="text-center py-12 text-slate-400 space-y-3">
              <Package className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
              <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
                لا توجد بنود تأسيس مسجلة حالياً
              </div>
              <p className="text-xs max-w-sm mx-auto">
                يمكنك الضغط على «تحميل بنود التأسيس المبدئية» لإدراج البنود الـ 9 المتفق عليها أو إضافة بند جديد يدوياً.
              </p>
              {preOpeningEntries.length === 0 && (
                <button
                  type="button"
                  onClick={loadInitialEstablishmentItems}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition inline-flex items-center gap-2 shadow-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>تحميل بنود التأسيس الـ 9 المبدئية فورياً</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold bg-slate-50/50 dark:bg-slate-800/20">
                    <th className="py-3 px-3">بيان البند</th>
                    <th className="py-3 px-3">التصنيف المحاسبي</th>
                    <th className="py-3 px-3">المبلغ</th>
                    <th className="py-3 px-3">الحالة</th>
                    <th className="py-3 px-3">مصدر التمويل</th>
                    <th className="py-3 px-3">ملاحظات والتوجيه</th>
                    <th className="py-3 px-3 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredEntries.map((entry) => {
                    const catBadge = getCategoryBadge(entry.category || entry.type);
                    const statusBadge = getStatusBadge(entry.paymentStatus);

                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition group"
                      >
                        <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span>{entry.title}</span>
                            {entry.isSplit && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                                مجزأ
                              </span>
                            )}
                          </div>
                          {entry.date && (
                            <span className="text-[10px] text-slate-400 block font-normal">
                              التاريخ: {entry.date}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${catBadge.color}`}
                          >
                            {catBadge.label}
                          </span>
                        </td>

                        <td className="py-3 px-3 font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                          {entry.amount.toLocaleString()} <span className="text-[10px] font-sans font-normal text-slate-400">ج.م</span>
                        </td>

                        <td className="py-3 px-3">
                          <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold ${statusBadge.color}`}>
                            {statusBadge.label}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          <div className="text-[11px] font-medium">{getFundingSourceLabel(entry.fundingSource)}</div>
                          {entry.fundingSourceDetail && (
                            <div className="text-[10px] text-slate-400">({entry.fundingSourceDetail})</div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-slate-500 dark:text-slate-400 max-w-xs">
                          {entry.notes && <div className="truncate text-[11px]">{entry.notes}</div>}
                          {entry.accountingNotes && (
                            <div className="text-[10px] text-teal-600 dark:text-teal-400 truncate">
                              {entry.accountingNotes}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {/* Split Button (specifically allowed for any item, such as the 43,000 item) */}
                            <button
                              type="button"
                              onClick={() => handleOpenSplit(entry)}
                              className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition"
                              title="تقسيم / تجزئة البند إلى مخزون وأصول"
                            >
                              <Split className="w-3.5 h-3.5" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(entry)}
                              className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                              title="تعديل البند"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => handleDelete(entry)}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition"
                              title="حذف البند"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 5. TAB 2: Proposed Accounting Journal Entries (قيود اليومية المقترحة للمراجعة والاعتماد) */}
      {activeTab === 'journal' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>القيود المحاسبية المقترحة لتأسيس المحل (Double-Entry Journal)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                مراجعة القيد الافتتاحي المزدوج قبل أي ترحيل نهائي لضمان سلامة المركز المالي دون المساس بنقدية اليوم
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800">
                حالة القيد: مسودة مقترحة للمراجعة (غير مرحل تلقائياً)
              </span>
            </div>
          </div>

          {/* Journal Entry Paper / Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden text-xs">
            <div className="bg-slate-50 dark:bg-slate-800/50 p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  قيد إثبات الأصول وتكاليف التأسيس الافتتاحية للمحل
                </span>
                <span className="text-slate-400 text-xs block mt-0.5">
                  التاريخ المالي المعتمد: {activityStartDate}
                </span>
              </div>
              <div className="text-left font-mono font-bold text-xs text-slate-600 dark:text-slate-300">
                المجموع المتوازن: {totals.grandTotal.toLocaleString()} ج.م
              </div>
            </div>

            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/30 text-slate-500 font-bold">
                  <th className="py-2.5 px-4 w-28">مدين (Debit)</th>
                  <th className="py-2.5 px-4 w-28">دائن (Credit)</th>
                  <th className="py-2.5 px-4">اسم الحساب والبيان المحاسبي</th>
                  <th className="py-2.5 px-4 w-48">الأثر المالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono text-xs">
                {/* 1. Fixed Assets */}
                {totals.fixedAssets > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                      {totals.fixedAssets.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 dark:text-slate-700">—</td>
                    <td className="py-2.5 px-4 font-sans font-bold text-slate-900 dark:text-slate-100">
                      من حـ/ الأصول الثابتة والتجهيزات (DVR، كاميرات، أجهزة)
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-500">زيادة الأصول الرأسمالية بالميزانية</td>
                  </tr>
                )}

                {/* 2. Refundable Deposits */}
                {totals.refundableDeposits > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-amber-600 dark:text-amber-400">
                      {totals.refundableDeposits.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 dark:text-slate-700">—</td>
                    <td className="py-2.5 px-4 font-sans font-bold text-slate-900 dark:text-slate-100">
                      من حـ/ التأمينات والأمانات المستردة (تأمين ماكينة فوري)
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-500">أصل متداول قابل للاسترداد (ليس مصروفاً)</td>
                  </tr>
                )}

                {/* 3. Opening Inventory */}
                {totals.openingInventory > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-teal-600 dark:text-teal-400">
                      {totals.openingInventory.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 dark:text-slate-700">—</td>
                    <td className="py-2.5 px-4 font-sans font-bold text-slate-900 dark:text-slate-100">
                      من حـ/ مخزون بضاعة أول المدة وموجودات المحل
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-500">أصل متداول (مخزون بداية النشاط)</td>
                  </tr>
                )}

                {/* 4. Pre-opening Expenses */}
                {totals.establishmentExpenses > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-purple-600 dark:text-purple-400">
                      {totals.establishmentExpenses.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 dark:text-slate-700">—</td>
                    <td className="py-2.5 px-4 font-sans font-bold text-slate-900 dark:text-slate-100">
                      من حـ/ مصروفات التأسيس وما قبل التشغيل
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-500">تكاليف تأسيس تاريخية لا تمس أرباح اليوم</td>
                  </tr>
                )}

                {/* 5. Liabilities & Installments */}
                {totals.liabilityPayments > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-blue-600 dark:text-blue-400">
                      {totals.liabilityPayments.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 dark:text-slate-700">—</td>
                    <td className="py-2.5 px-4 font-sans font-bold text-slate-900 dark:text-slate-100">
                      من حـ/ سداد التزامات تمويلية وأقساط سابقة (ماكينة فوري والجمعية)
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-500">سداد التزامات رأسمالية لتمويل البداية</td>
                  </tr>
                )}

                {/* CREDIT SIDE */}
                <tr className="bg-teal-50/30 dark:bg-teal-950/20">
                  <td className="py-3 px-4 text-slate-300 dark:text-slate-700">—</td>
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    {totals.grandTotal.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-sans font-bold text-slate-900 dark:text-slate-100">
                    إلى حـ/ رأس مال المالك / التمويل الشخصي لتأسيس المحل (حقوق الملكية)
                  </td>
                  <td className="py-3 px-4 font-sans text-slate-500">حقوق ملكية ومساهمة المالك في التأسيس</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Educational Accounting Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                الأثر على الخزنة الحالية:
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold block text-sm">
                صفر جنيه (لا يوجد أي خصم)
              </span>
              <p className="text-slate-500 text-[11px]">
                رصيد الخزنة النقدية الحالي ثابت تماماً ولن يُخصم منه أي مليم لأن هذه المبالغ دُفعت تاريخياً من التمويل الشخصي للمالك قبل بدء النظام.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                الأثر على قائمة الدخل وأرباح اليوم:
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold block text-sm">
                صفر جنيه (لا تأثير على أرباح التشغيل)
              </span>
              <p className="text-slate-500 text-[11px]">
                نظام التقارير المالية يستبعد بنود التأسيس من مصروفات التشغيل اليومية حتى تظل هوامش أرباح المبيعات والصيانة دقيقة 100%.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                الأثر على المركز المالي والميزانية:
              </span>
              <span className="text-teal-600 dark:text-teal-400 font-bold block text-sm">
                توازن الأصول مع حقوق الملكية
              </span>
              <p className="text-slate-500 text-[11px]">
                يُثبت أصول المحل وتجهيزاته ومخزونه الافتتاحي في جانب الأصول مقابل رأس مال المالك في حقوق الملكية بدقة واحترافية.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: Add / Edit Entry */}
      {isAddEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative text-right">
            <button
              onClick={() => setIsAddEditModalOpen(false)}
              className="absolute left-5 top-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-600 dark:text-teal-400">
                {editingEntryId ? <Edit2 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  {editingEntryId ? 'تعديل بند تأسيس' : 'إضافة بند تأسيس جديد'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  تسجيل بيانات النفقة أو التجهيز وتصنيفها المحاسبي ومصدر التمويل
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitAddEdit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم / بيان البند:
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: جهاز DVR للكاميرات أو تأمين ماكينة فوري"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ (جنيه):
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف المحاسبي:
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                  >
                    <option value="fixed_asset">أصول وتجهيزات المحل</option>
                    <option value="establishment_expense">مصروفات تأسيس وما قبل التشغيل</option>
                    <option value="refundable_deposit">تأمينات وأمانات مستردة</option>
                    <option value="liability_payment">مدفوعات والتزامات تمويلية (أقساط/جمعيات)</option>
                    <option value="opening_inventory">مخزون وبضاعة افتتاحي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    حالة البند:
                  </label>
                  <select
                    value={formData.paymentStatus}
                    onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                  >
                    <option value="paid">مدفوع (مسدد بالكامل)</option>
                    <option value="payable">مستحق / آجل (دين على المحل)</option>
                    <option value="refundable">تأمين مسترد (أمانة لدى شركة)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    مصدر التمويل:
                  </label>
                  <select
                    value={formData.fundingSource}
                    onChange={(e) => setFormData({ ...formData, fundingSource: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                  >
                    <option value="owner_equity">رأس مال المالك / تمويل شخصي</option>
                    <option value="personal_funds">سلفة / تمويل خارجي</option>
                    <option value="opening_cash">الخزنة الافتتاحية</option>
                    <option value="deferred_credit">آجل لمورد / دائن</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  تفاصيل مصدر التمويل (اختياري):
                </label>
                <input
                  type="text"
                  placeholder="مثال: اسم الشخص أو الشركة أو الحساب"
                  value={formData.fundingSourceDetail}
                  onChange={(e) => setFormData({ ...formData, fundingSourceDetail: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات وتفاصيل إضافية:
                </label>
                <textarea
                  rows={2}
                  placeholder="أي تفاصيل عن المواصفات أو الفواتير أو الجهة..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddEditModalOpen(false)}
                  className="px-4 py-2 text-xs text-slate-500 hover:text-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-xs"
                >
                  {editingEntryId ? 'حفظ التعديلات' : 'إضافة البند'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. MODAL: Split Item Tool (تقسيم وتجزئة البند إلى مخزون وأصول) */}
      {splitModalEntry && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative text-right">
            <button
              onClick={() => setSplitModalEntry(null)}
              className="absolute left-5 top-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Split className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  تقسيم وتجزئة البند إلى مخزون وأصول منفصلة
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  البند الأصلي: «{splitModalEntry.title}» بمبلغ{' '}
                  <strong className="text-indigo-600 font-mono">{splitModalEntry.amount.toLocaleString()} ج.م</strong>
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitSplit} className="space-y-4 text-xs">
              <div className="space-y-3">
                {splitParts.map((part, index) => (
                  <div
                    key={index}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                        الجزء رقم {index + 1}:
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">اسم البند المجزأ:</label>
                        <input
                          type="text"
                          required
                          value={part.title}
                          onChange={(e) => {
                            const updated = [...splitParts];
                            updated[index].title = e.target.value;
                            setSplitParts(updated);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">المبلغ (ج.م):</label>
                        <input
                          type="number"
                          step="any"
                          required
                          value={part.amount}
                          onChange={(e) => {
                            const updated = [...splitParts];
                            updated[index].amount = e.target.value;
                            setSplitParts(updated);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">التصنيف المحاسبي:</label>
                      <select
                        value={part.category}
                        onChange={(e) => {
                          const updated = [...splitParts];
                          updated[index].category = e.target.value as any;
                          setSplitParts(updated);
                        }}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      >
                        <option value="opening_inventory">مخزون افتتاحي (بضاعة تجارية)</option>
                        <option value="fixed_asset">أصول وتجهيزات ثابتة</option>
                        <option value="establishment_expense">مصروفات تأسيس</option>
                        <option value="refundable_deposit">تأمينات مستردة</option>
                        <option value="liability_payment">مدفوعات والتزامات</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              {/* Total Balance Check */}
              {(() => {
                const currentSum = splitParts.reduce((a, b) => a + (parseFloat(b.amount) || 0), 0);
                const diff = splitModalEntry.amount - currentSum;
                const isBalanced = Math.abs(diff) < 0.01;

                return (
                  <div
                    className={`p-3 rounded-xl border text-xs flex justify-between items-center ${
                      isBalanced
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    <span>
                      إجمالي الأجزاء: <strong className="font-mono">{currentSum.toLocaleString()} ج.م</strong>
                    </span>
                    <span>
                      {isBalanced ? (
                        <span className="flex items-center gap-1 font-bold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>متطابق تماماً</span>
                        </span>
                      ) : (
                        <span className="font-bold">
                          المتبقي للتطابق: {diff.toLocaleString()} ج.م
                        </span>
                      )}
                    </span>
                  </div>
                );
              })()}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSplitModalEntry(null)}
                  className="px-4 py-2 text-xs text-slate-500 hover:text-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={
                    Math.abs(
                      splitModalEntry.amount -
                        splitParts.reduce((a, b) => a + (parseFloat(b.amount) || 0), 0)
                    ) >= 0.01
                  }
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-xs shadow-xs transition"
                >
                  تأكيد تقسيم البند
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
