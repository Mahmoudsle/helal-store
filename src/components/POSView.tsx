import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, SaleItem, SaleInvoice } from '../types';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  RotateCcw,
  User,
  CreditCard,
  Wallet,
  Coins,
  CheckCircle2,
  Layers,
  Sparkles,
  AlertTriangle,
  Receipt,
  X,
  Barcode,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EditSaleInvoiceModal, ProcessSaleReturnModal } from './InvoiceModals';
import { ModalPortal } from './ModalPortal';

interface POSViewProps {
  onPrintInvoice?: (invoice: SaleInvoice) => void;
}

export const POSView: React.FC<POSViewProps> = ({ onPrintInvoice }) => {
  const {
    products,
    customers,
    accounts,
    salesInvoices,
    currentUser,
    createSale,
    returnSale,
    addCustomer,
    categories,
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [discount, setDiscount] = useState<string>('0');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  // 4. حفظ آخر طريقة دفع مستخدمة مع إمكانية تغييرها
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'vodafone_cash' | 'instapay' | 'split' | 'debt'>(() => {
    const saved = localStorage.getItem('elhelal_last_payment_method');
    if (saved && ['cash', 'vodafone_cash', 'instapay', 'split', 'debt'].includes(saved)) {
      return saved as any;
    }
    return 'cash';
  });

  const [paymentAccountId, setPaymentAccountId] = useState<string>(() => {
    return localStorage.getItem('elhelal_last_payment_account_id') || 'acc_cash';
  });

  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [splitPayments, setSplitPayments] = useState<{ accountId: string; amount: number }[]>([
    { accountId: 'acc_cash', amount: 0 },
    { accountId: 'acc_instapay', amount: 0 },
  ]);
  const [notes, setNotes] = useState('');
  const [lastCompletedInvoice, setLastCompletedInvoice] = useState<SaleInvoice | null>(null);
  const [posToast, setPosToast] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const showToast = (text: string, type: 'error' | 'success' = 'error') => {
    setPosToast({ text, type });
    setTimeout(() => setPosToast(null), 4000);
  };

  // Helper to update & persist payment method
  const handleSelectPaymentMethod = (method: 'cash' | 'vodafone_cash' | 'instapay' | 'split' | 'debt') => {
    setPaymentMethod(method);
    localStorage.setItem('elhelal_last_payment_method', method);

    // Auto set appropriate account if needed
    if (method === 'cash') {
      const cashAcc = accounts.find((a) => a.id === 'acc_cash' || a.type === 'cash');
      if (cashAcc) {
        setPaymentAccountId(cashAcc.id);
        localStorage.setItem('elhelal_last_payment_account_id', cashAcc.id);
      }
    } else if (method === 'vodafone_cash') {
      const vAcc = accounts.find((a) => a.type === 'vodafone_cash' && !a.isArchived);
      if (vAcc) {
        setPaymentAccountId(vAcc.id);
        localStorage.setItem('elhelal_last_payment_account_id', vAcc.id);
      }
    } else if (method === 'instapay') {
      const ipAcc = accounts.find((a) => a.type === 'instapay' && !a.isArchived);
      if (ipAcc) {
        setPaymentAccountId(ipAcc.id);
        localStorage.setItem('elhelal_last_payment_account_id', ipAcc.id);
      }
    }
  };

  const handleSelectPaymentAccount = (accId: string) => {
    setPaymentAccountId(accId);
    localStorage.setItem('elhelal_last_payment_account_id', accId);
  };

  // Return modal state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnInvoiceNumber, setReturnInvoiceNumber] = useState('');
  const [returnReason, setReturnReason] = useState('');

  // Invoices History, Direct Edit & Advanced Returns
  const [showInvoicesHistoryModal, setShowInvoicesHistoryModal] = useState(false);
  const [invoiceToEdit, setInvoiceToEdit] = useState<SaleInvoice | null>(null);
  const [invoiceToReturn, setInvoiceToReturn] = useState<SaleInvoice | null>(null);
  const [historySearchTerm, setHistorySearchTerm] = useState('');

  // New Customer Modal
  const [showNewCustModal, setShowNewCustModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  // Separated accounts: Cash and Electronic Wallets only (Fawry accounts & Yellow card excluded)
  const availablePaymentAccounts = accounts.filter(
    (a) =>
      !a.id.startsWith('acc_fawry') &&
      a.id !== 'acc_yellow_card' &&
      a.id !== 'acc_fawry_yellow' &&
      !a.type.startsWith('fawry') &&
      !a.isArchived
  );
  const cashAccounts = availablePaymentAccounts.filter((a) => a.type === 'cash');
  const walletAccounts = availablePaymentAccounts.filter((a) => a.type !== 'cash');

  // Helper for category info display
  const getCategoryInfo = (catKey: string): { name: string; color: string } => {
    const found = categories.find(
      (c) => c.code === catKey || c.name === catKey || c.id === catKey
    );
    if (found) {
      return {
        name: found.name,
        color: found.color || 'text-teal-400 bg-teal-500/10 border-teal-500/20',
      };
    }
    if (catKey === 'earbuds') return { name: 'إيربودز', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' };
    if (catKey === 'cables') return { name: 'كابلات', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' };
    if (catKey === 'covers') return { name: 'كفرات', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' };
    if (catKey === 'chargers') return { name: 'شواحن', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' };
    if (catKey === 'screens') return { name: 'اسكرينات', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' };
    if (catKey === 'phones') return { name: 'موبايلات', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' };
    if (catKey === 'spare_parts') return { name: 'قطع غيار', color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' };
    if (catKey === 'accessories') return { name: 'إكسسوارات', color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' };
    return { name: catKey || 'أخرى', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' };
  };

  // Filter products by search and category
  const filteredProducts = products.filter((p) => {
    if (p.isArchived) return false;
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.barcode && p.barcode.includes(searchTerm));
    
    if (selectedCategory === 'all') return matchesSearch;

    const matchedCat = categories.find((c) => c.id === selectedCategory || c.code === selectedCategory);
    const catCode = matchedCat?.code || selectedCategory;
    const catName = matchedCat?.name || selectedCategory;

    const matchesCategory =
      p.category === selectedCategory ||
      p.category === catCode ||
      p.category === catName;

    return matchesSearch && matchesCategory;
  });

  // Cart calculations
  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const numDiscount = parseFloat(discount) || 0;
  const total = Math.max(0, subtotal - numDiscount);

  // Default paid amount is total, unless debt or custom
  const paidAmount =
    paymentMethod === 'debt'
      ? parseFloat(paidAmountInput) || 0
      : paymentMethod === 'split'
      ? splitPayments.reduce((s, p) => s + p.amount, 0)
      : total;

  const remainingDebt = Math.max(0, total - paidAmount);

  // Add to cart
  const handleAddToCart = useCallback((product: Product) => {
    if (product.stockQuantity <= 0) {
      showToast('هذا الصنف نفد من المخزون!');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stockQuantity) {
          showToast('الكمية المطلوبة تتجاوز الرصيد المتاح بالمخزون');
          return prev;
        }
        return prev.map((i) =>
          i.productId === product.id
            ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitPrice }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          quantity: 1,
          unitPrice: product.sellingPrice,
          costPrice: product.purchaseCost,
          total: product.sellingPrice,
        },
      ];
    });
  }, []);

  // ==========================================
  // Barcode Scanner Listener Engine
  // ==========================================
  const [lastScannedBarcode, setLastScannedBarcode] = useState<string | null>(null);
  const [isScannerSoundEnabled, setIsScannerSoundEnabled] = useState<boolean>(true);
  const barcodeBufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Play crisp POS scanner beep using Web Audio API
  const playScannerBeep = useCallback((type: 'success' | 'error') => {
    if (!isScannerSoundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'success') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1760, ctx.currentTime); // High crisp A6 chime
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.1);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, ctx.currentTime); // Low buzz
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.2);
      }
    } catch {
      // AudioContext policy safe fallback
    }
  }, [isScannerSoundEnabled]);

  // Process a scanned or typed barcode
  const handleProcessBarcodeScan = useCallback((rawBarcode: string): boolean => {
    const code = rawBarcode.trim();
    if (!code) return false;

    // Search by barcode or id
    const found = products.find(
      (p) =>
        (p.barcode && p.barcode.trim().toLowerCase() === code.toLowerCase()) ||
        p.id === code
    );

    if (found) {
      if (found.stockQuantity <= 0) {
        playScannerBeep('error');
        showToast(`الصنف «${found.name}» نفد من المخزون! (الرصيد: 0)`, 'error');
        return true;
      }

      handleAddToCart(found);
      playScannerBeep('success');
      setLastScannedBarcode(found.barcode || found.name);
      showToast(`تم مسح الباركود وإضافة «${found.name}» إلى الفاتورة ✓`, 'success');
      setTimeout(() => setLastScannedBarcode(null), 4000);
      return true;
    }

    // Secondary check: Exact product name
    const foundByName = products.find(
      (p) => p.name.trim().toLowerCase() === code.toLowerCase()
    );
    if (foundByName) {
      if (foundByName.stockQuantity <= 0) {
        playScannerBeep('error');
        showToast(`الصنف «${foundByName.name}» نفد من المخزون!`, 'error');
        return true;
      }
      handleAddToCart(foundByName);
      playScannerBeep('success');
      setLastScannedBarcode(foundByName.barcode || foundByName.name);
      showToast(`تمت إضافة «${foundByName.name}» إلى الفاتورة ✓`, 'success');
      setTimeout(() => setLastScannedBarcode(null), 4000);
      return true;
    }

    playScannerBeep('error');
    showToast(`لم يتم العثور على صنف بالباركود «${code}» بالمخزون`, 'error');
    return false;
  }, [products, handleAddToCart, playScannerBeep]);

  // Global Keydown Listener for Barcode Scanner
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const isInput =
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'TEXTAREA' ||
        activeEl?.tagName === 'SELECT';
      const isSearchInput = activeEl === searchInputRef.current;
      const isInsideModal = activeEl?.closest('.pos-modal, [role="dialog"], .modal-overlay');

      if (isInsideModal) {
        return;
      }

      const now = performance.now();
      const timeDiff = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      // Handle Enter key from scanner
      if (e.key === 'Enter') {
        const buffered = barcodeBufferRef.current.trim();
        barcodeBufferRef.current = '';

        if (buffered.length >= 3) {
          const processed = handleProcessBarcodeScan(buffered);
          if (processed) {
            e.preventDefault();
            e.stopPropagation();
            if (isSearchInput) {
              setSearchTerm('');
            }
          }
          return;
        }

        // If user is focused on the search input and presses Enter
        if (isSearchInput && searchTerm.trim().length >= 1) {
          const term = searchTerm.trim();
          const processed = handleProcessBarcodeScan(term);
          if (processed) {
            e.preventDefault();
            setSearchTerm('');
          } else if (filteredProducts.length === 1) {
            e.preventDefault();
            handleAddToCart(filteredProducts[0]);
            playScannerBeep('success');
            setLastScannedBarcode(filteredProducts[0].barcode || filteredProducts[0].name);
            showToast(`تمت إضافة «${filteredProducts[0].name}» للفاتورة ✓`, 'success');
            setSearchTerm('');
            setTimeout(() => setLastScannedBarcode(null), 4000);
          }
        }
        return;
      }

      // If user is typing in a non-search form input, don't intercept unless scanner speed (< 75ms)
      if (isInput && !isSearchInput && timeDiff > 75) {
        return;
      }

      // Buffer single printable characters
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (timeDiff > 80 && !isSearchInput) {
          barcodeBufferRef.current = '';
        }
        barcodeBufferRef.current += e.key;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleProcessBarcodeScan, searchTerm, filteredProducts, handleAddToCart, playScannerBeep]);

  const updateCartItemQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId) {
            const product = products.find((p) => p.id === productId);
            const newQty = item.quantity + delta;
            if (product && newQty > product.stockQuantity) {
              showToast('تجاوزت الكمية المتوفرة بالمخزون');
              return item;
            }
            return newQty > 0
              ? { ...item, quantity: newQty, total: newQty * item.unitPrice }
              : null;
          }
          return item;
        })
        .filter(Boolean) as SaleItem[]
    );
  };

  const updateCartItemPrice = (productId: string, newPrice: number) => {
    if (!currentUser.permissions.canEditCommissions && currentUser.role !== 'admin') {
      showToast('تعديل سعر الصنف بصلاحية المدير فقط');
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, unitPrice: newPrice, total: item.quantity * newPrice }
          : item
      )
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  // Submit Sale
  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      showToast('السلة فارغة، يرجى اختيار أصناف أولاً');
      return;
    }

    if (remainingDebt > 0 && !selectedCustomerId) {
      showToast('اسم العميل إلزامي في أي عملية ينتج عنها دين أو دفع جزئي. يرجى اختيار عميل أو الضغط على (+ عميل) لإضافته');
      return;
    }

    const customer = customers.find((c) => c.id === selectedCustomerId);
    const resolvedAccountId =
      paymentAccountId ||
      (paymentMethod === 'vodafone_cash'
        ? (accounts.find((a) => a.type === 'vodafone_cash' && !a.isArchived)?.id || 'acc_cash')
        : paymentMethod === 'instapay'
        ? (accounts.find((a) => a.type === 'instapay' && !a.isArchived)?.id || 'acc_cash')
        : 'acc_cash');

    // 4. حفظ آخر طريقة دفع مستخدمة وحساب الدفع
    localStorage.setItem('elhelal_last_payment_method', paymentMethod);
    localStorage.setItem('elhelal_last_payment_account_id', resolvedAccountId);

    const invoice = createSale({
      items: cart,
      subtotal,
      discount: numDiscount,
      total,
      paidAmount,
      remainingDebt,
      paymentMethod,
      paymentAccountId: resolvedAccountId,
      splitPayments: paymentMethod === 'split' ? splitPayments : undefined,
      customerId: selectedCustomerId || undefined,
      customerName: customer ? customer.name : 'عميل نقدي',
      customerPhone: customer?.phone,
      notes,
    });

    setLastCompletedInvoice(invoice);
    showToast(`تم إصدار فاتورة المبيعات ${invoice.invoiceNumber} بنجاح`, 'success');
    setCart([]);
    setDiscount('0');
    setNotes('');
    setPaidAmountInput('');
    setSelectedCustomerId('');
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const inv = salesInvoices.find(
      (i) => i.invoiceNumber.toLowerCase() === returnInvoiceNumber.trim().toLowerCase()
    );
    if (!inv) {
      showToast('لم يتم العثور على فاتورة بهذا الرقم');
      return;
    }

    setShowReturnModal(false);
    setInvoiceToReturn(inv);
  };

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const created = addCustomer({
      name: newCustName.trim(),
      phone: newCustPhone.trim() || '',
      notes: 'عميل مضاف من شاشة البيع POS',
    });
    setSelectedCustomerId(created.id);
    setShowNewCustModal(false);
    setNewCustName('');
    setNewCustPhone('');
    showToast(`تم إنشاء واختيار العميل «${created.name}» بنجاح`, 'success');
  };

  return (
    <div className="space-y-4">
      {posToast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between animate-fade-in ${
            posToast.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {posToast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{posToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setPosToast(null)}
            className="text-slate-400 hover:text-white px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Product Catalog & Rapid Search (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
        {/* Search & Filter Header */}
        <div className="bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-800 space-y-3 w-full min-w-0">
          {/* Barcode Scanner Active Indicator & Last Scan Badge */}
          <div className="flex flex-wrap items-center justify-between text-[11px] bg-slate-950/60 px-3 py-1.5 rounded-xl border border-slate-800/80 gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <Barcode className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-slate-300 font-bold">ماسح الباركود (Barcode Scanner):</span>
              <span className="text-emerald-400 font-semibold">جاهز للاستماع التلقائي</span>
            </div>

            <div className="flex items-center gap-3">
              {lastScannedBarcode && (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-[10px] animate-fade-in">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>تم مسح: {lastScannedBarcode}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsScannerSoundEnabled(!isScannerSoundEnabled)}
                className="text-slate-400 hover:text-slate-200 transition flex items-center gap-1 text-[10px] cursor-pointer"
                title={isScannerSoundEnabled ? 'كتم صوت رنة الماسح' : 'تفعيل صوت رنة الماسح'}
              >
                {isScannerSoundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-teal-400" />
                    <span>صوت الرنة مفعل</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                    <span>صوت الرنة مكتوم</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 absolute right-3.5 top-3 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="ابحث بالاسم أو امسح الباركود سريعاً بالماسح (Scan Barcode)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (searchTerm.trim()) {
                      const processed = handleProcessBarcodeScan(searchTerm.trim());
                      if (processed) {
                        setSearchTerm('');
                      } else if (filteredProducts.length === 1) {
                        handleAddToCart(filteredProducts[0]);
                        playScannerBeep('success');
                        setLastScannedBarcode(filteredProducts[0].barcode || filteredProducts[0].name);
                        showToast(`تمت إضافة «${filteredProducts[0].name}» للفاتورة ✓`, 'success');
                        setSearchTerm('');
                        setTimeout(() => setLastScannedBarcode(null), 4000);
                      }
                    }
                  }
                }}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-10 pl-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-emerald-500 transition"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowInvoicesHistoryModal(true)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-2.5 bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold rounded-xl border border-slate-700 transition"
                title="سجل فواتير البيع والتعديل"
              >
                <Receipt className="w-4 h-4 text-teal-400" />
                <span className="hidden sm:inline">سجل الفواتير والتعديل ({salesInvoices.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReturnModal(true)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition"
                title="مرتجع مبيعات"
              >
                <RotateCcw className="w-4 h-4 text-rose-400" />
                <span className="hidden sm:inline">مرتجع</span>
              </button>
            </div>
          </div>

          {/* 1. إصلاح تصنيفات المخزون وربطها بشكل ديناميكي بنقطة البيع POS */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs w-full max-w-full">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-lg font-bold transition shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              الكل ({products.length})
            </button>
            {categories.map((cat) => {
              const count = products.filter(
                (p) => p.category === cat.code || p.category === cat.name || p.category === cat.id
              ).length;
              const isSelected = selectedCategory === cat.code || selectedCategory === cat.id || selectedCategory === cat.name;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.code || cat.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition shrink-0 flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span className={`text-[10px] px-1 rounded-full ${isSelected ? 'bg-teal-700 text-white' : 'bg-slate-700/60 text-slate-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 max-h-[580px] overflow-y-auto pr-1 w-full min-w-0">
          {filteredProducts.map((prod) => {
            const inCart = cart.find((i) => i.productId === prod.id);
            const isOutOfStock = prod.stockQuantity <= 0;
            const catInfo = getCategoryInfo(prod.category);

            return (
              <div
                key={prod.id}
                onClick={() => !isOutOfStock && handleAddToCart(prod)}
                className={`p-3.5 rounded-2xl border transition text-right select-none flex flex-col justify-between ${
                  isOutOfStock
                    ? 'bg-slate-900/50 border-slate-800/50 opacity-50 cursor-not-allowed'
                    : inCart
                    ? 'bg-teal-950/30 border-teal-500/40 hover:border-teal-500 shadow-md cursor-pointer'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700 hover:bg-slate-850 cursor-pointer shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-1 mb-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${catInfo.color}`}
                    >
                      {catInfo.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        prod.stockQuantity <= prod.minAlertStock ? 'text-rose-400' : 'text-slate-500'
                      }`}
                    >
                      بالمخزن: {prod.stockQuantity}
                    </span>
                  </div>

                  <h3 className="font-bold text-xs text-white line-clamp-2 leading-relaxed">
                    {prod.name}
                  </h3>

                  {prod.barcode && (
                    <span className="text-[10px] text-slate-500 font-mono block mt-1">
                      {prod.barcode}
                    </span>
                  )}
                </div>

                <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                  <div className="text-sm font-black text-emerald-400">
                    {prod.sellingPrice} <span className="text-[10px] font-normal text-slate-400">ج.م</span>
                  </div>
                  {inCart && (
                    <span className="w-5 h-5 rounded-full bg-teal-500 text-slate-950 font-black text-xs flex items-center justify-center">
                      {inCart.quantity}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Cart, Customer & Checkout Panel (5 cols) */}
      <div className="lg:col-span-5 bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-800 flex flex-col justify-between shadow-xl space-y-4 w-full min-w-0">
        <div>
          {/* Cart Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-teal-400" />
              <h2 className="text-sm font-bold text-white">فاتورة البيع الحالية</h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>تفريغ السلة</span>
              </button>
            )}
          </div>

          {/* Customer Selection */}
          <div className="mt-3 flex items-center gap-2">
            <div className="flex-1">
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-hidden focus:border-teal-500"
              >
                <option value="">عميل نقدي بدون تسجيل</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.balanceDebt > 0 ? `(عليه مديونية: ${c.balanceDebt} ج.م)` : ''}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowNewCustModal(true)}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-teal-400 rounded-xl border border-slate-700 transition"
              title="إضافة عميل جديد"
            >
              + عميل
            </button>
          </div>

          {/* Cart Items List */}
          <div className="mt-4 space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={item.productId}
                className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs gap-2"
              >
                <div className="flex-1 truncate">
                  <div className="font-bold text-white truncate">{item.productName}</div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                    <span>السعر: {item.unitPrice} ج.م</span>
                    <span className="text-teal-400 font-bold">الإجمالي: {item.total} ج.م</span>
                  </div>
                </div>

                {/* Quantity Controls */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateCartItemQuantity(item.productId, -1)}
                    className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center font-bold"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center font-black text-white">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateCartItemQuantity(item.productId, 1)}
                    className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center font-bold"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.productId)}
                    className="text-slate-500 hover:text-rose-400 mr-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {cart.length === 0 && (
              <div className="text-center py-8 text-slate-500 text-xs">
                السلة فارغة. اضغط على أي صنف لإضافته للفاتورة.
              </div>
            )}
          </div>
        </div>

        {/* Bill Calculations & Payment */}
        <div className="border-t border-slate-800 pt-3 space-y-3">
          <div className="space-y-1.5 text-xs text-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">إجمالي الأصناف:</span>
              <span className="font-bold">{subtotal.toLocaleString()} ج.م</span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-400">الخصم الممنوح:</span>
              <div className="flex items-center gap-1 w-28">
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-0.5 text-xs font-mono text-rose-400 text-left focus:outline-hidden"
                />
                <span className="text-[10px] text-slate-400">ج.م</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-base font-black text-white pt-1 border-t border-slate-800/80">
              <span className="text-teal-400">صافي الفاتورة:</span>
              <span className="text-teal-400">{total.toLocaleString()} ج.م</span>
            </div>
          </div>

          {/* 3. اختيار حساب وطريقة الدفع في المبيعات مع دعم الدفع المختلط والجزئي والآجل وحفظ آخر طريقة */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold text-slate-400">طريقة وحساب الدفع:</label>
              <span className="text-[10px] text-teal-400/80 font-medium">آخر طريقة مستخدمة محفوظة تلقائياً</span>
            </div>

            <div className="grid grid-cols-2 min-[340px]:grid-cols-5 gap-1 text-xs font-bold">
              {[
                { id: 'cash', label: 'كاش', icon: Coins },
                { id: 'vodafone_cash', label: 'محفظة', icon: Wallet },
                { id: 'instapay', label: 'إنستاباي', icon: CreditCard },
                { id: 'split', label: 'مختلط', icon: Layers },
                { id: 'debt', label: 'آجل / جزئي', icon: User },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectPaymentMethod(m.id as any)}
                    className={`py-2 px-1 rounded-xl flex flex-col items-center gap-1 text-[11px] transition ${
                      isSelected
                        ? 'bg-teal-600 text-white shadow-sm ring-1 ring-teal-400/50'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-750'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Dropdown for Single Cash / Wallet */}
          {(paymentMethod === 'cash' || paymentMethod === 'vodafone_cash' || paymentMethod === 'instapay') && (
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-1.5 text-xs">
              <label className="block text-[11px] font-semibold text-slate-400">
                {paymentMethod === 'cash' ? 'حساب الخزنة النقدية المستلمة:' : 'المحفظة المستقبلة للمبلغ:'}
              </label>
              <select
                value={paymentAccountId}
                onChange={(e) => handleSelectPaymentAccount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-teal-500 font-semibold"
              >
                {paymentMethod === 'cash' ? (
                  cashAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} (الرصيد: {acc.balance.toLocaleString()} ج.م)
                    </option>
                  ))
                ) : (
                  walletAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} {acc.accountNumber ? `(${acc.accountNumber})` : ''} - [الرصيد: {acc.balance.toLocaleString()} ج.م]
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Mixed / Split Payments Support */}
          {paymentMethod === 'split' && (
            <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-300 font-bold border-b border-slate-800 pb-1.5">
                <span>توزيع الدفع المختلط بين الحسابات:</span>
                <span className="font-mono text-teal-400">{paidAmount.toLocaleString()} / {total.toLocaleString()} ج.م</span>
              </div>
              <div className="space-y-2">
                {splitPayments.map((sp, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={sp.accountId}
                      onChange={(e) => {
                        const newAccId = e.target.value;
                        setSplitPayments((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, accountId: newAccId } : item))
                        );
                      }}
                      className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    >
                      {availablePaymentAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.balance.toLocaleString()} ج.م)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="المبلغ"
                      value={sp.amount || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setSplitPayments((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, amount: val } : item))
                        );
                      }}
                      className="w-24 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-teal-400 text-left"
                    />
                    {splitPayments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSplitPayments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-400 hover:text-rose-300 px-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const remainingToDistribute = Math.max(0, total - paidAmount);
                  const firstUnused = availablePaymentAccounts.find((a) => !splitPayments.some((s) => s.accountId === a.id));
                  setSplitPayments((prev) => [
                    ...prev,
                    { accountId: firstUnused?.id || availablePaymentAccounts[0]?.id || 'acc_cash', amount: remainingToDistribute },
                  ]);
                }}
                className="text-[11px] font-bold text-teal-400 hover:underline"
              >
                + إضافة حساب آخر للدفع المختلط
              </button>
            </div>
          )}

          {/* Partial / Debt Payment Mode */}
          {paymentMethod === 'debt' && (
            <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-semibold">المبلغ المسدد الآن (مقدم نقدي أو محفظة):</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max={total}
                    step="any"
                    placeholder="0"
                    value={paidAmountInput}
                    onChange={(e) => setPaidAmountInput(e.target.value)}
                    className="w-24 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-emerald-400 text-left focus:outline-hidden"
                  />
                  <span className="text-slate-400 text-[11px]">ج.م</span>
                </div>
              </div>

              {/* If partial paid > 0, choose deposit account */}
              {(parseFloat(paidAmountInput) || 0) > 0 && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الحساب المستلم للمبلغ المسدد:</label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => handleSelectPaymentAccount(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                  >
                    {availablePaymentAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between text-rose-400 font-bold border-t border-slate-800 pt-1.5">
                <span>المتبقي آجل مسجل كدين على العميل:</span>
                <span className="font-mono text-sm">{remainingDebt.toLocaleString()} ج.م</span>
              </div>
            </div>
          )}

          {/* Checkout & Print Action */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCheckout}
              disabled={cart.length === 0}
              className="flex-1 py-3 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-black text-sm rounded-xl shadow-lg shadow-teal-600/20 transition active:scale-98 flex items-center justify-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>إتمام البيع وحفظ الفاتورة</span>
            </button>
          </div>

          {lastCompletedInvoice && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-xs text-emerald-400">
              <span>تم حفظ فاتورة {lastCompletedInvoice.invoiceNumber}</span>
              <button
                type="button"
                onClick={() => onPrintInvoice && onPrintInvoice(lastCompletedInvoice)}
                className="flex items-center gap-1 font-bold underline hover:text-emerald-300"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة الإيصال الحراري</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal: New Customer */}
      {showNewCustModal && (
        <ModalPortal isOpen={showNewCustModal} onClose={() => setShowNewCustModal(false)}>
          <form
            onSubmit={handleCreateCustomer}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <User className="w-4 h-4 text-teal-400" />
              إضافة عميل جديد
            </h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم العميل:</label>
              <input
                type="text"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden"
                placeholder="أحمد محمد"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم الهاتف:</label>
              <input
                type="text"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden font-mono"
                placeholder="010XXXXXXXX"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewCustModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white rounded-xl transition"
              >
                حفظ واختيار العميل
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Return Sale Quick Lookup */}
      {showReturnModal && (
        <ModalPortal isOpen={showReturnModal} onClose={() => setShowReturnModal(false)}>
          <form
            onSubmit={handleReturnSubmit}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4 text-right"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-400" />
              مرتجع فاتورة بيع سابقة
            </h3>
            <p className="text-xs text-slate-400">
              ادخل رقم الفاتورة لفتح شاشة المرتجع التفصيلي واختيار الأصناف والكميات المراد إرجاعها بدون حد أقصى للأيام.
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">رقم الفاتورة (مثال INV-1001):</label>
              <input
                type="text"
                value={returnInvoiceNumber}
                onChange={(e) => setReturnInvoiceNumber(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden"
                placeholder="INV-1001"
                required
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl transition"
              >
                فتح تفاصيل المرتجع
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Invoices History & Actions */}
      {showInvoicesHistoryModal && (
        <ModalPortal isOpen={showInvoicesHistoryModal} onClose={() => setShowInvoicesHistoryModal(false)}>
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right">
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    سجل فواتير المبيعات (تعديل مباشر ومرتجعات)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    يمكنك تعديل أي فاتورة أو إرجاع أصناف منها في أي وقت دون حد أقصى للأيام
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInvoicesHistoryModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-800 bg-slate-950/40">
              <input
                type="text"
                placeholder="ابحث برقم الفاتورة أو اسم العميل..."
                value={historySearchTerm}
                onChange={(e) => setHistorySearchTerm(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-teal-500"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 min-w-0">
              <div className="w-full max-w-full overflow-x-auto border border-slate-800 rounded-xl sm:rounded-2xl min-w-0">
                <table className="w-full min-w-[650px] text-xs text-right">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">رقم الفاتورة</th>
                      <th className="py-2.5 px-3">التاريخ</th>
                      <th className="py-2.5 px-3">العميل</th>
                      <th className="py-2.5 px-3">الإجمالي</th>
                      <th className="py-2.5 px-3">المدفوع</th>
                      <th className="py-2.5 px-3">المديونية</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3 text-center">العمليات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                    {salesInvoices
                      .filter(
                        (inv) =>
                          inv.invoiceNumber.toLowerCase().includes(historySearchTerm.toLowerCase()) ||
                          (inv.customerName &&
                            inv.customerName.toLowerCase().includes(historySearchTerm.toLowerCase()))
                      )
                      .map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-mono font-bold text-teal-400">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                            {new Date(inv.date).toLocaleDateString('ar-EG')}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-white">
                            {inv.customerName || 'عميل نقدي'}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-white">
                            {inv.total.toLocaleString()} ج.م
                          </td>
                          <td className="py-2.5 px-3 font-mono text-emerald-400">
                            {inv.paidAmount.toLocaleString()} ج.م
                          </td>
                          <td className="py-2.5 px-3 font-mono text-rose-400 font-bold">
                            {inv.remainingDebt > 0 ? `${inv.remainingDebt.toLocaleString()} ج.م` : '-'}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1">
                              {inv.isReturned && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                  مرتجع
                                </span>
                              )}
                              {inv.editHistory && inv.editHistory.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  معدلة ({inv.editHistory.length})
                                </span>
                              )}
                              {!inv.isReturned && (!inv.editHistory || inv.editHistory.length === 0) && (
                                <span className="text-[10px] text-slate-400">مسجلة</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setInvoiceToEdit(inv);
                                  setShowInvoicesHistoryModal(false);
                                }}
                                className="px-2 py-1 bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 font-bold text-[11px] rounded-lg border border-teal-500/30 transition"
                              >
                                تعديل
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setInvoiceToReturn(inv);
                                  setShowInvoicesHistoryModal(false);
                                }}
                                className="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 font-bold text-[11px] rounded-lg border border-rose-500/30 transition"
                              >
                                مرتجع
                              </button>
                              {onPrintInvoice && (
                                <button
                                  type="button"
                                  onClick={() => onPrintInvoice(inv)}
                                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] rounded-lg transition"
                                  title="طباعة إيصال"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    {salesInvoices.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          لا توجد فواتير مبيعات مسجلة حتى الآن.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Direct Edit Sale Invoice */}
      <EditSaleInvoiceModal
        invoice={invoiceToEdit}
        isOpen={Boolean(invoiceToEdit)}
        onClose={() => setInvoiceToEdit(null)}
        onSuccess={(msg) => showToast(msg, 'success')}
      />

      {/* Modal: Process Sale Return */}
      <ProcessSaleReturnModal
        invoice={invoiceToReturn}
        isOpen={Boolean(invoiceToReturn)}
        onClose={() => setInvoiceToReturn(null)}
        onSuccess={(msg) => showToast(msg, 'success')}
      />
      </div>
    </div>
  );
};
