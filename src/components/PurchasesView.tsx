import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { PurchaseInvoice, PurchaseItem, Supplier } from '../types';
import {
  Truck,
  Plus,
  Search,
  Receipt,
  CheckCircle2,
  Calendar,
  Layers,
  CreditCard,
  User,
  Trash2,
  DollarSign,
  AlertTriangle,
  Edit3,
  RotateCcw,
} from 'lucide-react';
import { EditPurchaseInvoiceModal, ProcessPurchaseReturnModal } from './InvoiceModals';
import { ModalPortal } from './ModalPortal';

export const PurchasesView: React.FC = () => {
  const {
    suppliers,
    products,
    accounts,
    purchaseInvoices,
    currentUser,
    createPurchase,
    paySupplierDebt,
    addSupplier,
    deleteSupplier,
    deletePurchaseInvoice,
    addProduct,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'invoices' | 'suppliers'>('invoices');
  const [showNewInvoiceModal, setShowNewInvoiceModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [invoiceToDelete, setInvoiceToDelete] = useState<PurchaseInvoice | null>(null);
  const [invoiceDeleteReason, setInvoiceDeleteReason] = useState('');
  const [purchaseToEdit, setPurchaseToEdit] = useState<PurchaseInvoice | null>(null);
  const [purchaseToReturn, setPurchaseToReturn] = useState<PurchaseInvoice | null>(null);
  const [purchToast, setPurchToast] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const showToast = (text: string, type: 'error' | 'success' = 'error') => {
    setPurchToast({ text, type });
    setTimeout(() => setPurchToast(null), 4000);
  };

  // New Purchase Form
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [itemQuantity, setItemQuantity] = useState('10');
  const [itemCost, setItemCost] = useState('');
  const [itemSellingPrice, setItemSellingPrice] = useState('');
  const [discount, setDiscount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState(() => {
    return localStorage.getItem('elhelal_last_purchase_account_id') || 'acc_cash';
  });
  const [notes, setNotes] = useState('');

  // Settle Debt Form
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState(() => {
    return localStorage.getItem('elhelal_last_supplier_pay_account_id') || 'acc_cash';
  });
  const [payNotes, setPayNotes] = useState('');

  // Add Supplier Form
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupInitialDebt, setNewSupInitialDebt] = useState('0');
  const [newSupNotes, setNewSupNotes] = useState('');

  // Quick Add Product inside Purchase Invoice
  const [showAddNewProductModal, setShowAddNewProductModal] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<string>('accessories');
  const [newProdCost, setNewProdCost] = useState('');
  const [newProdSell, setNewProdSell] = useState('');
  const [newProdMinAlert, setNewProdMinAlert] = useState('2');
  const [newProdBarcode, setNewProdBarcode] = useState('');

  const handleAddNewProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) return;

    const cost = parseFloat(newProdCost) || 0;
    const sell = parseFloat(newProdSell) || cost;
    const created = addProduct({
      name: newProdName.trim(),
      category: (newProdCategory as any) || 'accessories',
      purchaseCost: cost,
      sellingPrice: sell,
      stockQuantity: 0,
      minAlertStock: parseInt(newProdMinAlert) || 2,
      barcode: newProdBarcode.trim() || undefined,
    });

    setSelectedProductId(created.id);
    setItemCost(cost.toString());
    setItemSellingPrice(sell.toString());
    showToast(`تمت إضافة «${created.name}» للمخزون واختياره للفاتورة بنجاح`, 'success');
    setShowAddNewProductModal(false);
    setNewProdName('');
    setNewProdCost('');
    setNewProdSell('');
    setNewProdBarcode('');
  };

  const subtotal = items.reduce((sum, i) => sum + i.total, 0);
  const numDiscount = parseFloat(discount) || 0;
  const total = Math.max(0, subtotal - numDiscount);
  const numPaid = parseFloat(paidAmount) || 0;
  const remainingDue = Math.max(0, total - numPaid);

  const handleAddItem = () => {
    if (!selectedProductId) return;
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) return;

    const qty = parseInt(itemQuantity) || 1;
    const cost = parseFloat(itemCost) || prod.purchaseCost;
    const sell = parseFloat(itemSellingPrice) || prod.sellingPrice;

    setItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        quantity: qty,
        unitCost: cost,
        sellingPrice: sell,
        total: qty * cost,
      },
    ]);

    setSelectedProductId('');
    setItemCost('');
    setItemSellingPrice('');
    setItemQuantity('10');
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast('يرجى إضافة أصناف للفاتورة أولاً');
      return;
    }
    const isCashGeneral = !supplierId || supplierId === 'cash_general';
    if (isCashGeneral && remainingDue > 0) {
      showToast('لا يمكن تسجيل متبقي (آجل) دون تحديد مورد مسجل.');
      return;
    }

    const sup = suppliers.find((s) => s.id === supplierId);
    if (!isCashGeneral && !sup) {
      showToast('يرجى اختيار المورد');
      return;
    }

    localStorage.setItem('elhelal_last_purchase_account_id', paymentAccountId);

    createPurchase({
      supplierId: isCashGeneral ? 'cash_general' : (sup?.id || 'cash_general'),
      supplierName: isCashGeneral ? 'مورد نقدي عام (شراء مباشر)' : (sup?.name || 'مورد عام'),
      items,
      subtotal,
      discount: numDiscount,
      total,
      paidAmount: numPaid,
      remainingDue,
      paymentAccountId,
      notes,
    });

    showToast('تم حفظ فاتورة المشتريات وتحديث أرصدة المخزون وحساب المورد بنجاح!', 'success');
    setShowNewInvoiceModal(false);
    setItems([]);
    setDiscount('0');
    setPaidAmount('');
    setNotes('');
  };

  const handlePaySupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amt = parseFloat(payAmount) || 0;
    if (amt <= 0) return;

    localStorage.setItem('elhelal_last_supplier_pay_account_id', payAccountId);

    paySupplierDebt(selectedSupplier.id, amt, payAccountId, payNotes);
    showToast(`تم سداد ${amt} ج.م للمورد ${selectedSupplier.name} بنجاح (دون تكرار احتساب مصروف جديد)`, 'success');
    setShowPayModal(false);
    setPayAmount('');
    setPayNotes('');
  };

  const handleAddSupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName) return;
    const debt = parseFloat(newSupInitialDebt) || 0;
    addSupplier({
      name: newSupName.trim(),
      phone: newSupPhone.trim() || 'غير مسجل',
      initialDebt: debt,
      notes: newSupNotes.trim() || undefined,
    });
    showToast(`تمت إضافة المورد «${newSupName.trim()}» بنجاح${debt > 0 ? ` مع تسجيل رصيد افتتاحي مستحق: ${debt} ج.م` : ''}`, 'success');
    setShowAddSupplierModal(false);
    setNewSupName('');
    setNewSupPhone('');
    setNewSupInitialDebt('0');
    setNewSupNotes('');
  };

  const handleDeleteSupplierConfirm = () => {
    if (!supplierToDelete) return;
    const res = deleteSupplier(supplierToDelete.id, true);
    if (res.success) {
      showToast(`تم حذف المورد «${supplierToDelete.name}» بنجاح`, 'success');
      setSupplierToDelete(null);
    } else {
      showToast(res.error || 'فشل حذف المورد', 'error');
    }
  };

  const handleDeleteInvoiceConfirm = () => {
    if (!invoiceToDelete) return;
    const res = deletePurchaseInvoice(invoiceToDelete.id, invoiceDeleteReason || 'حذف الفاتورة من شاشة الموردين');
    if (res.success) {
      showToast(`تم حذف فاتورة المشتريات ${invoiceToDelete.invoiceNumber} وعكس أثرها المالي والمخزني بنجاح`, 'success');
      setInvoiceToDelete(null);
      setInvoiceDeleteReason('');
    } else {
      showToast(res.error || 'فشل حذف فاتورة المشتريات', 'error');
    }
  };

  const totalDuesAll = suppliers.reduce((sum, s) => sum + s.balanceDue, 0);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {purchToast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between animate-fade-in ${
            purchToast.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {purchToast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{purchToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setPurchToast(null)}
            className="text-slate-400 hover:text-white px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">إدارة المشتريات والموردين</h1>
            <p className="text-xs text-slate-400">
              تسجيل فواتير الشراء • تحديث متوسط تكلفة المخزون • تتبع مستحقات ودفعات الموردين
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowAddSupplierModal(true)}
            className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 transition"
          >
            + مورد جديد
          </button>
          <button
            type="button"
            onClick={() => setShowNewInvoiceModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/20 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>فاتورة مشتريات جديدة</span>
          </button>
        </div>
      </div>

      {/* KPI Banner */}
      <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 flex items-center justify-between">
        <div>
          <span className="text-xs text-slate-400 block">إجمالي المستحقات للموردين على المحل:</span>
          <span className="text-xl font-bold text-rose-400 mt-1">{totalDuesAll.toLocaleString()} ج.م</span>
        </div>
        <div className="text-xs text-slate-400">
          💡 <strong>قاعدة محاسبية:</strong> سداد ديون الموردين يقلل الخزنة ومستحقات المورد، ولا يسجل كمصروف جديد لمنع تكرار التكلفة.
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 gap-2">
        <button
          onClick={() => setActiveTab('invoices')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition ${
            activeTab === 'invoices'
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>سجل فواتير المشتريات</span>
        </button>

        <button
          onClick={() => setActiveTab('suppliers')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition ${
            activeTab === 'suppliers'
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>كشف حسابات الموردين ({suppliers.length})</span>
        </button>
      </div>

      {/* Tab 1: Invoices */}
      {activeTab === 'invoices' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-sm w-full min-w-0">
          <div className="w-full max-w-full overflow-x-auto min-w-0">
            <table className="w-full min-w-[700px] text-right text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/40">
                  <th className="py-3 px-4">رقم الفاتورة</th>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">اسم المورد</th>
                  <th className="py-3 px-4">عدد الأصناف</th>
                  <th className="py-3 px-4">إجمالي الفاتورة</th>
                  <th className="py-3 px-4">المدفوع نقدًا</th>
                  <th className="py-3 px-4">المتبقي آجل</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4 text-center">العمليات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {purchaseInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {new Date(inv.date).toLocaleDateString('ar-EG')}
                    </td>
                    <td className="py-3 px-4 font-bold text-white">{inv.supplierName}</td>
                    <td className="py-3 px-4">{inv.items.length} أصناف</td>
                    <td className="py-3 px-4 font-bold font-mono">{inv.total.toLocaleString()} ج.م</td>
                    <td className="py-3 px-4 font-mono text-emerald-400">{inv.paidAmount.toLocaleString()} ج.م</td>
                    <td className="py-3 px-4 font-mono text-rose-400 font-bold">
                      {inv.remainingDue > 0 ? `${inv.remainingDue.toLocaleString()} ج.م` : '-'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {inv.isReturned && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            مرتجع
                          </span>
                        )}
                        {inv.editHistory && inv.editHistory.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            معدلة ({inv.editHistory.length})
                          </span>
                        )}
                        {!inv.isReturned && (!inv.editHistory || inv.editHistory.length === 0) && (
                          <span className="text-[10px] text-slate-400">مسجلة</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPurchaseToEdit(inv)}
                          className="px-2 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 font-bold text-[11px] rounded-lg border border-emerald-500/30 transition"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => setPurchaseToReturn(inv)}
                          className="px-2 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 font-bold text-[11px] rounded-lg border border-amber-500/30 transition"
                        >
                          مرتجع
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInvoiceToDelete(inv);
                            setInvoiceDeleteReason('');
                          }}
                          className="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 font-bold text-[11px] rounded-lg border border-rose-500/30 transition flex items-center gap-1"
                          title="حذف الفاتورة"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {purchaseInvoices.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-slate-500">
                      لا توجد فواتير مشتريات مسجلة بعد. اضغط على "فاتورة مشتريات جديدة" لإدخال فاتورة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Suppliers */}
      {activeTab === 'suppliers' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {suppliers.map((sup) => (
            <div
              key={sup.id}
              className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                  <h3 className="font-bold text-sm text-white">{sup.name}</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400 font-mono">{sup.phone}</span>
                    <button
                      type="button"
                      onClick={() => setSupplierToDelete(sup)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                      title="حذف المورد"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-xs text-slate-400 mb-3">{sup.notes || 'مورد إلكترونيات وإكسسوارات'}</div>

                <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs">
                  <span className="text-slate-400 block">المبلغ المستحق للمورد (علينا):</span>
                  <span className="text-lg font-black text-rose-400 mt-1 block">
                    {sup.balanceDue.toLocaleString()} ج.م
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSupplier(sup);
                    setPayAmount(sup.balanceDue.toString());
                    setShowPayModal(true);
                  }}
                  disabled={sup.balanceDue <= 0}
                  className="flex-1 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-40 text-emerald-300 font-bold text-xs rounded-xl border border-emerald-500/30 transition flex items-center justify-center gap-1.5"
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>سداد دفعة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSupplierToDelete(sup)}
                  className="px-3 py-2 bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 font-bold text-xs rounded-xl border border-rose-500/30 transition flex items-center justify-center gap-1"
                  title="حذف المورد"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: New Purchase Invoice */}
      {showNewInvoiceModal && (
        <ModalPortal isOpen={showNewInvoiceModal} onClose={() => setShowNewInvoiceModal(false)}>
          <form
            onSubmit={handleSubmitInvoice}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                تسجيل فاتورة مشتريات جديدة من مورد
              </h2>
              <button
                type="button"
                onClick={() => setShowNewInvoiceModal(false)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            {/* Supplier Selector */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">المورد *:</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
              >
                <option value="cash_general">🛒 شراء نقدي مباشر (بدون تحديد مورد)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (مستحقات سابقة: {s.balanceDue} ج.م)
                  </option>
                ))}
              </select>
            </div>

            {/* Add Items to Purchase Invoice */}
            <div className="border border-slate-800 bg-slate-950/60 p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-white block">إضافة أصناف للفاتورة:</span>
                <button
                  type="button"
                  onClick={() => setShowAddNewProductModal(true)}
                  className="flex items-center gap-1 px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold transition shadow-sm active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ إضافة صنف جديد للمخزون</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="sm:col-span-2">
                  <select
                    value={selectedProductId}
                    onChange={(e) => {
                      setSelectedProductId(e.target.value);
                      const p = products.find((pr) => pr.id === e.target.value);
                      if (p) {
                        setItemCost(p.purchaseCost.toString());
                        setItemSellingPrice(p.sellingPrice.toString());
                      }
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                  >
                    <option value="">-- اختر الصنف من المخزون --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <input
                    type="number"
                    min="1"
                    placeholder="الكمية"
                    value={itemQuantity}
                    onChange={(e) => setItemQuantity(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>

                <div>
                  <input
                    type="number"
                    min="0"
                    placeholder="سعر شراء القطعة"
                    value={itemCost}
                    onChange={(e) => setItemCost(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddItem}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-400 rounded-xl transition"
              >
                + إضافة الصنف للفاتورة
              </button>

              {/* Items List */}
              {items.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs"
                    >
                      <span className="font-bold text-white">{it.productName}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400">
                          {it.quantity} × {it.unitCost} = <strong className="text-emerald-400">{it.total} ج.م</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Calculations & Payment Modes */}
            <div className="space-y-3 bg-slate-950/40 p-3.5 rounded-xl border border-slate-800 text-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-slate-300 font-bold">طريقة تسوية فاتورة المشتريات:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaidAmount(total.toString())}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                      numPaid === total && total > 0
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 border-emerald-500/30'
                    }`}
                  >
                    سداد نقدًا بالكامل
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidAmount(Math.round(total / 2).toString())}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                      numPaid > 0 && numPaid < total
                        ? 'bg-amber-600 text-white border-amber-500 shadow-xs'
                        : 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border-amber-500/30'
                    }`}
                  >
                    دفع جزئي
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidAmount('0')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                      numPaid === 0
                        ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
                        : 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 border-rose-500/30'
                    }`}
                  >
                    شراء آجل بالكامل (دين)
                  </button>
                </div>
              </div>

              {/* Status explanation note */}
              <div className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                {numPaid >= total && total > 0 && (
                  <span className="text-emerald-400 font-semibold">✓ سداد كامل نقدًا: سيتم خصم {numPaid.toLocaleString()} ج.م من حساب الخزنة دون تسجيل ديون.</span>
                )}
                {numPaid > 0 && numPaid < total && (
                  <span className="text-amber-400 font-semibold">⚠️ دفع جزئي: سيتم خصم {numPaid.toLocaleString()} ج.م نقدًا، وتسجيل {remainingDue.toLocaleString()} ج.م كدين مستحق للمورد.</span>
                )}
                {numPaid === 0 && (
                  <span className="text-rose-400 font-semibold">📌 شراء آجل بالكامل: سيتم تسجيل كامل المبلغ {total.toLocaleString()} ج.م كدين مستحق للمورد دون خصم من الخزنة.</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">إجمالي الفاتورة:</label>
                  <div className="text-lg font-black text-white font-mono">{total.toLocaleString()} ج.م</div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">المبلغ المدفوع للمورد الآن:</label>
                  <input
                    type="number"
                    min="0"
                    max={total}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-emerald-400 font-bold font-mono focus:outline-hidden"
                    placeholder="0"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">المتبقي آجل على المحل:</label>
                  <div className="text-lg font-black text-rose-400 font-mono">{remainingDue.toLocaleString()} ج.م</div>
                </div>
              </div>

              {numPaid > 0 && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">الحساب / الخزنة المخصوم منها المدفوع ({numPaid.toLocaleString()} ج.م):</label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden font-semibold"
                  >
                    {accounts
                      .filter(
                        (a) =>
                          !a.id.startsWith('acc_fawry') &&
                          a.id !== 'acc_yellow_card' &&
                          a.id !== 'acc_fawry_yellow' &&
                          !a.type.startsWith('fawry') &&
                          !a.isArchived
                      )
                      .map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} (الرصيد المتاح: {acc.balance.toLocaleString()} ج.م)
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowNewInvoiceModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-emerald-600/20"
              >
                اعتماد وحفظ فاتورة الشراء
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Settle Debt to Supplier */}
      {showPayModal && selectedSupplier && (
        <ModalPortal isOpen={Boolean(showPayModal && selectedSupplier)} onClose={() => setShowPayModal(false)}>
          <form
            onSubmit={handlePaySupplierSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              سداد دفعة حساب للمورد {selectedSupplier.name}
            </h3>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-400 block">إجمالي المستحق حالياً:</span>
              <span className="text-base font-bold text-rose-400">{selectedSupplier.balanceDue} ج.م</span>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">المبلغ المدفوع (ج.م):</label>
              <input
                type="number"
                min="1"
                max={selectedSupplier.balanceDue}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-emerald-400 font-mono focus:outline-hidden"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">الحساب المخصوم منه المبلغ:</label>
              <select
                value={payAccountId}
                onChange={(e) => setPayAccountId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl"
              >
                تأكيد السداد وتحديث الرصيد
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Add Supplier (zIndexClass="z-[10001]" so it floats above New Purchase Modal when opened from inside it) */}
      {showAddSupplierModal && (
        <ModalPortal
          isOpen={showAddSupplierModal}
          onClose={() => setShowAddSupplierModal(false)}
          zIndexClass="z-[10001]"
        >
          <form
            onSubmit={handleAddSupplierSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400" />
              إضافة مورد جديد
            </h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم المورد أو الشركة *:</label>
              <input
                type="text"
                value={newSupName}
                onChange={(e) => setNewSupName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                placeholder="شركة السلام للإكسسوارات"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم الهاتف:</label>
              <input
                type="text"
                value={newSupPhone}
                onChange={(e) => setNewSupPhone(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden"
                placeholder="010XXXXXXXX"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">المديونية الافتتاحية المستحقة للمورد (ج.م):</label>
              <input
                type="number"
                step="any"
                value={newSupInitialDebt}
                onChange={(e) => setNewSupInitialDebt(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-amber-400 font-bold focus:outline-hidden"
                placeholder="0"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات:</label>
              <input
                type="text"
                value={newSupNotes}
                onChange={(e) => setNewSupNotes(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                placeholder="مورد شاشات أصلية بالعتبة"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddSupplierModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl"
              >
                حفظ المورد
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Quick Add New Product directly from inside Purchase Invoice */}
      {showAddNewProductModal && (
        <ModalPortal isOpen={showAddNewProductModal} onClose={() => setShowAddNewProductModal(false)} zIndexClass="z-[10002]">
          <form
            onSubmit={handleAddNewProductSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                <span>إضافة صنف جديد للمخزون فورياً</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddNewProductModal(false)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم الصنف أو المنتج *:</label>
              <input
                type="text"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                placeholder="شاحن سامسونج 25W أصلي"
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">التصنيف:</label>
                <select
                  value={newProdCategory}
                  onChange={(e) => setNewProdCategory(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                >
                  <option value="accessories">إكسسوارات</option>
                  <option value="chargers">شواحن</option>
                  <option value="cables">كابلات</option>
                  <option value="covers">جرابات وكفرات</option>
                  <option value="screens">اسكرينات</option>
                  <option value="earbuds">سماعات وإيربودز</option>
                  <option value="phones">هواتف</option>
                  <option value="spare_parts">قطع غيار</option>
                  <option value="other">أخرى</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">حد التنبيه لنقص المخزون:</label>
                <input
                  type="number"
                  min="0"
                  value={newProdMinAlert}
                  onChange={(e) => setNewProdMinAlert(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden"
                  placeholder="2"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">سعر الشراء المتوقع (ج.م):</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={newProdCost}
                  onChange={(e) => setNewProdCost(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono font-bold focus:outline-hidden"
                  placeholder="0"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">سعر البيع للجمهور (ج.م):</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={newProdSell}
                  onChange={(e) => setNewProdSell(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono font-bold focus:outline-hidden"
                  placeholder="0"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">الباركود (اختياري):</label>
              <input
                type="text"
                value={newProdBarcode}
                onChange={(e) => setNewProdBarcode(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden"
                placeholder="امسح الباركود أو اكتب الكود"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddNewProductModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-emerald-600/20"
              >
                حفظ الصنف واختياره
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Delete Supplier Confirmation */}
      {supplierToDelete && (
        <ModalPortal isOpen={Boolean(supplierToDelete)} onClose={() => setSupplierToDelete(null)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">تأكيد حذف المورد</h3>
                <p className="text-xs text-slate-400">حذف المورد وسجله من قائمة الموردين</p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">اسم المورد:</span>
                <span className="font-bold text-white text-sm">{supplierToDelete.name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">رقم الهاتف:</span>
                <span className="font-mono text-slate-300">{supplierToDelete.phone}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">المستحقات الحالية:</span>
                <span className="font-mono font-bold text-rose-400">{supplierToDelete.balanceDue.toLocaleString()} ج.م</span>
              </div>
            </div>

            {supplierToDelete.balanceDue > 0 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>تنبيه: مديونية مستحقة معلقة</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  هذا المورد لديه مستحقات قدرها <strong>{supplierToDelete.balanceDue.toLocaleString()} ج.م</strong>. حذف المورد سيزيل اسمه من كشف الحساب.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSupplierToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteSupplierConfirm}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-rose-600/20 transition flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>تأكيد الحذف</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Delete Purchase Invoice Confirmation */}
      {invoiceToDelete && (
        <ModalPortal isOpen={Boolean(invoiceToDelete)} onClose={() => setInvoiceToDelete(null)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">تأكيد حذف فاتورة المشتريات</h3>
                <p className="text-xs text-slate-400">عكس الأثر المخزني والمالي للفاتورة بالكامل</p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">رقم الفاتورة:</span>
                <span className="font-mono font-bold text-emerald-400">{invoiceToDelete.invoiceNumber}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">المورد:</span>
                <span className="font-bold text-white">{invoiceToDelete.supplierName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">إجمالي الفاتورة:</span>
                <span className="font-mono font-bold text-white">{invoiceToDelete.total.toLocaleString()} ج.م</span>
              </div>
              {invoiceToDelete.paidAmount > 0 && (
                <div className="flex justify-between items-center text-emerald-400">
                  <span>المدفوع نقدًا (سيُعاد للخزينة):</span>
                  <span className="font-mono font-bold">+{invoiceToDelete.paidAmount.toLocaleString()} ج.م</span>
                </div>
              )}
              {invoiceToDelete.remainingDue > 0 && (
                <div className="flex justify-between items-center text-rose-400">
                  <span>المتبقي آجل (سيُخصم من مديونية المورد):</span>
                  <span className="font-mono font-bold">-{invoiceToDelete.remainingDue.toLocaleString()} ج.م</span>
                </div>
              )}
              <div className="flex justify-between items-center text-amber-300">
                <span>تأثير المخزون:</span>
                <span>سيتم خصم كميات أصناف الفاتورة من المخزن</span>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">سبب الحذف (اختياري لأغراض التدقيق):</label>
              <input
                type="text"
                value={invoiceDeleteReason}
                onChange={(e) => setInvoiceDeleteReason(e.target.value)}
                placeholder="مثال: فاتورة مسجلة بالخطأ / ملغاة بالاتفاق مع المورد"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setInvoiceToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteInvoiceConfirm}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-rose-600/20 transition flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>تأكيد حذف الفاتورة</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Direct Edit Purchase Invoice */}
      <EditPurchaseInvoiceModal
        invoice={purchaseToEdit}
        isOpen={Boolean(purchaseToEdit)}
        onClose={() => setPurchaseToEdit(null)}
        onSuccess={(msg) => showToast(msg, 'success')}
      />

      {/* Modal: Process Purchase Return to Supplier */}
      <ProcessPurchaseReturnModal
        invoice={purchaseToReturn}
        isOpen={Boolean(purchaseToReturn)}
        onClose={() => setPurchaseToReturn(null)}
        onSuccess={(msg) => showToast(msg, 'success')}
      />
    </div>
  );
};
