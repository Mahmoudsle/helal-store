import React from 'react';
import { SaleInvoice, MaintenanceOrder } from '../types';
import { Printer, X, MessageSquare } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface PrintReceiptModalProps {
  saleInvoice?: SaleInvoice | null;
  invoice?: SaleInvoice | null;
  maintenanceOrder?: MaintenanceOrder | null;
  order?: MaintenanceOrder | null;
  onClose: () => void;
}

export const PrintReceiptModal: React.FC<PrintReceiptModalProps> = ({
  saleInvoice: propSaleInvoice,
  invoice,
  maintenanceOrder: propMaintenanceOrder,
  order,
  onClose,
}) => {
  const saleInvoice = propSaleInvoice || invoice;
  const maintenanceOrder = propMaintenanceOrder || order;
  const { shopSettings } = useStore();
  if (!saleInvoice && !maintenanceOrder) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleSendWhatsApp = () => {
    let phone = '';
    let msg = '';

    if (saleInvoice) {
      phone = saleInvoice.customerPhone || '';
      const itemsList = saleInvoice.items.map((i) => `• ${i.productName} (عدد: ${i.quantity}) = ${i.total} ج.م`).join('\n');
      msg = `*فاتورة مبيعات - الهلال ستور 🌙*\n` +
        `رقم الفاتورة: ${saleInvoice.invoiceNumber}\n` +
        `التاريخ: ${new Date(saleInvoice.date).toLocaleDateString('ar-EG')}\n` +
        `العميل: ${saleInvoice.customerName || 'عميل نقدي'}\n\n` +
        `*الأصناف:*\n${itemsList}\n\n` +
        `الإجمالي: ${saleInvoice.total} ج.م\n` +
        `المسدد: ${saleInvoice.paidAmount} ج.م\n` +
        (saleInvoice.remainingDebt > 0 ? `المتبقي آجل: ${saleInvoice.remainingDebt} ج.م\n` : `حالة السداد: خالص بالكامل ✅\n`) +
        `\nشكراً لزيارتكم للهلال ستور! 📱✨`;
    } else if (maintenanceOrder) {
      phone = maintenanceOrder.customerPhone || '';
      msg = `*إذن استلام صيانة - الهلال ستور 🌙*\n` +
        `رقم الإذن: ${maintenanceOrder.orderNumber}\n` +
        `العميل: ${maintenanceOrder.customerName}\n` +
        `الجهاز: ${maintenanceOrder.deviceType || maintenanceOrder.model || 'جهاز صيانة'}\n` +
        `العطل: ${maintenanceOrder.reportedDefect || 'فحص وصيانة'}\n` +
        `حالة الاستلام: ${maintenanceOrder.deviceState === 'working' ? 'شغال' : 'فاصل باور'}\n` +
        `التكلفة المتوقعة: ${maintenanceOrder.finalPrice || maintenanceOrder.preliminaryPrice || 0} ج.م\n` +
        `المدفوع مقدماً: ${maintenanceOrder.paidAmount || 0} ج.م\n` +
        `المتبقي: ${maintenanceOrder.remainingAmount || 0} ج.م\n\n` +
        `سنقوم بإشعاركم فور الانتهاء من فحص وإصلاح الجهاز. شكراً لثقتكم! 🔧✨`;
    }

    if (!phone) {
      const inputPhone = window.prompt('يرجى إدخال رقم هاتف العميل (واتساب):', '01');
      if (!inputPhone) return;
      phone = inputPhone;
    }

    let cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '2' + cleanPhone;
    else if (!cleanPhone.startsWith('20') && cleanPhone.length === 10) cleanPhone = '20' + cleanPhone;

    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-4 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
      {/* Modal Controls */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Printer className="w-4 h-4 text-emerald-400" />
            <span>معاينة الإيصال الحراري (80mm)</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Area */}
        <div
          id="print-area"
          className="bg-white text-slate-950 p-5 rounded-xl border border-slate-300 font-sans text-xs space-y-3 leading-tight select-none shadow-inner"
        >
          {/* Header */}
          <div className="text-center border-b border-dashed border-slate-400 pb-3 space-y-1">
            <h2 className="text-base font-black">الهلال ستور</h2>
            <div className="text-[11px] font-semibold text-slate-700">EL HELAL STORE</div>
            <div className="text-[10px] text-slate-600">موبايلات • إكسسوارات • صيانة متقدمة • خدمات مالية</div>
            <div className="text-[10px] font-mono text-slate-600">
              هاتف: {shopSettings?.shopPhone || '01012345678'}
            </div>
            {shopSettings?.shopAddress && (
              <div className="text-[9px] text-slate-500">{shopSettings.shopAddress}</div>
            )}
          </div>

          {/* Sale Invoice Receipt */}
          {saleInvoice && (
            <>
              <div className="flex justify-between text-[11px] font-mono border-b border-dashed border-slate-300 pb-2">
                <span>فاتورة: {saleInvoice.invoiceNumber}</span>
                <span>{new Date(saleInvoice.date).toLocaleDateString('ar-EG')}</span>
              </div>

              <div className="text-[11px]">
                <span>العميل: {saleInvoice.customerName || 'عميل نقدي'}</span>
                <span className="block text-[10px] text-slate-600">
                  الكاشير: {(!saleInvoice.userName || saleInvoice.userName === 'محمود هلال') ? 'كاشير المحل' : saleInvoice.userName}
                </span>
              </div>

              {/* Items Table */}
              <table className="w-full text-right text-[11px] my-2">
                <thead>
                  <tr className="border-b border-slate-950 text-slate-800 font-bold">
                    <th className="pb-1">الصنف</th>
                    <th className="pb-1 text-center">الكمية</th>
                    <th className="pb-1 text-left">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {saleInvoice.items.map((item, idx) => (
                    <tr key={idx} className="py-1">
                      <td className="py-1">{item.productName}</td>
                      <td className="py-1 text-center font-mono">{item.quantity}</td>
                      <td className="py-1 text-left font-mono font-bold">{item.total} ج.م</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals */}
              <div className="border-t border-slate-950 pt-2 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>إجمالي الأصناف:</span>
                  <span className="font-mono">{saleInvoice.subtotal} ج.م</span>
                </div>
                {saleInvoice.discount > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>الخصم الممنوح:</span>
                    <span className="font-mono">-{saleInvoice.discount} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black border-t border-dashed border-slate-400 pt-1">
                  <span>الصافي المطلوب:</span>
                  <span className="font-mono">{saleInvoice.total} ج.م</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 pt-0.5">
                  <span>طريقة الدفع:</span>
                  <span className="font-bold">
                    {saleInvoice.paymentMethod === 'cash'
                      ? 'نقدي (كاش)'
                      : saleInvoice.paymentMethod === 'vodafone_cash'
                      ? 'فودافون كاش'
                      : saleInvoice.paymentMethod === 'instapay'
                      ? 'إنستاباي'
                      : 'آجل / متبقي'}
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Maintenance Order Ticket */}
          {maintenanceOrder && (
            <>
              <div className="flex justify-between text-[11px] font-mono border-b border-dashed border-slate-300 pb-2">
                <span className="font-bold">أمر صيانة: {maintenanceOrder.orderNumber}</span>
                <span>{new Date(maintenanceOrder.intakeDate).toLocaleDateString('ar-EG')}</span>
              </div>

              <div className="text-[11px] space-y-0.5">
                <div>العميل: <strong className="font-bold">{maintenanceOrder.customerName}</strong> ({maintenanceOrder.customerPhone})</div>
                <div>الجهاز: <strong className="font-bold">{maintenanceOrder.brand} {maintenanceOrder.model}</strong> ({maintenanceOrder.color})</div>
                {maintenanceOrder.imeiOrSerial && (
                  <div className="font-mono text-[10px]">IMEI: {maintenanceOrder.imeiOrSerial}</div>
                )}
              </div>

              <div className="p-2 bg-slate-100 rounded text-[11px] space-y-1">
                <div><strong>العطل المذكور:</strong> {maintenanceOrder.reportedDefect}</div>
                <div><strong>الحالة الخارجية:</strong> {maintenanceOrder.externalCondition}</div>
                <div>
                  <strong>الملحقات:</strong>{' '}
                  {maintenanceOrder.accessoriesReceived?.length > 0
                    ? maintenanceOrder.accessoriesReceived.join('، ')
                    : 'بدون ملحقات'}
                </div>
              </div>

              <div className="border-t border-slate-950 pt-2 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>السعر التقديري:</span>
                  <span className="font-mono">{maintenanceOrder.preliminaryPrice} ج.م</span>
                </div>
                <div className="flex justify-between">
                  <span>المقدم المدفوع:</span>
                  <span className="font-mono font-bold text-emerald-700">{maintenanceOrder.paidAmount} ج.م</span>
                </div>
                <div className="flex justify-between text-xs font-black border-t border-dashed border-slate-400 pt-1">
                  <span>المتبقي عند الاستلام:</span>
                  <span className="font-mono">{maintenanceOrder.remainingAmount} ج.م</span>
                </div>
                <div className="text-[10px] text-slate-600 mt-1">
                  موعد التسليم المتوقع: {maintenanceOrder.expectedDeliveryDate || 'خلال 24 ساعة'}
                </div>
              </div>
            </>
          )}

          {/* Policy & Footer */}
          <div className="text-center border-t border-dashed border-slate-400 pt-2 text-[10px] text-slate-600 space-y-0.5">
            <div>شكراً لتعاملكم مع الهلال ستور! 🌙</div>
            <div>البضاعة المباعة ترد وتستبدل خلال 14 يوماً بالفاتورة وبحالتها الأصلية.</div>
            <div className="text-[9px] text-slate-500">نظام إدارة ومحاسبة سحابي متكامل</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
          >
            إغلاق
          </button>
          <button
            type="button"
            onClick={handleSendWhatsApp}
            className="flex-1 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-lg transition flex items-center justify-center gap-1.5 cursor-pointer"
            title="إرسال الفاتورة / الإيصال مباشرة عبر واتساب"
          >
            <MessageSquare className="w-4 h-4" />
            <span>إرسال واتساب</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الإيصال</span>
          </button>
        </div>
      </div>
  );
};
