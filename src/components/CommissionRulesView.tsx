import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { CommissionRule, ServiceCategory, OperationType, CommissionType } from '../types';
import {
  Percent,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Calculator,
  ShieldAlert,
  ArrowRightLeft,
  Smartphone,
  CreditCard,
  Zap,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export const CommissionRulesView: React.FC = () => {
  const {
    commissionRules,
    addCommissionRule,
    updateCommissionRule,
    deleteCommissionRule,
    calculateCommission,
    accounts,
    customers,
    currentUser,
  } = useStore();

  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory>('vodafone_cash');
  const [operationType, setOperationType] = useState<OperationType>('cash_out');
  const [commissionType, setCommissionType] = useState<CommissionType>('percentage');
  const [value, setValue] = useState('1.5');
  const [minCommission, setMinCommission] = useState('');
  const [maxCommission, setMaxCommission] = useState('');
  const [specificAccountId, setSpecificAccountId] = useState('');
  const [specificCustomerId, setSpecificCustomerId] = useState('');
  const [isExempt, setIsExempt] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');

  // Simulator state
  const [simAmount, setSimAmount] = useState('1000');
  const [simCategory, setSimCategory] = useState<ServiceCategory>('vodafone_cash');
  const [simOp, setSimOp] = useState<OperationType>('cash_out');
  const [simAccountId, setSimAccountId] = useState('');
  const [simCustomerId, setSimCustomerId] = useState('');

  const openAddModal = () => {
    setEditingRuleId(null);
    setName('');
    setServiceCategory('vodafone_cash');
    setOperationType('cash_out');
    setCommissionType('per_thousand');
    setValue('10');
    setMinCommission('');
    setMaxCommission('');
    setSpecificAccountId('');
    setSpecificCustomerId('');
    setIsExempt(false);
    setIsActive(true);
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (rule: CommissionRule) => {
    setEditingRuleId(rule.id);
    setName(rule.name);
    setServiceCategory(rule.serviceCategory);
    setOperationType(rule.operationType);
    setCommissionType(rule.commissionType);
    setValue(rule.value.toString());
    setMinCommission(rule.minCommission ? rule.minCommission.toString() : '');
    setMaxCommission(rule.maxCommission ? rule.maxCommission.toString() : '');
    setSpecificAccountId(rule.specificAccountId || '');
    setSpecificCustomerId(rule.specificCustomerId || '');
    setIsExempt(!!rule.isExempt);
    setIsActive(rule.isActive);
    setNotes(rule.notes || '');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const payload = {
      name: name.trim(),
      serviceCategory,
      operationType,
      commissionType,
      value: isExempt ? 0 : parseFloat(value) || 0,
      minCommission: minCommission ? parseFloat(minCommission) : undefined,
      maxCommission: maxCommission ? parseFloat(maxCommission) : undefined,
      specificAccountId: specificAccountId || undefined,
      specificCustomerId: specificCustomerId || undefined,
      isExempt,
      isActive,
      notes: notes.trim() || undefined,
    };

    if (editingRuleId) {
      updateCommissionRule(editingRuleId, payload);
    } else {
      addCommissionRule(payload);
    }
    setIsModalOpen(false);
  };

  const filteredRules = commissionRules.filter((r) => {
    if (activeCategoryFilter === 'all') return true;
    return r.serviceCategory === activeCategoryFilter;
  });

  const simResult = calculateCommission({
    serviceCategory: simCategory,
    operationType: simOp,
    amount: parseFloat(simAmount) || 0,
    accountId: simAccountId || undefined,
    customerId: simCustomerId || undefined,
  });

  const getCategoryLabel = (cat: ServiceCategory) => {
    switch (cat) {
      case 'vodafone_cash':
        return 'فودافون كاش ومحافظ المحمول';
      case 'instapay':
        return 'إنستاباي (InstaPay)';
      case 'fawry':
        return 'ماكينة فوري';
      case 'visa_cash_out':
        return 'سحب الفيزا POS';
      default:
        return 'خدمات أخرى';
    }
  };

  const getOpLabel = (op: OperationType) => {
    switch (op) {
      case 'cash_out':
        return 'سحب كاش';
      case 'cash_in':
        return 'إيداع كاش';
      case 'transfer':
        return 'تحويل';
      case 'all':
        return 'كافة العمليات';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800 backdrop-blur-sm">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-500/10 rounded-xl border border-emerald-500/20 text-emerald-400">
              <Percent className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-100">إدارة قواعد العمولات المرنة</h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            المالك هو المتحكم الكامل في تسعير عمولات المحافظ وفوري وسحب الفيزا، بدون أي نسب ثابتة مفروضة في الكود.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-sm shadow-lg shadow-emerald-950 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة قاعدة عمولة جديدة</span>
        </button>
      </div>

      {/* Rules Precedence Notice */}
      <div className="bg-blue-950/30 border border-blue-500/20 rounded-xl p-3.5 text-xs text-blue-300 flex items-start gap-2.5">
        <HelpCircle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">أولوية التطبيق الذكية:</span> عند تعارض القواعد يتم تطبيق القاعدة الأكثر تخصيصاً تلقائياً
          (عميل محدد مع محفظة محددة أولاً، ثم العميل فقط، ثم المحفظة فقط، ثم قاعدة الخدمة العامة). إذا لم توجد قاعدة، تكون العمولة 0 ج.م افتراضياً مع إمكانية إدخالها يدوياً وقت العملية.
        </div>
      </div>

      {/* Interactive Simulator Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center gap-2 mb-3 text-emerald-400 text-sm font-bold">
          <Calculator className="w-4 h-4" />
          <span>محاكي واختبار العمولات الفعلي</span>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          جرّب أي مبلغ مع الخدمة والحساب والعميل للتأكد من حساب العمولة بدقة وفق القواعد الحالية:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">المبلغ (ج.م)</label>
            <input
              type="number"
              value={simAmount}
              onChange={(e) => setSimAmount(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 font-bold focus:border-emerald-500 outline-none"
              placeholder="1000"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">فئة الخدمة</label>
            <select
              value={simCategory}
              onChange={(e) => setSimCategory(e.target.value as ServiceCategory)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
            >
              <option value="vodafone_cash">فودافون كاش والمحافظ</option>
              <option value="instapay">إنستاباي (InstaPay)</option>
              <option value="fawry">فوري</option>
              <option value="visa_cash_out">سحب فيزا POS</option>
              <option value="other">أخرى</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">نوع العملية</label>
            <select
              value={simOp}
              onChange={(e) => setSimOp(e.target.value as OperationType)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
            >
              <option value="cash_out">سحب كاش</option>
              <option value="cash_in">إيداع كاش</option>
              <option value="transfer">تحويل</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">محفظة معينة (اختياري)</label>
            <select
              value={simAccountId}
              onChange={(e) => setSimAccountId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
            >
              <option value="">أي محفظة / عام</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">عميل معين (اختياري)</label>
            <select
              value={simCustomerId}
              onChange={(e) => setSimCustomerId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
            >
              <option value="">عميل عام / غير مسجل</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Simulator Output Box */}
        <div className="mt-4 p-4 bg-slate-950 border border-slate-800/80 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-base">
              {simResult.commission} ج.م
            </div>
            <div>
              <div className="text-xs font-bold text-slate-200">
                العمولة المحسوبة تلقائياً: <span className="text-emerald-400">{simResult.commission} جنيه</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {simResult.rule ? (
                  <span>
                    القاعدة المطبقة: <span className="text-slate-300 font-bold">{simResult.rule.name}</span>{' '}
                    ({simResult.rule.isExempt ? 'إعفاء خاص' : simResult.rule.commissionType === 'percentage' ? `${simResult.rule.value}%` : simResult.rule.commissionType === 'per_thousand' ? `${simResult.rule.value} ج.م لكل 1000` : `${simResult.rule.value} ج.م ثابتة`})
                  </span>
                ) : (
                  <span className="text-amber-400/90">لا توجد قاعدة مطابقة (العمولة 0 ج.م - يمكن كتابتها يدوياً أثناء العملية)</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'all', label: 'كافة القواعد' },
          { id: 'vodafone_cash', label: 'فودافون كاش ومحافظ المحمول' },
          { id: 'instapay', label: 'إنستاباي' },
          { id: 'fawry', label: 'ماكينة فوري' },
          { id: 'visa_cash_out', label: 'سحب الفيزا' },
          { id: 'other', label: 'أخرى' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveCategoryFilter(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              activeCategoryFilter === tab.id
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Rules List */}
      {filteredRules.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-400">
          <Percent className="w-12 h-12 mx-auto mb-3 text-slate-600" />
          <p className="text-sm font-bold text-slate-300">لا توجد قواعد عمولات مسجلة في هذا القسم</p>
          <p className="text-xs text-slate-500 mt-1">
            اضغط على زر «إضافة قاعدة عمولة جديدة» بالأعلى لإضافة نسبتك المرغوبة بدون أي قيم ثابتة مفروضة.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRules.map((rule) => {
            const specificAcc = accounts.find((a) => a.id === rule.specificAccountId);
            const specificCust = customers.find((c) => c.id === rule.specificCustomerId);

            return (
              <div
                key={rule.id}
                className={`bg-slate-900 border rounded-2xl p-4 flex flex-col justify-between transition-all ${
                  rule.isActive ? 'border-slate-800 hover:border-slate-700' : 'border-slate-800/40 opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-100">{rule.name}</h3>
                      <span className="text-[10px] text-slate-400">{getCategoryLabel(rule.serviceCategory)}</span>
                    </div>

                    <button
                      onClick={() => updateCommissionRule(rule.id, { isActive: !rule.isActive })}
                      title={rule.isActive ? 'تعطيل القاعدة' : 'تفعيل القاعدة'}
                      className={`text-xs px-2 py-0.5 rounded-full font-bold border ${
                        rule.isActive
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {rule.isActive ? 'مفعلة' : 'معطلة'}
                    </button>
                  </div>

                  <div className="my-3 p-3 bg-slate-950 rounded-xl border border-slate-800/80">
                    <div className="text-xs text-slate-400 mb-1">صيغة العمولة:</div>
                    <div className="text-base font-bold text-emerald-400">
                      {rule.isExempt ? (
                        <span className="text-blue-400">إعفاء كامل (0 ج.م)</span>
                      ) : rule.commissionType === 'percentage' ? (
                        `${rule.value}% من المبلغ`
                      ) : rule.commissionType === 'per_thousand' ? (
                        `${rule.value} ج.م لكل 1000 جنيه`
                      ) : (
                        `${rule.value} ج.م ثابتة`
                      )}
                    </div>

                    {(rule.minCommission || rule.maxCommission) && !rule.isExempt && (
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                        {rule.minCommission && <span>حد أدنى: {rule.minCommission} ج.م</span>}
                        {rule.maxCommission && <span>حد أقصى: {rule.maxCommission} ج.م</span>}
                      </div>
                    )}
                  </div>

                  {/* Conditions & Target */}
                  <div className="space-y-1.5 text-xs text-slate-400 mb-3">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">نوع العملية:</span>
                      <span className="font-bold text-slate-300">{getOpLabel(rule.operationType)}</span>
                    </div>

                    {specificAcc && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">محفظة خاصة:</span>
                        <span className="font-bold text-amber-400">{specificAcc.name}</span>
                      </div>
                    )}

                    {specificCust && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">عميل مخصص:</span>
                        <span className="font-bold text-indigo-400">{specificCust.name}</span>
                      </div>
                    )}

                    {rule.notes && (
                      <p className="text-[11px] text-slate-500 bg-slate-950/50 p-2 rounded-lg mt-2">
                        {rule.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">
                    {new Date(rule.createdAt).toLocaleDateString('ar-EG')}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(rule)}
                      className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200"
                      title="تعديل"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteCommissionRule(rule.id)}
                      className="p-1.5 hover:bg-red-950/40 rounded-lg text-slate-400 hover:text-red-400 cursor-pointer"
                      title="حذف القاعدة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <ModalPortal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-5 max-h-[90vh] overflow-y-auto shadow-2xl">
          <h2 className="text-base font-bold text-slate-100 mb-4 flex items-center gap-2">
              <Percent className="w-5 h-5 text-emerald-400" />
              <span>{editingRuleId ? 'تعديل قاعدة العمولة' : 'إضافة قاعدة عمولة جديدة'}</span>
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">اسم القاعدة *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: عمولة سحب فودافون كاش 10 ج لكل ألف"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">فئة الخدمة</label>
                  <select
                    value={serviceCategory}
                    onChange={(e) => setServiceCategory(e.target.value as ServiceCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                  >
                    <option value="vodafone_cash">فودافون كاش ومحافظ المحمول</option>
                    <option value="instapay">إنستاباي (InstaPay)</option>
                    <option value="fawry">فوري</option>
                    <option value="visa_cash_out">سحب فيزا POS</option>
                    <option value="other">خدمات أخرى</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">نوع العملية</label>
                  <select
                    value={operationType}
                    onChange={(e) => setOperationType(e.target.value as OperationType)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                  >
                    <option value="cash_out">سحب كاش</option>
                    <option value="cash_in">إيداع كاش</option>
                    <option value="transfer">تحويل</option>
                    <option value="all">كافة العمليات</option>
                  </select>
                </div>
              </div>

              {/* Exemption Checkbox */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isExemptCheck"
                  checked={isExempt}
                  onChange={(e) => setIsExempt(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                />
                <label htmlFor="isExemptCheck" className="text-xs font-bold text-slate-300 cursor-pointer">
                  إعفاء من العمولة (عمولة 0 ج.م تلقائياً للعميل المختار)
                </label>
              </div>

              {!isExempt && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">نوع احتساب العمولة</label>
                      <select
                        value={commissionType}
                        onChange={(e) => setCommissionType(e.target.value as CommissionType)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                      >
                        <option value="per_thousand">لكل 1000 جنيه (مثلاً 10 أو 15 ج)</option>
                        <option value="percentage">نسبة مئوية % (مثلاً 1.5%)</option>
                        <option value="fixed">مبلغ ثابت (مثلاً 5 أو 10 ج)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">قيمة العمولة *</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder="10"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 font-bold outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">حد أدنى للعمولة (اختياري)</label>
                      <input
                        type="number"
                        step="any"
                        value={minCommission}
                        onChange={(e) => setMinCommission(e.target.value)}
                        placeholder="مثلاً 5"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">حد أقصى للعمولة (اختياري)</label>
                      <input
                        type="number"
                        step="any"
                        value={maxCommission}
                        onChange={(e) => setMaxCommission(e.target.value)}
                        placeholder="مثلاً 50"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Specific Target */}
              <div className="border-t border-slate-800 pt-3 space-y-3">
                <div className="text-xs font-bold text-slate-400">شروط التخصيص (اختياري للأولوية القصوى):</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">محفظة أو حساب محدد فقط</label>
                    <select
                      value={specificAccountId}
                      onChange={(e) => setSpecificAccountId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
                    >
                      <option value="">عام لكافة المحافظ</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">عميل محدد فقط</label>
                    <select
                      value={specificCustomerId}
                      onChange={(e) => setSpecificCustomerId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
                    >
                      <option value="">عام لكافة العملاء</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">ملاحظات توضيحية</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات مرجعية للمالك"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-slate-200 bg-slate-800/80 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-lg transition-all"
                >
                  حفظ القاعدة
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
    </div>
  );
};
