import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Expense, ExpenseAccountingType, ExpenseCategoryItem, ExpenseEditLog } from '../types';
import {
  Receipt,
  Plus,
  Search,
  Calendar,
  Tag,
  DollarSign,
  FolderPlus,
  Edit2,
  Trash2,
  Archive,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Layers,
  ArrowRightLeft,
  Briefcase,
  Shield,
  HelpCircle,
  RefreshCw,
  Clock,
  Printer,
  History,
  AlertTriangle,
  FileText,
  User,
  Undo2,
  SlidersHorizontal,
  PieChart,
  Home,
  Zap,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { getLocalDateISO } from '../utils/date';

export const ExpensesView: React.FC = () => {
  const {
    expenses,
    accounts,
    currentUser,
    addExpense,
    updateExpense,
    cancelExpense,
    deleteExpense,
    expenseCategories,
    addExpenseCategory,
    updateExpenseCategory,
    toggleExpenseCategoryStatus,
    deleteExpenseCategory,
  } = useStore();

  // Active view tab
  const [activeTab, setActiveTab] = useState<'all' | 'recurring' | 'reports'>('all');

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [cancellingExpense, setCancellingExpense] = useState<Expense | null>(null);
  const [viewingAuditExpense, setViewingAuditExpense] = useState<Expense | null>(null);
  const [catToDelete, setCatToDelete] = useState<ExpenseCategoryItem | null>(null);

  // Filters state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedNatureFilter, setSelectedNatureFilter] = useState<string>('all');
  const [selectedPhaseFilter, setSelectedPhaseFilter] = useState<'all' | 'daily' | 'pre_opening'>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'active' | 'cancelled'>('all');
  const [datePeriod, setDatePeriod] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Add Expense Form State - Clean initial states without dummy data
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState<string>(() => getLocalDateISO());
  const [accountId, setAccountId] = useState<string>(() => {
    return localStorage.getItem('elhelal_last_expense_account_id') || 'acc_cash';
  });
  const [isPreOpening, setIsPreOpening] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringFrequency, setRecurringFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [nextDueDate, setNextDueDate] = useState('');
  const [notes, setNotes] = useState('');

  // Edit Expense Form State
  const [editTitle, setEditTitle] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editExpenseDate, setEditExpenseDate] = useState('');
  const [editAccountId, setEditAccountId] = useState('acc_cash');
  const [editIsPreOpening, setEditIsPreOpening] = useState(false);
  const [editIsRecurring, setEditIsRecurring] = useState(false);
  const [editRecurringFrequency, setEditRecurringFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [editNextDueDate, setEditNextDueDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');

  // Cancel Expense Reason State
  const [cancelReasonInput, setCancelReasonInput] = useState('');

  // Category Management Form State - Clean initial states
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<ExpenseAccountingType>('operating');
  const [categoryFormError, setCategoryFormError] = useState<string | null>(null);

  // Category Edit State
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatType, setEditCatType] = useState<ExpenseAccountingType>('operating');

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'info' | 'error'>('success');

  const showToast = (msg: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Valid payment accounts (Cash vault & user wallets only, completely isolating Fawry accounts and Yellow card)
  const payableAccounts = useMemo(() => {
    return accounts.filter(
      (a) =>
        !a.isArchived &&
        !a.id.startsWith('acc_fawry') &&
        a.id !== 'acc_yellow_card' &&
        a.id !== 'acc_fawry_yellow' &&
        !a.type.startsWith('fawry')
    );
  }, [accounts]);

  // Ensure default account exists in payable accounts
  useEffect(() => {
    if (payableAccounts.length > 0 && !payableAccounts.some((a) => a.id === accountId)) {
      setAccountId(payableAccounts[0].id);
    }
  }, [payableAccounts, accountId]);

  // Active categories list
  const activeCategories = useMemo(() => {
    return (expenseCategories || []).filter((c) => c.isActive && !c.isArchived);
  }, [expenseCategories]);

  // Set default selected category for Add Expense modal when opened
  useEffect(() => {
    if (activeCategories.length > 0 && !categoryId) {
      setCategoryId(activeCategories[0].id);
    }
  }, [activeCategories, categoryId]);

  // Accounting Type Helper: labels, colors, and definitions
  const getAccountingTypeMeta = (type?: ExpenseAccountingType) => {
    switch (type) {
      case 'asset':
        return {
          label: 'أصل وتجهيزات رأسمالية',
          shortLabel: 'أصل رأسمالي',
          badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
          desc: 'تجهيزات، ديكور، أرفف أو أجهزة للمحل (لا يخصم من ربح النشاط التشغيلي)',
        };
      case 'deposit_security':
        return {
          label: 'تأمين مسترد (محل / عداد)',
          shortLabel: 'تأمين مسترد',
          badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
          desc: 'مبلغ تأمين مسترد مستقبلاً - ليس مصروفاً استهلاكياً',
        };
      case 'loan_repayment':
        return {
          label: 'سداد قروض والتزامات',
          shortLabel: 'سداد قرض',
          badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
          desc: 'سداد مديونيات أو التزامات سابقة لأشخاص أو جهات',
        };
      case 'gamya':
        return {
          label: 'أقساط جمعيات شهرية',
          shortLabel: 'قسط جمعية',
          badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
          desc: 'سداد أقساط جمعيات دورية (التزام مالي منفصل عن ربح المحل)',
        };
      case 'personal_drawing':
        return {
          label: 'مسحوبات شخصية للمالك',
          shortLabel: 'سحب شخصي',
          badgeClass: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
          desc: 'مسحوبات المالك الخاصة للإنفاق المنزلي (لا تخصم من أرباح تشغيل المحل)',
        };
      case 'pre_opening':
        return {
          label: 'مصروفات ما قبل الافتتاح والتأسيس',
          shortLabel: 'تأسيس وافتتاح',
          badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
          desc: 'تكاليف تشطيب وتجهيز ما قبل بدء النشاط التجاري الفعلي',
        };
      case 'operating':
      default:
        return {
          label: 'مصروف تشغيلي دوري',
          shortLabel: 'تشغيلي دوري',
          badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
          desc: 'إيجار، كهرباء، رواتب، أدوات صيانة (يخصم مباشرة من أرباح النشاط)',
        };
    }
  };

  // Helper to resolve category display name
  const getCategoryDisplay = (exp: Expense) => {
    if (exp.categoryName) return exp.categoryName;
    const found = (expenseCategories || []).find(
      (c) => c.id === exp.category || c.code === exp.category || c.name === exp.category
    );
    if (found) return found.name;
    return exp.category;
  };

  // Helper to count usage of category in past expenses
  const getCategoryUsageCount = (cat: ExpenseCategoryItem) => {
    return (expenses || []).filter(
      (e) => e.category === cat.id || e.category === cat.code || e.category === cat.name
    ).length;
  };

  // Filtered Expenses by Nature, Phase, Status, Date Period, Category, and Search
  const filteredExpenses = useMemo(() => {
    return (expenses || []).filter((e) => {
      // 1. Status Filter
      if (selectedStatusFilter === 'active' && e.status === 'cancelled') return false;
      if (selectedStatusFilter === 'cancelled' && e.status !== 'cancelled') return false;

      // 2. Phase Filter (Daily vs Pre-Opening)
      if (selectedPhaseFilter === 'daily' && (e.isPreOpening || e.accountingType === 'pre_opening')) return false;
      if (selectedPhaseFilter === 'pre_opening' && !e.isPreOpening && e.accountingType !== 'pre_opening') return false;

      // 3. Nature Filter
      if (selectedNatureFilter !== 'all') {
        const expNature = e.accountingType || 'operating';
        if (expNature !== selectedNatureFilter) return false;
      }

      // 4. Category Filter
      if (selectedCategory !== 'all') {
        const catObj = (expenseCategories || []).find((c) => c.id === selectedCategory);
        if (catObj) {
          const match =
            e.category === catObj.id ||
            e.category === catObj.code ||
            e.category === catObj.name ||
            e.categoryName === catObj.name;
          if (!match) return false;
        } else if (e.category !== selectedCategory) {
          return false;
        }
      }

      // 5. Date Period Filter
      if (datePeriod !== 'all') {
        const expD = new Date(e.date);
        const now = new Date();

        if (datePeriod === 'today') {
          const isToday =
            expD.getFullYear() === now.getFullYear() &&
            expD.getMonth() === now.getMonth() &&
            expD.getDate() === now.getDate();
          if (!isToday) return false;
        } else if (datePeriod === 'week') {
          const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (expD < weekAgo) return false;
        } else if (datePeriod === 'month') {
          const isThisMonth =
            expD.getFullYear() === now.getFullYear() && expD.getMonth() === now.getMonth();
          if (!isThisMonth) return false;
        } else if (datePeriod === 'custom') {
          if (customStartDate) {
            const start = new Date(customStartDate + 'T00:00:00');
            if (expD < start) return false;
          }
          if (customEndDate) {
            const end = new Date(customEndDate + 'T23:59:59');
            if (expD > end) return false;
          }
        }
      }

      // 6. Search Term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const titleMatch = e.title.toLowerCase().includes(q);
        const notesMatch = e.notes ? e.notes.toLowerCase().includes(q) : false;
        const catMatch = e.categoryName ? e.categoryName.toLowerCase().includes(q) : false;
        const userMatch = e.userName ? e.userName.toLowerCase().includes(q) : false;
        if (!titleMatch && !notesMatch && !catMatch && !userMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      const timeA = new Date(a.date || 0).getTime() || 0;
      const timeB = new Date(b.date || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });
  }, [
    expenses,
    selectedStatusFilter,
    selectedPhaseFilter,
    selectedNatureFilter,
    selectedCategory,
    datePeriod,
    customStartDate,
    customEndDate,
    searchTerm,
    expenseCategories,
  ]);

  // Breakdown of Totals (Excluding cancelled expenses)
  const totals = useMemo(() => {
    let all = 0;
    let operating = 0;
    let personal = 0;
    let asset = 0;
    let deposit = 0;
    let loanGamya = 0;
    let preOpening = 0;

    filteredExpenses.forEach((exp) => {
      if (exp.status === 'cancelled') return;
      const amt = Number(exp.amount) || 0;
      all += amt;

      if (exp.isPreOpening || exp.accountingType === 'pre_opening') {
        preOpening += amt;
      } else {
        const nature = exp.accountingType || 'operating';
        if (nature === 'operating') operating += amt;
        else if (nature === 'personal_drawing') personal += amt;
        else if (nature === 'asset') asset += amt;
        else if (nature === 'deposit_security') deposit += amt;
        else if (nature === 'loan_repayment' || nature === 'gamya') loanGamya += amt;
      }
    });

    return { all, operating, personal, asset, deposit, loanGamya, preOpening };
  }, [filteredExpenses]);

  // Recurring Expenses List
  const recurringExpenses = useMemo(() => {
    return (expenses || []).filter((e) => e.isRecurring && e.status !== 'cancelled');
  }, [expenses]);

  // Category Breakdown for Reports
  const categoryAnalytics = useMemo(() => {
    const map: Record<string, { name: string; accountingType: ExpenseAccountingType; total: number; count: number }> = {};
    let grandTotal = 0;

    filteredExpenses.forEach((exp) => {
      if (exp.status === 'cancelled') return;
      const amt = Number(exp.amount) || 0;
      grandTotal += amt;
      const name = getCategoryDisplay(exp);
      const accType = exp.accountingType || 'operating';
      if (!map[name]) {
        map[name] = { name, accountingType: accType, total: 0, count: 0 };
      }
      map[name].total += amt;
      map[name].count += 1;
    });

    const list = Object.values(map).sort((a, b) => b.total - a.total);
    return { list, grandTotal };
  }, [filteredExpenses]);

  // Handle Submit New Expense
  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount) || 0;
    if (!title.trim() || amt <= 0) {
      showToast('يرجى كتابة بيان المصروف وإدخال مبلغ صحيح', 'error');
      return;
    }

    const selectedCatItem = (expenseCategories || []).find((c) => c.id === categoryId);
    const resolvedCatCode = selectedCatItem ? (selectedCatItem.code || selectedCatItem.id) : categoryId;
    const resolvedCatName = selectedCatItem ? selectedCatItem.name : categoryId;
    const resolvedNature: ExpenseAccountingType = isPreOpening
      ? 'pre_opening'
      : selectedCatItem
      ? selectedCatItem.accountingType
      : 'operating';

    addExpense({
      title: title.trim(),
      category: resolvedCatCode,
      categoryName: resolvedCatName,
      accountingType: resolvedNature,
      amount: amt,
      accountId,
      date: expenseDate ? new Date(expenseDate).toISOString() : new Date().toISOString(),
      isPreOpening,
      isRecurring,
      recurringFrequency: isRecurring ? recurringFrequency : undefined,
      nextDueDate: isRecurring && nextDueDate ? nextDueDate : undefined,
      notes: notes.trim() || undefined,
      status: 'active',
    });

    // Remember last used account
    localStorage.setItem('elhelal_last_expense_account_id', accountId);

    showToast('تم تسجيل المصروف بنجاح وخصم المبلغ من الحساب المحدد');
    setShowAddModal(false);
    setTitle('');
    setAmount('');
    setNotes('');
    setIsPreOpening(false);
    setIsRecurring(false);
    setNextDueDate('');
    setExpenseDate(getLocalDateISO());
  };

  // Open Edit Expense Modal
  const handleOpenEditExpense = (exp: Expense) => {
    setEditingExpense(exp);
    setEditTitle(exp.title);
    setEditCategoryId(exp.category);
    setEditAmount(exp.amount.toString());
    setEditExpenseDate(exp.date.split('T')[0]);
    setEditAccountId(exp.accountId);
    setEditIsPreOpening(Boolean(exp.isPreOpening || exp.accountingType === 'pre_opening'));
    setEditIsRecurring(Boolean(exp.isRecurring));
    setEditRecurringFrequency(exp.recurringFrequency || 'monthly');
    setEditNextDueDate(exp.nextDueDate || '');
    setEditNotes(exp.notes || '');
    setEditReason('');
  };

  // Submit Expense Edit
  const handleSaveExpenseEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;
    const amt = parseFloat(editAmount) || 0;
    if (!editTitle.trim() || amt <= 0) {
      showToast('يرجى كتابة بيان المصروف وإدخال مبلغ صحيح', 'error');
      return;
    }

    const selectedCatItem = (expenseCategories || []).find((c) => c.id === editCategoryId);
    const resolvedCatCode = selectedCatItem ? (selectedCatItem.code || selectedCatItem.id) : editCategoryId;
    const resolvedCatName = selectedCatItem ? selectedCatItem.name : editCategoryId;
    const resolvedNature: ExpenseAccountingType = editIsPreOpening
      ? 'pre_opening'
      : selectedCatItem
      ? selectedCatItem.accountingType
      : 'operating';

    const res = updateExpense(
      editingExpense.id,
      {
        title: editTitle.trim(),
        category: resolvedCatCode,
        categoryName: resolvedCatName,
        accountingType: resolvedNature,
        amount: amt,
        accountId: editAccountId,
        date: editExpenseDate ? new Date(editExpenseDate).toISOString() : editingExpense.date,
        isPreOpening: editIsPreOpening,
        isRecurring: editIsRecurring,
        recurringFrequency: editIsRecurring ? editRecurringFrequency : undefined,
        nextDueDate: editIsRecurring && editNextDueDate ? editNextDueDate : undefined,
        notes: editNotes.trim() || undefined,
      },
      editReason.trim() || 'تعديل بيانات المصروف وتصحيح الحساب'
    );

    if (res.success) {
      showToast('تم تعديل المصروف وتصحيح أرصدة الخزنة بنجاح');
      setEditingExpense(null);
    } else {
      showToast(res.error || 'فشل تعديل المصروف', 'error');
    }
  };

  // Confirm Expense Cancellation
  const handleConfirmCancelExpense = () => {
    if (!cancellingExpense) return;
    const res = cancelExpense(
      cancellingExpense.id,
      cancelReasonInput.trim() || 'إلغاء المصروف بناءً على طلب المستخدم ورد القيمة للخزنة'
    );

    if (res.success) {
      showToast(`تم إلغاء المصروف ورد مبلغ ${cancellingExpense.amount.toLocaleString()} ج.م للخزنة بنجاح`);
      setCancellingExpense(null);
      setCancelReasonInput('');
    } else {
      showToast(res.error || 'تعذر إلغاء المصروف', 'error');
    }
  };

  // Handle Add New Expense Category
  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryFormError(null);

    const trimmedName = newCatName.trim();
    if (!trimmedName) {
      setCategoryFormError('يرجى إدخال اسم التصنيف');
      return;
    }

    const res = addExpenseCategory({
      name: trimmedName,
      accountingType: newCatType,
    });

    if (!res.success) {
      setCategoryFormError(res.error || 'فشل إضافة التصنيف');
      return;
    }

    showToast(`تم إضافة تصنيف المصروف «${trimmedName}» بنجاح`);
    setNewCatName('');
    setNewCatType('operating');
    setCategoryFormError(null);
  };

  // Handle Update Category
  const handleSaveEditCategory = (catId: string) => {
    if (!editCatName.trim()) {
      showToast('اسم التصنيف لا يمكن أن يكون فارغاً', 'error');
      return;
    }

    const res = updateExpenseCategory(catId, {
      name: editCatName.trim(),
      accountingType: editCatType,
    });

    if (res.success) {
      showToast('تم تحديث بيانات التصنيف بنجاح');
      setEditingCatId(null);
    } else {
      showToast(res.error || 'تعذر التحديث', 'error');
    }
  };

  // Start inline editing of category
  const startEditingCategory = (cat: ExpenseCategoryItem) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatType(cat.accountingType);
  };

  // Handle Delete or Archive Category
  const handleConfirmDeleteCategory = () => {
    if (!catToDelete) return;
    const res = deleteExpenseCategory(catToDelete.id);
    showToast(res.message, res.archived ? 'info' : 'success');
    setCatToDelete(null);
  };

  // Trigger quick recurring payment
  const handlePayRecurringNow = (recExp: Expense) => {
    setTitle(recExp.title);
    setCategoryId(recExp.category);
    setAmount(recExp.amount.toString());
    setAccountId(recExp.accountId);
    setIsPreOpening(false);
    setIsRecurring(true);
    setRecurringFrequency(recExp.recurringFrequency || 'monthly');
    setNotes(`سداد دفعة متكررة عن دورة ${new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}`);
    setShowAddModal(true);
  };

  const currentlySelectedCat = (expenseCategories || []).find((c) => c.id === categoryId);

  return (
    <div className="space-y-6 text-right pb-10">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-3.5 border rounded-xl text-xs font-bold animate-fade-in flex items-center justify-between shadow-lg ${
            toastType === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              : toastType === 'info'
              ? 'bg-blue-500/15 border-blue-500/30 text-blue-300'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastType === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : toastType === 'info' ? (
              <Archive className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toastMessage}</span>
          </div>
          <button type="button" onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white p-1">
            ✕
          </button>
        </div>
      )}

      {/* Main Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center border border-rose-500/20 shadow-inner">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-white">إدارة وضبط مصروفات الهلال ستور</h1>
              <span className="text-[11px] font-bold bg-slate-800 text-slate-300 px-2 py-0.5 rounded-lg border border-slate-700">
                {expenseCategories.length} نوع مصروف
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              فصل محاسبي دقيق للمصروفات التشغيلية، المسحوبات الشخصية، الأصول، التأمينات، وما قبل الافتتاح
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowCategoryModal(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-bold transition shadow-sm active:scale-95"
          >
            <FolderPlus className="w-4 h-4 text-amber-400" />
            <span>+ إضافة نوع مصروف</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTitle('');
              setAmount('');
              setNotes('');
              setIsPreOpening(false);
              setIsRecurring(false);
              setShowAddModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-lg shadow-rose-600/20 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل مصروف جديد</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Cards - Rigorous Accounting Separation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {/* 1. إجمالي المصروفات النشطة */}
        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-bold text-slate-300">إجمالي النفقات</span>
            <DollarSign className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-xl font-black font-mono text-white mt-1">
            {totals.all.toLocaleString()} <span className="text-[11px] text-slate-400 font-sans">ج.م</span>
          </div>
          <span className="text-[10px] text-slate-500 mt-1">كافة الحركات غير الملغاة</span>
        </div>

        {/* 2. تشغيلي دوري (يخصم من الربح) */}
        <div className="bg-slate-900 p-4 rounded-xl border border-emerald-500/30 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-emerald-400 mb-1">
            <span className="font-bold">تشغيل المحل (يخصم)</span>
            <Briefcase className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black font-mono text-emerald-400 mt-1">
            {totals.operating.toLocaleString()} <span className="text-[11px] text-slate-400 font-sans">ج.م</span>
          </div>
          <span className="text-[10px] text-emerald-500/80 mt-1">تؤثر على صافي أرباح المحل</span>
        </div>

        {/* 3. مسحوبات شخصية للمالك */}
        <div className="bg-slate-900 p-4 rounded-xl border border-pink-500/30 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-pink-400 mb-1">
            <span className="font-bold">مسحوبات شخصية</span>
            <User className="w-4 h-4 text-pink-400" />
          </div>
          <div className="text-xl font-black font-mono text-pink-400 mt-1">
            {totals.personal.toLocaleString()} <span className="text-[11px] text-slate-400 font-sans">ج.م</span>
          </div>
          <span className="text-[10px] text-pink-400/80 mt-1">حساب المالك الخاص (لا يخصم من الربح)</span>
        </div>

        {/* 4. أصول وتجهيزات رأسمالية */}
        <div className="bg-slate-900 p-4 rounded-xl border border-blue-500/30 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-blue-400 mb-1">
            <span className="font-bold">أصول وتجهيزات</span>
            <Tag className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl font-black font-mono text-blue-400 mt-1">
            {totals.asset.toLocaleString()} <span className="text-[11px] text-slate-400 font-sans">ج.م</span>
          </div>
          <span className="text-[10px] text-blue-400/80 mt-1">تجهيزات رأسمالية للمحل</span>
        </div>

        {/* 5. تأمينات وقروض وجمعيات */}
        <div className="bg-slate-900 p-4 rounded-xl border border-purple-500/30 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-purple-400 mb-1">
            <span className="font-bold">تأمينات والتزامات</span>
            <Shield className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-xl font-black font-mono text-purple-300 mt-1">
            {(totals.deposit + totals.loanGamya).toLocaleString()} <span className="text-[11px] text-slate-400 font-sans">ج.م</span>
          </div>
          <span className="text-[10px] text-purple-400/80 mt-1">تأمينات مستردة + أقساط وقروض</span>
        </div>

        {/* 6. ما قبل الافتتاح والتأسيس */}
        <div className="bg-slate-900 p-4 rounded-xl border border-cyan-500/30 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-cyan-400 mb-1">
            <span className="font-bold">ما قبل الافتتاح</span>
            <Home className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-xl font-black font-mono text-cyan-300 mt-1">
            {totals.preOpening.toLocaleString()} <span className="text-[11px] text-slate-400 font-sans">ج.م</span>
          </div>
          <span className="text-[10px] text-cyan-400/80 mt-1">تشطيب وتأسيس سابق للمحل</span>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'all'
              ? 'bg-rose-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>سجل المصروفات الكامل ({filteredExpenses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('recurring')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'recurring'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <RefreshCw className="w-4 h-4" />
          <span>المصروفات الدورية والمتكررة ({recurringExpenses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'reports'
              ? 'bg-teal-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <PieChart className="w-4 h-4" />
          <span>التقارير والتحليل حسب التصنيف</span>
        </button>
      </div>

      {/* ===================== TAB 1: ALL EXPENSES LEDGER ===================== */}
      {activeTab === 'all' && (
        <div className="space-y-4">
          {/* Controls Bar: Search, Filters, Category Pills */}
          <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search */}
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 absolute right-3.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="بحث ببيان المصروف أو الملاحظة أو المستخدم..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-10 pl-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-rose-500"
                />
              </div>

              {/* Nature Filter */}
              <div className="md:col-span-3">
                <select
                  value={selectedNatureFilter}
                  onChange={(e) => setSelectedNatureFilter(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-rose-500 font-bold"
                >
                  <option value="all">كل الطبيعة المحاسبية</option>
                  <option value="operating">تشغيلي دوري فقط (يخصم من الربح)</option>
                  <option value="personal_drawing">مسحوبات شخصية للمالك فقط</option>
                  <option value="asset">أصول وتجهيزات رأسمالية فقط</option>
                  <option value="deposit_security">تأمينات مستردة فقط</option>
                  <option value="loan_repayment">سداد قروض والتزامات</option>
                  <option value="gamya">أقساط جمعيات فقط</option>
                  <option value="pre_opening">ما قبل الافتتاح والتأسيس</option>
                </select>
              </div>

              {/* Phase Filter (اليومي مقابل ما قبل الافتتاح) */}
              <div className="md:col-span-2">
                <select
                  value={selectedPhaseFilter}
                  onChange={(e) => setSelectedPhaseFilter(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-rose-500"
                >
                  <option value="all">كل الفترات (يومي + افتتاح)</option>
                  <option value="daily">المصروفات اليومية فقط</option>
                  <option value="pre_opening">تأسيس ما قبل الافتتاح فقط</option>
                </select>
              </div>

              {/* Status Filter */}
              <div className="md:col-span-3">
                <select
                  value={selectedStatusFilter}
                  onChange={(e) => setSelectedStatusFilter(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-rose-500"
                >
                  <option value="all">كافة الحالات (نشط + ملغى)</option>
                  <option value="active">المصروفات النشطة والمقيدة فقط</option>
                  <option value="cancelled">المصروفات الملغاة والمستردة فقط</option>
                </select>
              </div>
            </div>

            {/* Date Period Quick Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-400 font-bold ml-1">الفترة الزمنية:</span>
                {[
                  { id: 'all', label: 'كل الفترات' },
                  { id: 'today', label: 'اليوم' },
                  { id: 'week', label: 'هذا الأسبوع' },
                  { id: 'month', label: 'هذا الشهر' },
                  { id: 'custom', label: 'فترة مخصصة' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDatePeriod(p.id as any)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                      datePeriod === p.id
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {datePeriod === 'custom' && (
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span>من:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                  />
                  <span>إلى:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                  />
                </div>
              )}
            </div>

            {/* Dynamic Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full pb-1 text-xs pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 ${
                  selectedCategory === 'all'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                الكل ({expenses.length})
              </button>

              {(expenseCategories || []).map((cat) => {
                const isSelected = selectedCategory === cat.id;
                const count = getCategoryUsageCount(cat);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    } ${cat.isArchived ? 'opacity-60 italic' : ''}`}
                  >
                    <span>{cat.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                    {cat.isArchived && <span className="text-[9px] text-amber-400">(مؤرشف)</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expenses Table */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-sm w-full min-w-0">
            <div className="w-full max-w-full overflow-x-auto min-w-0">
              <table className="w-full min-w-[850px] text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60">
                    <th className="py-3 px-3.5">التاريخ والوقت</th>
                    <th className="py-3 px-3.5">بيان المصروف</th>
                    <th className="py-3 px-3.5">نوع وتصنيف المصروف</th>
                    <th className="py-3 px-3.5">الطبيعة المحاسبية</th>
                    <th className="py-3 px-3.5">حساب الدفع (الخزنة/المحفظة)</th>
                    <th className="py-3 px-3.5">المبلغ</th>
                    <th className="py-3 px-3.5">الملاحظات</th>
                    <th className="py-3 px-3.5 text-center">الإجراءات والتدقيق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        <Receipt className="w-10 h-10 mx-auto mb-2 opacity-30 text-rose-400" />
                        لا توجد مصروفات مسجلة تطابق شروط الفلترة المحددة
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((exp) => {
                      const isCancelled = exp.status === 'cancelled';
                      const natureMeta = getAccountingTypeMeta(exp.accountingType);
                      const isPreOp = exp.isPreOpening || exp.accountingType === 'pre_opening';
                      const hasAudit = exp.editHistory && exp.editHistory.length > 0;

                      return (
                        <tr
                          key={exp.id}
                          className={`hover:bg-slate-800/40 transition ${
                            isCancelled ? 'bg-rose-950/10 opacity-70' : ''
                          }`}
                        >
                          {/* Date */}
                          <td className="py-3 px-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                            {new Date(exp.date).toLocaleDateString('ar-EG')}
                            <span className="text-slate-600 mx-1">|</span>
                            {new Date(exp.date).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>

                          {/* Title */}
                          <td className="py-3 px-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`font-bold ${isCancelled ? 'line-through text-slate-400' : 'text-white'}`}>
                                {exp.title}
                              </span>
                              {isCancelled && (
                                <span className="text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.2 rounded font-bold">
                                  ملغى ومسترد
                                </span>
                              )}
                              {isPreOp && (
                                <span className="text-[10px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.2 rounded font-bold">
                                  ما قبل الافتتاح
                                </span>
                              )}
                              {exp.isRecurring && (
                                <span className="text-[10px] bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.2 rounded font-bold flex items-center gap-0.5">
                                  <RefreshCw className="w-2.5 h-2.5" />
                                  متكرر
                                </span>
                              )}
                            </div>
                            {isCancelled && exp.cancelReason && (
                              <div className="text-[10px] text-rose-400/90 mt-0.5">
                                سبب الإلغاء: {exp.cancelReason} ({exp.cancelledBy || 'المدير'})
                              </div>
                            )}
                          </td>

                          {/* Category */}
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-800 text-slate-200 border border-slate-700">
                              <Tag className="w-3 h-3 text-rose-400" />
                              {getCategoryDisplay(exp)}
                            </span>
                          </td>

                          {/* Accounting Nature */}
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${natureMeta.badgeClass}`}
                              title={natureMeta.desc}
                            >
                              {natureMeta.shortLabel}
                            </span>
                          </td>

                          {/* Paying Account */}
                          <td className="py-3 px-3.5 text-slate-300 whitespace-nowrap">
                            <span className="font-semibold text-[11px] bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
                              {accounts.find((a) => a.id === exp.accountId)?.name || exp.accountId}
                            </span>
                          </td>

                          {/* Amount */}
                          <td className="py-3 px-3.5 font-bold font-mono text-sm whitespace-nowrap">
                            <span className={isCancelled ? 'line-through text-slate-500' : 'text-rose-400'}>
                              -{exp.amount.toLocaleString()} ج.م
                            </span>
                          </td>

                          {/* Notes */}
                          <td className="py-3 px-3.5 text-slate-400 text-[11px] max-w-[170px] truncate">
                            {exp.notes || '-'}
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-3.5 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {!isCancelled && (
                                <>
                                  {/* Edit button */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditExpense(exp)}
                                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition"
                                    title="تعديل بيانات المصروف وتصحيح الحساب"
                                  >
                                    <Edit2 className="w-3.5 h-3.5 text-violet-400" />
                                  </button>

                                  {/* Cancel button */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancellingExpense(exp);
                                      setCancelReasonInput('');
                                    }}
                                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition"
                                    title="إلغاء المصروف واسترداد المبلغ للخزنة"
                                  >
                                    <Undo2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              {/* Audit trail button if modified */}
                              {hasAudit && (
                                <button
                                  type="button"
                                  onClick={() => setViewingAuditExpense(exp)}
                                  className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 transition"
                                  title="عرض سجل التعديلات والتدقيق"
                                >
                                  <History className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 2: RECURRING EXPENSES ===================== */}
      {activeTab === 'recurring' && (
        <div className="space-y-4">
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-indigo-400" />
                المصروفات والاشتراكات الدورية المتكررة
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                تتبع التزامات المحل الشهرية (إيجار، كهرباء، إنترنت، جمعيات) مع تسجيل الدفعات بضغطة زر
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTitle('');
                setAmount('');
                setNotes('');
                setIsRecurring(true);
                setShowAddModal(true);
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-md"
            >
              + إضافة التزام دوري جديد
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recurringExpenses.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
                <RefreshCw className="w-10 h-10 mx-auto mb-2 opacity-30 text-indigo-400" />
                لا توجد مصروفات متكررة مسجلة حالياً. يمكنك تحديد «مصروف دوري متكرر» عند تسجيل أي مصروف.
              </div>
            ) : (
              recurringExpenses.map((rec) => {
                const natureMeta = getAccountingTypeMeta(rec.accountingType);
                return (
                  <div
                    key={rec.id}
                    className="bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-sm flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                        <span className="font-bold text-sm text-white">{rec.title}</span>
                        <span className="text-xs font-mono font-bold text-rose-400">
                          {rec.amount.toLocaleString()} ج.م
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-slate-400">
                        <div className="flex items-center justify-between">
                          <span>التصنيف:</span>
                          <span className="text-slate-200 font-bold">{getCategoryDisplay(rec)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>الدورية:</span>
                          <span className="text-indigo-400 font-bold">
                            {rec.recurringFrequency === 'daily'
                              ? 'يومياً'
                              : rec.recurringFrequency === 'weekly'
                              ? 'أسبوعياً'
                              : rec.recurringFrequency === 'yearly'
                              ? 'سنوياً'
                              : 'شهرياً'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>طبيعة المصروف:</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${natureMeta.badgeClass}`}>
                            {natureMeta.shortLabel}
                          </span>
                        </div>
                        {rec.nextDueDate && (
                          <div className="flex items-center justify-between">
                            <span>تاريخ الاستحقاق:</span>
                            <span className="text-amber-400 font-mono font-bold">{rec.nextDueDate}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span>حساب الدفع الافتراضي:</span>
                          <span className="text-slate-200">{accounts.find((a) => a.id === rec.accountId)?.name}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePayRecurringNow(rec)}
                      className="w-full py-2 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>تسجيل صرف دفعة الآن</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: REPORTS & ANALYTICS ===================== */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <PieChart className="w-4 h-4 text-teal-400" />
                تقرير وتحليل توزيع المصروفات حسب التصنيف والفترة
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                إجمالي المصروفات المصنفة: {categoryAnalytics.grandTotal.toLocaleString()} ج.م
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 transition"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة كشف المصروفات</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Category Analysis Table */}
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-sm">
              <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                <Tag className="w-4 h-4 text-rose-400" />
                <span>توزيع المصروفات حسب التصنيف</span>
              </h3>
              <div className="space-y-3">
                {categoryAnalytics.list.map((catItem) => {
                  const pct = categoryAnalytics.grandTotal > 0 ? (catItem.total / categoryAnalytics.grandTotal) * 100 : 0;
                  const meta = getAccountingTypeMeta(catItem.accountingType);
                  return (
                    <div key={catItem.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-200">{catItem.name}</span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded border ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-bold text-white">{catItem.total.toLocaleString()} ج.م</span>
                          <span className="text-[11px] text-slate-400">({pct.toFixed(1)}%)</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-rose-500 h-1.5 rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Accounting Nature Breakdown */}
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                <span>التوزيع المحاسبي للنفقات والأرباح</span>
              </h3>

              <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-400 font-bold">1. مصروفات تشغيلية (تخصم من أرباح النشاط):</span>
                  <span className="font-mono font-bold text-emerald-400">{totals.operating.toLocaleString()} ج.م</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-pink-400 font-bold">2. مسحوبات شخصية للمالك (لا تخصم من الربح):</span>
                  <span className="font-mono font-bold text-pink-400">{totals.personal.toLocaleString()} ج.م</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-blue-400 font-bold">3. أصول رأسمالية وتجهيزات (لا تخصم من الربح):</span>
                  <span className="font-mono font-bold text-blue-400">{totals.asset.toLocaleString()} ج.م</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-purple-400 font-bold">4. تأمينات وقروض وأقساط جمعيات:</span>
                  <span className="font-mono font-bold text-purple-300">{(totals.deposit + totals.loanGamya).toLocaleString()} ج.م</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-cyan-400 font-bold">5. تكاليف ما قبل الافتتاح والتأسيس:</span>
                  <span className="font-mono font-bold text-cyan-300">{totals.preOpening.toLocaleString()} ج.م</span>
                </div>
              </div>

              <div className="p-3 bg-slate-950/40 rounded-xl border border-slate-800/80 text-[11px] text-slate-400 space-y-1">
                <p className="font-bold text-slate-300">القاعدة المحاسبية المتبعة في EL HELAL STORE:</p>
                <p>
                  • صافي أرباح المحل = أرباح مبيعات البضاعة + عمولات كاش المحافظ + أرباح الصيانة - مصروفات التشغيل الدورية فقط.
                </p>
                <p>
                  • المسحوبات الخاصة، أصول المحل، والتأمينات لا تُحتسب كمصروف استهلاكي دوري حتى لا تظهر الأرباح التشغيلية مضللة.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL 1: ADD NEW EXPENSE ===================== */}
      {showAddModal && (
        <ModalPortal isOpen={showAddModal} onClose={() => setShowAddModal(false)}>
          <form
            onSubmit={handleSubmitExpense}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-lg space-y-4 text-right shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-rose-400" />
                تسجيل مصروف جديد
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">بيان المصروف *:</label>
              <input
                type="text"
                placeholder="فاتورة كهرباء، شراء أدوات لحام، إيجار، بنود صيانة..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-hidden focus:border-rose-500"
                required
              />
            </div>

            {/* Category selection */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-400">نوع وتصنيف المصروف *:</label>
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(true)}
                  className="text-[11px] text-amber-400 hover:underline flex items-center gap-1 font-bold"
                >
                  <FolderPlus className="w-3 h-3" />
                  + إضافة نوع جديد
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-rose-500"
                required
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({getAccountingTypeMeta(c.accountingType).shortLabel})
                  </option>
                ))}
              </select>

              {currentlySelectedCat && (
                <div className="mt-2 p-2 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between text-xs">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getAccountingTypeMeta(currentlySelectedCat.accountingType).badgeClass}`}>
                    {getAccountingTypeMeta(currentlySelectedCat.accountingType).label}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {getAccountingTypeMeta(currentlySelectedCat.accountingType).desc}
                  </span>
                </div>
              )}
            </div>

            {/* Amount & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">المبلغ (ج.م) *:</label>
                <div className="relative">
                  <input
                    type="number"
                    min="0.5"
                    step="any"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-rose-400 font-mono focus:outline-hidden focus:border-rose-500"
                    required
                  />
                  <span className="absolute left-3 top-2.5 text-xs text-slate-500 font-bold">ج.م</span>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  تاريخ المصروف *:
                </label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-rose-500"
                  required
                />
              </div>
            </div>

            {/* Account selector (Filtered to cash & user wallets only, completely isolating Fawry accounts & Yellow card) */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">الحساب المخصوم منه (وسيلة الدفع) *:</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-rose-500"
              >
                {payableAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} (الرصيد: {acc.balance.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
            </div>

            {/* Pre-opening & Recurring Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-950/80 rounded-xl border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={isPreOpening}
                  onChange={(e) => setIsPreOpening(e.target.checked)}
                  className="rounded border-slate-700 text-rose-600 focus:ring-0"
                />
                <span>مصروف ما قبل الافتتاح والتأسيس</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-0"
                />
                <span>مصروف دوري متكرر</span>
              </label>
            </div>

            {isRecurring && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-indigo-950/20 rounded-xl border border-indigo-500/30 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">دورية التكرار:</label>
                  <select
                    value={recurringFrequency}
                    onChange={(e) => setRecurringFrequency(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="daily">يومياً</option>
                    <option value="weekly">أسبوعياً</option>
                    <option value="monthly">شهرياً</option>
                    <option value="yearly">سنوياً</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">تاريخ الاستحقاق القادم:</label>
                  <input
                    type="date"
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات أو رقم المستند / الفاتورة:</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-600 focus:outline-hidden"
                placeholder="رقم الإيصال، اسم المستلم، أو تفاصيل إضافية..."
              />
            </div>

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-rose-600/25 transition active:scale-95"
              >
                خصم وقيد المصروف
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* ===================== MODAL 2: EDIT EXPENSE ===================== */}
      {editingExpense && (
        <ModalPortal isOpen={Boolean(editingExpense)} onClose={() => setEditingExpense(null)}>
          <form
            onSubmit={handleSaveExpenseEdit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-lg space-y-4 text-right shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-violet-400" />
                تعديل بيانات المصروف وتصحيح القيود
              </h3>
              <button type="button" onClick={() => setEditingExpense(null)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="p-3 bg-violet-500/10 border border-violet-500/20 rounded-xl text-xs text-violet-300 leading-relaxed">
              <span className="font-bold block mb-0.5">ضمان التصحيح المالي التلقائي:</span>
              تعديل المبلغ أو الحساب المخصوم منه يقوم تلقائياً برد المبلغ القديم للحساب القديم وخصم المبلغ الجديد من الحساب المعدل وتحديث سجل التدقيق.
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">بيان المصروف *:</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-violet-500"
                required
              />
            </div>

            {/* Category selection */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">نوع وتصنيف المصروف *:</label>
              <select
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-violet-500"
                required
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({getAccountingTypeMeta(c.accountingType).shortLabel})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">المبلغ (ج.م) *:</label>
                <input
                  type="number"
                  min="0.5"
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-rose-400 font-mono focus:outline-hidden focus:border-violet-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">تاريخ المصروف *:</label>
                <input
                  type="date"
                  value={editExpenseDate}
                  onChange={(e) => setEditExpenseDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-violet-500"
                  required
                />
              </div>
            </div>

            {/* Account selector */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">الحساب المخصوم منه *:</label>
              <select
                value={editAccountId}
                onChange={(e) => setEditAccountId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-violet-500"
              >
                {payableAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} (الرصيد: {acc.balance.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
            </div>

            {/* Pre-opening & Recurring Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-950/80 rounded-xl border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={editIsPreOpening}
                  onChange={(e) => setEditIsPreOpening(e.target.checked)}
                  className="rounded border-slate-700 text-rose-600 focus:ring-0"
                />
                <span>مصروف ما قبل الافتتاح والتأسيس</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={editIsRecurring}
                  onChange={(e) => setEditIsRecurring(e.target.checked)}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-0"
                />
                <span>مصروف دوري متكرر</span>
              </label>
            </div>

            {/* Reason for Edit */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">سبب التعديل والتدقيق *:</label>
              <input
                type="text"
                placeholder="مثال: تصحيح المبلغ من واقع الفاتورة، تغيير الحساب المسدد..."
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-hidden focus:border-violet-500"
                required
              />
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">الملاحظات:</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-hidden"
              />
            </div>

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white rounded-xl shadow-lg transition"
              >
                حفظ التعديلات وتصحيح الأرصدة
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* ===================== MODAL 3: CANCEL EXPENSE CONFIRMATION ===================== */}
      {cancellingExpense && (
        <ModalPortal isOpen={Boolean(cancellingExpense)} onClose={() => setCancellingExpense(null)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center border border-rose-500/30">
                <Undo2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">إلغاء المصروف واسترداد المبلغ للخزنة</h3>
                <p className="text-xs text-slate-400 mt-0.5">«{cancellingExpense.title}»</p>
              </div>
            </div>

            <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs space-y-2">
              <div className="flex items-center justify-between text-slate-300">
                <span>المبلغ المسترد:</span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  +{cancellingExpense.amount.toLocaleString()} ج.م
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>الحساب المودع فيه:</span>
                <span className="font-bold text-slate-200">
                  {accounts.find((a) => a.id === cancellingExpense.accountId)?.name}
                </span>
              </div>
              <p className="text-[11px] text-amber-400/90 pt-1 border-t border-slate-800">
                تنبيه: سيتم رد المبلغ بالكامل إلى الحساب فوراً وإلغاء تأثير المصروف على أرباح المحل.
              </p>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">سبب الإلغاء *:</label>
              <input
                type="text"
                placeholder="تم إلغاء الشراء، فاتورة مكررة، خطأ في التسجيل..."
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-hidden focus:border-rose-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCancellingExpense(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelExpense}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl shadow-lg transition"
              >
                تأكيد الإلغاء ورد المبلغ
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ===================== MODAL 4: AUDIT TRAIL MODAL ===================== */}
      {viewingAuditExpense && (
        <ModalPortal isOpen={Boolean(viewingAuditExpense)} onClose={() => setViewingAuditExpense(null)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-lg space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-amber-400" />
                سجل تدقيق وتعديلات المصروف: {viewingAuditExpense.title}
              </h3>
              <button type="button" onClick={() => setViewingAuditExpense(null)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1">
              {(viewingAuditExpense.editHistory || []).map((h, i) => (
                <div key={i} className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="font-bold text-white">{h.userName}</span>
                    <span className="font-mono text-[11px]">{new Date(h.timestamp).toLocaleString('ar-EG')}</span>
                  </div>
                  <div className="text-amber-300 text-[11px]">السبب: {h.reason}</div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/60 font-mono">
                    <div>المبلغ السابق: {h.oldAmount} ج.م</div>
                    <div className="text-emerald-400">المبلغ المعدل: {h.newAmount} ج.م</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setViewingAuditExpense(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ===================== MODAL 5: CATEGORY MANAGEMENT ===================== */}
      {showCategoryModal && (
        <ModalPortal
          isOpen={showCategoryModal}
          onClose={() => {
            setShowCategoryModal(false);
            setEditingCatId(null);
          }}
          zIndexClass="z-[9999]"
        >
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center border border-amber-500/25">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">إدارة أنواع وتصنيفات المصروفات</h3>
                  <p className="text-[11px] text-slate-400">
                    إنشاء تصنيفات مخصصة، تحديد طبيعتها المحاسبية، وتعديلها دون التأثير على الأرصدة السابقة
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCategoryModal(false);
                  setEditingCatId(null);
                  setCategoryFormError(null);
                }}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {categoryFormError && (
              <div className="p-2.5 bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs rounded-xl flex items-center gap-2 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{categoryFormError}</span>
              </div>
            )}

            {/* Add New Category Form - No dummy values */}
            <form onSubmit={handleCreateCategory} className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3">
              <h4 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                إضافة نوع مصروف جديد
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">اسم نوع المصروف *:</label>
                  <input
                    type="text"
                    placeholder="مثال: دعاية وإعلان، أدوات لحام، بنزين، صيانة..."
                    value={newCatName}
                    onChange={(e) => {
                      setNewCatName(e.target.value);
                      if (categoryFormError) setCategoryFormError(null);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-hidden focus:border-amber-500"
                    required
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-slate-400 mb-1">الطبيعة المحاسبية *:</label>
                  <select
                    value={newCatType}
                    onChange={(e) => setNewCatType(e.target.value as ExpenseAccountingType)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
                  >
                    <option value="operating">تشغيلي دوري (يخصم من الربح)</option>
                    <option value="personal_drawing">مسحوبات شخصية للمالك</option>
                    <option value="asset">أصل وتجهيزات رأسمالية</option>
                    <option value="deposit_security">تأمين مسترد (محل / عداد)</option>
                    <option value="loan_repayment">سداد قرض / التزام مالي</option>
                    <option value="gamya">أقساط جمعيات</option>
                    <option value="pre_opening">ما قبل الافتتاح والتأسيس</option>
                  </select>
                </div>

                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow-md active:scale-95"
                  >
                    حفظ
                  </button>
                </div>
              </div>
            </form>

            {/* Existing Categories List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[350px]">
              <div className="text-xs font-bold text-slate-300 pb-1 flex items-center justify-between">
                <span>التصنيفات المتاحة ({expenseCategories.length}):</span>
                <span className="text-[11px] text-slate-500 font-normal">
                  تعديل الاسم لا يُغير أرصدة الخزنة أو المصروفات السابقة
                </span>
              </div>

              <div className="space-y-2">
                {expenseCategories.map((cat) => {
                  const usageCount = getCategoryUsageCount(cat);
                  const isEditing = editingCatId === cat.id;
                  const natureMeta = getAccountingTypeMeta(cat.accountingType);

                  if (isEditing) {
                    return (
                      <div key={cat.id} className="p-3 bg-slate-800/90 rounded-xl border border-amber-500/40 space-y-2 animate-fade-in">
                        <div className="text-[11px] font-bold text-amber-300">تعديل التصنيف: {cat.name}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">الاسم الجديد:</label>
                            <input
                              type="text"
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">الطبيعة المحاسبية:</label>
                            <select
                              value={editCatType}
                              onChange={(e) => setEditCatType(e.target.value as ExpenseAccountingType)}
                              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="operating">تشغيلي دوري (يخصم من الربح)</option>
                              <option value="personal_drawing">مسحوبات شخصية للمالك</option>
                              <option value="asset">أصل وتجهيزات رأسمالية</option>
                              <option value="deposit_security">تأمين مسترد</option>
                              <option value="loan_repayment">سداد قرض / التزام مالي</option>
                              <option value="gamya">أقساط جمعيات</option>
                              <option value="pre_opening">ما قبل الافتتاح والتأسيس</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs rounded-lg font-bold"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditCategory(cat.id)}
                            className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs rounded-lg font-bold"
                          >
                            حفظ
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={cat.id}
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        cat.isArchived
                          ? 'bg-slate-950/40 border-slate-800/50 opacity-60'
                          : !cat.isActive
                          ? 'bg-slate-950/40 border-slate-800 opacity-75'
                          : 'bg-slate-800/40 border-slate-700/60 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-white">{cat.name}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${natureMeta.badgeClass}`}>
                              {natureMeta.shortLabel}
                            </span>
                            {cat.isSystem && (
                              <span className="text-[9px] bg-slate-700 text-slate-300 px-1.5 py-0.2 rounded font-mono">
                                أساسي
                              </span>
                            )}
                            {cat.isArchived && (
                              <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.2 rounded font-bold">
                                مؤرشف
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>
                              {usageCount > 0 ? (
                                <span className="text-emerald-400 font-bold">مرتبط بـ {usageCount} حركة سابقة</span>
                              ) : (
                                <span className="text-slate-500">لا توجد حركات مسجلة به</span>
                              )}
                            </span>
                            <span>•</span>
                            <span>{natureMeta.desc}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        {!cat.isArchived && (
                          <button
                            type="button"
                            onClick={() => toggleExpenseCategoryStatus(cat.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              cat.isActive
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                            }`}
                          >
                            {cat.isActive ? 'مُفعّل' : 'مُعطّل'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => startEditingCategory(cat)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition"
                          title="تعديل"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setCatToDelete(cat)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition"
                          title={usageCount > 0 ? 'أرشفة التصنيف' : 'حذف التصنيف'}
                        >
                          {usageCount > 0 ? (
                            <Archive className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
              <span className="text-[11px] text-slate-400">
                🔒 تعديل اسم التصنيف لا يُغيّر أرصدة الخزنة أو المحافظ أو المصروفات السابقة.
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowCategoryModal(false);
                  setEditingCatId(null);
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ===================== MODAL 6: DELETE / ARCHIVE CATEGORY ===================== */}
      {catToDelete && (
        <ModalPortal isOpen={Boolean(catToDelete)} onClose={() => setCatToDelete(null)} zIndexClass="z-[10001]">
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                  getCategoryUsageCount(catToDelete) > 0
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                }`}
              >
                {getCategoryUsageCount(catToDelete) > 0 ? (
                  <Archive className="w-5 h-5" />
                ) : (
                  <Trash2 className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  {getCategoryUsageCount(catToDelete) > 0 ? 'أرشفة نوع المصروف' : 'حذف نوع المصروف'}
                </h3>
                <p className="text-xs text-slate-400">«{catToDelete.name}»</p>
              </div>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs text-slate-300 leading-relaxed">
              {getCategoryUsageCount(catToDelete) > 0 ? (
                <div>
                  <p className="text-amber-300 font-bold mb-1">
                    ⚠️ هذا التصنيف مرتبط بـ {getCategoryUsageCount(catToDelete)} حركة مصروفات سابقة:
                  </p>
                  <p className="text-slate-400 text-[11px]">
                    حفاظاً على سلامة السجلات المحاسبية، لن يتم حذفه نهائياً بل ستتم{' '}
                    <span className="text-white font-bold">أرشفته وإخفاؤه</span> من قوائم تسجيل المصروفات
                    الجديدة، مع الاحتفاظ بكافة العمليات السابقة كما هي دون المساس بأرصدة الخزنة.
                  </p>
                </div>
              ) : (
                <p className="text-slate-300">
                  هل أنت متأكد من حذف هذا التصنيف نهائياً؟ هذا التصنيف غير مرتبط بأي حركات مالية سابقة.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCatToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCategory}
                className={`px-4 py-2 text-xs font-bold rounded-xl text-white transition ${
                  getCategoryUsageCount(catToDelete) > 0
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {getCategoryUsageCount(catToDelete) > 0 ? 'تأكيد الأرشفة' : 'تأكيد الحذف النهائي'}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
