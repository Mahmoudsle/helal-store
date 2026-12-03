import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  extractLegacyBrowserBackup,
  hasLegacyBrowserData,
  downloadBackupJson,
} from '../utils/browserBackup';
import {
  Lock,
  Mail,
  User as UserIcon,
  Eye,
  EyeOff,
  LogIn,
  KeyRound,
  ShieldCheck,
  AlertCircle,
  Database,
  Smartphone,
  Moon,
  Sun,
  Clock,
  ShieldAlert,
  Download,
} from 'lucide-react';

export const AuthScreen: React.FC = () => {
  const {
    loginLocal,
    loginWithPin,
    users,
    theme,
    toggleTheme,
    isSupabaseMode,
    supabaseAuthError,
    clearSupabaseAuthError,
    isPasswordRecoveryMode,
    sendPasswordResetEmail,
    completePasswordRecovery,
  } = useStore();

  const [authMode, setAuthMode] = useState<'password' | 'pin'>('password');
  const [showForgotForm, setShowForgotForm] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);
  const [newRecoveryPass, setNewRecoveryPass] = useState('');
  const [confirmRecoveryPass, setConfirmRecoveryPass] = useState('');
  const [hasLegacyData] = useState<boolean>(() => hasLegacyBrowserData());
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number | null>(null);
  const activeErrorMessage = errorMessage || supabaseAuthError;

  const clearErrors = () => {
    setErrorMessage(null);
    clearSupabaseAuthError();
  };

  // Countdown timer for brute force lockouts
  useEffect(() => {
    if (!lockoutSeconds || lockoutSeconds <= 0) return;
    const interval = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (!prev || prev <= 1) {
          clearInterval(interval);
          setErrorMessage(null);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutSeconds]);

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    setResetSentMsg(null);
    const cleanEmail = resetEmail.trim();
    if (!cleanEmail) {
      setErrorMessage('يرجى إدخال البريد الإلكتروني أولاً');
      return;
    }
    setIsLoading(true);
    try {
      const res = await sendPasswordResetEmail(cleanEmail);
      if (res.success) {
        setResetSentMsg('تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني. افتح البريد واضغط على الرابط لتعيين كلمة مرور جديدة.');
      } else {
        setErrorMessage(res.error || 'تعذر إرسال رابط الاستعادة');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    if (newRecoveryPass.length < 6) {
      setErrorMessage('يجب أن تكون كلمة المرور 6 أحرف على الأقل');
      return;
    }
    if (newRecoveryPass !== confirmRecoveryPass) {
      setErrorMessage('كلمتا المرور غير متطابقتين');
      return;
    }
    setIsLoading(true);
    try {
      const res = await completePasswordRecovery(newRecoveryPass);
      if (!res.success) {
        setErrorMessage(res.error || 'تعذر تحديث كلمة المرور');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const cleanId = identifier.trim();
    const cleanPass = password.trim();

    if (!cleanId || !cleanPass) {
      setErrorMessage('يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginLocal(cleanId, cleanPass);
      if (!res.success) {
        setErrorMessage(res.error || 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل');
        // Check if brute force lockout
        const match = res.error?.match(/(\d+)\s*ثانية/);
        if (match && match[1]) {
          setLockoutSeconds(parseInt(match[1], 10));
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'تعذر الاتصال بالخادم المحلي');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePinLogin = async (e?: React.FormEvent, customPin?: string) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    const targetPin = (customPin !== undefined ? customPin : pin).trim();
    if (!targetPin) {
      setErrorMessage('يرجى إدخال رمز PIN');
      return;
    }

    setIsLoading(true);
    try {
      // Find matching user by PIN or try direct local login
      const matched = users.find((u) => u.pin === targetPin);
      if (matched) {
        const res = await loginLocal(matched.email || matched.username, targetPin);
        if (!res.success) {
          // Fallback to in-memory pin verification
          const ok = loginWithPin(targetPin);
          if (!ok) {
            setErrorMessage('رمز PIN غير صحيح أو الحساب معطل');
          }
        }
      } else {
        const ok = loginWithPin(targetPin);
        if (!ok) {
          setErrorMessage('رمز PIN غير صحيح أو الحساب معطل');
        }
      }
    } catch {
      setErrorMessage('بيانات الدخول غير صحيحة أو الحساب غير مفعّل');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeypadPress = (val: string) => {
    setErrorMessage(null);
    if (val === 'clear') {
      setPin('');
    } else if (val === 'back') {
      setPin((prev) => prev.slice(0, -1));
    } else {
      if (pin.length < 6) {
        const next = pin + val;
        setPin(next);
        if (next.length === 4) {
          setTimeout(() => {
            handlePinLogin(undefined, next);
          }, 150);
        }
      }
    }
  };

  const fillCredentials = (idVal: string, passVal: string) => {
    setIdentifier(idVal);
    setPassword(passVal);
    setErrorMessage(null);
  };

  const isDark = theme === 'dark';

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col justify-center items-center p-4 font-['Cairo',sans-serif] relative overflow-hidden transition-colors duration-200"
    >
      {/* Background ambient lighting */}
      <div className="absolute top-0 -left-20 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -right-20 w-96 h-96 bg-teal-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top action bar: Theme Toggle */}
      <div className="absolute top-4 left-4 z-20">
        <button
          onClick={toggleTheme}
          type="button"
          className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 shadow-sm transition"
          title={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
        >
          {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
        </button>
      </div>

      {/* Main Container */}
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl dark:shadow-2xl relative z-10 text-right">
        {/* Brand & Store Header */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 p-0.5 shadow-lg shadow-emerald-500/20 mb-3 flex items-center justify-center">
            <div className="w-full h-full bg-white dark:bg-slate-900 rounded-2xl flex items-center justify-center">
              <Smartphone className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-wide">
            الهلال ستور <span className="text-emerald-600 dark:text-emerald-400 text-sm font-normal">EL HELAL STORE</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            نظام الإدارة والمحاسبة المتكامل (Offline-First ERP)
          </p>
        </div>

        {/* Security & Offline/Cloud Badge */}
        <div className="flex items-center justify-center gap-2 py-2 px-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 font-semibold mb-5 shadow-xs">
          <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            {isSupabaseMode
              ? 'تسجيل دخول صاحب المحل • قاعدة بيانات Supabase محمية (RLS)'
              : 'نظام محلي آمن 100% • تشفير كامل (Bcrypt)'}
          </span>
        </div>

        {/* Mode Selector Tabs (PIN mode only in Local mode, never in Supabase mode) */}
        {!isSupabaseMode && (
          <div className="flex bg-slate-100 dark:bg-slate-950/80 p-1 rounded-xl border border-slate-200 dark:border-slate-800 mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('password');
                setErrorMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                authMode === 'password'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>كلمة المرور</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('pin');
                setErrorMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                authMode === 'pin'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>رمز PIN السريع</span>
            </button>
          </div>
        )}

        {/* Feedback Alert Messages */}
        {activeErrorMessage && (
          <div
            className={`mb-4 p-3 rounded-xl border text-xs flex items-start gap-2 text-right ${
              lockoutSeconds
                ? 'bg-amber-50 dark:bg-amber-950/80 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
                : 'bg-red-50 dark:bg-red-950/80 border-red-300 dark:border-red-700/60 text-red-800 dark:text-red-300'
            }`}
          >
            {lockoutSeconds ? (
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1">
              <span>{activeErrorMessage}</span>
              {lockoutSeconds && lockoutSeconds > 0 && (
                <div className="mt-1 font-bold">
                  الوقت المتبقي لفك الحظر: {lockoutSeconds} ثانية
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE 0: Supabase Password Recovery (Set New Password after clicking email link) */}
        {isSupabaseMode && isPasswordRecoveryMode && (
          <form onSubmit={handleCompleteRecovery} className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 text-xs text-blue-800 dark:text-blue-300 font-bold">
              أدخل كلمة المرور الجديدة لحسابك:
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                كلمة المرور الجديدة:
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoFocus
                placeholder="6 أحرف على الأقل"
                value={newRecoveryPass}
                onChange={(e) => setNewRecoveryPass(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                تأكيد كلمة المرور الجديدة:
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="أعد كتابة كلمة المرور"
                value={confirmRecoveryPass}
                onChange={(e) => setConfirmRecoveryPass(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
            >
              {isLoading ? 'جاري الحفظ...' : 'حفظ كلمة المرور الجديدة والدخول'}
            </button>
          </form>
        )}

        {/* MODE 0B: Forgot Password (Send Reset Email) */}
        {isSupabaseMode && !isPasswordRecoveryMode && showForgotForm && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              أدخل بريدك الإلكتروني المسجّل لإرسال رابط تغيير كلمة المرور:
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                autoFocus
                placeholder="owner@example.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full pr-9 pl-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            {resetSentMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                {resetSentMsg}
              </div>
            )}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
            >
              {isLoading ? 'جاري الإرسال...' : 'إرسال رابط استعادة كلمة المرور'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForgotForm(false);
                clearErrors();
                setResetSentMsg(null);
              }}
              className="w-full py-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-bold cursor-pointer"
            >
              العودة لتسجيل الدخول
            </button>
          </form>
        )}

        {/* MODE 1: Email / Username + Password Login */}
        {!isPasswordRecoveryMode && !showForgotForm && (isSupabaseMode || authMode === 'password') && (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {isSupabaseMode ? 'البريد الإلكتروني:' : 'البريد الإلكتروني أو اسم المستخدم:'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                  {isSupabaseMode ? <Mail className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
                </div>
                <input
                  type={isSupabaseMode ? 'email' : 'text'}
                  required
                  autoFocus
                  disabled={Boolean(lockoutSeconds && lockoutSeconds > 0) || isLoading}
                  placeholder={isSupabaseMode ? 'owner@example.com' : 'admin@alhelal.com أو اسم المستخدم'}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full pr-9 pl-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  كلمة المرور:
                </label>
                {isSupabaseMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(identifier);
                      clearErrors();
                      setResetSentMsg(null);
                      setShowForgotForm(true);
                    }}
                    className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                )}
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={Boolean(lockoutSeconds && lockoutSeconds > 0) || isLoading}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pr-9 pl-10 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 disabled:opacity-50 font-mono"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || Boolean(lockoutSeconds && lockoutSeconds > 0)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>جاري التحقق من البيانات...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>تسجيل الدخول إلى النظام</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* MODE 2: PIN Unlock Keypad (Local mode only) */}
        {!isSupabaseMode && authMode === 'pin' && (
          <div className="space-y-4">
            <div className="text-center">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                أدخل رمز PIN المكون من 4 أرقام:
              </label>

              {/* PIN Dots */}
              <div className="flex justify-center items-center gap-3 my-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                      pin.length > idx
                        ? 'bg-emerald-600 dark:bg-emerald-400 scale-110 shadow-sm shadow-emerald-500/50'
                        : 'bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadPress(digit)}
                  className="py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:bg-emerald-100 dark:active:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold text-base transition shadow-xs"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleKeypadPress('clear')}
                className="py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 text-xs font-bold transition"
              >
                مسح
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress('0')}
                className="py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-base transition shadow-xs"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress('back')}
                className="py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 text-xs font-bold transition"
              >
                ←
              </button>
            </div>

            <button
              type="button"
              onClick={() => handlePinLogin()}
              disabled={isLoading || pin.length < 4}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>جاري الدخول...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>دخول بالرمز</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Quick Helper for Built-in Accounts (Local Desktop mode ONLY; hidden in Supabase mode) */}
        {!isSupabaseMode ? (
          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="block font-bold mb-2 text-slate-600 dark:text-slate-300">
              الحسابات الافتراضية للنظام المحلي:
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillCredentials('admin@alhelal.com', '1234')}
                className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-500/50 text-right transition"
              >
                <div className="font-bold text-slate-700 dark:text-slate-200">المدير (محمود هلال)</div>
                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">1234 (PIN / Pass)</div>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials('cashier@alhelal.com', '5678')}
                className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-500/50 text-right transition"
              >
                <div className="font-bold text-slate-700 dark:text-slate-200">الكاشير (محمود النجار)</div>
                <div className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">5678 (PIN / Pass)</div>
              </button>
            </div>
          </div>
        ) : (
          hasLegacyData && (
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  const backup = extractLegacyBrowserBackup();
                  if (backup) {
                    downloadBackupJson(
                      backup,
                      `elhelal-browser-backup-${new Date().toISOString().slice(0, 10)}.json`
                    );
                    setExportNotice('تم تصدير نسخة احتياطية كاملة (JSON) من بيانات المتصفح بنجاح.');
                  }
                }}
                className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-500" />
                <span>تصدير بيانات المتصفح الحالية (JSON) قبل الهجرة</span>
              </button>
              {exportNotice && (
                <div className="text-[11px] text-emerald-500 text-center font-bold">{exportNotice}</div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};
