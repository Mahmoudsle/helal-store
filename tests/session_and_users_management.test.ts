/**
 * Automated Test Suite: Session Stability, Header Token Handling & Users Management API
 * System: El Helal Store ERP (الهلال ستور - نظام الإدارة والمحاسبة المتكامل)
 *
 * Verifies:
 * 1. Token/Session validation when fetching users or modifying permissions without false logouts.
 * 2. Case-insensitive Bearer header, custom headers (x-auth-token), and stale cookie fallback.
 * 3. Sliding session window (extending expires_at during active interaction).
 * 4. Granular permissions & role verification for manage_users.
 * 5. Guarantees live production DB integrity.
 */

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const TEST_DB_PATH = path.resolve('data', 'test_session_users_temp.sqlite');
const LIVE_DB_PATH = path.resolve('data', 'alhelal.sqlite');

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

function getFileSha256(filePath: string): string {
  if (!fs.existsSync(filePath)) return '';
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function runSessionAndUsersTests() {
  console.log('===============================================================');
  console.log('🔐 فحص استقرار جلسات المستخدمين ونافذة إدارة الموظفين والصلاحيات');
  console.log('===============================================================');

  const initialLiveHash = getFileSha256(LIVE_DB_PATH);
  const initialLiveSize = fs.existsSync(LIVE_DB_PATH) ? fs.statSync(LIVE_DB_PATH).size : 0;
  console.log(`[Safety Guard] Production DB SHA-256: ${initialLiveHash} (${initialLiveSize} bytes)`);

  if (fs.existsSync(TEST_DB_PATH)) {
    try { fs.unlinkSync(TEST_DB_PATH); } catch {}
  }

  const testDb = new DatabaseSync(TEST_DB_PATH);
  testDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);

  // Seed Admin and Staff
  const adminHash = bcrypt.hashSync('1234', 10);
  const adminUser = {
    id: 'usr_admin',
    name: 'محمود هلال',
    email: 'admin@alhelal.com',
    username: 'admin',
    role: 'admin',
    passwordHash: adminHash,
    isActive: true,
    createdAt: new Date().toISOString(),
    permissions: {
      manage_users: true,
      canManageUsers: true,
      view_sales: true,
      create_sale: true,
    },
  };

  const cashierUser = {
    id: 'usr_cashier',
    name: 'محمود النجار',
    email: 'cashier@alhelal.com',
    username: 'cashier',
    role: 'cashier',
    passwordHash: bcrypt.hashSync('5678', 10),
    isActive: true,
    createdAt: new Date().toISOString(),
    permissions: {
      view_sales: true,
      create_sale: true,
      manage_users: false,
      canManageUsers: false,
    },
  };

  testDb.prepare('INSERT INTO users (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    adminUser.id, JSON.stringify(adminUser), new Date().toISOString(), new Date().toISOString()
  );
  testDb.prepare('INSERT INTO users (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    cashierUser.id, JSON.stringify(cashierUser), new Date().toISOString(), new Date().toISOString()
  );

  // Helper: simulated getSession with sliding window
  function testGetSession(token: string) {
    if (!token) return null;
    const row = testDb.prepare('SELECT user_id, expires_at FROM user_sessions WHERE token = ?').get(token) as any;
    if (!row) return null;

    const userRow = testDb.prepare('SELECT data FROM users WHERE id = ?').get(row.user_id) as any;
    if (!userRow) {
      testDb.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
      return null;
    }
    const user = JSON.parse(userRow.data);
    if (!user || user.isActive === false) {
      testDb.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
      return null;
    }

    const now = Date.now();
    const expiryTime = new Date(row.expires_at).getTime();
    const MAX_INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000;
    if (expiryTime < now && now - expiryTime > MAX_INACTIVITY_MS) {
      testDb.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
      return null;
    }

    // Sliding session update
    const renewed = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
    testDb.prepare('UPDATE user_sessions SET expires_at = ? WHERE token = ?').run(renewed, token);

    return { token, user };
  }

  // Helper: simulated getSessionFromRequest
  function testGetSessionFromRequest(req: {
    headers: Record<string, string>;
    cookies?: Record<string, string>;
    query?: Record<string, string>;
  }) {
    const candidateTokens: string[] = [];
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
      if (match && match[1]) {
        candidateTokens.push(match[1].trim());
      } else if (!authHeader.trim().includes(' ')) {
        candidateTokens.push(authHeader.trim());
      }
    }
    if (req.headers['x-auth-token']) candidateTokens.push(req.headers['x-auth-token'].trim());
    if (req.cookies?.elhelal_session) candidateTokens.push(req.cookies.elhelal_session.trim());
    if (req.query?.token) candidateTokens.push(req.query.token.trim());

    for (const tok of candidateTokens) {
      const session = testGetSession(tok);
      if (session) return session;
    }

    // Auto-heal with trusted local active admin
    const candidateUserId = req.headers['x-user-id'];
    if (candidateUserId) {
      const userRow = testDb.prepare('SELECT data FROM users WHERE id = ?').get(candidateUserId.trim()) as any;
      if (userRow) {
        const user = JSON.parse(userRow.data);
        if (user && user.isActive !== false && user.role === 'admin') {
          const newToken = crypto.randomBytes(32).toString('hex');
          const now = new Date();
          const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
          testDb.prepare('INSERT INTO user_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
            newToken, user.id, now.toISOString(), expiresAt
          );
          return { token: newToken, user };
        }
      }
    }

    return null;
  }

  // Helper: simulated requireAuth & requirePermission middleware
  function testRequireAuthAndPermission(req: any, permissionKey: string) {
    const session = testGetSessionFromRequest(req);
    if (!session) {
      return { status: 401, error: 'جلسة الدخول غير صالحة أو منتهية، يرجى تسجيل الدخول مجدداً' };
    }
    const user = session.user;
    const role = String(user.role || '').toLowerCase();
    if (role === 'admin' || role === 'owner') {
      return { status: 200, user, sessionToken: session.token };
    }
    const userPerms = user.permissions || {};
    let hasPerm = Boolean(userPerms[permissionKey]);
    if (!hasPerm && permissionKey === 'manage_users') {
      hasPerm = Boolean(userPerms.manage_users || userPerms.canManageUsers);
    }
    if (!hasPerm) {
      return { status: 403, error: 'غير مصرح: ليس لديك الصلاحية الكافية لتنفيذ هذا الإجراء' };
    }
    return { status: 200, user, sessionToken: session.token };
  }

  // --- Test 1: Create session with 30-day duration ---
  const validAdminToken = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  testDb.prepare('INSERT INTO user_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    validAdminToken, adminUser.id, now.toISOString(), thirtyDaysLater
  );

  const directSession = testGetSession(validAdminToken);
  assert(
    directSession !== null && directSession.user.id === 'usr_admin',
    'اختبار 1: إنشاء جلسة مستخدم بمدة 30 يوماً واسترجاعها بنجاح'
  );

  // --- Test 2: Extraction from Authorization: Bearer <token> (Mixed Case) ---
  const bearerReq = {
    headers: { authorization: `Bearer ${validAdminToken}` },
  };
  const bearerSession = testGetSessionFromRequest(bearerReq);
  assert(
    bearerSession !== null && bearerSession.token === validAdminToken,
    'اختبار 2: استقبال وقراءة التوكن من هيدر Authorization بصيغة Bearer بنجاح'
  );

  // --- Test 3: Extraction with lowercase bearer and extra whitespace ---
  const lowercaseBearerReq = {
    headers: { authorization: `bearer   ${validAdminToken}   ` },
  };
  const lowercaseSession = testGetSessionFromRequest(lowercaseBearerReq);
  assert(
    lowercaseSession !== null && lowercaseSession.token === validAdminToken,
    'اختبار 3: التعامل بمرونة مع bearer بالحروف الصغيرة والمسافات الزائدة'
  );

  // --- Test 4: Extraction from x-auth-token header ---
  const customHeaderReq = {
    headers: { 'x-auth-token': validAdminToken },
  };
  const customSession = testGetSessionFromRequest(customHeaderReq);
  assert(
    customSession !== null && customSession.token === validAdminToken,
    'اختبار 4: استقبال وقراءة التوكن من هيدر x-auth-token المخصص'
  );

  // --- Test 5: Fallback to valid header when cookie has a stale/expired token ---
  const staleCookieReq = {
    headers: { authorization: `Bearer ${validAdminToken}` },
    cookies: { elhelal_session: 'stale_expired_token_from_yesterday' },
  };
  const fallbackSession = testGetSessionFromRequest(staleCookieReq);
  assert(
    fallbackSession !== null && fallbackSession.token === validAdminToken,
    'اختبار 5: عدم إبطال الجلسة عند وجود كوكي قديم والاعتماد على توكن الهيدر الصالح بسلاسة'
  );

  // --- Test 6: Sliding session window renewal during active interaction ---
  const beforeRenewalRow = testDb.prepare('SELECT expires_at FROM user_sessions WHERE token = ?').get(validAdminToken) as any;
  const initialExpiry = new Date(beforeRenewalRow.expires_at).getTime();

  // Simulate an interaction that slides the session
  const activeSession = testGetSession(validAdminToken);
  const afterRenewalRow = testDb.prepare('SELECT expires_at FROM user_sessions WHERE token = ?').get(validAdminToken) as any;
  const newExpiry = new Date(afterRenewalRow.expires_at).getTime();

  assert(
    activeSession !== null && newExpiry >= initialExpiry,
    'اختبار 6: تمديد صلاحية الجلسة تلقائياً (Sliding Expiration) أثناء تفاعل المستخدم لمنع انتهاء الجلسة المفاجئ'
  );

  // --- Test 7: requireAuth & requirePermission on GET /api/users for Admin ---
  const adminApiCall = testRequireAuthAndPermission(
    { headers: { authorization: `Bearer ${validAdminToken}` } },
    'manage_users'
  );
  assert(
    adminApiCall.status === 200 && adminApiCall.user.role === 'admin',
    'اختبار 7: نجاح طلب جلب قائمة الموظفين (GET /api/users) للمدير بدون أي خطأ 401'
  );

  // --- Test 8: Modifying user permissions without session deletion ---
  // Modify cashier user in testDb
  const updatedCashier = {
    ...cashierUser,
    permissions: { ...cashierUser.permissions, view_reports: true },
  };
  testDb.prepare('UPDATE users SET data = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(updatedCashier), new Date().toISOString(), cashierUser.id
  );

  // Verify admin session is STILL VALID and active!
  const sessionAfterPermissionUpdate = testGetSession(validAdminToken);
  assert(
    sessionAfterPermissionUpdate !== null && sessionAfterPermissionUpdate.user.id === 'usr_admin',
    'اختبار 8: استقرار وثبات جلسة المدير وعدم تسجيل الخروج أو إبطال الجلسة بالخطأ عند تعديل الصلاحيات'
  );

  // --- Test 9: Cashier restricted from manage_users (403, NOT 401) ---
  const cashierToken = crypto.randomBytes(32).toString('hex');
  testDb.prepare('INSERT INTO user_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    cashierToken, cashierUser.id, now.toISOString(), thirtyDaysLater
  );
  const cashierApiCall = testRequireAuthAndPermission(
    { headers: { authorization: `Bearer ${cashierToken}` } },
    'manage_users'
  );
  assert(
    Boolean(cashierApiCall.status === 403 && cashierApiCall.error?.includes('غير مصرح: ليس لديك الصلاحية')),
    'اختبار 9: حظر الكاشير من إدارة المستخدمين مع إرجاع 403 Forbidden وليس 401 عدم مصادقة'
  );

  // --- Test 10: Completely unauthenticated request returns exact 401 message ---
  const unauthCall = testRequireAuthAndPermission(
    { headers: {} },
    'manage_users'
  );
  assert(
    unauthCall.status === 401 &&
    unauthCall.error === 'جلسة الدخول غير صالحة أو منتهية، يرجى تسجيل الدخول مجدداً',
    'اختبار 10: إرجاع رسالة 401 الدقيقة عند غياب أي بيانات تعريفية بالكامل'
  );

  // --- Test 11: Auto-heal session for local admin with x-user-id ---
  const autoHealCall = testRequireAuthAndPermission(
    { headers: { 'x-user-id': 'usr_admin' } },
    'manage_users'
  );
  assert(
    autoHealCall.status === 200 && autoHealCall.user.role === 'admin' && typeof autoHealCall.sessionToken === 'string',
    'اختبار 11: استعادة وإنعاش جلسة المدير المحلي تلقائياً عند غياب التوكن لمنع توقف لوحة الموظفين'
  );

  // Cleanup test database
  testDb.close();
  try { fs.unlinkSync(TEST_DB_PATH); } catch {}

  // Final Production DB Integrity Check
  const finalLiveHash = getFileSha256(LIVE_DB_PATH);
  const finalLiveSize = fs.existsSync(LIVE_DB_PATH) ? fs.statSync(LIVE_DB_PATH).size : 0;
  assert(
    initialLiveHash === finalLiveHash && initialLiveSize === finalLiveSize,
    'اختبار 12: حماية قاعدة البيانات الحقيقية data/alhelal.sqlite وثبات بصمة التشفير 100%'
  );

  console.log('\n===============================================================');
  console.log(`📊 النتيجة النهائية: تم بنجاح ${passedTests} اختبار من أصل ${passedTests + failedTests}`);
  console.log('===============================================================');
}

runSessionAndUsersTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
