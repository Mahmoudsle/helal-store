import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { FawryServiceType, FawryTransaction, Account, Customer, Supplier } from '../types';
import {
  Zap,
  Smartphone,
  Receipt,
  CreditCard,
  Building2,
  CheckCircle2,
  HelpCircle,
  Plus,
  ArrowRightLeft,
  Banknote,
  ShieldCheck,
  RefreshCw,
  Landmark,
  Layers,
  History,
  Edit3,
  Sliders,
  X,
  Search,
  Printer,
  Calendar,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  TrendingUp,
  DollarSign,
  Clock,
  Phone,
  FileText,
  UploadCloud,
  Check,
  AlertCircle,
  Filter,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import {
  fawryIntegrationService,
  FawryStatementRecord,
  StatementParseResult,
  ReconciliationReport,
  ReconciliationMatchItem,
} from '../services/fawryIntegrationService';

export const FawryView: React.FC = () => {
  const {
    accounts,
    addAccount,
    fawryTransactions,
    fawrySystem,
    updateFawryAccountBalance,
    currentUser,
    executeFawryService,
    executeFawryInternalTransfer,
    executeRepresentativeRecharge,
    executeVisaCashOut,
    calculateCommission,
    customers,
    suppliers,
  } = useStore();

  const [activeFawryTab, setActiveFawryTab] = useState<'overview' | 'services' | 'visa' | 'transfers' | 'history' | 'reconciliation'>('overview');

  // Reconciliation & Statement Import state
  const [statementText, setStatementText] = useState('');
  const [statementFileName, setStatementFileName] = useState('');
  const [parsedStatement, setParsedStatement] = useState<StatementParseResult | null>(null);
  const [reconciliationReport, setReconciliationReport] = useState<ReconciliationReport | null>(null);
  const [reconciliationFilter, setReconciliationFilter] = useState<'all' | 'MATCHED' | 'AMOUNT_DISCREPANCY' | 'MISSING_IN_STORE' | 'MISSING_IN_FAWRY' | 'FAILED_OR_PENDING'>('all');
  const [isImporting, setIsImporting] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [fawryConfig, setFawryConfig] = useState<any>(null);

  // Link to independent Fawry accounts
  const mainAccount = fawrySystem.main;
  const hawaAccount = fawrySystem.hawa;
  const cashoutAccount = fawrySystem.cashout;
  const yellowAccount = fawrySystem.yellowCard;

  // Cash and InstaPay accounts
  const cashAccount = useMemo(() => accounts.find((a: Account) => a.id === 'acc_cash' || a.type === 'cash'), [accounts]);
  const instapayAccounts = useMemo(() => accounts.filter((a: Account) => a.type === 'instapay'), [accounts]);

  // Notifications
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reconciliation modal state
  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);
  const [reconcileTargetKey, setReconcileTargetKey] = useState<'main' | 'hawa' | 'cashout' | 'yellow_card'>('main');
  const [reconcileNewBal, setReconcileNewBal] = useState<string>('');

  // Receipt modal state
  const [receiptTx, setReceiptTx] = useState<FawryTransaction | null>(null);

  // History search and filter
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyAccountFilter, setHistoryAccountFilter] = useState('all');
  const [historyServiceFilter, setHistoryServiceFilter] = useState('all');

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setErrorMsg(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const showError = (msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(null), 4000);
  };

  const openReconcileModal = (key: 'main' | 'hawa' | 'cashout' | 'yellow_card') => {
    setReconcileTargetKey(key);
    setReconcileNewBal(fawrySystem[key].balance.toString());
    setIsReconcileModalOpen(true);
  };

  const handleReconcileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(reconcileNewBal);
    if (isNaN(val)) {
      showError('يرجى إدخال مبلغ رصيد صحيح.');
      return;
    }
    if (reconcileTargetKey !== 'main' && val < 0) {
      showError('وفق قواعد فوري المؤكدة: الحساب الرئيسي فقط هو المسموح له بالسالب.');
      return;
    }
    updateFawryAccountBalance(reconcileTargetKey, val);
    showSuccess(`تم تعديل ومطابقة رصيد حساب «${fawrySystem[reconcileTargetKey].name}» إلى ${val.toLocaleString()} ج.م بنجاح.`);
    setIsReconcileModalOpen(false);
    setReconcileNewBal('');
  };

  // Helper to initialize the 4 Fawry accounts if they don't all exist
  const handleInitializeFawryAccounts = () => {
    if (!mainAccount) {
      addAccount({
        name: 'فوري – الحساب الرئيسي',
        type: 'fawry_main',
        initialBalance: 0,
        notes: 'الحساب الرئيسي لشحن الرصيد والباقات والفواتير والأقساط',
        color: '#f59e0b',
      });
    }
    if (!hawaAccount) {
      addAccount({
        name: 'فوري – كارت هوا',
        type: 'fawry_hawa',
        initialBalance: 0,
        notes: 'مخصص لعمليات الكروت مع إمكانية السحب من الرئيسي عند نقص الرصيد',
        color: '#06b6d4',
      });
    }
    if (!cashoutAccount) {
      addAccount({
        name: 'فوري – كاش أوت ومشتريات',
        type: 'fawry_cashout',
        initialBalance: 0,
        notes: 'مخصص لعمليات سحب الفيزا والمشتريات POS',
        color: '#8b5cf6',
      });
    }
    if (!yellowAccount) {
      addAccount({
        name: 'فوري – الكارت الأصفر',
        type: 'fawry_yellow',
        initialBalance: 0,
        notes: 'يستقبل تحويلات كاش أوت ويدعم سحب ATM وإيداعها في الخزنة',
        color: '#eab308',
      });
    }
    showSuccess('تم تهيئة وتأكيد حسابات فوري الأربعة المستقلة بنجاح.');
  };

  // --- 1. Standard Services State ---
  const [selectedServiceAccount, setSelectedServiceAccount] = useState<string>(mainAccount?.id || '');
  const [serviceType, setServiceType] = useState<FawryServiceType>('recharge');
  const [serviceTitle, setServiceTitle] = useState('شحن رصيد وباقات');
  const [amount, setAmount] = useState('');
  const [collectedFromCustomer, setCollectedFromCustomer] = useState('');
  const [fawryFeeCost, setFawryFeeCost] = useState('');
  const [shopCommission, setShopCommission] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [serviceCashAccount, setServiceCashAccount] = useState<string>(cashAccount?.id || 'acc_cash');
  const [serviceNotes, setServiceNotes] = useState('');
  const [useHawaFallbackToMain, setUseHawaFallbackToMain] = useState(false);

  // Auto-apply commission rule for services
  const handleAmountChange = (newAmtStr: string) => {
    setAmount(newAmtStr);
    const amt = parseFloat(newAmtStr) || 0;
    const ruleRes = calculateCommission({
      serviceCategory: 'fawry',
      operationType: 'cash_in',
      amount: amt,
      accountId: selectedServiceAccount || undefined,
    });
    const comm = ruleRes.commission > 0 ? ruleRes.commission : (parseFloat(shopCommission) || 5);
    setShopCommission(comm.toString());
    setCollectedFromCustomer((amt + comm).toString());
  };

  const handleExecuteService = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount) || 0;
    if (amt <= 0) {
      showError('يرجى إدخال مبلغ صحيح للعملية.');
      return;
    }

    let debitAccountId = selectedServiceAccount || mainAccount?.id || '';
    const debitAccount = accounts.find((a: Account) => a.id === debitAccountId);

    if (!debitAccount) {
      showError('يرجى تحديد حساب فوري للخصم منه.');
      return;
    }

    if (debitAccount.balance < amt) {
      if (debitAccount.id === hawaAccount?.id && useHawaFallbackToMain && mainAccount) {
        if (mainAccount.balance < amt) {
          showError(`رصيد كارت هوا (${debitAccount.balance} ج) ورصيد الحساب الرئيسي (${mainAccount.balance} ج) لا يكفيان لتنفيذ العملية بمبلغ ${amt} ج.`);
          return;
        }
        debitAccountId = mainAccount.id;
      } else {
        showError(`رصيد حساب فوري (${debitAccount.name}) غير كافٍ. الرصيد الحالي: ${debitAccount.balance} ج.م.`);
        return;
      }
    }

    executeFawryService({
      serviceType,
      serviceTitle,
      amount: amt,
      collectedFromCustomer: parseFloat(collectedFromCustomer) || amt,
      fawryFeeCost: parseFloat(fawryFeeCost) || 0,
      shopCommission: parseFloat(shopCommission) || 0,
      referenceNumber,
      accountId: debitAccountId,
      cashAccountId: serviceCashAccount || 'acc_cash',
      notes: serviceNotes + (debitAccountId === mainAccount?.id && debitAccount.id === hawaAccount?.id ? ' [تم الخصم من الحساب الرئيسي لعدم كفاية رصيد كارت هوا]' : ''),
    });

    showSuccess(`تم تنفيذ عملية فوري بنجاح برقم مرجع: ${referenceNumber || 'تم التوثيق'}`);
    setAmount('');
    setCollectedFromCustomer('');
    setFawryFeeCost('');
    setShopCommission('');
    setReferenceNumber('');
    setServiceNotes('');
  };

  // --- 2. Visa Cash-Out State ---
  const [visaScenario, setVisaScenario] = useState<'above_amount' | 'from_amount' | 'instapay_payout'>('above_amount');
  const [visaBaseAmount, setVisaBaseAmount] = useState('');
  const [visaMachineFee, setVisaMachineFee] = useState('');
  const [visaCommission, setVisaCommission] = useState('');
  const [visaPayoutAccountId, setVisaPayoutAccountId] = useState(cashAccount?.id || 'acc_cash');
  const [visaRef, setVisaRef] = useState('');
  const [visaCustomerName, setVisaCustomerName] = useState('');
  const [visaCustomerId, setVisaCustomerId] = useState('');
  const [visaNotes, setVisaNotes] = useState('');

  // Update Visa calculations dynamically
  const handleVisaBaseChange = (amtStr: string) => {
    setVisaBaseAmount(amtStr);
    const amt = parseFloat(amtStr) || 0;
    const mf = Math.ceil(amt / 1000) * 6;
    setVisaMachineFee(mf.toString());

    const ruleRes = calculateCommission({
      serviceCategory: 'visa_cash_out',
      operationType: 'cash_out',
      amount: amt,
      customerId: visaCustomerId || undefined,
    });
    if (ruleRes.commission > 0) {
      setVisaCommission(ruleRes.commission.toString());
    } else {
      setVisaCommission((Math.ceil(amt / 1000) * 15).toString());
    }
  };

  const baseNum = parseFloat(visaBaseAmount) || 0;
  const commNum = parseFloat(visaCommission) || 0;
  const clientReceives =
    visaScenario === 'above_amount'
      ? baseNum
      : visaScenario === 'from_amount'
      ? Math.max(0, baseNum - commNum)
      : baseNum;

  const machineDebits = visaScenario === 'above_amount' ? baseNum + commNum : baseNum;

  const handleExecuteVisaCashOut = (e: React.FormEvent) => {
    e.preventDefault();
    if (baseNum <= 0) {
      showError('يرجى إدخال مبلغ سحب صحيح.');
      return;
    }

    if (!cashoutAccount) {
      showError('حساب «كاش أوت ومشتريات» غير مهيأ. يرجى تهيئة حسابات فوري أولاً.');
      return;
    }

    const payoutAcc = accounts.find((a: Account) => a.id === visaPayoutAccountId);
    if (!payoutAcc || payoutAcc.balance < clientReceives) {
      showError(`رصيد الحساب المختار لتسليم النقدية (${payoutAcc?.name || ''}) غير كافٍ لتسليم مبلغ ${clientReceives} ج.م للعميل.`);
      return;
    }

    executeVisaCashOut({
      cashoutAccountId: cashoutAccount.id,
      payoutAccountId: visaPayoutAccountId,
      scenario: visaScenario,
      baseAmount: baseNum,
      machineFee: parseFloat(visaMachineFee) || 0,
      shopCommission: commNum,
      clientReceivesAmount: clientReceives,
      referenceNumber: visaRef,
      customerName: visaCustomerName || undefined,
      customerId: visaCustomerId || undefined,
      notes: visaNotes || undefined,
    });

    showSuccess(`تم تنفيذ عملية سحب الفيزا بنجاح: زاد حساب كاش أوت بمبلغ ${machineDebits} ج، وسلم للعميل ${clientReceives} ج، وأرباح المحل ${commNum} ج.`);
    setVisaBaseAmount('');
    setVisaMachineFee('');
    setVisaCommission('');
    setVisaCustomerName('');
    setVisaCustomerId('');
    setVisaRef('');
    setVisaNotes('');
  };

  // --- 3. Internal Transfers State ---
  const [transferFromId, setTransferFromId] = useState(cashoutAccount?.id || '');
  const [transferToId, setTransferToId] = useState(mainAccount?.id || '');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferFee, setTransferFee] = useState('');
  const [transferNotes, setTransferNotes] = useState('');

  // Representative Recharge State
  const [repBeneficiaryId, setRepBeneficiaryId] = useState(mainAccount?.id || '');
  const [repAmount, setRepAmount] = useState('');
  const [repPaymentStatus, setRepPaymentStatus] = useState<'paid_cash' | 'due_to_supplier'>('paid_cash');
  const [repSupplierId, setRepSupplierId] = useState('');
  const [repName, setRepName] = useState('');
  const [repNotes, setRepNotes] = useState('');

  const handleExecuteInternalTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(transferAmount) || 0;
    const fee = parseFloat(transferFee) || 0;
    if (amt <= 0) {
      showError('يرجى تحديد مبلغ صحيح للتحويل.');
      return;
    }
    if (transferFromId === transferToId) {
      showError('لا يمكن التحويل لنفس الحساب.');
      return;
    }

    const isYellowToMain = transferFromId === yellowAccount?.id && transferToId === mainAccount?.id;
    const isCashoutToYellow = transferFromId === cashoutAccount?.id && transferToId === yellowAccount?.id;
    const isCashoutToMain = transferFromId === cashoutAccount?.id && transferToId === mainAccount?.id;
    const isCashoutToHawa = transferFromId === cashoutAccount?.id && transferToId === hawaAccount?.id;
    const isMainToHawa = transferFromId === mainAccount?.id && transferToId === hawaAccount?.id;

    const isAllowedPath = isYellowToMain || isCashoutToYellow || isCashoutToMain || isCashoutToHawa || isMainToHawa;
    if (!isAllowedPath) {
      showError('مسار التحويل غير مسموح به وفق قواعد الماكينة المؤكدة.');
      return;
    }

    const effectiveFee = isYellowToMain ? 0 : fee;
    const fromAcc = accounts.find((a: Account) => a.id === transferFromId);
    const allowsNegative = fromAcc?.id === mainAccount?.id;
    if (!allowsNegative && (!fromAcc || fromAcc.balance < (amt + effectiveFee))) {
      showError(`رصيد الحساب المحول منه (${fromAcc?.name}) لا يكفي للتحويل. الرصيد الحالي: ${fromAcc?.balance || 0} ج.م.`);
      return;
    }

    executeFawryInternalTransfer({
      fromAccountId: transferFromId,
      toAccountId: transferToId,
      amount: amt,
      fee: effectiveFee,
      notes: transferNotes || undefined,
    });

    showSuccess(`تم التحويل الداخلي بمبلغ ${amt} ج.م بنجاح وفق المسار المعتمد (لا يُحسب مبيعات أو أرباح).`);
    setTransferAmount('');
    setTransferFee('0');
    setTransferNotes('');
  };

  const handleExecuteRepRecharge = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(repAmount) || 0;
    if (amt <= 0) {
      showError('يرجى تحديد مبلغ شحن صحيح من المندوب.');
      return;
    }

    const benAcc = accounts.find((a: Account) => a.id === repBeneficiaryId);
    if (!benAcc) {
      showError('يرجى تحديد الحساب المستفيد للشحن (الرئيسي أو كارت وهوا).');
      return;
    }

    if (repPaymentStatus === 'paid_cash') {
      if (!cashAccount || cashAccount.balance < amt) {
        showError(`رصيد خزنة المحل النقدية (${cashAccount?.balance || 0} ج.م) لا يكفي لسداد ${amt} ج.م للمندوب كاش.`);
        return;
      }
    }

    executeRepresentativeRecharge({
      beneficiaryAccountId: repBeneficiaryId,
      amount: amt,
      paymentStatus: repPaymentStatus,
      representativeName: repName,
      supplierId: repPaymentStatus === 'due_to_supplier' ? repSupplierId || undefined : undefined,
      notes: repNotes || undefined,
    });

    showSuccess(`تم شحن رصيد ${benAcc.name} بمبلغ ${amt} ج.م من المندوب بنجاح (${repPaymentStatus === 'paid_cash' ? 'سداد كاش من الخزنة' : 'مستحق آجل'}).`);
    setRepAmount('');
    setRepNotes('');
  };

  // Filtered Fawry Transactions
  const filteredFawryTransactions = useMemo(() => {
    return fawryTransactions.filter((tx: FawryTransaction) => {
      if (historyAccountFilter !== 'all' && tx.accountId !== historyAccountFilter) {
        return false;
      }
      if (historyServiceFilter !== 'all' && tx.serviceType !== historyServiceFilter) {
        return false;
      }
      if (historySearchQuery.trim()) {
        const q = historySearchQuery.toLowerCase().trim();
        const titleMatch = tx.serviceTitle?.toLowerCase().includes(q);
        const refMatch = tx.referenceNumber?.toLowerCase().includes(q);
        const notesMatch = tx.notes?.toLowerCase().includes(q);
        const amtMatch = tx.amount.toString().includes(q);
        if (!titleMatch && !refMatch && !notesMatch && !amtMatch) return false;
      }
      return true;
    });
  }, [fawryTransactions, historyAccountFilter, historyServiceFilter, historySearchQuery]);

  const handlePrintReceipt = (tx: FawryTransaction) => {
    setReceiptTx(tx);
  };

  const triggerDirectPrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-transparent flex items-center justify-center shrink-0">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">نظام ماكينة فوري والخدمات المالية</h1>
              <Badge variant="warning" className="text-xs">4 حسابات مستقلة</Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              الحساب الرئيسي، كارت هوا، كاش أوت، والكارت الأصفر • سحب الفيزا بالحالات الـ 3 وسجل معاملات متطابق
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(!mainAccount || !hawaAccount || !cashoutAccount || !yellowAccount) && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleInitializeFawryAccounts}
              className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 ml-1.5" />
              <span>تهيئة الحسابات الـ 4</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openReconcileModal('main')}
            className="cursor-pointer border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300"
          >
            <Sliders className="w-4 h-4 ml-1.5" />
            <span>تسوية ومطابقة الرصيد</span>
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

      {/* Fawry Independent Liquidity Summary (3 Cards) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 rounded-lg">
              <Layers className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">هيكل سيولة نظام فوري المستقل</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                منفصل كلياً عن المحافظ الإلكترونية ونقدية الخزنة • يوضح حقيقة أرصدة الماكينة والكارت الأصفر
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openReconcileModal('main')}
            className="text-xs h-8 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 ml-1 text-amber-600" />
            <span>مطابقة تقرير الماكينة</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Card 1: Operational Balance */}
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
            <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1 font-bold">
              سيولة الماكينة التشغيلية (3 حسابات داخلية):
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {fawrySystem.totalOperationalBalance.toLocaleString()}
              </span>
              <span className="text-xs text-slate-500">ج.م</span>
            </div>
            <span className="text-[11px] text-slate-400 mt-1 block">
              (الرئيسي + كارت وهوا + الكاش أوت)
            </span>
          </div>

          {/* Card 2: Yellow Card Balance */}
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
            <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1 font-bold">
              رصيد الكارت الأصفر (حساب بنكي خارجي):
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono">
                {fawrySystem.totalYellowCardBalance.toLocaleString()}
              </span>
              <span className="text-xs text-slate-500">ج.م</span>
            </div>
            <span className="text-[11px] text-slate-400 mt-1 block">
              مرتبط بفوري وسحب ATM • 0 رسوم تحويل للرئيسي
            </span>
          </div>

          {/* Card 3: Total Fawry Liquidity */}
          <div className="bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 shadow-2xs">
            <span className="text-xs text-amber-900 dark:text-amber-200 block mb-1 font-bold">
              إجمالي سيولة فوري للمحل (تشغيلي + أصفر):
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {fawrySystem.totalFawryLiquidity.toLocaleString()}
              </span>
              <span className="text-xs text-amber-700 font-bold">ج.م</span>
            </div>
            <span className="text-[11px] text-amber-800 dark:text-amber-400 mt-1 block">
              أصول ومستحقات نقدية مستقلة تماماً للمحل
            </span>
          </div>
        </div>
      </div>

      {/* The 4 Fawry Accounts Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <span>الحسابات الأربعة المستقلة لمنظومة فوري:</span>
          </h3>
          <span className="text-[11px] text-slate-500">الحساب الرئيسي فقط يسمح بالرصيد السالب</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {/* 1. الحساب الرئيسي */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs hover:border-amber-400 transition">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="warning" className="text-[11px]">1. الحساب الرئيسي</Badge>
                <button
                  type="button"
                  onClick={() => openReconcileModal('main')}
                  title="تسوية رصيد الرئيسي"
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-amber-600 rounded-lg transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                فواتير، مرافق عامة، كهرباء، محافظ، أقساط
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className={`text-xl font-black font-mono ${
                  mainAccount.balance < 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'
                }`}>
                  {mainAccount.balance.toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">ج.م</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">تغذية: كاش أوت / أصفر</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedServiceAccount(mainAccount.id);
                  setActiveFawryTab('services');
                }}
                className="text-amber-600 dark:text-amber-400 font-bold hover:underline cursor-pointer"
              >
                تنفيذ خدمة
              </button>
            </div>
          </div>

          {/* 2. كارت وهوا */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs hover:border-cyan-400 transition">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="info" className="text-[11px]">2. كارت والهوا</Badge>
                <button
                  type="button"
                  onClick={() => openReconcileModal('hawa')}
                  title="تسوية رصيد كارت وهوا"
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-cyan-600 rounded-lg transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                شحن كروت الرصيد، الباقات، التحويلات
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  {hawaAccount.balance.toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">ج.م</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">ممنوع السالب</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedServiceAccount(hawaAccount.id);
                  setActiveFawryTab('services');
                }}
                className="text-cyan-600 dark:text-cyan-400 font-bold hover:underline cursor-pointer"
              >
                شحن كارت
              </button>
            </div>
          </div>

          {/* 3. الكاش أوت */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs hover:border-violet-400 transition">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="secondary" className="text-[11px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800">3. كاش أوت ومشتريات</Badge>
                <button
                  type="button"
                  onClick={() => openReconcileModal('cashout')}
                  title="تسوية رصيد كاش أوت"
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-violet-600 rounded-lg transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                سحب الفيزا ومحافظ العملاء POS
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  {cashoutAccount.balance.toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">ج.م</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">يحول لأصفر/رئيسي</span>
              <button
                type="button"
                onClick={() => setActiveFawryTab('visa')}
                className="text-violet-600 dark:text-violet-400 font-bold hover:underline cursor-pointer"
              >
                سحب فيزا POS
              </button>
            </div>
          </div>

          {/* 4. الكارت الأصفر */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs hover:border-amber-400 transition">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="warning" className="text-[11px]">4. الكارت الأصفر</Badge>
                <button
                  type="button"
                  onClick={() => openReconcileModal('yellow_card')}
                  title="تسوية رصيد الكارت الأصفر"
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-amber-600 rounded-lg transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                حساب بنكي خارجي وسحب ATM
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  {yellowAccount.balance.toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">ج.م</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">تحويل 0 رسوم</span>
              <button
                type="button"
                onClick={() => {
                  setTransferFromId(yellowAccount.id);
                  setTransferToId(mainAccount.id);
                  setActiveFawryTab('transfers');
                }}
                className="text-amber-600 dark:text-amber-400 font-bold hover:underline cursor-pointer"
              >
                تحويل للرئيسي
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveFawryTab('overview')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFawryTab === 'overview' || activeFawryTab === 'services'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          نظرة عامة والخدمات
        </button>

        <button
          type="button"
          onClick={() => setActiveFawryTab('visa')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFawryTab === 'visa'
              ? 'bg-violet-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          سحب الفيزا POS (الحالات الـ 3)
        </button>

        <button
          type="button"
          onClick={() => setActiveFawryTab('transfers')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFawryTab === 'transfers'
              ? 'bg-cyan-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          التحويلات بين حسابات فوري و ATM
        </button>

        <button
          type="button"
          onClick={() => setActiveFawryTab('history')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFawryTab === 'history'
              ? 'bg-slate-800 text-white dark:bg-slate-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          سجل الحركات والتحويلات
        </button>

        <button
          type="button"
          onClick={() => setActiveFawryTab('reconciliation')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
            activeFawryTab === 'reconciliation'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          المطابقة والربط الخارجي
        </button>
      </div>

      {/* Tab 1: Standard Services */}
      {(activeFawryTab === 'overview' || activeFawryTab === 'services') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleExecuteService} className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-600" />
                <span>تنفيذ عملية فوري (شحن / باقات / فواتير / أقساط)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                يُخصم المبلغ من حساب فوري المختار ويستلم الكاش بالدرج مع تسجيل العمولة كأرباح نشاط.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  حساب فوري المخصوم منه *
                </label>
                <select
                  value={selectedServiceAccount}
                  onChange={(e) => setSelectedServiceAccount(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  required
                >
                  {mainAccount && (
                    <option value={mainAccount.id}>
                      {mainAccount.name} (رصيد: {mainAccount.balance.toLocaleString()} ج.م)
                    </option>
                  )}
                  {hawaAccount && (
                    <option value={hawaAccount.id}>
                      {hawaAccount.name} (رصيد: {hawaAccount.balance.toLocaleString()} ج.م)
                    </option>
                  )}
                  {accounts
                    .filter((a: Account) => a.id !== mainAccount?.id && a.id !== hawaAccount?.id && a.type.startsWith('fawry'))
                    .map((a: Account) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  نوع الخدمة *
                </label>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value as FawryServiceType)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-amber-500"
                >
                  <option value="recharge">شحن رصيد وكروت فكة</option>
                  <option value="package_renewal">تجديد باقات فليكس وإنترنت</option>
                  <option value="bill_payment">دفع فاتورة (كهرباء / مياه / غاز / هاتف)</option>
                  <option value="installment">سداد أقساط (فاليو / أمان / كاش باشا)</option>
                  <option value="other">خدمات أخرى</option>
                </select>
              </div>
            </div>

            {/* Hawa fallback option */}
            {selectedServiceAccount === hawaAccount?.id && (
              <div className="bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 rounded-xl p-3 flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id="hawaFallback"
                  checked={useHawaFallbackToMain}
                  onChange={(e) => setUseHawaFallbackToMain(e.target.checked)}
                  className="w-4 h-4 rounded text-cyan-600 border-slate-300 cursor-pointer"
                />
                <label htmlFor="hawaFallback" className="text-xs font-bold text-cyan-900 dark:text-cyan-200 cursor-pointer">
                  في حالة عدم كفاية رصيد كارت هوا، اخصم تلقائياً من الحساب الرئيسي وفق طريقة تشغيل الماكينة
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                بيان أو عنوان الخدمة
              </label>
              <input
                type="text"
                value={serviceTitle}
                onChange={(e) => setServiceTitle(e.target.value)}
                placeholder="مثال: شحن فودافون فكة / فاتورة كهرباء"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المبلغ المخصوم (ج.م) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  عمولة المحل (ربح) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={shopCommission}
                  onChange={(e) => {
                    setShopCommission(e.target.value);
                    const amt = parseFloat(amount) || 0;
                    const comm = parseFloat(e.target.value) || 0;
                    setCollectedFromCustomer((amt + comm).toString());
                  }}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المحصل من العميل كاش *
                </label>
                <input
                  type="number"
                  step="any"
                  value={collectedFromCustomer}
                  onChange={(e) => setCollectedFromCustomer(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم المرجع (إيصال الماكينة)
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="رقم مرجع فوري"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  خزنة استلام الكاش
                </label>
                <select
                  value={serviceCashAccount}
                  onChange={(e) => setServiceCashAccount(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-500"
                >
                  {cashAccount && <option value={cashAccount.id}>{cashAccount.name}</option>}
                  {accounts
                    .filter((a: Account) => a.id !== cashAccount?.id && a.type === 'cash')
                    .map((a: Account) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ملاحظات
              </label>
              <input
                type="text"
                value={serviceNotes}
                onChange={(e) => setServiceNotes(e.target.value)}
                placeholder="رقم الهاتف المشحون له أو ملاحظات إضافية"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>

            <Button
              type="submit"
              variant="default"
              size="lg"
              className="w-full bg-amber-600 hover:bg-amber-700 text-white cursor-pointer font-bold"
            >
              <CheckCircle2 className="w-5 h-5 ml-2" />
              <span>تأكيد وتنفيذ عملية فوري</span>
            </Button>
          </form>

          {/* Quick Guide */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <HelpCircle className="w-4 h-4 text-amber-600" />
                <span>دليل تشغيل حسابات فوري</span>
              </h3>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 list-disc list-inside">
                <li><strong className="text-slate-800 dark:text-slate-200">الرئيسي:</strong> للشحن، الباقات، ودفع الفواتير والأقساط.</li>
                <li><strong className="text-slate-800 dark:text-slate-200">كارت هوا:</strong> مخصص للكروت، وعند نقص الرصيد يدعم الخصم من الرئيسي تلقائياً.</li>
                <li><strong className="text-slate-800 dark:text-slate-200">كاش أوت:</strong> يستقبل مبالغ سحب الفيزا ويسلم الكاش من الخزنة.</li>
                <li><strong className="text-slate-800 dark:text-slate-200">الكارت الأصفر:</strong> يستقبل من كاش أوت، ويسحب كاش ATM ليودع بالخزنة.</li>
                <li><strong className="text-amber-600 font-bold">تنبيه:</strong> التحويلات بين حسابات فوري لا تُحسب أرباحاً أو مبيعات مطلقاً.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Visa Cash-Out Section */}
      {activeFawryTab === 'visa' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleExecuteVisaCashOut} className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-violet-600" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">سحب فيزا POS عبر ماكينة فوري</h2>
              </div>
              <Badge variant="secondary" className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800">
                كاش أوت: {(cashoutAccount?.balance || 0).toLocaleString()} ج.م
              </Badge>
            </div>

            {/* Scenario Picker */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                طريقة احتساب العمولة والتسليم للعميل *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setVisaScenario('above_amount')}
                  className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                    visaScenario === 'above_amount'
                      ? 'bg-violet-50 border-violet-500 text-violet-900 dark:bg-violet-950/40 dark:border-violet-500 dark:text-white shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold text-violet-700 dark:text-violet-300 mb-1">الحالة 1: العمولة فوق المبلغ</div>
                  <div className="text-[11px] text-slate-500">العميل يستلم المبلغ كاملاً والماكينة تخصم المبلغ + العمولة.</div>
                </button>

                <button
                  type="button"
                  onClick={() => setVisaScenario('from_amount')}
                  className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                    visaScenario === 'from_amount'
                      ? 'bg-violet-50 border-violet-500 text-violet-900 dark:bg-violet-950/40 dark:border-violet-500 dark:text-white shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold text-violet-700 dark:text-violet-300 mb-1">الحالة 2: العمولة من نفس المبلغ</div>
                  <div className="text-[11px] text-slate-500">الماكينة تخصم المبلغ والعميل يستلم الصافي بعد خصم العمولة.</div>
                </button>

                <button
                  type="button"
                  onClick={() => setVisaScenario('instapay_payout')}
                  className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                    visaScenario === 'instapay_payout'
                      ? 'bg-violet-50 border-violet-500 text-violet-900 dark:bg-violet-950/40 dark:border-violet-500 dark:text-white shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold text-violet-700 dark:text-violet-300 mb-1">الحالة 3: تسليم عبر إنستاباي</div>
                  <div className="text-[11px] text-slate-500">سحب على الماكينة والتحويل للعميل من محفظة إنستاباي.</div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  مبلغ السحب الأساسي (ج.م) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={visaBaseAmount}
                  onChange={(e) => handleVisaBaseChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-slate-900 dark:text-white outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  عمولة المحل (ربح المحل) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={visaCommission}
                  onChange={(e) => setVisaCommission(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رسوم فوري من بطاقة العميل
                </label>
                <input
                  type="number"
                  step="any"
                  value={visaMachineFee}
                  onChange={(e) => setVisaMachineFee(e.target.value)}
                  placeholder="0.00"
                  title="تخصم مباشرة من بطاقة العميل ولا تسجل كمصروف للمحل"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-slate-600 dark:text-slate-400 outline-none focus:border-violet-500"
                />
              </div>
            </div>

            {/* Payout Account Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  الحساب المسلم منه المبلغ للعميل *
                </label>
                <select
                  value={visaPayoutAccountId}
                  onChange={(e) => setVisaPayoutAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
                >
                  {cashAccount && (
                    <option value={cashAccount.id}>
                      {cashAccount.name} (رصيد: {cashAccount.balance.toLocaleString()} ج.م)
                    </option>
                  )}
                  {instapayAccounts.map((a: Account) => (
                    <option key={a.id} value={a.id}>
                      {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                    </option>
                  ))}
                  {accounts
                    .filter((a: Account) => a.id !== cashAccount?.id && !instapayAccounts.some((i: Account) => i.id === a.id))
                    .map((a: Account) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (رصيد: {a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم مرجع إيصال الماكينة
                </label>
                <input
                  type="text"
                  value={visaRef}
                  onChange={(e) => setVisaRef(e.target.value)}
                  placeholder="رقم مرجع العملية"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-violet-500"
                />
              </div>
            </div>

            {/* Customer Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اختيار عميل مسجل (اختياري)
                </label>
                <select
                  value={visaCustomerId}
                  onChange={(e) => {
                    setVisaCustomerId(e.target.value);
                    const cust = customers.find((c: Customer) => c.id === e.target.value);
                    if (cust) setVisaCustomerName(cust.name);
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-violet-500"
                >
                  <option value="">عميل غير مسجل / كاش</option>
                  {customers.map((c: Customer) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اسم العميل المستلم
                </label>
                <input
                  type="text"
                  value={visaCustomerName}
                  onChange={(e) => setVisaCustomerName(e.target.value)}
                  placeholder="اسم العميل"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-violet-500"
                />
              </div>
            </div>

            {/* Accounting Balance Summary Box */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="font-bold text-slate-800 dark:text-slate-200 mb-1">المطابقة المحاسبية للعملية:</div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">حساب كاش أوت ومشتريات سيزيد بمبلغ:</span>
                <span className="font-bold text-violet-600 dark:text-violet-400 font-mono">+{machineDebits} ج.م</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">الحساب المسلم منه (الخزنة / إنستاباي) سينقص بمبلغ:</span>
                <span className="font-bold text-rose-600 dark:text-rose-400 font-mono">-{clientReceives} ج.م</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-900 dark:text-white font-bold">صافي عمولة وأرباح المحل:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">+{commNum} ج.م</span>
              </div>
            </div>

            <Button
              type="submit"
              variant="default"
              size="lg"
              className="w-full bg-violet-600 hover:bg-violet-700 text-white cursor-pointer font-bold"
            >
              <CheckCircle2 className="w-5 h-5 ml-2" />
              <span>تنفيذ عملية سحب الفيزا وتحديث الأرصدة</span>
            </Button>
          </form>

          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <h3 className="font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
                شروط ضبط سحب الفيزا:
              </h3>
              <p>• <strong>فصل رسوم فوري:</strong> لا تُسجل رسوم فوري المفروضة على بطاقة العميل كمصروف للمحل.</p>
              <p>• <strong>منع تكرار العمولة:</strong> تُسجل عمولة المحل مرة واحدة بصورة مستقلة بدون مضاعفة.</p>
              <p>• <strong>تحويل الرصيد:</strong> رصيد كاش أوت يمكن تحويله لاحقاً إلى الحساب الرئيسي أو الكارت الأصفر لسحبه عبر ATM.</p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Internal Transfers & Rep Recharge */}
      {activeFawryTab === 'transfers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Internal Transfer */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-cyan-600" />
                <span>التحويل الداخلي بين حسابات فوري</span>
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-2 p-2.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-cyan-800 dark:text-cyan-300 mb-1">المسارات المعتمدة حصراً:</div>
                <ul className="text-[11px] space-y-0.5 list-disc list-inside">
                  <li>الكارت الأصفر ← الرئيسي فقط (دون رسوم)</li>
                  <li>الكاش أوت ← الكارت الأصفر أو الرئيسي أو كارت وهوا</li>
                  <li>الرئيسي ← كارت وهوا</li>
                </ul>
              </div>
            </div>

            <form onSubmit={handleExecuteInternalTransfer} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">من حساب</label>
                  <select
                    value={transferFromId}
                    onChange={(e) => {
                      const from = e.target.value;
                      setTransferFromId(from);
                      if (from === yellowAccount?.id) {
                        setTransferToId(mainAccount?.id || '');
                        setTransferFee('0');
                      } else if (from === mainAccount?.id) {
                        setTransferToId(hawaAccount?.id || '');
                      } else if (from === cashoutAccount?.id) {
                        setTransferToId(mainAccount?.id || '');
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                  >
                    {cashoutAccount && <option value={cashoutAccount.id}>الكاش أوت ({cashoutAccount.balance} ج)</option>}
                    {mainAccount && <option value={mainAccount.id}>الرئيسي ({mainAccount.balance} ج)</option>}
                    {yellowAccount && <option value={yellowAccount.id}>الكارت الأصفر ({yellowAccount.balance} ج)</option>}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">إلى حساب</label>
                  <select
                    value={transferToId}
                    onChange={(e) => setTransferToId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                  >
                    {transferFromId === yellowAccount?.id ? (
                      mainAccount && <option value={mainAccount.id}>الحساب الرئيسي (المسار المعتمد - دون رسوم)</option>
                    ) : transferFromId === mainAccount?.id ? (
                      hawaAccount && <option value={hawaAccount.id}>كارت والهوا (المسار المعتمد)</option>
                    ) : (
                      <>
                        {mainAccount && <option value={mainAccount.id}>الحساب الرئيسي ({mainAccount.balance} ج)</option>}
                        {yellowAccount && <option value={yellowAccount.id}>الكارت الأصفر ({yellowAccount.balance} ج)</option>}
                        {hawaAccount && <option value={hawaAccount.id}>كارت والهوا ({hawaAccount.balance} ج)</option>}
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">مبلغ التحويل (ج.م) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-bold font-mono text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رسوم التحويل (ج.م)
                    {transferFromId === yellowAccount?.id && <span className="text-emerald-600 mr-1">(0 ج.م تلقائياً)</span>}
                  </label>
                  <input
                    type="number"
                    step="any"
                    disabled={transferFromId === yellowAccount?.id}
                    value={transferFromId === yellowAccount?.id ? '0' : transferFee}
                    onChange={(e) => setTransferFee(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none focus:border-cyan-500 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ملاحظات التحويل</label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="ملاحظات توثيقية"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                />
              </div>

              <Button
                type="submit"
                variant="default"
                className="w-full bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer font-bold"
              >
                تنفيذ التحويل الداخلي المعتمد
              </Button>
            </form>
          </div>

          {/* Representative Recharge */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Banknote className="w-5 h-5 text-emerald-600" />
                <span>شحن رصيد الماكينة من المندوب</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                تسجيل شحن الرصيد من مندوب شركة فوري وتحديد هل تم سداد المبلغ كاش أم آجل.
              </p>
            </div>

            <form onSubmit={handleExecuteRepRecharge} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الحساب المستفيد *</label>
                  <select
                    value={repBeneficiaryId}
                    onChange={(e) => setRepBeneficiaryId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {mainAccount && <option value={mainAccount.id}>الحساب الرئيسي (فواتير/مرافق)</option>}
                    {hawaAccount && <option value={hawaAccount.id}>كارت والهوا (كروت وباقات)</option>}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">قيمة الشحن (ج.م) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={repAmount}
                    onChange={(e) => setRepAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">طريقة السداد للمندوب *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRepPaymentStatus('paid_cash')}
                    className={`p-2.5 rounded-xl border text-center text-xs font-bold transition cursor-pointer ${
                      repPaymentStatus === 'paid_cash'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <div>سداد كاش فوراً</div>
                    <div className="text-[10px] font-normal text-slate-400 mt-0.5">يُخصم من الخزنة</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRepPaymentStatus('due_to_supplier')}
                    className={`p-2.5 rounded-xl border text-center text-xs font-bold transition cursor-pointer ${
                      repPaymentStatus === 'due_to_supplier'
                        ? 'bg-amber-50 border-amber-500 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <div>مستحق آجل للمندوب</div>
                    <div className="text-[10px] font-normal text-slate-400 mt-0.5">دين مورد لا يمس الخزنة</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المندوب</label>
                  <input
                    type="text"
                    value={repName}
                    onChange={(e) => setRepName(e.target.value)}
                    placeholder="اسم المندوب"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {repPaymentStatus === 'due_to_supplier' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ربط بمورد مسجل</label>
                    <select
                      value={repSupplierId}
                      onChange={(e) => setRepSupplierId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                    >
                      <option value="">قيد دين باسم المندوب مباشرة</option>
                      {suppliers.map((s: Supplier) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (مستحق له: {s.balanceDue} ج)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ملاحظات الشحن</label>
                <input
                  type="text"
                  value={repNotes}
                  onChange={(e) => setRepNotes(e.target.value)}
                  placeholder="رقم إيصال شحن المندوب"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              <Button
                type="submit"
                variant="default"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer font-bold"
              >
                تأكيد شحن الرصيد من المندوب
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 4: History & Transactions Statement */}
      {activeFawryTab === 'history' && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-5 h-5 text-amber-600" />
                <span>سجل حركات ومعاملات فوري</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                كشف حساب تفصيلي لجميع العمليات مع إمكانية البحث والتصفية وطباعة الإيصال
              </p>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl">
              إجمالي الحركات: {filteredFawryTransactions.length}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearchQuery}
                onChange={(e) => setHistorySearchQuery(e.target.value)}
                placeholder="بحث بالخدمة، رقم المرجع، الملاحظات..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pr-10 pl-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <select
                value={historyAccountFilter}
                onChange={(e) => setHistoryAccountFilter(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-400"
              >
                <option value="all">جميع حسابات فوري</option>
                {mainAccount && <option value={mainAccount.id}>{mainAccount.name}</option>}
                {hawaAccount && <option value={hawaAccount.id}>{hawaAccount.name}</option>}
                {cashoutAccount && <option value={cashoutAccount.id}>{cashoutAccount.name}</option>}
                {yellowAccount && <option value={yellowAccount.id}>{yellowAccount.name}</option>}
              </select>
            </div>

            <div>
              <select
                value={historyServiceFilter}
                onChange={(e) => setHistoryServiceFilter(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-400"
              >
                <option value="all">جميع أنواع الخدمات</option>
                <option value="recharge">شحن رصيد وباقات</option>
                <option value="package_renewal">تجديد باقات</option>
                <option value="bill_payment">فواتير ومرافق</option>
                <option value="installment">أقساط</option>
                <option value="visa_cash_out">سحب فيزا POS</option>
                <option value="other">خدمات أخرى</option>
              </select>
            </div>
          </div>

          {filteredFawryTransactions.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">لا توجد حركات فوري مسجلة تطابق البحث</div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto min-w-0">
              <table className="w-full min-w-[650px] text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">الخدمة والبيان</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3">عمولة المحل</th>
                    <th className="py-2.5 px-3">الحساب المخصوم</th>
                    <th className="py-2.5 px-3">المرجع</th>
                    <th className="py-2.5 px-3 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {filteredFawryTransactions.map((tx: FawryTransaction) => (
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono text-[11px]">
                        {new Date(tx.date).toLocaleDateString('ar-EG', {
                          day: 'numeric',
                          month: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                        {tx.serviceTitle}
                        {tx.visaScenario && (
                          <span className="mr-2 text-[10px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300 font-bold border border-violet-200 dark:border-violet-800">
                            {tx.visaScenario === 'above_amount' ? 'فوق المبلغ' : tx.visaScenario === 'from_amount' ? 'من المبلغ' : 'إنستاباي'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold font-mono text-slate-900 dark:text-white">
                        {tx.amount.toLocaleString()} ج.م
                      </td>
                      <td className="py-2.5 px-3 font-bold font-mono text-emerald-600 dark:text-emerald-400">
                        +{tx.shopCommission} ج.م
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {accounts.find((a: Account) => a.id === tx.accountId)?.name || tx.accountId}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-400 text-[11px]">
                        {tx.referenceNumber || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. TAB: المطابقة والكشوف والربط الخارجي (FAWRY RECONCILIATION) */}
      {/* ======================================================== */}
      {activeFawryTab === 'reconciliation' && (
        <div className="space-y-6">
          {/* Header Card: Status & Decoupled Architecture */}
          <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
            <CardContent className="p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        بنية الربط والتكامل المالي مع فوري (Fawry Integration)
                      </h3>
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400">
                        معمارية مستقلة مفصولة ومحصنة
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      النظام مفصول ومحصن تماماً: يدعم استقبال الـ Webhooks لحظياً مع منع التكرار (Idempotency)، ويدعم استيراد كشوف Excel/CSV البديلة، ولا يسمح بترحيل أي عملية غير ناجحة (FAILED/PENDING) للخزنة.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const demoCsv = `رقم العملية,التاريخ,نوع الخدمة,المبلغ,العمولة,الصافي,الحالة
FAW-2026-901,2026-11-03T10:15:00,شحن رصيد فودافون,100,5,95,SUCCESS
FAW-2026-902,2026-11-03T11:20:00,فاتورة كهرباء كود 44,450,10,440,SUCCESS
FAW-2026-903,2026-11-03T12:00:00,سحب كاش أوت فيزا,2000,30,1970,FAILED
FAW-2026-904,2026-11-03T12:45:00,شحن كارت هوا اتصالات,60,2,58,SUCCESS
FAW-2026-901,2026-11-03T10:15:00,شحن رصيد فودافون مكرر,100,5,95,SUCCESS`;
                      setStatementText(demoCsv);
                      setStatementFileName('demo_fawry_statement.csv');
                      const parsed = fawryIntegrationService.parseStatementText(demoCsv, 'demo_fawry_statement.csv');
                      setParsedStatement(parsed);
                      const report = fawryIntegrationService.reconcile(parsed.records, fawryTransactions);
                      setReconciliationReport(report);
                      showSuccess(`تم تحميل وفحص الكشف التجريبي بنجاح: ${parsed.validRows} عملية صالحة، ${parsed.duplicateRows} عملية مكررة تم عزلها.`);
                    }}
                    className="cursor-pointer text-xs font-bold border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300 dark:bg-amber-950/40"
                  >
                    <FileText className="w-3.5 h-3.5 ml-1.5" />
                    تحميل نموذج كشف تجريبي
                  </Button>
                </div>
              </div>

              {/* Status indicators */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block mb-0.5">منفذ الاستقبال اللحظي (Webhook):</span>
                  <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">/api/fawry/webhook</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block mb-0.5">حماية منع التكرار (Idempotency):</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">مفعلة بجدول SQLite وفهرس فريد</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block mb-0.5">جاهزية بيانات الاعتماد الرسمية:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">مستعد للربط فور توفير مفاتيح فوري</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 1: Statement Importer (CSV / Excel Text) */}
          <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <UploadCloud className="w-4 h-4 text-emerald-600" />
                  استيراد كشف حساب ماكينة فوري (CSV / Excel)
                </CardTitle>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      accept=".csv,.txt,.tsv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setStatementFileName(file.name);
                        const reader = new FileReader();
                        reader.onload = (ev) => {
                          const content = String(ev.target?.result || '');
                          setStatementText(content);
                          const parsed = fawryIntegrationService.parseStatementText(content, file.name);
                          setParsedStatement(parsed);
                          const report = fawryIntegrationService.reconcile(parsed.records, fawryTransactions);
                          setReconciliationReport(report);
                          showSuccess(`تم قراءة الملف «${file.name}»: ${parsed.validRows} عملية صالحة.`);
                        };
                        reader.readAsText(file, 'utf-8');
                      }}
                    />
                    <span className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 transition">
                      <UploadCloud className="w-3.5 h-3.5" />
                      اختيار ملف كشف
                    </span>
                  </label>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  بيانات الكشف (يمكنك لصق محتوى CSV أو جدول Excel مباشرة هنا):
                </label>
                <textarea
                  value={statementText}
                  onChange={(e) => setStatementText(e.target.value)}
                  placeholder="الصق نص الكشف المفصول بفواصل (CSV) أو علامات تبويب هنا... 
مثال: رقم العملية, التاريخ, نوع الخدمة, المبلغ, العمولة, الصافي, الحالة"
                  rows={4}
                  className="w-full p-3 font-mono text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
                  dir="ltr"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="default"
                    onClick={() => {
                      if (!statementText.trim()) {
                        showError('يرجى لصق بيانات الكشف أولاً أو اختيار ملف.');
                        return;
                      }
                      const parsed = fawryIntegrationService.parseStatementText(
                        statementText,
                        statementFileName || 'كشف_مباشر.csv'
                      );
                      setParsedStatement(parsed);
                      const report = fawryIntegrationService.reconcile(parsed.records, fawryTransactions);
                      setReconciliationReport(report);
                      showSuccess(`تم فحص الكشف بنجاح: ${parsed.validRows} عملية صالحة.`);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer font-bold text-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 ml-1.5" />
                    فحص ومطابقة الكشف
                  </Button>

                  {parsedStatement && parsedStatement.validRows > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isImporting}
                      onClick={async () => {
                        setIsImporting(true);
                        const res = await fawryIntegrationService.importStatement(parsedStatement);
                        setIsImporting(false);
                        if (res.success) {
                          showSuccess(`تم حفظ ${res.inserted} عملية في قاعدة بيانات SQLite المحلية بنجاح (${res.duplicates} عملية مكررة تم منعها).`);
                        } else {
                          showError(res.error || 'فشل حفظ الكشف');
                        }
                      }}
                      className="cursor-pointer font-bold text-xs border-slate-300 dark:border-slate-700"
                    >
                      <Layers className="w-3.5 h-3.5 ml-1.5" />
                      حفظ السجلات في SQLite
                    </Button>
                  )}
                </div>

                {parsedStatement && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                      الإجمالي: {parsedStatement.totalRows}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 font-bold">
                      صالحة: {parsedStatement.validRows}
                    </span>
                    {parsedStatement.duplicateRows > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 font-bold">
                        مكررة محجوبة: {parsedStatement.duplicateRows}
                      </span>
                    )}
                    {parsedStatement.invalidRows > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 font-bold">
                        أخطاء بالسطور: {parsedStatement.invalidRows}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Section 2: Reconciliation Report & Discrepancy Engine */}
          {reconciliationReport && (
            <div className="space-y-4">
              {/* Summary KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 block font-bold">
                    متطابقة 100%
                  </span>
                  <span className="text-xl font-black text-emerald-900 dark:text-emerald-200 font-mono mt-1 block">
                    {reconciliationReport.summary.matchedCount}
                  </span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 block font-mono">
                    {reconciliationReport.summary.matchedTotalAmount.toLocaleString()} ج.م
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20">
                  <span className="text-[11px] text-amber-700 dark:text-amber-400 block font-bold">
                    اختلاف في المبلغ
                  </span>
                  <span className="text-xl font-black text-amber-900 dark:text-amber-200 font-mono mt-1 block">
                    {reconciliationReport.summary.discrepancyCount}
                  </span>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 block">
                    تحتاج مراجعة محاسبية
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/20">
                  <span className="text-[11px] text-blue-700 dark:text-blue-400 block font-bold">
                    بفوري وغير مسجلة
                  </span>
                  <span className="text-xl font-black text-blue-900 dark:text-blue-200 font-mono mt-1 block">
                    {reconciliationReport.summary.missingInStoreCount}
                  </span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 mt-0.5 block font-mono">
                    {reconciliationReport.summary.missingInStoreTotalAmount.toLocaleString()} ج.م
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/50 dark:bg-violet-950/20">
                  <span className="text-[11px] text-violet-700 dark:text-violet-400 block font-bold">
                    بالنظام وغير موجودة بالكشف
                  </span>
                  <span className="text-xl font-black text-violet-900 dark:text-violet-200 font-mono mt-1 block">
                    {reconciliationReport.summary.missingInFawryCount}
                  </span>
                  <span className="text-[10px] text-violet-600 dark:text-violet-400 mt-0.5 block">
                    احتمال حركة لم ترحل
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/20">
                  <span className="text-[11px] text-rose-700 dark:text-rose-400 block font-bold">
                    فاشلة أو معلقة
                  </span>
                  <span className="text-xl font-black text-rose-900 dark:text-rose-200 font-mono mt-1 block">
                    {reconciliationReport.summary.failedOrPendingCount}
                  </span>
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 block font-bold">
                    ممنوع ترحيلها محاسبياً
                  </span>
                </div>
              </div>

              {/* Filter Tabs for Reconciliation Table */}
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {(
                  [
                    { key: 'all', label: 'كافة النتائج', count: reconciliationReport.items.length },
                    { key: 'MATCHED', label: 'المتطابقة', count: reconciliationReport.summary.matchedCount },
                    { key: 'AMOUNT_DISCREPANCY', label: 'فروقات المبالغ', count: reconciliationReport.summary.discrepancyCount },
                    { key: 'MISSING_IN_STORE', label: 'غير مسجلة بالنظام', count: reconciliationReport.summary.missingInStoreCount },
                    { key: 'MISSING_IN_FAWRY', label: 'غير موجودة بالكشف', count: reconciliationReport.summary.missingInFawryCount },
                    { key: 'FAILED_OR_PENDING', label: 'الفاشلة/المعلقة', count: reconciliationReport.summary.failedOrPendingCount },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setReconciliationFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      reconciliationFilter === tab.key
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[10px] opacity-75 font-mono">({tab.count})</span>
                  </button>
                ))}
              </div>

              {/* Breakdown Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">الرقم المرجعي</th>
                      <th className="py-2.5 px-3">الخدمة</th>
                      <th className="py-2.5 px-3">مبلغ فوري</th>
                      <th className="py-2.5 px-3">المسجل بالنظام</th>
                      <th className="py-2.5 px-3">حالة المطابقة</th>
                      <th className="py-2.5 px-3">التفاصيل والتوجيه المحاسبي</th>
                      <th className="py-2.5 px-3 text-center">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reconciliationReport.items
                      .filter((item) => reconciliationFilter === 'all' || item.status === reconciliationFilter)
                      .map((item, idx) => {
                        const isMatched = item.status === 'MATCHED';
                        const isDiscrepancy = item.status === 'AMOUNT_DISCREPANCY';
                        const isMissingStore = item.status === 'MISSING_IN_STORE';
                        const isMissingFawry = item.status === 'MISSING_IN_FAWRY';
                        const isFailed = item.status === 'FAILED_OR_PENDING';

                        return (
                          <tr key={item.referenceNo + '_' + idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white text-[11px]">
                              {item.referenceNo}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                              {item.fawryRecord?.serviceType || item.storeRecord?.serviceTitle || item.storeRecord?.notes || 'خدمة عامة'}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">
                              {item.fawryRecord ? `${Number(item.fawryRecord.amount || 0).toLocaleString()} ج.م` : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                              {item.storeRecord ? `${Number(item.storeRecord.amount || 0).toLocaleString()} ج.م` : '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              {isMatched && (
                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400">
                                  متطابقة
                                </Badge>
                              )}
                              {isDiscrepancy && (
                                <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400">
                                  فرق مبلغ
                                </Badge>
                              )}
                              {isMissingStore && (
                                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400">
                                  غير مسجلة بالنظام
                                </Badge>
                              )}
                              {isMissingFawry && (
                                <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-400">
                                  غير موجودة بالكشف
                                </Badge>
                              )}
                              {isFailed && (
                                <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400">
                                  فاشلة / معلقة
                                </Badge>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                              {item.discrepancyDetails || 'العملية متطابقة تماماً مع سجلات المتجر.'}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {item.canBePosted ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="default"
                                  onClick={() => {
                                    if (!item.fawryRecord) return;
                                    try {
                                      executeFawryService({
                                        serviceType: 'other',
                                        serviceTitle: item.fawryRecord.serviceType || 'خدمة فوري معتمدة',
                                        amount: item.fawryRecord.amount || 0,
                                        collectedFromCustomer: item.fawryRecord.amount || 0,
                                        fawryFeeCost: item.fawryRecord.commission || 0,
                                        shopCommission: 0,
                                        referenceNumber: item.referenceNo,
                                        accountId: mainAccount?.id || 'acc_fawry_main',
                                        cashAccountId: cashAccount?.id || 'acc_cash',
                                        notes: `تم اعتمادها من كشف فوري برقم مرجعي: ${item.referenceNo}`,
                                      });
                                      showSuccess(`تم تسجيل العملية ${item.referenceNo} في حساب فوري والخزنة بنجاح.`);
                                      // Refresh report item
                                      item.status = 'MATCHED';
                                      item.canBePosted = false;
                                    } catch (err: any) {
                                      showError(err?.message || 'تعذر اعتماد المعاملة');
                                    }
                                  }}
                                  className="h-7 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer font-bold"
                                >
                                  اعتماد وتسجيل
                                </Button>
                              ) : isFailed ? (
                                <span className="text-[10px] text-rose-500 font-bold">محظورة محاسبياً</span>
                              ) : isMatched ? (
                                <span className="text-[10px] text-emerald-600 font-bold">مسجلة ومكتملة</span>
                              ) : (
                                <span className="text-[10px] text-slate-400">مراجعة يدوية</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Balance Reconciliation */}
      <ModalPortal isOpen={isReconcileModalOpen} onClose={() => setIsReconcileModalOpen(false)}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative animate-in fade-in zoom-in-95">
          <button
            type="button"
            onClick={() => setIsReconcileModalOpen(false)}
            className="absolute top-4 left-4 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">مطابقة وتسوية رصيد فوري</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">تحديث الرصيد الفعلي وفق شريط أو تقرير الماكينة</p>
            </div>
          </div>

          <form onSubmit={handleReconcileSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                حساب فوري المراد تسويته *
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['main', 'hawa', 'cashout', 'yellow_card'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setReconcileTargetKey(k);
                      setReconcileNewBal(fawrySystem[k].balance.toString());
                    }}
                    className={`p-2.5 text-right rounded-xl border text-xs font-bold transition flex flex-col justify-between cursor-pointer ${
                      reconcileTargetKey === k
                        ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300 shadow-2xs'
                        : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                    }`}
                  >
                    <span className="truncate">{fawrySystem[k].name}</span>
                    <span className="text-[10px] text-slate-400 font-mono mt-1">
                      الحالي: {fawrySystem[k].balance.toLocaleString()} ج.م
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span>الحساب المختار:</span>
                <span className="font-bold text-slate-900 dark:text-white">{fawrySystem[reconcileTargetKey].name}</span>
              </div>
              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>قاعدة الرصيد:</span>
                <span className={reconcileTargetKey === 'main' ? 'text-amber-600 font-bold' : 'text-slate-400'}>
                  {reconcileTargetKey === 'main' ? 'يسمح بالسالب' : 'ممنوع الرصيد السالب'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                الرصيد الفعلي الجديد (ج.م) *
              </label>
              <Input
                type="number"
                step="any"
                value={reconcileNewBal}
                onChange={(e) => setReconcileNewBal(e.target.value)}
                placeholder="0.00"
                required
                autoFocus
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button type="submit" variant="default" className="flex-1 bg-amber-600 hover:bg-amber-700 text-white cursor-pointer font-bold">
                حفظ ومطابقة الرصيد
              </Button>
              <Button type="button" variant="outline" onClick={() => setIsReconcileModalOpen(false)} className="cursor-pointer">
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
              <h2 className="text-lg font-black tracking-tight">الهلال ستور - فوري</h2>
              <p className="text-xs text-slate-500">إيصال خدمة مالية معتمد</p>
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                {new Date(receiptTx?.date || Date.now()).toLocaleString('ar-EG')}
              </div>
            </div>

            <div className="space-y-2 text-right text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">الخدمة:</span>
                <span className="font-bold">{receiptTx?.serviceTitle}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">المبلغ الأساسي:</span>
                <span className="font-bold font-mono text-base">{receiptTx?.amount?.toLocaleString()} ج.م</span>
              </div>
              {receiptTx?.shopCommission ? (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">العمولة:</span>
                  <span className="font-bold font-mono">{receiptTx.shopCommission} ج.م</span>
                </div>
              ) : null}
              {receiptTx?.referenceNumber && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">رقم المرجع:</span>
                  <span className="font-mono">{receiptTx.referenceNumber}</span>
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
    </div>
  );
};
