import { redirect } from 'next/navigation';
import { can, requireAdmin } from '@/lib/auth';
import WaConnect from '@/components/WaConnect';
import { WA_APP_ID, WA_CONFIG_ID, getWaConfig, getWaEvents, waReady } from '@/lib/whatsapp';

export const metadata = { title: 'واتساب API' };
export const dynamic = 'force-dynamic';

function summarize(e) {
  const v = e.value || {};
  if (e.field === 'messages' && v.messages?.length) {
    const m = v.messages[0];
    const name = v.contacts?.[0]?.profile?.name || '';
    return `رسالة من ${name} (${m.from}): ${m.text?.body || m.type}`;
  }
  if (e.field === 'messages' && v.statuses?.length) return `حالة رسالة: ${v.statuses[0].status}`;
  if (e.field === 'smb_message_echoes') return `رسالة أرسلتها من التطبيق: ${v.message_echoes?.[0]?.text?.body || ''}`;
  return e.field;
}

export default async function WhatsAppPage() {
  const session = await requireAdmin();
  if (!can(session, 'settings')) redirect('/admin?denied=1');
  const [cfg, events] = await Promise.all([waReady ? getWaConfig() : null, waReady ? getWaEvents(50) : []]);
  return (
    <>
      <h1>واتساب API</h1>
      <p className="muted">ربط رقم واتساب للأعمال بالـ API مع بقاء التطبيق شغال في الجوال (نفس الرقم ونفس المحادثات).</p>
      {!waReady ? (
        <div className="flash warn">
          أضف سر التطبيق في <span dir="ltr">Vercel → Settings → Environment Variables</span> باسم <code dir="ltr">WA_APP_SECRET</code> ثم أعد النشر.
          تلقاه في <span dir="ltr">developers.facebook.com → PEXON CRM → App settings → Basic → App secret</span>.
        </div>
      ) : null}
      <WaConnect appId={WA_APP_ID} configId={WA_CONFIG_ID} ready={waReady} />
      {cfg ? (
        <div className="card">
          <b>الحالة:</b> مربوط من {new Date(cfg.connectedAt).toLocaleString('ar-SA')} بواسطة {cfg.by}
          <div className="muted" dir="ltr">WABA {cfg.wabaId || '-'} · Phone {cfg.phoneId || '-'} · subscribed {String(Boolean(cfg.subscribed))}</div>
          {cfg.subscribeError ? <div className="flash warn">{cfg.subscribeError}</div> : null}
          {cfg.sync_history_error ? <div className="flash warn">مزامنة المحادثات: {cfg.sync_history_error}</div> : null}
        </div>
      ) : null}
      <h2>آخر الأحداث</h2>
      {events.length ? (
        <ul className="list">
          {events.map((e, i) => (
            <li key={i}><span className="muted">{new Date(e.at).toLocaleString('ar-SA')}</span> — {summarize(e)}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">ما فيه أحداث للحين.</p>
      )}
    </>
  );
}
