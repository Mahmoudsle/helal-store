import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { ModalPortal } from './ModalPortal';
import {
  ArrowRightLeft,
  X,
  CheckCircle2,
  AlertTriangle,
  Zap,
  CreditCard,
  Wallet,
  Landmark,
  ArrowRight,
  TrendingDown,
} from 'lucide-react';

interface FastBalanceTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TransferPreset = 'wallet_to_yellow' | 'yellow_to_fawry' | 'yellow_to_cash' | 'chained_wallet_to_yellow_to_fawry' | 'chained_wallet_to_yellow_to_cash';

export const FastBalanceTransferModal: React.FC<FastBalanceTransferModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { accounts, executeTransfer } = useStore();

  const [preset, setPreset] = useState<TransferPreset>('wallet_to_yellow');
  const [selectedWalletId, setSelectedWalletId] = useState<string>(() => {
    const firstW = accounts.find((a) => !a.isArchived && a.type !== 'cash' && !a.id.startsWith('acc_fawry') && a.id !== 'acc_yellow_card');
    return firstW ? firstW.id : 'acc_voda_cash';
  });
  const [amount, setAmount] = useState<string>('');
  const [fee, setFee] = useState<string>('0');
  const [notes, setNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // Key Accounts
  const yellowCardAcc = accounts.find((a) => a.id === 'acc_yellow_card');
  const fawryMainAcc = accounts.find((a) => a.id === 'acc_fawry_main');
  const cashAcc = accounts.find((a) => a.id === 'acc_cash');
  const sourceWalletAcc = accounts.find((a) => a.id === selectedWalletId);

  const walletAccounts = accounts.filter(
    (a) => !a.isArchived && a.type !== 'cash' && !a.id.startsWith('acc_fawry') && a.id !== 'acc_yellow_card'
  );

  const transferAmount = parseFloat(amount) || 0;
  const transferFee = parseFloat(fee) || 0;

  // Calculate Previews
  let previewSourceText = '';
  let previewTargetText = '';
  let isChained = preset.startsWith('chained_');

  if (preset === 'wallet_to_yellow') {
    previewSourceText = `${sourceWalletAcc?.name || 'المحفظة'}: ${((sourceWalletAcc?.balance || 0) - (transferAmount + transferFee)).toLocaleString()} ج.م`;
    previewTargetText = `الكارت الأصفر: ${((yellowCardAcc?.balance || 0) + transferAmount).toLocaleString()} ج.م`;
  } else if (preset === 'yellow_to_fawry') {
    previewSourceText = `الكارت الأصفر: ${((yellowCardAcc?.balance || 0) - (transferAmount + transferFee)).toLocaleString()} ج.م`;
    previewTargetText = `فوري الرئيسي: ${((fawryMainAcc?.balance || 0) + transferAmount).toLocaleString()} ج.م`;
  } else if (preset === 'yellow_to_cash') {
    previewSourceText = `الكارت الأصفر: ${((yellowCardAcc?.balance || 0) - (transferAmount + transferFee)).toLocaleString()} ج.م`;
    previewTargetText = `الخزنة النقدية (الدرج): ${((cashAcc?.balance || 0) + transferAmount).toLocaleString()} ج.م`;
  } else if (preset === 'chained_wallet_to_yellow_to_fawry') {
    previewSourceText = `${sourceWalletAcc?.name || 'المحفظة'}: ${((sourceWalletAcc?.balance || 0) - (transferAmount + transferFee)).toLocaleString()} ج.م`;
    previewTargetText = `فوري الرئيسي: ${((fawryMainAcc?.balance || 0) + transferAmount).toLocaleString()} ج.م (عبر الكارت الأصفر)`;
  } else if (preset === 'chained_wallet_to_yellow_to_cash') {
    previewSourceText = `${sourceWalletAcc?.name || 'المحفظة'}: ${((sourceWalletAcc?.balance || 0) - (transferAmount + transferFee)).toLocaleString()} ج.م`;
    previewTargetText = `الخزنة النقدية: ${((cashAcc?.balance || 0) + transferAmount).toLocaleString()} ج.م (سحب ATM عبر الأصفر)`;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (transferAmount <= 0) {
      setErrorMsg('يرجى إدخال مبلغ صحيح للتحويل أكبر من 0');
      return;
    }

    if (preset === 'wallet_to_yellow') {
      if (!sourceWalletAcc || sourceWalletAcc.balance < transferAmount + transferFee) {
        setErrorMsg(`رصيد ${sourceWalletAcc?.name || 'المحفظة'} لا يكفي لتنفيذ التحويل (${sourceWalletAcc?.balance || 0} ج.م)`);
        return;
      }
      executeTransfer({
        fromAccountId: sourceWalletAcc.id,
        toAccountId: 'acc_yellow_card',
        amount: transferAmount,
        fee: transferFee,
        notes: notes || `نقل رصيد سريع من ${sourceWalletAcc.name} إلى الكارت الأصفر`,
      });
      setSuccessMsg(`تم نقل ${transferAmount.toLocaleString()} ج.م من ${sourceWalletAcc.name} إلى الكارت الأصفر بنجاح`);
    } else if (preset === 'yellow_to_fawry') {
      if (!yellowCardAcc || yellowCardAcc.balance < transferAmount + transferFee) {
        setErrorMsg(`رصيد الكارت الأصفر لا يكفي لتنفيذ التحويل (${yellowCardAcc?.balance || 0} ج.م)`);
        return;
      }
      executeTransfer({
        fromAccountId: 'acc_yellow_card',
        toAccountId: 'acc_fawry_main',
        amount: transferAmount,
        fee: transferFee,
        notes: notes || 'نقل رصيد سريع من الكارت الأصفر لشحن فوري الرئيسي',
      });
      setSuccessMsg(`تم شحن فوري الرئيسي بمبلغ ${transferAmount.toLocaleString()} ج.م من الكارت الأصفر بنجاح`);
    } else if (preset === 'yellow_to_cash') {
      if (!yellowCardAcc || yellowCardAcc.balance < transferAmount + transferFee) {
        setErrorMsg(`رصيد الكارت الأصفر لا يكفي (${yellowCardAcc?.balance || 0} ج.م)`);
        return;
      }
      executeTransfer({
        fromAccountId: 'acc_yellow_card',
        toAccountId: 'acc_cash',
        amount: transferAmount,
        fee: transferFee,
        notes: notes || 'إيداع نقدية بالدرج بعد سحب ATM من الكارت الأصفر',
      });
      setSuccessMsg(`تم توريد ${transferAmount.toLocaleString()} ج.م لخزنة الدرج من الكارت الأصفر بنجاح`);
    } else if (preset === 'chained_wallet_to_yellow_to_fawry') {
      if (!sourceWalletAcc || sourceWalletAcc.balance < transferAmount + transferFee) {
        setErrorMsg(`رصيد ${sourceWalletAcc?.name || 'المحفظة'} لا يكفي (${sourceWalletAcc?.balance || 0} ج.م)`);
        return;
      }
      // Stage 1: Wallet -> Yellow Card
      executeTransfer({
        fromAccountId: sourceWalletAcc.id,
        toAccountId: 'acc_yellow_card',
        amount: transferAmount,
        fee: transferFee,
        notes: `مرحلة 1: نقل ${transferAmount} ج.م من ${sourceWalletAcc.name} إلى الكارت الأصفر`,
      });
      // Stage 2: Yellow Card -> Fawry Main
      executeTransfer({
        fromAccountId: 'acc_yellow_card',
        toAccountId: 'acc_fawry_main',
        amount: transferAmount,
        fee: 0,
        notes: `مرحلة 2: شحن فوري الرئيسي من الكارت الأصفر`,
      });
      setSuccessMsg(`تم تنفيذ التحويل المركب بنجاح: من ${sourceWalletAcc.name} ← الكارت الأصفر ← فوري الرئيسي`);
    } else if (preset === 'chained_wallet_to_yellow_to_cash') {
      if (!sourceWalletAcc || sourceWalletAcc.balance < transferAmount + transferFee) {
        setErrorMsg(`رصيد ${sourceWalletAcc?.name || 'المحفظة'} لا يكفي (${sourceWalletAcc?.balance || 0} ج.م)`);
        return;
      }
      // Stage 1: Wallet -> Yellow Card
      executeTransfer({
        fromAccountId: sourceWalletAcc.id,
        toAccountId: 'acc_yellow_card',
        amount: transferAmount,
        fee: transferFee,
        notes: `مرحلة 1: تحويل من ${sourceWalletAcc.name} للكارت الأصفر لسحب كاش`,
      });
      // Stage 2: Yellow Card -> Cash Vault
      executeTransfer({
        fromAccountId: 'acc_yellow_card',
        toAccountId: 'acc_cash',
        amount: transferAmount,
        fee: 0,
        notes: `مرحلة 2: توريد كاش من سحب الكارت الأصفر للخزنة`,
      });
      setSuccessMsg(`تم تنفيذ التحويل المركب وسحب الـ ATM بنجاح إلى خزنة الدرج`);
    }

    setAmount('');
    setFee('0');
    setNotes('');
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} zIndexClass="z-[10006]">
      <div className="bg-slate-900 border border-slate-800 p-5 sm:p-6 rounded-3xl w-full max-w-lg space-y-4 text-right shadow-2xl text-xs animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/30">
              <Zap className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                <span>نظام نقل الرصيد السريع</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono">
                  تسوية فورية
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                محفظة ← كارت أصفر ← فوري / درج النقدية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notifications */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Preset Selector */}
        <div className="space-y-1.5">
          <label className="block text-[11px] text-slate-400 font-bold">اختر مسار التحويل السريع المعتاد:</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPreset('wallet_to_yellow')}
              className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-center justify-between ${
                preset === 'wallet_to_yellow'
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 font-bold'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>1. من أي محفظة ← الكارت الأصفر</span>
              <CreditCard className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setPreset('yellow_to_fawry')}
              className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-center justify-between ${
                preset === 'yellow_to_fawry'
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 font-bold'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>2. من الكارت الأصفر ← فوري الرئيسي</span>
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setPreset('yellow_to_cash')}
              className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-center justify-between ${
                preset === 'yellow_to_cash'
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 font-bold'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>3. الكارت الأصفر ← سحب كاش بالدرج</span>
              <Landmark className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setPreset('chained_wallet_to_yellow_to_fawry')}
              className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-center justify-between ${
                preset === 'chained_wallet_to_yellow_to_fawry'
                  ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-300 font-bold'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>⚡ مسار مركب: محفظة ← أصفر ← فوري</span>
              <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          {/* If preset involves source wallet */}
          {(preset === 'wallet_to_yellow' || preset.startsWith('chained_')) && (
            <div>
              <label className="block text-[11px] text-slate-400 mb-1 font-semibold">
                المحفظة المصدر المحول منها:
              </label>
              <select
                value={selectedWalletId}
                onChange={(e) => setSelectedWalletId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white outline-none focus:border-amber-500"
              >
                {walletAccounts.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} (الرصيد المتوفر: {w.balance.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Amount and Fee */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1 font-semibold">
                المبلغ المراد نقله (ج.م) *:
              </label>
              <input
                type="number"
                step="any"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="مثال: 3000"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-amber-300 font-mono font-black text-sm outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1 font-semibold">
                رسوم التحويل البنكية / ATM (اختياري):
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                placeholder="0"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-rose-300 font-mono font-bold text-sm outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">ملاحظات التحويل (اختياري):</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="تسوية تحويل رصيد يومي"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white outline-none focus:border-amber-500"
            />
          </div>

          {/* Balance Preview Card */}
          {transferAmount > 0 && (
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5">
              <span className="text-[10px] text-slate-500 block font-bold">معاينة تأثير العملية قبل التأكيد:</span>
              <div className="flex items-center justify-between text-xs">
                <span className="text-rose-300">خصم من {previewSourceText}</span>
                <span className="text-emerald-300">إضافة إلى {previewTargetText}</span>
              </div>
              <span className="text-[10px] text-slate-500 block">
                💡 التحويل الداخلي لا يسجل إيراداً ولا مصروفاً تشغيلياً على المحل، ويحافظ على سلامة التدفق النقدي.
              </span>
            </div>
          )}

          {/* Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>تنفيذ التحويل الآن بأمان</span>
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};
