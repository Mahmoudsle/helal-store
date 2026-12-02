import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { AIStagedAction } from '../types';
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FileText,
  DollarSign,
  ArrowRightLeft,
  Wrench,
  ShoppingBag,
  Layers,
  Copy,
  ShieldCheck,
  Paperclip,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import {
  AssistantContextState,
  ClarificationQuestion,
  normalizeEgyptianSpeech,
  processAssistantMessageLocally,
} from '../services/aiAssistantEngine';

interface ParsedBatchTransfer {
  id: string;
  amount: number;
  walletName: string;
  referenceNo?: string;
  senderPhone?: string;
  recipientPhone?: string;
  timeStr?: string;
  isDuplicate: boolean;
  selected: boolean;
  rawText: string;
}

export const AIFloatingWidget: React.FC = () => {
  const {
    executeAIStagedAction,
    transactions,
    accounts,
    products,
    customers,
    suppliers,
    salesInvoices,
    purchaseInvoices,
    expenses,
    maintenanceOrders,
    dailyClosings,
    currentUser,
  } = useStore();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'batch_transfers'>('chat');

  // Chat / Voice State
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{ base64: string; mimeType: string; preview: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [messages, setMessages] = useState<
    {
      role: 'user' | 'assistant';
      text: string;
      time: string;
      stagedAction?: AIStagedAction;
      clarificationQuestion?: ClarificationQuestion | null;
    }[]
  >([
    {
      role: 'assistant',
      text: 'أهلاً بك في مساعد الهلال ستور. اكتب أو اتكلم باللهجة المصرية، ولن يتم تنفيذ أي عملية مالية قبل تأكيدك.',
      time: 'الآن',
    },
  ]);

  const [pendingAction, setPendingAction] = useState<AIStagedAction | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [conversationSession, setConversationSession] = useState<AssistantContextState | null>(null);
  const [isExecutingAction, setIsExecutingAction] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Batch Transfers State
  const [batchRawText, setBatchRawText] = useState('');
  const [parsedTransfers, setParsedTransfers] = useState<ParsedBatchTransfer[]>([]);

  const recognitionRef = useRef<any>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, pendingAction]);

  // Setup Web Speech Recognition
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.lang = 'ar-EG';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);

      recognition.onresult = (event: any) => {
        const transcript = event.results[0]?.[0]?.transcript || '';
        if (transcript) {
          const cleaned = normalizeEgyptianSpeech(transcript);
          setInputText((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
          showToast('تم تحويل الصوت — راجع النص أو الرقم ثم اضغط إرسال', 'success');
        }
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      showToast('المتصفح لا يدعم التسجيل الصوتي المباشر، يرجى استخدام الكتابة', 'error');
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.warn('Speech start error:', e);
      }
    }
  };

  const getShopContextPayload = () => ({
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, balance: a.balance })),
    products: products.map((p) => ({ id: p.id, name: p.name, category: p.category, sellingPrice: p.sellingPrice, purchaseCost: p.purchaseCost, stockQuantity: p.stockQuantity })),
    customers: customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone, balanceDebt: c.balanceDebt })),
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name, balanceDue: s.balanceDue })),
    salesInvoices: salesInvoices.slice(0, 40),
    purchaseInvoices: purchaseInvoices.slice(0, 20),
    expenses: expenses.slice(0, 40),
    transactions: transactions.slice(0, 40),
    maintenanceOrders: maintenanceOrders.slice(0, 20),
    dailyClosings: dailyClosings.slice(0, 10),
    currentUser: currentUser
      ? { id: currentUser.id, name: currentUser.name, role: currentUser.role, permissions: currentUser.permissions }
      : undefined,
  });

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('يرجى اختيار ملف صورة صالح (JPEG أو PNG أو WebP)', 'error');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('حجم الصورة كبير جداً، الحد الأقصى 10 ميجابايت', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setSelectedImage({
        base64: result,
        mimeType: file.type,
        preview: result,
      });
      showToast('تم إرفاق الصورة، يمكنك الآن كتابة تعليق أو إرسالها للتحليل');
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleProcessPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed && !selectedImage) return;

    const nowTime = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const userMsgText = trimmed || (selectedImage ? '📸 [صورة مرفقة للتحليل الذكي]' : '');
    setMessages((prev) => [...prev, { role: 'user', text: userMsgText, time: nowTime }]);
    setInputText('');
    setIsLoading(true);

    const imageToSend = selectedImage;
    setSelectedImage(null);

    const shopCtx = getShopContextPayload();
    const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));

    try {
      const res = await fetch('/api/ai/chat-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed || (imageToSend ? 'افحص الصورة المرفقة واستخرج العمليات المالية أو بيانات الصيانة بدقة' : ''),
          imageBase64: imageToSend ? imageToSend.base64 : undefined,
          imageMimeType: imageToSend ? imageToSend.mimeType : undefined,
          shopContext: shopCtx,
          conversationSession: conversationSession || {},
          conversationHistory: historySnapshot,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          if (data.conversationSession !== undefined) {
            setConversationSession(data.conversationSession);
          }
          const replyText = data.reply || data.responseText || data.answer || 'تمت معالجة طلبك.';
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              text: replyText,
              time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
              stagedAction: data.stagedAction || undefined,
              clarificationQuestion: data.clarificationQuestion || null,
            },
          ]);
          if (data.stagedAction) {
            setPendingAction(data.stagedAction);
            setActionReason(data.stagedAction.payload?.editReason || data.stagedAction.payload?.reason || '');
          }
          setIsLoading(false);
          return;
        }
      }
      throw new Error('Fallback to local engine');
    } catch {
      const localResult = processAssistantMessageLocally(trimmed, conversationSession || {}, shopCtx);
      setConversationSession(localResult.contextState || null);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: localResult.reply,
          time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
          stagedAction: localResult.stagedAction || undefined,
          clarificationQuestion: localResult.clarificationQuestion || null,
        },
      ]);
      if (localResult.stagedAction) {
        setPendingAction(localResult.stagedAction);
        setActionReason(localResult.stagedAction.payload?.editReason || localResult.stagedAction.payload?.reason || '');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    if (pendingAction.requiresReason && !actionReason.trim() && !pendingAction.payload?.reason && !pendingAction.payload?.editReason) {
      showToast('يرجى كتابة سبب التعديل أو الإلغاء قبل التنفيذ', 'error');
      return;
    }
    const actionToRun: AIStagedAction = actionReason.trim()
      ? {
          ...pendingAction,
          payload: {
            ...pendingAction.payload,
            reason: actionReason.trim(),
            editReason: actionReason.trim(),
          },
        }
      : pendingAction;

    setIsExecutingAction(true);
    try {
      const res = await executeAIStagedAction(actionToRun);
      if (res.success) {
        showToast(res.message || 'تم ترحيل المعاملة المالية بنجاح', 'success');
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `✅ ${res.message}\nتم توثيق وترحيل العملية للحسابات الرسمية بأمان.`,
            time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        if (res.createdEntity && (pendingAction.actionType === 'add_customer' || pendingAction.actionType === 'add_customer_debt' || pendingAction.actionType === 'record_debt')) {
          setConversationSession((prev) => ({
            ...(prev || {}),
            activeCustomer: {
              id: res.createdEntity.id,
              name: res.createdEntity.name,
              balanceDebt: res.createdEntity.balanceDebt,
            },
          }));
        }
        setPendingAction(null);
        setActionReason('');
      } else {
        showToast(res.message || 'فشل الترحيل', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'حدث خطأ أثناء التنفيذ', 'error');
    } finally {
      setIsExecutingAction(false);
    }
  };

  // ----------------------------------------------------
  // Batch SMS Transfer Parser with Duplicate Detection
  // ----------------------------------------------------
  const handleParseBatchTransfers = () => {
    if (!batchRawText.trim()) {
      showToast('يرجى لصق نصوص رسائل التحويل أولاً', 'error');
      return;
    }

    const lines = batchRawText.split(/\n{2,}|\r\n\r\n|(?=تم تحويل|تم استلام|تحويل مبلغ|تم إيداع|Vodafone Cash|InstaPay)/gi);
    const parsed: ParsedBatchTransfer[] = [];

    lines.forEach((block, idx) => {
      const text = block.trim();
      if (!text || text.length < 10) return;

      // Extract amount
      const amtMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|ج\.م|EGP|LE)/i) || text.match(/(?:مبلغ|قيمة|بقيمة)\s*(\d+(?:\.\d+)?)/i);
      const amount = amtMatch ? parseFloat(amtMatch[1]) : 0;

      // Extract reference number
      const refMatch = text.match(/(?:رقم العملية|المرجع|كود|مرجع|Ref|Txn ID)[:\s]*([A-Za-z0-9_-]+)/i) || text.match(/\b([0-9]{8,14})\b/);
      const referenceNo = refMatch ? refMatch[1] : undefined;

      // Extract phone
      const phoneMatch = text.match(/(01[0125][0-9]{8})/);
      const phone = phoneMatch ? phoneMatch[1] : undefined;

      // Detect wallet
      let walletName = 'فودافون كاش';
      if (/إنستاباي|انستاباي|instapay/i.test(text)) walletName = 'إنستاباي';
      else if (/أورنج|orange/i.test(text)) walletName = 'أورنج كاش';
      else if (/اتصالات|etisalat/i.test(text)) walletName = 'اتصالات كاش';
      else if (/وي|we\s*pay/i.test(text)) walletName = 'وي باي';
      else if (/فوري|fawry/i.test(text)) walletName = 'فوري';

      // Duplicate Check against transactions
      const isDuplicate = transactions.some((t) => {
        if (referenceNo && (t.referenceNo === referenceNo || t.id.includes(referenceNo))) return true;
        if (amount > 0 && Math.abs(t.amount - amount) < 0.01 && t.notes?.includes(phone || '')) return true;
        return false;
      });

      if (amount > 0) {
        parsed.push({
          id: `batch_${idx}_${Date.now()}`,
          amount,
          walletName,
          referenceNo,
          senderPhone: phone,
          timeStr: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
          isDuplicate,
          selected: !isDuplicate,
          rawText: text,
        });
      }
    });

    if (parsed.length === 0) {
      showToast('لم يتم العثور على أي رسائل تحويل صالحة أو مبالغ واضحة', 'error');
    } else {
      setParsedTransfers(parsed);
      const dupCount = parsed.filter((p) => p.isDuplicate).length;
      showToast(`تم استخراج ${parsed.length} عمليات${dupCount > 0 ? ` (اكتشاف ${dupCount} عملية مكررة تم استبعادها تلقائياً)` : ''}`);
    }
  };

  const handleExecuteSelectedBatch = async () => {
    const toExecute = parsedTransfers.filter((p) => p.selected && !p.isDuplicate);
    if (toExecute.length === 0) {
      showToast('لا توجد عمليات مؤكدة غير مكررة محددة للترحيل', 'error');
      return;
    }

    setIsLoading(true);
    let successCount = 0;

    for (const item of toExecute) {
      const staged: AIStagedAction = {
        actionType: 'wallet_cash_out',
        summary: `سحب محفظة ${item.walletName} بقيمة ${item.amount} ج.م عبر الرسائل المجمعة`,
        confidence: 0.98,
        payload: {
          amount: item.amount,
          commission: 0,
          fee: 0,
          referenceNumber: item.referenceNo,
          customerName: item.senderPhone ? `عميل محفظة (${item.senderPhone})` : 'عميل محفظة إلكترونية',
          notes: `رسالة نصية معالجة ذكياً: ${item.rawText.slice(0, 80)}`,
        },
      };

      try {
        const res = await executeAIStagedAction(staged);
        if (res.success) successCount++;
      } catch (e) {
        console.warn('Batch item execution error:', e);
      }
    }

    setIsLoading(false);
    showToast(`تم ترحيل ${successCount} من أصل ${toExecute.length} عمليات بنجاح!`, 'success');
    setParsedTransfers([]);
    setBatchRawText('');
    setIsOpen(false);
  };

  return (
    <>
      {/* Floating Action Button (Always visible on all screens) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 left-6 z-40 flex items-center gap-2.5 px-4 py-3 bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-full shadow-2xl shadow-indigo-600/40 border border-indigo-400/30 transition-all duration-200 transform hover:scale-105 active:scale-95 cursor-pointer group"
        title="المساعد الذكي لمحل الهلال ستور"
      >
        <span className="relative flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-cyan-300" />
        </span>
        <Sparkles className="w-4 h-4 text-amber-300 group-hover:rotate-12 transition-transform" />
        <span className="tracking-wide">المساعد الذكي</span>
      </button>

      {/* Floating Assistant Modal / Drawer */}
      {isOpen && (
        <ModalPortal isOpen={isOpen} onClose={() => setIsOpen(false)} zIndexClass="z-[10005]">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl text-right overflow-hidden animate-scale-up">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-white flex items-center gap-1.5">
                    <span>المساعد المالي الذكي</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-normal">
                      اللهجة المصرية
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    أوامر صوتية • رسائل تحويل مجمعة • رقابة محاسبية قبل الترحيل
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Tab Switcher */}
                <div className="flex bg-slate-800 p-0.5 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('chat')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                      activeTab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    محادثة وصوت
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('batch_transfers')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                      activeTab === 'batch_transfers' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    رسائل مجمعة
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Toast Notification */}
            {toast && (
              <div
                className={`p-3 text-xs font-bold text-center border-b ${
                  toast.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                }`}
              >
                {toast.text}
              </div>
            )}

            {/* Body */}
            {activeTab === 'chat' && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-4 space-y-4">
                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col ${
                        m.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] p-3.5 rounded-2xl whitespace-pre-line leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-indigo-600 text-white rounded-br-xs shadow-md shadow-indigo-600/20'
                            : 'bg-slate-800/90 text-slate-200 border border-slate-700/80 rounded-bl-xs'
                        }`}
                      >
                        {m.text}
                      </div>
                      {m.clarificationQuestion?.options && m.clarificationQuestion.options.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {m.clarificationQuestion.options.map((opt, oIdx) => (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => handleProcessPrompt(opt)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-400/40 text-[11px] font-bold transition cursor-pointer"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                      <span className="text-[10px] text-slate-500 mt-1 px-1">{m.time}</span>
                    </div>
                  ))}

                  {/* Pending Action Review Card */}
                  {pendingAction && (
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-950/60 to-purple-950/60 border border-indigo-500/40 space-y-3 animate-fade-in shadow-xl">
                      <div className="flex items-center justify-between border-b border-indigo-500/30 pb-2">
                        <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs">
                          <ShieldCheck className="w-4 h-4 text-emerald-400" />
                          <span>مسودة قيد مالي تحتاج لتأكيدك قبل الترحيل</span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono">
                          دقة {Math.round((pendingAction.confidence || 0.95) * 100)}%
                        </span>
                      </div>

                      <div className="text-xs text-white font-semibold">
                        {pendingAction.summary}
                      </div>

                      <div className="p-2.5 rounded-xl bg-black/40 border border-indigo-500/20 font-mono text-[11px] text-slate-300 space-y-1">
                        <div>نوع العملية: {pendingAction.actionType}</div>
                        {pendingAction.payload?.name && (
                          <div>الاسم: {pendingAction.payload.name}</div>
                        )}
                        {pendingAction.payload?.amount !== undefined && (
                          <div>المبلغ: {Number(pendingAction.payload.amount).toLocaleString()} ج.م</div>
                        )}
                        {pendingAction.payload?.commission !== undefined && pendingAction.payload.commission > 0 && (
                          <div className="text-emerald-400 font-bold">عمولة المحل: {Number(pendingAction.payload.commission).toLocaleString()} ج.م</div>
                        )}
                        {pendingAction.payload?.customerName && (
                          <div>الطرف/العميل: {pendingAction.payload.customerName}</div>
                        )}
                        {pendingAction.payload?.supplierName && (
                          <div>المورد: {pendingAction.payload.supplierName}</div>
                        )}
                        {pendingAction.payload?.brand && (
                          <div>الجهاز: {pendingAction.payload.brand} {pendingAction.payload.model || ''}</div>
                        )}
                        {pendingAction.payload?.reportedDefect && (
                          <div>العطل: {pendingAction.payload.reportedDefect}</div>
                        )}
                        {pendingAction.payload?.walletAccountId && (
                          <div>المحفظة: {accounts.find((a) => a.id === pendingAction.payload.walletAccountId)?.name || pendingAction.payload.walletAccountId}</div>
                        )}
                        {pendingAction.payload?.cashAccountId && (
                          <div>الخزنة المستلمة/المنصرف منها: {accounts.find((a) => a.id === pendingAction.payload.cashAccountId)?.name || pendingAction.payload.cashAccountId}</div>
                        )}
                      </div>

                      {pendingAction.requiresReason && (
                        <input
                          type="text"
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="سبب التعديل / الإلغاء (إلزامي للرقابة)..."
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
                        />
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingAction(null);
                            setConversationSession(null);
                          }}
                          disabled={isExecutingAction}
                          className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                        >
                          إلغاء الأمر
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmAction}
                          disabled={isExecutingAction}
                          className="flex-2 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/30 cursor-pointer"
                        >
                          {isExecutingAction ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>تأكيد وترحيل للخزينة والحسابات</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div ref={chatBottomRef} />
                </div>

                {/* Quick Examples Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
                  <span className="text-slate-500 shrink-0">أمثلة:</span>
                  <button
                    type="button"
                    onClick={() => handleProcessPrompt('مصروف شاي وبوفيه 25 جنيه من الخزنة')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    مصروف شاي وبوفيه 25
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProcessPrompt('سحب محفظة 500 جنيه وعمولة 10 جنيه')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    سحب محفظة 500 عمولة 10
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProcessPrompt('ضيف عميل اسمه أحمد وعليه 500 جنيه')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    + عميل أحمد عليه 500
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProcessPrompt('ضيف جهاز أوبو في الصيانة')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    صيانة أوبو
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProcessPrompt('بيع شاحن أصلي لعميل بـ 180')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    بيع شاحن أصلي بـ 180
                  </button>
                </div>

                {/* Selected Image Thumbnail Preview */}
                {selectedImage && (
                  <div className="relative inline-flex items-center gap-2 p-2 bg-slate-950 border border-indigo-500/40 rounded-xl">
                    <img
                      src={selectedImage.preview}
                      alt="مرفق"
                      className="w-12 h-12 object-cover rounded-lg border border-slate-700"
                    />
                    <div className="text-[11px] text-slate-300">
                      <span className="block font-bold text-white">صورة مرفقة للتحليل</span>
                      <span className="text-[10px] text-indigo-400">فاتورة / تحويل كاش / جهاز صيانة</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      className="p-1 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition cursor-pointer"
                      title="حذف الصورة"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Active Interactive Conversation Status */}
                {conversationSession && (
                  <div className="flex items-center justify-between p-2 rounded-xl bg-indigo-950/70 border border-indigo-500/30 text-xs animate-fade-in">
                    <span className="text-indigo-300 font-bold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
                      <span>
                        محادثة تفاعلية جارية:{' '}
                        {conversationSession.intent === 'add_customer'
                          ? `إضافة العميل «${conversationSession.data?.name || ''}»`
                          : conversationSession.intent === 'wallet_cash_out'
                          ? `سحب محفظة ${conversationSession.data?.amount ? `${conversationSession.data.amount} ج.م` : ''}`
                          : conversationSession.intent === 'maintenance'
                          ? `استلام جهاز صيانة (${conversationSession.data?.brand || ''})`
                          : 'استكمال البيانات'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setConversationSession(null)}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-bold underline px-1.5 cursor-pointer"
                    >
                      إلغاء المحادثة
                    </button>
                  </div>
                )}

                {/* Chat Input Bar */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition flex items-center justify-center cursor-pointer"
                    title="إرفاق صورة فاتورة مشتريات، إشعار تحويل، أو عطل صيانة"
                  >
                    <ImageIcon className="w-4 h-4 text-indigo-400" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleListening}
                    className={`p-3 rounded-2xl transition flex items-center justify-center cursor-pointer ${
                      isListening
                        ? 'bg-rose-600 text-white animate-pulse shadow-lg shadow-rose-600/40'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                    }`}
                    title={isListening ? 'جارٍ الاستماع... اضغط للإيقاف' : 'تحدث صوتياً بالعامية المصرية'}
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>

                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleProcessPrompt(inputText);
                    }}
                    placeholder={
                      isListening
                        ? 'تحدث الآن باللهجة المصرية...'
                        : selectedImage
                        ? 'اكتب تعليقاً على الصورة (اختياري) ثم اضغط إرسال...'
                        : 'اكتب أمرك أو سؤالك المالي هنا...'
                    }
                    disabled={isLoading}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
                  />

                  <button
                    type="button"
                    onClick={() => handleProcessPrompt(inputText)}
                    disabled={(!inputText.trim() && !selectedImage) || isLoading}
                    className="p-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-2xl transition cursor-pointer shadow-md shadow-indigo-600/30"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Batch SMS Transfers Tab */}
            {activeTab === 'batch_transfers' && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-4 space-y-4 text-xs">
                <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">ألصق رسائل التحويل الكثيرة هنا دفعة واحدة:</span>
                    <span className="text-[10px] text-indigo-400 font-semibold">فودافون كاش • إنستاباي • فوري</span>
                  </div>
                  <textarea
                    rows={4}
                    value={batchRawText}
                    onChange={(e) => setBatchRawText(e.target.value)}
                    placeholder="انسخ والصق 5 أو 10 رسائل تحويل متتالية من الرسائل القصيرة SMS أو لقطات الشاشة هنا..."
                    className="w-full bg-slate-900 border border-slate-700/80 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500 font-mono"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParseBatchTransfers}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-indigo-600/30"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>فحص واستخراج العمليات وفحص التكرار</span>
                    </button>
                  </div>
                </div>

                {/* Parsed Transfers Review Table */}
                {parsedTransfers.length > 0 && (
                  <div className="flex-1 flex flex-col min-h-0 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-300">
                        العمليات المستخرجة ({parsedTransfers.length}):
                      </span>
                      <span className="text-[11px] text-emerald-400 font-bold">
                        إجمالي المؤكد للترحيل:{' '}
                        {parsedTransfers
                          .filter((p) => p.selected && !p.isDuplicate)
                          .reduce((s, p) => s + p.amount, 0)
                          .toLocaleString()}{' '}
                        ج.م
                      </span>
                    </div>

                    <div className="flex-1 overflow-y-auto border border-slate-800 rounded-2xl bg-slate-950/60 divide-y divide-slate-800/80">
                      {parsedTransfers.map((item) => (
                        <div
                          key={item.id}
                          className={`p-3 flex items-center justify-between gap-3 transition ${
                            item.isDuplicate
                              ? 'bg-rose-950/20 opacity-60'
                              : item.selected
                              ? 'bg-indigo-950/20'
                              : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              disabled={item.isDuplicate}
                              onChange={(e) => {
                                setParsedTransfers((prev) =>
                                  prev.map((p) => (p.id === item.id ? { ...p, selected: e.target.checked } : p))
                                );
                              }}
                              className="rounded border-slate-700 text-indigo-600 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white font-mono text-sm">
                                  {item.amount.toLocaleString()} ج.م
                                </span>
                                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-indigo-300 border border-slate-700">
                                  {item.walletName}
                                </span>
                                {item.isDuplicate && (
                                  <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 font-bold flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>مكررة ومسجلة مسبقاً</span>
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 font-mono truncate">
                                مرجع: {item.referenceNo || 'بدون'} • هاتف: {item.senderPhone || '-'}
                              </div>
                            </div>
                          </div>

                          <span className="text-[10px] text-slate-500 font-mono shrink-0">
                            {item.timeStr}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setParsedTransfers([])}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl cursor-pointer"
                      >
                        إلغاء المسودة
                      </button>
                      <button
                        type="button"
                        onClick={handleExecuteSelectedBatch}
                        disabled={isLoading || parsedTransfers.filter((p) => p.selected && !p.isDuplicate).length === 0}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-600/30"
                      >
                        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        <span>تأكيد وترحيل العمليات المحددة للخزينة</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </ModalPortal>
      )}
    </>
  );
};
