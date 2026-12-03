import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  findCashAccount,
  findVodafoneAccount,
  findInstapayAccount,
  findFawryMainAccount,
} from '../utils/accounts';
import {
  Settings2,
  Store,
  Phone,
  MapPin,
  Calendar,
  Wallet,
  Tags,
  Shield,
  Cloud,
  Download,
  Upload,
  Users,
  CheckCircle2,
  AlertCircle,
  Save,
  Plus,
  Trash2,
  Database,
  Smartphone,
  CreditCard,
  Building,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    shopSettings,
    updateShopSettings,
    accounts,
    updateAccount,
    categories,
    addCategory,
    deleteCategory,
    expenseCategories,
    addExpenseCategory,
    toggleExpenseCategoryStatus,
    currentUser,
    setIsUsersModalOpen,
    setIsCloudModalOpen,
    isCloudSyncActive,
    exportBackup,
    isSupabaseMode,
    setIsSupabaseMigrationOpen,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'shop' | 'accounts' | 'categories' | 'backup'>('shop');
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Shop Info State
  const [shopName, setShopName] = useState(shopSettings?.shopName || 'الهلال ستور - EL HELAL STORE');
  const [shopPhone, setShopPhone] = useState(shopSettings?.shopPhone || '01012345678');
  const [shopAddress, setShopAddress] = useState(shopSettings?.shopAddress || 'محل الهلال ستور للموبايل والإكسسوارات والصيانة');
  const [activityStartDate, setActivityStartDate] = useState(shopSettings?.activityStartDate || '2026-07-01');

  // Accounts Numbers State
  const cashAcc = findCashAccount(accounts);
  const vodaAcc = findVodafoneAccount(accounts);
  const instapayAcc = findInstapayAccount(accounts);
  const fawryAcc = findFawryMainAccount(accounts);

  const [vodaNumber, setVodaNumber] = useState(vodaAcc?.accountNumber || '');
  const [instapayAddress, setInstapayAddress] = useState(instapayAcc?.accountNumber || '');
  const [fawryNumber, setFawryNumber] = useState(fawryAcc?.accountNumber || '');

  useEffect(() => {
    if (vodaAcc?.accountNumber && !vodaNumber) setVodaNumber(vodaAcc.accountNumber);
    if (instapayAcc?.accountNumber && !instapayAddress) setInstapayAddress(instapayAcc.accountNumber);
    if (fawryAcc?.accountNumber && !fawryNumber) setFawryNumber(fawryAcc.accountNumber);
  }, [vodaAcc?.accountNumber, instapayAcc?.accountNumber, fawryAcc?.accountNumber]);

  // Categories Input
  const [newCatName, setNewCatName] = useState('');
  const [newExpCatName, setNewExpCatName] = useState('');

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleSaveShopSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      showToast('يرجى إدخال اسم المتجر / المحل', 'error');
      return;
    }
    updateShopSettings({
      shopName: shopName.trim(),
      shopPhone: shopPhone.trim(),
      shopAddress: shopAddress.trim(),
      activityStartDate,
    });
    showToast('تم حفظ إعدادات وبيانات المحل بنجاح');
  };

  const handleSaveAccounts = (e: React.FormEvent) => {
    e.preventDefault();
    if (vodaAcc) {
      updateAccount(vodaAcc.id, { accountNumber: vodaNumber.trim() });
    }
    if (instapayAcc) {
      updateAccount(instapayAcc.id, { accountNumber: instapayAddress.trim() });
    }
    if (fawryAcc) {
      updateAccount(fawryAcc.id, { accountNumber: fawryNumber.trim() });
    }
    showToast('تم تحديث أرقام وعناوين الحسابات والمحافظ بنجاح');
  };

  const handleAddProductCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addCategory(newCatName.trim());
    setNewCatName('');
    showToast('تمت إضافة تصنيف المنتجات بنجاح');
  };

  const handleAddExpenseCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpCatName.trim()) return;
    const res = addExpenseCategory({ name: newExpCatName.trim() });
    if (res.success) {
      setNewExpCatName('');
      showToast('تمت إضافة تصنيف المصروفات بنجاح');
    } else {
      showToast(res.error || 'فشلت الإضافة', 'error');
    }
  };

  const handleExportJson = () => {
    try {
      const dataStr = exportBackup();
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `elhelal_backup_${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast('تم تصدير ملف النسخة الاحتياطية بنجاح');
    } catch {
      showToast('حدث خطأ أثناء تصدير النسخة الاحتياطية', 'error');
    }
  };

  return (
    <div className="space-y-6 text-right max-w-6xl mx-auto">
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
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0">
            <Settings2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">إعدادات النظام والتهيئة العامة</h1>
            <p className="text-xs text-slate-400">
              بيانات وهوية المتجر • أرقام الحسابات والمحافظ • تصنيفات الأصناف والمصروفات • الأمان وقاعدة البيانات
            </p>
          </div>
        </div>

        {/* Diagnostic Badge */}
        <div className="flex items-center gap-2 self-start sm:self-auto bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
          <Database className="w-4 h-4 text-emerald-400" />
          <span className="text-slate-300 font-bold">قاعدة البيانات:</span>
          <span className="text-emerald-400 font-bold">
            {isSupabaseMode ? 'متصلة ونشطة (Supabase)' : 'متصلة ونشطة (SQLite WAL)'}
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'shop'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>بيانات وهوية المحل</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'accounts'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>أرقام الحسابات والمحافظ</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'categories'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Tags className="w-4 h-4" />
          <span>تصنيفات المنتجات والمصروفات</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('backup')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'backup'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>الأمان والنسخ الاحتياطي</span>
        </button>
      </div>

      {/* Tab 1: Shop Settings Form */}
      {activeTab === 'shop' && (
        <form onSubmit={handleSaveShopSettings} className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Store className="w-4 h-4 text-blue-400" />
              <span>بيانات المتجر والنشاط التجاري</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              هذه البيانات تظهر في ترويسة الفواتير، إيصالات الصيانة، وكشوف الحسابات الصادرة للعملاء.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">اسم المحل / المتجر *:</label>
              <div className="relative">
                <Store className="w-4 h-4 absolute right-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs font-bold text-white outline-none focus:border-blue-500"
                  placeholder="الهلال ستور - EL HELAL STORE"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">رقم هاتف المحل (واتساب / اتصال) *:</label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute right-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  required
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-blue-500"
                  placeholder="01012345678"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-300 mb-1">عنوان ومقر المحل *:</label>
              <div className="relative">
                <MapPin className="w-4 h-4 absolute right-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  required
                  value={shopAddress}
                  onChange={(e) => setShopAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs font-bold text-white outline-none focus:border-blue-500"
                  placeholder="محل الهلال ستور للموبايل والإكسسوارات والصيانة"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">تاريخ بداية النشاط الفعلي للمحل:</label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute right-3 top-2.5 text-slate-500" />
                <input
                  type="date"
                  value={activityStartDate}
                  onChange={(e) => setActivityStartDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-blue-500"
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                التاريخ المعتمد لاحتساب القيود الافتتاحية وبداية السجلات المحاسبية.
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/25 active:scale-95 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ بيانات المتجر</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Accounts & Numbers Form */}
      {activeTab === 'accounts' && (
        <form onSubmit={handleSaveAccounts} className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-blue-400" />
              <span>أرقام وعناوين الحسابات والمحافظ المالية</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              تُستخدم هذه الأرقام في عمليات السحب والإيداع وشحن الرصيد والتحويلات اليومية.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Vodafone Cash */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  فودافون كاش
                </span>
                <span className="text-[10px] font-mono text-slate-400 font-bold">
                  الرصيد: {vodaAcc?.balance.toLocaleString() || 0} ج
                </span>
              </div>
              <label className="block text-[11px] text-slate-400">رقم المحفظة المسجل:</label>
              <input
                type="text"
                value={vodaNumber}
                onChange={(e) => setVodaNumber(e.target.value)}
                placeholder="01012345678"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-rose-500"
              />
            </div>

            {/* InstaPay */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4" />
                  إنستاباي (InstaPay)
                </span>
                <span className="text-[10px] font-mono text-slate-400 font-bold">
                  الرصيد: {instapayAcc?.balance.toLocaleString() || 0} ج
                </span>
              </div>
              <label className="block text-[11px] text-slate-400">عنوان الدفع IPA / الحساب:</label>
              <input
                type="text"
                value={instapayAddress}
                onChange={(e) => setInstapayAddress(e.target.value)}
                placeholder="user@instapay / 01012345678"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-purple-500"
              />
            </div>

            {/* Fawry */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Building className="w-4 h-4" />
                  حساب / ماكينة فوري
                </span>
                <span className="text-[10px] font-mono text-slate-400 font-bold">
                  الرصيد: {fawryAcc?.balance.toLocaleString() || 0} ج
                </span>
              </div>
              <label className="block text-[11px] text-slate-400">رقم الحساب أو الماكينة:</label>
              <input
                type="text"
                value={fawryNumber}
                onChange={(e) => setFawryNumber(e.target.value)}
                placeholder="رقم ماكينة فوري"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/25 active:scale-95 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ أرقام الحسابات</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab 3: Categories Management */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Product Categories */}
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
            <div className="border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Tags className="w-4 h-4 text-emerald-400" />
                <span>تصنيفات المنتجات بالمخزن ({categories.length})</span>
              </h3>
            </div>

            <form onSubmit={handleAddProductCategory} className="flex gap-2">
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="اسم التصنيف الجديد (مثال: جرابات، كابلات)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500 font-bold"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </form>

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800/80 text-xs"
                >
                  <span className="font-bold text-slate-200">{cat.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`هل أنت متأكد من حذف تصنيف «${cat.name}»؟`)) {
                        deleteCategory(cat.id);
                        showToast(`تم حذف التصنيف «${cat.name}»`);
                      }
                    }}
                    className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer transition"
                    title="حذف التصنيف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Expense Categories */}
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
            <div className="border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-rose-400" />
                <span>تصنيفات المصروفات ({expenseCategories.length})</span>
              </h3>
            </div>

            <form onSubmit={handleAddExpenseCategory} className="flex gap-2">
              <input
                type="text"
                required
                value={newExpCatName}
                onChange={(e) => setNewExpCatName(e.target.value)}
                placeholder="نوع مصروف جديد (مثال: بوفيه، إيجار)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-rose-500 font-bold"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </form>

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {expenseCategories.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800/80 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-200">{exp.name}</span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                        exp.isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {exp.isActive ? 'نشط' : 'معطل'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleExpenseCategoryStatus(exp.id)}
                    className="text-[11px] font-bold text-blue-400 hover:text-blue-300 px-2 py-0.5 rounded bg-blue-500/10 cursor-pointer"
                  >
                    {exp.isActive ? 'تعطيل' : 'تفعيل'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Security, Users & Backup */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Users & Permissions */}
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/10 text-violet-400 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">المستخدمون والصلاحيات</h3>
                <p className="text-xs text-slate-400">إدارة حسابات الكاشير والمشرفين وكلمات المرور.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-1">
              <div className="text-slate-400">المستخدم النشط حالياً:</div>
              <div className="font-bold text-white text-sm">{currentUser?.name || 'مدير النظام'}</div>
              <div className="text-[11px] text-blue-400 font-bold">
                الرتبة: {currentUser?.role === 'admin' ? 'مدير عام كامل الصلاحيات' : 'موظف / كاشير'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsUsersModalOpen(true)}
              className="w-full py-2.5 px-4 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-violet-600/20 cursor-pointer"
            >
              فتح إدارة المستخدمين والصلاحيات
            </button>
          </div>

          {/* Cloud & Local Backup */}
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                <Cloud className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">النسخ الاحتياطي والمزامنة</h3>
                <p className="text-xs text-slate-400">مزامنة سحابية فائقة الأمان وتصدير ملفات محلية.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs flex items-center justify-between">
              <div>
                <span className="text-slate-400 block mb-0.5">حالة المزامنة السحابية:</span>
                <span className="font-bold text-white">
                  {isSupabaseMode ? 'Supabase Cloud Database' : 'Firebase Cloud Database'}
                </span>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  isSupabaseMode || isCloudSyncActive
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {isSupabaseMode || isCloudSyncActive ? '✓ متصل ومتزامن' : 'غير متصل'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" />
                <span>تصدير نسخة JSON</span>
              </button>

              {isSupabaseMode ? (
                <button
                  type="button"
                  onClick={() => setIsSupabaseMigrationOpen(true)}
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>شاشة الهجرة إلى Supabase</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCloudModalOpen(true)}
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>إدارة السحابة</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
