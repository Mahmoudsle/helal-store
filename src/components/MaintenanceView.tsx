import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { MaintenanceOrder, MaintenanceStatus, MaintenancePart, Product, Supplier, Account } from '../types';
import {
  Wrench,
  Smartphone,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Printer,
  AlertTriangle,
  User,
  Phone,
  Trash2,
  Package,
  Layers,
  ArrowRight,
  DollarSign,
  Building2,
  Check,
  X,
  MessageSquare,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export const getAIDiagnosticSteps = (defect: string = '', powersOn: boolean = true): string[] => {
  const text = defect.toLowerCase();

  if (/شاشة|كسر|تاتش|touch|شاشه|عرض|بيانات/.test(text)) {
    return [
      'فحص إضاءة الشاشة الخلفية (Backlight) وكونكتور الفلاتة على الميكروسكوب قبل الفك للتأكد من عدم وجود تآكل.',
      'تجربة الشاشة الجديدة على التست المفتوح دون لصق أو نزع الاستيكر لضمان حق الاسترجاع لدى المورد.',
      'تنظيف فريم الموبايل جيداً من بواقي الصمغ والشظايا المتبقية لتجنب كسر الشاشة الجديدة أثناء الكبس والتثبيت.',
      'فحص حساسية اللمس ومستشعر التقارب (Proximity Sensor) بعد التركيب المبدئي.',
    ];
  }

  if (/شحن|سوكت|charge|مش بيشحن|شاحن|بطيئة/.test(text)) {
    return [
      'قياس سحب أمبير الشاحن عبر جهاز USB Tester لمعرفة هل يوجد سحب تيار طبيعي أم صفر.',
      'فحص وتنظيف مجرى منفذ الشحن Type-C / Lightning من الأتربة العالقة والتأكد من ثبات الأسنان.',
      'قياس ممانعة خط الـ VBUS وسلامة فلاتة الربط بين البوردة السفلية والمازر بورد.',
      'فحص حرارة آي سي الشحن (Charging IC) تحت الكاميرا الحرارية أو الروسين في حال السخونة.',
    ];
  }

  if (/باور|فاصل|مش بيفتح|ميت|مابيقومش/.test(text) || !powersOn) {
    return [
      'توصيل الموبايل على الباور سبلاي (DC Power Supply) وقراءة سحب الأمبير قبل وبعد الضغط على زر الباور.',
      'فحص جهد البطارية والتأكد من أنها ليست تحت حد 3.7V، وتنشيطها بالباور سبلاي إن لزم.',
      'فحص خط الـ VDD_MAIN ومسار البطارية بحثاً عن شورت صريح أو تسريب تيار خفي.',
      'فحص استجابة الهاتف للكمبيوتر (EDL / Fastboot / DFU) للتأكد هل المشكلة برمجية أم هاردوير.',
    ];
  }

  if (/صوت|سماعة|مايك|سبيكر|مابسمعش|مابيسمعنيش/.test(text)) {
    return [
      'فحص مجرى الشبك الخارجي للسماعة أو المايك وتنظيفه جيداً من الغبار ومادة العزل.',
      'قياس ممانعة أقطاب السماعة والتأكد من عدم وجود قطع بالمسار حتى كويل الصوت.',
      'تجربة تسجيل صوتي وتسجيل فيديو لفحص المايك الأساسي ومايك عزل الضوضاء العلوي.',
    ];
  }

  if (/شبكة|شريحة|سيم|sim|لا توجد خدمة|طوارئ/.test(text)) {
    return [
      'التحقق من كود السيريال *#06# للتأكد من سلامة الـ Baseband ووجود رقم IMEI.',
      'فحص بيت الشريحة (SIM Tray) وتماسات القراءة تحت الميكروسكوب.',
      'فحص هوائي الشبكة (Antenna Coaxial Cable) والتأكد من عدم فصله أثناء فك سابق.',
    ];
  }

  return [
    'الفحص البصري الدقيق للبوردة بحثاً عن أي آثار مياه سابقة أو رواسب كربونية.',
    'قياس سحب التيار العام على الباور سبلاي للتأكد من استقرار الجهود التشغيلية.',
    'مراجعة تحديثات النظام وحالة الذاكرة العشوائية ومسح الكاش قبل التدخل الهاردويري.',
  ];
};

interface MaintenanceViewProps {
  onPrintTicket?: (order: MaintenanceOrder) => void;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({ onPrintTicket }) => {
  const {
    maintenanceOrders,
    products,
    accounts,
    suppliers,
    customers,
    currentUser,
    createMaintenanceOrder,
    createQuickMaintenanceOrder,
    updateMaintenanceStatus,
    deliverMaintenanceOrder,
    updateMaintenanceOrder,
    deleteMaintenanceOrder,
  } = useStore();

  const [activeTabFilter, setActiveTabFilter] = useState<string>('in_shop');
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [showQuickServiceModal, setShowQuickServiceModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<MaintenanceOrder | null>(null);
  const [maintToast, setMaintToast] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  // --- Quick Maintenance Form State (الصيانة السريعة / التسليم الفوري) ---
  const [quickDeviceType, setQuickDeviceType] = useState('');
  const [quickReportedDefect, setQuickReportedDefect] = useState('');

  // Spare Part for Quick Maintenance
  const [quickHasSparePart, setQuickHasSparePart] = useState(false);
  const [quickPartSource, setQuickPartSource] = useState<'inventory' | 'supplier'>('inventory');
  const [quickInventoryProductId, setQuickInventoryProductId] = useState('');
  const [quickInventoryCost, setQuickInventoryCost] = useState('');
  const [quickSupplierPartName, setQuickSupplierPartName] = useState('');
  const [quickSupplierPartCost, setQuickSupplierPartCost] = useState('');
  const [quickSupplierId, setQuickSupplierId] = useState('');
  const [quickSupplierPaymentStatus, setQuickSupplierPaymentStatus] = useState<'cash' | 'credit'>('cash');
  const [quickSupplierPaidAmount, setQuickSupplierPaidAmount] = useState('');
  const [quickSupplierPaymentAccountId, setQuickSupplierPaymentAccountId] = useState('acc_cash');

  // Technician Fee & Customer Price
  const [quickTechnicianFee, setQuickTechnicianFee] = useState('');
  const [quickCustomerPrice, setQuickCustomerPrice] = useState('');

  // Collection & Delivery
  const [quickCollectedAmount, setQuickCollectedAmount] = useState('');
  const [quickPaymentAccountId, setQuickPaymentAccountId] = useState('acc_cash');
  const [quickNotes, setQuickNotes] = useState('');

  // Confirmation Modal
  const [showQuickConfirmModal, setShowQuickConfirmModal] = useState(false);
  const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);

  const showToast = (text: string, type: 'error' | 'success' = 'error') => {
    setMaintToast({ text, type });
    setTimeout(() => setMaintToast(null), 4500);
  };

  // --- New Order Form State (Simplified as requested) ---
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceType, setDeviceType] = useState('');
  const [reportedDefect, setReportedDefect] = useState('');
  const [powersOn, setPowersOn] = useState(true); // true = شغال, false = فاصل

  // Financials
  const [customerPrice, setCustomerPrice] = useState('');
  const [sparePartsCost, setSparePartsCost] = useState('');
  const [technicianFee, setTechnicianFee] = useState('');
  const [downPayment, setDownPayment] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('acc_cash');
  const [orderNotes, setOrderNotes] = useState('');

  // Spare Parts in new order
  const [stagedParts, setStagedParts] = useState<MaintenancePart[]>([]);
  const [showAddPartModal, setShowAddPartModal] = useState(false);

  // Add Part Form State
  const [partSource, setPartSource] = useState<'inventory' | 'supplier'>('supplier');
  const [selectedInventoryProductId, setSelectedInventoryProductId] = useState('');
  const [customPartName, setCustomPartName] = useState('');
  const [partCostInput, setPartCostInput] = useState('');
  const [partSupplierId, setPartSupplierId] = useState('');
  const [partPaidAmountInput, setPartPaidAmountInput] = useState('');
  const [partPaymentAccountId, setPartPaymentAccountId] = useState('acc_cash');

  // Delivery & Settlement Modal state
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [collectedAtDelivery, setCollectedAtDelivery] = useState('');
  const [deliveryAccountId, setDeliveryAccountId] = useState('acc_cash');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  // Status Update state
  const [newStatus, setNewStatus] = useState<MaintenanceStatus>('in_progress');
  const [statusNote, setStatusNote] = useState('');

  // Delete Confirmation state
  const [orderToDelete, setOrderToDelete] = useState<MaintenanceOrder | null>(null);

  // Calculations for live profit
  const numCustPrice = parseFloat(customerPrice) || 0;
  const numPartsCost = stagedParts.length > 0
    ? stagedParts.reduce((sum, p) => sum + Number(p.cost || 0) * Number(p.quantity || 1), 0)
    : (parseFloat(sparePartsCost) || 0);
  const numTechFee = parseFloat(technicianFee) || 0;
  const numDownPayment = parseFloat(downPayment) || 0;
  const calculatedLiveProfit = numCustPrice - (numPartsCost + numTechFee);
  const calculatedRemainingDue = Math.max(0, numCustPrice - numDownPayment);

  // Quick Maintenance Derived Calculations
  const quickSelectedInventoryProduct = products.find((p) => p.id === quickInventoryProductId);
  const effectiveQuickPartCost = quickHasSparePart
    ? quickPartSource === 'inventory'
      ? parseFloat(quickInventoryCost) || Number(quickSelectedInventoryProduct?.purchaseCost || 0)
      : parseFloat(quickSupplierPartCost) || 0
    : 0;
  const effectiveQuickTechFee = parseFloat(quickTechnicianFee) || 0;
  const effectiveQuickTotalCost = effectiveQuickPartCost + effectiveQuickTechFee;
  const effectiveQuickCustomerPrice = parseFloat(quickCustomerPrice) || 0;
  const effectiveQuickProfit = effectiveQuickCustomerPrice - effectiveQuickTotalCost;
  const effectiveQuickCollected = parseFloat(quickCollectedAmount) || 0;
  const effectiveQuickRemaining = Math.max(0, effectiveQuickCustomerPrice - effectiveQuickCollected);

  // Statistics
  const inShopOrdersCount = maintenanceOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;
  const repairedReadyCount = maintenanceOrders.filter((o) => o.status === 'repaired' || o.status === 'ready').length;
  const deliveredCount = maintenanceOrders.filter((o) => o.status === 'delivered').length;
  const quickOrdersCount = maintenanceOrders.filter((o) => o.isQuickService).length;

  // Filter orders
  const filteredOrders = maintenanceOrders.filter((order) => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      order.orderNumber.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      (order.customerPhone && order.customerPhone.includes(q)) ||
      (order.deviceType && order.deviceType.toLowerCase().includes(q)) ||
      `${order.brand || ''} ${order.model || ''}`.toLowerCase().includes(q) ||
      (order.reportedDefect && order.reportedDefect.toLowerCase().includes(q));

    if (!matchesSearch) return false;

    if (activeTabFilter === 'all') return true;
    if (activeTabFilter === 'in_shop') return order.status !== 'delivered' && order.status !== 'cancelled';
    if (activeTabFilter === 'quick') return Boolean(order.isQuickService);
    if (activeTabFilter === 'received') return order.status === 'received';
    if (activeTabFilter === 'in_progress') return order.status === 'in_progress';
    if (activeTabFilter === 'repaired') return order.status === 'repaired' || order.status === 'ready';
    if (activeTabFilter === 'unrepairable') return order.status === 'unrepairable';
    if (activeTabFilter === 'delivered') return order.status === 'delivered';
    return true;
  });

  const handleSendWhatsAppNotice = (ord: MaintenanceOrder) => {
    let phone = ord.customerPhone || '';
    if (!phone) {
      const inputPhone = window.prompt('يرجى إدخال رقم هاتف العميل (واتساب):', '01');
      if (!inputPhone) return;
      phone = inputPhone;
    }

    let statusText = 'تم استلام الجهاز وجاري الفحص بالورشة 🔍';
    if (ord.status === 'in_progress') statusText = 'جاري العمل على صيانة جهازكم بالورشة ⚙️';
    else if (ord.status === 'repaired' || ord.status === 'ready') statusText = 'تم إصلاح الجهاز بنجاح وجاهز للاستلام بالمحل! 🎉';
    else if (ord.status === 'delivered') statusText = 'تم تسليم الجهاز بنجاح. شكراً لثقتكم! ✅';
    else if (ord.status === 'cancelled' || ord.status === 'unrepairable') statusText = 'تعذر الإصلاح والجهاز متاح للاستلام بالمحل.';

    const msg = `*إشعار صيانة - الهلال ستور 🌙*\n` +
      `عزيزي العميل: *${ord.customerName}*\n` +
      `بخصوص جهازكم: *${ord.deviceType || ord.model || 'جهاز صيانة'}*\n` +
      `رقم إذن الصيانة: *${ord.orderNumber}*\n` +
      `العطل المذكور: ${ord.reportedDefect || 'فحص وصيانة'}\n` +
      `الحالة الحالية: *${statusText}*\n\n` +
      `التكلفة الإجمالية: ${(ord.finalPrice || ord.preliminaryPrice || 0).toLocaleString()} ج.م\n` +
      `المدفوع مقدماً: ${(ord.paidAmount || 0).toLocaleString()} ج.م\n` +
      `المتبقي للاستلام: ${(ord.remainingAmount || 0).toLocaleString()} ج.م\n\n` +
      `نسعد بزيارتكم في الهلال ستور! 🔧✨`;

    let cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '2' + cleanPhone;
    else if (!cleanPhone.startsWith('20') && cleanPhone.length === 10) cleanPhone = '20' + cleanPhone;

    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // Handler to add a spare part into staged list
  const handleAddPartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (partSource === 'inventory') {
      const prod = products.find((p) => p.id === selectedInventoryProductId);
      if (!prod) {
        showToast('يرجى اختيار قطعة الغيار من المخزون');
        return;
      }
      const cost = Number(prod.purchaseCost || 0);
      const newPart: MaintenancePart = {
        partId: prod.id,
        name: prod.name,
        cost,
        price: prod.sellingPrice || cost,
        quantity: 1,
        isPurchasedOnDemand: false,
      };
      setStagedParts((prev) => [...prev, newPart]);
      showToast(`تمت إضافة «${prod.name}» من المخزون بتكلفة ${cost} ج.م`, 'success');
    } else {
      if (!customPartName.trim()) {
        showToast('يرجى كتابة اسم قطعة الغيار المطلوبة');
        return;
      }
      const cost = parseFloat(partCostInput) || 0;
      const paid = parseFloat(partPaidAmountInput) || 0;
      const remaining = Math.max(0, cost - paid);
      const sup = suppliers.find((s) => s.id === partSupplierId);

      const newPart: MaintenancePart = {
        name: customPartName.trim(),
        cost,
        price: cost,
        quantity: 1,
        supplierId: sup?.id,
        supplierName: sup?.name,
        isPurchasedOnDemand: true,
        paymentStatus: remaining > 0 ? 'credit' : 'cash',
        paidAmount: paid,
        remainingDue: remaining,
        paymentAccountId: paid > 0 ? partPaymentAccountId : undefined,
      };
      setStagedParts((prev) => [...prev, newPart]);
      showToast(
        `تمت إضافة قطعة «${newPart.name}» (تكلفة: ${cost} ج.م${remaining > 0 ? `، متبقي للمورد: ${remaining} ج.م` : ''})`,
        'success'
      );
    }

    // Reset part modal
    setCustomPartName('');
    setPartCostInput('');
    setPartPaidAmountInput('');
    setSelectedInventoryProductId('');
    setShowAddPartModal(false);
  };

  const handleRemoveStagedPart = (index: number) => {
    setStagedParts((prev) => prev.filter((_, i) => i !== index));
  };

  // Submit New Order
  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !deviceType.trim() || !reportedDefect.trim()) {
      showToast('يرجى ملء البيانات الإلزامية: اسم العميل، نوع الجهاز، ووصف العطل');
      return;
    }

    const finalP = parseFloat(customerPrice) || 0;
    const techFee = parseFloat(technicianFee) || 0;
    const paid = parseFloat(downPayment) || 0;
    const remaining = Math.max(0, finalP - paid);

    const matchedCust = customers.find(
      (c) =>
        (customerPhone.trim() && c.phone === customerPhone.trim()) ||
        c.name.trim().toLowerCase() === customerName.trim().toLowerCase()
    );

    const created = createMaintenanceOrder({
      customerId: matchedCust?.id,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      brand: deviceType.trim().split(' ')[0] || 'هاتف',
      model: deviceType.trim(),
      deviceType: deviceType.trim(),
      deviceState: powersOn ? 'working' : 'dead',
      color: 'افتراضي',
      reportedDefect: reportedDefect.trim(),
      externalCondition: powersOn ? 'شغال' : 'فاصل باور',
      screenBroken: false,
      waterDamage: false,
      powersOn,
      accessoriesReceived: [],
      inspectionFee: 0,
      preliminaryPrice: finalP,
      finalPrice: finalP,
      spareParts: stagedParts,
      technicianFee: techFee,
      otherExpenses: 0,
      discount: 0,
      paidAmount: paid,
      remainingAmount: remaining,
      status: 'received',
      lockType: 'none',
      paymentAccountId: paid > 0 ? paymentAccountId : undefined,
      notes: orderNotes.trim() || undefined,
    });

    setShowNewOrderModal(false);
    setSelectedOrder(created);
    showToast(`تم إصدار أمر الصيانة برقم ${created.orderNumber} بنجاح!`, 'success');

    // Reset Form
    setCustomerName('');
    setCustomerPhone('');
    setDeviceType('');
    setReportedDefect('');
    setPowersOn(true);
    setCustomerPrice('');
    setSparePartsCost('');
    setTechnicianFee('');
    setDownPayment('');
    setStagedParts([]);
    setOrderNotes('');
  };

  // Quick Service Handlers (الصيانة السريعة والتسليم الفوري)
  const handleSelectQuickInventoryProduct = (productId: string) => {
    setQuickInventoryProductId(productId);
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setQuickInventoryCost(String(prod.purchaseCost || 0));
    } else {
      setQuickInventoryCost('');
    }
  };

  const handleOpenQuickConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickReportedDefect.trim()) {
      showToast('يرجى تحديد العطل أو الخدمة المطلوبة');
      return;
    }
    const custP = parseFloat(quickCustomerPrice) || 0;
    if (custP <= 0) {
      showToast('يرجى إدخال سعر الخدمة للعميل');
      return;
    }
    if (quickHasSparePart) {
      if (quickPartSource === 'inventory') {
        if (!quickInventoryProductId) {
          showToast('يرجى اختيار قطعة الغيار من المخزون');
          return;
        }
        const prod = products.find((p) => p.id === quickInventoryProductId);
        if (!prod || prod.stockQuantity <= 0) {
          showToast('القطعة المختارة من المخزون غير متوفرة برصيد كافي، يرجى مراجعة المخزن أو الشراء من مورد');
          return;
        }
      } else {
        if (!quickSupplierPartName.trim()) {
          showToast('يرجى كتابة اسم قطعة الغيار المشتراة من المورد');
          return;
        }
        const cost = parseFloat(quickSupplierPartCost) || 0;
        if (cost <= 0) {
          showToast('يرجى إدخال تكلفة شراء القطعة من المورد');
          return;
        }
      }
    }
    setShowQuickConfirmModal(true);
  };

  const handleConfirmExecuteQuickOrder = () => {
    setIsSubmittingQuick(true);
    try {
      const invProd = quickHasSparePart && quickPartSource === 'inventory' ? quickSelectedInventoryProduct : undefined;
      const sup = quickHasSparePart && quickPartSource === 'supplier' ? suppliers.find((s) => s.id === quickSupplierId) : undefined;
      const partCostVal = effectiveQuickPartCost;
      const techFeeVal = effectiveQuickTechFee;
      const custPriceVal = effectiveQuickCustomerPrice;
      const collectedVal = effectiveQuickCollected;
      const supPaidVal = parseFloat(quickSupplierPaidAmount) || (quickSupplierPaymentStatus === 'cash' ? partCostVal : 0);

      const created = createQuickMaintenanceOrder({
        deviceType: quickDeviceType.trim() || undefined,
        reportedDefect: quickReportedDefect.trim(),
        hasSparePart: quickHasSparePart,
        sparePartSource: quickHasSparePart ? quickPartSource : undefined,
        inventoryProductId: invProd?.id,
        sparePartName: quickHasSparePart ? (quickPartSource === 'inventory' ? invProd?.name : quickSupplierPartName.trim()) : undefined,
        sparePartCost: partCostVal,
        supplierId: sup?.id,
        supplierName: sup?.name,
        supplierPaymentStatus: quickSupplierPaymentStatus,
        supplierPaidAmount: supPaidVal,
        supplierPaymentAccountId: quickSupplierPaymentAccountId,
        technicianFee: techFeeVal,
        customerPrice: custPriceVal,
        collectedAmount: collectedVal,
        paymentAccountId: quickPaymentAccountId,
        notes: quickNotes.trim() || undefined,
      });

      setShowQuickConfirmModal(false);
      setShowQuickServiceModal(false);
      setSelectedOrder(created);
      showToast(`تم إنجاز وتسليم الصيانة السريعة برقم ${created.orderNumber} بنجاح!`, 'success');

      // Reset
      setQuickDeviceType('');
      setQuickReportedDefect('');
      setQuickHasSparePart(false);
      setQuickPartSource('inventory');
      setQuickInventoryProductId('');
      setQuickInventoryCost('');
      setQuickSupplierPartName('');
      setQuickSupplierPartCost('');
      setQuickSupplierId('');
      setQuickSupplierPaymentStatus('cash');
      setQuickSupplierPaidAmount('');
      setQuickTechnicianFee('');
      setQuickCustomerPrice('');
      setQuickCollectedAmount('');
      setQuickNotes('');
    } catch (err: any) {
      showToast(err.message || 'فشل تسجيل الصيانة السريعة', 'error');
    } finally {
      setIsSubmittingQuick(false);
    }
  };

  // Status Change Submit
  const handleStatusChangeSubmit = () => {
    if (!selectedOrder) return;
    updateMaintenanceStatus(selectedOrder.id, newStatus, statusNote);
    setSelectedOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
    setStatusNote('');
    showToast(`تم تحديث حالة الجهاز إلى: ${getStatusLabel(newStatus)}`, 'success');
  };

  // Delivery Submit
  const handleDeliverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const amount = parseFloat(collectedAtDelivery) || 0;
    deliverMaintenanceOrder(
      selectedOrder.id,
      amount,
      deliveryAccountId,
      deliveryNotes,
      true,
      selectedOrder.customerId
    );
    setShowDeliveryModal(false);
    setSelectedOrder((prev) =>
      prev ? { ...prev, status: 'delivered', remainingAmount: Math.max(0, prev.remainingAmount - amount) } : null
    );
    showToast('تم تسليم الجهاز للعميل بنجاح وتسجيل التحصيل وتحديث دفتر ديون العملاء', 'success');
  };

  // Delete Order Handler (with safety protection)
  const handleConfirmDeleteOrder = () => {
    if (!orderToDelete) return;
    const res = deleteMaintenanceOrder(orderToDelete.id);
    if (!res.success) {
      showToast(res.error || 'تعذر حذف أمر الصيانة', 'error');
    } else {
      showToast(`تم حذف أمر الصيانة ${orderToDelete.orderNumber} بنجاح`, 'success');
      if (selectedOrder?.id === orderToDelete.id) {
        setSelectedOrder(null);
      }
    }
    setOrderToDelete(null);
  };

  const getStatusLabel = (status: MaintenanceStatus) => {
    switch (status) {
      case 'received':
        return 'تم الاستلام';
      case 'in_progress':
        return 'قيد الصيانة';
      case 'repaired':
      case 'ready':
        return 'تم الإصلاح';
      case 'unrepairable':
        return 'تعذر الإصلاح';
      case 'delivered':
        return 'تم التسليم';
      default:
        return 'تم الاستلام';
    }
  };

  const getStatusBadge = (status: MaintenanceStatus) => {
    switch (status) {
      case 'repaired':
      case 'ready':
        return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      case 'in_progress':
        return 'bg-blue-500/20 text-blue-400 border border-blue-500/30';
      case 'delivered':
        return 'bg-slate-800 text-slate-300 border border-slate-700';
      case 'unrepairable':
        return 'bg-rose-500/20 text-rose-400 border border-rose-500/30';
      default:
        return 'bg-amber-500/20 text-amber-400 border border-amber-500/30';
    }
  };

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {maintToast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between shadow-lg animate-fade-in ${
            maintToast.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {maintToast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{maintToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setMaintToast(null)}
            className="text-slate-400 hover:text-white px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Header & Highlights */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-transparent flex items-center justify-center shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">قسم الصيانة وإدارة الأجهزة</h1>
              <span className="text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 rounded-full font-bold border border-blue-200 dark:border-blue-800/60">
                مبسط وذكي
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              استلام أجهزة العملاء، متابعة قطع الغيار من الموردين، حساب الأرباح الحقيقية، والتحصيل
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowQuickServiceModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs transition shadow-lg shadow-amber-500/25 active:scale-95 cursor-pointer"
          >
            <Zap className="w-4 h-4 fill-slate-950 text-slate-950" />
            <span>صيانة سريعة / تسليم فوري</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewOrderModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>استلام جهاز عادي</span>
          </button>
        </div>
      </div>

      {/* Statistics Cards (Showing devices in shop clearly) */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div
          onClick={() => setActiveTabFilter('in_shop')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTabFilter === 'in_shop'
              ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">أجهزة بالمحل لم تُسلّم</span>
            <span className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs">
              <Smartphone className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-blue-600 dark:text-blue-400 font-mono">
            {inShopOrdersCount} <span className="text-xs font-normal text-slate-500">جهاز</span>
          </div>
        </div>

        <div
          onClick={() => setActiveTabFilter('quick')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTabFilter === 'quick'
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">صيانة سريعة وفورية</span>
            <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-xs">
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-amber-600 dark:text-amber-400 font-mono">
            {quickOrdersCount} <span className="text-xs font-normal text-slate-500">طلب</span>
          </div>
        </div>

        <div
          onClick={() => setActiveTabFilter('repaired')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTabFilter === 'repaired'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-600'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">تم الإصلاح (جاهز للتسليم)</span>
            <span className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
            {repairedReadyCount} <span className="text-xs font-normal text-slate-500">جهاز</span>
          </div>
        </div>

        <div
          onClick={() => setActiveTabFilter('delivered')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTabFilter === 'delivered'
              ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-400 dark:border-purple-600'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">تم التسليم للعميل</span>
            <span className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold text-xs">
              <Check className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-purple-600 dark:text-purple-400 font-mono">
            {deliveredCount} <span className="text-xs font-normal text-slate-500">جهاز</span>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 text-xs">
          {[
            { id: 'in_shop', label: `الأجهزة بالمحل (${inShopOrdersCount})` },
            { id: 'quick', label: `⚡ صيانة سريعة (${quickOrdersCount})` },
            { id: 'all', label: 'كافة الأوامر' },
            { id: 'received', label: 'تم الاستلام' },
            { id: 'in_progress', label: 'قيد الصيانة' },
            { id: 'repaired', label: 'تم الإصلاح' },
            { id: 'unrepairable', label: 'تعذر الإصلاح' },
            { id: 'delivered', label: 'تم التسليم' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTabFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 cursor-pointer ${
                activeTabFilter === tab.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 absolute right-3.5 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="بحث برقم الأمر، العميل، الهاتف، نوع الجهاز..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pr-10 pl-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Orders Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredOrders.map((order) => {
          const isDelivered = order.status === 'delivered';
          const isRepaired = order.status === 'repaired' || order.status === 'ready';

          return (
            <div
              key={order.id}
              onClick={() => setSelectedOrder(order)}
              className={`p-4 rounded-3xl border transition-all text-right cursor-pointer flex flex-col justify-between shadow-xs ${
                isRepaired
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-500/40 hover:border-emerald-500'
                  : isDelivered
                  ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 opacity-85'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 mb-2.5">
                  <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                    {order.orderNumber}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {order.isQuickService && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-0.5">
                        <Zap className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                        <span>سريعة</span>
                      </span>
                    )}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${getStatusBadge(order.status)}`}>
                      {getStatusLabel(order.status)}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                        order.powersOn !== false
                          ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {order.powersOn !== false ? 'شغال' : 'فاصل'}
                    </span>
                  </div>
                </div>

                <div className="font-extrabold text-slate-900 dark:text-white text-sm">
                  {order.deviceType || `${order.brand} ${order.model}`}
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-bold">{order.customerName}</span>
                  {order.customerPhone && (
                    <span className="text-slate-400 font-mono text-[11px] mr-1">({order.customerPhone})</span>
                  )}
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 mt-2 bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl line-clamp-2 border border-slate-100 dark:border-slate-800">
                  <strong className="text-slate-700 dark:text-slate-300">العطل: </strong>
                  {order.reportedDefect}
                </div>
              </div>

              <div className="mt-4 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">المطلوب: </span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {(order.finalPrice || order.preliminaryPrice || 0).toLocaleString()} ج.م
                  </span>
                  {order.remainingAmount > 0 && (
                    <span className="text-[11px] text-rose-500 mr-2 font-bold font-mono">
                      متبقي: {order.remainingAmount.toLocaleString()} ج.م
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSendWhatsAppNotice(order);
                    }}
                    className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 cursor-pointer"
                    title="إرسال إشعار للعميل عبر واتساب"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onPrintTicket) onPrintTicket(order);
                    }}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                    title="طباعة إيصال استلام الصيانة"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOrderToDelete(order);
                    }}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                    title="حذف أمر الصيانة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredOrders.length === 0 && (
          <div className="col-span-full text-center py-12 text-slate-400 text-xs">
            لا توجد أجهزة مطابقة للبحث أو التصنيف المختار
          </div>
        )}
      </div>

      {/* Order Details & Workflow Modal */}
      <ModalPortal isOpen={!!selectedOrder} onClose={() => setSelectedOrder(null)} zIndexClass="z-[9999]">
        {selectedOrder && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 text-right shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div>
                <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 block">
                  {selectedOrder.orderNumber}
                </span>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    {selectedOrder.deviceType || `${selectedOrder.brand} ${selectedOrder.model}`}
                  </h2>
                  {selectedOrder.isQuickService && (
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                      <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span>صيانة سريعة / تسليم فوري</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSendWhatsAppNotice(selectedOrder)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 transition cursor-pointer border border-emerald-500/30"
                  title="إرسال إشعار للعميل عبر واتساب"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                  <span>إرسال واتساب</span>
                </button>

                <button
                  type="button"
                  onClick={() => onPrintTicket && onPrintTicket(selectedOrder)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الإيصال</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOrderToDelete(selectedOrder)}
                  className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                  title="حذف أمر الصيانة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Customer & Basic Device Info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-slate-400 block mb-0.5">اسم العميل:</span>
                <span className="font-bold text-slate-900 dark:text-white">{selectedOrder.customerName}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">رقم الهاتف:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {selectedOrder.customerPhone || 'غير مسجل'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">حالة الجهاز عند الاستلام:</span>
                <span
                  className={`font-bold ${
                    selectedOrder.powersOn !== false ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {selectedOrder.powersOn !== false ? 'شغال' : 'فاصل باور'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">تاريخ الاستلام:</span>
                <span className="text-slate-700 dark:text-slate-300 font-mono">
                  {new Date(selectedOrder.intakeDate).toLocaleDateString('ar-EG')}
                </span>
              </div>
            </div>

            {/* Reported Defect */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300 block mb-1">وصف العطل المطلوب صيانته:</span>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{selectedOrder.reportedDefect}</p>
            </div>

            {/* AI Diagnostics Assistant Card */}
            <div className="p-4 bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-slate-950 rounded-2xl border border-indigo-500/30 text-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-300 font-bold">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>المشخص الذكي للأعطال (AI Diagnostics)</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
                  تحليل فني مقترح
                </span>
              </div>
              <div className="text-slate-300 leading-relaxed text-[11px] bg-black/40 p-3 rounded-xl border border-indigo-500/20 space-y-1.5">
                <div className="font-bold text-cyan-300 mb-1">🔍 خطوات الفحص الموصى بها للفني:</div>
                {getAIDiagnosticSteps(selectedOrder.reportedDefect, selectedOrder.powersOn !== false).map((step, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 text-slate-300">
                    <span className="text-indigo-400 font-mono font-bold shrink-0">{idx + 1}.</span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Spare Parts Section */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-purple-500" />
                  قطع الغيار المستخدمة
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  إجمالي التكلفة: {(selectedOrder.spareParts || []).reduce((s, p) => s + Number(p.cost || 0), 0)} ج.م
                </span>
              </div>

              {selectedOrder.spareParts && selectedOrder.spareParts.length > 0 ? (
                <div className="space-y-1.5">
                  {selectedOrder.spareParts.map((part, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">{part.name}</span>
                        <span className="text-[10px] text-slate-400 block">
                          {part.partId ? 'من المخزون' : `شراء مخصوص ${part.supplierName ? `(المورد: ${part.supplierName})` : ''}`}
                        </span>
                      </div>
                      <div className="text-left font-mono">
                        <span className="font-bold text-slate-900 dark:text-white">{part.cost} ج.م</span>
                        {part.remainingDue && part.remainingDue > 0 ? (
                          <span className="text-[10px] text-rose-500 block">آجل: {part.remainingDue} ج</span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-1">لا توجد قطع غيار مسجلة لهذا الجهاز حتى الآن.</p>
              )}
            </div>

            {/* Financial Breakdown (Cost separation & Profit) */}
            <div className="bg-slate-50 dark:bg-slate-950/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2">
                تفاصيل التكاليف والسعر المطلوب والربح الفعلي
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <span className="text-slate-400 block mb-0.5">السعر من العميل:</span>
                  <span className="font-bold text-slate-900 dark:text-white text-sm font-mono">
                    {(selectedOrder.finalPrice || selectedOrder.preliminaryPrice || 0).toLocaleString()} ج.م
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">تكلفة قطع الغيار:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400 text-sm font-mono">
                    {(selectedOrder.spareParts || []).reduce((s, p) => s + Number(p.cost || 0), 0).toLocaleString()} ج.م
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">أجر الصيانة (الفني):</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400 text-sm font-mono">
                    {(selectedOrder.technicianFee || 0).toLocaleString()} ج.م
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">الربح الفعلي:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm font-mono">
                    {(selectedOrder.profit || 0).toLocaleString()} ج.م
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div>
                  <span className="text-slate-400">المدفوع مقدماً (عربون): </span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">{selectedOrder.paidAmount} ج.م</span>
                </div>
                <div>
                  <span className="text-slate-400">المتبقي للتحصيل عند التسليم: </span>
                  <span className="font-bold text-rose-500 font-mono">{selectedOrder.remainingAmount} ج.م</span>
                </div>
              </div>
            </div>

            {/* Status Workflow Update */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                تحديث حالة جهاز الصيانة:
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as MaintenanceStatus)}
                  className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white font-bold outline-none focus:border-blue-500"
                >
                  <option value="received">1. تم الاستلام</option>
                  <option value="in_progress">2. قيد الصيانة</option>
                  <option value="repaired">3. تم الإصلاح</option>
                  <option value="unrepairable">4. تعذر الإصلاح</option>
                  <option value="delivered">5. تم التسليم</option>
                </select>
                <button
                  type="button"
                  onClick={handleStatusChangeSubmit}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white rounded-xl transition cursor-pointer"
                >
                  حفظ الحالة
                </button>
              </div>

              {/* Delivery Action Button */}
              {selectedOrder.status !== 'delivered' && (
                <button
                  type="button"
                  onClick={() => {
                    setCollectedAtDelivery(selectedOrder.remainingAmount.toString());
                    setShowDeliveryModal(true);
                  }}
                  className="w-full mt-2 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm rounded-2xl shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    تسليم الجهاز للعميل وتحصيل المتبقي ({selectedOrder.remainingAmount.toLocaleString()} ج.م)
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Modal: Add Spare Part */}
      <ModalPortal isOpen={showAddPartModal} onClose={() => setShowAddPartModal(false)} zIndexClass="z-[10005]">
        <form
          onSubmit={handleAddPartSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl w-full max-w-md space-y-4 text-right shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-purple-500" />
              إضافة قطعة غيار لجهاز الصيانة
            </h3>
            <button
              type="button"
              onClick={() => setShowAddPartModal(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Source Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setPartSource('supplier')}
              className={`py-2 rounded-lg transition cursor-pointer ${
                partSource === 'supplier'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              شراء مخصوص من مورد
            </button>
            <button
              type="button"
              onClick={() => setPartSource('inventory')}
              className={`py-2 rounded-lg transition cursor-pointer ${
                partSource === 'inventory'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              استخدام من المخزون
            </button>
          </div>

          {partSource === 'inventory' ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اختر قطعة الغيار من المخزون *:
              </label>
              <select
                value={selectedInventoryProductId}
                onChange={(e) => setSelectedInventoryProductId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold outline-none"
                required
              >
                <option value="">-- اختر الصنف --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (التكلفة: {p.purchaseCost} ج.م • متبقي بالمخزن: {p.stockQuantity})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم قطعة الغيار *:
                </label>
                <input
                  type="text"
                  placeholder="شاشة، فلاتة شحن، بطارية..."
                  value={customPartName}
                  onChange={(e) => setCustomPartName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  المورد *:
                </label>
                <select
                  value={partSupplierId}
                  onChange={(e) => setPartSupplierId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold outline-none"
                >
                  <option value="">-- بدون تحديد مورد --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (مديونية حالية: {s.balanceDue} ج.م)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تكلفة القطعة (ج.م) *:
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={partCostInput}
                    onChange={(e) => setPartCostInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المدفوع للمورد حالياً:
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0 (المتبقي آجل)"
                    value={partPaidAmountInput}
                    onChange={(e) => setPartPaidAmountInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-600 outline-none"
                  />
                </div>
              </div>

              {(parseFloat(partPaidAmountInput) || 0) > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    حساب سداد تكلفة القطعة:
                  </label>
                  <select
                    value={partPaymentAccountId}
                    onChange={(e) => setPartPaymentAccountId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold outline-none"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.balance.toLocaleString()} ج.م)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAddPartModal(false)}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white rounded-xl cursor-pointer"
            >
              تأكيد إضافة القطعة
            </button>
          </div>
        </form>
      </ModalPortal>

      {/* Delivery Confirmation Modal */}
      <ModalPortal isOpen={showDeliveryModal && !!selectedOrder} onClose={() => setShowDeliveryModal(false)} zIndexClass="z-[10001]">
        {selectedOrder && (
          <form
            onSubmit={handleDeliverSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl w-full max-w-md space-y-4 text-right shadow-2xl"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              تسليم جهاز الصيانة وإغلاق الأمر
            </h3>

            <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
              <div>
                <span className="text-slate-400">العميل: </span>
                <span className="font-bold text-slate-900 dark:text-white">{selectedOrder.customerName}</span>
              </div>
              <div>
                <span className="text-slate-400">المبلغ الإجمالي للصيانة: </span>
                <span className="font-bold text-slate-900 dark:text-white font-mono">
                  {(selectedOrder.finalPrice || selectedOrder.preliminaryPrice || 0).toLocaleString()} ج.م
                </span>
              </div>
              <div>
                <span className="text-slate-400">المتبقي المطلوب تحصيله: </span>
                <span className="font-bold text-rose-500 font-mono">
                  {selectedOrder.remainingAmount.toLocaleString()} ج.م
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                المبلغ المستلم نقداً عند التسليم (ج.م) *:
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={collectedAtDelivery}
                onChange={(e) => setCollectedAtDelivery(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                required
              />
              {selectedOrder.remainingAmount - (parseFloat(collectedAtDelivery) || 0) > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 font-semibold">
                  ⚠️ المتبقي ({selectedOrder.remainingAmount - (parseFloat(collectedAtDelivery) || 0)} ج.م) سيتم تسجيله كدين آجل على حساب العميل تلقائياً.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                خزنة استلام المبلغ:
              </label>
              <select
                value={deliveryAccountId}
                onChange={(e) => setDeliveryAccountId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.balance.toLocaleString()} ج.م)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ملاحظات التسليم:</label>
              <input
                type="text"
                placeholder="تم التسليم والتجربة مع العميل..."
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeliveryModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl cursor-pointer"
              >
                تأكيد التسليم
              </button>
            </div>
          </form>
        )}
      </ModalPortal>

      {/* Delete Confirmation Modal (Safety Protection) */}
      <ModalPortal isOpen={!!orderToDelete} onClose={() => setOrderToDelete(null)} zIndexClass="z-[10006]">
        {orderToDelete && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl w-full max-w-md space-y-4 text-right shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  تأكيد حذف أمر الصيانة ({orderToDelete.orderNumber})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  سيتم التحقق من عدم وجود أي قيود أو معاملات مالية مسجلة على الجهاز.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-2xl text-xs space-y-1.5">
              <div>
                <span className="text-slate-500">الجهاز: </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {orderToDelete.deviceType || `${orderToDelete.brand} ${orderToDelete.model}`}
                </span>
              </div>
              <div>
                <span className="text-slate-500">العميل: </span>
                <span className="font-bold text-slate-900 dark:text-white">{orderToDelete.customerName}</span>
              </div>
              <div>
                <span className="text-slate-500">المدفوع مقدماً: </span>
                <span className="font-bold text-slate-900 dark:text-white">{orderToDelete.paidAmount || 0} ج.م</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteOrder}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white rounded-xl cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Modal: New Maintenance Order Intake Form (Simplified as requested) */}
      <ModalPortal isOpen={showNewOrderModal} onClose={() => setShowNewOrderModal(false)}>
        <form
          onSubmit={handleCreateOrder}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 text-right shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-500" />
              استلام جهاز صيانة جديد
            </h2>
            <button
              type="button"
              onClick={() => setShowNewOrderModal(false)}
              className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Section 1: Customer Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم العميل * (إجباري):
              </label>
              <input
                type="text"
                placeholder="مثال: أحمد محمود"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-blue-500 font-semibold"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                رقم الهاتف (اختياري):
              </label>
              <input
                type="text"
                placeholder="010XXXXXXXX"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Section 2: Device Type & State */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                نوع وموديل الجهاز * (إجباري):
              </label>
              <input
                type="text"
                placeholder="مثال: سامسونج A52، آيفون 11، ريلمي C21..."
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-blue-500 font-semibold"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                حالة الجهاز عند الاستلام *:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPowersOn(true)}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    powersOn
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>شغال</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPowersOn(false)}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    !powersOn
                      ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>فاصل باور</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Reported Defect */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              العطل المذكور *:
            </label>
            <textarea
              rows={2}
              placeholder="وصف المشكلة: شاشة مكسورة، لا يشحن، تغيير باغة، سوفت وير..."
              value={reportedDefect}
              onChange={(e) => setReportedDefect(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-blue-500"
              required
            />
          </div>

          {/* Section 4: Spare Parts Management */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-purple-500" />
                قطع الغيار المطلوبة (شراء مخصوص أو من المخزون)
              </span>
              <button
                type="button"
                onClick={() => setShowAddPartModal(true)}
                className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold rounded-lg cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة قطعة</span>
              </button>
            </div>

            {stagedParts.length > 0 ? (
              <div className="space-y-1.5">
                {stagedParts.map((p, idx) => (
                  <div
                    key={idx}
                    className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                      <span className="text-[10px] text-slate-400 block">
                        {p.partId ? 'من المخزون' : `شراء من مورد ${p.supplierName ? `(${p.supplierName})` : ''}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-bold">{p.cost} ج.م</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveStagedPart(idx)}
                        className="text-rose-500 hover:text-rose-600 p-1 cursor-pointer"
                        title="حذف القطعة"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                لم يتم إدراج قطع غيار، يمكنك إضافتها الآن أو إدخال تكلفتها مباشرة بالأسفل.
              </p>
            )}
          </div>

          {/* Section 5: Cost Breakdown & Profit Calculation */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block border-b border-slate-200 dark:border-slate-800 pb-2">
              التكاليف والسعر والربح الفعلي
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  السعر المطلوب من العميل (ج.م) *:
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={customerPrice}
                  onChange={(e) => setCustomerPrice(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  تكلفة قطعة الغيار (ج.م):
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={stagedParts.length > 0 ? numPartsCost.toString() : sparePartsCost}
                  readOnly={stagedParts.length > 0}
                  onChange={(e) => setSparePartsCost(e.target.value)}
                  className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-amber-600 dark:text-amber-400 outline-none ${
                    stagedParts.length > 0 ? 'opacity-80 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  أجر الصيانة / الفني (ج.م):
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={technicianFee}
                  onChange={(e) => setTechnicianFee(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-blue-600 dark:text-blue-400 outline-none"
                />
              </div>
            </div>

            {/* Live Profit & Downpayment Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block font-bold">الربح الفعلي المحسوب:</span>
                  <span className="text-[10px] text-slate-500">(سعر العميل - تكلفة القطع وأجر الفني)</span>
                </div>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400 font-mono">
                  {calculatedLiveProfit.toLocaleString()} ج.م
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  عربون / مقدم استلام (إن دفع):
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={downPayment}
                  onChange={(e) => setDownPayment(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-600 outline-none"
                />
                {numCustPrice > 0 && (
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    المتبقي للتحصيل: {calculatedRemainingDue.toLocaleString()} ج.م
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowNewOrderModal(false)}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-xs font-black text-white rounded-xl shadow-lg shadow-blue-600/20 cursor-pointer"
            >
              حفظ وإصدار أمر الصيانة
            </button>
          </div>
        </form>
      </ModalPortal>

      {/* Modal: Quick Maintenance / Instant Delivery (الصيانة السريعة / التسليم الفوري) */}
      <ModalPortal isOpen={showQuickServiceModal} onClose={() => setShowQuickServiceModal(false)}>
        <form
          onSubmit={handleOpenQuickConfirm}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 space-y-5 text-right shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 fill-amber-500 text-amber-500" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>صيانة سريعة / تسليم فوري</span>
                  <span className="text-[10px] bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                    إصلاح وتسليم فوري
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  للأعطال البسيطة والفورية: بدون طلب بيانات عميل، حساب التكلفة والربح تلقائياً، وتسليم الجهاز في نفس اللحظة.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickServiceModal(false)}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Section 1: بيانات العملية الأساسية */}
          <div className="space-y-3">
            <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <Wrench className="w-3.5 h-3.5 text-amber-500" />
              1. بيانات العملية الأساسية
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  العطل أو الخدمة المطلوبة *:
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: تنظيف سماعة / تغيير شاشة / سوكت شحن..."
                  value={quickReportedDefect}
                  onChange={(e) => setQuickReportedDefect(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  نوع وموديل الجهاز (اختياري):
                </label>
                <input
                  type="text"
                  placeholder="مثال: سامسونج A12 / آيفون / ريلمي... (اختياري)"
                  value={quickDeviceType}
                  onChange={(e) => setQuickDeviceType(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Quick Chips for Defect / Common Services */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span className="text-[10px] text-slate-400">خدمات شائعة:</span>
              {[
                'تنظيف سماعة',
                'تغيير شاشة',
                'تغيير بطارية',
                'تغيير سوكت شحن',
                'تغيير سماعة',
                'تغيير زرار',
                'إصلاح بسيط',
                'سوفت وير',
              ].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQuickReportedDefect(tag)}
                  className="text-[10px] px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-400 text-slate-600 dark:text-slate-300 rounded-lg transition cursor-pointer font-bold"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Section 2: هل تم استخدام قطعة غيار؟ (نعم / لا) */}
          <div className="space-y-3 bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-purple-500" />
                2. هل تم استخدام قطعة غيار؟
              </span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {!quickHasSparePart ? 'بدون قطعة غيار (خدمة / مصنعية فقط)' : quickPartSource === 'inventory' ? 'قطعة من مخزن الهلال' : 'قطعة من مورد خارجي'}
              </span>
            </div>

            {/* نعم / لا Toggle Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQuickHasSparePart(false)}
                className={`py-2.5 px-3 rounded-xl text-xs font-black border transition cursor-pointer flex flex-col items-center gap-1 ${
                  !quickHasSparePart
                    ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>لا (بدون قطعة غيار)</span>
                <span className="text-[10px] opacity-80 font-normal">تنظيف، سوفت، أو إصلاح مصنعية فقط</span>
              </button>

              <button
                type="button"
                onClick={() => setQuickHasSparePart(true)}
                className={`py-2.5 px-3 rounded-xl text-xs font-black border transition cursor-pointer flex flex-col items-center gap-1 ${
                  quickHasSparePart
                    ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-500/20'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>نعم (تم استخدام قطعة غيار)</span>
                <span className="text-[10px] opacity-80 font-normal">شاشة، بطارية، سوكت، سماعة، إلخ...</span>
              </button>
            </div>

            {/* If NO spare part: Simple info alert */}
            {!quickHasSparePart && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 rounded-xl text-xs text-blue-800 dark:text-blue-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                  <span>خدمة فورية بدون قطع غيار:</span>
                </div>
                <p className="text-[11px] leading-relaxed text-blue-700 dark:text-blue-400">
                  إجمالي التكلفة = تكلفة الصيانة / الفني فقط. لن يتم خصم أي قطعة من المخزون ولن يتم تسجيل أي مشتريات.
                </p>
              </div>
            )}

            {/* If YES spare part: Source selection + fields */}
            {quickHasSparePart && (
              <div className="space-y-3 pt-1">
                {/* Source Selection Buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickPartSource('inventory')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      quickPartSource === 'inventory'
                        ? 'bg-purple-700 text-white border-purple-700'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span>مخزن الهلال ستور (خصم من المخزون)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuickPartSource('supplier')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      quickPartSource === 'supplier'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span>مورد خارجي (شراء كاش أو آجل)</span>
                  </button>
                </div>

                {/* Sub-form: Inventory */}
                {quickPartSource === 'inventory' && (
                  <div className="space-y-3 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          اختر صنف قطعة الغيار من المخزون *:
                        </label>
                        <select
                          value={quickInventoryProductId}
                          onChange={(e) => handleSelectQuickInventoryProduct(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-purple-500"
                        >
                          <option value="">-- اضغط لاختيار الصنف من المخزن --</option>
                          {products.map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name} (المتاح: {prod.stockQuantity} | تكلفة: {prod.purchaseCost || 0} ج)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          سعر تكلفة الصنف بالجنيه (من المخزون):
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0.00"
                          value={quickInventoryCost}
                          onChange={(e) => setQuickInventoryCost(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none"
                        />
                      </div>
                    </div>

                    {quickSelectedInventoryProduct && (
                      <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 text-[11px] flex items-center justify-between">
                        <span className="text-purple-700 dark:text-purple-300">
                          ✓ الصنف المحدد: <strong>{quickSelectedInventoryProduct.name}</strong> (الرصيد: {quickSelectedInventoryProduct.stockQuantity} قطعة)
                        </span>
                        <span className="text-purple-600 dark:text-purple-400 font-bold font-mono">
                          تكلفة المخزون: {quickSelectedInventoryProduct.purchaseCost || 0} ج.م
                        </span>
                      </div>
                    )}

                    <p className="text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 p-2 rounded-lg">
                      🛡️ سيتم خصم قطعة واحدة تلقائياً من رصيد المخزون، وربط استهلاكها بالصيانة دون تسجيل مشتريات جديدة حفاظاً على دقة الأرباح.
                    </p>
                  </div>
                )}

                {/* Sub-form: Supplier */}
                {quickPartSource === 'supplier' && (
                  <div className="space-y-3 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          اسم قطعة الغيار *:
                        </label>
                        <input
                          type="text"
                          placeholder="مثال: شاشة سامسونج A12 أصلية / بطارية نوت 10"
                          value={quickSupplierPartName}
                          onChange={(e) => setQuickSupplierPartName(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          تكلفة الشراء الفعلية من المورد (ج.م) *:
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="مثال: 80"
                          value={quickSupplierPartCost}
                          onChange={(e) => setQuickSupplierPartCost(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          المورد (إن وجد):
                        </label>
                        <select
                          value={quickSupplierId}
                          onChange={(e) => setQuickSupplierId(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                        >
                          <option value="">-- مورد غير محدد --</option>
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} (حساب المورد: {s.balanceDue || 0} ج)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          طريقة سداد المورد:
                        </label>
                        <select
                          value={quickSupplierPaymentStatus}
                          onChange={(e) => setQuickSupplierPaymentStatus(e.target.value as 'cash' | 'credit')}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                        >
                          <option value="cash">نقدًا من الدرج الآن (يخصم من الخزينة)</option>
                          <option value="credit">آجل على الحساب (يسجل كدين للمورد)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 3: تكلفة الصيانة / الفني وسعر الخدمة وحساب الأرباح */}
          <div className="space-y-3">
            <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
              3. تكلفة الصيانة / الفني وسعر الخدمة (حساب الأرباح تلقائياً)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  أجرة الصيانة / الفني (مستقلة تماماً عن القطعة) *:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    placeholder="مثال: 30 أو 100"
                    value={quickTechnicianFee}
                    onChange={(e) => setQuickTechnicianFee(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-blue-600 dark:text-blue-400 outline-none focus:border-blue-500"
                  />
                  <span className="absolute left-3 top-2 text-xs text-slate-400 font-bold">ج.م</span>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  أجرة الفني أو اليد (منفصلة تماماً عن تكلفة قطعة الغيار).
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  سعر الخدمة للعميل (المبلغ المطلوب) *:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    placeholder="مثال: 60 أو 250"
                    value={quickCustomerPrice}
                    onChange={(e) => {
                      setQuickCustomerPrice(e.target.value);
                      if (!quickCollectedAmount) {
                        setQuickCollectedAmount(e.target.value);
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 outline-none focus:border-emerald-500"
                  />
                  <span className="absolute left-3 top-2 text-xs text-slate-400 font-bold">ج.م</span>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  إجمالي المبلغ المطلوب من العميل عن الخدمة.
                </span>
              </div>
            </div>

            {/* Live Financial Profit Calculation Box */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 text-white p-4 rounded-2xl border border-slate-800 shadow-md space-y-3">
              <div className="flex items-center justify-between text-xs font-bold border-b border-slate-800 pb-2">
                <span className="text-amber-400 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  الحساب التلقائي اللحظي للتكلفة والربح
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  {quickHasSparePart ? 'إجمالي التكلفة = القطعة + الفني' : 'إجمالي التكلفة = تكلفة الفني فقط'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                  <span className="text-[10px] text-slate-400 block mb-0.5">تكلفة القطعة</span>
                  <span className="font-mono font-bold text-amber-300 text-sm">
                    {effectiveQuickPartCost.toLocaleString()} ج.م
                  </span>
                </div>

                <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                  <span className="text-[10px] text-slate-400 block mb-0.5">أجرة الفني</span>
                  <span className="font-mono font-bold text-blue-300 text-sm">
                    {effectiveQuickTechFee.toLocaleString()} ج.م
                  </span>
                </div>

                <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                  <span className="text-[10px] text-slate-400 block mb-0.5">إجمالي التكلفة</span>
                  <span className="font-mono font-bold text-rose-300 text-sm">
                    {effectiveQuickTotalCost.toLocaleString()} ج.م
                  </span>
                </div>

                <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                  <span className="text-[10px] text-slate-400 block mb-0.5">سعر الخدمة</span>
                  <span className="font-mono font-bold text-cyan-300 text-sm">
                    {effectiveQuickCustomerPrice.toLocaleString()} ج.م
                  </span>
                </div>

                <div className={`p-2.5 rounded-xl border col-span-2 sm:col-span-1 ${
                  effectiveQuickProfit >= 0
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                }`}>
                  <span className="text-[10px] block mb-0.5 font-bold">الربح المحقق</span>
                  <span className="font-mono font-black text-sm">
                    {effectiveQuickProfit.toLocaleString()} ج.م
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: التحصيل وطريقة الدفع */}
          <div className="space-y-3 bg-amber-500/5 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-500/20">
            <span className="text-xs font-black text-amber-700 dark:text-amber-400 flex items-center gap-1.5 border-b border-amber-500/20 pb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              4. التحصيل والتسليم الفوري
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  المبلغ المدفوع من العميل الآن *:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00"
                    value={quickCollectedAmount}
                    onChange={(e) => setQuickCollectedAmount(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-600 outline-none"
                  />
                  <span className="absolute left-3 top-2 text-xs text-slate-400 font-bold">ج.م</span>
                </div>

                {/* Quick Payment Shortcuts */}
                <div className="flex items-center gap-1.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setQuickCollectedAmount(String(effectiveQuickCustomerPrice))}
                    className="text-[10px] px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded font-bold cursor-pointer"
                  >
                    دفع كامل ({effectiveQuickCustomerPrice} ج)
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickCollectedAmount('0')}
                    className="text-[10px] px-2 py-0.5 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded font-bold cursor-pointer"
                  >
                    آجل بالكامل (0 ج)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  خزنة استلام المبلغ:
                </label>
                <select
                  value={quickPaymentAccountId}
                  onChange={(e) => setQuickPaymentAccountId(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} (رصيد: {acc.balance.toLocaleString()} ج)
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  الحساب الذي ستضاف إليه نقدية التحصيل فوراً.
                </span>
              </div>
            </div>

            {/* Remaining Info */}
            {effectiveQuickRemaining > 0 ? (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>دفع جزئي / متبقي: {effectiveQuickRemaining.toLocaleString()} ج.م</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[11px]">
                  سيتم تسجيل المتبقي (<strong>{effectiveQuickRemaining.toLocaleString()} ج.م</strong>) على نفس أمر الصيانة السريعة في السجلات، ولن يتم إنشاء مديونية عميل تلقائية لعدم ربط عميل بالعملية.
                </p>
              </div>
            ) : (
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 rounded-xl text-xs flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="font-bold">سداد كامل المبلغ ({effectiveQuickCustomerPrice} ج.م) — العملية خالصة ومغلقة فوراً.</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ملاحظات إضافية (اختياري):
              </label>
              <input
                type="text"
                placeholder="ملاحظات حول حالة الجهاز أو الإصلاح..."
                value={quickNotes}
                onChange={(e) => setQuickNotes(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowQuickServiceModal(false)}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/25 active:scale-95 cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-slate-950 text-slate-950" />
              <span>مراجعة وتأكيد التسليم الفوري</span>
            </button>
          </div>
        </form>
      </ModalPortal>

      {/* Confirmation Barrier Modal for Quick Maintenance */}
      <ModalPortal isOpen={showQuickConfirmModal} onClose={() => setShowQuickConfirmModal(false)} zIndexClass="z-[10008]">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 space-y-4 text-right shadow-2xl">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 fill-amber-500 text-amber-500" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                تأكيد الصيانة السريعة وتسليم الجهاز
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يرجى مراجعة تفاصيل التكاليف والربح والتحصيل قبل الإنهاء والتسليم.
              </p>
            </div>
          </div>

          {/* Review Details Table */}
          <div className="bg-slate-50 dark:bg-slate-950/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">العطل / الخدمة:</span>
              <span className="font-bold text-slate-900 dark:text-white">{quickReportedDefect}</span>
            </div>
            {quickDeviceType.trim() && (
              <div className="flex items-center justify-between">
                <span className="text-slate-400">نوع الجهاز / الموديل:</span>
                <span className="font-bold text-slate-900 dark:text-white">{quickDeviceType}</span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-2">
              <span className="text-slate-400">قطعة الغيار:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {quickHasSparePart
                  ? (quickPartSource === 'inventory' ? `مخزن: ${quickSelectedInventoryProduct?.name} (${effectiveQuickPartCost} ج)` : `مورد: ${quickSupplierPartName} (${effectiveQuickPartCost} ج)`)
                  : 'بدون قطعة غيار'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">أجرة الصيانة / الفني:</span>
              <span className="font-bold text-blue-600 dark:text-blue-400 font-mono">{effectiveQuickTechFee} ج.م</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-2">
              <span className="text-slate-400 font-bold">إجمالي التكلفة:</span>
              <span className="font-bold text-rose-500 font-mono text-sm">{effectiveQuickTotalCost} ج.م</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 font-bold">المطلوب من العميل (سعر الخدمة):</span>
              <span className="font-bold text-slate-900 dark:text-white font-mono text-sm">{effectiveQuickCustomerPrice} ج.م</span>
            </div>
            <div className="flex items-center justify-between bg-emerald-500/10 p-2 rounded-xl border border-emerald-500/20">
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">صافي الربح:</span>
              <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono text-sm">{effectiveQuickProfit} ج.م</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-2">
              <span className="text-slate-400">المحصل الآن:</span>
              <span className="font-bold text-emerald-600 font-mono">{effectiveQuickCollected} ج.م</span>
            </div>
            {effectiveQuickRemaining > 0 ? (
              <div className="flex items-center justify-between text-rose-500 font-bold">
                <span>المتبقي على أمر الصيانة:</span>
                <span className="font-mono">{effectiveQuickRemaining} ج.م (بدون مديونية عميل)</span>
              </div>
            ) : (
              <div className="flex items-center justify-between text-emerald-600 font-bold">
                <span>حالة السداد:</span>
                <span>خالص بالكامل ✓</span>
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/20">
            🔒 عند التأكيد، سيتم خصم قطعة المخزن (إن وجدت)، توريد النقدية إلى الخزينة، وحفظ العملية مباشرة بحالة <strong>«تم التسليم»</strong> في سجلات الصيانة والتقارير.
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={isSubmittingQuick}
              onClick={() => setShowQuickConfirmModal(false)}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 rounded-xl cursor-pointer"
            >
              رجوع للتعديل
            </button>
            <button
              type="button"
              disabled={isSubmittingQuick}
              onClick={handleConfirmExecuteQuickOrder}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-amber-500/25 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-4 h-4 fill-slate-950 text-slate-950" />
              <span>{isSubmittingQuick ? 'جاري التنفيذ...' : 'تأكيد نهائي وتسليم الجهاز'}</span>
            </button>
          </div>
        </div>
      </ModalPortal>

    </div>
  );
};
