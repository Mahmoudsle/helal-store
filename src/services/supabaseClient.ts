import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function cleanEnvValue(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function normalizeSupabaseUrl(raw: string): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return '';
  const withScheme = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned.replace(/^\/+/, '')}`;
  try {
    const parsed = new URL(withScheme);
    return parsed.origin;
  } catch {
    return withScheme.replace(/\/(rest|auth|realtime|storage)\/v1.*$/i, '').replace(/\/+$/, '');
  }
}

const envObj: Record<string, any> = (import.meta as any).env || {};
const RAW_SUPABASE_URL = envObj.VITE_SUPABASE_URL || envObj.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = cleanEnvValue(
  envObj.VITE_SUPABASE_ANON_KEY || envObj.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);
const SUPABASE_URL = normalizeSupabaseUrl(RAW_SUPABASE_URL);

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error('إعدادات Supabase غير مضبوطة في متغيرات البيئة (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)');
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
