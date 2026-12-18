import SourceTag from '@/components/SourceTag';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can, clientIp, requirePerm } from '@/lib/auth';
import { getLead, getMessages, getCounter, logActivity } from '@/lib/db';
import Flash from '@/components/Flash';
import ConfirmButton from '@/components/ConfirmButton';
import LeadFields from '@/components/LeadFields';
import LeadActions from '@/components/LeadActions';
import { updateLead, deleteLead } from '@/app/actions';
import { adminT } from '@/lib/adminLang';
import { ACTIVITY_TYPES, WA_DAILY_LIMIT, activityOf, consentOf, followState, maskPhone, normalizePhone, prettyPhone, riyadhDay, stageOf, typeOf, waLink, waTemplate } from '@/lib/leads';
import { statusOf } from '@/lib/quotes';

export const dynamic = 'force-dynamic';

const when = (iso, locale) => {
  try { return new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }); } catch { return iso; }
};

export default async function LeadPage({ params, searchParams }) {
  const { t, locale } = await adminT();
  const session = await requirePerm('leads');
  const canW = can(session, 'leads:write');
  const canD = can(session, 'leads:delete');
  const { id } = await params;
  const sp = await searchParams;
  const today = riyadhDay();
  const [lead, msgs, waCount] = await Promise.all([getLead(id), getMessages(), getCounter(`lead-wa:${today}`)]);
  if (!lead) notFound();
  const showPhone = session.owner ? prettyPhone : maskPhone;
  // تسجيل مين فتح بطاقة العميل (للموظفين)
  if (!session.owner) {
    try { await logActivity({ userId: session.id, name: session.name, section: 'leads', action: 'read', what: `عرض بطاقة عميل محتمل (${lead.id.slice(0, 6)})`, ip: await clientIp() }); } catch {}
  }
  const quotes = lead.phone ? msgs.filter((m) => m.type === 'quote' && normalizePhone(m.phone) === lead.phone) : [];
  const st = stageOf(lead.stage);
  const cs = consentOf(lead.consent);
  const follow = followState(lead, today);
  const title = lead.name || lead.company || showPhone(lead.phone);

  return (
    <>
      <div className="crumbs"><Link href="/admin/leads">{t('العملاء المحتملين')}</Link> / {title}</div>
      <div className="section-head" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>{title}</h1>
          <div className="muted">{[lead.name && lead.company ? lead.company : '', t(typeOf(lead.type).ar), lead.city].filter(Boolean).join(' · ')}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className="status-pill" style={{ background: st.color }}>{t(st.ar)}</span>
          <span className="status-pill" style={{ background: cs.color }}>{t(cs.ar)}</span>
          {follow === 'overdue' ? <span className="status-pill" style={{ background: '#dc2626' }}>{t('متابعة متأخرة')}</span> : follow === 'today' ? <span className="status-pill" style={{ background: '#f2a541' }}>{t('متابعة اليوم')}</span> : null}
        </div>
      </div>
      <Flash params={sp} okText={t('تم الحفظ.')} />

      <div className="lead-grid">
        <div>
          <div className="panel lead-info">
            <ul className="info-list">
              <li><span>{t('الجوال:')}</span> <bdi dir="ltr">{showPhone(lead.phone) || '—'}</bdi></li>
              {lead.email ? <li><span>{t('البريد:')}</span> <a href={`mailto:${lead.email}`} dir="ltr">{lead.email}</a></li> : null}
              <li><span>{t('موعد المتابعة:')}</span> {lead.nextFollowUp || t('ما فيه')}</li>
              <li><span>{t('آخر تواصل:')}</span> {lead.lastContact ? when(lead.lastContact, locale) : t('ما تم تواصل')}</li>
              {lead.source ? <li><span>{t('مصدر الداتا:')}</span> <Link href={`/admin/leads?view=list&src=${encodeURIComponent(lead.source)}`}><SourceTag source={lead.source} /></Link></li> : null}
              <li><span>{t('أُضيف:')}</span> {when(lead.created, locale)}{lead.owner ? ` · ${lead.owner}` : ''}</li>
            </ul>
            {lead.notes ? <div className="flash warn" style={{ marginBottom: 0 }}>{lead.notes}</div> : null}
          </div>

          {canW ? (
            <LeadActions
              lead={{ id: lead.id, consent: lead.consent || 'unknown', nextFollowUp: lead.nextFollowUp || '' }}
              waUrl={lead.phone ? waLink(lead.phone, waTemplate(lead)) : ''}
              callUrl={lead.phone ? `tel:+${lead.phone}` : ''}
              waCount={waCount}
              waLimit={WA_DAILY_LIMIT}
              labels={{
                wa: t('واتساب برسالة جاهزة'), call: t('اتصال'), waToday: t('واتساب اليوم'),
                waHint: t('يفتح المحادثة في واتساب برسالة تعريف باسمه. راجعها وأرسلها بنفسك، ويتسجل التواصل تلقائياً.'),
                logTitle: t('سجّل تحديث'), notePh: t('وش صار؟ مثال: كلمته، عنده مشروع فيلا في فبراير، طلب الكتالوج'),
                types: ACTIVITY_TYPES.filter((x) => x.key !== 'system').map((x) => ({ key: x.key, icon: x.icon, label: t(x.ar) })),
                next: t('المتابعة الجاية'), d1: t('بكرة'), d3: t('بعد 3 أيام'), w1: t('أسبوع'), w2: t('أسبوعين'), m1: t('شهر'), none: t('بدون'),
                save: t('حفظ التحديث'), saving: t('جاري الحفظ...'), saved: t('تم الحفظ ✓'), failed: t('ما انحفظ، حاول مرة ثانية.'), empty: t('اكتب ملاحظة أو حدد موعد متابعة.'),
                agreed: t('وافق على التواصل'), consentNote: t('وافق على استقبال العروض'),
                doNot: t('لا تتواصل'), optoutConfirm: t('هذا العميل ما يبي تواصل؟ بيتوقف التواصل معه وما يطلع في المتابعات.'), optoutNote: t('طلب عدم التواصل'),
                optout: t('هذا العميل طلب عدم التواصل. ما نرسل له أي رسايل.'),
                overLimit: t('وصلت الحد اليومي لرسائل الواتساب. الإرسال الكثير ممكن يحظر الرقم. تكمل؟'),
              }}
            />
          ) : null}

          {quotes.length ? (
            <div className="panel" style={{ marginTop: 18 }}>
              <h2>{t('طلبات عروض الأسعار لهذا العميل')}</h2>
              <ul className="info-list">
                {quotes.map((q) => (
                  <li key={q.id}>
                    <Link href={`/admin/quotes/${q.id}`}><bdi>{q.number}</bdi></Link> · {when(q.date, locale)} · <span className="status-pill" style={{ background: statusOf(q.status).color }}>{t(statusOf(q.status).ar)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="panel lead-timeline">
          <h2>{t('سجل التواصل')} ({(lead.activities || []).length})</h2>
          {(lead.activities || []).length ? (
            <ol>
              {lead.activities.map((a) => {
                const at = activityOf(a.type);
                return (
                  <li key={a.id} className={`tl-${a.type}`}>
                    <span className="tl-icon">{at.icon}</span>
                    <div>
                      <div className="tl-head"><b>{t(at.ar)}</b> · {when(a.at, locale)}{a.by ? ` · ${a.by}` : ''}</div>
                      {a.note ? <div className="tl-note">{a.note}</div> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : <p className="muted">{t('ما فيه تواصل مسجّل للحين.')}</p>}
        </div>
      </div>

      {canW ? (
        <details className="panel" style={{ marginTop: 18 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('تعديل بيانات العميل')}</summary>
          <form action={updateLead} style={{ marginTop: 16 }}>
            <input type="hidden" name="id" value={lead.id} />
            <LeadFields lead={lead} t={t} hidePhone={!session.owner} />
            <button className="btn" type="submit">{t('حفظ التعديلات')}</button>
          </form>
        </details>
      ) : null}

      {canD ? (
        <form action={deleteLead} style={{ marginTop: 18 }}>
          <input type="hidden" name="id" value={lead.id} />
          <ConfirmButton message={t('حذف العميل نهائياً؟')}>{t('حذف العميل')}</ConfirmButton>
        </form>
      ) : null}
    </>
  );
}
