import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { AIStagedAction } from '../types';
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  Paperclip,
  Image as ImageIcon,
  X,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Receipt,
  Wallet,
  TrendingUp,
  UserCheck,
  Package,
  Loader2,
  HelpCircle,
  Trash2,
  Coins,
  ShieldCheck,
  CreditCard,
  MessageSquare,
  Activity,
  ArrowRight,
  Eye,
  Camera,
  Key,
  ExternalLink,
} from 'lucide-react';
import {
  AssistantContextState,
  ClarificationQuestion,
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
  imagePreview?: string;
}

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
  } = useStore();

  // Conversation & Context State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_1',
      role: 'assistant',
      text: 'أهلاً بك يا صاحب المحل في المساعد الذكي للهلال ستور 🌙.\nتحدث صوتياً أو اكتب بالعامية المصرية كما تحب.\nسأفهم كلامك وأسألك لتوضيح أي نقطة غامضة، ولن يتم ترحيل أي عملية مالية إلا بعد موافقتك الصريحة.',
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [contextState, setContextState] = useState<AssistantContextState>({});
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isExecutingAction, setIsExecutingAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Gemini Vision Status & Key Configuration State
  const [geminiStatus, setGeminiStatus] = useState<{
    connected: boolean;
    hasKey: boolean;
    model: string;
    keyPreview?: string | null;
  } | null>(null);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [saveKeyError, setSaveKeyError] = useState<string | null>(null);
  const [saveKeySuccess, setSaveKeySuccess] = useState<string | null>(null);
  const [isVisionAnalyzing, setIsVisionAnalyzing] = useState(false);

  // Attachment (Image / Document) State
  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    preview: string;
    fileName: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Gemini Vision Status
  const fetchGeminiStatus = async () => {
    try {
      const res = await fetch('/api/ai/status');
      if (res.ok) {
        const data = await res.json();
        setGeminiStatus(data);
      }
    } catch (err) {
      console.warn('Failed to fetch Gemini status:', err);
    }
  };

  useEffect(() => {
    fetchGeminiStatus();
  }, []);

  const handleSaveGeminiKey = async () => {
    if (!apiKeyInput.trim()) {
      setSaveKeyError('يرجى كتابة أو لصق مفتاح API أولاً');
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
        setSaveKeySuccess(data.message || 'تم ربط وتفعيل Gemini Vision بنجاح!');
        fetchGeminiStatus();
        showToast('تم تفعيل Gemini Vision بنجاح ⚡', 'success');
        setTimeout(() => {
          setIsConfigModalOpen(false);
          setSaveKeySuccess(null);
          setApiKeyInput('');
        }, 1500);
      } else {
        setSaveKeyError(data.error || 'فشل التحقق من المفتاح');
      }
    } catch {
      setSaveKeyError('تعذر الاتصال بالخادم لحفظ المفتاح');
    } finally {
      setIsSavingKey(false);
    }
  };

  // Scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Speech Recognition Setup (ar-EG)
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
        const transcript = event.results[0]?.[0]?.transcript;
        if (transcript) {
          setInputText(transcript);
          handleSendMessage(transcript);
        }
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleVoiceInput = () => {
    if (!recognitionRef.current) {
      showToast('المتصفح لا يدعم التعرف الصوتي، يمكنك الكتابة نصياً', 'error');
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.warn('Recognition start error:', err);
      }
    }
  };

  // Build Live Shop Context snapshot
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
  });

  // Main Message Submission
  const handleSendMessage = async (textToSend?: string) => {
    const promptText = (textToSend || inputText).trim();
    if (!promptText && !attachedImage) return;

    const userMsgId = 'msg_' + Date.now();
    const nowTime = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    const userMessage: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: promptText || '📷 فحص المستند المرفق بالرؤية البصرية',
      time: nowTime,
      imagePreview: attachedImage?.preview,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputText('');
    const currentAttachment = attachedImage;
    setAttachedImage(null);
    setIsLoading(true);
    if (currentAttachment) setIsVisionAnalyzing(true);

    const liveShopCtx = getShopContextSnapshot();

    try {
      // 1. Try server backend endpoint first
      const response = await fetch('/api/ai/chat-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText || 'قم بفحص المستند المرفق واستخراج بياناته بدقة بالرؤية البصرية',
          imageBase64: currentAttachment?.base64,
          imageMimeType: currentAttachment?.mimeType,
          conversationSession: contextState,
          shopContext: {
            accounts,
            products: products.slice(0, 50),
            customers: customers.slice(0, 50),
            suppliers: suppliers.slice(0, 30),
            salesInvoices: salesInvoices.slice(0, 30),
            expenses: expenses.slice(0, 30),
            transactions: transactions.slice(0, 30),
            maintenanceOrders: maintenanceOrders.slice(0, 20),
          },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          const assistantMsg: ChatMessage = {
            id: 'asst_' + Date.now(),
            role: 'assistant',
            text: data.reply || data.responseText || 'تمت معالجة طلبك.',
            time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
            stagedAction: data.stagedAction || null,
            clarificationQuestion: data.clarificationQuestion || null,
            reportData: data.reportData || null,
          };

          setMessages((prev) => [...prev, assistantMsg]);
          if (data.conversationSession) {
            setContextState(data.conversationSession);
          }
          setIsLoading(false);
          return;
        }
      }
      throw new Error('Fallback to local engine');
    } catch {
      // 2. Deterministic high-precision Local Dialect Engine (works 100% offline)
      const localResult = processAssistantMessageLocally(promptText, contextState, liveShopCtx);

      const assistantMsg: ChatMessage = {
        id: 'asst_' + Date.now(),
        role: 'assistant',
        text: localResult.reply,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        stagedAction: localResult.stagedAction || null,
        clarificationQuestion: localResult.clarificationQuestion || null,
        reportData: localResult.reportData || null,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setContextState(localResult.contextState);
    } finally {
      setIsLoading(false);
      setIsVisionAnalyzing(false);
    }
  };

  // Execute an Approved Staged Action
  const handleExecuteAction = async (msgId: string, action: AIStagedAction) => {
    setIsExecutingAction(msgId);
    try {
      const result = await executeAIStagedAction(action);
      if (result.success) {
        showToast(result.message || 'تم تنفيذ العملية بنجاح', 'success');

        // Mark the action as executed in the message
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  stagedAction: null,
                  text: `${m.text}\n\n✅ تم اعتماد وتنفيذ العملية بنجاح في السجلات الرسمية (${result.message})`,
                }
              : m
          )
        );
      } else {
        showToast(result.message || 'فشل تنفيذ العملية', 'error');
      }
    } catch (err: any) {
      console.error('Execute action error:', err);
      showToast('حدث خطأ أثناء تنفيذ العملية', 'error');
    } finally {
      setIsExecutingAction(null);
    }
  };

  // Reject / Cancel Staged Action
  const handleRejectAction = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              stagedAction: null,
              text: `${m.text}\n\n❌ تم إلغاء هذه العملية ولم يتم ترحيل أي بيانات.`,
            }
          : m
      )
    );
    showToast('تم إلغاء الأمر', 'error');
  };

  // Handle Clarification Option Click
  const handleSelectClarificationOption = (optionText: string) => {
    handleSendMessage(optionText);
  };

  // File Upload Handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/') && !file.type.includes('pdf')) {
      showToast('يرجى اختيار صورة فاتورة أو مستند صالح', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setAttachedImage({
        base64,
        mimeType: file.type || 'image/jpeg',
        preview: base64,
        fileName: file.name,
      });
      showToast(`تم إرفاق: ${file.name}`, 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Reset / Clear Conversation
  const handleResetChat = () => {
    setMessages([
      {
        id: 'welcome_' + Date.now(),
        role: 'assistant',
        text: 'أهلاً بك مجدداً يا صاحب المحل 🌙.\nتم بدء جلسة محادثة جديدة وتصفير السياق السابق.',
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setContextState({});
    showToast('تم بدء محادثة جديدة', 'success');
  };

  // Quick Action Prompts
  const quickPrompts = [
    { label: 'بعت سماعة بـ 350 كاش', prompt: 'النهارده بعت سماعة بـ 350 كاش', icon: Receipt },
    { label: 'متولي الميكانيكي عليه 600', prompt: 'متولي الميكانيكي عليه 600', icon: UserCheck },
    { label: 'صرفت 500 جنيه كهرباء', prompt: 'صرفت 500 جنيه كهرباء من الخزنة', icon: Coins },
    { label: 'مبيعات النهارده كام؟', prompt: 'مبيعات النهارده كام؟', icon: TrendingUp },
    { label: 'أنا كسبت كام الأسبوع ده؟', prompt: 'أنا كسبت كام الأسبوع ده؟', icon: Activity },
    { label: 'فلوس الخزنة والمحافظ كام؟', prompt: 'كام فلوس موجودة في الخزنة والمحافظ؟', icon: Wallet },
  ];

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] min-h-[580px] max-w-5xl mx-auto w-full bg-slate-950/80 border border-slate-800/80 rounded-3xl shadow-2xl backdrop-blur-xl overflow-hidden font-['Cairo',sans-serif]">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl shadow-xl text-xs font-bold transition-all flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-500/90 text-white border border-emerald-400/40 backdrop-blur-md'
              : 'bg-rose-500/90 text-white border border-rose-400/40 backdrop-blur-md'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 1. Header Bar: Assistant Persona & Live State */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-slate-900/90 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Sparkles className="w-5 h-5 text-white animate-pulse" />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-slate-900 rounded-full" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black text-white tracking-wide">
                المساعد الذكي — EL HELAL STORE
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded-full">
                AI 2.0
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              يفهم اللهجة المصرية • يمنع التخمين الخاطئ • اعتماد صريح لكل قيد مالي
            </p>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2">
          {/* Gemini Vision Status & Connect Button */}
          <button
            type="button"
            onClick={() => {
              setIsConfigModalOpen(true);
              setSaveKeyError(null);
              setSaveKeySuccess(null);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition shadow-xs cursor-pointer ${
              geminiStatus?.connected
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40 ring-2 ring-amber-500/20 animate-pulse'
            }`}
            title="إعدادات وحالة الاتصال بـ Gemini Vision"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {geminiStatus?.connected ? 'Gemini Vision متصل ⚡' : 'ربط Gemini Vision 🔑'}
            </span>
            <span className="sm:hidden">
              {geminiStatus?.connected ? 'Vision ⚡' : 'ربط AI 🔑'}
            </span>
          </button>

          {contextState.activeCustomer && (
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-xl text-xs font-bold">
              <span>العميل النشط: {contextState.activeCustomer.name}</span>
              <button
                type="button"
                onClick={() => setContextState((prev) => ({ ...prev, activeCustomer: null }))}
                className="hover:text-amber-100 p-0.5"
                title="إزالة العميل من السياق الحالي"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleResetChat}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white border border-slate-700/60 text-xs font-bold transition shadow-xs"
            title="بدء محادثة جديدة وتصفير الذاكرة السريعة"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">جلسة جديدة</span>
          </button>
        </div>
      </div>

      {/* 2. Messages Container */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 scroll-smooth">
        {/* Quick Suggestion Chips (Shown on start or when short conversation) */}
        {messages.length <= 2 && (
          <div className="space-y-2 mb-4">
            <span className="text-[11px] font-bold text-slate-400 block px-1">
              أمثلة سريعة يمكنك النقر عليها أو نطقها صوتياً:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {quickPrompts.map((q, idx) => {
                const Icon = q.icon;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(q.prompt)}
                    className="flex items-center gap-2 p-2.5 bg-slate-900/60 hover:bg-slate-800 border border-slate-800/80 hover:border-indigo-500/50 rounded-2xl text-start transition text-xs group"
                  >
                    <div className="p-1.5 rounded-xl bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-slate-300 group-hover:text-white font-medium truncate">
                      {q.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-2`}
          >
            {/* Message Bubble */}
            <div
              className={`max-w-[92%] sm:max-w-[80%] rounded-3xl p-4 sm:p-5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words shadow-lg transition-all ${
                msg.role === 'user'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-br-none shadow-indigo-600/20'
                  : 'bg-slate-900/90 text-slate-100 border border-slate-800 rounded-bl-none shadow-black/40'
              }`}
            >
              {/* Attached Image Preview inside user bubble */}
              {msg.imagePreview && (
                <div className="mb-3 rounded-2xl overflow-hidden border border-white/20 max-w-xs">
                  <img src={msg.imagePreview} alt="مستند مرفق" className="w-full h-auto object-cover" />
                </div>
              )}

              <p>{msg.text}</p>
            </div>

            {/* Timestamp */}
            <span className="text-[10px] text-slate-500 px-2">{msg.time}</span>

            {/* 3. Clarification Question Card (Zero Guessing Dialog) */}
            {msg.clarificationQuestion && (
              <div className="max-w-[92%] sm:max-w-[80%] w-full bg-amber-500/10 border border-amber-500/30 rounded-3xl p-4 space-y-3 shadow-lg">
                <div className="flex items-center gap-2 text-amber-300 font-bold text-xs">
                  <HelpCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{msg.clarificationQuestion.text}</span>
                </div>
                {msg.clarificationQuestion.options && msg.clarificationQuestion.options.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {msg.clarificationQuestion.options.map((opt, oIdx) => (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => handleSelectClarificationOption(opt)}
                        className="px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-400/40 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4. Live Report Data Display Card */}
            {msg.reportData && (
              <div className="max-w-[92%] sm:max-w-[80%] w-full bg-slate-900/90 border border-slate-700/60 rounded-3xl p-4 shadow-xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-300 border-b border-slate-800 pb-2">
                  <Activity className="w-4 h-4 text-indigo-400" />
                  <span>بيانات التقرير الفعلي المباشر</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {msg.reportData.cashBalance !== undefined && (
                    <div className="bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">نقدية الخزنة</span>
                      <strong className="text-sm text-emerald-400">
                        {Number(msg.reportData.cashBalance).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.reportData.walletsBalance !== undefined && (
                    <div className="bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">أرصدة المحافظ</span>
                      <strong className="text-sm text-blue-400">
                        {Number(msg.reportData.walletsBalance).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.reportData.totalLiquidity !== undefined && (
                    <div className="bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">إجمالي السيولة</span>
                      <strong className="text-sm text-amber-400">
                        {Number(msg.reportData.totalLiquidity).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.reportData.todaySalesTotal !== undefined && (
                    <div className="bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">مبيعات اليوم</span>
                      <strong className="text-sm text-emerald-400">
                        {Number(msg.reportData.todaySalesTotal).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.reportData.totalWeekNetProfit !== undefined && (
                    <div className="bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">صافي ربح الأسبوع</span>
                      <strong className="text-sm text-teal-400">
                        {Number(msg.reportData.totalWeekNetProfit).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.reportData.totalDebts !== undefined && (
                    <div className="bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">ديون العملاء بالخارج</span>
                      <strong className="text-sm text-rose-400">
                        {Number(msg.reportData.totalDebts).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 5. Staged Action Review & Confirmation Barrier Card */}
            {msg.stagedAction && (
              <div className="max-w-[92%] sm:max-w-[85%] w-full bg-slate-900 border-2 border-indigo-500/40 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
                {/* Header Badge */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-indigo-400" />
                    <span className="text-xs sm:text-sm font-black text-white">
                      إجراء محاسبي بانتظار اعتمادك
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 text-[11px] font-black rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {msg.stagedAction.actionType === 'sale'
                      ? 'فاتورة مبيعات'
                      : msg.stagedAction.actionType === 'purchase'
                      ? 'فاتورة مشتريات'
                      : msg.stagedAction.actionType === 'expense'
                      ? 'تسجيل مصروف'
                      : msg.stagedAction.actionType === 'wallet_cash_out'
                      ? 'سحب كاش محفظة'
                      : msg.stagedAction.actionType === 'wallet_cash_in'
                      ? 'إيداع محفظة'
                      : msg.stagedAction.actionType === 'debt_collection'
                      ? 'تحصيل دين'
                      : msg.stagedAction.actionType === 'add_customer' || msg.stagedAction.actionType === 'add_customer_debt'
                      ? 'مديونية عميل'
                      : msg.stagedAction.actionType === 'return_sale'
                      ? 'مرتجع مبيعات'
                      : msg.stagedAction.actionType === 'adjust_stock'
                      ? 'تعديل مخزون'
                      : msg.stagedAction.actionType}
                  </span>
                </div>

                {/* Summary */}
                <p className="text-xs sm:text-sm font-semibold text-slate-200 leading-relaxed">
                  {msg.stagedAction.summary}
                </p>

                {/* Details Breakdown */}
                <div className="bg-slate-950/80 rounded-2xl p-3 border border-slate-800 space-y-2 text-xs">
                  {msg.stagedAction.payload.customerName && (
                    <div className="flex justify-between text-slate-400">
                      <span>الطرف / العميل:</span>
                      <strong className="text-white">{msg.stagedAction.payload.customerName}</strong>
                    </div>
                  )}
                  {msg.stagedAction.payload.supplierName && (
                    <div className="flex justify-between text-slate-400">
                      <span>المورد / التاجر:</span>
                      <strong className="text-white">{msg.stagedAction.payload.supplierName}</strong>
                    </div>
                  )}
                  {msg.stagedAction.payload.invoiceNumber && (
                    <div className="flex justify-between text-slate-400">
                      <span>رقم الفاتورة:</span>
                      <span className="text-indigo-300 font-mono">{msg.stagedAction.payload.invoiceNumber}</span>
                    </div>
                  )}
                  {msg.stagedAction.payload.total !== undefined && (
                    <div className="flex justify-between text-slate-400">
                      <span>إجمالي الفاتورة:</span>
                      <strong className="text-emerald-400 font-black">
                        {Number(msg.stagedAction.payload.total).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.stagedAction.payload.paidAmount !== undefined && (
                    <div className="flex justify-between text-slate-400">
                      <span>المسدد نقداً:</span>
                      <span className="text-white">
                        {Number(msg.stagedAction.payload.paidAmount).toLocaleString()} ج.م
                      </span>
                    </div>
                  )}
                  {msg.stagedAction.payload.remainingDebt !== undefined && Number(msg.stagedAction.payload.remainingDebt) > 0 && (
                    <div className="flex justify-between text-slate-400">
                      <span>الآجل المتبقي كدين:</span>
                      <strong className="text-rose-400">
                        {Number(msg.stagedAction.payload.remainingDebt).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.stagedAction.payload.remainingDue !== undefined && Number(msg.stagedAction.payload.remainingDue) > 0 && (
                    <div className="flex justify-between text-slate-400">
                      <span>المتبقي للمورد (آجل):</span>
                      <strong className="text-rose-400">
                        {Number(msg.stagedAction.payload.remainingDue).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.stagedAction.payload.amount !== undefined && (
                    <div className="flex justify-between text-slate-400">
                      <span>قيمة العملية:</span>
                      <strong className="text-amber-400 font-black">
                        {Number(msg.stagedAction.payload.amount).toLocaleString()} ج.م
                      </strong>
                    </div>
                  )}
                  {msg.stagedAction.payload.newQuantity !== undefined && (
                    <div className="flex justify-between text-slate-400">
                      <span>الرصيد الجديد بالمخزن:</span>
                      <strong className="text-teal-400">
                        {msg.stagedAction.payload.newQuantity} قطعة
                      </strong>
                    </div>
                  )}

                  {/* Multi-item preview for scanned invoices */}
                  {Array.isArray(msg.stagedAction.payload.items) && msg.stagedAction.payload.items.length > 0 && (
                    <div className="border-t border-slate-800/80 pt-2 space-y-1.5">
                      <div className="flex justify-between text-[11px] text-slate-400 font-semibold">
                        <span>الأصناف ({msg.stagedAction.payload.items.length}):</span>
                        <span className="text-slate-500">الكمية × التكلفة</span>
                      </div>
                      <div className="max-h-32 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                        {msg.stagedAction.payload.items.map((it: any, iIdx: number) => (
                          <div key={iIdx} className="flex justify-between items-center text-[11px] bg-slate-900/80 px-2.5 py-1.5 rounded-xl border border-slate-800">
                            <span className="text-slate-200 font-medium truncate max-w-[170px] sm:max-w-xs">{it.productName || it.name}</span>
                            <span className="text-slate-400 font-mono text-[10px]">
                              {it.quantity} × {it.unitCost || it.unitPrice || it.costPrice || 0} = <strong className="text-emerald-400 font-sans text-xs">{it.total} ج.م</strong>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Confirmation Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleRejectAction(msg.id)}
                    disabled={isExecutingAction === msg.id}
                    className="px-4 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold transition cursor-pointer"
                  >
                    إلغاء الأمر
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExecuteAction(msg.id, msg.stagedAction!)}
                    disabled={isExecutingAction === msg.id}
                    className="px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition flex items-center gap-2 cursor-pointer"
                  >
                    {isExecutingAction === msg.id ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جارٍ الترحيل المحاسبي...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تأكيد وتنفيذ العملية</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {/* Loading Indicator */}
        {isLoading && (
          <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-900 border border-indigo-500/30 text-indigo-300 text-xs w-fit shadow-lg shadow-indigo-500/10 animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            <span>
              {isVisionAnalyzing
                ? 'جاري فحص وتدقيق المستند بالرؤية البصرية عبر Gemini Vision... 👁️'
                : 'المساعد يفهم طلبك ويجهز التحقق المحاسبي...'}
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 6. Input Control Area */}
      <div className="p-3 sm:p-4 bg-slate-900/95 border-t border-slate-800 shrink-0 space-y-2">
        {/* Attached file chip with real image thumbnail */}
        {attachedImage && (
          <div className="flex items-center gap-2.5 p-1.5 pr-2.5 bg-indigo-500/15 border border-indigo-500/40 rounded-2xl text-xs text-indigo-200 w-fit backdrop-blur-md shadow-md">
            <img
              src={attachedImage.preview}
              alt="معاينة"
              className="w-9 h-9 rounded-xl object-cover border border-indigo-400/30 shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-white text-[11px] truncate max-w-[160px] sm:max-w-xs">
                {attachedImage.fileName}
              </span>
              <span className="text-[10px] text-indigo-300">جاهز للفحص عبر Gemini Vision</span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              className="hover:text-rose-400 hover:bg-rose-500/10 p-1 rounded-lg transition ml-1 cursor-pointer"
              title="إلغاء المرفق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*,.pdf"
            className="hidden"
          />

          {/* Hidden Camera Input for Mobile/Tablet */}
          <input
            type="file"
            ref={cameraInputRef}
            onChange={handleFileChange}
            accept="image/*"
            capture="environment"
            className="hidden"
          />

          {/* Attachment Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 transition flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
            title="إرفاق صورة فاتورة أو مستند من الجهاز"
          >
            <Paperclip className="w-5 h-5" />
          </button>

          {/* Camera Button */}
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="p-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 transition flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
            title="التقاط صورة فاتورة بالكاميرا مباشرة"
          >
            <Camera className="w-5 h-5" />
          </button>

          {/* Voice Input Button (Egyptian Dialect) */}
          <button
            type="button"
            onClick={toggleVoiceInput}
            className={`p-3 rounded-2xl transition flex items-center justify-center shrink-0 shadow-md cursor-pointer ${
              isListening
                ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse shadow-rose-600/40 ring-4 ring-rose-500/20'
                : 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-400 border border-indigo-500/40'
            }`}
            title={isListening ? 'اضغط لإيقاف التسجيل الصوتي' : 'تحدث صوتياً باللهجة المصرية'}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Text Input */}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSendMessage();
            }}
            placeholder={
              isListening
                ? 'الميكروفون يستمع لك الآن باللهجة المصرية...'
                : attachedImage
                ? 'أضف تلميحاً مع الصورة (اختياري) أو اضغط إرسال للفحص المباشر...'
                : 'اكتب كلامك هنا (مثال: "النهارده بعت سماعة بـ 350 كاش" أو "متولي عليه 600")...'
            }
            className="flex-1 bg-slate-950/80 border border-slate-800 focus:border-indigo-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-hidden transition"
          />

          {/* Send Button */}
          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={(!inputText.trim() && !attachedImage) || isLoading}
            className="p-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-2xl transition flex items-center justify-center shrink-0 shadow-lg shadow-indigo-600/30 cursor-pointer"
            title="إرسال"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>

        {/* Footer Subtext */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-2">
          <span>
            {isListening ? (
              <strong className="text-rose-400">🔴 الميكروفون نشط — تحدث بالعامية المصرية...</strong>
            ) : isVisionAnalyzing ? (
              <strong className="text-indigo-400">👁️ الرؤية البصرية قيد الفحص المحاسبي...</strong>
            ) : (
              'يدعم الصوت والنص والصور • لا يتم ترحيل أي أثر مالي دون موافقتك'
            )}
          </span>
          <span className="text-[10px] text-slate-600">
            {geminiStatus?.connected ? `Gemini Vision (${geminiStatus.model})` : 'Offline Mode'}
          </span>
        </div>
      </div>

      {/* 7. Gemini Vision Configuration Modal */}
      {isConfigModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md font-['Cairo',sans-serif]">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">إعدادات Gemini Vision للرؤية البصرية</h3>
                  <p className="text-xs text-slate-400">فحص فواتير المشتريات وإيصالات التحويل بالكاميرا</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfigModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-xl hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current Status Box */}
            <div className={`p-4 rounded-2xl border text-xs space-y-1.5 ${
              geminiStatus?.connected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}>
              <div className="flex items-center gap-2 font-bold text-sm">
                <span className={`w-2.5 h-2.5 rounded-full ${geminiStatus?.connected ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`} />
                <span>{geminiStatus?.connected ? 'Gemini Vision متصل وجاهز للعمل' : 'الخدمة غير متصلة بعد'}</span>
              </div>
              <p className="text-[11px] opacity-80">
                {geminiStatus?.connected
                  ? `الموديل النشط: ${geminiStatus.model} • المفتاح: ${geminiStatus.keyPreview || 'محفوظ محلياً'}`
                  : 'يلزم إدخال مفتاح Google Gemini API لتفعيل قراءة الفواتير والتحويلات بالصور.'}
              </p>
            </div>

            {/* API Key Input */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-300">
                مفتاح API الخاص بك (Google AI Studio Key):
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={geminiStatus?.hasKey ? '•••••••••••••••••••••••• (للتحديث أدخل مفتاحاً جديداً)' : 'الصق المفتاح هنا (يبدأ بـ AIzaSy...)'}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-2xl px-4 py-3 text-xs text-white placeholder-slate-600 font-mono focus:outline-hidden transition"
                />
              </div>
              <p className="text-[10px] text-slate-400 flex items-center gap-1">
                <span>يمكنك الحصول على المفتاح مجاناً من:</span>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-400 hover:text-indigo-300 underline font-semibold inline-flex items-center gap-0.5"
                >
                  <span>Google AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            </div>

            {/* Error / Success Feedback */}
            {saveKeyError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{saveKeyError}</span>
              </div>
            )}
            {saveKeySuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{saveKeySuccess}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsConfigModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={handleSaveGeminiKey}
                disabled={isSavingKey || !apiKeyInput.trim()}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black shadow-lg shadow-indigo-600/30 transition flex items-center gap-2 cursor-pointer"
              >
                {isSavingKey ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جارٍ اختبار المفتاح والتفعيل...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>حفظ وتفعيل الاتصال</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
