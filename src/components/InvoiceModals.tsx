import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { SaleInvoice, PurchaseInvoice, SaleItem, PurchaseItem } from '../types';
import {
  Edit3,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  X,
  Trash2,
  DollarSign,
  ShieldAlert,
  Boxes,
  HelpCircle,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

/* ----------------------------------------------------
   1. Modal: تعديل فاتورة بيع محفوظة (Sale Invoice Direct Edit)
---------------------------------------------------- */
interface EditSaleInvoiceModalProps {
  invoice: SaleInvoice | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const EditSaleInvoiceModal: React.FC<EditSaleInvoiceModalProps> = ({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { updateSaleInvoice, returnRecords, dailyClosings } = useStore();

  if (!isOpen || !invoice) return null;

  const [items, setItems] = useState<SaleItem[]>(invoice.items || []);
  const [paidAmount, setPaidAmount] = useState<string>(String(invoice.paidAmount));
  const [editReason, setEditReason] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Check if invoice belongs to closed shift
  const isClosedShift = dailyClosings.some(
    (c) => c.status === 'closed' && new Date(invoice.date) <= new Date(c.closedAt)
  );

  // Check existing returns
  const invReturns = returnRecords.filter((r) => r.originalInvoiceId === invoice.id);

  // Calculations
  const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const total = Math.max(0, subtotal - (invoice.discount || 0));
  const numPaid = parseFloat(paidAmount) || 0;
  const remainingDebt = Math.max(0, total - numPaid);

  const handleUpdateItem = (index: number, field: 'quantity' | 'unitPrice', val: number) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        const next = { ...it, [field]: val };
        next.total = next.quantity * next.unitPrice;
        return next;
      })
    );
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      setErrorText('لا يمكن إفراغ جميع أصناف الفاتورة، استخدم خيار المرتجع إذا أردت إلغاءها');
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (!editReason.trim()) {
      setErrorText('سبب التعديل إلزامي لأغراض التدقيق المحاسبي والرقابة الداخلية');
      return;
    }

    // Check conflict with returns
    for (const ret of invReturns) {
      for (const retItem of ret.items) {
        const currentItem = items.find((it) => it.productId === retItem.productId);
        const alreadyReturned = invReturns
          .flatMap((r) => r.items)
          .filter((i) => i.productId === retItem.productId)
          .reduce((sum, i) => sum + i.quantity, 0);

        if (!currentItem || currentItem.quantity < alreadyReturned) {
          setErrorText(
            `تعارض مع المرتجعات: الصنف «${retItem.productName}» تم إرجاع ${alreadyReturned} منه بالفعل، لا يمكن تقليل الكمية لأقل من ذلك.`
          );
          return;
        }
      }
    }

    setIsSubmitting(true);
    const result = updateSaleInvoice(
      invoice.id,
      {
        items,
        subtotal,
        total,
        paidAmount: numPaid,
        remainingDebt,
      },
      editReason.trim()
    );

    setIsSubmitting(false);
    if (result.success) {
      onSuccess(`تم تعديل الفاتورة ${invoice.invoiceNumber} وإعادة احتساب الأرصدة والمخزون بنجاح`);
      onClose();
    } else {
      setErrorText(result.error || 'فشل تعديل الفاتورة');
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                تعديل مباشر على فاتورة البيع {invoice.invoiceNumber}
              </h3>
              <p className="text-[11px] text-slate-400">
                العميل: {invoice.customerName || 'عميل نقدي'} | التاريخ: {new Date(invoice.date).toLocaleDateString('ar-EG')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Closed Shift Alert */}
        {isClosedShift && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center gap-2 text-xs text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              <strong>تنبيه رقابي:</strong> هذه الفاتورة تابعة ليومية/وردية مغلقة سابقاً. سيتم تسجيل التعديل وفروق النقدية والمخزون في سجل التدقيق المحاسبي بأثر رقابي آمن.
            </span>
          </div>
        )}

        {/* Error message */}
        {errorText && (
          <div className="mx-4 mt-3 p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 block">أصناف الفاتورة والكميات:</label>
            <div className="overflow-x-auto border border-slate-800 rounded-2xl">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3 w-24">الكمية</th>
                    <th className="py-2.5 px-3 w-28">السعر (ج.م)</th>
                    <th className="py-2.5 px-3">الإجمالي</th>
                    <th className="py-2.5 px-3 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-bold text-white">{it.productName}</td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) => handleUpdateItem(idx, 'quantity', parseInt(e.target.value) || 1)}
                          className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono focus:outline-hidden"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={0}
                          value={it.unitPrice}
                          onChange={(e) => handleUpdateItem(idx, 'unitPrice', parseFloat(e.target.value) || 0)}
                          className="w-24 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-teal-300 font-mono font-bold focus:outline-hidden"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-teal-400">
                        {it.total.toLocaleString()} ج.م
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-rose-400 hover:text-rose-300 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment & Dues Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/60 p-3.5 rounded-2xl border border-slate-800 text-xs">
            <div>
              <span className="text-slate-400 block mb-1">إجمالي الفاتورة الجديد:</span>
              <span className="text-sm font-black text-white font-mono">{total.toLocaleString()} ج.م</span>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">المبلغ المسدد نقدًا:</label>
              <input
                type="number"
                min={0}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold text-emerald-400 focus:outline-hidden"
              />
            </div>
            <div>
              <span className="text-slate-400 block mb-1">المديونية المتبقية:</span>
              <span className="text-sm font-black text-rose-400 font-mono">
                {remainingDebt.toLocaleString()} ج.م
              </span>
            </div>
          </div>

          {/* Edit Reason (Mandatory) */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              سبب التعديل المحاسبي * (إلزامي للرقابة وسجل العمليات):
            </label>
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="مثال: تصحيح كمية مباعة بالخطأ / تعديل سعر بناءً على اتفاق مع العميل"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-teal-500"
              required
            />
          </div>

          {/* Audit History display */}
          {invoice.editHistory && invoice.editHistory.length > 0 && (
            <div className="border-t border-slate-800 pt-3">
              <span className="text-[11px] font-bold text-slate-400 block mb-1.5">
                سجل التعديلات السابقة على هذه الفاتورة ({invoice.editHistory.length}):
              </span>
              <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                {invoice.editHistory.map((log, i) => (
                  <div key={i} className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 text-[10px] text-slate-400">
                    <div className="flex justify-between text-slate-300">
                      <span>بواسطة: <strong>{log.editedBy}</strong></span>
                      <span>{new Date(log.timestamp || log.editedAt || log.date || Date.now()).toLocaleString('ar-EG')}</span>
                    </div>
                    <div className="text-teal-400 mt-0.5">{log.adjustmentsSummary}</div>
                    <div className="text-slate-500">السبب: {log.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'جارٍ الحفظ...' : 'حفظ التعديل وإعادة الاحتساب'}</span>
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};


/* ----------------------------------------------------
   2. Modal: إرجاع مبيعات متقدم (Process Sale Return)
---------------------------------------------------- */
interface ProcessSaleReturnModalProps {
  invoice: SaleInvoice | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const ProcessSaleReturnModal: React.FC<ProcessSaleReturnModalProps> = ({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { processSaleReturn, returnRecords, accounts } = useStore();

  if (!isOpen || !invoice) return null;

  const existingReturns = returnRecords.filter((r) => r.originalInvoiceId === invoice.id);

  // Return quantities & condition state
  const [returnItems, setReturnItems] = useState<{
    productId: string;
    productName: string;
    unitPrice: number;
    returnable: number;
    qtyToReturn: number;
    condition: 'good' | 'damaged';
  }[]>(
    invoice.items.map((it) => {
      const alreadyReturned = existingReturns
        .flatMap((r) => r.items)
        .filter((i) => i.productId === it.productId)
        .reduce((sum, i) => sum + i.quantity, 0);

      const returnable = Math.max(0, it.quantity - alreadyReturned);
      return {
        productId: it.productId,
        productName: it.productName,
        unitPrice: it.unitPrice,
        returnable,
        qtyToReturn: 0,
        condition: 'good',
      };
    })
  );

  const [refundMethod, setRefundMethod] = useState<'cash_refund' | 'debt_reduction' | 'wallet'>('cash_refund');
  const [refundAccountId, setRefundAccountId] = useState<string>(invoice.paymentAccountId || 'acc_cash');
  const [reason, setReason] = useState<string>('إرجاع بمعرفة العميل وبموافقة الإدارة');
  const [errorText, setErrorText] = useState<string | null>(null);

  // Calculate return total
  const totalRefund = returnItems.reduce((s, it) => s + it.qtyToReturn * it.unitPrice, 0);
  const totalReturnQuantity = returnItems.reduce((s, it) => s + it.qtyToReturn, 0);

  const handleUpdateItem = (
    index: number,
    field: 'qtyToReturn' | 'condition',
    val: any
  ) => {
    setReturnItems((prev) =>
      prev.map((it, i) => (i === index ? { ...it, [field]: val } : it))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (totalReturnQuantity <= 0) {
      setErrorText('يرجى تحديد كمية صنف واحد على الأقل للإرجاع');
      return;
    }

    const itemsToProcess = returnItems
      .filter((it) => it.qtyToReturn > 0)
      .map((it) => ({
        productId: it.productId,
        quantity: it.qtyToReturn,
        condition: it.condition,
      }));

    const result = processSaleReturn({
      invoiceId: invoice.id,
      items: itemsToProcess,
      refundMethod,
      refundAccountId,
      reason,
    });

    if (result.success) {
      onSuccess(`تم تنفيذ مرتجع الفاتورة ${invoice.invoiceNumber} بمبلغ ${totalRefund} ج.م بنجاح`);
      onClose();
    } else {
      setErrorText(result.error || 'فشل إتمام المرتجع');
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                مرتجع مبيعات (كامل أو جزئي بدون حد أقصى للأيام)
              </h3>
              <p className="text-[11px] text-slate-400">
                الفاتورة: {invoice.invoiceNumber} | العميل: {invoice.customerName || 'عميل نقدي'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Error message */}
        {errorText && (
          <div className="mx-4 mt-3 p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 block">
              حدد الأصناف المراد إرجاعها وحالتها:
            </label>
            <div className="overflow-x-auto border border-slate-800 rounded-2xl">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3">المتاح للإرجاع</th>
                    <th className="py-2.5 px-3 w-24">كمية المرتجع</th>
                    <th className="py-2.5 px-3 w-32">حالة البضاعة</th>
                    <th className="py-2.5 px-3">قيمة المرتجع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {returnItems.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-white block">{it.productName}</span>
                        <span className="text-[10px] text-slate-400">{it.unitPrice} ج.م للقطعة</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-teal-400 font-bold">
                        {it.returnable} قطعة
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={0}
                          max={it.returnable}
                          value={it.qtyToReturn}
                          onChange={(e) =>
                            handleUpdateItem(
                              idx,
                              'qtyToReturn',
                              Math.min(it.returnable, Math.max(0, parseInt(e.target.value) || 0))
                            )
                          }
                          className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-rose-300 font-mono font-bold focus:outline-hidden"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={it.condition}
                          onChange={(e) =>
                            handleUpdateItem(idx, 'condition', e.target.value as 'good' | 'damaged')
                          }
                          className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-hidden"
                        >
                          <option value="good">سليم (يعاد للمخزون)</option>
                          <option value="damaged">تالف (لا يدخل المخزون)</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-white">
                        {(it.qtyToReturn * it.unitPrice).toLocaleString()} ج.م
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Refund Settlement Info */}
          <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between font-bold text-white border-b border-slate-800 pb-2">
              <span>إجمالي قيمة المرتجع المستحقة:</span>
              <span className="text-base text-rose-400 font-mono">{totalRefund.toLocaleString()} ج.م</span>
            </div>

            {invoice.remainingDebt > 0 && (
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300">
                ملاحظة محاسبية: الفاتورة عليها دين متبقي بقيمة ({invoice.remainingDebt} ج.م). سيتم تخفيض دين العميل أولاً ثم استرداد الباقي نقدًا.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">طريقة الإرجاع والتسوية:</label>
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                >
                  <option value="cash_refund">استرداد نقدي من الخزنة</option>
                  <option value="debt_reduction">تخفيض دين العميل</option>
                  <option value="wallet">تحويل لمحفظة العميل</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">الحساب المالي المنصرف منه:</label>
                <select
                  value={refundAccountId}
                  onChange={(e) => setRefundAccountId(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                >
                  {accounts
                    .filter(
                      (a) =>
                        !a.id.startsWith('acc_fawry') &&
                        a.id !== 'acc_yellow_card' &&
                        a.id !== 'acc_fawry_yellow' &&
                        !a.type.startsWith('fawry')
                    )
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">سبب المرتجع:</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={totalReturnQuantity <= 0}
              className="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>تأكيد المرتجع المالي والمخزني</span>
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};


/* ----------------------------------------------------
   3. Modal: تعديل فاتورة مشتريات (Purchase Direct Edit)
---------------------------------------------------- */
interface EditPurchaseInvoiceModalProps {
  invoice: PurchaseInvoice | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const EditPurchaseInvoiceModal: React.FC<EditPurchaseInvoiceModalProps> = ({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { updatePurchaseInvoice, returnRecords, dailyClosings } = useStore();

  if (!isOpen || !invoice) return null;

  const [items, setItems] = useState<PurchaseItem[]>(invoice.items || []);
  const [paidAmount, setPaidAmount] = useState<string>(String(invoice.paidAmount));
  const [editReason, setEditReason] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isClosedShift = dailyClosings.some(
    (c) => c.status === 'closed' && new Date(invoice.date) <= new Date(c.closedAt)
  );

  const invReturns = returnRecords.filter(
    (r) => r.originalInvoiceId === invoice.id && r.type === 'purchase_return'
  );

  const subtotal = items.reduce((s, it) => s + it.unitCost * it.quantity, 0);
  const total = Math.max(0, subtotal - (invoice.discount || 0));
  const numPaid = parseFloat(paidAmount) || 0;
  const remainingDue = Math.max(0, total - numPaid);

  const handleUpdateItem = (index: number, field: 'quantity' | 'unitCost', val: number) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        const next = { ...it, [field]: val };
        next.total = next.quantity * next.unitCost;
        return next;
      })
    );
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      setErrorText('لا يمكن إفراغ جميع أصناف فاتورة الشراء');
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (!editReason.trim()) {
      setErrorText('سبب التعديل إلزامي لأغراض التدقيق المحاسبي');
      return;
    }

    setIsSubmitting(true);
    const result = updatePurchaseInvoice(
      invoice.id,
      {
        items,
        total,
        paidAmount: numPaid,
        remainingDue,
      },
      editReason.trim()
    );

    setIsSubmitting(false);
    if (result.success) {
      onSuccess(`تم تعديل فاتورة الشراء ${invoice.invoiceNumber} بنجاح`);
      onClose();
    } else {
      setErrorText(result.error || 'فشل تعديل الفاتورة');
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right">
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                تعديل فاتورة مشتريات {invoice.invoiceNumber}
              </h3>
              <p className="text-[11px] text-slate-400">المورد: {invoice.supplierName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isClosedShift && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center gap-2 text-xs text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              <strong>تنبيه رقابي:</strong> الفاتورة تابعة ليومية سابقة مغلقة، سيتم تسجيل التعديل وفروق الحسابات في سجل التدقيق.
            </span>
          </div>
        )}

        {errorText && (
          <div className="mx-4 mt-3 p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 block">أصناف الفاتورة والتكلفة:</label>
            <div className="overflow-x-auto border border-slate-800 rounded-2xl">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3 w-24">الكمية</th>
                    <th className="py-2.5 px-3 w-28">سعر الشراء</th>
                    <th className="py-2.5 px-3">الإجمالي</th>
                    <th className="py-2.5 px-3 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-bold text-white">{it.productName}</td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) => handleUpdateItem(idx, 'quantity', parseInt(e.target.value) || 1)}
                          className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono focus:outline-hidden"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={0}
                          value={it.unitCost}
                          onChange={(e) => handleUpdateItem(idx, 'unitCost', parseFloat(e.target.value) || 0)}
                          className="w-24 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-emerald-300 font-mono font-bold focus:outline-hidden"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                        {it.total.toLocaleString()} ج.م
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-rose-400 hover:text-rose-300 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/60 p-3.5 rounded-2xl border border-slate-800 text-xs">
            <div>
              <span className="text-slate-400 block mb-1">الإجمالي الجديد:</span>
              <span className="text-sm font-black text-white font-mono">{total.toLocaleString()} ج.م</span>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">المدفوع للمورد:</label>
              <input
                type="number"
                min={0}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold text-emerald-400 focus:outline-hidden"
              />
            </div>
            <div>
              <span className="text-slate-400 block mb-1">المستحق للمورد (علينا):</span>
              <span className="text-sm font-black text-rose-400 font-mono">
                {remainingDue.toLocaleString()} ج.م
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              سبب التعديل المحاسبي *:
            </label>
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="مثال: خصم إضافي من المورد / تصحيح كميات مستلمة"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-teal-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'جارٍ الحفظ...' : 'حفظ تعديل المشتريات'}</span>
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};


/* ----------------------------------------------------
   4. Modal: مرتجع مشتريات للمورد (Process Purchase Return)
---------------------------------------------------- */
interface ProcessPurchaseReturnModalProps {
  invoice: PurchaseInvoice | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const ProcessPurchaseReturnModal: React.FC<ProcessPurchaseReturnModalProps> = ({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { processPurchaseReturn, returnRecords, accounts } = useStore();

  if (!isOpen || !invoice) return null;

  const existingReturns = returnRecords.filter((r) => r.originalInvoiceId === invoice.id);

  const [returnItems, setReturnItems] = useState<{
    productId: string;
    productName: string;
    unitCost: number;
    returnable: number;
    qtyToReturn: number;
  }[]>(
    invoice.items.map((it) => {
      const alreadyReturned = existingReturns
        .flatMap((r) => r.items)
        .filter((i) => i.productId === it.productId)
        .reduce((sum, i) => sum + i.quantity, 0);

      const returnable = Math.max(0, it.quantity - alreadyReturned);
      return {
        productId: it.productId,
        productName: it.productName,
        unitCost: it.unitCost,
        returnable,
        qtyToReturn: 0,
      };
    })
  );

  const [refundMethod, setRefundMethod] = useState<'cash_refund' | 'debt_reduction' | 'wallet'>('cash_refund');
  const [refundAccountId, setRefundAccountId] = useState<string>(invoice.paymentAccountId || 'acc_cash');
  const [reason, setReason] = useState<string>('إرجاع بضاعة تالفة أو فائضة للمورد');
  const [errorText, setErrorText] = useState<string | null>(null);

  const totalRefund = returnItems.reduce((s, it) => s + it.qtyToReturn * it.unitCost, 0);
  const totalReturnQuantity = returnItems.reduce((s, it) => s + it.qtyToReturn, 0);

  const handleUpdateItemQty = (index: number, val: number) => {
    setReturnItems((prev) =>
      prev.map((it, i) => (i === index ? { ...it, qtyToReturn: val } : it))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (totalReturnQuantity <= 0) {
      setErrorText('يرجى تحديد كمية صنف واحد على الأقل للإرجاع للمورد');
      return;
    }

    const itemsToProcess = returnItems
      .filter((it) => it.qtyToReturn > 0)
      .map((it) => ({
        productId: it.productId,
        quantity: it.qtyToReturn,
      }));

    const result = processPurchaseReturn({
      invoiceId: invoice.id,
      items: itemsToProcess,
      refundMethod,
      refundAccountId,
      reason,
    });

    if (result.success) {
      onSuccess(`تم إرجاع البضاعة للمورد بقيمة ${totalRefund} ج.م بنجاح`);
      onClose();
    } else {
      setErrorText(result.error || 'فشل إرجاع المشتريات');
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right">
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                مرتجع مشتريات للمورد (كامل أو جزئي بدون حد أقصى للأيام)
              </h3>
              <p className="text-[11px] text-slate-400">
                الفاتورة: {invoice.invoiceNumber} | المورد: {invoice.supplierName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorText && (
          <div className="mx-4 mt-3 p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 block">الأصناف المراد إرجاعها للمورد:</label>
            <div className="overflow-x-auto border border-slate-800 rounded-2xl">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3">الكمية المؤهلة</th>
                    <th className="py-2.5 px-3 w-24">الكمية المرتجعة</th>
                    <th className="py-2.5 px-3">سعر الشراء</th>
                    <th className="py-2.5 px-3">القيمة المستردة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {returnItems.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-bold text-white">{it.productName}</td>
                      <td className="py-2.5 px-3 font-mono text-teal-400 font-bold">{it.returnable}</td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={0}
                          max={it.returnable}
                          value={it.qtyToReturn}
                          onChange={(e) =>
                            handleUpdateItemQty(
                              idx,
                              Math.min(it.returnable, Math.max(0, parseInt(e.target.value) || 0))
                            )
                          }
                          className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-rose-300 font-mono font-bold focus:outline-hidden"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300">{it.unitCost} ج.م</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-white">
                        {(it.qtyToReturn * it.unitCost).toLocaleString()} ج.م
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between font-bold text-white border-b border-slate-800 pb-2">
              <span>إجمالي قيمة المرتجع من المورد:</span>
              <span className="text-base text-rose-400 font-mono">{totalRefund.toLocaleString()} ج.م</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">طريقة التسوية المالية:</label>
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                >
                  <option value="debt_reduction">تخفيض مستحقات المورد (المتبقي علينا)</option>
                  <option value="cash_refund">استرداد نقدي من المورد للخزنة</option>
                  <option value="wallet">إيداع في المحفظة</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">الحساب المالي المستلم فيه:</label>
                <select
                  value={refundAccountId}
                  onChange={(e) => setRefundAccountId(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">سبب إرجاع البضاعة للمورد:</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={totalReturnQuantity <= 0}
              className="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>تأكيد مرتجع المورد</span>
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};
