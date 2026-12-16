// ربط واتساب API (Cloud API) مع إبقاء تطبيق واتساب للأعمال شغال على نفس الرقم (Coexistence)
// التطبيق في ميتا: PEXON CRM داخل محفظة PEXON | بيكسون
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { kvGet, kvSet, kvPushRaw, kvRangeRaw } from '@/lib/db';

export const WA_APP_ID = '1039536408643709';
export const WA_CONFIG_ID = '2401587617327049';
export const GRAPH = 'https://graph.facebook.com/v25.0';
export const WEBHOOK_URL = 'https://pexon.sa/api/whatsapp/webhook';

const APP_SECRET = String(process.env.WA_APP_SECRET || '').trim();
export const waReady = Boolean(APP_SECRET);

// رمز التحقق للويبهوك مشتق من سر التطبيق (ما يحتاج متغير إضافي)
export const verifyToken = () => (APP_SECRET ? createHmac('sha256', APP_SECRET).update('pexon-wa-verify').digest('hex').slice(0, 32) : '');

const key = () => createHash('sha256').update(`pexon-wa:${APP_SECRET}`).digest();
function enc(obj) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return 'enc1:' + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
function dec(raw) {
  try {
    if (!String(raw).startsWith('enc1:')) return JSON.parse(raw);
    const buf = Buffer.from(String(raw).slice(5), 'base64');
    const d = createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

// الإعدادات (التوكن مشفّر)
export async function getWaConfig() {
  const raw = await kvGet('wa:config', null);
  if (!raw) return null;
  return typeof raw === 'string' ? dec(raw) : raw;
}
export async function saveWaConfig(cfg) {
  await kvSet('wa:config', enc(cfg));
}

// سجل أحداث الويبهوك (مشفّر، آخر 2000)
export async function pushWaEvent(evt) {
  await kvPushRaw('wa:events', enc({ at: new Date().toISOString(), ...evt }), 2000);
}
export async function getWaEvents(count = 100) {
  return (await kvRangeRaw('wa:events', count)).map(dec).filter(Boolean);
}

export function validSignature(rawBody, header) {
  if (!APP_SECRET || !header) return false;
  const expected = 'sha256=' + createHmac('sha256', APP_SECRET).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(header));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function graph(path, { method = 'GET', token, body, query } = {}) {
  const url = new URL(`${GRAPH}/${path.replace(/^\//, '')}`);
  for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(json.error?.message || `Graph ${res.status}`);
  return json;
}

export const appToken = () => `${WA_APP_ID}|${APP_SECRET}`;
export const appSecret = () => APP_SECRET;
