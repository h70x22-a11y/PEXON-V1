'use server';
import { revalidatePath } from 'next/cache';
import { can, requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/db';
import { WA_APP_ID, WEBHOOK_URL, appSecret, appToken, getWaConfig, graph, saveWaConfig, verifyToken, waReady } from '@/lib/whatsapp';

async function guard() {
  const s = await requireAdmin();
  if (!can(s, 'settings')) throw new Error('غير مصرح');
  if (!waReady) throw new Error('أضف WA_APP_SECRET في Vercel أولاً');
  return s;
}

// تفعيل الويبهوك على مستوى التطبيق (بدون ما أحد يكتب رموز يدوياً)
export async function setupWebhook() {
  await guard();
  await graph(`${WA_APP_ID}/subscriptions`, {
    method: 'POST',
    query: {
      access_token: appToken(),
      object: 'whatsapp_business_account',
      callback_url: WEBHOOK_URL,
      verify_token: verifyToken(),
      fields: 'messages,smb_message_echoes,history,smb_app_state_sync,account_update',
    },
  });
  revalidatePath('/admin/whatsapp');
  return { ok: true };
}

// بعد ما يخلص ربط الرقم من نافذة ميتا
export async function finishSignup({ code, wabaId, phoneId, event }) {
  const s = await guard();
  if (!code) throw new Error('ما وصل كود من ميتا');
  const tok = await graph('oauth/access_token', { query: { client_id: WA_APP_ID, client_secret: appSecret(), code } });
  const token = tok.access_token;
  const cfg = { token, wabaId: wabaId || '', phoneId: phoneId || '', event: event || '', connectedAt: new Date().toISOString(), by: s.name };
  // اشتراك التطبيق في حساب واتساب للأعمال عشان توصلنا الرسائل
  if (cfg.wabaId) {
    try { await graph(`${cfg.wabaId}/subscribed_apps`, { method: 'POST', token }); cfg.subscribed = true; } catch (e) { cfg.subscribeError = e.message; }
  }
  // مزامنة جهات الاتصال والمحادثات القديمة من التطبيق (Coexistence) — لازم خلال 24 ساعة من الربط
  if (cfg.phoneId) {
    for (const type of ['smb_app_state_sync', 'history']) {
      try { await graph(`${cfg.phoneId}/smb_app_data`, { method: 'POST', token, body: { messaging_product: 'whatsapp', sync_type: type } }); cfg[`sync_${type}`] = true; } catch (e) { cfg[`sync_${type}_error`] = e.message; }
    }
  }
  await saveWaConfig(cfg);
  await logActivity({ userId: s.id, name: s.name, section: 'settings', action: 'update', what: 'ربط واتساب API' });
  revalidatePath('/admin/whatsapp');
  return { ok: true, wabaId: cfg.wabaId, phoneId: cfg.phoneId };
}

export async function waStatus() {
  await guard();
  const cfg = await getWaConfig();
  if (!cfg?.phoneId) return null;
  return graph(cfg.phoneId, { token: cfg.token, query: { fields: 'display_phone_number,verified_name,quality_rating,code_verification_status,platform_type,throughput' } });
}
