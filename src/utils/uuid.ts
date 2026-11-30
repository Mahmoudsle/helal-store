/**
 * Unique UUID Generator for El Helal Store ERP
 * Guarantees standard RFC4122 v4 UUIDs for all offline/online operations
 * Ensures idempotency and prevents duplicates during Cloud Auto Sync
 */

export function generateUUID(prefix?: string): string {
  let uuid: string;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    uuid = crypto.randomUUID();
  } else {
    // RFC4122 v4 compliant fallback
    uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  return prefix ? `${prefix}_${uuid}` : uuid;
}

export function isValidUUID(str: string): boolean {
  if (!str) return false;
  const raw = str.includes('_') ? str.split('_').pop()! : str;
  const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return regex.test(raw);
}

export function ensureUUID(existingId?: string, prefix?: string): string {
  if (existingId && existingId.trim().length > 0) {
    return existingId;
  }
  return generateUUID(prefix);
}
