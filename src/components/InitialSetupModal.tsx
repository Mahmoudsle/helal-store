import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { ProductCategory, DEFAULT_PRODUCT_CATEGORIES } from '../types';
import {
  findCashAccount,
  findVodafoneAccount,
  findInstapayAccount,
  findFawryMainAccount,
} from '../utils/accounts';
import {
  Sparkles,
  Landmark,
  Wallet,
  Zap,
  Phone,
  CheckCircle2,
  ShieldCheck,
  X,
  Boxes,
  Plus,
  Trash2,
  Tag,
} from 'lucide-react';

interface InitialSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NewProductRow {
  name: string;
  category: ProductCategory;
  purchaseCost: number;
  sellingPrice: number;
  stockQuantity: number;
  barcode?: string;
}

export const InitialSetupModal: React.FC<InitialSetupModalProps> = ({ isOpen, onClose }) => {
  const { saveInitialSetup, shopSettings, accounts, categories } = useStore();
  const effectiveCategories = categories && categories.length > 0 ? categories : DEFAULT_PRODUCT_CATEGORIES;

  const cashAcc = findCashAccount(accounts);
  const vodaAcc = findVodafoneAccount(accounts);
  const instapayAcc = findInstapayAccount(accounts);
  const fawryAcc = findFawryMainAccount(accounts);

  const [cashBalance, setCashBalance] = useState(cashAcc?.balance ? String(cashAcc.balance) : '0');
  const [vodaBalance, setVodaBalance] = useState(vodaAcc?.balance ? String(vodaAcc.balance) : '0');
  const [vodaNumber, setVodaNumber] = useState(vodaAcc?.accountNumber || '');
  const [instapayBalance, setInstapayBalance] = useState(instapayAcc?.balance ? String(instapayAcc.balance) : '0');
  const [instapayAddress, setInstapayAddress] = useState(instapayAcc?.accountNumber || '');
  const [fawryBalance, setFawryBalance] = useState(fawryAcc?.balance ? String(fawryAcc.balance) : '0');
  const [shopPhone, setShopPhone] = useState(shopSettings?.shopPhone || '01012345678');
  const [shopAddress, setShopAddress] = useState(shopSettings?.shopAddress || 'محل الهلال ستور للموبايل والإكسسوارات والصيانة');

  // Initial products list for stock entry
  const [productsList, setProductsList] = useState<NewProductRow[]>([]);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<ProductCategory>(
    effectiveCategories[0]?.code || 'accessories'
  );
  const [newProdCost, setNewProdCost] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdQty, setNewProdQty] = useState('1');
  const [newProdBarcode, setNewProdBarcode] = useState('');

  if (!isOpen) return null;

  const handleAddProduct = () => {
    if (!newProdName.trim()) return;
    const cost = parseFloat(newProdCost) || 0;
    const price = parseFloat(newProdPrice) || 0;
    const qty = parseInt(newProdQty) || 1;

    setProductsList((prev) => [
      ...prev,
      {
        name: newProdName.trim(),
        category: newProdCategory,
        purchaseCost: cost,
        sellingPrice: price,
        stockQuantity: qty,
        barcode: newProdBarcode.trim() || undefined,
      },
    ]);

    // Reset input fields
    setNewProdName('');
    setNewProdCost('');
    setNewProdPrice('');
    setNewProdQty('1');
    setNewProdBarcode('');
  };

  const handleRemoveProduct = (index: number) => {
    setProductsList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveInitialSetup({
      cash: parseFloat(cashBalance) || 0,
      voda: parseFloat(vodaBalance) || 0,
      vodaNumber,
      instapay: parseFloat(instapayBalance) || 0,
      instapayAddress,
      fawry: parseFloat(fawryBalance) || 0,
      shopPhone,
      shopAddress,
      initialProducts: productsList,
    });
    onClose();
  };

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl sm:rounded-3xl w-full max-w-3xl p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 text-right shadow-2xl animate-fade-in max-h-[92vh] overflow-y-auto min-w-0">
      {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-2xl shadow-lg shadow-emerald-500/10">
              🌙
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black text-white flex items-center gap-2">
                تهيئة وإعداد الهلال ستور لأول مرة
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                أهلاً بك يا أستاذ محمود هلال • أدخل الأرصدة الحقيقية وبضاعة المخزون لبدء نشاط محلك بدقة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-xs transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800 flex items-start gap-3 text-xs text-slate-300">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            تم مسح جميع البيانات الوهمية وتصفير الحسابات بالكامل. يمكنك الآن تسجيل السيولة الحقيقية المتوفرة في الدرج والمحافظ وإضافة بضاعة أول المدة بالمخزون بنفسك، لتكون هي رصيدك الافتتاحي في اليومية وقائمة الأرباح.
          </div>
        </div>

        {/* Setup Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 1. Liquidity Accounts */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
              <Landmark className="w-4 h-4" />
              1. الأرصدة الافتتاحية الحالية في المحل:
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Cash Drawer */}
              <div className="p-3.5 bg-slate-950/60 rounded-2xl border border-slate-800 space-y-1.5">
                <label className="block text-xs font-bold text-white">
                  النقدية الحاضرة بالدرج (الكاش):
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={cashBalance}
                    onChange={(e) => setCashBalance(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-emerald-400 font-mono focus:outline-hidden focus:border-emerald-500"
                    placeholder="0"
                    required
                  />
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">ج.م</span>
                </div>
                <span className="text-[11px] text-slate-500 block">عد النقدية الموجودة في درج الكاش حالياً</span>
              </div>

              {/* Vodafone Cash */}
              <div className="p-3.5 bg-slate-950/60 rounded-2xl border border-slate-800 space-y-1.5">
                <label className="block text-xs font-bold text-white">
                  رصيد محفظة فودافون كاش:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={vodaBalance}
                    onChange={(e) => setVodaBalance(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-red-400 font-mono focus:outline-hidden focus:border-red-500"
                    placeholder="0"
                    required
                  />
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">ج.م</span>
                </div>
                <input
                  type="text"
                  value={vodaNumber}
                  onChange={(e) => setVodaNumber(e.target.value)}
                  placeholder="رقم المحفظة (مثال: 010XXXXXXXX)"
                  className="w-full bg-slate-850 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-slate-300 font-mono focus:outline-hidden"
                />
              </div>

              {/* InstaPay */}
              <div className="p-3.5 bg-slate-950/60 rounded-2xl border border-slate-800 space-y-1.5">
                <label className="block text-xs font-bold text-white">
                  رصيد إنستاباي / البنك:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={instapayBalance}
                    onChange={(e) => setInstapayBalance(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-purple-400 font-mono focus:outline-hidden focus:border-purple-500"
                    placeholder="0"
                    required
                  />
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">ج.م</span>
                </div>
                <input
                  type="text"
                  value={instapayAddress}
                  onChange={(e) => setInstapayAddress(e.target.value)}
                  placeholder="عنوان IPA أو رقم الحساب البنكي"
                  className="w-full bg-slate-850 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-slate-300 font-mono focus:outline-hidden"
                />
              </div>

              {/* Fawry Balance */}
              <div className="p-3.5 bg-slate-950/60 rounded-2xl border border-slate-800 space-y-1.5">
                <label className="block text-xs font-bold text-white">
                  رصيد ماكينة فوري التشغيلي:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={fawryBalance}
                    onChange={(e) => setFawryBalance(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400 font-mono focus:outline-hidden focus:border-amber-500"
                    placeholder="0"
                    required
                  />
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">ج.م</span>
                </div>
                <span className="text-[11px] text-slate-500 block">رصيد الشحن المتاح في ماكينة فوري</span>
              </div>
            </div>
          </div>

          {/* 2. Initial Stock / Products Entry */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-teal-400 flex items-center gap-1.5 uppercase tracking-wider">
                <Boxes className="w-4 h-4" />
                2. إدخال بضاعة المخزون الافتتاحي (اختياري - يمكنك إضافتها لاحقاً أيضاً):
              </h3>
              <span className="text-[11px] text-slate-400">
                الأصناف المضافة: ({productsList.length})
              </span>
            </div>

            {/* Quick Add Product Row */}
            <div className="p-3.5 bg-slate-950/60 rounded-2xl border border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                <div className="md:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">اسم الصنف:</label>
                  <input
                    type="text"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="مثال: شاحن أصلي 25 واط / جراب سيليكون / شاشة A15"
                    className="w-full bg-slate-850 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الفئة:</label>
                  <select
                    value={newProdCategory}
                    onChange={(e) => setNewProdCategory(e.target.value as ProductCategory)}
                    className="w-full bg-slate-850 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden"
                  >
                    {effectiveCategories.map((cat) => (
                      <option key={cat.id} value={cat.code}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">سعر التكلفة (ج.م):</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newProdCost}
                    onChange={(e) => setNewProdCost(e.target.value)}
                    placeholder="0"
                    className="w-full bg-slate-850 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-emerald-400 font-mono focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">سعر البيع (ج.م):</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="0"
                    className="w-full bg-slate-850 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-teal-400 font-mono focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الكمية المتوفرة:</label>
                  <input
                    type="number"
                    min="1"
                    value={newProdQty}
                    onChange={(e) => setNewProdQty(e.target.value)}
                    placeholder="1"
                    className="w-full bg-slate-850 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <input
                  type="text"
                  value={newProdBarcode}
                  onChange={(e) => setNewProdBarcode(e.target.value)}
                  placeholder="باركود الصنف (اختياري)"
                  className="bg-slate-850 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-300 font-mono w-48 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleAddProduct}
                  disabled={!newProdName.trim()}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة للقائمة</span>
                </button>
              </div>
            </div>

            {/* Added Products Table */}
            {productsList.length > 0 && (
              <div className="border border-slate-800 rounded-xl overflow-hidden max-h-48 overflow-y-auto overflow-x-auto w-full min-w-0">
                <table className="w-full min-w-[360px] text-right text-xs">
                  <thead className="bg-slate-850 text-slate-400">
                    <tr>
                      <th className="py-2 px-3">الصنف</th>
                      <th className="py-2 px-2 text-center">الكمية</th>
                      <th className="py-2 px-2 text-center">التكلفة</th>
                      <th className="py-2 px-2 text-center">البيع</th>
                      <th className="py-2 px-2 text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200">
                    {productsList.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-850/50">
                        <td className="py-2 px-3 font-semibold">{p.name}</td>
                        <td className="py-2 px-2 text-center font-mono">{p.stockQuantity}</td>
                        <td className="py-2 px-2 text-center font-mono text-emerald-400">
                          {p.purchaseCost} ج.م
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-teal-400">
                          {p.sellingPrice} ج.م
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveProduct(idx)}
                            className="text-red-400 hover:text-red-300 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 3. Shop Info for Receipts */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <h3 className="text-xs font-bold text-amber-400 flex items-center gap-1.5 uppercase tracking-wider">
              <Phone className="w-4 h-4" />
              3. بيانات المحل التي تظهر على الفواتير والإيصالات:
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">أرقام هواتف المحل للفاتورة:</label>
                <input
                  type="text"
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-amber-500"
                  placeholder="010XXXXXXXX • 011XXXXXXXX"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">عنوان المحل للفاتورة:</label>
                <input
                  type="text"
                  value={shopAddress}
                  onChange={(e) => setShopAddress(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
                  placeholder="شارع المحل الرئيسي"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
              🔒 <strong>تأكيد الخصوصية التامة:</strong> اسم مالك المشروع (محمود هلال) لن يظهر على أي فاتورة بيع أو إيصال استلام صيانة للعملاء، فقط اسم المحل (الهلال ستور) وهواتفه وعنوانه.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
            >
              البدء بأرصدة صفرية وتعديلها لاحقاً
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white rounded-xl shadow-lg shadow-emerald-600/20 transition flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>حفظ الأرصدة والمخزون وبدء التشغيل</span>
            </button>
          </div>
        </form>
      </div>
  );
};
