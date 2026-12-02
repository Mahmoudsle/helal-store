import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const envObj: Record<string, any> = (import.meta as any).env || {};
const RAW_SUPABASE_URL = String(envObj.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = String(envObj.VITE_SUPABASE_ANON_KEY || '').trim();

function normalizeSupabaseUrl(raw: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return parsed.origin;
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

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
