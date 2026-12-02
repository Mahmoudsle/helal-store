import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { AIStagedAction } from '../types';
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  Paperclip,
  X,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Loader2,
  HelpCircle,
  ShieldCheck,
  Activity,
  SlidersHorizontal,
  Key,
  ExternalLink,
  FileText,
  ArrowUpRight,
  ArrowDownLeft,
  Package,
  User,
  MessageSquareText,
} from 'lucide-react';
import {
  AssistantContextState,
  ClarificationQuestion,
  normalizeEgyptianSpeech,
  processAssistantMessageLocally,
  ShopLiveContext,
} from '../services/aiAssistantEngine';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  stagedAction?: AIStagedAction | null;
  clarificationQuestion?: ClarificationQuestion | null;
  reportData?: Record<string, any> | null;
  searchResults?: Array<Record<string, any>> | null;
  imagePreview?: string;
  attachmentName?: string;
}

const ACTION_LABELS: Record<string, string> = {
  sale: 'عملية بيع',
  purchase: 'فاتورة شراء',
  expense: 'تسجيل مصروف',
  wallet_cash_out: 'سحب كاش محفظة',
  wallet_cash_in: 'إيداع / تحويل محفظة',
  fawry_transfer: 'تحويل فوري',
  fawry_recharge: 'شحن رصيد فوري',
  yellow_card_atm: 'سحب كارت أصفر',
  debt_collection: 'تحصيل مديونية',
  debt_payment: 'سداد مورد',
  add_customer: 'عميل جديد',
  add_customer_debt: 'تسجيل مديونية',
  record_debt: 'تسجيل مديونية',
  add_supplier: 'مورد جديد',
  maintenance: 'أمر صيانة',
  return_sale: 'مرتجع مبيعات',
  adjust_stock: 'تعديل مخزون',
  update_sale: 'تعديل فاتورة بيع',
  update_expense: 'تعديل مصروف',
  cancel_transaction: 'إلغاء عملية',
};

export const SmartAssistantView: React.FC = () => {
  const {
    executeAIStagedAction,
    accounts,
    products,
    customers,
    suppliers,
    salesInvoices,
    purchaseInvoices,
    expenses,
    transactions,
    maintenanceOrders,
    dailyClosings,
    currentUser,
    theme,
  } = useStore();

  const isDark = theme === 'dark';

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_1',
      role: 'assistant',
      text: 'أهلاً بك يا صاحب المحل. اكتب أو اتكلم باللهجة المصرية عن أي عملية بيع، مديونية، مصروف، محفظة، أو اسألني عن مبيعات وأرباح المحل.',
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [contextState, setContextState] = useState<AssistantContextState>({});
  const [inputText, setInputText] = useState('');
  const [voiceDraftNotice, setVoiceDraftNotice] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isExecutingAction, setIsExecutingAction] = useState<string | null>(null);
  const [actionReasons, setActionReasons] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Secondary Tools / Gemini Config Modal
  const [geminiStatus, setGeminiStatus] = useState<{
    connected: boolean;
    hasKey: boolean;
    model: string;
    keyPreview?: string | null;
  } | null>(null);
  const [isToolsModalOpen, setIsToolsModalOpen] = useState(false);
  const [toolsTab, setToolsTab] = useState<'gemini' | 'sms'>('gemini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [saveKeyError, setSaveKeyError] = useState<string | null>(null);
  const [saveKeySuccess, setSaveKeySuccess] = useState<string | null>(null);

  // Batch SMS quick tool inside modal
  const [smsRawText, setSmsRawText] = useState('');
  const [smsParsedItems, setSmsParsedItems] = useState<any[]>([]);

  // Attachment State (prepared for invoices/documents)
  const [attachedFile, setAttachedFile] = useState<{
    base64: string;
    mimeType: string;
    preview?: string;
    fileName: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchGeminiStatus = async () => {
    try {
      const res = await fetch('/api/ai/status');
      if (res.ok) {
        setGeminiStatus(await res.json());
      }
    } catch {
      // Offline / local mode
    }
  };

  useEffect(() => {
    fetchGeminiStatus();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Egyptian Arabic Speech Recognition (populates input for review before sending)
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = 'ar-EG';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => {
      setIsListening(false);
      showToast('تعذر التقاط الصوت، تأكد من صلاحية الميكروفون أو اكتب نصياً', 'error');
    };
    recognition.onresult = (event: any) => {
      const rawTranscript = event.results[0]?.[0]?.transcript || '';
      if (rawTranscript) {
        const cleaned = normalizeEgyptianSpeech(rawTranscript);
        setInputText((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
        setVoiceDraftNotice(true);
      }
    };

    recognitionRef.current = recognition;
  }, []);

  const toggleVoiceInput = () => {
    if (!recognitionRef.current) {
      showToast('المتصفح لا يدعم الإدخال الصوتي المباشر، يمكنك الكتابة نصياً', 'error');
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch {
        setIsListening(false);
      }
    }
  };

  const getShopContextSnapshot = (): ShopLiveContext => ({
    accounts,
    products,
    customers,
    suppliers,
    salesInvoices,
    purchaseInvoices,
    expenses,
    transactions,
    maintenanceOrders,
    dailyClosings,
    currentUser: currentUser
      ? {
          id: currentUser.id,
          name: currentUser.name,
          role: currentUser.role,
          permissions: currentUser.permissions,
        }
      : undefined,
  });

  const handleSendMessage = async (textToSend?: string) => {
    const promptText = (textToSend ?? inputText).trim();
    if (!promptText && !attachedFile) return;

    const userMsg: ChatMessage = {
      id: 'msg_' + Date.now(),
      role: 'user',
      text: promptText || `مستند مرفق: ${attachedFile?.fileName || 'صورة'}`,
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      imagePreview: attachedFile?.preview,
      attachmentName: attachedFile?.fileName,
    };

    const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setVoiceDraftNotice(false);
    const currentAttachment = attachedFile;
    setAttachedFile(null);
    setIsLoading(true);

    const liveShopCtx = getShopContextSnapshot();

    try {
      const response = await fetch('/api/ai/chat-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText || 'افحص المستند المرفق واستخرج البيانات بدقة للمراجعة قبل التسجيل',
          imageBase64: currentAttachment?.base64,
          imageMimeType: currentAttachment?.mimeType,
          conversationSession: contextState,
          conversationHistory: historySnapshot,
          shopContext: {
            ...liveShopCtx,
            products: products.slice(0, 80),
            customers: customers.slice(0, 80),
            suppliers: suppliers.slice(0, 40),
            salesInvoices: salesInvoices.slice(0, 40),
            expenses: expenses.slice(0, 40),
            transactions: transactions.slice(0, 40),
            maintenanceOrders: maintenanceOrders.slice(0, 20),
          },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          const msgId = 'asst_' + Date.now();
          const assistantMsg: ChatMessage = {
            id: msgId,
            role: 'assistant',
            text: data.reply || data.responseText || 'تمت معالجة طلبك.',
            time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
            stagedAction: data.stagedAction || null,
            clarificationQuestion: data.clarificationQuestion || null,
            reportData: data.reportData || null,
            searchResults: data.searchResults || null,
          };

          if (data.stagedAction?.payload?.reason || data.stagedAction?.payload?.editReason) {
            setActionReasons((prev) => ({
              ...prev,
              [msgId]: data.stagedAction.payload.editReason || data.stagedAction.payload.reason,
            }));
          }

          setMessages((prev) => [...prev, assistantMsg]);
          if (data.conversationSession !== undefined) {
            setContextState(data.conversationSession || {});
          }
          setIsLoading(false);
          return;
        }
      }
      throw new Error('Fallback to local engine');
    } catch {
      const localResult = processAssistantMessageLocally(promptText, contextState, liveShopCtx);
      const msgId = 'asst_' + Date.now();
      const assistantMsg: ChatMessage = {
        id: msgId,
        role: 'assistant',
        text: localResult.reply,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        stagedAction: localResult.stagedAction || null,
        clarificationQuestion: localResult.clarificationQuestion || null,
        reportData: localResult.reportData || null,
        searchResults: localResult.searchResults || null,
      };

      if (localResult.stagedAction?.payload?.reason || localResult.stagedAction?.payload?.editReason) {
        setActionReasons((prev) => ({
          ...prev,
          [msgId]: localResult.stagedAction!.payload.editReason || localResult.stagedAction!.payload.reason,
        }));
      }

      setMessages((prev) => [...prev, assistantMsg]);
      setContextState(localResult.contextState || {});
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecuteAction = async (msgId: string, action: AIStagedAction) => {
    const customReason = (actionReasons[msgId] ?? '').trim();
    if (action.requiresReason && !customReason && !action.payload?.reason && !action.payload?.editReason) {
      showToast('يرجى كتابة سبب التعديل أو الإلغاء قبل الاعتماد', 'error');
      return;
    }

    const actionToRun: AIStagedAction = customReason
      ? {
          ...action,
          payload: {
            ...action.payload,
            reason: customReason,
            editReason: customReason,
          },
        }
      : action;

    setIsExecutingAction(msgId);
    try {
      const result = await executeAIStagedAction(actionToRun);
      if (result.success) {
        showToast(result.message || 'تم التنفيذ بنجاح', 'success');

        // Link newly created customer to active conversation context to avoid duplicates on follow-up
        if (result.createdEntity && (action.actionType === 'add_customer' || action.actionType === 'add_customer_debt' || action.actionType === 'record_debt')) {
          setContextState((prev) => ({
            ...prev,
            activeCustomer: {
              id: result.createdEntity.id,
              name: result.createdEntity.name,
              balanceDebt: result.createdEntity.balanceDebt,
            },
          }));
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  stagedAction: null,
                  text: `${m.text}\n\n✅ ${result.message}`,
                }
              : m
          )
        );
      } else {
        showToast(result.message || 'فشل تنفيذ العملية', 'error');
      }
    } catch {
      showToast('حدث خطأ أثناء تنفيذ العملية', 'error');
    } finally {
      setIsExecutingAction(null);
    }
  };

  const handleRejectAction = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              stagedAction: null,
              text: `${m.text}\n\n❌ تم إلغاء العملية ولم يتم تعديل أي بيانات.`,
            }
          : m
      )
    );
    showToast('تم إلغاء العملية', 'error');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.includes('pdf')) {
      showToast('يرجى اختيار صورة أو ملف PDF صالح', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setAttachedFile({
        base64,
        mimeType: file.type || 'image/jpeg',
        preview: file.type.startsWith('image/') ? base64 : undefined,
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetChat = () => {
    setMessages([
      {
        id: 'welcome_' + Date.now(),
        role: 'assistant',
        text: 'تم بدء محادثة جديدة وتصفير السياق السابق. تفضل بطلبك.',
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setContextState({});
    setVoiceDraftNotice(false);
  };

  const handleSaveGeminiKey = async () => {
    if (!apiKeyInput.trim()) {
      setSaveKeyError('يرجى إدخال مفتاح API أولاً');
      return;
    }
    setIsSavingKey(true);
    setSaveKeyError(null);
    setSaveKeySuccess(null);
    try {
      const res = await fetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setSaveKeySuccess(data.message || 'تم ربط Gemini بنجاح');
        fetchGeminiStatus();
        setApiKeyInput('');
      } else {
        setSaveKeyError(data.error || 'فشل التحقق من المفتاح');
      }
    } catch {
      setSaveKeyError('تعذر الاتصال بالخادم');
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleParseSmsBatch = () => {
    if (!smsRawText.trim()) return;
    const blocks = smsRawText.split(/\n{2,}|\r\n\r\n|(?=تم تحويل|تم استلام|Vodafone Cash|InstaPay)/gi);
    const items: any[] = [];
    blocks.forEach((blk, idx) => {
      const txt = blk.trim();
      if (txt.length < 10) return;
      const amtMatch = txt.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|ج\.م|EGP|LE)/i) || txt.match(/(?:مبلغ|قيمة)\s*(\d+(?:\.\d+)?)/i);
      const amount = amtMatch ? parseFloat(amtMatch[1]) : 0;
      if (amount > 0) {
        items.push({
          id: `sms_${idx}_${Date.now()}`,
          amount,
          wallet: /انستا|instapay/i.test(txt) ? 'إنستاباي' : 'فودافون كاش',
          raw: txt,
        });
      }
    });
    setSmsParsedItems(items);
  };

  const starterExamples = [
    'النهارده بعت سماعة بـ 350 كاش',
    'متولي الميكانيكي عليه 600',
    'مبيعات النهارده كام؟',
    'كام فلوس موجودة في الخزنة والمحافظ؟',
  ];

  return (
    <div
      className={`flex flex-col h-[calc(100dvh-135px)] lg:h-[calc(100vh-115px)] min-h-[520px] max-w-4xl mx-auto w-full rounded-3xl border shadow-xl overflow-hidden font-['Cairo',sans-serif] transition-colors ${
        isDark
          ? 'bg-[#0b1222] border-slate-800 text-slate-100'
          : 'bg-white border-slate-200 text-slate-800'
      }`}
    >
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl shadow-lg text-xs font-bold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-600 text-white'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Clean Minimal Header */}
      <div
        className={`flex items-center justify-between px-4 sm:px-6 py-3.5 border-b shrink-0 ${
          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/90 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black truncate">مساعد الهلال الذكي</h1>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  geminiStatus?.connected
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-indigo-500/15 text-indigo-400'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${geminiStatus?.connected ? 'bg-emerald-500' : 'bg-indigo-400'}`} />
                {geminiStatus?.connected ? 'متصل' : 'محرك محلي'}
              </span>
            </div>
            <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              فهم طبيعي باللهجة المصرية • مراجعة وتأكيد قبل أي قيد مالي
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {contextState.activeCustomer && (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-[11px] font-bold">
              <User className="w-3.5 h-3.5" />
              <span>{contextState.activeCustomer.name}</span>
              <button
                type="button"
                onClick={() => setContextState((prev) => ({ ...prev, activeCustomer: null }))}
                className="hover:opacity-75 cursor-pointer"
                title="إلغاء ربط العميل"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsToolsModalOpen(true)}
            className={`p-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
            title="إعدادات الذكاء الاصطناعي وأدوات التحويل"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleResetChat}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
            title="محادثة جديدة"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">جديد</span>
          </button>
        </div>
      </div>

      {/* Active Context Mobile Pill */}
      {contextState.activeCustomer && (
        <div className="sm:hidden flex items-center justify-between px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-amber-500 text-xs font-bold">
          <span>السياق النشط: {contextState.activeCustomer.name}</span>
          <button
            type="button"
            onClick={() => setContextState((prev) => ({ ...prev, activeCustomer: null }))}
            className="p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Conversation Thread */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
        {messages.length <= 1 && (
          <div className="flex flex-wrap gap-2 pb-2">
            {starterExamples.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSendMessage(ex)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-indigo-500/50 hover:text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-indigo-400 hover:text-slate-900'
                }`}
              >
                {ex}
              </button>
            ))}
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-2`}
          >
            {/* Message Bubble */}
            <div
              className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-br-xs shadow-md shadow-indigo-600/15'
                  : isDark
                  ? 'bg-slate-900 border border-slate-800 text-slate-100 rounded-bl-xs'
                  : 'bg-slate-100 border border-slate-200 text-slate-800 rounded-bl-xs'
              }`}
            >
              {msg.imagePreview && (
                <div className="mb-2.5 rounded-xl overflow-hidden border border-white/20 max-w-xs">
                  <img src={msg.imagePreview} alt="مستند مرفق" className="w-full h-auto object-cover" />
                </div>
              )}
              {!msg.imagePreview && msg.attachmentName && (
                <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-bold">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{msg.attachmentName}</span>
                </div>
              )}
              <p>{msg.text}</p>
            </div>

            <span className={`text-[10px] px-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              {msg.time}
            </span>

            {/* Clarification Card (Zero Guessing) */}
            {msg.clarificationQuestion && (
              <div className="max-w-[92%] sm:max-w-[78%] w-full bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-amber-500 font-bold text-xs">
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{msg.clarificationQuestion.text}</span>
                </div>
                {msg.clarificationQuestion.options?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {msg.clarificationQuestion.options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendMessage(opt)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-500 hover:text-white border border-amber-500/40 text-xs font-bold transition cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Live Report Card */}
            {msg.reportData && (
              <div
                className={`max-w-[92%] sm:max-w-[82%] w-full rounded-2xl p-4 border space-y-3 ${
                  isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-400">
                  <Activity className="w-4 h-4" />
                  <span>أرقام فعلية من سجلات المحل</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {msg.reportData.cashBalance !== undefined && (
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="text-[10px] text-slate-400 block">الخزنة النقدية</span>
                      <strong className="text-sm text-emerald-500">{Number(msg.reportData.cashBalance).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                  {msg.reportData.walletsBalance !== undefined && (
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="text-[10px] text-slate-400 block">المحافظ الإلكترونية</span>
                      <strong className="text-sm text-blue-500">{Number(msg.reportData.walletsBalance).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                  {msg.reportData.totalLiquidity !== undefined && (
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="text-[10px] text-slate-400 block">إجمالي السيولة</span>
                      <strong className="text-sm text-amber-500">{Number(msg.reportData.totalLiquidity).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                  {msg.reportData.todaySalesTotal !== undefined && (
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="text-[10px] text-slate-400 block">مبيعات اليوم</span>
                      <strong className="text-sm text-emerald-500">{Number(msg.reportData.todaySalesTotal).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                  {msg.reportData.totalWeekNetProfit !== undefined && (
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="text-[10px] text-slate-400 block">صافي ربح الأسبوع</span>
                      <strong className="text-sm text-teal-500">{Number(msg.reportData.totalWeekNetProfit).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                  {msg.reportData.totalDebts !== undefined && (
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="text-[10px] text-slate-400 block">مديونيات العملاء</span>
                      <strong className="text-sm text-rose-500">{Number(msg.reportData.totalDebts).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Staged Action Confirmation Card */}
            {msg.stagedAction && (
              <div
                className={`max-w-[94%] sm:max-w-[84%] w-full rounded-2xl p-4 border-2 border-indigo-500/40 shadow-lg space-y-3.5 ${
                  isDark ? 'bg-slate-900' : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/40">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="text-xs sm:text-sm font-black">تأكيد الإجراء قبل التنفيذ</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-indigo-500/15 text-indigo-400">
                    {ACTION_LABELS[msg.stagedAction.actionType || msg.stagedAction.type || ''] ||
                      msg.stagedAction.actionType}
                  </span>
                </div>

                <p className="text-xs sm:text-sm font-semibold leading-relaxed">
                  {msg.stagedAction.summary}
                </p>

                {/* Accounting Impact Preview */}
                <div
                  className={`rounded-xl p-3 border space-y-2 text-xs ${
                    isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  {msg.stagedAction.payload?.customerName && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">العميل:</span>
                      <strong>{msg.stagedAction.payload.customerName}</strong>
                    </div>
                  )}
                  {msg.stagedAction.payload?.supplierName && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">المورد:</span>
                      <strong>{msg.stagedAction.payload.supplierName}</strong>
                    </div>
                  )}
                  {msg.stagedAction.payload?.total !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">الإجمالي:</span>
                      <strong className="text-emerald-500">{Number(msg.stagedAction.payload.total).toLocaleString()} ج.م</strong>
                    </div>
                  )}
                  {msg.stagedAction.payload?.amount !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">المبلغ:</span>
                      <strong className="text-amber-500">{Number(msg.stagedAction.payload.amount).toLocaleString()} ج.م</strong>
                    </div>
                  )}

                  {/* Impact Deltas */}
                  {msg.stagedAction.impactPreview?.accountsDelta?.map((ad, i) => (
                    <div key={i} className="flex justify-between items-center pt-1 border-t border-slate-800/30">
                      <span className="text-slate-400 flex items-center gap-1">
                        {ad.delta >= 0 ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
                        )}
                        {ad.accountName}:
                      </span>
                      <strong className={ad.delta >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                        {ad.delta >= 0 ? `+${ad.delta.toLocaleString()}` : ad.delta.toLocaleString()} ج.م
                      </strong>
                    </div>
                  ))}

                  {msg.stagedAction.impactPreview?.stockDelta?.map(
                    (sd, i) =>
                      sd.beforeQty !== undefined && (
                        <div key={i} className="flex justify-between items-center pt-1 border-t border-slate-800/30">
                          <span className="text-slate-400 flex items-center gap-1">
                            <Package className="w-3.5 h-3.5 text-blue-400" />
                            مخزون {sd.productName}:
                          </span>
                          <strong>
                            {sd.beforeQty} ← {sd.afterQty} قطعة
                          </strong>
                        </div>
                      )
                  )}

                  {msg.stagedAction.impactPreview?.beforeSnapshot && msg.stagedAction.impactPreview?.afterSnapshot && (
                    <div className="pt-1.5 border-t border-slate-800/30 text-[11px] space-y-1">
                      <div className="text-slate-400">
                        قبل التعديل: <span className="font-mono">{JSON.stringify(msg.stagedAction.impactPreview.beforeSnapshot)}</span>
                      </div>
                      <div className="text-indigo-400">
                        بعد التعديل: <span className="font-mono">{JSON.stringify(msg.stagedAction.impactPreview.afterSnapshot)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Mandatory Reason Input for Sensitive Edits / Cancellations / Adjustments */}
                {msg.stagedAction.requiresReason && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-400">
                      سبب التعديل / الإلغاء (يُسجّل في سجل الرقابة):
                    </label>
                    <input
                      type="text"
                      value={actionReasons[msg.id] ?? ''}
                      onChange={(e) => setActionReasons((prev) => ({ ...prev, [msg.id]: e.target.value }))}
                      placeholder="اكتب السبب بوضوح..."
                      className={`w-full rounded-xl px-3 py-2 text-xs border focus:outline-hidden ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-white focus:border-indigo-500'
                          : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-500'
                      }`}
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleRejectAction(msg.id)}
                    disabled={isExecutingAction === msg.id}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExecuteAction(msg.id, msg.stagedAction!)}
                    disabled={isExecutingAction === msg.id}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-600/20"
                  >
                    {isExecutingAction === msg.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري الحفظ...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>تأكيد وتنفيذ</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-500/10 text-indigo-400 text-xs w-fit">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>جاري الفهم والتحقق من البيانات...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div
        className={`p-3 sm:p-4 border-t shrink-0 space-y-2 ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        {voiceDraftNotice && (
          <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-[11px] font-bold">
            <span>تم تحويل الصوت إلى نص — راجع الأرقام والأسماء ثم اضغط إرسال</span>
            <button
              type="button"
              onClick={() => {
                setInputText('');
                setVoiceDraftNotice(false);
              }}
              className="hover:text-rose-400 cursor-pointer"
            >
              مسح
            </button>
          </div>
        )}

        {attachedFile && (
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs w-fit">
            {attachedFile.preview ? (
              <img src={attachedFile.preview} alt="معاينة" className="w-8 h-8 rounded-lg object-cover" />
            ) : (
              <FileText className="w-5 h-5 text-indigo-400" />
            )}
            <span className="font-bold truncate max-w-[180px]">{attachedFile.fileName}</span>
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              className="p-0.5 hover:text-rose-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*,.pdf"
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`p-2.5 sm:p-3 rounded-2xl border transition shrink-0 cursor-pointer ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900'
            }`}
            title="إرفاق صورة أو مستند"
          >
            <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={toggleVoiceInput}
            className={`p-2.5 sm:p-3 rounded-2xl transition shrink-0 cursor-pointer ${
              isListening
                ? 'bg-rose-600 text-white animate-pulse shadow-md shadow-rose-600/30'
                : 'bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-400 border border-indigo-500/30'
            }`}
            title={isListening ? 'إيقاف الاستماع' : 'إدخال صوتي باللهجة المصرية'}
          >
            {isListening ? <MicOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              if (!e.target.value) setVoiceDraftNotice(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder={isListening ? 'جاري الاستماع باللهجة المصرية...' : 'اكتب طلبك هنا (مثال: بعت سماعة بـ 350 كاش)...'}
            className={`flex-1 rounded-2xl px-4 py-2.5 sm:py-3 text-xs sm:text-sm border focus:outline-hidden transition ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-500 focus:border-indigo-500'
                : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-500'
            }`}
          />

          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={(!inputText.trim() && !attachedFile) || isLoading}
            className="p-2.5 sm:p-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-2xl transition shrink-0 shadow-md shadow-indigo-600/20 cursor-pointer"
            title="إرسال"
          >
            <Send className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* Lightweight Secondary Tools Modal (Gemini Key + Batch SMS) */}
      {isToolsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div
            className={`rounded-3xl p-5 max-w-lg w-full border shadow-2xl space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800/30 pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setToolsTab('gemini')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    toolsTab === 'gemini' ? 'bg-indigo-600 text-white' : 'bg-slate-800/50 text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5" />
                    إعدادات Gemini
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolsTab('sms')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    toolsTab === 'sms' ? 'bg-indigo-600 text-white' : 'bg-slate-800/50 text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MessageSquareText className="w-3.5 h-3.5" />
                    تحويل رسائل SMS
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsToolsModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800/40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {toolsTab === 'gemini' ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-400">
                  الحالة الحالية:{' '}
                  <strong className={geminiStatus?.connected ? 'text-emerald-500' : 'text-amber-500'}>
                    {geminiStatus?.connected ? `متصل (${geminiStatus.model})` : 'يعمل بالمحرك المحلي'}
                  </strong>
                </p>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="أدخل مفتاح Google Gemini API (AIzaSy...)"
                  className={`w-full rounded-xl px-3 py-2.5 border font-mono ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-400 inline-flex items-center gap-1 underline"
                >
                  <span>الحصول على مفتاح من Google AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {saveKeyError && <p className="text-rose-500 font-bold">{saveKeyError}</p>}
                {saveKeySuccess && <p className="text-emerald-500 font-bold">{saveKeySuccess}</p>}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveGeminiKey}
                    disabled={isSavingKey || !apiKeyInput.trim()}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingKey ? 'جاري الاختبار...' : 'حفظ وتفعيل'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <textarea
                  rows={4}
                  value={smsRawText}
                  onChange={(e) => setSmsRawText(e.target.value)}
                  placeholder="الصق رسائل تحويل فودافون كاش أو إنستاباي هنا لتحويلها إلى محادثة..."
                  className={`w-full rounded-xl p-3 border ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
                <div className="flex justify-between items-center">
                  <button
                    type="button"
                    onClick={handleParseSmsBatch}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                  >
                    استخراج الرسائل
                  </button>
                  {smsParsedItems.length > 0 && (
                    <span className="text-emerald-500 font-bold">تم استخراج {smsParsedItems.length} رسالة</span>
                  )}
                </div>
                {smsParsedItems.map((it) => (
                  <div
                    key={it.id}
                    className={`flex items-center justify-between p-2.5 rounded-xl border ${
                      isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span>
                      {it.wallet} — <strong>{it.amount} ج.م</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsModalOpen(false);
                        handleSendMessage(`سحب ${it.amount} جنيه من محفظة ${it.wallet}`);
                      }}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      تجهيز للمراجعة
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
