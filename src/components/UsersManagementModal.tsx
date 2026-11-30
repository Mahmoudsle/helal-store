import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { User, UserRole, UserPermissions } from '../types';
import {
  Users,
  UserPlus,
  Shield,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Key,
  Lock,
  Edit2,
  Check,
  UserCheck,
  UserX,
  Clock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

interface UsersManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PERMISSION_DEFINITIONS: Array<{
  key: keyof UserPermissions;
  label: string;
  category: 'sales' | 'inventory' | 'financial' | 'admin';
}> = [
  // Sales
  { key: 'view_sales', label: 'عرض المبيعات والفواتير', category: 'sales' },
  { key: 'create_sale', label: 'إنشاء فواتير بيع جديدة', category: 'sales' },
  { key: 'edit_sale', label: 'تعديل فواتير البيع السابقة', category: 'sales' },
  { key: 'cancel_sale', label: 'إلغاء واسترجاع فواتير البيع', category: 'sales' },

  // Inventory
  { key: 'view_inventory', label: 'عرض أصناف المخزون والكميات', category: 'inventory' },
  { key: 'edit_inventory', label: 'إضافة وتعديل أصناف المخزون والأسعار', category: 'inventory' },

  // Customers
  { key: 'view_customers', label: 'عرض العملاء وحساباتهم', category: 'sales' },
  { key: 'manage_customers', label: 'إدارة وتعديل العملاء والديون', category: 'sales' },

  // Financial & Reports
  { key: 'view_reports', label: 'عرض التقارير المالية والإحصائيات', category: 'financial' },
  { key: 'view_profits', label: 'رؤية هوامش الأرباح الصافية', category: 'financial' },
  { key: 'view_treasury', label: 'رؤية رصيد الخزنة وحسابات الدرج', category: 'financial' },
  { key: 'execute_collection', label: 'التحصيل والتعديل المالي المباشر للأرصدة', category: 'financial' },

  // Admin
  { key: 'manage_users', label: 'إدارة حسابات الموظفين والصلاحيات', category: 'admin' },
  { key: 'manage_settings', label: 'تعديل إعدادات المحل والنظام', category: 'admin' },
  { key: 'backup_restore', label: 'النسخ الاحتياطي واستعادة البيانات', category: 'admin' },
];

const DEFAULT_CASHIER_PERMS: UserPermissions = {
  view_sales: true,
  create_sale: true,
  edit_sale: false,
  cancel_sale: false,
  view_inventory: true,
  edit_inventory: false,
  view_customers: true,
  manage_customers: true,
  view_reports: false,
  view_profits: false,
  view_treasury: false,
  execute_collection: false,
  manage_users: false,
  manage_settings: false,
  backup_restore: false,
  canViewProfits: false,
  canCloseDay: false,
  canManageUsers: false,
  canViewLocks: true,
  canDoAdjustments: false,
  canEditCommissions: false,
  canManageExpenses: false,
};

const DEFAULT_ADMIN_PERMS: UserPermissions = {
  view_sales: true,
  create_sale: true,
  edit_sale: true,
  cancel_sale: true,
  view_inventory: true,
  edit_inventory: true,
  view_customers: true,
  manage_customers: true,
  view_reports: true,
  view_profits: true,
  view_treasury: true,
  execute_collection: true,
  manage_users: true,
  manage_settings: true,
  backup_restore: true,
  canViewProfits: true,
  canCloseDay: true,
  canManageUsers: true,
  canViewLocks: true,
  canDoAdjustments: true,
  canEditCommissions: true,
  canManageExpenses: true,
};

export const UsersManagementModal: React.FC<UsersManagementModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { users, currentUser, addUser, updateUser, deleteUser, resetUserPassword, refreshUsers } = useStore();

  useEffect(() => {
    if (isOpen && refreshUsers) {
      refreshUsers().catch((err) => {
        console.warn('Could not refresh users list on modal open:', err);
      });
    }
  }, [isOpen]);

  const [activeTab, setActiveTab] = useState<'list' | 'add'>('list');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editPermissions, setEditPermissions] = useState<UserPermissions>(DEFAULT_CASHIER_PERMS);

  // Add User State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [newPermissions, setNewPermissions] = useState<UserPermissions>(DEFAULT_CASHIER_PERMS);

  // Reset Password State
  const [resetModalUserId, setResetModalUserId] = useState<string | null>(null);
  const [newResetPassword, setNewResetPassword] = useState('');

  // Status feedback
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const activeAdminsCount = users.filter((u) => u.role === 'admin' && u.isActive !== false).length;

  const handleApplyPreset = (presetRole: 'admin' | 'cashier' | 'employee', isEdit = false) => {
    if (presetRole === 'admin') {
      if (isEdit) setEditPermissions({ ...DEFAULT_ADMIN_PERMS });
      else {
        setRole('admin');
        setNewPermissions({ ...DEFAULT_ADMIN_PERMS });
      }
    } else {
      if (isEdit) setEditPermissions({ ...DEFAULT_CASHIER_PERMS });
      else {
        setRole(presetRole);
        setNewPermissions({ ...DEFAULT_CASHIER_PERMS });
      }
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) {
      showFeedback('error', 'يرجى إدخال الاسم والبريد الإلكتروني وكلمة المرور');
      return;
    }

    setIsSubmitting(true);
    try {
      await addUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        username: (username.trim() || email.split('@')[0]).toLowerCase(),
        password: password.trim(),
        role,
        permissions: role === 'admin' ? DEFAULT_ADMIN_PERMS : newPermissions,
        isActive: true,
      } as any);

      showFeedback('success', 'تم إنشاء حساب الموظف بنجاح وحفظه في قاعدة البيانات المحلية');
      setName('');
      setEmail('');
      setUsername('');
      setPassword('');
      setRole('cashier');
      setNewPermissions(DEFAULT_CASHIER_PERMS);
      setActiveTab('list');
    } catch (err: any) {
      showFeedback('error', err.message || 'فشل حفظ الموظف');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (user: User) => {
    setEditingUserId(user.id);
    setEditPermissions({
      ...DEFAULT_CASHIER_PERMS,
      ...(user.permissions || {}),
    });
  };

  const handleSaveEditPermissions = async (userId: string) => {
    setIsSubmitting(true);
    try {
      // Also update legacy aliases for compatibility
      const mergedPerms: UserPermissions = {
        ...editPermissions,
        canViewProfits: editPermissions.view_profits,
        canCloseDay: editPermissions.view_treasury,
        canManageUsers: editPermissions.manage_users,
        canDoAdjustments: editPermissions.execute_collection,
      };
      await updateUser(userId, { permissions: mergedPerms });
      showFeedback('success', 'تم تحديث صلاحيات المستخدم بنجاح');
      setEditingUserId(null);
    } catch (err: any) {
      showFeedback('error', err.message || 'فشل تحديث الصلاحيات');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (user: User) => {
    if (user.role === 'admin' && user.isActive !== false && activeAdminsCount <= 1) {
      showFeedback('error', 'لا يمكن تعطيل آخر مدير نشط في النظام لحماية الإدارة!');
      return;
    }

    try {
      const nextActive = user.isActive === false ? true : false;
      await updateUser(user.id, { isActive: nextActive });
      showFeedback('success', nextActive ? `تم تفعيل حساب ${user.name}` : `تم إيقاف حساب ${user.name}`);
    } catch (err: any) {
      showFeedback('error', err.message || 'فشل تغيير حالة الحساب');
    }
  };

  const handleDeleteUser = async (user: User) => {
    if (user.role === 'admin' && activeAdminsCount <= 1) {
      showFeedback('error', 'لا يمكن حذف آخر مدير نشط في النظام!');
      return;
    }

    if (!window.confirm(`هل أنت متأكد من حذف حساب «${user.name}» نهائياً؟`)) {
      return;
    }

    try {
      await deleteUser(user.id);
      showFeedback('success', `تم حذف حساب ${user.name} بنجاح`);
    } catch (err: any) {
      showFeedback('error', err.message || 'فشل حذف المستخدم');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUserId || !newResetPassword.trim() || newResetPassword.length < 4) {
      showFeedback('error', 'كلمة المرور يجب أن لا تقل عن 4 خانات');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await resetUserPassword(resetModalUserId, newResetPassword.trim());
      if (res.success) {
        showFeedback('success', 'تم إعادة تعيين كلمة المرور بنجاح وإلغاء الجلسات القديمة');
        setResetModalUserId(null);
        setNewResetPassword('');
      } else {
        showFeedback('error', res.error || 'فشل إعادة التعيين');
      }
    } catch (err: any) {
      showFeedback('error', err.message || 'حدث خطأ أثناء إعادة التعيين');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl relative text-right max-h-[90vh] overflow-y-auto font-['Cairo',sans-serif] transition-colors"
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute left-5 top-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
          <Users className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            إدارة الموظفين ونظام الصلاحيات المتقدم
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            التحكم في أدوار الكاشير والموظفين وتخصيص 15 صلاحية دقيقة لحماية الحسابات والأرباح
          </p>
        </div>
      </div>

      {/* Feedback Alert */}
      {statusMessage && (
        <div
          className={`mb-4 p-3 rounded-xl border flex items-center gap-2 text-xs ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-800 dark:text-red-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-5">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'list'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>قائمة المستخدمين ({users.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'add'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>إضافة موظف جديد</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          المديرون النشطون: <strong className="text-emerald-600 dark:text-emerald-400">{activeAdminsCount}</strong>
        </div>
      </div>

      {/* TAB 1: User List & Management */}
      {activeTab === 'list' && (
        <div className="space-y-3">
          {users.map((u) => {
            const isMe = currentUser?.id === u.id;
            const isEditing = editingUserId === u.id;
            const isActive = u.isActive !== false;

            return (
              <div
                key={u.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isActive
                    ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/70'
                    : 'bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 opacity-80'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                        u.role === 'admin'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                      }`}
                    >
                      {u.role === 'admin' ? <Shield className="w-5 h-5" /> : <Users className="w-5 h-5" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-slate-100">{u.name}</span>
                        {isMe && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                            أنت
                          </span>
                        )}
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            u.role === 'admin'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                          }`}
                        >
                          {u.role === 'admin' ? 'مدير كامل الصلاحيات' : u.role === 'cashier' ? 'كاشير' : 'موظف'}
                        </span>
                        {!isActive && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-red-500/20 text-red-600 dark:text-red-400">
                            معطّل
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1 mt-1">
                        <span>البريد: <strong className="text-slate-700 dark:text-slate-300 font-mono">{u.email || '—'}</strong></span>
                        <span>اسم الدخول: <strong className="text-slate-700 dark:text-slate-300 font-mono">{u.username}</strong></span>
                        {u.lastLoginAt && (
                          <span className="flex items-center gap-1 text-[10px] text-slate-400">
                            <Clock className="w-3 h-3" />
                            <span>آخر دخول: {new Date(u.lastLoginAt).toLocaleString('ar-EG')}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingUserId(null) : handleStartEdit(u))}
                      className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition flex items-center gap-1"
                      title="تعديل الصلاحيات"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>{isEditing ? 'إلغاء' : 'الصلاحيات'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResetModalUserId(u.id)}
                      className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition flex items-center gap-1"
                      title="إعادة تعيين كلمة المرور"
                    >
                      <Key className="w-3 h-3" />
                      <span>كلمة السر</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className={`p-1.5 rounded-lg border transition ${
                        isActive
                          ? 'border-slate-300 dark:border-slate-700 text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-700'
                          : 'border-emerald-300 dark:border-emerald-800 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                      title={isActive ? 'تعطيل الحساب مؤقتاً' : 'تفعيل الحساب'}
                    >
                      {isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u)}
                      disabled={u.role === 'admin' && activeAdminsCount <= 1}
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-40 disabled:cursor-not-allowed"
                      title="حذف المستخدم"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Inline Permissions Editor */}
                {isEditing && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 p-4 rounded-xl">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        تخصيص صلاحيات المستخدم «{u.name}»:
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleApplyPreset('cashier', true)}
                          className="px-2 py-1 text-[10px] font-bold rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                        >
                          صلاحيات كاشير
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyPreset('admin', true)}
                          className="px-2 py-1 text-[10px] font-bold rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        >
                          تحديد الكل (مدير)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs max-h-56 overflow-y-auto pl-1">
                      {PERMISSION_DEFINITIONS.map((perm) => (
                        <label
                          key={perm.key}
                          className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(editPermissions[perm.key])}
                            onChange={(e) =>
                              setEditPermissions((prev) => ({
                                ...prev,
                                [perm.key]: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600"
                          />
                          <span className="text-slate-700 dark:text-slate-300 font-medium">
                            {perm.label}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setEditingUserId(null)}
                        className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEditPermissions(u.id)}
                        disabled={isSubmitting}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>حفظ التعديلات</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: Add New Employee / User */}
      {activeTab === 'add' && (
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم الموظف الثلاثي:
              </label>
              <input
                type="text"
                required
                placeholder="مثال: أحمد عبد الله"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                البريد الإلكتروني (فريد للدخول):
              </label>
              <input
                type="email"
                required
                placeholder="ahmed@alhelal.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم المستخدم (Username):
              </label>
              <input
                type="text"
                placeholder="ahmed"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                كلمة المرور الابتدائية:
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                الدور الأساسي:
              </label>
              <select
                value={role}
                onChange={(e) => {
                  const newRole = e.target.value as UserRole;
                  setRole(newRole);
                  handleApplyPreset(newRole === 'admin' ? 'admin' : 'cashier', false);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                <option value="cashier">كاشير مبيعات</option>
                <option value="employee">موظف عام</option>
                <option value="admin">مدير شريك (صلاحيات كاملة)</option>
              </select>
            </div>
          </div>

          {/* Granular Permissions Checkboxes */}
          {role !== 'admin' && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  تحديد الصلاحيات الممنوحة للموظف (15 صلاحية):
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('cashier', false)}
                    className="text-[10px] text-blue-600 dark:text-blue-400 font-bold hover:underline"
                  >
                    نموذج كاشير
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPermissions({ ...DEFAULT_ADMIN_PERMS })}
                    className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
                  >
                    منح الكل
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs max-h-56 overflow-y-auto pl-1">
                {PERMISSION_DEFINITIONS.map((perm) => (
                  <label
                    key={perm.key}
                    className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(newPermissions[perm.key])}
                      onChange={(e) =>
                        setNewPermissions((prev) => ({
                          ...prev,
                          [perm.key]: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {perm.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className="px-4 py-2 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700"
            >
              إلغاء
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>جاري الحفظ...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>حفظ الموظف في النظام</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Reset Password Modal Sub-layer */}
      {resetModalUserId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl text-right">
            <div className="flex items-center gap-2.5 mb-3 text-slate-900 dark:text-slate-100">
              <Key className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-bold text-sm">إعادة تعيين كلمة المرور</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              أدخل كلمة المرور الجديدة للموظف. سيتم تشفيرها تلقائياً عبر Bcrypt وإلغاء أي جلسات سابقة.
            </p>

            <form onSubmit={handleResetPasswordSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  كلمة المرور الجديدة:
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  placeholder="••••••••"
                  value={newResetPassword}
                  onChange={(e) => setNewResetPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetModalUserId(null);
                    setNewResetPassword('');
                  }}
                  className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs"
                >
                  تعيين كلمة المرور
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
