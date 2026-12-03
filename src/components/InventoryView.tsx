import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, ProductCategory, CategoryItem, DEFAULT_PRODUCT_CATEGORIES } from '../types';
import {
  Boxes,
  Plus,
  Search,
  AlertTriangle,
  Edit,
  RotateCcw,
  Barcode,
  Layers,
  ArrowUpDown,
  CheckCircle2,
  Tags,
  Trash2,
  X,
  Tag,
  Sparkles,
  Archive,
  ArchiveRestore,
  TrendingDown,
  ShoppingCart,
  Zap,
  Clock,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export const InventoryView: React.FC = () => {
  const {
    products,
    suppliers,
    salesInvoices,
    currentUser,
    addProduct,
    updateProduct,
    archiveProduct,
    unarchiveProduct,
    deleteProductSafely,
    addStockAdjustment,
    categories,
    addCategory,
    updateCategory,
    deleteCategory,
  } = useStore();

  const [inventorySubTab, setInventorySubTab] = useState<'all_items' | 'dead_stock' | 'reorder_engine'>('all_items');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Categories Management Modal
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  // Stocktake adjustment modal
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [newActualCount, setNewActualCount] = useState<string>('');
  const [adjustmentReason, setAdjustmentReason] = useState('');

  // Product Form State
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('earbuds');
  const [barcode, setBarcode] = useState('');
  const [purchaseCost, setPurchaseCost] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('');
  const [minAlertStock, setMinAlertStock] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [imeiOrSerial, setImeiOrSerial] = useState('');

  const effectiveCategories = useMemo(
    () => (categories && categories.length > 0 ? categories : DEFAULT_PRODUCT_CATEGORIES),
    [categories]
  );

  // Helper: get display label & color for a category code or name
  const getCategoryInfo = (catKey: string): { name: string; color: string } => {
    const found = effectiveCategories.find(
      (c) => c.code === catKey || c.name === catKey || c.id === catKey
    );
    if (found) {
      return {
        name: found.name,
        color: found.color || 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
      };
    }
    // Fallback for legacy items
    if (catKey === 'accessories') return { name: 'إكسسوارات', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' };
    if (catKey === 'phones') return { name: 'موبايلات', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' };
    if (catKey === 'spare_parts') return { name: 'قطع غيار', color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' };
    return { name: catKey || 'أخرى', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' };
  };

  const filteredProducts = products.filter((p) => {
    const matchesArchive =
      archiveFilter === 'all'
        ? true
        : archiveFilter === 'archived'
        ? p.isArchived === true
        : !p.isArchived;

    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.barcode && p.barcode.includes(searchTerm));

    const matchedCat = effectiveCategories.find(
      (c) => c.id === selectedCategory || c.code === selectedCategory || c.name === selectedCategory
    );
    const matchesCategory =
      selectedCategory === 'all' ||
      p.category === selectedCategory ||
      (matchedCat ? p.category === matchedCat.code || p.category === matchedCat.name || p.category === matchedCat.id : false);
    return matchesArchive && matchesSearch && matchesCategory;
  });

  const activeProducts = products.filter((p) => !p.isArchived);
  const totalInventoryValue = activeProducts.reduce((sum, p) => sum + p.purchaseCost * p.stockQuantity, 0);
  const totalItemsCount = activeProducts.reduce((sum, p) => sum + p.stockQuantity, 0);
  const lowStockCount = activeProducts.filter((p) => p.stockQuantity <= p.minAlertStock).length;

  const nowMs = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  // 1. حساب مبيعات وحركة كل صنف خلال آخر 30 يوماً
  const productSalesStats = useMemo(() => {
    const stats: Record<string, { totalSold30d: number; lastSaleDate?: string; daysSinceLastSale?: number }> = {};
    products.forEach((p) => {
      stats[p.id] = { totalSold30d: 0 };
    });

    salesInvoices.forEach((inv) => {
      const invDateMs = new Date(inv.date).getTime();
      const isWithin30d = nowMs - invDateMs <= thirtyDaysMs;

      inv.items.forEach((item) => {
        if (!stats[item.productId]) {
          stats[item.productId] = { totalSold30d: 0 };
        }
        if (isWithin30d) {
          stats[item.productId].totalSold30d += item.quantity;
        }
        if (!stats[item.productId].lastSaleDate || new Date(inv.date) > new Date(stats[item.productId].lastSaleDate!)) {
          stats[item.productId].lastSaleDate = inv.date;
        }
      });
    });

    Object.keys(stats).forEach((prodId) => {
      if (stats[prodId].lastSaleDate) {
        const diffMs = nowMs - new Date(stats[prodId].lastSaleDate!).getTime();
        stats[prodId].daysSinceLastSale = Math.floor(diffMs / (24 * 60 * 60 * 1000));
      } else {
        stats[prodId].daysSinceLastSale = undefined; // لم يبع قط
      }
    });

    return stats;
  }, [products, salesInvoices, nowMs]);

  // 2. مراقب البضاعة الراكدة: كمية متاحة > 0 ولم تبع منذ 30 يوماً أو لم تبع مطلقاً
  const deadStockProducts = useMemo(() => {
    return products.filter((p) => {
      if (p.isArchived || p.stockQuantity <= 0) return false;
      const stat = productSalesStats[p.id];
      if (!stat) return true;
      if (stat.daysSinceLastSale === undefined) return true;
      return stat.daysSinceLastSale >= 30;
    });
  }, [products, productSalesStats]);

  const totalDeadStockCapital = useMemo(() => {
    return deadStockProducts.reduce((sum, p) => sum + p.purchaseCost * p.stockQuantity, 0);
  }, [deadStockProducts]);

  // 3. محرك اقتراح طلبيات الشراء الذكي بناءً على معدل السحب الفعلي
  const reorderRecommendations = useMemo(() => {
    return products
      .filter((p) => !p.isArchived)
      .map((p) => {
        const stat = productSalesStats[p.id] || { totalSold30d: 0 };
        const dailyVelocity = stat.totalSold30d / 30;
        const daysRemaining = dailyVelocity > 0 ? Math.round(p.stockQuantity / dailyVelocity) : (p.stockQuantity > 0 ? 999 : 0);
        const target30dStock = Math.ceil(Math.max(dailyVelocity * 30, (p.minAlertStock || 3) * 2));
        const suggestedQty = Math.max(0, target30dStock - p.stockQuantity);
        const isUrgent = p.stockQuantity <= p.minAlertStock || daysRemaining <= 7;

        return {
          product: p,
          totalSold30d: stat.totalSold30d,
          dailyVelocity: Math.round(dailyVelocity * 10) / 10,
          daysRemaining,
          suggestedQty,
          isUrgent,
          estimatedCost: suggestedQty * p.purchaseCost,
        };
      })
      .filter((rec) => rec.isUrgent || rec.suggestedQty > 0)
      .sort((a, b) => (a.isUrgent === b.isUrgent ? a.daysRemaining - b.daysRemaining : a.isUrgent ? -1 : 1));
  }, [products, productSalesStats]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setName('');
    setCategory(effectiveCategories[0]?.code || 'earbuds');
    setBarcode('');
    setPurchaseCost('');
    setSellingPrice('');
    setStockQuantity('');
    setMinAlertStock('');
    setSupplierId('');
    setImeiOrSerial('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (prod: Product) => {
    setEditingProduct(prod);
    setName(prod.name);
    setCategory(prod.category);
    setBarcode(prod.barcode || '');
    setPurchaseCost(prod.purchaseCost.toString());
    setSellingPrice(prod.sellingPrice.toString());
    setStockQuantity(prod.stockQuantity.toString());
    setMinAlertStock(prod.minAlertStock.toString());
    setSupplierId(prod.supplierId || '');
    setImeiOrSerial(prod.imeiOrSerial || '');
    setShowAddModal(true);
  };

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !sellingPrice || !purchaseCost) {
      showToast('يرجى ملء البيانات الإلزامية');
      return;
    }

    const sup = suppliers.find((s) => s.id === supplierId);

    const resolvedCategory = category || effectiveCategories[0]?.code || 'other';

    if (editingProduct) {
      updateProduct(editingProduct.id, {
        name,
        category: resolvedCategory,
        barcode: barcode || undefined,
        purchaseCost: parseFloat(purchaseCost) || 0,
        sellingPrice: parseFloat(sellingPrice) || 0,
        stockQuantity: parseInt(stockQuantity) || 0,
        minAlertStock: parseInt(minAlertStock) || 3,
        supplierId: supplierId || undefined,
        supplierName: sup?.name,
        imeiOrSerial: imeiOrSerial || undefined,
      });
      showToast('تم تحديث بيانات الصنف بنجاح');
    } else {
      addProduct({
        name,
        category: resolvedCategory,
        barcode: barcode || undefined,
        purchaseCost: parseFloat(purchaseCost) || 0,
        sellingPrice: parseFloat(sellingPrice) || 0,
        stockQuantity: parseInt(stockQuantity) || 0,
        minAlertStock: parseInt(minAlertStock) || 3,
        supplierId: supplierId || undefined,
        supplierName: sup?.name,
        imeiOrSerial: imeiOrSerial || undefined,
      });
      showToast('تمت إضافة الصنف الجديد بنجاح');
    }

    setShowAddModal(false);
  };

  const handleStockAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingProduct) return;
    const count = parseInt(newActualCount);
    if (isNaN(count) || count < 0) {
      showToast('يرجى إدخال عدد صحيح موجب');
      return;
    }

    addStockAdjustment(adjustingProduct.id, count, adjustmentReason);
    setShowAdjustmentModal(false);
    showToast(`تمت تسوية المخزون وتوثيق سبب فرق الجرد بنجاح`);
  };

  const handleAddCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const created = addCategory(newCatName.trim());
    if (showAddModal && created?.code) {
      setCategory(created.code);
    }
    setNewCatName('');
    showToast('تمت إضافة التصنيف بنجاح');
  };

  const handleUpdateCategorySubmit = (catId: string) => {
    if (!editingCatName.trim()) return;
    updateCategory(catId, { name: editingCatName.trim() });
    setEditingCatId(null);
    setEditingCatName('');
    showToast('تم تعديل اسم التصنيف بنجاح');
  };

  const handleDeleteCategoryClick = (cat: CategoryItem) => {
    deleteCategory(cat.id);
    showToast(`تم حذف التصنيف «${cat.name}» بنجاح`);
  };

  const handleArchiveToggle = (prod: Product) => {
    if (prod.isArchived) {
      const res = unarchiveProduct(prod.id);
      showToast(res.message);
    } else {
      if (window.confirm(`هل أنت متأكد من أرشفة الصنف «${prod.name}»؟\nسيتم إخفاؤه من شاشة البيع وقوائم الشراء الجديدة، مع الحفاظ على كافة فواتير البيع والأرباح التاريخية بدقة.`)) {
        const res = archiveProduct(prod.id);
        showToast(res.message);
      }
    }
  };

  const handleDeleteProduct = (prod: Product) => {
    if (window.confirm(`هل أنت متأكد من الحذف النهائي للصنف «${prod.name}»؟\nملاحظة: إذا كان الصنف مستخدماً في أي فواتير سابقة، سيمنع النظام حذفه ويقترح أرشفته لحماية الحسابات.`)) {
      const res = deleteProductSafely(prod.id);
      if (res.success) {
        showToast(`تم حذف الصنف «${prod.name}» نهائياً بنجاح!`);
      } else {
        showToast(res.error || 'تعذر حذف الصنف لوجود حركات مسجلة عليه');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold rounded-xl animate-fade-in flex items-center justify-between">
          <span>{toastMessage}</span>
          <button type="button" onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">إدارة المنتجات والمخزون والتصنيفات</h1>
            <p className="text-xs text-slate-400">
              إيربودز • كابلات • كفرات • شواحن • اسكرينات • موبايلات • قطع غيار وتنبيهات النواقص
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={() => setShowCategoriesModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 border border-teal-500/30 text-xs font-bold transition active:scale-95 cursor-pointer"
          >
            <Tags className="w-4 h-4 text-teal-400" />
            <span>إدارة التصنيفات الرئيسية</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition shadow-lg shadow-cyan-600/20 active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صنف جديد</span>
          </button>
        </div>
      </div>

      {/* Smart Subtabs Bar */}
      <div className="flex items-center gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 text-xs font-bold overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setInventorySubTab('all_items')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition cursor-pointer shrink-0 ${
            inventorySubTab === 'all_items'
              ? 'bg-cyan-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>جرد وقائمة المنتجات ({products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setInventorySubTab('dead_stock')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition cursor-pointer shrink-0 ${
            inventorySubTab === 'dead_stock'
              ? 'bg-amber-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <TrendingDown className="w-4 h-4 text-amber-400" />
          <span>مراقب البضاعة الراكدة ({deadStockProducts.length})</span>
          {deadStockProducts.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono">
              {totalDeadStockCapital.toLocaleString()} ج.م مجمد
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setInventorySubTab('reorder_engine')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition cursor-pointer shrink-0 ${
            inventorySubTab === 'reorder_engine'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Zap className="w-4 h-4 text-cyan-300" />
          <span>اقتراح طلبيات الشراء الذكي ({reorderRecommendations.length})</span>
          {reorderRecommendations.filter((r) => r.isUrgent).length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono">
              {reorderRecommendations.filter((r) => r.isUrgent).length} عاجل
            </span>
          )}
        </button>
      </div>

      {inventorySubTab === 'all_items' && (
        <>
          {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
          <span className="text-xs text-slate-400">إجمالي قيمة المخزون بسعر التكلفة:</span>
          <div className="text-xl font-bold text-white mt-1">
            {currentUser.permissions.canViewProfits ? `${totalInventoryValue.toLocaleString()} ج.م` : '***'}
          </div>
          <span className="text-[11px] text-slate-500">حسب متوسط تكلفة الشراء المرجح</span>
        </div>

        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
          <span className="text-xs text-slate-400">إجمالي عدد القطع المتوفرة:</span>
          <div className="text-xl font-bold text-cyan-400 mt-1">{totalItemsCount} قطعة</div>
          <span className="text-[11px] text-slate-500">موزعة على {products.length} صنف مسجل في {effectiveCategories.length} تصنيف</span>
        </div>

        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
          <span className="text-xs text-slate-400">الأصناف التي قاربت على النفاد:</span>
          <div className="text-xl font-bold text-rose-400 mt-1">{lowStockCount} أصناف</div>
          <span className="text-[11px] text-slate-500">تحت حد الأمان وتتطلب طلبية شراء</span>
        </div>
      </div>

      {/* Filter & Search Bar with Dynamic Categories */}
      <div className="space-y-3 bg-slate-900 p-4 rounded-2xl border border-slate-800">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full pb-1 text-xs no-scrollbar">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 flex items-center gap-1.5 ${
                selectedCategory === 'all'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <span>الكل</span>
              <span className="text-[10px] opacity-75 px-1.5 py-0.2 bg-black/20 rounded-full">
                {products.length}
              </span>
            </button>

            {effectiveCategories.map((cat) => {
              const count = products.filter(
                (p) => p.category === cat.code || p.category === cat.name || p.category === cat.id
              ).length;
              const isActive = selectedCategory === cat.code || selectedCategory === cat.id;

              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.code)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{cat.name}</span>
                  {count > 0 && (
                    <span className="text-[10px] opacity-80 px-1.5 py-0.2 bg-black/20 rounded-full font-mono">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-80 shrink-0">
            <Search className="w-4 h-4 absolute right-3.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="بحث باسم الصنف أو الباركود..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-10 pl-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Archive Filter Pills */}
        <div className="flex items-center justify-between border-t border-slate-800/80 pt-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 font-bold">حالة العرض:</span>
            <button
              type="button"
              onClick={() => setArchiveFilter('active')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                archiveFilter === 'active' ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              النشطة ({products.filter((p) => !p.isArchived).length})
            </button>
            <button
              type="button"
              onClick={() => setArchiveFilter('archived')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                archiveFilter === 'archived' ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              المؤرشفة ({products.filter((p) => p.isArchived).length})
            </button>
            <button
              type="button"
              onClick={() => setArchiveFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                archiveFilter === 'all' ? 'bg-slate-700 text-white border border-slate-600' : 'text-slate-400 hover:text-white'
              }`}
            >
              عرض الكل ({products.length})
            </button>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-sm w-full min-w-0">
        <div className="w-full max-w-full overflow-x-auto min-w-0">
          <table className="w-full min-w-[650px] text-right text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/40">
                <th className="py-3 px-4">اسم المنتج</th>
                <th className="py-3 px-4">التصنيف الرئيسي</th>
                <th className="py-3 px-4">الباركود / السيريال</th>
                <th className="py-3 px-4">تكلفة الشراء</th>
                <th className="py-3 px-4">سعر البيع</th>
                <th className="py-3 px-4">هامش الربح</th>
                <th className="py-3 px-4">الكمية بالمخزن</th>
                <th className="py-3 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {filteredProducts.map((prod) => {
                const profitMargin = prod.sellingPrice - prod.purchaseCost;
                const isLow = prod.stockQuantity <= prod.minAlertStock;
                const catInfo = getCategoryInfo(prod.category);

                return (
                  <tr key={prod.id} className={`hover:bg-slate-800/40 transition ${prod.isArchived ? 'opacity-70 bg-slate-950/40' : ''}`}>
                    <td className="py-3 px-4 font-bold text-white">
                      <div className="flex items-center gap-2">
                        <span>{prod.name}</span>
                        {prod.isArchived && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-normal">
                            مؤرشف
                          </span>
                        )}
                      </div>
                      {prod.supplierName && (
                        <div className="text-[10px] text-slate-500">المورد: {prod.supplierName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${catInfo.color}`}
                      >
                        {catInfo.name}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">
                      {prod.barcode || prod.imeiOrSerial || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {currentUser.permissions.canViewProfits ? `${prod.purchaseCost.toLocaleString()} ج.م` : '***'}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                      {prod.sellingPrice.toLocaleString()} ج.م
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {currentUser.permissions.canViewProfits ? (
                        <span className={profitMargin >= 0 ? 'text-teal-400' : 'text-rose-400'}>
                          {profitMargin.toLocaleString()} ج.م
                        </span>
                      ) : (
                        '***'
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span
                        className={`font-bold px-2 py-0.5 rounded ${
                          isLow
                            ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            : 'text-white'
                        }`}
                      >
                        {prod.stockQuantity} قطعة
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(prod)}
                          title="تعديل الصنف"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustingProduct(prod);
                            setNewActualCount(prod.stockQuantity.toString());
                            setAdjustmentReason('');
                            setShowAdjustmentModal(true);
                          }}
                          title="تسوية جرد فعلي"
                          className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 transition"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(prod)}
                          title={prod.isArchived ? 'استعادة من الأرشفة وإظهاره بالبيع' : 'أرشفة الصنف وإخفاؤه من البيع بأمان'}
                          className={`p-1.5 rounded-lg transition ${
                            prod.isArchived
                              ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20'
                              : 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20'
                          }`}
                        >
                          {prod.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(prod)}
                          title="حذف الصنف نهائياً (إن لم تكن هناك فواتير مسجلة)"
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    لا توجد أصناف تطابق معايير البحث أو التصنيف المحدد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* 2. Dead Stock Tab */}
      {inventorySubTab === 'dead_stock' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-amber-950/40 to-slate-900 border border-amber-500/30 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                <TrendingDown className="w-5 h-5" />
                <span>مراقب البضاعة الراكدة ورأس المال المجمد</span>
              </div>
              <p className="text-xs text-slate-400">
                أصناف متوفرة في المخزن ولم يتم بيع أي قطعة منها منذ أكثر من 30 يوماً أو لم تبع مطلقاً. يُوصى بعمل عروض أو تخفيضات لتسييل رأس المال.
              </p>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 rounded-xl text-right">
              <span className="text-[11px] text-amber-300 font-bold block">إجمالي رأس المال المجمد:</span>
              <span className="text-lg font-black text-amber-400 font-mono">
                {currentUser.permissions.canViewProfits ? `${totalDeadStockCapital.toLocaleString()} ج.م` : '***'}
              </span>
            </div>
          </div>

          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px]">
                  <tr>
                    <th className="py-3 px-4">الصنف</th>
                    <th className="py-3 px-4">التصنيف</th>
                    <th className="py-3 px-4">الكمية الراكدة</th>
                    <th className="py-3 px-4">تكلفة الوحدة</th>
                    <th className="py-3 px-4">رأس المال المجمد</th>
                    <th className="py-3 px-4">آخر بيع</th>
                    <th className="py-3 px-4">المدة بدون حركة</th>
                    <th className="py-3 px-4 text-center">إجراء مقترح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {deadStockProducts.map((prod) => {
                    const stat = productSalesStats[prod.id];
                    const catInfo = getCategoryInfo(prod.category);
                    const capital = prod.purchaseCost * prod.stockQuantity;

                    return (
                      <tr key={prod.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-bold text-white">
                          <div>{prod.name}</div>
                          {prod.barcode && <span className="text-[10px] text-slate-500 font-mono">{prod.barcode}</span>}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${catInfo.color}`}>
                            {catInfo.name}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-amber-400">
                          {prod.stockQuantity} قطعة
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {currentUser.permissions.canViewProfits ? `${prod.purchaseCost.toLocaleString()} ج.م` : '***'}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-white">
                          {currentUser.permissions.canViewProfits ? `${capital.toLocaleString()} ج.م` : '***'}
                        </td>
                        <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                          {stat?.lastSaleDate ? new Date(stat.lastSaleDate).toLocaleDateString('ar-EG') : 'لم تبع قط'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 font-bold font-mono">
                            {stat?.daysSinceLastSale !== undefined ? `${stat.daysSinceLastSale} يوم` : 'راكدة تماماً'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(prod)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold transition cursor-pointer"
                          >
                            تخفيض السعر / عرض
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {deadStockProducts.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        🎉 ممتاز! لا توجد أي بضاعة راكدة في المخزن، جميع الأصناف تشهد حركة سحب نشطة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Reorder Recommendations Engine Tab */}
      {inventorySubTab === 'reorder_engine' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-indigo-950/40 to-slate-900 border border-indigo-500/30 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm">
                <Zap className="w-5 h-5 text-cyan-400" />
                <span>محرك اقتراح طلبيات الشراء الذكي (Smart Reordering Engine)</span>
              </div>
              <p className="text-xs text-slate-400">
                يقوم النظام بتحليل حركة المبيعات الفعلية خلال آخر 30 يوماً وحساب معدل السحب اليومي وتوقع موعد نفاد المخزون واقتراح كميات الشراء لتغطية شهر قادم.
              </p>
            </div>
            <div className="bg-indigo-500/10 border border-indigo-500/30 px-4 py-2.5 rounded-xl text-right">
              <span className="text-[11px] text-indigo-300 font-bold block">الأصناف العاجلة للشراء:</span>
              <span className="text-lg font-black text-rose-400 font-mono">
                {reorderRecommendations.filter((r) => r.isUrgent).length} صنف
              </span>
            </div>
          </div>

          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px]">
                  <tr>
                    <th className="py-3 px-4">الصنف</th>
                    <th className="py-3 px-4">المخزون الحالي</th>
                    <th className="py-3 px-4">مبيعات آخر 30 يوم</th>
                    <th className="py-3 px-4">معدل السحب اليومي</th>
                    <th className="py-3 px-4">الوقت المتبقي للنفاد</th>
                    <th className="py-3 px-4">الكمية المقترحة للشراء</th>
                    <th className="py-3 px-4">التكلفة التقديرية</th>
                    <th className="py-3 px-4 text-center">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {reorderRecommendations.map((rec) => (
                    <tr key={rec.product.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-bold text-white">
                        <div>{rec.product.name}</div>
                        {rec.product.supplierName && (
                          <div className="text-[10px] text-slate-500">المورد: {rec.product.supplierName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold">
                        <span className={rec.product.stockQuantity <= rec.product.minAlertStock ? 'text-rose-400' : 'text-white'}>
                          {rec.product.stockQuantity} قطعة
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-cyan-400">
                        {rec.totalSold30d} قطعة
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {rec.dailyVelocity} قطعة / يوم
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            rec.daysRemaining <= 3
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : rec.daysRemaining <= 7
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'text-slate-400'
                          }`}
                        >
                          {rec.daysRemaining === 0
                            ? 'نفد تماماً ⚠️'
                            : rec.daysRemaining > 90
                            ? 'مخزون وفير'
                            : `${rec.daysRemaining} يوم`}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-black text-emerald-400 text-sm">
                        + {rec.suggestedQty} قطعة
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-white">
                        {currentUser.permissions.canViewProfits ? `${rec.estimatedCost.toLocaleString()} ج.م` : '***'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {rec.isUrgent ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold border border-rose-500/30 animate-pulse">
                            <AlertTriangle className="w-3 h-3" />
                            <span>طلب عاجل</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">
                            <span>موصى به</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {reorderRecommendations.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        المخزون في حالة ممتازة ومستويات الأمان كافية لكافة الأصناف.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Category Management (إدارة التصنيفات الرئيسية) */}
      {showCategoriesModal && (
        <ModalPortal isOpen={showCategoriesModal} onClose={() => setShowCategoriesModal(false)} zIndexClass="z-[10002]">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 text-right shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-400 flex items-center justify-center">
                  <Tags className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">إدارة التصنيفات الرئيسية للمنتجات</h3>
                  <p className="text-[11px] text-slate-400">
                    أضف أو عدل تصنيفات المحل وتُحفظ تلقائياً دون المساس بالأسعار
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoriesModal(false)}
                className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Add New Category Input */}
            <form onSubmit={handleAddCategorySubmit} className="flex gap-2">
              <input
                type="text"
                placeholder="اسم التصنيف الجديد (مثال: إيربودز، ساعات ذكية، باور بانك)..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={!newCatName.trim()}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </form>

            {/* Categories List */}
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {effectiveCategories.map((cat) => {
                const count = products.filter(
                  (p) => p.category === cat.code || p.category === cat.name || p.category === cat.id
                ).length;
                const isEditing = editingCatId === cat.id;

                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-300"
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <input
                          type="text"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          className="flex-1 bg-slate-800 border border-teal-500 rounded-lg px-2 py-1 text-xs text-white focus:outline-hidden"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateCategorySubmit(cat.id)}
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[11px] font-bold"
                        >
                          حفظ
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="px-2 py-1 bg-slate-800 text-slate-400 rounded-lg text-[11px]"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Tag className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                        <span className="font-bold text-white">{cat.name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">({cat.code})</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-cyan-400 font-mono">
                          {count} صنف
                        </span>
                      </div>
                    )}

                    {!isEditing && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                          }}
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
                          title="تعديل اسم التصنيف"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategoryClick(cat)}
                          className="p-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300"
                          title="حذف التصنيف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowCategoriesModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إغلاق النافذة
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Add/Edit Product */}
      {showAddModal && (
        <ModalPortal isOpen={showAddModal} onClose={() => setShowAddModal(false)}>
          <form
            onSubmit={handleSubmit}
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 text-right shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-white">
                {editingProduct ? 'تعديل بيانات الصنف' : 'إضافة صنف جديد للمخزون'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">اسم الصنف *:</label>
              <input
                type="text"
                placeholder="مثال: إيربودز برو بلوتوث أصلية / كابل شحن Type-C سريع"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-cyan-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-slate-400">التصنيف الرئيسي *:</label>
                  <button
                    type="button"
                    onClick={() => setShowCategoriesModal(true)}
                    className="text-[10px] text-teal-400 hover:underline flex items-center gap-0.5"
                  >
                    <span>+ إدارة</span>
                  </button>
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-cyan-500 font-bold"
                  required
                >
                  {effectiveCategories.map((cat) => (
                    <option key={cat.id} value={cat.code}>
                      {cat.name}
                    </option>
                  ))}
                  {category && !effectiveCategories.some((c) => c.code === category || c.name === category || c.id === category) && (
                    <option value={category}>{getCategoryInfo(category).name}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">الباركود (اختياري للإكسسوار):</label>
                <input
                  type="text"
                  placeholder="69400..."
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">تكلفة الشراء (ج.م) *:</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">سعر البيع للجمهور (ج.م) *:</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono font-bold text-emerald-400 focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">الكمية بالمخزن *:</label>
                <input
                  type="number"
                  min="0"
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">حد تنبيه النواقص:</label>
                <input
                  type="number"
                  min="0"
                  value={minAlertStock}
                  onChange={(e) => setMinAlertStock(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">المورد المعتمد (اختياري):</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-hidden focus:border-cyan-500"
              >
                <option value="">-- بدون مورد محدد --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {(category === 'phones' || /موبايل|هاتف|اجهزه|أجهزة/.test(getCategoryInfo(category).name)) && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">IMEI / سيريال تتبع الهاتف:</label>
                <input
                  type="text"
                  placeholder="35890XXXXXX"
                  value={imeiOrSerial}
                  onChange={(e) => setImeiOrSerial(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-hidden focus:border-cyan-500"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-cyan-600/20 transition"
              >
                {editingProduct ? 'تحديث الصنف' : 'إضافة الصنف'}
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Modal: Stock Adjustment (الجرد والتسوية) */}
      {showAdjustmentModal && adjustingProduct && (
        <ModalPortal isOpen={Boolean(showAdjustmentModal && adjustingProduct)} onClose={() => setShowAdjustmentModal(false)}>
          <form
            onSubmit={handleStockAdjustmentSubmit}
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 text-right shadow-2xl animate-fade-in"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-amber-400" />
              تسوية جرد فعلي ومقارنة الرصيد المسجل
            </h3>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs">
              <div className="font-bold text-white">{adjustingProduct.name}</div>
              <div className="text-slate-400 mt-1">
                الرصيد الدفتري المسجل حالياً:{' '}
                <span className="font-bold text-cyan-400">{adjustingProduct.stockQuantity} قطعة</span>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                الكمية الفعلية الموجودة على الرف (الجرد الفعلي):
              </label>
              <input
                type="number"
                min="0"
                value={newActualCount}
                onChange={(e) => setNewActualCount(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white font-mono focus:outline-hidden focus:border-amber-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                سبب الفرق والتوثيق (إلزامي للتدقيق):
              </label>
              <input
                type="text"
                value={adjustmentReason}
                onChange={(e) => setAdjustmentReason(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-hidden focus:border-amber-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAdjustmentModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-xs font-bold text-slate-950 rounded-xl transition"
              >
                اعتماد تسوية الجرد
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </div>
  );
};
