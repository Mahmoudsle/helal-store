import React, { useState, useEffect, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Account, Customer, Transaction } from '../types';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  User,
  PlusCircle,
  FileText,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Search,
  AlertTriangle,
  Pencil,
  Printer,
  X,
  CreditCard,
  DollarSign,
  TrendingUp,
  SlidersHorizontal,
  Calendar,
  Building2,
  Smartphone,
  Eye,
  ArrowDown,
  ArrowUp,
  Receipt,
  Clock,
  ShieldCheck,
  Phone,
  Hash,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { FastBalanceTransferModal } from './FastBalanceTransferModal';

export const WalletsView: React.FC = () => {
  const {
    accounts,
    transactions,
    currentUser,
    executeWalletCashOut,
    executeWalletCashIn,
    rollbackWalletTransaction,
    executeTransfer,
    executePersonalMovement,
    setActiveTab,
    calculateCommission,
    addAccount,
    updateAccount,
    customers,
  } = useStore();

  const [activeSubTab, setActiveSubTab] = useState<'cash_out' | 'cash_in' | 'transfer' | 'personal' | 'history'>('cash_out');
  const [isAddWalletOpen, setIsAddWalletOpen] = useState(false);
  const [newWalletName, setNewWalletName] = useState('');
  const [newWalletType, setNewWalletType] = useState<'vodafone_cash' | 'instapay' | 'bank' | 'other'>('vodafone_cash');
  const [newWalletNumber, setNewWalletNumber] = useState('');
  const [newWalletBalance, setNewWalletBalance] = useState('');
  const [newWalletNotes, setNewWalletNotes] = useState('');

  // Edit Wallet Name state (renaming without altering balances)
  const [walletToEdit, setWalletToEdit] = useState<Account | null>(null);
  const [editWalletName, setEditWalletName] = useState('');
  const [editWalletNumber, setEditWalletNumber] = useState('');
  const [editWalletNotes, setEditWalletNotes] = useState('');

  // Receipt Modal State
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);

  // Form states
  const [walletAccountId, setWalletAccountId] = useState('');
  const [cashAccountId, setCashAccountId] = useState('acc_cash');
  const [toAccountId, setToAccountId] = useState('');

  // Dedicated Internal Transfer states (completely isolated to fix safe/wallet selection)
  const [transferFromAccountId, setTransferFromAccountId] = useState('acc_cash');
  const [transferToAccountId, setTransferToAccountId] = useState('');

  // Rollback modal state
  const [transactionToRollback, setTransactionToRollback] = useState<Transaction | null>(null);
  const [rollbackReasonInput, setRollbackReasonInput] = useState('');
  const [isRollingBack, setIsRollingBack] = useState(false);
  const [isFastTransferModalOpen, setIsFastTransferModalOpen] = useState(false);

  const [amount, setAmount] = useState<string>('');
  const [commission, setCommission] = useState<string>('');
  const [fee, setFee] = useState<string>('');
  const [referenceNo, setReferenceNo] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [deductCommissionFromCash, setDeductCommissionFromCash] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Customer selection & Payment Mode states (دفع كامل، جزئي، آجل)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [isNewCustomer, setIsNewCustomer] = useState<boolean>(false);
  const [paymentMode, setPaymentMode] = useState<'full' | 'partial' | 'debt'>('full');
  const [paidCashInput, setPaidCashInput] = useState<string>('');
  const [settleDebtInput, setSettleDebtInput] = useState<string>('');

  // History filtering & search
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyWalletFilter, setHistoryWalletFilter] = useState<string>('all');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>('all');

  // Selected customer helper
  const currentSelectedCustomer = useMemo(
    () => customers.find((c: Customer) => c.id === selectedCustomerId),
    [customers, selectedCustomerId]
  );

  // Electronic Wallets only (Vodafone Cash, Etisalat, Orange, WE, InstaPay, Banks)
  // Completely isolated from Fawry accounts and Yellow Card
  const isElectronicWallet = (a: Account) =>
    a.type !== 'cash' &&
    !a.id.startsWith('acc_fawry') &&
    a.id !== 'acc_yellow_card' &&
    a.id !== 'acc_fawry_yellow' &&
    a.type !== 'fawry' &&
    a.type !== 'fawry_main' &&
    a.type !== 'fawry_hawa' &&
    a.type !== 'fawry_cashout' &&
    a.type !== 'fawry_yellow' &&
    !a.isArchived;

  const isWalletOrCash = (a: Account) =>
    !a.id.startsWith('acc_fawry') &&
    a.id !== 'acc_yellow_card' &&
    a.id !== 'acc_fawry_yellow' &&
    a.type !== 'fawry' &&
    a.type !== 'fawry_main' &&
    a.type !== 'fawry_hawa' &&
    a.type !== 'fawry_cashout' &&
    a.type !== 'fawry_yellow' &&
    !a.isArchived;

  const walletAccounts = useMemo(() => accounts.filter(isElectronicWallet), [accounts]);
  const walletOrCashAccounts = useMemo(() => accounts.filter(isWalletOrCash), [accounts]);

  // Total balance of electronic wallets
  const totalWalletsLiquidity = useMemo(
    () => walletAccounts.reduce((sum: number, a: Account) => sum + (a.balance || 0), 0),
    [walletAccounts]
  );

  // Sync available accounts dynamically
  useEffect(() => {
    if (walletAccounts.length > 0) {
      if (!walletAccountId || !walletAccounts.some((w: Account) => w.id === walletAccountId)) {
        setWalletAccountId(walletAccounts[0].id);
      }
      if (!toAccountId || toAccountId === walletAccountId || !walletOrCashAccounts.some((a: Account) => a.id === toAccountId)) {
        const other = walletOrCashAccounts.find((a: Account) => a.id !== walletAccountId);
        if (other) setToAccountId(other.id);
      }
    }
    const cash = accounts.filter((a: Account) => a.type === 'cash');
    if (cash.length > 0 && !cash.some((c: Account) => c.id === cashAccountId)) {
      setCashAccountId(cash[0].id);
    }
    // Sync dedicated transfer accounts
    if (walletOrCashAccounts.length > 0) {
      if (!transferFromAccountId || !walletOrCashAccounts.some((a: Account) => a.id === transferFromAccountId)) {
        const defaultCash = walletOrCashAccounts.find((a: Account) => a.id === 'acc_cash' || a.type === 'cash');
        setTransferFromAccountId(defaultCash ? defaultCash.id : walletOrCashAccounts[0].id);
      }
      if (!transferToAccountId || transferToAccountId === transferFromAccountId || !walletOrCashAccounts.some((a: Account) => a.id === transferToAccountId)) {
        const other = walletOrCashAccounts.find((a: Account) => a.id !== (transferFromAccountId || walletOrCashAccounts[0].id));
        if (other) setTransferToAccountId(other.id);
      }
    }
  }, [accounts, walletAccountId, walletAccounts, toAccountId, walletOrCashAccounts, cashAccountId, transferFromAccountId, transferToAccountId]);

  // Personal movement form state
  const [personalType, setPersonalType] = useState<'drawing' | 'deposit'>('drawing');
  const [personalAccountId, setPersonalAccountId] = useState('');
  const [personalAmount, setPersonalAmount] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');

  useEffect(() => {
    if (walletOrCashAccounts.length > 0 && (!personalAccountId || !walletOrCashAccounts.some((a: Account) => a.id === personalAccountId))) {
      setPersonalAccountId(walletOrCashAccounts[0].id);
    }
  }, [walletOrCashAccounts, personalAccountId]);

  // Quick Amount Selector
  const quickAmounts = [200, 500, 1000, 1500, 2000, 3000, 5000];

  const handleAmountChange = (val: number) => {
    setAmount(val.toString());
    const selAcc = accounts.find((a: Account) => a.id === walletAccountId);
    const cat = selAcc?.type === 'instapay' ? 'instapay' : 'vodafone_cash';
    const ruleRes = calculateCommission({
      serviceCategory: cat,
      operationType: activeSubTab === 'cash_in' ? 'cash_in' : 'cash_out',
      amount: val,
      accountId: walletAccountId,
      customerId: selectedCustomerId || undefined,
    });
    setCommission(ruleRes.commission.toString());
    setPaidCashInput((val + ruleRes.commission).toString());
  };

  const handleCreateWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWalletName.trim()) return;

    addAccount({
      name: newWalletName.trim(),
      type: newWalletType,
      initialBalance: parseFloat(newWalletBalance) || 0,
      accountNumber: newWalletNumber.trim() || undefined,
      notes: newWalletNotes.trim() || undefined,
      color: newWalletType === 'vodafone_cash' ? '#ef4444' : newWalletType === 'instapay' ? '#8b5cf6' : '#3b82f6',
    });

    setSuccessMsg(`تم إنشاء المحفظة الجديدة «${newWalletName.trim()}» بنجاح برصيد افتتاحي ${newWalletBalance || 0} ج.م.`);
    setNewWalletName('');
    setNewWalletNumber('');
    setNewWalletBalance('0');
    setNewWalletNotes('');
    setIsAddWalletOpen(false);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleOpenEditWallet = (w: Account) => {
    setWalletToEdit(w);
    setEditWalletName(w.name);
    setEditWalletNumber(w.accountNumber || '');
    setEditWalletNotes(w.notes || '');
  };

  const handleSaveWalletEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletToEdit || !editWalletName.trim()) return;

    // Preserves balances, initial balances, and all previous ledger transactions
    updateAccount(walletToEdit.id, {
      name: editWalletName.trim(),
      accountNumber: editWalletNumber.trim() || undefined,
      notes: editWalletNotes.trim() || undefined,
    });

    setSuccessMsg(`تم تحديث اسم المحفظة إلى «${editWalletName.trim()}» بنجاح مع الحفاظ الكامل على الرصيد (${walletToEdit.balance.toLocaleString()} ج.م).`);
    setWalletToEdit(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const numAmount = parseFloat(amount) || 0;
  const numCommission = parseFloat(commission) || 0;
  const numFee = parseFloat(fee) || 0;
  const netProfit = numCommission - numFee;
  const totalRequiredCashIn = numAmount + numCommission;

  const actualCashReceivedInDrawer = paymentMode === 'full'
    ? totalRequiredCashIn
    : paymentMode === 'partial'
    ? Math.max(0, Math.min(totalRequiredCashIn, parseFloat(paidCashInput) || 0))
    : 0;

  const debtIncurredCashIn = Math.max(0, totalRequiredCashIn - actualCashReceivedInDrawer);

  // Submit Cash Out
  const handleSubmitCashOut = (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0) return;

    const numSettle = parseFloat(settleDebtInput) || 0;

    executeWalletCashOut({
      walletAccountId,
      cashAccountId,
      amount: numAmount,
      commission: numCommission,
      fee: numFee,
      referenceNo: referenceNo || 'REF-' + Date.now(),
      customerName: isNewCustomer ? customerName : currentSelectedCustomer?.name || customerName || 'عميل سحب كاش',
      customerId: isNewCustomer ? undefined : selectedCustomerId || undefined,
      deductCommissionFromCash,
      settleCustomerDebtAmount: numSettle,
      notes,
    });

    setSuccessMsg(
      `تم تسجيل عملية سحب مبلغ ${numAmount} ج.م بنجاح! تم قيد العمولة ${numCommission} ج.م وصافي الربح ${netProfit} ج.م` +
      (numSettle > 0 ? ` (تم سداد ${numSettle} ج.م من مديونية العميل السابقة تلقائياً)` : '')
    );
    setAmount('');
    setCommission('');
    setFee('');
    setReferenceNo('');
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    setSettleDebtInput('');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  // Submit Cash In
  const handleSubmitCashIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0) return;

    if (paymentMode !== 'full' && !isNewCustomer && !selectedCustomerId) {
      setErrorMsg('يرجى اختيار عميل مسجل أو تفعيل "تسجيل عميل جديد" لتقييد الدين الآجل باسمه');
      setTimeout(() => setErrorMsg(null), 4000);
      return;
    }

    if (isNewCustomer && !customerName.trim()) {
      setErrorMsg('يرجى إدخال اسم العميل الجديد لفتح حسابه');
      setTimeout(() => setErrorMsg(null), 4000);
      return;
    }

    const resolvedCustName = isNewCustomer
      ? customerName.trim()
      : currentSelectedCustomer?.name || customerName || 'عميل إيداع محفظة';

    const resolvedCustPhone = isNewCustomer
      ? customerPhone.trim()
      : currentSelectedCustomer?.phone || customerPhone;

    const result = executeWalletCashIn({
      walletAccountId,
      cashAccountId,
      amount: numAmount,
      commission: numCommission,
      fee: numFee,
      referenceNo: referenceNo || 'REF-' + Date.now(),
      customerName: resolvedCustName,
      customerPhone: resolvedCustPhone,
      customerId: isNewCustomer ? undefined : selectedCustomerId || undefined,
      newCustomerName: isNewCustomer ? resolvedCustName : undefined,
      paymentMode,
      paidCashAmount: actualCashReceivedInDrawer,
      notes,
    });

    if (!result || !result.success) {
      setErrorMsg(result?.error || 'فشلت عملية التحويل');
      setTimeout(() => setErrorMsg(null), 6000);
      return;
    }

    setSuccessMsg(
      `تم تسجيل عملية تحويل مبلغ ${numAmount} ج.م بنجاح! ` +
      (paymentMode === 'full'
        ? `(تم استلام كامل المبلغ والعمولة ${totalRequiredCashIn} ج.م بالدرج)`
        : paymentMode === 'partial'
        ? `(تم استلام ${actualCashReceivedInDrawer} ج.م نقداً، وتسجيل ${debtIncurredCashIn} ج.م دين آجل على العميل ${resolvedCustName})`
        : `(تم تسجيل كامل المبلغ والعمولة ${debtIncurredCashIn} ج.م دين آجل على حساب العميل ${resolvedCustName})`)
    );
    setAmount('');
    setCommission('');
    setFee('');
    setPaidCashInput('');
    setReferenceNo('');
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    setTimeout(() => setSuccessMsg(null), 6000);
  };

  // Submit Transfer
  const handleSubmitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0) return;
    if (transferFromAccountId === transferToAccountId) {
      setErrorMsg('لا يمكن التحويل لنفس الحساب، يرجى اختيار حسابين مختلفين');
      setTimeout(() => setErrorMsg(null), 4000);
      return;
    }

    executeTransfer({
      fromAccountId: transferFromAccountId,
      toAccountId: transferToAccountId,
      amount: numAmount,
      fee: numFee,
      notes,
    });

    setSuccessMsg(`تم التحويل الداخلي بقيمة ${numAmount} ج.م من الحساب إلى الحساب الآخر بنجاح. (لم يُحسب كإيراد نشاط)`);
    setAmount('');
    setFee('');
    setNotes('');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  // Submit Personal
  const handleSubmitPersonal = (e: React.FormEvent) => {
    e.preventDefault();
    const pAmt = parseFloat(personalAmount) || 0;
    if (pAmt <= 0) return;

    executePersonalMovement({
      accountId: personalAccountId,
      type: personalType,
      amount: pAmt,
      notes: personalNotes || (personalType === 'drawing' ? 'مسحوبات شخصية' : 'إيداع شخصي'),
    });

    setSuccessMsg(`تم تسجيل الحركة الشخصية بنجاح. لم تؤثر على أرباح المحل وتمت مطابقة رصيد الحساب.`);
    setPersonalAmount('');
    setPersonalNotes('');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  // Handle rollback of mistake wallet transaction
  const handleConfirmRollback = () => {
    if (!transactionToRollback) return;
    setIsRollingBack(true);
    try {
      const res = rollbackWalletTransaction(transactionToRollback.id, rollbackReasonInput);
      if (res.success) {
        setSuccessMsg(`تم التراجع عن العملية رقم ${transactionToRollback.referenceNo || transactionToRollback.id} وعكس أثر الأرصدة تلقائياً بنجاح.`);
        setTransactionToRollback(null);
        setRollbackReasonInput('');
      } else {
        setErrorMsg(res.error || 'فشل التراجع عن العملية');
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg('حدث خطأ أثناء التراجع عن العملية');
    } finally {
      setIsRollingBack(false);
      setTimeout(() => {
        setSuccessMsg(null);
        setErrorMsg(null);
      }, 5000);
    }
  };

  // Stats for wallets (including supplier payments from wallet/instapay accounts)
  const walletTransactions = useMemo(
    () =>
      transactions.filter(
        (t: Transaction) => {
          if (
            t.type === 'cash_in' ||
            t.type === 'cash_out' ||
            t.type === 'transfer' ||
            t.type === 'personal_drawing' ||
            t.type === 'personal_deposit'
          ) {
            return true;
          }
          if (t.type === 'debt_payment' || t.type === 'purchase') {
            const accFrom = accounts.find((a: Account) => a.id === t.accountId);
            const accTo = accounts.find((a: Account) => a.id === t.toAccountId);
            return (accFrom && isWalletOrCash(accFrom)) || (accTo && isWalletOrCash(accTo));
          }
          return false;
        }
      ),
    [transactions, accounts]
  );

  const totalCashOut = useMemo(
    () => walletTransactions.filter((t: Transaction) => t.type === 'cash_out').reduce((sum: number, t: Transaction) => sum + t.amount, 0),
    [walletTransactions]
  );
  const totalCashIn = useMemo(
    () => walletTransactions.filter((t: Transaction) => t.type === 'cash_in').reduce((sum: number, t: Transaction) => sum + t.amount, 0),
    [walletTransactions]
  );
  const totalCommissions = useMemo(
    () => walletTransactions.reduce((sum: number, t: Transaction) => sum + (t.commission || 0), 0),
    [walletTransactions]
  );
  const totalFees = useMemo(
    () => walletTransactions.reduce((sum: number, t: Transaction) => sum + (t.fee || 0), 0),
    [walletTransactions]
  );
  const netWalletProfit = totalCommissions - totalFees;

  // Filtered History
  const filteredHistory = useMemo(() => {
    return walletTransactions.filter((tx: Transaction) => {
      // Wallet filter
      if (historyWalletFilter !== 'all') {
        const matchesFrom = tx.accountId === historyWalletFilter;
        const matchesTo = tx.toAccountId === historyWalletFilter;
        if (!matchesFrom && !matchesTo) return false;
      }
      // Type filter
      if (historyTypeFilter !== 'all' && tx.type !== historyTypeFilter) {
        return false;
      }
      // Search query
      if (historySearchQuery.trim()) {
        const q = historySearchQuery.toLowerCase().trim();
        const custMatch = tx.customerName?.toLowerCase().includes(q);
        const suppMatch = tx.supplierName?.toLowerCase().includes(q);
        const refMatch = tx.referenceNo?.toLowerCase().includes(q);
        const notesMatch = tx.notes?.toLowerCase().includes(q);
        const amountMatch = tx.amount.toString().includes(q);
        if (!custMatch && !suppMatch && !refMatch && !notesMatch && !amountMatch) return false;
      }
      return true;
    });
  }, [walletTransactions, historyWalletFilter, historyTypeFilter, historySearchQuery]);

  // Sorted History from newest to oldest by actual date and time with tie-breaker
  const sortedHistory = useMemo(() => {
    return [...filteredHistory].sort((a, b) => {
      const timeA = new Date(a.date || a.createdAt).getTime();
      const timeB = new Date(b.date || b.createdAt).getTime();
      if (timeB !== timeA) {
        return timeB - timeA;
      }
      return (b.id || '').localeCompare(a.id || '');
    });
  }, [filteredHistory]);

  const handlePrintReceipt = (tx: Transaction) => {
    setReceiptTx(tx);
  };

  const triggerDirectPrint = () => {
    window.print();
  };

  const getAccountName = (id?: string) => {
    if (!id) return '—';
    const acc = accounts.find((a: Account) => a.id === id);
    return acc ? acc.name : id;
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-transparent flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">إدارة المحافظ الإلكترونية والتحويلات</h1>
              <Badge variant="secondary" className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800">سحب وإيداع فوري</Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              فودافون كاش، إنستاباي، أورنج، اتصالات • حساب العمولات والديون والأرباح بدقة متكاملة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setIsFastTransferModalOpen(true)}
            className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer shadow-md shadow-amber-500/20"
          >
            <Zap className="w-4 h-4 ml-1.5" />
            <span>نقل رصيد سريع</span>
          </Button>

          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setIsAddWalletOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 ml-1.5" />
            <span>إضافة محفظة جديدة</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setActiveTab('ai_tools')}
            className="cursor-pointer border-slate-300 dark:border-slate-700"
          >
            <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400 ml-1.5" />
            <span className="hidden sm:inline">تحليل رسالة SMS</span>
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-2xl text-xs font-bold flex items-center gap-2.5 animate-in fade-in shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 rounded-2xl text-xs font-bold flex items-center justify-between animate-in fade-in shadow-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* Financial Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Total Wallets Balance */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">إجمالي رصيد المحافظ</span>
            <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-2 font-mono">
            {totalWalletsLiquidity.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">مجموع {walletAccounts.length} محافظ نشطة</span>
        </div>

        {/* Total Cash Out */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">إجمالي السحب (Cash Out)</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-2 font-mono">
            {totalCashOut.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">دخل المحفظة وخرج من الخزنة</span>
        </div>

        {/* Total Cash In */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">إجمالي الإيداع (Cash In)</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-2 font-mono">
            {totalCashIn.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">خرج من المحفظة ودخل الخزنة</span>
        </div>

        {/* Total Commissions */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">العمولات المحصلة</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-2 font-mono">
            +{totalCommissions.toLocaleString()} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">رسوم شركات: {totalFees} ج.م</span>
        </div>

        {/* Net Profit */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">صافي أرباح المحافظ</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-2 font-mono">
            {currentUser?.permissions?.canViewProfits !== false ? `+${netWalletProfit.toLocaleString()} ج.م` : '***'}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">صافي الربح الفعلي بعد التكاليف</span>
        </div>
      </div>

      {/* Active Wallets Bar */}
      {walletAccounts.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
              <span className="text-xs font-black text-slate-800 dark:text-white">المحافظ الإلكترونية النشطة:</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">(انقر على زر القلم لتعديل اسم المحفظة أو رقمها)</span>
            </div>
            <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
              إجمالي السيولة: {totalWalletsLiquidity.toLocaleString()} ج.م
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {walletAccounts.map((w: Account) => (
              <div
                key={w.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-xs shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0 shadow-2xs"
                    style={{ backgroundColor: w.color || '#ef4444' }}
                  />
                  <div className="truncate">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{w.name}</div>
                    {w.accountNumber && (
                      <div className="text-[11px] text-slate-400 font-mono truncate">{w.accountNumber}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xs bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/60 px-2 py-0.5 rounded-lg">
                    {w.balance.toLocaleString()} ج.م
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenEditWallet(w)}
                    title="تعديل اسم المحفظة ورقمها"
                    className="p-1 text-slate-400 hover:text-violet-700 dark:hover:text-violet-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab('cash_out')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeSubTab === 'cash_out'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>أولاً: سحب كاش (Cash Out)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('cash_in')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeSubTab === 'cash_in'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <ArrowUpRight className="w-4 h-4" />
          <span>ثانياً: إيداع كاش (Cash In)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('transfer')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeSubTab === 'transfer'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          <span>تحويل داخلي بين الحسابات</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('personal')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeSubTab === 'personal'
              ? 'bg-cyan-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <User className="w-4 h-4" />
          <span>حركات ومسحوبات شخصية</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeSubTab === 'history'
              ? 'bg-slate-800 text-white dark:bg-slate-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>سجل وكشف حساب العمليات</span>
        </button>
      </div>

      {/* 1. Cash Out Form */}
      {activeSubTab === 'cash_out' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSubmitCashOut} className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span>تسجيل عملية سحب نقدية (العميل يحول للمحل ويستلم كاش)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                تأكد من وصول رسالة التحويل على محفظة المحل وتطابق الرقم المرجعي قبل تسليم النقدية للعميل.
              </p>
            </div>

            {/* Quick Amounts */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">مبالغ سريعة شائعة:</label>
              <div className="flex flex-wrap gap-2">
                {quickAmounts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAmountChange(q)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      amount === q.toString()
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {q} ج.م
                  </button>
                ))}
              </div>
            </div>

            {/* Account & Cash drawer pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المحفظة المستلمة للتحويل *
                </label>
                <select
                  value={walletAccountId}
                  onChange={(e) => setWalletAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-rose-500"
                  required
                >
                  {walletAccounts.map((w: Account) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (رصيد: {w.balance.toLocaleString()} ج.م)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  خزنة تسليم الكاش *
                </label>
                <select
                  value={cashAccountId}
                  onChange={(e) => setCashAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-rose-500"
                  required
                >
                  {accounts
                    .filter((a: Account) => a.type === 'cash')
                    .map((a: Account) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Amount & Financial figures */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المبلغ المحول للمحفظة *
                </label>
                <input
                  type="number"
                  step="any"
                  value={amount}
                  onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-rose-500"
                  required
                  min="1"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  عمولة المحل (ربح) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={commission}
                  onChange={(e) => setCommission(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400 outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رسوم الشركة (تكلفة)
                </label>
                <input
                  type="number"
                  step="any"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-600 dark:text-slate-400 outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* Commission deduction method */}
            <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">طريقة خصم العمولة النقدية:</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {deductCommissionFromCash
                    ? 'العميل يستلم المبلغ ناقصاً العمولة (مثال: حول 1000 ج يستلم 990 ج كاش)'
                    : 'العميل دفع العمولة نقداً واستلم كامل المبلغ (مثال: يستلم 1000 ج كاش ويدفع 10 ج بالدرج)'}
                </div>
              </div>
              <input
                type="checkbox"
                id="deductFromCash"
                checked={deductCommissionFromCash}
                onChange={(e) => setDeductCommissionFromCash(e.target.checked)}
                className="w-5 h-5 rounded text-rose-600 border-slate-300 cursor-pointer"
              />
            </div>

            {/* Customer & Debt Settlement */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اختيار عميل مسجل (اختياري)
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    setSelectedCustomerId(e.target.value);
                    if (e.target.value) {
                      setIsNewCustomer(false);
                      const c = customers.find((cust: Customer) => cust.id === e.target.value);
                      if (c) {
                        setCustomerName(c.name);
                        setCustomerPhone(c.phone);
                      }
                    }
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-rose-500"
                >
                  <option value="">عميل نقدي غير مسجل</option>
                  {customers.map((c: Customer) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''} — مديونية: {c.balanceDebt || 0} ج.م
                    </option>
                  ))}
                </select>
              </div>

              {currentSelectedCustomer && currentSelectedCustomer.balanceDebt > 0 && (
                <div>
                  <label className="block text-xs font-bold text-amber-700 dark:text-amber-400 mb-1.5">
                    سداد من مديونية العميل السابقة ({currentSelectedCustomer.balanceDebt} ج.م)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={settleDebtInput}
                    onChange={(e) => setSettleDebtInput(e.target.value)}
                    placeholder="مبلغ للسداد من حسابه"
                    max={Math.min(numAmount, currentSelectedCustomer.balanceDebt)}
                    className="w-full bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 rounded-xl px-3.5 py-2.5 text-xs font-bold font-mono text-amber-900 dark:text-amber-200 outline-none focus:border-amber-500"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم المرجع / كود التحويل
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="مثال: REF-109283"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  ملاحظات إضافية
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات توثيقية"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="destructive"
              size="lg"
              className="w-full bg-rose-600 hover:bg-rose-700 text-white cursor-pointer font-bold"
            >
              <CheckCircle2 className="w-5 h-5 ml-2" />
              <span>تأكيد عملية السحب وصرف النقدية</span>
            </Button>
          </form>

          {/* Real-time Calculation Breakdown Box */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <Receipt className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>المطابقة الفورية لعملية السحب</span>
              </h3>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>المبلغ المحول للمحفظة:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">{numAmount} ج.م</span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>عمولة المحل:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">+{numCommission} ج.م</span>
                </div>
                {numFee > 0 && (
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                    <span>رسوم الشركة:</span>
                    <span className="font-bold text-rose-500 font-mono">-{numFee} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800 font-bold text-slate-900 dark:text-white">
                  <span>صافي ربح المحل:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">+{netProfit} ج.م</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">التأثير على الحسابات:</div>
                <div className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>رصيد المحفظة المستلمة:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">+{numAmount} ج.م</span>
                </div>
                <div className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>النقدية المصروفة من الخزنة:</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400 font-mono">
                    -{deductCommissionFromCash ? Math.max(0, numAmount - numCommission - (parseFloat(settleDebtInput) || 0)) : numAmount - (parseFloat(settleDebtInput) || 0)} ج.م
                  </span>
                </div>
                {parseFloat(settleDebtInput) > 0 && (
                  <div className="flex justify-between text-amber-700 dark:text-amber-400 font-bold">
                    <span>سداد دين من العميل:</span>
                    <span className="font-mono">-{settleDebtInput} ج.م</span>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>إرشادات الأمان:</span>
              </div>
              <p>• تحقق من رقم العملية واسم الراسل قبل تسليم المبلغ للعميل.</p>
              <p>• تأكد أن رصيد الخزنة النقدية يكفي لتسليم المبلغ كاش.</p>
            </div>
          </div>
        </div>
      )}

      {/* 2. Cash In Form */}
      {activeSubTab === 'cash_in' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSubmitCashIn} className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>تسجيل عملية إيداع / تحويل (العميل يدفع كاش والمحل يحول له)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                تأكد من استلام كامل النقدية والعمولة بالدرج، أو تحديد وضع الدفع (جزئي / آجل) في حال وجود حساب مسجل للعميل.
              </p>
            </div>

            {/* Quick Amounts */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">مبالغ سريعة شائعة:</label>
              <div className="flex flex-wrap gap-2">
                {quickAmounts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAmountChange(q)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      amount === q.toString()
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {q} ج.م
                  </button>
                ))}
              </div>
            </div>

            {/* Account Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المحفظة المحول منها *
                </label>
                <select
                  value={walletAccountId}
                  onChange={(e) => setWalletAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  required
                >
                  {walletAccounts.map((w: Account) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (رصيد: {w.balance.toLocaleString()} ج.م)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  خزنة استلام الكاش *
                </label>
                <select
                  value={cashAccountId}
                  onChange={(e) => setCashAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  required
                >
                  {accounts
                    .filter((a: Account) => a.type === 'cash')
                    .map((a: Account) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Amounts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المبلغ المحول للعميل *
                </label>
                <input
                  type="number"
                  step="any"
                  value={amount}
                  onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  required
                  min="1"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  عمولة المحل (ربح) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={commission}
                  onChange={(e) => {
                    setCommission(e.target.value);
                    const comm = parseFloat(e.target.value) || 0;
                    setPaidCashInput((numAmount + comm).toString());
                  }}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رسوم الشركة (تكلفة)
                </label>
                <input
                  type="number"
                  step="any"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-600 dark:text-slate-400 outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Payment Mode Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">طريقة سداد العميل للمبلغ والعمولة *</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode('full');
                    setPaidCashInput(totalRequiredCashIn.toString());
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                    paymentMode === 'full'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  دفع كامل كاش
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMode('partial')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                    paymentMode === 'partial'
                      ? 'bg-amber-50 border-amber-500 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  دفع جزئي + آجل
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode('debt');
                    setPaidCashInput('0');
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                    paymentMode === 'debt'
                      ? 'bg-rose-50 border-rose-500 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  آجل بالكامل (مديونية)
                </button>
              </div>
            </div>

            {/* If partial, show paid input */}
            {paymentMode === 'partial' && (
              <div className="bg-amber-50 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-300 dark:border-amber-700 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                    المبلغ المدفوع كاش بالدرج الآن:
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={paidCashInput}
                    onChange={(e) => setPaidCashInput(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl px-3 py-2 text-sm font-bold font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <span className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                    المتبقي كدين آجل على العميل:
                  </span>
                  <div className="text-base font-black font-mono text-rose-600 dark:text-rose-400 pt-2">
                    {debtIncurredCashIn} ج.م
                  </div>
                </div>
              </div>
            )}

            {/* Customer Link (Mandatory if partial or debt) */}
            <div className="space-y-3 bg-slate-50 dark:bg-slate-950/70 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  بيانات العميل المستلم للتحويل {paymentMode !== 'full' ? '(مطلوب للآجل)' : '(اختياري)'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsNewCustomer(!isNewCustomer)}
                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-bold"
                >
                  {isNewCustomer ? 'اختيار من العملاء المسجلين' : '+ تسجيل عميل جديد'}
                </button>
              </div>

              {!isNewCustomer ? (
                <div>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    <option value="">{paymentMode === 'full' ? 'عميل كاش غير مسجل' : 'اختر العميل لتقييد الدين باسمه *'}</option>
                    {customers.map((c: Customer) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ''} — مديونية سابقة: {c.balanceDebt || 0} ج.م
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="اسم العميل الجديد *"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                      required={paymentMode !== 'full'}
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="رقم هاتف العميل (اختياري)"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500 font-mono"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم المرجع / كود التحويل
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="مثال: REF-992120"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  ملاحظات التحويل
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات إضافية"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="default"
              size="lg"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer font-bold"
            >
              <CheckCircle2 className="w-5 h-5 ml-2" />
              <span>تأكيد تنفيذ التحويل وتحديث الأرصدة</span>
            </Button>
          </form>

          {/* Real-time Calculation Breakdown Box */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>المطابقة الفورية لعملية الإيداع</span>
              </h3>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>المبلغ المحول للعميل:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">{numAmount} ج.م</span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>عمولة المحل المستحقة:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">+{numCommission} ج.م</span>
                </div>
                <div className="flex justify-between items-center text-slate-800 dark:text-slate-200 font-bold pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>المطلوب كلياً من العميل:</span>
                  <span className="font-mono text-slate-900 dark:text-white">{totalRequiredCashIn} ج.م</span>
                </div>
                <div className="flex justify-between items-center pt-1 text-slate-600 dark:text-slate-400">
                  <span>صافي ربح المحل:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">+{netProfit} ج.م</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">التأثير على الحسابات:</div>
                <div className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>رصيد المحفظة المحول منها:</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400 font-mono">-{numAmount} ج.م</span>
                </div>
                <div className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>الكاش المستلم بالخزنة:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">+{actualCashReceivedInDrawer} ج.م</span>
                </div>
                {debtIncurredCashIn > 0 && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span>مديونية مسجلة على العميل:</span>
                    <span className="font-mono">+{debtIncurredCashIn} ج.م</span>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>إرشادات الإيداع:</span>
              </div>
              <p>• تأكد من عد النقدية واستلامها قبل إتمام التحويل من الهاتف.</p>
              <p>• في حال عدم توفر رصيد كافٍ في المحفظة، قم بإجراء تحويل داخلي من محفظة أخرى.</p>
            </div>
          </div>
        </div>
      )}

      {/* 3. Internal Transfer Form */}
      {activeSubTab === 'transfer' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs max-w-2xl mx-auto">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <span>تحويل داخلي بين الحسابات والمحافظ</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              نقل أرصدة بين المحافظ أو بين الخزنة والمحفظة. هذه العملية حركة سيولة داخلية لا تُحسب كأرباح أو مبيعات.
            </p>
          </div>

          <form onSubmit={handleSubmitTransfer} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  من حساب (المحول منه) *
                </label>

                {/* Quick Selection Pills (Including fixed Safe button) */}
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {walletOrCashAccounts.map((a: Account) => {
                    const isCash = a.id === 'acc_cash' || a.type === 'cash';
                    const isSelected = transferFromAccountId === a.id;
                    return (
                      <button
                        key={'from_' + a.id}
                        type="button"
                        onClick={() => setTransferFromAccountId(a.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-purple-600 text-white border-purple-500 shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {isCash && <Wallet className="w-3 h-3 text-emerald-400" />}
                        <span>{a.name.split('–')[0].trim()}</span>
                      </button>
                    );
                  })}
                </div>

                <select
                  value={transferFromAccountId}
                  onChange={(e) => setTransferFromAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500 font-semibold"
                  required
                >
                  {walletOrCashAccounts.map((a: Account) => (
                    <option key={a.id} value={a.id}>
                      {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  إلى حساب (المحول إليه) *
                </label>

                {/* Quick Selection Pills (Including fixed Safe button) */}
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {walletOrCashAccounts
                    .filter((a: Account) => a.id !== transferFromAccountId)
                    .map((a: Account) => {
                      const isCash = a.id === 'acc_cash' || a.type === 'cash';
                      const isSelected = transferToAccountId === a.id;
                      return (
                        <button
                          key={'to_' + a.id}
                          type="button"
                          onClick={() => setTransferToAccountId(a.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                            isSelected
                              ? 'bg-purple-600 text-white border-purple-500 shadow-xs'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isCash && <Wallet className="w-3 h-3 text-emerald-400" />}
                          <span>{a.name.split('–')[0].trim()}</span>
                        </button>
                      );
                    })}
                </div>

                <select
                  value={transferToAccountId}
                  onChange={(e) => setTransferToAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500 font-semibold"
                  required
                >
                  {walletOrCashAccounts
                    .filter((a: Account) => a.id !== transferFromAccountId)
                    .map((a: Account) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  مبلغ التحويل (ج.م) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-purple-500"
                  required
                  min="1"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رسوم التحويل (إن وجدت)
                </label>
                <input
                  type="number"
                  step="any"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-600 dark:text-slate-400 outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ملاحظات
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="سبب التحويل أو ملاحظات توثيقية"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-purple-500"
              />
            </div>

            <Button
              type="submit"
              variant="default"
              size="lg"
              className="w-full bg-purple-600 hover:bg-purple-700 text-white cursor-pointer font-bold"
            >
              <CheckCircle2 className="w-5 h-5 ml-2" />
              <span>تنفيذ التحويل الداخلي</span>
            </Button>
          </form>
        </div>
      )}

      {/* 4. Personal Movement Form */}
      {activeSubTab === 'personal' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs max-w-2xl mx-auto">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              <span>حركات ومسحوبات شخصية (مطابقة الأرصدة)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              تسجيل مسحوبات صاحب المحل الشخصية أو إيداع أموال خاصة من حسابه في المحافظ أو الخزنة، دون احتسابها كمصروفات أو أرباح للنشاط.
            </p>
          </div>

          <form onSubmit={handleSubmitPersonal} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">نوع الحركة الشخصية *</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPersonalType('drawing')}
                  className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                    personalType === 'drawing'
                      ? 'bg-rose-50 border-rose-500 text-rose-900 dark:bg-rose-950/40 dark:border-rose-500 dark:text-white shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold mb-1">مسحوبات شخصية (خروج نقدية)</div>
                  <div className="text-[11px] text-slate-500">سحب من المحفظة أو الخزنة للاستخدام الخاص</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPersonalType('deposit')}
                  className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                    personalType === 'deposit'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-500 dark:text-white shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold mb-1">إيداع شخصي (دخول نقدية)</div>
                  <div className="text-[11px] text-slate-500">إضافة أموال شخصية لتغذية الرصيد</div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  الحساب المتأثر *
                </label>
                <select
                  value={personalAccountId}
                  onChange={(e) => setPersonalAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                  required
                >
                  {walletOrCashAccounts.map((a: Account) => (
                    <option key={a.id} value={a.id}>
                      {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المبلغ (ج.م) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={personalAmount}
                  onChange={(e) => setPersonalAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                  required
                  min="1"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ملاحظات أو بيان الحركة
              </label>
              <input
                type="text"
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                placeholder="بيان تفصيلي للحركة الشخصية"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-cyan-500"
              />
            </div>

            <Button
              type="submit"
              variant="default"
              size="lg"
              className="w-full bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer font-bold"
            >
              <CheckCircle2 className="w-5 h-5 ml-2" />
              <span>تسجيل الحركة ومطابقة الرصيد</span>
            </Button>
          </form>
        </div>
      )}

      {/* 5. History & Account Statement */}
      {activeSubTab === 'history' && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                <span>سجل وكشف حساب معاملات المحافظ الإلكترونية</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                بحث وتصفية كاملة لجميع عمليات السحب والإيداع والتحويلات مع إمكانية طباعة إيصال فوري
              </p>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl">
              إجمالي النتائج: {filteredHistory.length} عملية
            </div>
          </div>

          {/* Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearchQuery}
                onChange={(e) => setHistorySearchQuery(e.target.value)}
                placeholder="بحث باسم العميل، الهاتف، كود المرجع..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pr-10 pl-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-slate-400"
              />
            </div>

            <div>
              <select
                value={historyWalletFilter}
                onChange={(e) => setHistoryWalletFilter(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-slate-400"
              >
                <option value="all">جميع المحافظ والحسابات</option>
                {walletAccounts.map((w: Account) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-slate-400"
              >
                <option value="all">جميع أنواع العمليات</option>
                <option value="cash_out">سحب كاش (Cash Out)</option>
                <option value="cash_in">إيداع كاش (Cash In)</option>
                <option value="transfer">تحويل داخلي</option>
                <option value="personal_drawing">مسحوبات شخصية</option>
                <option value="personal_deposit">إيداع شخصي</option>
                <option value="debt_payment">سداد دين مورد</option>
                <option value="purchase">مشتريات مورد</option>
              </select>
            </div>
          </div>

          {/* Table */}
          {sortedHistory.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              لم يتم العثور على أي حركات تطابق معايير البحث
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto min-w-0">
              <table className="w-full min-w-[700px] text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-3">التاريخ والوقت</th>
                    <th className="py-2.5 px-3">نوع العملية</th>
                    <th className="py-2.5 px-3">الطرف / العميل</th>
                    <th className="py-2.5 px-3">المحفظة / الحساب</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3">العمولة</th>
                    <th className="py-2.5 px-3">المرجع</th>
                    <th className="py-2.5 px-3 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {sortedHistory.map((tx: Transaction) => (
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono text-[11px]">
                        {new Date(tx.date || tx.createdAt).toLocaleDateString('ar-EG', {
                          day: 'numeric',
                          month: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-3">
                        {tx.status === 'cancelled' || tx.isRolledBack ? (
                          <div className="flex flex-col gap-1 items-start">
                            <Badge variant="destructive" className="text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              تم التراجع / ملغاة
                            </Badge>
                            {tx.rollbackReason && (
                              <span className="text-[10px] text-slate-400 font-normal">({tx.rollbackReason})</span>
                            )}
                          </div>
                        ) : (
                          <>
                            {tx.type === 'cash_out' && (
                              <Badge variant="destructive" className="text-[11px] gap-1">
                                <ArrowDownLeft className="w-3 h-3" />
                                <span>سحب كاش</span>
                              </Badge>
                            )}
                            {tx.type === 'cash_in' && (
                              <Badge variant="success" className="text-[11px] gap-1">
                                <ArrowUpRight className="w-3 h-3" />
                                <span>إيداع كاش</span>
                              </Badge>
                            )}
                            {tx.type === 'transfer' && (
                              <Badge variant="secondary" className="text-[11px] gap-1">
                                <ArrowLeftRight className="w-3 h-3" />
                                <span>تحويل داخلي</span>
                              </Badge>
                            )}
                            {tx.type === 'personal_drawing' && (
                              <Badge variant="warning" className="text-[11px]">مسحوبات شخصية</Badge>
                            )}
                            {tx.type === 'personal_deposit' && (
                              <Badge variant="info" className="text-[11px]">إيداع شخصي</Badge>
                            )}
                            {tx.type === 'debt_payment' && (
                              <Badge variant="warning" className="text-[11px] gap-1 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                <ArrowDownLeft className="w-3 h-3" />
                                <span>سداد مورد</span>
                              </Badge>
                            )}
                            {tx.type === 'purchase' && (
                              <Badge variant="secondary" className="text-[11px] gap-1 bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                                <ArrowDownLeft className="w-3 h-3" />
                                <span>مشتريات مورد</span>
                              </Badge>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                        {tx.supplierName ? (
                          <div className="flex flex-col">
                            <span className="text-amber-700 dark:text-amber-400 font-bold">{tx.supplierName}</span>
                            <span className="text-[10px] text-slate-400 font-normal">سداد مورد</span>
                          </div>
                        ) : tx.customerName ? (
                          <div className="flex flex-col">
                            <span>{tx.customerName}</span>
                            {(tx as any).customerPhone && <span className="text-[10px] text-slate-400 font-mono font-normal">{(tx as any).customerPhone}</span>}
                          </div>
                        ) : (
                          'عميل نقدي'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {getAccountName(tx.accountId)}
                        {tx.toAccountId && ` ← ${getAccountName(tx.toAccountId)}`}
                      </td>
                      <td className="py-2.5 px-3 font-bold font-mono text-slate-900 dark:text-white">
                        {tx.amount.toLocaleString()} ج.م
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {tx.commission ? `+${tx.commission} ج` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                        {tx.referenceNo || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handlePrintReceipt(tx)}
                            className="h-8 px-2 text-xs cursor-pointer"
                            title="طباعة إيصال العملية"
                          >
                            <Printer className="w-3.5 h-3.5 ml-1" />
                            <span>إيصال</span>
                          </Button>

                          {/* Rollback button for accidental entry (excluding government services) */}
                          {tx.status !== 'cancelled' &&
                            !tx.isRolledBack &&
                            !tx.isGovernment &&
                            !tx.notes?.includes('حكومي') &&
                            !tx.notes?.includes('خدمات حكومية') &&
                            (tx.type === 'cash_out' ||
                              tx.type === 'cash_in' ||
                              tx.type === 'transfer' ||
                              tx.type === 'personal_drawing' ||
                              tx.type === 'personal_deposit' ||
                              tx.type === 'debt_payment' ||
                              tx.type === 'purchase') && (
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  setTransactionToRollback(tx);
                                  setRollbackReasonInput('تسجيل بالخطأ في الحسابات');
                                }}
                                className="h-8 px-2 text-xs cursor-pointer bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30"
                                title="إلغاء العملية وعكس تأثيرها على الرصيد فورياً"
                              >
                                <RotateCcw className="w-3.5 h-3.5 ml-1" />
                                <span>إلغاء</span>
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Add New Wallet */}
      <ModalPortal isOpen={isAddWalletOpen} onClose={() => setIsAddWalletOpen(false)}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative animate-in fade-in zoom-in-95">
          <button
            type="button"
            onClick={() => setIsAddWalletOpen(false)}
            className="absolute top-4 left-4 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">إضافة محفظة إلكترونية جديدة</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">تسجيل محفظة فودافون كاش، إنستاباي، أو حساب بنكي</p>
            </div>
          </div>

          <form onSubmit={handleCreateWallet} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم المحفظة *
              </label>
              <Input
                type="text"
                value={newWalletName}
                onChange={(e) => setNewWalletName(e.target.value)}
                placeholder="مثال: فودافون كاش 01012345678"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  نوع الخدمة *
                </label>
                <select
                  value={newWalletType}
                  onChange={(e) => setNewWalletType(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  <option value="vodafone_cash">فودافون كاش</option>
                  <option value="instapay">إنستاباي (InstaPay)</option>
                  <option value="bank">حساب بنكي</option>
                  <option value="other">محفظة أخرى (أورنج/اتصالات/وي)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رقم المحفظة / الهاتف
                </label>
                <Input
                  type="text"
                  value={newWalletNumber}
                  onChange={(e) => setNewWalletNumber(e.target.value)}
                  placeholder="010xxxxxxxx"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                الرصيد الافتتاحي الحالي (ج.م)
              </label>
              <Input
                type="number"
                step="any"
                value={newWalletBalance}
                onChange={(e) => setNewWalletBalance(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ملاحظات
              </label>
              <Input
                type="text"
                value={newWalletNotes}
                onChange={(e) => setNewWalletNotes(e.target.value)}
                placeholder="ملاحظات إضافية"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button type="submit" variant="default" className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer">
                إنشاء المحفظة
              </Button>
              <Button type="button" variant="outline" onClick={() => setIsAddWalletOpen(false)} className="cursor-pointer">
                إلغاء
              </Button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* Modal: Edit Wallet Name/Number */}
      <ModalPortal isOpen={!!walletToEdit} onClose={() => setWalletToEdit(null)}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative animate-in fade-in zoom-in-95">
          <button
            type="button"
            onClick={() => setWalletToEdit(null)}
            className="absolute top-4 left-4 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Pencil className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">تعديل بيانات المحفظة</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">تحديث الاسم أو الرقم دون التأثير على الرصيد إطلاقاً</p>
            </div>
          </div>

          <form onSubmit={handleSaveWalletEdit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم المحفظة *
              </label>
              <Input
                type="text"
                value={editWalletName}
                onChange={(e) => setEditWalletName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                رقم المحفظة / الحساب
              </label>
              <Input
                type="text"
                value={editWalletNumber}
                onChange={(e) => setEditWalletNumber(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ملاحظات
              </label>
              <Input
                type="text"
                value={editWalletNotes}
                onChange={(e) => setEditWalletNotes(e.target.value)}
              />
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-500">الرصيد المحفوظ الحقيقي: </span>
              <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {walletToEdit?.balance?.toLocaleString()} ج.م (ثابت ومحمي)
              </span>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button type="submit" variant="default" className="flex-1 bg-violet-600 hover:bg-violet-700 text-white cursor-pointer">
                حفظ التعديلات
              </Button>
              <Button type="button" variant="outline" onClick={() => setWalletToEdit(null)} className="cursor-pointer">
                إلغاء
              </Button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* Modal: Print Receipt */}
      <ModalPortal isOpen={!!receiptTx} onClose={() => setReceiptTx(null)}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl relative animate-in fade-in zoom-in-95">
          <button
            type="button"
            onClick={() => setReceiptTx(null)}
            className="absolute top-4 left-4 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div id="print-area" className="p-4 bg-white text-slate-900 rounded-xl space-y-4 text-center font-sans">
            <div className="border-b border-dashed border-slate-300 pb-3">
              <h2 className="text-lg font-black tracking-tight">الهلال ستور</h2>
              <p className="text-xs text-slate-500">نظام الإدارة والمحاسبة المتكامل</p>
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                {new Date(receiptTx?.date || receiptTx?.createdAt || Date.now()).toLocaleString('ar-EG')}
              </div>
            </div>

            <div className="space-y-2 text-right text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">نوع العملية:</span>
                <span className="font-bold">
                  {receiptTx?.type === 'cash_out' ? 'سحب كاش' : receiptTx?.type === 'cash_in' ? 'إيداع كاش' : 'تحويل'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">العميل:</span>
                <span className="font-bold">{receiptTx?.customerName || 'عميل نقدي'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">المبلغ الأساسي:</span>
                <span className="font-bold font-mono text-base">{receiptTx?.amount?.toLocaleString()} ج.م</span>
              </div>
              {receiptTx?.commission ? (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">العمولة:</span>
                  <span className="font-bold font-mono">{receiptTx.commission} ج.م</span>
                </div>
              ) : null}
              {receiptTx?.referenceNo && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">رقم المرجع:</span>
                  <span className="font-mono">{receiptTx.referenceNo}</span>
                </div>
              )}
              <div className="flex justify-between py-1">
                <span className="text-slate-500">المسؤول:</span>
                <span>{receiptTx?.userName || currentUser?.name || 'الكاشير'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-dashed border-slate-300 text-center text-[10px] text-slate-400">
              شكراً لتعاملكم مع الهلال ستور
            </div>
          </div>

          <div className="flex items-center gap-2 pt-4">
            <Button
              type="button"
              variant="default"
              onClick={triggerDirectPrint}
              className="flex-1 bg-slate-900 hover:bg-slate-800 text-white cursor-pointer font-bold"
            >
              <Printer className="w-4 h-4 ml-1.5" />
              <span>طباعة الإيصال فوراً</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReceiptTx(null)}
              className="cursor-pointer"
            >
              إغلاق
            </Button>
          </div>
        </div>
      </ModalPortal>

      {/* Modal: Rollback / Revert Accidental Transaction */}
      <ModalPortal isOpen={!!transactionToRollback} onClose={() => setTransactionToRollback(null)}>
        {transactionToRollback && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-right">
            <button
              type="button"
              onClick={() => setTransactionToRollback(null)}
              className="absolute top-4 left-4 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  إلغاء وعكس {
                    transactionToRollback.type === 'cash_out' ? 'عملية سحب كاش' :
                    transactionToRollback.type === 'cash_in' ? 'عملية إيداع كاش' :
                    transactionToRollback.type === 'transfer' ? 'عملية تحويل داخلي' :
                    transactionToRollback.type === 'personal_drawing' ? 'مسحوبات شخصية' :
                    transactionToRollback.type === 'personal_deposit' ? 'إيداع شخصي' :
                    transactionToRollback.type === 'debt_payment' ? 'سداد دين مورد' :
                    transactionToRollback.type === 'purchase' ? 'مدفوعات مشتريات' :
                    'العملية المالية'
                  }
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  عكس الأثر المالي تلقائياً على رصيد الخزنة والمحفظة وتوثيق العملية في سجل التدقيق
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 rounded-2xl space-y-2 text-xs mb-4">
              <div className="flex justify-between items-center text-rose-950 dark:text-rose-200">
                <span>المبلغ الأساسي للعملية:</span>
                <span className="font-bold font-mono text-sm">{transactionToRollback.amount.toLocaleString()} ج.م</span>
              </div>
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                <span>الحساب الرئيسي:</span>
                <span className="font-semibold">{getAccountName(transactionToRollback.accountId)}</span>
              </div>
              {transactionToRollback.toAccountId && (
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span>الحساب المرتبط:</span>
                  <span className="font-semibold">{getAccountName(transactionToRollback.toAccountId)}</span>
                </div>
              )}
              {transactionToRollback.customerName && (
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span>العميل:</span>
                  <span className="font-semibold">{transactionToRollback.customerName}</span>
                </div>
              )}
            </div>

            <div className="space-y-3 mb-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  سبب التراجع أو الإلغاء *:
                </label>
                <input
                  type="text"
                  value={rollbackReasonInput}
                  onChange={(e) => setRollbackReasonInput(e.target.value)}
                  placeholder="مثال: تسجيل بالخطأ، تم إلغاء العملية، رقم محفظة خاطئ..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-rose-500 font-medium"
                  required
                  autoFocus
                />
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-bold text-slate-700 dark:text-slate-300">⚡ ما سيحدث عند التأكيد:</p>
                <p>• سيتم عكس المبالغ المسجلة تلقائياً واسترجاع رصيد المحفظة والخزنة النقدية لوضعهما السابق.</p>
                <p>• إذا كان هناك دين تم سداده أو تسجيله على العميل، فسيتم عكسه تلقائياً.</p>
                <p>• سيتم حفظ العملية كعملية ملغاة والاحتفاظ بسجل تدقيق كامل للرجوع إليه في أي وقت.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button
                type="button"
                variant="destructive"
                disabled={isRollingBack || !rollbackReasonInput.trim()}
                onClick={handleConfirmRollback}
                className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer h-10"
              >
                <RotateCcw className="w-4 h-4 ml-1.5" />
                <span>{isRollingBack ? 'جاري العكس...' : 'تأكيد التراجع وعكس الرصيد'}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTransactionToRollback(null)}
                className="cursor-pointer h-10 px-4"
              >
                إلغاء
              </Button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Fast Balance Transfer Modal */}
      <FastBalanceTransferModal
        isOpen={isFastTransferModalOpen}
        onClose={() => setIsFastTransferModalOpen(false)}
      />
    </div>
  );
};
