import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Account, AccountType } from '../types';
import {
  Landmark,
  Wallet,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  Search,
  CheckCircle2,
  Lock,
  Trash2,
  AlertTriangle,
  Pencil,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export const AccountsView: React.FC = () => {
  const { accounts, transactions, addAccount, updateAccount, deleteAccount } = useStore();

  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || 'acc_cash');
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);

  // Edit Account Form State (Renaming without affecting balance)
  const [accountToEdit, setAccountToEdit] = useState<Account | null>(null);
  const [editName, setEditName] = useState('');
  const [editAccountNumber, setEditAccountNumber] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editColor, setEditColor] = useState('#10b981');

  // New Account Form
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('vodafone_cash');
  const [initialBalance, setInitialBalance] = useState('0');
  const [accountNumber, setAccountNumber] = useState('');
  const [isPersonal, setIsPersonal] = useState(false);
  const [allowNegativeBalance, setAllowNegativeBalance] = useState(false);
  const [notes, setNotes] = useState('');

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || accounts[0];

  // Transactions for selected account
  const accountTransactions = transactions.filter(
    (t) => t.accountId === selectedAccountId || t.toAccountId === selectedAccountId
  );

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const getColorForType = (accType: AccountType): string => {
    switch (accType) {
      case 'cash': return '#10b981';
      case 'vodafone_cash': return '#ef4444';
      case 'instapay': return '#8b5cf6';
      case 'bank': return '#3b82f6';
      case 'fawry': return '#f59e0b';
      default: return '#06b6d4';
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    addAccount({
      name: name.trim(),
      type,
      initialBalance: parseFloat(initialBalance) || 0,
      accountNumber: accountNumber.trim(),
      isPersonal,
      allowNegativeBalance,
      notes: notes.trim(),
      color: getColorForType(type),
    });

    showToast('تمت إضافة المحفظة / الحساب الجديد بنجاح');
    setShowAddAccountModal(false);
    setName('');
    setInitialBalance('0');
    setAccountNumber('');
    setIsPersonal(false);
    setAllowNegativeBalance(false);
    setNotes('');
  };

  const handleOpenEdit = (acc: Account) => {
    setAccountToEdit(acc);
    setEditName(acc.name);
    setEditAccountNumber(acc.accountNumber || '');
    setEditNotes(acc.notes || '');
    setEditColor(acc.color || '#10b981');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountToEdit || !editName.trim()) return;

    // Preserves balances and transaction records completely
    updateAccount(accountToEdit.id, {
      name: editName.trim(),
      accountNumber: editAccountNumber.trim() || undefined,
      notes: editNotes.trim() || undefined,
      color: editColor,
    });

    showToast(`تم تحديث اسم المحفظة إلى «${editName.trim()}» بنجاح دون أي مساس بالرصيد الحالي (${accountToEdit.balance.toLocaleString()} ج.م)`);
    setAccountToEdit(null);
  };

  const handleDeleteAccount = (acc: Account) => {
    if (acc.id === 'acc_cash') {
      showToast('لا يمكن حذف خزنة المحل النقدية الأساسية (حساب ثابت دائم)', 'error');
      return;
    }
    const hasTransactions = transactions.some((t) => t.accountId === acc.id || t.toAccountId === acc.id);
    const success = deleteAccount(acc.id);
    if (success) {
      if (hasTransactions || acc.balance !== 0) {
        showToast(`تمت أرشفة الحساب «${acc.name}» للحفاظ على العمليات السابقة والأرصدة`);
      } else {
        showToast(`تم حذف المحفظة: ${acc.name} بنجاح`);
      }
      setSelectedAccountId('acc_cash');
      setAccountToDelete(null);
    }
  };

  const totalLiquidity = accounts.reduce((sum, a) => sum + a.balance, 0);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between animate-fade-in ${
            toastMsg.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMsg.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toastMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-transparent flex items-center justify-center">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800 dark:text-white">إدارة الخزنة والحسابات المالية</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              الخزنة النقدية • فودافون كاش • إنستاباي • ماكينة فوري • كشف حساب تفصيلي لكل خزنة
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddAccountModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-md shadow-emerald-600/20 active:scale-95 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة محفظة أو حساب جديد</span>
        </button>
      </div>

      {/* Account Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {accounts.map((acc) => {
          const isSelected = acc.id === selectedAccountId;
          return (
            <div
              key={acc.id}
              onClick={() => setSelectedAccountId(acc.id)}
              className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between text-right shadow-xs ${
                isSelected
                  ? 'bg-slate-50 dark:bg-slate-800/90 border-emerald-500 shadow-sm ring-2 ring-emerald-500/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: acc.color || '#10b981' }}
                  />
                  <span className="text-[10px] text-slate-500 font-mono">
                    {acc.accountNumber || (acc.id === 'acc_cash' ? 'رئيسي' : '')}
                  </span>
                </div>
                <h3 className="font-bold text-xs text-slate-800 dark:text-white line-clamp-1">{acc.name}</h3>
                {acc.isPersonal && (
                  <span className="text-[10px] bg-cyan-50 text-cyan-800 border border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-400 px-1.5 py-0.5 rounded inline-block mt-1 font-bold">
                    محفظة شخصية
                  </span>
                )}
                {acc.allowNegativeBalance && (
                  <span className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 px-1.5 py-0.5 rounded inline-block mt-1 mr-1 font-bold">
                    سالب مسموح
                  </span>
                )}
                {acc.id === 'acc_cash' && (
                  <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 px-1.5 py-0.5 rounded inline-block mt-1 font-bold">
                    ثابت
                  </span>
                )}
                {acc.isArchived && (
                  <span className="text-[10px] bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 px-1.5 py-0.5 rounded inline-block mt-1 mr-1">
                    مؤرشف
                  </span>
                )}
              </div>

              <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الرصيد الفعلي:</span>
                <span className="text-base font-black text-emerald-700 dark:text-emerald-400 font-mono">
                  {acc.balance.toLocaleString()} ج.م
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Account Details & Statement of Account */}
      {selectedAccount && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-bold text-sm text-slate-800 dark:text-white">
                  كشف حساب تفصيلي: {selectedAccount.name}
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                الرصيد الافتتاحي: {selectedAccount.initialBalance.toLocaleString()} ج.م | الرصيد الحالي المحسوب: {selectedAccount.balance.toLocaleString()} ج.م
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* زر تفعيل/إلغاء السماح بالرصيد السالب */}
              <button
                type="button"
                onClick={() => {
                  const newVal = !selectedAccount.allowNegativeBalance;
                  updateAccount(selectedAccount.id, { allowNegativeBalance: newVal });
                  showToast(
                    newVal
                      ? `تم تفعيل السماح بالرصيد السالب لمحفظة «${selectedAccount.name}»`
                      : `تم إيقاف السماح بالرصيد السالب لمحفظة «${selectedAccount.name}» (سيتم منع السحب/التحويل إذا تجاوز الرصيد)`
                  );
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  selectedAccount.allowNegativeBalance
                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-300'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-white'
                }`}
                title="تحديد ما إذا كان يُسمح بإجراء عمليات تحويل أو سحب تجعل رصيد هذه المحفظة سالباً"
              >
                <span>السماح بالسالب:</span>
                <span className="font-black">
                  {selectedAccount.allowNegativeBalance ? 'مسموح ✅' : 'ممنوع ⛔'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenEdit(selectedAccount)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 dark:bg-violet-500/10 dark:hover:bg-violet-500/20 dark:text-violet-300 dark:border-violet-500/30 text-xs font-bold transition cursor-pointer"
                title="تعديل اسم المحفظة أو رقمها دون التأثير على الرصيد"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>تعديل الاسم والبيانات</span>
              </button>

              {selectedAccount.id !== 'acc_cash' ? (
                <button
                  type="button"
                  onClick={() => setAccountToDelete(selectedAccount)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/30 text-xs font-bold transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف المحفظة</span>
                </button>
              ) : (
                <div className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>حساب أساسي ثابت (الخزنة)</span>
                </div>
              )}
              <div className="text-xs bg-slate-50 dark:bg-slate-950/60 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                قاعدة الرقابة: الرصيد محسوب تلقائياً من واقع الحركات المقيدة
              </div>
            </div>
          </div>

          {/* Statement Table */}
          <div className="w-full max-w-full overflow-x-auto min-w-0">
            <table className="w-full min-w-[650px] text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/40">
                  <th className="py-2.5 px-3">التاريخ والوقت</th>
                  <th className="py-2.5 px-3">نوع الحركة</th>
                  <th className="py-2.5 px-3">البيان / الطرف الآخر</th>
                  <th className="py-2.5 px-3">وارد (+)</th>
                  <th className="py-2.5 px-3">صادر (-)</th>
                  <th className="py-2.5 px-3">رقم المرجع</th>
                  <th className="py-2.5 px-3">المستخدم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {accountTransactions.map((tx) => {
                  const isIncoming =
                    tx.toAccountId === selectedAccountId ||
                    (tx.accountId === selectedAccountId &&
                      (tx.type === 'sale' ||
                        tx.type === 'cash_in' ||
                        tx.type === 'personal_deposit' ||
                        tx.type === 'maintenance' ||
                        tx.type === 'purchase_return' ||
                        (tx.type === 'debt_payment' && tx.customerId)));

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        {new Date(tx.date).toLocaleDateString('ar-EG')} - {new Date(tx.date).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {tx.type === 'cash_out'
                            ? 'سحب محفظة'
                            : tx.type === 'cash_in'
                            ? 'إيداع محفظة'
                            : tx.type === 'sale'
                            ? 'مبيعات'
                            : tx.type === 'sale_return'
                            ? 'رد/مرتجع عميل'
                            : tx.type === 'purchase'
                            ? 'مشتريات'
                            : tx.type === 'purchase_return'
                            ? 'استرداد من مورد'
                            : tx.type === 'maintenance'
                            ? 'تحصيل صيانة'
                            : tx.type === 'debt_payment'
                            ? tx.supplierId ? 'سداد مورد' : 'تحصيل عميل'
                            : tx.type === 'transfer'
                            ? 'تحويل داخلي'
                            : tx.type === 'expense'
                            ? 'مصروف'
                            : 'حركة مالية'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs truncate text-slate-700 dark:text-slate-300">
                        {tx.customerName || tx.supplierName || tx.notes}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {isIncoming ? `+${tx.amount.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-rose-700 dark:text-rose-400">
                        {!isIncoming ? `-${tx.amount.toLocaleString()} ج.م` : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {tx.referenceNo || tx.orderId || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px]">{tx.userName}</td>
                    </tr>
                  );
                })}

                {accountTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-500">
                      لا توجد حركات مسجلة لهذا الحساب حالياً.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add Account */}
      {showAddAccountModal && (
        <ModalPortal isOpen={showAddAccountModal} onClose={() => setShowAddAccountModal(false)}>
          <form
            onSubmit={handleAddSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-400" />
              إضافة محفظة أو حساب مالي جديد
            </h3>

            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم الحساب *:</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                placeholder="مثال: محفظة أورنج كاش أو حساب بنك مصر"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">النوع:</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                >
                  <option value="vodafone_cash">فودافون كاش</option>
                  <option value="vodafone_cash">أورنج كاش</option>
                  <option value="vodafone_cash">اتصالات كاش</option>
                  <option value="vodafone_cash">وي باي (WE Pay)</option>
                  <option value="instapay">إنستاباي</option>
                  <option value="bank">حساب بنكي</option>
                  <option value="fawry">فوري</option>
                  <option value="other">أخرى</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">الرصيد الافتتاحي (ج.م):</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم المحفظة أو الحساب البنكي:</label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden"
                placeholder="010XXXXXXXX أو رقم الآيبان"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات إضافية (اختياري):</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                placeholder="اسم الخط، الفرع، أو تفاصيل المحفظة"
              />
            </div>

            <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPersonal}
                  onChange={(e) => setIsPersonal(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 bg-slate-800 border-slate-700 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-200">
                  حساب شخصي يستخدم لأعمال المحل
                </span>
              </label>
              <p className="text-[11px] text-slate-400 mt-1 mr-6">
                يدعم تصنيف الحركات إلى شخصية وتجارية لعدم خلط أرباح النشاط بالمسحوبات الشخصية.
              </p>
            </div>

            <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeBalance}
                  onChange={(e) => setAllowNegativeBalance(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-500 bg-slate-800 border-slate-700 cursor-pointer"
                />
                <span className="text-xs font-bold text-amber-300">
                  السماح بالرصيد السالب لهذه المحفظة
                </span>
              </label>
              <p className="text-[11px] text-slate-400 mt-1 mr-6">
                إذا تم التفعيل، يُسمح بإجراء تحويلات وسحوبات تجعل الرصيد سالباً. وإلا سيرفض النظام أي عملية تتجاوز رصيد المحفظة.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddAccountModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl"
              >
                حفظ الحساب
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Delete Confirmation */}
      {accountToDelete && (
        <ModalPortal isOpen={Boolean(accountToDelete)} onClose={() => setAccountToDelete(null)}>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-sm space-y-4 text-right shadow-2xl">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">تأكيد حذف المحفظة</h3>
              <p className="text-xs text-slate-400 mt-1">
                هل أنت متأكد من حذف محفظة <strong className="text-white">{accountToDelete.name}</strong>؟
              </p>
              <p className="text-[11px] text-amber-400 mt-2 bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                تنبيه: الرصيد المسجل بها هو {accountToDelete.balance.toLocaleString()} ج.م.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAccount(accountToDelete)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Edit Account (تعديل اسم المحفظة والبيانات دون المساس بالرصيد) */}
      {accountToEdit && (
        <ModalPortal isOpen={Boolean(accountToEdit)} onClose={() => setAccountToEdit(null)}>
          <form
            onSubmit={handleSaveEdit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-violet-400" />
                <span>تعديل بيانات المحفظة: {accountToEdit.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setAccountToEdit(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-violet-500/10 border border-violet-500/20 rounded-xl text-xs text-violet-300">
              <span className="font-bold block mb-0.5">ملاحظة محاسبية:</span>
              تعديل الاسم أو رقم الهاتف يحدّث الهوية فقط دون أي تغيير في الرصيد الحالي (
              <span className="font-mono font-bold text-emerald-400">{accountToEdit.balance.toLocaleString()} ج.م</span>
              ) أو في الحركات والتقارير المقيدة مسبقاً.
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم المحفظة / الحساب *:</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-violet-500"
                placeholder="مثال: فودافون كاش - خط المحل الأساسي"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم المحفظة / الهاتف / الحساب البنكي:</label>
              <input
                type="text"
                value={editAccountNumber}
                onChange={(e) => setEditAccountNumber(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-violet-500"
                placeholder="010XXXXXXXX"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">ملاحظات توضيحية:</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-violet-500"
                placeholder="تفاصيل إضافية عن الخط أو المكان"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">لون التمييز:</label>
              <div className="flex items-center gap-2">
                {['#ef4444', '#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4', '#ec4899'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    className={`w-6 h-6 rounded-full transition ${editColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setAccountToEdit(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white rounded-xl shadow-md transition"
              >
                حفظ التعديلات
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </div>
  );
};
