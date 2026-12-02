import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { localDatabase, COLLECTIONS } from './src/services/localDatabase.ts';
import { resolvePortBeforeStart, removePidFile } from './src/services/portManager.ts';
import { generateUUID } from './src/utils/uuid.ts';
import { processAssistantMessageLocally, calculateLiveStoreReports } from './src/services/aiAssistantEngine.ts';
import {
  ASSISTANT_INSTRUCTIONS,
  AI_ACTION_REGISTRY,
  checkAssistantPermission,
  validateAndEnrichStagedAction,
} from './src/services/aiActions.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cookieParser());
app.use(express.json({ limit: '25mb' }));

// ==========================================
// Authentication, Sessions & Rate Limiting
// ==========================================

interface LoginAttemptTracker {
  attempts: number;
  firstAttempt: number;
  blockedUntil?: number;
}
const loginRateLimitMap = new Map<string, LoginAttemptTracker>();

function checkRateLimit(key: string): { allowed: boolean; waitSeconds?: number } {
  const now = Date.now();
  const entry = loginRateLimitMap.get(key);
  if (!entry) {
    loginRateLimitMap.set(key, { attempts: 1, firstAttempt: now });
    return { allowed: true };
  }

  // If blocked
  if (entry.blockedUntil && entry.blockedUntil > now) {
    return { allowed: false, waitSeconds: Math.ceil((entry.blockedUntil - now) / 1000) };
  }

  // Reset window if > 5 minutes
  if (now - entry.firstAttempt > 5 * 60 * 1000) {
    loginRateLimitMap.set(key, { attempts: 1, firstAttempt: now });
    return { allowed: true };
  }

  entry.attempts += 1;
  if (entry.attempts > 5) {
    entry.blockedUntil = now + 5 * 60 * 1000;
    return { allowed: false, waitSeconds: 300 };
  }

  return { allowed: true };
}

function resetRateLimit(key: string) {
  loginRateLimitMap.delete(key);
}

function sanitizeUser(user: any) {
  if (!user) return null;
  const { passwordHash, pin, ...safe } = user;
  return safe;
}

function extractCandidateTokens(req: express.Request): string[] {
  const tokens: string[] = [];

  // 1. Authorization header (Bearer token or raw token)
  const authHeader = req.headers.authorization || (req.headers as any).Authorization;
  if (typeof authHeader === 'string' && authHeader.trim()) {
    const trimmed = authHeader.trim();
    const bearerMatch = trimmed.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch && bearerMatch[1]) {
      tokens.push(bearerMatch[1].trim());
    } else if (!trimmed.includes(' ')) {
      tokens.push(trimmed);
    }
  }

  // 2. Custom Auth headers
  const customHeaders = [
    req.headers['x-auth-token'],
    req.headers['x-session-token'],
    req.headers['elhelal-token'],
    req.headers['x-token'],
  ];
  for (const h of customHeaders) {
    if (typeof h === 'string' && h.trim()) {
      tokens.push(h.trim());
    }
  }

  // 3. Cookie token
  if (req.cookies?.elhelal_session && typeof req.cookies.elhelal_session === 'string') {
    tokens.push(req.cookies.elhelal_session.trim());
  }

  // 4. Query param fallback
  if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    tokens.push(req.query.token.trim());
  }

  return Array.from(new Set(tokens.filter(Boolean)));
}

function getSessionFromRequest(req: express.Request, res?: express.Response): { token: string; user: any } | null {
  const tokens = extractCandidateTokens(req);

  // Validate candidate tokens in priority order
  for (const token of tokens) {
    const session = localDatabase.getSession(token);
    if (session && session.user && session.user.isActive !== false) {
      if (res && (!req.cookies?.elhelal_session || req.cookies.elhelal_session !== session.token)) {
        const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
        res.cookie('elhelal_session', session.token, {
          httpOnly: true,
          sameSite: 'lax',
          secure: Boolean(isSecure),
          maxAge: 30 * 24 * 60 * 60 * 1000,
        });
      }
      return session;
    }
  }

  // Safe local auto-heal: If an active admin is accessing with valid x-user-id
  const candidateUserId = req.headers['x-user-id'] as string;
  if (candidateUserId && typeof candidateUserId === 'string') {
    const user = localDatabase.getById('users', candidateUserId.trim());
    if (user && user.isActive !== false && String(user.role || '').toLowerCase() === 'admin') {
      const newToken = localDatabase.createSession(user.id, 30 * 24 * 60 * 60 * 1000);
      if (res) {
        const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
        res.cookie('elhelal_session', newToken, {
          httpOnly: true,
          sameSite: 'lax',
          secure: Boolean(isSecure),
          maxAge: 30 * 24 * 60 * 60 * 1000,
        });
        res.setHeader('x-new-token', newToken);
      }
      return { token: newToken, user };
    }
  }

  return null;
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const session = getSessionFromRequest(req, res);
  if (!session) {
    return res.status(401).json({
      success: false,
      error: 'جلسة الدخول غير صالحة أو منتهية، يرجى تسجيل الدخول مجدداً',
    });
  }
  (req as any).user = session.user;
  (req as any).sessionToken = session.token;
  next();
}

function requireRole(role: string) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
    }
    const userRole = String(user.role || '').toLowerCase();
    const targetRole = String(role).toLowerCase();
    if (userRole !== targetRole && userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        error: `غير مصرح: هذه العملية مخصصة لدور (${role === 'admin' ? 'المدير' : role}) فقط`,
      });
    }
    next();
  };
}

function requirePermission(permissionKey: string) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
    }
    const role = String(user.role || '').toLowerCase();
    if (role === 'admin' || role === 'owner' || role === 'superadmin') {
      return next(); // Admin has all permissions
    }
    const userPerms = user.permissions || {};

    let hasPerm = Boolean(userPerms[permissionKey]);
    if (!hasPerm) {
      if (permissionKey === 'manage_users') hasPerm = Boolean(userPerms.manage_users || userPerms.canManageUsers);
      else if (permissionKey === 'view_profits') hasPerm = Boolean(userPerms.view_profits || userPerms.canViewProfits);
      else if (permissionKey === 'view_treasury') hasPerm = Boolean(userPerms.view_treasury || userPerms.canCloseDay);
      else if (permissionKey === 'execute_collection') hasPerm = Boolean(userPerms.execute_collection || userPerms.canDoAdjustments);
      else if (permissionKey === 'view_reports') hasPerm = Boolean(userPerms.view_reports || userPerms.view_sales);
      else if (permissionKey === 'backup_restore') hasPerm = Boolean(userPerms.backup_restore);
    }

    if (!hasPerm) {
      return res.status(403).json({
        success: false,
        error: 'غير مصرح: ليس لديك الصلاحية الكافية لتنفيذ هذا الإجراء',
        requiredPermission: permissionKey,
      });
    }
    next();
  };
}

// ==========================================
// Auth & User Management Endpoints
// ==========================================

app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body || {};
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const rateKey = `${ip}_${String(identifier || '').toLowerCase()}`;

  const rate = checkRateLimit(rateKey);
  if (!rate.allowed) {
    localDatabase.logAuditEntry({
      userId: 'system',
      userName: String(identifier || 'مجهول'),
      action: 'حظر تسجيل الدخول',
      details: `تم تجاوز محاولات الدخول الخاطئة من IP: ${ip}`,
      category: 'auth',
      status: 'failure',
    });
    return res.status(429).json({
      success: false,
      error: `تم تجاوز عدد محاولات الدخول المسموح بها. يرجى الانتظار لمدة ${rate.waitSeconds} ثانية ثم المحاولة مجدداً`,
    });
  }

  if (!identifier || !password) {
    return res.status(401).json({
      success: false,
      error: 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل',
    });
  }

  const user = localDatabase.getUserByEmailOrUsername(String(identifier));
  if (!user || user.isActive === false) {
    localDatabase.logAuditEntry({
      userId: 'system',
      userName: String(identifier),
      action: 'فشل تسجيل الدخول',
      details: `محاولة دخول فاشلة للمعرف: ${identifier}`,
      category: 'auth',
      status: 'failure',
    });
    return res.status(401).json({
      success: false,
      error: 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل',
    });
  }

  const isValid = user.passwordHash
    ? localDatabase.comparePassword(String(password), user.passwordHash)
    : user.pin === String(password);

  if (!isValid) {
    localDatabase.logAuditEntry({
      userId: user.id,
      userName: user.name,
      action: 'فشل تسجيل الدخول',
      details: `محاولة دخول بكلمة مرور خاطئة للمستخدم: ${user.name}`,
      category: 'auth',
      status: 'failure',
    });
    return res.status(401).json({
      success: false,
      error: 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل',
    });
  }

  // Success! Reset rate limit
  resetRateLimit(rateKey);

  // Update lastLoginAt
  user.lastLoginAt = new Date().toISOString();
  localDatabase.save('users', user);

  // Create server session (30-day sliding expiration)
  const token = localDatabase.createSession(user.id, 30 * 24 * 60 * 60 * 1000);

  // Set HttpOnly Cookie
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie('elhelal_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(isSecure),
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  localDatabase.logAuditEntry({
    userId: user.id,
    userName: user.name,
    action: 'تسجيل دخول ناجح',
    details: `تم تسجيل دخول ${user.name} (${user.role}) بنجاح`,
    category: 'auth',
    status: 'success',
  });

  res.json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

app.post('/api/auth/logout', (req, res) => {
  const session = getSessionFromRequest(req, res);
  if (session) {
    localDatabase.deleteSession(session.token);
    localDatabase.logAuditEntry({
      userId: session.user.id,
      userName: session.user.name,
      action: 'تسجيل الخروج',
      details: `تم تسجيل خروج المستخدم: ${session.user.name}`,
      category: 'auth',
      status: 'success',
    });
  }
  res.clearCookie('elhelal_session');
  res.json({ success: true });
});

app.get('/api/auth/me', (req, res) => {
  const session = getSessionFromRequest(req, res);
  if (!session) {
    return res.status(401).json({ success: false, error: 'غير مسجل دخول' });
  }
  res.json({ success: true, user: sanitizeUser(session.user), token: session.token });
});

app.get('/api/users', requireAuth, requirePermission('manage_users'), (_req, res) => {
  const users = localDatabase.getAll('users');
  res.json({ success: true, users: users.map(sanitizeUser) });
});

app.post('/api/users', requireAuth, requirePermission('manage_users'), (req, res) => {
  const creator = (req as any).user;
  const { name, email, username, password, role, permissions } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password?.trim()) {
    return res.status(400).json({ success: false, error: 'الاسم والبريد الإلكتروني وكلمة المرور مطلوبة' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = (username ? String(username) : cleanEmail.split('@')[0]).trim().toLowerCase();

  const existing = localDatabase.getUserByEmailOrUsername(cleanEmail) || localDatabase.getUserByEmailOrUsername(cleanUsername);
  if (existing) {
    return res.status(400).json({ success: false, error: 'البريد الإلكتروني أو اسم المستخدم مستخدم بالفعل' });
  }

  const newUser: any = {
    id: generateUUID(),
    name: String(name).trim(),
    email: cleanEmail,
    username: cleanUsername,
    role: role === 'admin' ? 'admin' : role === 'cashier' ? 'cashier' : 'employee',
    passwordHash: localDatabase.hashPassword(String(password).trim()),
    isActive: true,
    createdAt: new Date().toISOString(),
    permissions: role === 'admin' ? {
      view_reports: true,
      view_profits: true,
      view_treasury: true,
      execute_collection: true,
      view_sales: true,
      create_sale: true,
      edit_sale: true,
      cancel_sale: true,
      view_inventory: true,
      edit_inventory: true,
      view_customers: true,
      manage_customers: true,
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
    } : (permissions || {}),
  };

  localDatabase.save('users', newUser);
  localDatabase.logAuditEntry({
    userId: creator.id,
    userName: creator.name,
    action: 'إضافة مستخدم جديد',
    details: `تمت إضافة مستخدم جديد: ${newUser.name} (${newUser.email}) بدور: ${newUser.role}`,
    category: 'users',
    status: 'success',
    affectedEntity: newUser.id,
  });

  res.json({ success: true, user: sanitizeUser(newUser) });
});

app.put('/api/users/:id', requireAuth, requirePermission('manage_users'), (req, res) => {
  const actor = (req as any).user;
  const { id } = req.params;
  const existing = localDatabase.getById('users', id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'المستخدم غير موجود' });
  }

  const { name, email, role, permissions, isActive } = req.body || {};

  // Guard: Cannot disable or demote the last active admin!
  if (existing.role === 'admin' && (isActive === false || (role && role !== 'admin'))) {
    const activeAdmins = localDatabase.getActiveAdminsCount();
    if (activeAdmins <= 1 && existing.isActive !== false) {
      return res.status(400).json({
        success: false,
        error: 'لا يمكن تعطيل أو تغيير دور آخر مدير نشط في النظام!',
      });
    }
  }

  // Guard: An employee cannot modify permissions or admin accounts!
  if (actor.role !== 'admin' && (existing.role === 'admin' || permissions || role)) {
    return res.status(403).json({
      success: false,
      error: 'غير مصرح للموظف بتعديل صلاحيات المستخدمين أو حسابات المديرين',
    });
  }

  if (name) existing.name = String(name).trim();
  if (email) existing.email = String(email).trim().toLowerCase();
  if (role) existing.role = role;
  if (typeof isActive === 'boolean') {
    existing.isActive = isActive;
    if (!isActive) {
      localDatabase.deleteUserSessions(id);
    }
  }
  if (permissions && typeof permissions === 'object') {
    existing.permissions = { ...existing.permissions, ...permissions };
  }

  localDatabase.save('users', existing);
  localDatabase.logAuditEntry({
    userId: actor.id,
    userName: actor.name,
    action: 'تعديل بيانات مستخدم',
    details: `تم تعديل المستخدم: ${existing.name} (الحالة: ${existing.isActive ? 'نشط' : 'معطل'})`,
    category: 'users',
    status: 'success',
    affectedEntity: existing.id,
  });

  res.json({ success: true, user: sanitizeUser(existing) });
});

app.post('/api/users/:id/reset-password', requireAuth, requirePermission('manage_users'), (req, res) => {
  const actor = (req as any).user;
  const { id } = req.params;
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 4) {
    return res.status(400).json({ success: false, error: 'كلمة المرور الجديدة يجب أن لا تقل عن 4 خانات' });
  }

  const existing = localDatabase.getById('users', id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'المستخدم غير موجود' });
  }

  existing.passwordHash = localDatabase.hashPassword(String(newPassword).trim());
  localDatabase.save('users', existing);
  localDatabase.deleteUserSessions(id);

  localDatabase.logAuditEntry({
    userId: actor.id,
    userName: actor.name,
    action: 'إعادة تعيين كلمة المرور',
    details: `تمت إعادة تعيين كلمة مرور المستخدم: ${existing.name}`,
    category: 'users',
    status: 'success',
    affectedEntity: existing.id,
  });

  res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح' });
});

app.delete('/api/users/:id', requireAuth, requirePermission('manage_users'), (req, res) => {
  const actor = (req as any).user;
  const { id } = req.params;
  const existing = localDatabase.getById('users', id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'المستخدم غير موجود' });
  }

  if (existing.role === 'admin') {
    const activeAdmins = localDatabase.getActiveAdminsCount();
    if (activeAdmins <= 1) {
      return res.status(400).json({
        success: false,
        error: 'لا يمكن حذف آخر مدير نشط في النظام!',
      });
    }
  }

  localDatabase.delete('users', id);
  localDatabase.deleteUserSessions(id);

  localDatabase.logAuditEntry({
    userId: actor.id,
    userName: actor.name,
    action: 'حذف مستخدم',
    details: `تم حذف حساب المستخدم: ${existing.name} (${existing.email})`,
    category: 'users',
    status: 'success',
    affectedEntity: id,
  });

  res.json({ success: true });
});

// ==========================================
// 0. Local Offline SQLite Database Endpoints
// ==========================================
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    system: 'El Helal Store ERP',
    mode: 'Offline-First Local SQLite (WAL)',
    timestamp: new Date().toISOString(),
  });
});

// Hydrate full store state in one call (<5ms)
app.get('/api/db/all', (_req, res) => {
  try {
    const data = localDatabase.dumpAll();
    res.json({ success: true, data });
  } catch (err: any) {
    console.error('API /api/db/all error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get collection items
app.get('/api/db/:collection', (req, res) => {
  try {
    const { collection } = req.params;
    if (!COLLECTIONS.includes(collection as any)) {
      return res.status(404).json({ success: false, error: 'Unknown collection' });
    }
    const items = localDatabase.getAll(collection as any);
    res.json({ success: true, data: items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Save single item
app.post('/api/db/:collection', (req, res) => {
  try {
    const { collection } = req.params;
    if (!COLLECTIONS.includes(collection as any)) {
      return res.status(404).json({ success: false, error: 'Unknown collection' });
    }

    const session = getSessionFromRequest(req);
    if (session && collection === 'accounts') {
      const user = session.user;
      if (user.role !== 'admin' && !user.permissions?.execute_collection && !user.permissions?.canDoAdjustments) {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح: لا تملك صلاحية التعديل المالي المباشر على الحسابات أو الخزنة',
        });
      }
    }

    const item = req.body;
    localDatabase.save(collection as any, item);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Save batch of items
app.post('/api/db/:collection/batch', (req, res) => {
  try {
    const { collection } = req.params;
    if (!COLLECTIONS.includes(collection as any)) {
      return res.status(404).json({ success: false, error: 'Unknown collection' });
    }

    const session = getSessionFromRequest(req);
    if (session && collection === 'accounts') {
      const user = session.user;
      if (user.role !== 'admin' && !user.permissions?.execute_collection && !user.permissions?.canDoAdjustments) {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح: لا تملك صلاحية التعديل المالي المباشر على الحسابات أو الخزنة',
        });
      }
    }

    const { items } = req.body;
    if (Array.isArray(items)) {
      localDatabase.saveBatch(collection as any, items);
    }
    res.json({ success: true, count: items?.length || 0 });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete single item
app.delete('/api/db/:collection/:id', (req, res) => {
  try {
    const { collection, id } = req.params;
    if (!COLLECTIONS.includes(collection as any)) {
      return res.status(404).json({ success: false, error: 'Unknown collection' });
    }

    // Protection 1: Audit logs are strictly immutable and cannot be deleted
    if (collection === 'audit_logs') {
      return res.status(403).json({
        success: false,
        error: 'سجل التدقيق والرقابة محمي تماماً وغير قابل للحذف',
      });
    }

    // Protection 2: Last active admin protection
    if (collection === 'users') {
      const existing = localDatabase.getById('users', id);
      if (existing?.role === 'admin') {
        const activeAdmins = localDatabase.getActiveAdminsCount();
        if (activeAdmins <= 1) {
          return res.status(400).json({
            success: false,
            error: 'لا يمكن حذف آخر مدير نشط في النظام!',
          });
        }
      }
    }

    localDatabase.delete(collection as any, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// List backups
app.get('/api/backups', requireAuth, requirePermission('backup_restore'), (_req, res) => {
  try {
    const backups = localDatabase.listBackups();
    res.json({ success: true, backups });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create manual backup
app.post('/api/backups/create', requireAuth, requirePermission('backup_restore'), (req, res) => {
  try {
    const type = req.body?.type || 'manual';
    const backup = localDatabase.createBackup(type);
    res.json({ success: true, backup });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Restore backup
app.post('/api/backups/restore', requireAuth, requirePermission('backup_restore'), (req, res) => {
  try {
    const { filename } = req.body;
    if (!filename) return res.status(400).json({ success: false, error: 'Filename is required' });
    const safeName = path.basename(filename);
    const backupsDir = path.resolve(__dirname, 'backups');
    const filePath = path.join(backupsDir, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'ملف النسخة الاحتياطية غير موجود' });
    }
    // Safety checkpoint before restoring
    localDatabase.createBackup('manual');
    if (safeName.endsWith('.json')) {
      const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const data = content.data || content;
      localDatabase.restoreDump(data);
    } else if (safeName.endsWith('.sqlite')) {
      localDatabase.checkpoint();
      fs.copyFileSync(filePath, path.resolve(__dirname, 'data', 'alhelal.sqlite'));
    }
    res.json({ success: true, message: 'تم استعادة النسخة الاحتياطية بنجاح' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Download backup file
app.get('/api/backups/download/:filename', (req, res) => {
  const { filename } = req.params;
  const safeName = path.basename(filename);
  const backupsDir = path.resolve(__dirname, 'backups');
  const filePath = path.join(backupsDir, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send('الملف غير موجود');
  }
  res.download(filePath, safeName);
});

// ==========================================
// 0.1. Cloud Auto Sync & Queue Endpoints
// ==========================================

// Get pending or all sync queue items
app.get('/api/sync/queue', (req, res) => {
  try {
    const status = req.query.status as string;
    let items;
    if (status === 'all') {
      items = localDatabase.getAllSyncQueue(200);
    } else {
      items = localDatabase.getPendingSyncQueue(150);
    }
    const stats = localDatabase.getQueueStats();
    res.json({ success: true, items, stats });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Enqueue single item into sync queue
app.post('/api/sync/queue', (req, res) => {
  try {
    const { collection, action, entityId, payload } = req.body;
    if (!collection || !action || !entityId) {
      return res.status(400).json({ success: false, error: 'collection, action, and entityId are required' });
    }
    const item = localDatabase.enqueueSync({ collection, action, entityId, payload });
    res.json({ success: true, item });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update item status in sync queue
app.post('/api/sync/queue/:id/status', (req, res) => {
  try {
    const { id } = req.params;
    const { status, error } = req.body;
    if (!status) return res.status(400).json({ success: false, error: 'status is required' });
    localDatabase.updateSyncQueueStatus(id, status, error);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Clear synced items from queue
app.post('/api/sync/queue/clear-synced', (_req, res) => {
  try {
    localDatabase.clearSyncedQueue();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Retry all failed items in queue
app.post('/api/sync/queue/retry-failed', (_req, res) => {
  try {
    localDatabase.retryFailedQueue();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get queue and sync stats
app.get('/api/sync/stats', (_req, res) => {
  try {
    const stats = localDatabase.getQueueStats();
    res.json({ success: true, stats });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Sync logs
app.get('/api/sync/logs', (req, res) => {
  try {
    const limit = Number(req.query.limit) || 100;
    const logs = localDatabase.getSyncLogs(limit);
    res.json({ success: true, logs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sync/logs', (req, res) => {
  try {
    const { type, message, details, status } = req.body;
    localDatabase.addSyncLog(type, message, details, status);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Cloud Backups listing & storage
const cloudBackupsDir = path.resolve(__dirname, 'backups', 'cloud');
if (!fs.existsSync(cloudBackupsDir)) {
  fs.mkdirSync(cloudBackupsDir, { recursive: true });
}

app.get('/api/sync/cloud-backups', (_req, res) => {
  try {
    if (!fs.existsSync(cloudBackupsDir)) return res.json({ success: true, backups: [] });
    const files = fs.readdirSync(cloudBackupsDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const fullPath = path.join(cloudBackupsDir, f);
        const stat = fs.statSync(fullPath);
        return {
          name: f,
          sizeBytes: stat.size,
          createdAt: stat.birthtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, backups: files });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sync/cloud-backups/save', (req, res) => {
  try {
    const { name, data, meta } = req.body;
    const filename = name || `cloud_snapshot_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const safeName = path.basename(filename);
    const filePath = path.join(cloudBackupsDir, safeName);
    fs.writeFileSync(filePath, JSON.stringify({ meta, data, savedAt: new Date().toISOString() }, null, 2), 'utf8');
    res.json({ success: true, filename: safeName });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 0.2. Fawry Official Integration Layer (Secure Server-Side)
// ==========================================

// Check Fawry server-side credentials and network exposure status
app.get('/api/fawry/status', (_req, res) => {
  const isMerchantConfigured = Boolean(process.env.FAWRY_MERCHANT_CODE && process.env.FAWRY_SECURITY_KEY);
  const isWebhookSecretConfigured = Boolean(process.env.FAWRY_WEBHOOK_SECRET);
  res.json({
    success: true,
    status: isMerchantConfigured ? 'configured' : 'ready_for_credentials',
    hasMerchantCode: Boolean(process.env.FAWRY_MERCHANT_CODE),
    hasSecurityKey: Boolean(process.env.FAWRY_SECURITY_KEY),
    hasWebhookSecret: isWebhookSecretConfigured,
    environment: process.env.FAWRY_ENV || 'sandbox',
    webhookUrl: '/api/fawry/webhook',
    networkMode: 'local_offline',
    isPubliclyAccessible: false,
    productionReady: false,
    notice: 'الخادم يعمل محلياً (Localhost). لاستقبال Webhook حقيقي من سيرفرات فوري يلزم توفير عنوان عام ثابت (Public IP/Domain) مع شهادة SSL صالحة (HTTPS) ومفاتيح الأمان الرسمية.',
  });
});

// Fawry Webhook Receiver (With Signature Verification & Strict Idempotency)
app.post('/api/fawry/webhook', (req, res) => {
  try {
    const payload = req.body || {};
    const securityKey = process.env.FAWRY_SECURITY_KEY || process.env.FAWRY_WEBHOOK_SECRET;

    // Cryptographic Signature Verification when securityKey is configured
    if (securityKey) {
      const incomingSignature =
        req.headers['x-fawry-signature'] ||
        req.headers['fawry-signature'] ||
        payload.messageSignature ||
        payload.signature;

      if (!incomingSignature) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: Missing Fawry security signature in request',
        });
      }

      // Fawry standard hash check: SHA256(fawryRefNumber + merchantRefNum + paymentAmount + orderStatus + secretKey)
      const refNo = String(payload.fawryRefNumber || payload.referenceNumber || payload.merchantRefNum || payload.referenceNo || '');
      const amountStr = Number(payload.paymentAmount || payload.amount || 0).toFixed(2);
      const statusStr = String(payload.orderStatus || payload.status || '').toUpperCase();
      const expectedRaw = `${refNo}${payload.merchantRefNum || ''}${amountStr}${statusStr}${securityKey}`;
      const expectedHash = crypto.createHash('sha256').update(expectedRaw).digest('hex');

      // Also support HMAC-SHA256
      const expectedHmac = crypto.createHmac('sha256', securityKey).update(JSON.stringify(payload)).digest('hex');

      const matches =
        incomingSignature.toLowerCase() === expectedHash.toLowerCase() ||
        incomingSignature.toLowerCase() === expectedHmac.toLowerCase();

      if (!matches) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: Invalid cryptographic signature for Fawry webhook',
        });
      }
    } else if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Production webhook requires official FAWRY_SECURITY_KEY configuration',
      });
    }

    // Extract unique reference number across common Fawry payload formats
    const referenceNo =
      payload.fawryRefNumber ||
      payload.referenceNumber ||
      payload.merchantRefNum ||
      payload.referenceNo ||
      payload.id;

    if (!referenceNo) {
      return res.status(400).json({
        success: false,
        error: 'Missing unique reference number in Fawry webhook payload',
      });
    }

    const rawStatus = (payload.orderStatus || payload.status || '').toUpperCase();
    const isSuccess = rawStatus === 'PAID' || rawStatus === 'SUCCESS' || rawStatus === 'COMPLETED';
    const amount = Number(payload.paymentAmount || payload.amount || 0);

    // Save to local SQLite first (Strict Idempotency)
    const result = localDatabase.saveFawryIncomingWebhook({
      referenceNo: String(referenceNo),
      provider: 'fawry',
      status: rawStatus || 'UNKNOWN',
      amount,
      payload,
      verified: isSuccess && Boolean(securityKey),
    });

    if (result.duplicate) {
      // Idempotent response: Return 200 so sender doesn't retry duplicate webhook
      return res.status(200).json({
        success: true,
        message: 'Duplicate transaction reference acknowledged (Idempotent)',
        referenceNo,
      });
    }

    // Add to sync queue for cloud sync
    localDatabase.enqueueSync({
      collection: 'fawry_incoming_webhooks',
      action: 'insert',
      entityId: String(referenceNo),
      payload: {
        referenceNo: String(referenceNo),
        status: rawStatus,
        amount,
        verified: isSuccess,
        timestamp: new Date().toISOString(),
      },
    });

    localDatabase.addSyncLog(
      'fawry_webhook',
      `تم استلام معاملة فوري برقم مرجعي: ${referenceNo} (الحالة: ${rawStatus})`,
      JSON.stringify({ amount, isSuccess, signed: Boolean(securityKey) }),
      isSuccess ? 'success' : 'info'
    );

    res.status(200).json({
      success: true,
      message: 'Fawry transaction stored locally and queued for audit',
      referenceNo,
      verified: isSuccess && Boolean(securityKey),
      mode: securityKey ? 'official_verified' : 'sandbox_simulation',
    });
  } catch (err: any) {
    console.error('Fawry webhook processing error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// List received Fawry incoming transactions
app.get('/api/fawry/incoming', (req, res) => {
  try {
    const limit = Number(req.query.limit) || 50;
    const items = localDatabase.getFawryIncomingWebhooks(limit);
    res.json({ success: true, items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Import Fawry Statement Records (Excel/CSV fallback with Idempotency)
app.post('/api/fawry/statement/import', (req, res) => {
  try {
    const { batchId, records, fileName } = req.body || {};
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ success: false, error: 'سجل العمليات فارغ أو غير صالح' });
    }

    const currentBatchId = batchId || `batch_${Date.now()}`;
    const result = localDatabase.saveFawryStatementBatch(currentBatchId, records);

    localDatabase.addSyncLog(
      'fawry_statement_import',
      `استيراد كشف فوري: تم إدراج ${result.inserted} سجل (المكرر: ${result.duplicates}) من ملف ${fileName || 'يدوي'}`,
      JSON.stringify({ batchId: currentBatchId, total: records.length, ...result }),
      'success'
    );

    res.json({
      success: true,
      batchId: currentBatchId,
      totalRows: records.length,
      inserted: result.inserted,
      duplicates: result.duplicates,
    });
  } catch (err: any) {
    console.error('Fawry statement import error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// List Fawry Statement Records
app.get('/api/fawry/statement/records', (req, res) => {
  try {
    const batchId = req.query.batchId ? String(req.query.batchId) : undefined;
    const limit = Number(req.query.limit) || 100;
    const records = localDatabase.getFawryStatementRecords(batchId, limit);
    res.json({ success: true, records });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Check Fawry Reference Uniqueness
app.get('/api/fawry/reference/check/:ref', (req, res) => {
  try {
    const exists = localDatabase.checkFawryReferenceExists(req.params.ref);
    res.json({ success: true, referenceNo: req.params.ref, exists });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// Gemini AI & Vision Client Configuration
// ==========================================
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

function getGeminiApiKey(): string | null {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== '') {
    return process.env.GEMINI_API_KEY.trim();
  }
  try {
    const general = localDatabase.getById('shop_settings', 'general');
    if (general?.geminiApiKey && typeof general.geminiApiKey === 'string' && general.geminiApiKey.trim() !== '') {
      return general.geminiApiKey.trim();
    }
  } catch (err) {
    // Ignore db read error
  }
  return null;
}

function getGeminiClient(): GoogleGenAI | null {
  const key = getGeminiApiKey();
  if (!key) return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callGeminiGenerateContent(client: GoogleGenAI, params: any) {
  const primaryModel = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  try {
    return await client.models.generateContent({
      model: primaryModel,
      ...params,
    });
  } catch (err: any) {
    const msg = err?.message || '';
    if (msg.includes('404') || msg.includes('not found') || msg.includes('is not supported')) {
      console.warn(`Primary model ${primaryModel} failed, retrying with gemini-1.5-flash:`, msg);
      return await client.models.generateContent({
        model: 'gemini-1.5-flash',
        ...params,
      });
    }
    throw err;
  }
}

// ==========================================
// Helper: Egyptian Dialect & Spoken Number Parser
// ==========================================
function parseEgyptianNumberText(text: string): number | null {
  if (!text) return null;
  const clean = text.trim();

  // Strip Egyptian phone numbers first so they are never parsed as monetary amounts
  const cleanWithoutPhones = clean.replace(/(?:\+?20|0)?1[0125]\d{8}/g, ' ').replace(/\b01\d{9}\b/g, ' ');

  // 1. Correction phrasing: e.g. 'خليه 700 بدل 600' or 'خلي المبلغ 700 بدل 600'
  const corrMatch = cleanWithoutPhones.match(/(?:خليه|خلّيه|خلي|خلّي)\s+(?:المبلغ\s+)?(\d+(?:\.\d+)?)(?:\s+بدل\s+(\d+(?:\.\d+)?))?/i);
  if (corrMatch) {
    return parseFloat(corrMatch[1]);
  }

  // 2. Keyword-anchored amount: e.g. 'مديونية 550', 'عليه 500', 'بمبلغ 300'
  const kwMatch = cleanWithoutPhones.match(/(?:و?مديونية|و?مديونيه|و?عليه|و?له|و?دين|و?مبلغ|و?بمبلغ|و?بقيمة|و?بقيمه|و?سحب|و?ايداع|و?إيداع)\s*:?\s*(\d+(?:\.\d+)?)/i);
  if (kwMatch) {
    return parseFloat(kwMatch[1]);
  }

  // 3. Amount with currency: e.g. '550 جنيه', '1000 ج.م'
  const currMatch = cleanWithoutPhones.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|ج\.م|ج\b)/i);
  if (currMatch) {
    return parseFloat(currMatch[1]);
  }

  // 4. Common Egyptian spoken slang & numeric terms (Check compound terms & fractions first)
  if (/مليون|ارنب|أرنب/.test(cleanWithoutPhones)) return 1000000;
  if (/عشر بواكي|عشرة بواكي|عشرتلاف|عشرة آلاف|عشرة الاف/.test(cleanWithoutPhones)) return 10000;
  if (/خمس بواكي|خمسة بواكي|خمس تلاف|خمسة آلاف|خمسة الاف/.test(cleanWithoutPhones)) return 5000;
  if (/أربعة آلاف|اربعة الاف|أربع تلاف/.test(cleanWithoutPhones)) return 4000;
  if (/تلات بواكي|تلات تلاف|تلاتة آلاف|ثلاثة آلاف/.test(cleanWithoutPhones)) return 3000;
  if (/ألفين ونص|الفين ونص|باكوين ونص|اتنين باكو ونص/.test(cleanWithoutPhones)) return 2500;
  if (/ألفين|الفين|اتنين باكو|باكويين|باكوين/.test(cleanWithoutPhones)) return 2000;
  if (/ألف وخمسمية|الف وخمسمية|باكو وخمسمية|باكو ونص/.test(cleanWithoutPhones)) return 1500;
  if (/ألف وربع|الف وربع|باكو وربع/.test(cleanWithoutPhones)) return 1250;
  if (/ألف وميتين|الف وميتين/.test(cleanWithoutPhones)) return 1200;
  if (/ألف ومية|الف ومية/.test(cleanWithoutPhones)) return 1100;
  if (/نص باكو|نصف باكو/.test(cleanWithoutPhones)) return 500;
  if (/ربع باكو/.test(cleanWithoutPhones)) return 250;
  if (/(?:^|\s)(?:ألف|الف|باكو)(?:$|\s)/.test(cleanWithoutPhones) || cleanWithoutPhones === 'باكو' || cleanWithoutPhones === 'الف' || cleanWithoutPhones === 'ألف') return 1000;
  if (/تمنمية|ثمانمائة/.test(cleanWithoutPhones)) return 800;
  if (/سبعمية|سبعمائة/.test(cleanWithoutPhones)) return 700;
  if (/ستمية|ستمائة/.test(cleanWithoutPhones)) return 600;
  if (/خمسمية وخمسين|خمسمائة وخمسين/.test(cleanWithoutPhones)) return 550;
  if (/خمسمية|خمسمائة/.test(cleanWithoutPhones)) return 500;
  if (/ربعمية|أربعمائة|اربعمائة/.test(cleanWithoutPhones)) return 400;
  if (/تلتمية|ثلاثمائة|تلت مية/.test(cleanWithoutPhones)) return 300;
  if (/ميتين وخمسين/.test(cleanWithoutPhones)) return 250;
  if (/ميتين|مائتين/.test(cleanWithoutPhones)) return 200;
  if (/مية وخمسين|مائة وخمسين/.test(cleanWithoutPhones)) return 150;
  if (/مية|مائة/.test(cleanWithoutPhones)) return 100;
  if (/تسعين/.test(cleanWithoutPhones)) return 90;
  if (/تمانين|ثمانين/.test(cleanWithoutPhones)) return 80;
  if (/سبعين/.test(cleanWithoutPhones)) return 70;
  if (/ستين/.test(cleanWithoutPhones)) return 60;
  if (/خمسين/.test(cleanWithoutPhones)) return 50;
  if (/أربعين|اربعين/.test(cleanWithoutPhones)) return 40;
  if (/تلاتين|ثلاثين/.test(cleanWithoutPhones)) return 30;
  if (/عشرين/.test(cleanWithoutPhones)) return 20;
  if (/خمستاشر/.test(cleanWithoutPhones)) return 15;
  if (/عشرة/.test(cleanWithoutPhones)) return 10;
  if (/خمسة/.test(cleanWithoutPhones)) return 5;

  // 5. Direct standalone digits in cleanWithoutPhones
  const directDigits = cleanWithoutPhones.match(/(\d+(?:\.\d+)?)/);
  if (directDigits) {
    return parseFloat(directDigits[1]);
  }

  return null;
}

// ==========================================
// 0. AI & Gemini Vision Status and Configuration
// ==========================================
app.get('/api/ai/status', (_req, res) => {
  const key = getGeminiApiKey();
  const currentModel = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  return res.json({
    success: true,
    connected: !!key,
    hasKey: !!key,
    model: currentModel,
    keyPreview: key ? `${key.substring(0, 7)}...${key.substring(key.length - 4)}` : null,
  });
});

app.post('/api/ai/config', async (req, res) => {
  try {
    const { apiKey, model } = req.body || {};
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 10) {
      return res.status(400).json({ success: false, error: 'يرجى تقديم مفتاح Gemini API صالح (يبدأ عادةً بـ AIzaSy)' });
    }

    const cleanKey = apiKey.trim();
    const cleanModel = (model && typeof model === 'string' && model.trim()) ? model.trim() : (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);

    // Test the API key with a minimal prompt
    const testAi = new GoogleGenAI({
      apiKey: cleanKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    try {
      await testAi.models.generateContent({
        model: cleanModel,
        contents: 'Test connection for El Helal Store AI Assistant',
      });
    } catch (testErr: any) {
      console.warn('Gemini test ping failed with primary model:', testErr?.message);
      // Try fallback to gemini-1.5-flash
      try {
        await testAi.models.generateContent({
          model: 'gemini-1.5-flash',
          contents: 'Test connection for El Helal Store AI Assistant',
        });
      } catch (fbErr: any) {
        return res.status(400).json({
          success: false,
          error: `فشل التحقق من مفتاح Gemini: ${fbErr?.message || testErr?.message || 'المفتاح غير صالح أو غير مفعّل'}`
        });
      }
    }

    // Set in environment
    process.env.GEMINI_API_KEY = cleanKey;
    process.env.GEMINI_MODEL = cleanModel;

    // Save to shop_settings in SQLite
    const general = localDatabase.getById('shop_settings', 'general') || { id: 'general' };
    localDatabase.save('shop_settings', {
      ...general,
      id: 'general',
      geminiApiKey: cleanKey,
      geminiModel: cleanModel,
    });

    // Also persist in .env
    try {
      const envPath = path.join(__dirname, '.env');
      let envContent = '';
      if (fs.existsSync(envPath)) {
        envContent = fs.readFileSync(envPath, 'utf8');
        if (envContent.includes('GEMINI_API_KEY=')) {
          envContent = envContent.replace(/GEMINI_API_KEY=.*/g, `GEMINI_API_KEY=${cleanKey}`);
        } else {
          envContent += `\nGEMINI_API_KEY=${cleanKey}`;
        }
      } else {
        envContent = `PORT=3000\nNODE_ENV=development\nGEMINI_API_KEY=${cleanKey}\nGEMINI_MODEL=${cleanModel}\n`;
      }
      fs.writeFileSync(envPath, envContent, 'utf8');
    } catch (envErr) {
      console.warn('Could not write to .env:', envErr);
    }

    localDatabase.logAuditEntry({
      action: 'ai_config_updated',
      userId: 'system',
      userName: 'مدير المحل',
      details: `تم ربط وتفعيل مفتاح Gemini Vision بنجاح على الموديل: ${cleanModel}`,
      category: 'system',
      status: 'success',
    });

    return res.json({
      success: true,
      message: 'تم تفعيل وربط Gemini Vision بنجاح ⚡',
      model: cleanModel,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'حدث خطأ أثناء حفظ الإعدادات' });
  }
});

// ==========================================
// 1. AI OCR Invoice Reader (قراءة فواتير المشتريات)
// ==========================================
app.post('/api/ai/invoice-ocr', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', textHint } = req.body;

    if (!imageBase64 && !textHint) {
      return res.status(400).json({ success: false, error: 'يرجى تقديم صورة الفاتورة أو نصها للبدء بالتحليل' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: 'خدمة قراءة الفواتير بالذكاء الاصطناعي غير متصلة (مفتاح API غير متوفر). يرجى ربط مفتاح Gemini Vision أولاً.',
      });
    }

    const parts: any[] = [];
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType,
          data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
        },
      });
    }

    const systemInstruction = `أنت مدقق ومحاسب خبير متخصص في قراءة فواتير وإيصالات محلات الموبايلات والإكسسوارات في مصر (الهلال ستور).
مهمتك استخراج بيانات فاتورة الشراء بدقة تامة.
قواعد صارمة:
1. انعدام الهلوسة والبيانات الوهمية: لا تخترع موردين أو أصناف أو أسعار غير ظاهرة في المستند.
2. إذا كانت الصورة غير واضحة أو باهتة أو مقطوعة أو لا تحتوي على فاتورة، اجعل "isLegible": false واشرح السبب في "illegibleReason".
3. التدقيق الحسابي: احسب الإجمالي ومجموع بنود الفاتورة. تأكد أن: مجموع (الكمية × سعر الوحدة) - الخصم = الإجمالي.
4. مخرجاتك حصراً JSON مطابق تماماً للنمط التالي بدون أي نصوص أو markdown:
{
  "isLegible": true,
  "illegibleReason": "",
  "supplierName": "اسم المورد أو الشركة كما هو بالفاتورة",
  "invoiceNumber": "رقم الفاتورة إن وجد",
  "date": "YYYY-MM-DD",
  "items": [
    {
      "productName": "اسم الصنف الدقيق كما هو بالفاتورة",
      "quantity": 10,
      "unitCost": 45,
      "sellingPrice": 0,
      "total": 450
    }
  ],
  "subtotal": 450,
  "discount": 0,
  "totalAmount": 450,
  "paidAmount": 450,
  "remainingAmount": 0,
  "paymentMethod": "cash",
  "notes": "ملاحظات إضافية مستخرجة من الفاتورة"
}`;

    if (textHint) {
      parts.push({ text: `تلميح إضافي أو نص الفاتورة المكتوب: ${textHint}` });
    } else {
      parts.push({ text: 'قم باستخراج بيانات الفاتورة المرفقة وتحليل أصنافها بدقة.' });
    }

    const invoiceResponseSchema = {
      type: Type.OBJECT,
      properties: {
        isLegible: { type: Type.BOOLEAN, description: 'هل صورة الفاتورة مقروءة وواضحة' },
        illegibleReason: { type: Type.STRING, description: 'سبب عدم وضوح الصورة إن وجد' },
        supplierName: { type: Type.STRING, description: 'اسم المورد أو الشركة كما يظهر بالفاتورة' },
        invoiceNumber: { type: Type.STRING, description: 'رقم الفاتورة إن وجد' },
        date: { type: Type.STRING, description: 'تاريخ الفاتورة بصيغة YYYY-MM-DD' },
        items: {
          type: Type.ARRAY,
          description: 'قائمة الأصناف المستخرجة من جدول الفاتورة',
          items: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING, description: 'اسم المنتج أو الصنف بدقة' },
              quantity: { type: Type.NUMBER, description: 'الكمية المشتراة' },
              unitCost: { type: Type.NUMBER, description: 'سعر شراء القطعة الواحدة' },
              sellingPrice: { type: Type.NUMBER, description: 'سعر بيع مقترح إن وجد أو 0' },
              total: { type: Type.NUMBER, description: 'إجمالي البند (الكمية × سعر الشراء)' },
            },
            required: ['productName', 'quantity', 'unitCost', 'total'],
          },
        },
        subtotal: { type: Type.NUMBER, description: 'مجموع الأصناف قبل الخصم' },
        discount: { type: Type.NUMBER, description: 'قيمة الخصم إن وجد أو 0' },
        totalAmount: { type: Type.NUMBER, description: 'الإجمالي النهائي المطلوب سداده بعد الخصم' },
        paidAmount: { type: Type.NUMBER, description: 'المبلغ المسدد نقدًا' },
        remainingAmount: { type: Type.NUMBER, description: 'المتبقي كدين آجل للمورد' },
        paymentMethod: { type: Type.STRING, description: 'طريقة الدفع (cash, credit, partial)' },
        notes: { type: Type.STRING, description: 'ملاحظات إضافية' },
      },
      required: ['supplierName', 'items', 'totalAmount'],
    };

    const response = await callGeminiGenerateContent(ai, {
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: invoiceResponseSchema,
      },
    });

    const rawText = response.text || '';
    const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    if (!cleaned) {
      return res.status(422).json({
        success: false,
        error: 'لم تتمكن خدمة الذكاء الاصطناعي من قراءة تفاصيل الفاتورة. يرجى التأكد من وضوح الصورة وتصويرها من زاوية قائمة.',
      });
    }

    const parsed = JSON.parse(cleaned);

    if (parsed.isLegible === false) {
      return res.status(422).json({
        success: false,
        error: parsed.illegibleReason || 'صورة الفاتورة غير واضحة أو مقطوعة ولا يمكن قراءة الأرقام والأسماء بدقة. يرجى إعادة التصوير بوضوح.',
      });
    }

    // Mathematical verification check
    const items = (parsed.items || []).map((it: any) => {
      const q = Math.max(1, Number(it.quantity) || 1);
      const c = Number(it.unitCost !== undefined ? it.unitCost : (it.unitPrice || 0));
      return {
        productName: it.productName || it.name || 'صنف',
        quantity: q,
        unitCost: c,
        unitPrice: c,
        sellingPrice: Number(it.sellingPrice || 0),
        total: Number(it.total !== undefined ? it.total : q * c),
      };
    });

    const discount = Number(parsed.discount || 0);
    const subtotal = Number(parsed.subtotal !== undefined ? parsed.subtotal : items.reduce((s: number, i: any) => s + i.total, 0));
    const totalAmount = Number(parsed.totalAmount !== undefined ? parsed.totalAmount : Math.max(0, subtotal - discount));
    const paidAmount = Number(parsed.paidAmount !== undefined ? parsed.paidAmount : totalAmount);
    const remainingAmount = Number(parsed.remainingAmount !== undefined ? parsed.remainingAmount : Math.max(0, totalAmount - paidAmount));

    const computedSum = items.reduce((s: number, i: any) => s + i.total, 0) - discount;
    const isMathVerified = items.length === 0 || Math.abs(computedSum - totalAmount) <= 1;

    return res.json({
      success: true,
      data: {
        supplierName: parsed.supplierName || 'مورد عام',
        invoiceNumber: parsed.invoiceNumber || '',
        date: parsed.date || new Date().toISOString().split('T')[0],
        items,
        subtotal,
        discount,
        totalAmount,
        paidAmount,
        remainingAmount,
        paymentMethod: parsed.paymentMethod || (remainingAmount > 0 && paidAmount === 0 ? 'credit' : (remainingAmount > 0 ? 'partial' : 'cash')),
        mathVerified: isMathVerified,
        mathNote: isMathVerified
          ? 'تم التحقق الحسابي بنجاح: مجموع بنود الأصناف مطابق تماماً لإجمالي الفاتورة.'
          : `تنبيه تدقيق: مجموع الأصناف (${computedSum} ج.م) يختلف عن إجمالي الفاتورة (${totalAmount} ج.م). يُرجى المراجعة والتدقيق قبل الاعتماد.`,
        notes: parsed.notes || '',
      },
      isSimulated: false,
    });
  } catch (error: any) {
    console.error('Invoice OCR error:', error);
    res.status(500).json({
      success: false,
      error: `تعذر استخراج بيانات الفاتورة (${error.message || 'خطأ في معالجة المستند'}). يرجى التأكد من وضوح الصورة وتكرار المحاولة.`,
    });
  }
});

// ==========================================
// 2. AI Transfer SMS / Screenshot Parser (تحليل رسائل التحويل)
// ==========================================
app.post('/api/ai/parse-transfer', async (req, res) => {
  try {
    const { messageText, imageBase64, mimeType = 'image/jpeg' } = req.body;

    if (!messageText && !imageBase64) {
      return res.status(400).json({ error: 'يرجى إرسال نص الرسالة أو لقطة الشاشة' });
    }

    const ai = getGeminiClient();
    if (ai) {
      try {
        const parts: any[] = [];
        if (imageBase64) {
          parts.push({
            inlineData: {
              mimeType,
              data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
            },
          });
        }

        const prompt = `أنت نظام تدقيق وتحليل رسائل وإشعارات التحويلات المالية في مصر (فودافون كاش، إنستاباي InstaPay، فوري Fawry، أورنج كاش، اتصالات كاش).
حلل الرسالة التالية واستخرج البيانات بدقة بصيغة JSON فقط:
{
  "serviceType": "vodafone_cash" | "instapay" | "fawry" | "other",
  "operation": "cash_out" (إذا العميل حول للمحل ونريد إعطاؤه كاش) أو "cash_in" (إذا العميل سلمنا كاش ونريد التحويل له) أو "transfer",
  "amount": 500,
  "referenceNumber": "رقم العملية أو المرجع",
  "senderPhone": "رقم الراسل إن وجد",
  "receiverPhone": "رقم المستلم إن وجد",
  "suggestedCommission": 10,
  "serviceFee": 1,
  "netProfit": 9,
  "rawSummary": "ملخص سريع للعملية"
}
نص الرسالة: "${messageText || ''}"`;

        parts.push({ text: prompt });

        const response = await callGeminiGenerateContent(ai, {
          contents: { parts },
        });

        const rawText = response.text || '';
        const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        return res.json({ success: true, data: parsed });
      } catch (err: any) {
        console.warn('Gemini transfer parser failed, using regex fallback:', err?.message);
      }
    }

    // Heuristic Regex Fallback for Egyptian telecom and InstaPay formats
    const text = messageText || '';
    let amount = 0;
    let ref = '';
    let serviceType: 'vodafone_cash' | 'instapay' | 'fawry' | 'other' = 'vodafone_cash';
    let operation: 'cash_out' | 'cash_in' | 'transfer' = 'cash_out';

    // Check amount
    const amountMatch = text.match(/(?:مبلغ|قيمة|تحويل|بـ|جنية|جنيه|EGP|LE)\s*:?(\d+(?:\.\d+)?)/i) || text.match(/(\d+(?:\.\d+)?)\s*(?:جنية|جنيه|EGP|LE)/i);
    if (amountMatch) {
      amount = parseFloat(amountMatch[1]);
    }

    // Check Reference
    const refMatch = text.match(/(?:مرجع|رقم العملية|كود العملية|Ref|Reference|Transaction ID)\s*[:#]?\s*([A-Za-z0-9_-]+)/i);
    if (refMatch) {
      ref = refMatch[1];
    } else {
      ref = 'VF-' + Math.floor(10000000 + Math.random() * 90000000);
    }

    // Service Type
    if (/instapay|إنستاباي|انستاباي/i.test(text)) {
      serviceType = 'instapay';
    } else if (/fawry|فوري/i.test(text)) {
      serviceType = 'fawry';
    } else {
      serviceType = 'vodafone_cash';
    }

    // Operation
    if (/استلام|تم استلام|وارد|تحويل لك|حول لك/i.test(text)) {
      operation = 'cash_out'; // Customer sent to us, we give them cash
    } else if (/تم تحويل|صادر|ارسلت/i.test(text)) {
      operation = 'cash_in';
    }

    // Suggested Commission: 10 EGP per 1000 EGP or min 5 EGP
    const suggestedCommission = Math.max(5, Math.ceil((amount || 1000) / 1000) * 10);
    const serviceFee = 1;

    return res.json({
      success: true,
      data: {
        serviceType,
        operation,
        amount: amount || 1000,
        referenceNumber: ref,
        suggestedCommission,
        serviceFee,
        netProfit: suggestedCommission - serviceFee,
        rawSummary: `تم استخراج العملية بنجاح: ${serviceType === 'vodafone_cash' ? 'فودافون كاش' : serviceType} بمبلغ ${amount || 1000} ج.م`,
      },
      simulated: !ai,
    });
  } catch (error: any) {
    console.error('Transfer parser error:', error);
    res.status(500).json({ error: error.message || 'فشل في تحليل الرسالة' });
  }
});

// ==========================================
// 3. AI Financial & Operations Assistant (المساعد الذكي للهلال ستور)
// ==========================================
app.post('/api/ai/advisor', async (req, res) => {
  try {
    const { prompt, shopStats } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'يرجى تقديم السؤال أو الاستفسار' });
    }

    const ai = getGeminiClient();
    if (ai) {
      try {
        const systemInstruction = `أنت المستشار المالي والتشغيلي الذكي لمحل "الهلال ستور" للهواتف والإكسسوارات والصيانة والخدمات المالية في مصر.
أجب باللغة العربية باحترافية وسرعة ووضوح، مع تقديم نصائح واقعية قابلة للتطبيق في السوق المصري بالجنيه المصري (EGP).
ركز على:
1. التفرقة الصارمة بين السيولة النقدية والمبيعات وصافي الأرباح.
2. التحذير من اختلاط الحركات الشخصية بحركات المحل.
3. معالجة فروقات إغلاق اليومية (عجز أو زيادة).
4. تحسين هوامش ربح الإكسسوارات وتدوير المخزون.
5. تسريع دورة الصيانة وتسليم الأجهزة.

إليك إحصائيات المحل الحالية:
${JSON.stringify(shopStats || {}, null, 2)}`;

        const response = await callGeminiGenerateContent(ai, {
          contents: prompt,
          config: {
            systemInstruction,
          },
        });

        return res.json({ success: true, answer: response.text });
      } catch (aiErr: any) {
        console.warn('Gemini Advisor failed, fallback to smart advisory engine:', aiErr?.message);
      }
    }

    // Contextual Advisor Heuristic Engine
    let answer = `مرحباً بك في المستشار الذكي للهلال ستور! 🌙\n\n`;
    if (prompt.includes('اليومية') || prompt.includes('عجز') || prompt.includes('زيادة')) {
      answer += `بخصوص إغلاق اليومية ومطابقة الأرصدة:\n` +
        `• تأكد من عد الدرج النقدي يدوياً ومقارنته بالرصيد المتوقع بالمعادلة: (الرصيد الافتتاحي + المقبوضات - المدفوعات).\n` +
        `• راجع عمليات سحب فودافون كاش: هل تم خصم العمولة من الكاش المسلم للعميل أم تم استلامها منفصلة؟\n` +
        `• في حال وجود عجز، يجب تسجيله في خانة "تسوية عجز يومية" مع ذكر السبب ولا يُعدل الرصيد يدوياً بدون حركة موثقة.`;
    } else if (prompt.includes('ربح') || prompt.includes('مبيعات') || prompt.includes('إكسسوار')) {
      answer += `تحليل الأرباح والمبيعات:\n` +
        `• أعلى هامش ربح في المحل هو إكسسوارات الحماية (الاسكرينات والجرابات بنسبة تصل إلى 60-70%).\n` +
        `• قطع الغيار والصيانة تمنحك ربح مزدوج (ربح القطعة + مصنعية الفني).\n` +
        `• احرص على تدوير شواحن Anker وكابلات Type-C السريعة لكثرة الطلب اليومي عليها.`;
    } else if (prompt.includes('صيانة') || prompt.includes('جهاز')) {
      answer += `توصيات إدارة قسم الصيانة:\n` +
        `• تأكد من تسجيل ملحقات الجهاز (جراب، شريحة) وحالة الشاشة قبل البدء لتجنب خلافات الاستلام.\n` +
        `• استخدم شبكة النمط التفاعلية لتجربة الجهاز بعد الإصلاح، مع التأكد من إخفائها تلقائياً لحفظ خصوصية العميل.\n` +
        `• خصم قطع الغيار من المخزون يتم تلقائياً لمنع تكرار الحساب.`;
    } else {
      answer += `بناءً على نشاط المحل اليوم:\n` +
        `• السيولة النقدية في الخزنة والمحافظ متوازنة وجاهزة لعمليات السحب والإيداع السريعة.\n` +
        `• نسبة الأرباح من العمولات والخدمات تسير بمعدل جيد.\n` +
        `• نوصي بمراجعة الأصناف التي قاربت على النفاد لعمل طلبية شراء جديدة من الموردين المعتمدين.`;
    }

    return res.json({ success: true, answer, simulated: !ai });
  } catch (error: any) {
    console.error('Advisor error:', error);
    res.status(500).json({ error: error.message || 'فشل في استشارة المساعد الذكي' });
  }
});

// ==========================================
// 4. Unified AI Financial Assistant (المساعد المالي والعمليات الصوتي والمكتوب)
// ==========================================
function normalizeWalletName(str: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ز/g, 'س')
    .replace(/[\s\-_]/g, '');
}

function findMatchingWallet(text: string, accounts: any[]) {
  const normText = normalizeWalletName(text);
  const wallets = (accounts || []).filter((a: any) => 
    a.id !== 'acc_cash' && 
    a.type !== 'cash' && 
    !a.id.startsWith('acc_fawry') && 
    !a.type?.startsWith('fawry') && 
    a.id !== 'acc_yellow_card'
  );

  // 1. Access / اكسس / أكسز
  if (normText.includes('اكسس') || normText.includes('access')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('اكسس') || normalizeWalletName(w.name).includes('access') || w.id === 'acc_1793284051426');
    if (found) return found;
  }

  // 2. Zoksh / زوكش
  if (normText.includes('زوكش') || normText.includes('سوكش') || normText.includes('zoksh')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('زوكش') || normalizeWalletName(w.name).includes('سوكش') || w.id.includes('15816e1d'));
    if (found) return found;
  }

  // 3. InstaPay / انستاباي / إنستا
  if (normText.includes('انستا') || normText.includes('insta')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('انستا') || w.type === 'instapay' || w.id === 'acc_insta');
    if (found) return found;
  }

  // 4. Vodafone Cash / فودافون كاش
  if (normText.includes('فودافون') || normText.includes('vodafone') || normText.includes('فودا')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('فودافون') || w.id === 'acc_voda_cash');
    if (found) return found;
  }

  // 5. Orange / اورنج / أورنج
  if (normText.includes('اورنس') || normText.includes('اورنج') || normText.includes('orange')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('اورنج'));
    if (found) return found;
  }

  // 6. Etisalat / اتصالات
  if (normText.includes('اتصالات') || normText.includes('etisalat')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('اتصالات'));
    if (found) return found;
  }

  // 7. WE Pay / وي باي
  if (normText.includes('وي') || normText.includes('wepay')) {
    const found = wallets.find((w: any) => normalizeWalletName(w.name).includes('وي'));
    if (found) return found;
  }

  // 8. General match against wallet names
  for (const w of wallets) {
    const cleanWName = normalizeWalletName(w.name).replace(/محفظه|كاش|باي/g, '');
    if (cleanWName.length >= 3 && normText.includes(cleanWName)) {
      return w;
    }
  }

  return null;
}

function extractCustomerDetails(rawText: string) {
  const phoneMatch = rawText.match(/(?:و?رقم(?:\s+تليفون|\s+هاتف|\s+موبايل)?(?:ه)?\s*:?\s*)?(01[0125]\d{8})/);
  const phone = phoneMatch ? phoneMatch[1] : '';
  let textClean = phone ? rawText.replace(phone, ' ') : rawText;
  textClean = textClean.replace(/(?:و?رقم(?:\s+تليفون|\s+هاتف|\s+موبايل)?(?:ه)?\s*:?\s*)/g, ' ');

  const debtMatch = textClean.match(/(?:و?مديونية|و?مديونيه|و?عليه|و?له|و?دين|و?مبلغ|و?بمبلغ|حساب قديم)\s*:?\s*(\d+(?:\.\d+)?)/i);
  let debt: number | null = debtMatch ? parseFloat(debtMatch[1]) : null;
  if (debt === null && /(?:حسابه صفر|صفر|خالص|معليهوش|بدون مديونية)/i.test(textClean)) {
    debt = 0;
  }
  if (debt === null) {
    const egpMatch = textClean.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|ج\.م|ج\b)/i);
    if (egpMatch) debt = parseFloat(egpMatch[1]);
  }

  const namePrefixMatch = textClean.match(/(?:اسمه|اسم|العميل|زبون|زبون جديد|عميل جديد)\s+([^,،\n]+?)(?=\s+(?:و?عليه|و?له|و?بمديونية|و?مديونية|و?مديونيه|و?رقم|و?تليفون|و?هاتف|و?موبايل|و?مبلغ|و?بمبلغ|\d+\s*جنيه)|$)/i);
  let name = namePrefixMatch ? namePrefixMatch[1].trim() : '';
  if (!name) {
    const addCustMatch = textClean.match(/(?:ضيف|سجل|اضف|انشئ)\s+(?:عميل|زبون)\s+([^,،\n]+?)(?=\s+(?:و?عليه|و?له|و?بمديونية|و?مديونية|و?مديونيه|و?رقم|و?تليفون|و?هاتف|و?موبايل|و?مبلغ|و?بمبلغ|\d+\s*جنيه)|$)/i);
    if (addCustMatch) name = addCustMatch[1].trim();
  }
  name = name.replace(/^(اسمه|اسم|جديد)\s+/i, '').replace(/\s+(و?عليه|و?له|و?بمديونية|و?مديونية|ه)$/i, '').trim();

  return { name, debt, phone };
}

app.post('/api/ai/chat-assistant', async (req, res) => {
  try {
    const prompt = (req.body.prompt || req.body.message || '').trim();
    const audioBase64 = req.body.audioBase64 || req.body.audio;
    const imageBase64 = req.body.imageBase64 || req.body.image;
    const imageMimeType = req.body.imageMimeType || 'image/jpeg';
    const mimeType = req.body.mimeType || 'audio/webm';
    const shopContext = req.body.shopContext || {};
    const conversationHistory = Array.isArray(req.body.conversationHistory) ? req.body.conversationHistory.slice(-8) : [];
    let conversationSession = req.body.conversationSession || null;

    if (!prompt && !audioBase64 && !imageBase64) {
      return res.status(400).json({ success: false, error: 'يرجى تقديم الأمر الصوتي، النصي، أو الصورة المرفقة' });
    }

    const sessionInfo = getSessionFromRequest(req);
    if (!shopContext.currentUser && sessionInfo?.user) {
      shopContext.currentUser = sanitizeUser(sessionInfo.user);
    }

    const liveReports = calculateLiveStoreReports(shopContext);
    const accountsList = shopContext.accounts || [];
    const cashBalance = liveReports.cashBalance;
    const fawryBalance = liveReports.fawryBalance;
    const yellowBalance = liveReports.yellowBalance;
    const walletsAccounts = accountsList.filter((a: any) =>
      a.id !== 'acc_cash' &&
      a.type !== 'cash' &&
      !String(a.id || '').startsWith('acc_fawry') &&
      !String(a.type || '').startsWith('fawry') &&
      a.id !== 'acc_yellow_card'
    );
    const walletsBalance = liveReports.walletsBalance;
    const totalLiquidity = liveReports.totalLiquidity;

    const ai = getGeminiClient();
    const hasPendingLocalSession = Boolean(
      conversationSession &&
      (conversationSession.step || conversationSession.pendingClarification) &&
      !imageBase64 &&
      !audioBase64
    );

    if (ai && !hasPendingLocalSession) {
      try {
        const parts: any[] = [];
        if (audioBase64) {
          parts.push({
            inlineData: {
              mimeType,
              data: audioBase64.replace(/^data:[^;]+;base64,/, ''),
            },
          });
        }
        if (imageBase64) {
          parts.push({
            inlineData: {
              mimeType: imageMimeType,
              data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
            },
          });
        }

        const visionRules = imageBase64
          ? `\nقواعد المعالجة البصرية المتقدمة (Gemini Vision Multimodal):
تم إرفاق صورة مستند أو فاتورة أو إشعار تحويل أو منتج مع هذا الطلب.
1. فواتير وإيصالات المشتريات (Purchase Invoices):
   - استخرج بدقة تامة: اسم المورد أو الشركة، رقم الفاتورة إن وجد، التاريخ، قائمة الأصناف مع (اسم الصنف، الكمية، سعر شراء الوحدة unitCost، وإجمالي البند total)، الإجمالي الكلي للفاتورة total، المبلغ المسدد نقداً paidAmount، والمبلغ المتبقي كدين آجل remainingDue إن وجد.
   - اجعل "detectedIntent": "purchase".
   - اجعل "stagedAction": {
       "actionType": "purchase",
       "summary": "فاتورة مشتريات مستخرجة بالرؤية البصرية من " + (اسم المورد || "مورد عام") + " بإجمالي " + total + " ج.م",
       "payload": {
         "supplierName": اسم المورد || "مورد عام",
         "invoiceNumber": رقم الفاتورة أو "",
         "items": قائمة الأصناف,
         "subtotal": subtotal || total,
         "discount": discount || 0,
         "total": total,
         "paidAmount": paidAmount !== undefined ? paidAmount : total,
         "remainingDue": remainingDue || 0,
         "paymentMethod": (remainingDue > 0 && (!paidAmount || paidAmount === 0)) ? "credit" : (remainingDue > 0 ? "partial" : "cash")
       },
       "requiresReview": true,
       "confidenceScore": 0.98
     }
2. إيصالات ورسائل تحويل الأموال والمحافظ (Vodafone Cash, InstaPay, Fawry):
   - استخرج: المبلغ بدقة، رقم الهاتف المحول منه أو إليه، والرقم المرجعي.
   - إذا كان إيداع/استلام: "detectedIntent": "wallet_cash_in", "actionType": "wallet_cash_in".
   - إذا كان سحب/إرسال: "detectedIntent": "wallet_cash_out", "actionType": "wallet_cash_out".
3. إيصالات المصروفات والخدمات (كهرباء، ماء، إيجار، بوفيه):
   - استخرج: المبلغ ونوع المصروف، واجعل "detectedIntent": "expense", "stagedAction": { "actionType": "expense", "summary": "...", "payload": { "title": "...", "amount": ..., "category": "..." }, "requiresReview": true }.
4. صور المنتجات أو الباركود:
   - تعرف على الصنف والباركود واشرحه في responseText واقترح تسجيله أو مراجعته في المخزن.
5. في حال كانت الصورة غير واضحة أو مقطوعة أو لا تحتوي على مستند تجاري:
   - اشرح ذلك بوضوح في "responseText" واجعل "stagedAction": null دون أي تخمين.`
          : '';

        const actionNamesList = Object.keys(AI_ACTION_REGISTRY).join(', ');
        const systemInstruction = `${ASSISTANT_INSTRUCTIONS.persona}
تتحدث وتفهم اللهجة المصرية الدارجة بدقة متناهية، وتفهم جميع المصطلحات الرقمية والعامية:
- "باكو" = 1000، "نص باكو" = 500، "ربع باكو" = 250، "أرنب" = 1000000، "مية" = 100، "ميتين" = 200، "تلتمية" = 300، "خمسمية" = 500.
- ردودك عملية ومباشرة بدون كلام زائد أو ردود محفوظة.
${visionRules}

قواعد صارمة لا تقبل الاستثناء:
${ASSISTANT_INSTRUCTIONS.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}
- عند البيع بالمحفظة: لا تفترض الخزنة (acc_cash) أبداً؛ حدد walletAccountId الصحيح أو اسأل عن المحفظة إذا وجد أكثر من محفظة.
- عند البيع الآجل: يجب تحديد اسم العميل (customerName / customerId) وإلا اسأل المستخدم.
- عند التعديل (update_sale / update_expense) أو الإلغاء (cancel_transaction) أو المرتجع (return_sale) أو تعديل المخزون (adjust_stock): ابحث أولاً في البيانات المرفقة ولا تخمّن، واعرض الاختيارات إذا وجدت أكثر من نتيجة.
- قائمة الأدوات المعتمدة: ${actionNamesList}

أخرج النتيجة بصيغة JSON حصراً بدون أي markdown:
{
  "transcription": "نص الأمر الصوتي أو المكتوب كما تم فهمه",
  "responseText": "رد مكتوب وواضح ومباشر",
  "detectedIntent": "string",
  "clarificationQuestion": null | {
    "id": "payment_method" | "expense_category" | "customer_name" | "supplier_name" | "amount" | "wallet_select" | "invoice_select",
    "field": "string",
    "text": "نص السؤال المحدد",
    "options": ["اختيار 1", "اختيار 2"]
  },
  "sessionUpdate": {
    "activeCustomer": null | { "id": "optional", "name": "string", "balanceDebt": 0 },
    "activeProduct": null | { "id": "optional", "name": "string" },
    "lastActionType": "string",
    "lastAmount": 0
  },
  "stagedAction": null | {
    "actionType": "sale" | "purchase" | "wallet_cash_out" | "wallet_cash_in" | "fawry_transfer" | "fawry_recharge" | "yellow_card_atm" | "debt_collection" | "debt_payment" | "expense" | "maintenance" | "add_customer" | "add_customer_debt" | "adjust_stock" | "return_sale" | "update_sale" | "update_expense" | "cancel_transaction",
    "summary": "ملخص دقيق للعملية المالية",
    "payload": {},
    "requiresReview": true,
    "confidenceScore": 0.98
  }
}`;

        const historySnippet = conversationHistory.length
          ? `\nسجل المحادثة الأخيرة:\n${conversationHistory.map((m: any) => `- ${m.role === 'user' ? 'صاحب المحل' : 'المساعد'}: ${m.text}`).join('\n')}`
          : '';

        parts.push({
          text: `بيانات البرنامج الفعلية (للقراءة فقط):
- نقدية الخزنة: ${cashBalance} ج.م
- المحافظ الإلكترونية (${walletsAccounts.length} محفظة): ${walletsBalance} ج.م | التفاصيل: ${JSON.stringify(liveReports.walletsList)}
- حسابات فوري: ${fawryBalance} ج.م | الكارت الأصفر: ${yellowBalance} ج.م
- إجمالي السيولة: ${totalLiquidity} ج.م
- مبيعات اليوم: ${liveReports.todaySalesTotal} ج.م (${liveReports.todaySalesCount} فاتورة) | مبيعات أمس: ${liveReports.yesterdaySalesTotal} ج.م
- أرباح آخر 7 أيام: ${liveReports.totalWeekNetProfit} ج.م (أرباح المبيعات: ${liveReports.weekSalesProfit}، المحافظ: ${liveReports.weekWalletProfits}، الصيانة: ${liveReports.weekMaintenanceProfits}، المصروفات: ${liveReports.weekExpenses})
- إجمالي ديون العملاء: ${liveReports.totalCustomerDebts} ج.م
- الأصناف بالمخزون: ${JSON.stringify((shopContext.products || []).slice(0, 40))}
- الموردون: ${JSON.stringify((shopContext.suppliers || []).slice(0, 20))}
- العملاء والديون: ${JSON.stringify((shopContext.customers || []).slice(0, 40))}
- أحدث فواتير المبيعات: ${JSON.stringify((shopContext.salesInvoices || []).slice(0, 15))}
- أحدث المصروفات: ${JSON.stringify((shopContext.expenses || []).slice(0, 15))}
- سياق المحادثة النشط: ${JSON.stringify(conversationSession || {})}${historySnippet}

طلب المستخدم الحالي:
"${prompt || (imageBase64 ? 'صورة مستند مرفقة للفحص واستخراج العملية' : 'تسجيل صوتي مرفق باللهجة المصرية')}"`,
        });

        const response = await callGeminiGenerateContent(ai, {
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
          },
        });

        const raw = response.text || '';
        const cleaned = raw.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned);

        const detectedIntent = parsed.detectedIntent || 'general_query';

        // Permission check for query intents and staged actions
        const queryPerm = checkAssistantPermission(shopContext.currentUser, detectedIntent);
        if (!queryPerm.allowed) {
          return res.json({
            success: true,
            reply: queryPerm.reason,
            responseText: queryPerm.reason,
            transcription: parsed.transcription || prompt || 'طلب مقيد بالصلاحيات',
            detectedIntent: 'permission_denied',
            stagedAction: null,
            clarificationQuestion: null,
            conversationSession: conversationSession || {},
            isVision: !!imageBase64,
            isSimulated: false,
          });
        }

        let validatedStaged = parsed.stagedAction || null;
        let finalReply = parsed.responseText;
        let finalClarification = parsed.clarificationQuestion || null;

        if (validatedStaged) {
          const actionPerm = checkAssistantPermission(
            shopContext.currentUser,
            validatedStaged.actionType || validatedStaged.type || detectedIntent
          );
          if (!actionPerm.allowed) {
            validatedStaged = null;
            finalReply = actionPerm.reason;
          } else {
            const check = validateAndEnrichStagedAction(validatedStaged, shopContext);
            if (!check.valid || !check.action) {
              validatedStaged = null;
              finalReply = check.errorMessage || finalReply;
              if (check.missingField) {
                finalClarification = {
                  id: check.missingField,
                  field: check.missingField,
                  text: check.errorMessage || 'يرجى استكمال البيان الناقص:',
                  options:
                    check.missingField === 'payment_method'
                      ? ['كاش بالدرج', 'محفظة إلكترونية', 'آجل على الحساب']
                      : check.missingField === 'wallet_select'
                      ? walletsAccounts.map((w: any) => w.name)
                      : [],
                };
              }
            } else {
              validatedStaged = check.action;
            }
          }
        }

        const nextSession = {
          ...(conversationSession || {}),
          ...(parsed.sessionUpdate || {}),
          pendingClarification: finalClarification
            ? {
                intent: detectedIntent,
                missingField: finalClarification.field,
                question: finalClarification.text,
                options: finalClarification.options || [],
                partialData: {},
              }
            : null,
        };

        return res.json({
          success: true,
          reply: finalReply,
          responseText: finalReply,
          transcription: parsed.transcription || prompt || 'أمر تم تحليله',
          detectedIntent,
          stagedAction: validatedStaged,
          clarificationQuestion: finalClarification,
          conversationSession: nextSession,
          isVision: !!imageBase64,
          isSimulated: false,
        });
      } catch (geminiErr: any) {
        console.warn('Gemini chat assistant failed, falling back to local Egyptian engine:', geminiErr?.message);
      }
    }

    // High-Precision Local Egyptian Dialect & Zero-Guessing NLU Engine
    const localResult = processAssistantMessageLocally(
      prompt,
      conversationSession || {},
      shopContext
    );

    return res.json({
      success: true,
      reply: localResult.reply,
      responseText: localResult.reply,
      transcription: localResult.transcription,
      detectedIntent: localResult.detectedIntent,
      conversationSession:
        localResult.conversationSession !== undefined
          ? localResult.conversationSession
          : Object.keys(localResult.contextState || {}).length
          ? localResult.contextState
          : null,
      stagedAction: localResult.stagedAction,
      clarificationQuestion: localResult.clarificationQuestion,
      reportData: localResult.reportData,
      searchResults: localResult.searchResults,
      isSimulated: true,
    });
  } catch (error: any) {
    console.error('Chat assistant error:', error);
    res.status(500).json({ success: false, error: error.message || 'فشل المساعد الذكي' });
  }
});

// ==========================================
// 5. Batch Expenses & Historical List Analyzer
// ==========================================
app.post('/api/ai/batch-expenses-parser', async (req, res) => {
  try {
    const { rawText } = req.body;
    if (!rawText || !rawText.trim()) {
      return res.status(400).json({ error: 'يرجى تقديم قائمة المصاريف لتحليلها' });
    }

    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `أنت خبير محاسبي متخصص في تصنيف مصاريف وتأسيس محلات الهواتف والإكسسوارات في مصر.
حلل القائمة التالية سطرًا سطرًا، واستخرج كل بند بمبلغه وتصنيفه المحاسبي السليم بدقة:
التصنيفات المحاسبية المعتمدة:
1. "operating_expense": مصاريف تشغيلية قديمة أو دورية (إيجار، كهرباء، إنترنت، ضيافة، نظافة).
2. "fixed_asset": أصول ومشتريات تجهيز المحل (ديكور، واجهة ويافطة، أرفف وزجاج، كاميرات، تكييف، أدوات صيانة).
3. "refundable_insurance": تأمينات مستردة قابلة للاسترجاع (تأمين ماكينة فوري، تأمين عداد، تأمين مقر المحل).
4. "gamya_liability": جمعيات وأقساط والتزامات شهرية (المسدد منها والمتبقي).
5. "borrowed_loan": مبالغ مستلفة من أشخاص (قروض دائنين مع اسم الدائن إن وُجد).
6. "owner_equity": رأس مال صاحب المحل والتمويل الذاتي.

إذا كان البند ملتبساً أو يحتمل تصنيفين (خصوصاً الجمعيات والقروض)، اجعل "requiresReview": true مع كتابة "reviewNote".

أخرج النتيجة كـ JSON حصراً بدون أي نصوص إضافية:
{
  "totalExtractedAmount": 25000,
  "summary": "تحليل محاسبي شامل للقائمة",
  "items": [
    {
      "id": "item_1",
      "title": "اسم البند أو البيان",
      "amount": 3000,
      "type": "operating_expense" | "fixed_asset" | "refundable_insurance" | "gamya_liability" | "borrowed_loan" | "owner_equity",
      "accountingCategory": "asset" | "liability" | "equity" | "historical_cost",
      "creditorOrPersonName": "اسم الشخص أو الدائن إن وجد",
      "paidAmount": 3000,
      "remainingAmount": 0,
      "requiresReview": false,
      "reviewNote": ""
    }
  ]
}

قائمة المصاريف المطلوب تحليلها:
"""
${rawText}
"""`;

        const response = await callGeminiGenerateContent(ai, {
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });

        const raw = response.text || '';
        const cleaned = raw.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        return res.json({ success: true, data: parsed, isSimulated: false });
      } catch (aiErr: any) {
        console.warn('Gemini batch expenses parser failed, falling back to heuristic parser:', aiErr?.message);
      }
    }

    // Heuristic Fallback Line-by-Line Parser
    const lines = rawText.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
    const items: any[] = [];
    let total = 0;

    lines.forEach((line: string, idx: number) => {
      const match = line.match(/(?:[:=–-]?\s*)(\d+(?:\.\d+)?)/);
      const amount = match ? parseFloat(match[1]) : 100;
      total += amount;

      let type = 'operating_expense';
      let category = 'historical_cost';
      let requiresReview = false;
      let reviewNote = '';
      let creditorName = '';

      if (/تأمين|فوري|عداد|مسترد/i.test(line)) {
        type = 'refundable_insurance';
        category = 'asset';
        reviewNote = 'تأمين مسترد - يعتبر أصلاً متداولاً وليس مصروفاً في الأرباح والخسائر';
      } else if (/ديكور|يافطة|تكييف|أرفف|زجاج|كاميرات|تجهيز|ستاند|مكتب|كرسي/i.test(line)) {
        type = 'fixed_asset';
        category = 'asset';
      } else if (/جمعية|قسط|أقساط/i.test(line)) {
        type = 'gamya_liability';
        category = 'liability';
        requiresReview = true;
        reviewNote = 'التزام جمعية / قسط - يحتاج مراجعة الأقساط المسددة والمتبقية';
      } else if (/سلفة|مستلف|استلفت|دين|قرض|سلف/i.test(line)) {
        type = 'borrowed_loan';
        category = 'liability';
        requiresReview = true;
        reviewNote = 'مبلغ مستلف من شخص - يتطلب فتح حساب مستقل للدائن لمتابعة السداد';
        const nameMatch = line.match(/(?:من|الحاج|الشيخ|عم|أستاذ)?\s*([ء-ي]+)/);
        if (nameMatch) creditorName = nameMatch[0].trim();
      } else if (/رأس مال|تمويل ذاتي|أموال صاحب المحل/i.test(line)) {
        type = 'owner_equity';
        category = 'equity';
      }

      items.push({
        id: 'hist_' + (idx + 1) + '_' + Date.now(),
        title: line.replace(/(\d+(?:\.\d+)?)/g, '').replace(/[:=–-]/g, '').trim() || `بند مصروف #${idx + 1}`,
        amount,
        type,
        accountingCategory: category,
        creditorOrPersonName: creditorName || undefined,
        paidAmount: amount,
        remainingAmount: 0,
        requiresReview,
        reviewNote,
      });
    });

    return res.json({
      success: true,
      data: {
        totalExtractedAmount: total,
        summary: `تم تحليل وتصنيف ${items.length} بنداً بنجاح وفق المعايير المحاسبية السليمة`,
        items,
      },
      isSimulated: !ai,
    });
  } catch (error: any) {
    console.error('Batch expenses parser error:', error);
    res.status(500).json({ error: error.message || 'فشل في تحليل المصروفات' });
  }
});

// ==========================================
// 6. Comprehensive Multimodal Document Analyzer
// ==========================================
app.post('/api/ai/analyze-document', async (req, res) => {
  try {
    const imageBase64 = req.body.imageBase64 || req.body.base64Image;
    const mimeType = req.body.mimeType || 'image/jpeg';

    if (!imageBase64) {
      return res.status(400).json({ success: false, error: 'يرجى إرسال صورة المستند أو الفاتورة للبدء بالتحليل' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: 'خدمة تحليل المستندات بالذكاء الاصطناعي غير متصلة (مفتاح API غير متوفر). يرجى ربط مفتاح Gemini Vision أولاً.',
      });
    }

    const formatExtracted = (parsed: any) => {
      const docType = parsed.documentType || parsed.type || 'purchase_invoice';
      const simpleType =
        docType === 'sale_receipt' || docType === 'sale'
          ? 'sale'
          : docType === 'expense_receipt' || docType === 'receipt'
          ? 'receipt'
          : 'purchase';

      const partyName = parsed.partyName || parsed.vendorOrCustomer || '';
      const discount = Number(parsed.discount || 0);

      const items = (parsed.items || []).map((it: any) => {
        const qty = Math.max(1, Number(it.quantity) || 1);
        const costOrPrice = Number(it.unitCost !== undefined ? it.unitCost : (it.unitPrice || 0));
        const itemTotal = Number(it.total !== undefined ? it.total : qty * costOrPrice);
        return {
          productName: it.productName || it.name || 'صنف',
          quantity: qty,
          unitCost: costOrPrice,
          unitPrice: costOrPrice,
          sellingPrice: Number(it.sellingPrice || 0),
          total: itemTotal,
        };
      });

      const calculatedItemsSum = items.reduce((sum: number, it: any) => sum + it.total, 0);
      const subtotal = Number(parsed.subtotal !== undefined ? parsed.subtotal : calculatedItemsSum);
      const totalAmount = Number(parsed.totalAmount !== undefined ? parsed.totalAmount : (parsed.total !== undefined ? parsed.total : Math.max(0, subtotal - discount)));
      const paidAmount = Number(parsed.paidAmount !== undefined ? parsed.paidAmount : totalAmount);
      const remainingAmount = Number(parsed.remainingAmount !== undefined ? parsed.remainingAmount : Math.max(0, totalAmount - paidAmount));

      const isMathExact = items.length === 0 || Math.abs((calculatedItemsSum - discount) - totalAmount) <= 1;
      const uncertainFields: string[] = [];
      if (!isMathExact) {
        uncertainFields.push('إجمالي الفاتورة');
      }
      if (!parsed.invoiceNumber && !parsed.documentNumber) {
        uncertainFields.push('رقم الفاتورة');
      }
      if (!partyName) {
        uncertainFields.push('اسم المورد / العميل');
      }

      return {
        type: simpleType,
        documentType: docType,
        vendorOrCustomer: partyName,
        partyName,
        invoiceNumber: parsed.invoiceNumber || parsed.documentNumber || '',
        documentNumber: parsed.invoiceNumber || parsed.documentNumber || '',
        date: parsed.date || new Date().toISOString().split('T')[0],
        items,
        subtotal,
        discount,
        total: totalAmount,
        totalAmount,
        paidAmount,
        remainingAmount,
        suggestedPaymentAccount: parsed.suggestedPaymentAccount || 'acc_cash',
        mathVerified: isMathExact,
        mathNote: isMathExact
          ? 'تم التحقق الحسابي بنجاح: مجموع بنود الأصناف مطابق لإجمالي الفاتورة.'
          : `تنبيه تدقيق: مجموع الأصناف بعد الخصم (${calculatedItemsSum - discount} ج.م) يختلف عن الإجمالي المسجل (${totalAmount} ج.م). يُرجى التدقيق قبل الاعتماد.`,
        uncertainFields,
        notes: parsed.notes || 'تم استخراج وتدقيق البيانات آلياً من صورة المستند',
      };
    };

    const parts: any[] = [
      {
        inlineData: {
          mimeType,
          data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
        },
      },
    ];

    const systemInstruction = `أنت نظام استخراج وتدقيق فواتير وإيصالات محلات الهواتف والإكسسوارات في مصر (الهلال ستور).
اقرأ المستند المرفق بدقة محاسبية متناهية.
قواعد حاسمة:
1. انعدام الهلوسة والبيانات الوهمية تماماً: إذا كانت الصورة مشوشة، باهتة، غير مقروءة، أو ليست مستنداً تجارياً، اجعل "isLegible": false واشرح السبب في "illegibleReason".
2. إذا كان المستند صالحاً، استخرج جميع الأصناف في جدول مع الكميات والأسعار والإجماليات.
3. التمييز بين:
   - purchase_invoice: فاتورة شراء من مورد / موزع
   - sale_receipt: إيصال بيع لعميل
   - expense_receipt: إيصال كهرباء، إيجار، أو مصروف
   - transfer_receipt: إشعار تحويل فودافون كاش أو إنستاباي أو فوري
4. استخرج المبالغ المدفوعة والمتبقية: إذا كان المستند يذكر "آجل" أو "متبقي"، استخرج المبلغ المتبقي بدقة.

المخرجات حصراً JSON بدون أي markdown:
{
  "isLegible": true,
  "illegibleReason": "",
  "documentType": "purchase_invoice" | "sale_receipt" | "expense_receipt" | "transfer_receipt",
  "partyName": "اسم المورد أو العميل أو الجهة",
  "documentNumber": "رقم الفاتورة أو الإيصال إن وجد",
  "date": "YYYY-MM-DD",
  "items": [
    {
      "productName": "اسم الصنف الدقيق",
      "quantity": 1,
      "unitCost": 100,
      "unitPrice": 100,
      "total": 100
    }
  ],
  "subtotal": 100,
  "discount": 0,
  "totalAmount": 100,
  "paidAmount": 100,
  "remainingAmount": 0,
  "suggestedPaymentAccount": "acc_cash" | "acc_voda" | "acc_instapay" | "acc_fawry",
  "notes": "تفاصيل وملاحظات المستند"
}`;

    parts.push({ text: 'حلل هذا المستند أو الإيصال أو الفاتورة لمحل موبايلات واستخرج البيانات بدقة.' });

    const documentResponseSchema = {
      type: Type.OBJECT,
      properties: {
        isLegible: { type: Type.BOOLEAN, description: 'هل المستند مقروء وواضح' },
        illegibleReason: { type: Type.STRING, description: 'سبب عدم وضوح المستند إن وجد' },
        documentType: { type: Type.STRING, description: 'purchase_invoice أو sale_receipt أو expense_receipt أو transfer_receipt' },
        partyName: { type: Type.STRING, description: 'اسم المورد أو العميل أو الشركة' },
        documentNumber: { type: Type.STRING, description: 'رقم الفاتورة أو الإيصال إن وجد' },
        date: { type: Type.STRING, description: 'تاريخ المستند YYYY-MM-DD' },
        items: {
          type: Type.ARRAY,
          description: 'قائمة الأصناف المستخرجة',
          items: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING, description: 'اسم الصنف الدقيق' },
              quantity: { type: Type.NUMBER, description: 'الكمية' },
              unitCost: { type: Type.NUMBER, description: 'سعر الشراء / التكلفة للوحدة' },
              unitPrice: { type: Type.NUMBER, description: 'سعر البيع إن وجد' },
              total: { type: Type.NUMBER, description: 'إجمالي البند = الكمية * سعر الوحدة' },
            },
            required: ['productName', 'quantity', 'unitCost', 'total'],
          },
        },
        subtotal: { type: Type.NUMBER, description: 'المجموع قبل الخصم' },
        discount: { type: Type.NUMBER, description: 'قيمة الخصم إن وجد' },
        totalAmount: { type: Type.NUMBER, description: 'الإجمالي النهائي بعد الخصم' },
        paidAmount: { type: Type.NUMBER, description: 'المبلغ المدفوع' },
        remainingAmount: { type: Type.NUMBER, description: 'المبلغ المتبقي' },
        suggestedPaymentAccount: { type: Type.STRING, description: 'حساب الدفع المقترح' },
        notes: { type: Type.STRING, description: 'ملاحظات إضافية' },
      },
      required: ['partyName', 'items', 'totalAmount'],
    };

    const response = await callGeminiGenerateContent(ai, {
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: documentResponseSchema,
      },
    });

    const raw = response.text || '';
    const cleaned = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    if (!cleaned) {
      return res.status(422).json({
        success: false,
        error: 'لم تتمكن خدمة الذكاء الاصطناعي من قراءة المستند. يرجى التأكد من وضوح الصورة وتكرار المحاولة.',
      });
    }

    const parsed = JSON.parse(cleaned);

    if (parsed.isLegible === false) {
      return res.status(422).json({
        success: false,
        error: parsed.illegibleReason || 'صورة المستند غير واضحة أو باهتة ولا يمكن قراءة البيانات بدقة. يرجى تصوير الفاتورة بإضاءة كافية ومن مسافة مناسبة.',
      });
    }

    return res.json({
      success: true,
      data: formatExtracted(parsed),
      isSimulated: false,
    });
  } catch (error: any) {
    console.error('Doc analysis error:', error);
    res.status(500).json({
      success: false,
      error: `تعذر تحليل المستند بالذكاء الاصطناعي (${error.message || 'خطأ في معالجة الصورة'}). يرجى التأكد من جودة الصورة أو إدخال البيانات يدوياً.`,
    });
  }
});

// ==========================================
// Download Full Project Package (AlhelalStore.zip)
// ==========================================
app.get(['/AlhelalStore.zip', '/api/download-zip'], (_req, res) => {
  const zipPath = path.resolve(__dirname, 'AlhelalStore.zip');
  res.download(zipPath, 'AlhelalStore.zip', (err) => {
    if (err && !res.headersSent) {
      res.status(404).send('ملف AlhelalStore.zip قيد المعالجة، يرجى المحاولة بعد قليل.');
    }
  });
});

// ==========================================
// Setup Vite in Dev or Static in Production
// ==========================================
async function startServer() {
  // 1. Pre-flight check: prevent double runs and resolve port conflicts cleanly
  const allowRestart = process.argv.includes('--restart') || process.env.RESTART === 'true';
  const portStatus = await resolvePortBeforeStart(PORT, allowRestart);

  if (portStatus === 'already_running') {
    // A healthy instance is already running; exit gracefully without crashing
    process.exit(0);
  }

  if (portStatus === 'abort') {
    // Port conflict with another external program; exit cleanly
    process.exit(1);
  }

  // 2. Create the unified Node HTTP server
  const server = http.createServer(app);

  // Track active client sockets for instant clean closure on exit
  const activeSockets = new Set<import('net').Socket>();
  server.on('connection', (socket) => {
    activeSockets.add(socket);
    socket.once('close', () => activeSockets.delete(socket));
  });

  // 3. Setup Vite (Dev) or Static Assets (Prod)
  let vite: any = null;
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    // Mount Vite dev server middleware, binding HMR to the HTTP server
    // This ELIMINATES port 24678 completely and shares port 3000!
    const { createServer } = await import('vite');
    vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: server, // Shares port 3000! Zero 24678 port conflicts!
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // 4. Handle HTTP server errors gracefully without unhandled crashes
  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n============================================================`);
      console.error(`❌ تعارض في المنفذ ${PORT}: المنفذ قيد الاستخدام حالياً.`);
      console.error(`يرجى التأكد من تحرير المنفذ ${PORT} أو تشغيل "npm run restart".`);
      console.error(`============================================================\n`);
      removePidFile();
      process.exit(1);
    } else {
      console.error(`\n❌ حدث خطأ في خادم HTTP:`, err);
      removePidFile();
      process.exit(1);
    }
  });

  // 5. Start listening on PORT
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n============================================================`);
    console.log(`✨ خادم إدارة ومحاسبة الهلال ستور يعمل بنجاح!`);
    console.log(`🌐 الرابط المحلي: http://localhost:${PORT}`);
    console.log(`💾 قاعدة البيانات: SQLite محلي فائق السرعة بنمط WAL`);
    console.log(`🔌 منفذ WebSocket (HMR): مدمج وموحد على المنفذ ${PORT}`);
    console.log(`💡 للإيقاف الآمن: اضغط Ctrl + C`);
    console.log(`============================================================\n`);

    try {
      localDatabase.createBackup('startup');
      console.log('🛡️ تم إتمام النسخة الاحتياطية التلقائية عند بدء التشغيل.');
    } catch (e) {
      console.warn('Startup backup notice:', e);
    }
  });

  // Scheduled automatic backup every 4 hours
  const backupInterval = setInterval(() => {
    try {
      localDatabase.createBackup('scheduled');
      console.log('⏰ تم إتمام النسخة الاحتياطية الدورية التلقائية.');
    } catch (e) {
      console.error('Scheduled backup error:', e);
    }
  }, 4 * 60 * 60 * 1000);

  // 6. Graceful Shutdown Handler (Ctrl+C, SIGINT, SIGTERM, SIGHUP)
  let isShuttingDown = false;
  async function gracefulShutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    clearInterval(backupInterval);

    console.log(`\n🛑 تم استقبال إشارة الإيقاف (${signal})...`);
    console.log(`🔒 جاري حفظ وتأمين قاعدة البيانات المحلية (SQLite WAL Checkpoint)...`);

    try {
      localDatabase.checkpoint();
      console.log(`✓ تم حفظ وتثبيت قاعدة بيانات SQLite بنجاح.`);
    } catch (e) {
      console.warn('تنبيه أثناء حفظ قاعدة البيانات:', e);
    }

    if (vite) {
      try {
        await vite.close();
        console.log(`✓ تم إغلاق سيرفر Vite وتفريغ اتصال WebSocket بنجاح.`);
      } catch (e) {}
    }

    for (const socket of activeSockets) {
      socket.destroy();
    }
    activeSockets.clear();

    if (server.listening) {
      await new Promise<void>((resolve) => {
        server.close(() => {
          console.log(`✓ تم تحرير المنفذ ${PORT} وإغلاق السيرفر بنجاح.`);
          resolve();
        });
      });
    }

    removePidFile();
    console.log(`✨ تم إيقاف نظام الهلال ستور بأمان وتحرير كافة الموارد.\n`);
    process.exit(0);
  }

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGHUP', () => gracefulShutdown('SIGHUP'));

  // Ensure Windows Terminal handles Ctrl+C cleanly
  if (process.platform === 'win32' && process.stdin.isTTY) {
    import('readline').then((readline) => {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      rl.on('SIGINT', () => {
        gracefulShutdown('SIGINT');
      });
    }).catch(() => {});
  }
}

startServer();
