import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Customer, DebtCategory } from '../types';
import {
  Users,
  Plus,
  Search,
  DollarSign,
  Phone,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  ArrowDownLeft,
  X,
  MessageSquare,
  Send,
  ExternalLink,
  Calendar,
  ArrowUpDown,
  Trash2,
  ShieldAlert,
  AlertTriangle,
  UserCheck,
  UserX,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

type CustomerSortOption = 'highest_debt' | 'lowest_debt' | 'newest' | 'oldest' | 'alphabetical';

export const CustomersView: React.FC = () => {
  const {
    customers,
    accounts,
    collectCustomerDebt,
    addManualCustomerDebt,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    toggleCustomerStatus,
    salesInvoices,
    transactions,
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<CustomerSortOption>('highest_debt');

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [showAddDebtModal, setShowAddDebtModal] = useState(false);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // Customer Deletion / Deactivation Modal State
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // WhatsApp Statement Modal State
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [waRecipientPhone, setWaRecipientPhone] = useState('');
  const [waMode, setWaMode] = useState<'summary' | 'detailed'>('summary');
  const [waStartDate, setWaStartDate] = useState('');
  const [waEndDate, setWaEndDate] = useState('');

  // Collect Debt Form
  const [collectAmount, setCollectAmount] = useState('');
  const [collectAccountId, setCollectAccountId] = useState(() => {
    return localStorage.getItem('elhelal_last_collect_account_id') || 'acc_cash';
  });
  const [collectNotes, setCollectNotes] = useState('');

  // Manual Debt Form (مع دعم التصنيف المخصص)
  const [manualDebtAmount, setManualDebtAmount] = useState('');
  const [manualDebtReason, setManualDebtReason] = useState('');
  const [manualDebtCategory, setManualDebtCategory] = useState<DebtCategory>('goods');
  const [manualDebtCustomDescription, setManualDebtCustomDescription] = useState('');

  // Add Customer Form (مع دعم التصنيف المخصص)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [initialDebt, setInitialDebt] = useState('0');
  const [initialDebtCategory, setInitialDebtCategory] = useState<DebtCategory>('goods');
  const [initialDebtCustomDescription, setInitialDebtCustomDescription] = useState('');
  const [notes, setNotes] = useState('');

  // Toast Notification
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const getCategoryLabel = (cat?: DebtCategory, customDesc?: string) => {
    switch (cat) {
      case 'goods':
        return 'بضاعة وإكسسوارات';
      case 'cash_advance':
        return 'سلفة نقدية';
      case 'wallet_transfer':
        return 'تحويل محفظة كاش';
      case 'other':
        return customDesc ? `أخرى (${customDesc})` : 'أخرى / وصف مخصص';
      default:
        return 'عام';
    }
  };

  // Filter & Sort customers (ترتيب المديونيات)
  const displayedCustomers = useMemo(() => {
    // 1. Filter by search
    const filtered = customers.filter(
      (c) =>
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.phone.includes(searchTerm)
    );

    // 2. Sort by chosen option
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'highest_debt':
          return (b.balanceDebt || 0) - (a.balanceDebt || 0);
        case 'lowest_debt':
          return (a.balanceDebt || 0) - (b.balanceDebt || 0);
        case 'newest':
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        case 'oldest':
          return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
        case 'alphabetical':
          return a.name.localeCompare(b.name, 'ar');
        default:
          return 0;
      }
    });
  }, [customers, searchTerm, sortBy]);

  const totalCustomerDebts = customers.reduce((sum, c) => sum + (c.balanceDebt || 0), 0);

  // Statement transactions for selected customer
  const customerInvoices = selectedCustomer
    ? salesInvoices.filter((inv) => inv.customerId === selectedCustomer.id || inv.customerName === selectedCustomer.name)
    : [];

  const customerDebtPayments = selectedCustomer
    ? transactions.filter((t) => t.type === 'debt_payment' && (t.customerId === selectedCustomer.id || t.customerName === selectedCustomer.name))
    : [];

  const customerWalletTransfers = selectedCustomer
    ? transactions.filter((t) => (t.type === 'cash_in' || t.type === 'cash_out') && (t.customerId === selectedCustomer.id || t.customerName === selectedCustomer.name))
    : [];

  const customerManualDebts = selectedCustomer
    ? transactions.filter((t) => t.type === 'adjustment' && (t.customerId === selectedCustomer.id || t.customerName === selectedCustomer.name))
    : [];

  const handleCollectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = parseFloat(collectAmount) || 0;
    if (amt <= 0) {
      showToast('يرجى إدخال مبلغ صحيح للتحصيل', 'error');
      return;
    }

    localStorage.setItem('elhelal_last_collect_account_id', collectAccountId);
    collectCustomerDebt(selectedCustomer.id, amt, collectAccountId, collectNotes);
    showToast(`تم تحصيل ${amt.toLocaleString()} ج.م من العميل «${selectedCustomer.name}» وتحديث رصيد الخزينة بنجاح`);
    setShowCollectModal(false);
    setCollectAmount('');
    setCollectNotes('');
  };

  const handleManualDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = parseFloat(manualDebtAmount);
    if (!amt || amt <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من الصفر', 'error');
      return;
    }

    // إذا تم اختيار أخرى / وصف مخصص: حقل الوصف إلزامي
    if (manualDebtCategory === 'other' && !manualDebtCustomDescription.trim()) {
      showToast('يرجى كتابة وصف المديونية عند اختيار «أخرى / وصف مخصص»', 'error');
      return;
    }

    const finalReason = manualDebtCategory === 'other'
      ? manualDebtCustomDescription.trim()
      : (manualDebtReason.trim() || 'سند قيد مديونية يدوية');

    const res = addManualCustomerDebt(
      selectedCustomer.id,
      amt,
      finalReason,
      manualDebtCategory,
      manualDebtCustomDescription.trim()
    );

    if (res.success) {
      showToast(`تم تسجيل مديونية بقيمة ${amt.toLocaleString()} ج.م على العميل «${selectedCustomer.name}» بنجاح`);
      setShowAddDebtModal(false);
      setManualDebtAmount('');
      setManualDebtReason('');
      setManualDebtCustomDescription('');
      setManualDebtCategory('goods');
    } else {
      showToast(res.error || 'فشل تسجيل المديونية', 'error');
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const debtAmt = parseFloat(initialDebt) || 0;

    if (initialDebtCategory === 'other' && debtAmt > 0 && !initialDebtCustomDescription.trim()) {
      showToast('يرجى كتابة وصف المديونية الافتتاحية عند اختيار «أخرى / وصف مخصص»', 'error');
      return;
    }

    addCustomer({
      name: name.trim(),
      phone: phone.trim() || 'غير مسجل',
      initialDebt: debtAmt,
      initialDebtCategory,
      initialDebtCustomDescription: initialDebtCategory === 'other' ? initialDebtCustomDescription.trim() : undefined,
      notes: notes.trim() || undefined,
    });

    showToast(`تمت إضافة العميل «${name.trim()}» بنجاح${debtAmt > 0 ? ` مع تسجيل مديونية افتتاحية بقيمة ${debtAmt.toLocaleString()} ج.م` : ''}`);
    setShowAddModal(false);
    setName('');
    setPhone('');
    setInitialDebt('0');
    setInitialDebtCategory('goods');
    setInitialDebtCustomDescription('');
    setNotes('');
  };

  const openWhatsAppModalForCustomer = (cust: Customer, mode: 'summary' | 'detailed' = 'summary') => {
    setSelectedCustomer(cust);
    setWaMode(mode);
    let p = (cust.phone || '').trim();
    if (p === 'غير مسجل') p = '';
    setWaRecipientPhone(p);
    setWaStartDate('');
    setWaEndDate('');
    setShowWhatsAppModal(true);
  };

  // Build WhatsApp Message Text
  const buildWhatsAppMessage = () => {
    if (!selectedCustomer) return '';
    const nowStr = new Date().toLocaleDateString('ar-EG');
    const custInvs = customerInvoices.filter((inv) => {
      if (waStartDate && inv.date < waStartDate) return false;
      if (waEndDate && inv.date > waEndDate + 'T23:59:59') return false;
      return true;
    });
    const custPays = customerDebtPayments.filter((p) => {
      if (waStartDate && p.date < waStartDate) return false;
      if (waEndDate && p.date > waEndDate + 'T23:59:59') return false;
      return true;
    });
    const custManualDebts = customerManualDebts.filter((md) => {
      if (waStartDate && md.date < waStartDate) return false;
      if (waEndDate && md.date > waEndDate + 'T23:59:59') return false;
      return true;
    });

    if (waMode === 'summary') {
      return (
        `السلام عليكم أ/ *${selectedCustomer.name}* المحترم 🌸\n` +
        `تحية طيبة من *EL HELAL STORE – الهلال ستور* ✨\n\n` +
        `نود إحاطتكم علماً بموقف حسابكم وطرفكم لدينا حتى تاريخ ${nowStr}:\n` +
        `💰 *إجمالي الرصيد المستحق الحالي:* ${selectedCustomer.balanceDebt.toLocaleString()} ج.م\n` +
        (selectedCustomer.notes ? `📝 ملاحظة: ${selectedCustomer.notes}\n` : '') +
        `\nشاكرين ومقدرين حسن تعاملكم معنا دائماً! 🤝`
      );
    }

    let msg =
      `📄 *كشف حساب تفصيلي - EL HELAL STORE* 📄\n` +
      `👤 *العميل:* ${selectedCustomer.name}\n` +
      `📅 *التاريخ:* ${nowStr}\n` +
      `--------------------------------\n\n`;

    if (selectedCustomer.initialDebt && selectedCustomer.initialDebt > 0) {
      const desc = selectedCustomer.initialDebtCategory === 'other' && selectedCustomer.initialDebtCustomDescription
        ? selectedCustomer.initialDebtCustomDescription
        : getCategoryLabel(selectedCustomer.initialDebtCategory);
      msg += `📌 مديونية افتتاحية سابقة: ${selectedCustomer.initialDebt.toLocaleString()} ج.م (${desc})\n`;
    }

    if (custInvs.length > 0) {
      msg += `\n🛒 *فواتير المبيعات الآجلة:*\n`;
      custInvs.forEach((inv) => {
        const dStr = new Date(inv.date).toLocaleDateString('ar-EG');
        msg += `• فاتورة #${inv.invoiceNumber} (${dStr}): إجمالي ${inv.total.toLocaleString()} ج.م | متبقي: ${inv.remainingDebt} ج.م\n`;
      });
    }

    if (custManualDebts.length > 0) {
      msg += `\n📝 *سندات المديونية المسجلة:*\n`;
      custManualDebts.forEach((md) => {
        const dStr = new Date(md.date).toLocaleDateString('ar-EG');
        msg += `• سند مدين (${dStr}): +${md.amount.toLocaleString()} ج.م (${md.notes})\n`;
      });
    }

    if (custPays.length > 0) {
      msg += `\n💵 *الدفعات والتحصيلات المسددة:*\n`;
      custPays.forEach((p) => {
        const dStr = new Date(p.date).toLocaleDateString('ar-EG');
        msg += `• سداد دفعة (${dStr}): ${p.amount.toLocaleString()} ج.م ${p.notes ? `(${p.notes})` : ''}\n`;
      });
    }

    msg +=
      `\n--------------------------------\n` +
      `🔴 *إجمالي الرصيد المتبقي المستحق الآن:* ${selectedCustomer.balanceDebt.toLocaleString()} ج.م\n\n` +
      `شاكرين ثقتكم الغالية بنا دائماً! 🌸`;

    return msg;
  };

  const handleSendWhatsApp = () => {
    let cleanPhone = waRecipientPhone.replace(/\D/g, '');
    if (!cleanPhone) {
      showToast('يرجى إدخال رقم هاتف صالح لإرسال الرسالة عبر واتساب', 'error');
      return;
    }
    if (cleanPhone.startsWith('0')) cleanPhone = '2' + cleanPhone;
    else if (!cleanPhone.startsWith('20') && cleanPhone.length === 10) cleanPhone = '20' + cleanPhone;

    const msg = buildWhatsAppMessage();
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
    setShowWhatsAppModal(false);
    showToast('تم فتح محادثة واتساب بنجاح');
  };

  return (
    <div className="space-y-6 text-right">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between animate-fade-in ${
            toastMsg.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
              : 'bg-red-950/60 border-red-500/30 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400" />
            )}
            <span>{toastMsg.text}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-500/10 text-violet-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">إدارة العملاء والمديونيات</h1>
            <p className="text-xs text-slate-400">
              دليل العملاء • مديونيات افتتاحية مصنفة • سداد جزئي وكامل • كشف حساب تفصيلي • ترتيب المديونيات
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold transition shadow-lg shadow-violet-600/20 active:scale-95 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة عميل جديد</span>
        </button>
      </div>

      {/* KPI Card & Accounting Rule */}
      <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs text-slate-400 block">إجمالي مديونيات العملاء الآجلة (لنا):</span>
          <span className="text-xl font-bold text-violet-400 mt-1">{totalCustomerDebts.toLocaleString()} ج.م</span>
        </div>
        <div className="text-xs text-slate-400 bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
          💡 <strong>قاعدة محاسبية صارمة:</strong> تحصيل دين عميل قديم يزيد الخزنة أو المحفظة المختارة ويقلل مديونية العميل، ولا يُسجل كمبيعات جديدة مطلقاً لمنع تكرار الإيرادات.
        </div>
      </div>

      {/* Search and Sort Toolbar (إضافة ترتيب للمديونيات) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 p-3.5 rounded-2xl border border-slate-800">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute right-3.5 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="بحث باسم العميل أو رقم الهاتف..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-10 pl-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-violet-500 font-bold"
          />
        </div>

        {/* Sort Selector (ترتيب المديونيات المطلوب) */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <ArrowUpDown className="w-4 h-4 text-violet-400 shrink-0" />
          <label className="text-xs text-slate-400 font-bold shrink-0">ترتيب المديونيات:</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CustomerSortOption)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-violet-300 outline-none focus:border-violet-500 cursor-pointer"
          >
            <option value="highest_debt">الأعلى مديونية أولًا</option>
            <option value="lowest_debt">الأقل مديونية أولًا</option>
            <option value="newest">الأحدث أولًا</option>
            <option value="oldest">الأقدم أولًا</option>
            <option value="alphabetical">ترتيب أبجدي حسب اسم العميل</option>
          </select>
        </div>
      </div>

      {/* Customers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedCustomers.map((cust) => (
          <div
            key={cust.id}
            className={`p-5 rounded-2xl border shadow-sm flex flex-col justify-between text-right transition ${
              cust.isArchived
                ? 'bg-slate-900/60 border-slate-800/60 opacity-80'
                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div>
              {/* Card Header with Name, Phone and Delete/Deactivate button */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-bold text-sm text-white truncate">{cust.name}</h3>
                  {cust.isArchived && (
                    <span className="text-[10px] bg-rose-500/20 text-rose-400 border border-rose-500/30 px-1.5 py-0.2 rounded-full font-bold">
                      معطل
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-400">{cust.phone}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerToDelete(cust);
                      setShowDeleteModal(true);
                    }}
                    className="text-slate-500 hover:text-rose-400 p-1 rounded-lg hover:bg-slate-800 transition cursor-pointer"
                    title="خيارات حذف أو تعطيل العميل مع حماية السجل المالي"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-400 mb-2">{cust.notes || 'عميل منتظم'}</p>

              {/* Initial Debt Tag */}
              {cust.initialDebt && cust.initialDebt > 0 ? (
                <div className="mb-2 text-[11px] text-amber-400/90 bg-amber-500/10 px-2 py-1 rounded-lg border border-amber-500/20">
                  مديونية افتتاحية: {cust.initialDebt.toLocaleString()} ج.م (
                  {cust.initialDebtCategory === 'other' && cust.initialDebtCustomDescription
                    ? cust.initialDebtCustomDescription
                    : getCategoryLabel(cust.initialDebtCategory)}
                  )
                </div>
              ) : null}

              {/* Debt Balance Box */}
              <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 block">المبلغ المتبقي مديونية:</span>
                  {cust.balanceDebt > 0 && (
                    <button
                      type="button"
                      onClick={() => openWhatsAppModalForCustomer(cust, 'summary')}
                      className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 text-[10px] font-bold border border-emerald-500/30 flex items-center gap-1 transition cursor-pointer"
                      title="إرسال تذكير بالرصيد المستحق عبر واتساب"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>واتساب</span>
                    </button>
                  )}
                </div>
                <span
                  className={`text-lg font-black mt-1 block ${
                    cust.balanceDebt > 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {cust.balanceDebt > 0 ? `${cust.balanceDebt.toLocaleString()} ج.م` : 'خالص الحساب (0 ج.م)'}
                </span>
              </div>
            </div>

            {/* Actions Toolbar */}
            <div className="grid grid-cols-3 gap-1.5 mt-4">
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(cust);
                  setShowStatementModal(true);
                }}
                className="py-2 px-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] rounded-xl border border-slate-700 transition flex items-center justify-center gap-1 cursor-pointer"
                title="عرض كشف الحساب وتاريخ الفواتير والمدفوعات"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>كشف حساب</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(cust);
                  setManualDebtAmount('');
                  setManualDebtReason('');
                  setManualDebtCustomDescription('');
                  setManualDebtCategory('goods');
                  setShowAddDebtModal(true);
                }}
                className="py-2 px-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 font-bold text-[11px] rounded-xl border border-amber-500/30 transition flex items-center justify-center gap-1 cursor-pointer"
                title="تسجيل مديونية يدوية أو سند مدين جديد"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>+ دين جديد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(cust);
                  setCollectAmount(cust.balanceDebt.toString());
                  setShowCollectModal(true);
                }}
                disabled={cust.balanceDebt <= 0}
                className="py-2 px-1 bg-violet-600/20 hover:bg-violet-600/30 disabled:opacity-40 text-violet-300 font-bold text-[11px] rounded-xl border border-violet-500/30 transition flex items-center justify-center gap-1 cursor-pointer"
                title="تحصيل دفعة نقدية وسداد مديونية"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>تحصيل دفعة</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal: Customer Delete / Deactivate (إدارة وحماية السجل المالي للعملاء) */}
      {showDeleteModal && customerToDelete && (
        <ModalPortal isOpen={Boolean(showDeleteModal && customerToDelete)} onClose={() => setShowDeleteModal(false)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">إدارة حساب العميل: «{customerToDelete.name}»</h3>
                <p className="text-xs text-slate-400">خيارات الحذف أو التعطيل مع حماية السجل المالي.</p>
              </div>
            </div>

            {/* Check if customer has balance or invoices or transactions */}
            {(() => {
              const hasBalance = Boolean(customerToDelete.balanceDebt && Math.abs(customerToDelete.balanceDebt) > 0.01);
              const hasInvoices = salesInvoices.some((inv) => inv.customerId === customerToDelete.id);
              const hasTransactions = transactions.some((t) => t.customerId === customerToDelete.id);

              if (hasBalance || hasInvoices || hasTransactions) {
                return (
                  <div className="space-y-3">
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 space-y-1.5 leading-relaxed">
                      <div className="font-bold flex items-center gap-1.5 text-amber-400">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>تنبيه حماية السجلات المالية والمحاسبية:</span>
                      </div>
                      <p>
                        هذا العميل لديه{' '}
                        {hasBalance && <strong>مديونية قائمة ({customerToDelete.balanceDebt.toLocaleString()} ج.م) </strong>}
                        {(hasInvoices || hasTransactions) && 'وحركات مالية وفواتير مسجلة'}.
                      </p>
                      <p className="text-[11px] text-slate-300">
                        منعاً لفقدان الأثر المالي والحسابات التاريخية، يُمنع الحذف الجذري ويُتاح <strong>تعطيل الحساب</strong> لحجب التعامل الجديد مع بقاء سجلاته القديمة سليمة 100%.
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setShowDeleteModal(false)}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl cursor-pointer"
                      >
                        إلغاء
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const res = toggleCustomerStatus(customerToDelete.id);
                          setShowDeleteModal(false);
                          showToast(res.isArchived ? `تم تعطيل حساب العميل «${customerToDelete.name}»` : `تم إعادة تفعيل حساب العميل «${customerToDelete.name}»`);
                        }}
                        className={`px-4 py-2 text-xs font-bold text-white rounded-xl shadow-lg transition cursor-pointer flex items-center gap-1.5 ${
                          customerToDelete.isArchived ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-amber-600 hover:bg-amber-500'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>{customerToDelete.isArchived ? 'إعادة تفعيل الحساب' : 'تعطيل حساب العميل'}</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    هذا العميل لا توجد عليه أي مديونيات أو حركات مالية مسجلة. هل أنت متأكد من رغبتك في حذفه نهائياً من دليل العملاء؟
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowDeleteModal(false)}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl cursor-pointer"
                    >
                      إلغاء
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const res = deleteCustomer(customerToDelete.id, true);
                        if (res.success) {
                          setShowDeleteModal(false);
                          showToast(`تم حذف العميل «${customerToDelete.name}» نهائياً بنجاح`);
                        } else {
                          showToast(res.error || 'فشل حذف العميل', 'error');
                        }
                      }}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl shadow-lg transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>تأكيد الحذف النهائي</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </ModalPortal>
      )}

      {/* Modal: Customer Statement (كشف الحساب) */}
      {showStatementModal && selectedCustomer && (
        <ModalPortal isOpen={Boolean(showStatementModal && selectedCustomer)} onClose={() => setShowStatementModal(false)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4 text-right shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-violet-400" />
                  <span>كشف حساب العميل: {selectedCustomer.name}</span>
                </h3>
                <span className="text-xs font-mono text-slate-400">{selectedCustomer.phone}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">الرصيد المتبقي مستحق (المديونية):</span>
                <span className="text-base font-black text-rose-400">{selectedCustomer.balanceDebt.toLocaleString()} ج.م</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">المديونية الافتتاحية السابقة:</span>
                <span className="text-base font-bold text-amber-400">
                  {selectedCustomer.initialDebt ? `${selectedCustomer.initialDebt.toLocaleString()} ج.م` : '0 ج.م'}
                </span>
                {selectedCustomer.initialDebt ? (
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    (
                    {selectedCustomer.initialDebtCategory === 'other' && selectedCustomer.initialDebtCustomDescription
                      ? selectedCustomer.initialDebtCustomDescription
                      : getCategoryLabel(selectedCustomer.initialDebtCategory)}
                    )
                  </span>
                ) : null}
              </div>
            </div>

            {/* Invoices List */}
            <div>
              <h4 className="text-xs font-bold text-slate-200 mb-2">سجل الفواتير الآجلة:</h4>
              {customerInvoices.length === 0 ? (
                <div className="text-xs text-slate-500 p-3 bg-slate-950 rounded-xl text-center">لا توجد فواتير مبيعات مسجلة لهذا العميل</div>
              ) : (
                <div className="space-y-2">
                  {customerInvoices.map((inv) => (
                    <div key={inv.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-200">{inv.invoiceNumber}</div>
                        <div className="text-[10px] text-slate-400">{new Date(inv.date).toLocaleDateString('ar-EG')}</div>
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-slate-100">{inv.total.toLocaleString()} ج.م</div>
                        <div className="text-[10px] text-rose-400 font-bold">المتبقي آجل: {inv.remainingDebt} ج.م</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manual Debts List (سندات المديونية اليدوية المصنفة) */}
            {customerManualDebts.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-200 mb-2">سندات المديونية اليدوية المسجلة:</h4>
                <div className="space-y-2">
                  {customerManualDebts.map((md) => (
                    <div key={md.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-rose-400 flex items-center gap-1.5">
                          <span>سند مدين: +{md.amount.toLocaleString()} ج.م</span>
                          {md.customDebtDescription && (
                            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-md font-bold">
                              {md.customDebtDescription}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-300 font-medium mt-0.5">{md.notes}</div>
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {new Date(md.date).toLocaleDateString('ar-EG')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Payments List */}
            <div>
              <h4 className="text-xs font-bold text-slate-200 mb-2">سجل الدفعات والتحصيلات المسددة:</h4>
              {customerDebtPayments.length === 0 ? (
                <div className="text-xs text-slate-500 p-3 bg-slate-950 rounded-xl text-center">لم يتم تسجيل أي دفعات سداد لهذا العميل بعد</div>
              ) : (
                <div className="space-y-2">
                  {customerDebtPayments.map((p) => (
                    <div key={p.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-emerald-400">سداد دفعة: +{p.amount.toLocaleString()} ج.م</div>
                        <div className="text-[10px] text-slate-400">{p.notes}</div>
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {new Date(p.date).toLocaleDateString('ar-EG')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Wallet Transfers List */}
            {customerWalletTransfers.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-200 mb-2">حركات المحافظ والتحويلات المرتبطة:</h4>
                <div className="space-y-2">
                  {customerWalletTransfers.map((wt) => (
                    <div key={wt.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-200 flex items-center gap-1.5">
                          <span className={wt.type === 'cash_in' ? 'text-emerald-400' : 'text-red-400'}>
                            {wt.type === 'cash_in' ? 'إيداع وتحويل رصيد للعميل' : 'سحب كاش من المحفظة'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">({wt.referenceNo})</span>
                        </div>
                        <div className="text-[10px] text-slate-400">{wt.notes}</div>
                      </div>
                      <div className="text-left font-mono">
                        <div className="font-bold text-white">{wt.amount.toLocaleString()} ج.م</div>
                        <div className="text-[10px] text-emerald-400">عمولة: {wt.commission || 0} ج.م</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setShowStatementModal(false);
                  openWhatsAppModalForCustomer(selectedCustomer, 'detailed');
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 transition cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>إرسال كشف الحساب عبر واتساب</span>
              </button>

              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: WhatsApp Statement Sender */}
      {showWhatsAppModal && selectedCustomer && (
        <ModalPortal isOpen={Boolean(showWhatsAppModal && selectedCustomer)} onClose={() => setShowWhatsAppModal(false)}>
          <div className="bg-slate-900 border border-slate-800 p-5 sm:p-6 rounded-2xl w-full max-w-lg space-y-4 text-right shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                <span>إرسال كشف حساب ومطالبة عبر واتساب: {selectedCustomer.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setWaMode('summary')}
                className={`py-2 rounded-lg font-bold transition cursor-pointer ${
                  waMode === 'summary' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                ملخص الرصيد المستحق فقط
              </button>
              <button
                type="button"
                onClick={() => setWaMode('detailed')}
                className={`py-2 rounded-lg font-bold transition cursor-pointer ${
                  waMode === 'detailed' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                كشف حساب تفصيلي
              </button>
            </div>

            {/* Date Range for Detailed */}
            {waMode === 'detailed' && (
              <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 space-y-2">
                <span className="text-[11px] text-slate-400 block font-semibold">تحديد فترة كشف الحساب (اختياري):</span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">من تاريخ:</label>
                    <input
                      type="date"
                      value={waStartDate}
                      onChange={(e) => setWaStartDate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-white text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">إلى تاريخ:</label>
                    <input
                      type="date"
                      value={waEndDate}
                      onChange={(e) => setWaEndDate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-white text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Recipient Phone */}
            <div>
              <label className="block text-xs text-slate-300 mb-1 font-semibold">
                رقم هاتف المستلم لواتساب (موبايل العميل أو رقم بديل):
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute right-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={waRecipientPhone}
                  onChange={(e) => setWaRecipientPhone(e.target.value)}
                  placeholder="010XXXXXXXX أو 011/012/015"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs text-emerald-300 font-mono font-bold outline-none focus:border-emerald-500"
                />
              </div>
              <span className="text-[10px] text-slate-500 mt-1 block">
                سيتم تحويل الرقم تلقائياً لصيغة واتساب الدولية (+20) عند الإرسال.
              </span>
            </div>

            {/* Message Preview */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-slate-400 font-semibold">معاينة نص الرسالة قبل الإرسال:</span>
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                  جاهز للإرسال
                </span>
              </div>
              <textarea
                readOnly
                rows={5}
                value={buildWhatsAppMessage()}
                className="w-full bg-slate-950/90 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-300 leading-relaxed font-mono outline-none resize-none"
              />
            </div>

            <div className="text-[11px] text-slate-400 bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>إرسال الكشف لا ينشئ أي فواتير جديدة ولا يعدل في أرصدة العميل المحاسبية إطلاقاً.</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-emerald-600/30 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>فتح واتساب وإرسال الرسالة</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Collect Debt */}
      {showCollectModal && selectedCustomer && (
        <ModalPortal isOpen={Boolean(showCollectModal && selectedCustomer)} onClose={() => setShowCollectModal(false)}>
          <form
            onSubmit={handleCollectSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-violet-400" />
              <span>تحصيل دفعة مديونية من العميل: {selectedCustomer.name}</span>
            </h3>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-400 block">إجمالي المديونية المستحقة:</span>
              <span className="text-base font-bold text-rose-400">{selectedCustomer.balanceDebt.toLocaleString()} ج.م</span>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">المبلغ المحصل (ج.م) *:</label>
              <input
                type="number"
                min="1"
                max={selectedCustomer.balanceDebt}
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-emerald-400 font-mono outline-none focus:border-violet-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">الحساب أو الخزنة المستلمة للمبلغ *:</label>
              <select
                value={collectAccountId}
                onChange={(e) => setCollectAccountId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
              >
                {accounts
                  .filter((acc) => !acc.isArchived && !acc.id.startsWith('acc_fawry') && acc.id !== 'acc_yellow_card' && acc.id !== 'acc_fawry_yellow' && !acc.type.startsWith('fawry'))
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} (الرصيد: {acc.balance.toLocaleString()} ج.م)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات التحصيل:</label>
              <input
                type="text"
                value={collectNotes}
                onChange={(e) => setCollectNotes(e.target.value)}
                placeholder="سداد دفعة نقدية / تحويل محفظة"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowCollectModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white rounded-xl shadow-lg transition cursor-pointer"
              >
                تأكيد التحصيل
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Add Manual Debt (إضافة مديونية مع دعم التصنيف المخصص) */}
      {showAddDebtModal && selectedCustomer && (
        <ModalPortal isOpen={Boolean(showAddDebtModal && selectedCustomer)} onClose={() => setShowAddDebtModal(false)}>
          <form
            onSubmit={handleManualDebtSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              <span>تسجيل مديونية يدوية على العميل: {selectedCustomer.name}</span>
            </h3>

            <div>
              <label className="block text-xs text-slate-400 mb-1">قيمة المديونية (ج.م) *:</label>
              <input
                type="number"
                min="0.01"
                step="any"
                value={manualDebtAmount}
                onChange={(e) => setManualDebtAmount(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500 font-mono font-bold"
                placeholder="مثال: 150"
                required
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">تصنيف المديونية:</label>
              <select
                value={manualDebtCategory}
                onChange={(e) => setManualDebtCategory(e.target.value as DebtCategory)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500 font-bold cursor-pointer"
              >
                <option value="goods">بضاعة وإكسسوارات</option>
                <option value="cash_advance">سلفة نقدية</option>
                <option value="wallet_transfer">تحويل محفظة كاش</option>
                <option value="other">أخرى / وصف مخصص</option>
              </select>
            </div>

            {/* الحقل النصي المفتوح يظهر فقط عند اختيار أخرى / وصف مخصص */}
            {manualDebtCategory === 'other' ? (
              <div className="bg-amber-500/10 p-3 rounded-xl border border-amber-500/30 space-y-1">
                <label className="block text-xs font-bold text-amber-300 mb-1">وصف المديونية *:</label>
                <input
                  type="text"
                  required
                  value={manualDebtCustomDescription}
                  onChange={(e) => setManualDebtCustomDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-amber-500/60 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 font-bold"
                  placeholder="مثال: صيانة وتغيير سوكت / شحن / خدمة / قطعة غيار..."
                  autoFocus
                />
                <span className="text-[10px] text-amber-400/80 block">
                  سيتم حفظ هذا الوصف مع حركة المديونية ويظهر في كشف الحساب وسجل الحركات.
                </span>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-slate-400 mb-1">السبب أو البيان (ملاحظات اختيارية):</label>
                <input
                  type="text"
                  value={manualDebtReason}
                  onChange={(e) => setManualDebtReason(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                  placeholder="مثال: سلفة نقدية شخصية / شراء كابل وسماعة آجل"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddDebtModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white rounded-xl shadow-lg transition cursor-pointer"
              >
                تأكيد وإضافة المديونية
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Add Customer (إضافة عميل جديد) */}
      {showAddModal && (
        <ModalPortal isOpen={showAddModal} onClose={() => setShowAddModal(false)}>
          <form
            onSubmit={handleAddSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
              <Users className="w-4 h-4 text-violet-400" />
              <span>إضافة عميل جديد وتسجيل المديونية</span>
            </h3>

            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم العميل *:</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500 font-bold"
                placeholder="أحمد إبراهيم / متولي"
                required
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم الهاتف:</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-violet-500"
                placeholder="010XXXXXXXX"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-800 pt-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">مديونية افتتاحية قديمة (ج.م):</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={initialDebt}
                  onChange={(e) => setInitialDebt(e.target.value)}
                  placeholder="0"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-rose-400 font-bold outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">تصنيف المديونية:</label>
                <select
                  value={initialDebtCategory}
                  onChange={(e) => setInitialDebtCategory(e.target.value as DebtCategory)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500 font-bold cursor-pointer"
                >
                  <option value="goods">بضاعة وإكسسوارات</option>
                  <option value="cash_advance">سلفة نقدية</option>
                  <option value="wallet_transfer">تحويل محفظة كاش</option>
                  <option value="other">أخرى / وصف مخصص</option>
                </select>
              </div>

              {/* إذا تم اختيار أخرى / وصف مخصص لمديونية افتتاحية */}
              {initialDebtCategory === 'other' && parseFloat(initialDebt) > 0 && (
                <div className="sm:col-span-2 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/30">
                  <label className="block text-xs font-bold text-amber-300 mb-1">وصف المديونية الافتتاحية *:</label>
                  <input
                    type="text"
                    required
                    value={initialDebtCustomDescription}
                    onChange={(e) => setInitialDebtCustomDescription(e.target.value)}
                    className="w-full bg-slate-950 border border-amber-500/60 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500 font-bold"
                    placeholder="مثال: صيانة سابقة / حساب قديم..."
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات إضافية (اختياري):</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                placeholder="ملاحظات حول العميل"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white rounded-xl shadow-lg transition cursor-pointer"
              >
                حفظ العميل
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </div>
  );
};
