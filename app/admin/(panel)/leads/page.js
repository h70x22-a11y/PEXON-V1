import Link from 'next/link';
import { can, requirePerm } from '@/lib/auth';
import { getLeads, getCounter, leadsEncrypted } from '@/lib/db';
import Flash from '@/components/Flash';
import LeadPipeline from '@/components/LeadPipeline';
import SourceTag from '@/components/SourceTag';
import { relabelLeadSource } from '@/app/actions';
import { adminT } from '@/lib/adminLang';
import { LEAD_SOURCES, LEAD_STAGES, LEAD_TYPES, WA_DAILY_LIMIT, consentOf, followState, maskPhone, prettyPhone, riyadhDay, stageOf, typeOf } from '@/lib/leads';

export const dynamic = 'force-dynamic';

const norm = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

function ago(iso, t) {
  if (!iso) return t('—');
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return t('اليوم');
  if (days === 1) return t('أمس');
  return `${days} ${t('يوم')}`;
}

export default async function LeadsPage({ searchParams }) {
  const { t } = await adminT();
  const session = await requirePerm('leads');
  const canW = can(session, 'leads:write');
  const showPhone = session.owner ? prettyPhone : maskPhone;
  const sp = await searchParams;
  const view = ['list', 'today'].includes(sp?.view) ? sp.view : 'board';
  const today = riyadhDay();
  const [all, waToday] = await Promise.all([getLeads(), getCounter(`lead-wa:${today}`)]);

  const q = norm(sp?.q || '');
  const type = String(sp?.type || '');
  const city = String(sp?.city || '');
  const src = String(sp?.src || '');
  const leads = all
    .filter((l) => (!type || l.type === type) && (!city || l.city === city) && (!src || (src === '__none' ? !l.source : l.source === src)))
    .filter((l) => !q || norm([l.name, l.company, l.phone, l.email, l.city, l.notes, l.source].join(' ')).includes(q))
    .map((l) => ({ ...l, follow: followState(l, today) }));

  const cities = [...new Set(all.map((l) => l.city).filter(Boolean))].sort();
  const srcCount = {};
  for (const l of all) srcCount[l.source || ''] = (srcCount[l.source || ''] || 0) + 1;
  const sources = Object.keys(srcCount).filter(Boolean).sort((a, b) => srcCount[b] - srcCount[a]);
  const weekAgo = Date.now() - 7 * 86400000;
  const count = (fn) => leads.filter(fn).length;
  const due = leads.filter((l) => l.follow === 'overdue' || l.follow === 'today')
    .sort((a, b) => String(a.nextFollowUp).localeCompare(String(b.nextFollowUp)));
  const tiles = [
    [t('العملاء المحتملين'), leads.length],
    [t('متابعات اليوم والمتأخرة'), due.length, due.length ? 'warn' : ''],
    [t('تواصلت معهم هالأسبوع'), count((l) => l.lastContact && new Date(l.lastContact).getTime() > weekAgo)],
    [t('مهتمين'), count((l) => ['interested', 'catalog'].includes(l.stage))],
    [t('طلبوا عرض سعر'), count((l) => l.stage === 'quote')],
    [t('صاروا عملاء'), count((l) => l.stage === 'customer')],
  ];
  const qs = (extra) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: sp?.q, type, city, src, ...extra })) if (v) p.set(k, v);
    const s = p.toString();
    return `/admin/leads${s ? `?${s}` : ''}`;
  };
  const imported = sp?.imported !== undefined;

  return (
    <>
      <div className="quotes-head">
        <h1>{t('العملاء المحتملين')} ({all.length.toLocaleString('en')})</h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="view-toggle" role="tablist">
            <Link href={qs({})} className={view === 'board' ? 'active' : ''}>{t('البايب لاين')}</Link>
            <Link href={qs({ view: 'today' })} className={view === 'today' ? 'active' : ''}>{t('مهام اليوم')}{due.length ? ` (${due.length})` : ''}</Link>
            <Link href={qs({ view: 'list' })} className={view === 'list' ? 'active' : ''}>{t('القائمة')}</Link>
          </div>
          {canW ? <Link href="/admin/leads/new" className="btn small">{t('+ عميل جديد')}</Link> : null}
          {canW ? <Link href="/admin/leads/import" className="btn small ghost">{t('استيراد من Excel')}</Link> : null}
          {session.owner ? (
            <a href={`/api/admin/leads-vcf${qs({}).replace('/admin/leads', '')}`} className="btn small ghost" title={t('ملف جهات اتصال للجوال، بنفس الفلتر الحالي')}>
              {t('📇 تصدير جهات اتصال')}
            </a>
          ) : null}
        </div>
      </div>

      <Flash params={sp} okText={t('تم الحفظ.')} />
      {session.owner ? (
        leadsEncrypted
          ? <div className="lead-secure ok">🔒 {t('بيانات العملاء محفوظة مشفّرة (AES-256).')}</div>
          : <div className="flash warn">⚠️ {t('التشفير غير مفعّل: أضف المتغير LEADS_KEY في Vercel قبل رفع البيانات.')}</div>
      ) : null}
      {imported ? (
        <div className="flash ok">
          {t('تم استيراد')} <b>{Number(sp.imported).toLocaleString('en')}</b> {t('عميل.')}
          {Number(sp.dup) ? <> {t('تجاهلنا')} {Number(sp.dup).toLocaleString('en')} {t('رقم مكرر.')}</> : null}
          {Number(sp.bad) ? <> {Number(sp.bad).toLocaleString('en')} {t('صف بدون رقم صحيح.')}</> : null}
        </div>
      ) : null}

      <div className={`wa-meter${waToday >= WA_DAILY_LIMIT ? ' full' : waToday >= WA_DAILY_LIMIT * 0.75 ? ' near' : ''}`}>
        <span>💬 {t('رسائل واتساب اليوم')}</span>
        <b>{waToday} / {WA_DAILY_LIMIT}</b>
        <i style={{ width: `${Math.min(100, (waToday / WA_DAILY_LIMIT) * 100)}%` }} />
        <small>{waToday >= WA_DAILY_LIMIT ? t('وصلت الحد اليومي. كمّل بكرة عشان ما ينحظر الرقم.') : t('حد آمن عشان ما ينحظر رقم الواتساب.')}</small>
      </div>

      <div className="quote-totals lead-tiles">
        {tiles.map(([label, n, cls]) => (
          <div key={label} className={cls || ''}><span>{label}</span><strong>{Number(n).toLocaleString('en')}</strong></div>
        ))}
      </div>

      {all.length ? (
        <form className="lead-filters" action="/admin/leads">
          {view !== 'board' ? <input type="hidden" name="view" value={view} /> : null}
          <input type="search" name="q" defaultValue={sp?.q || ''} placeholder={t('بحث بالاسم، الشركة، الجوال...')} />
          <select name="type" defaultValue={type}>
            <option value="">{t('كل الأنواع')}</option>
            {LEAD_TYPES.map((x) => <option key={x.key} value={x.key}>{t(x.ar)}</option>)}
          </select>
          {cities.length ? (
            <select name="city" defaultValue={city}>
              <option value="">{t('كل المدن')}</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          ) : null}
          {sources.length ? (
            <select name="src" defaultValue={src}>
              <option value="">{t('كل مصادر الداتا')}</option>
              {sources.map((x) => <option key={x} value={x}>{x} ({srcCount[x].toLocaleString('en')})</option>)}
              {srcCount[''] ? <option value="__none">{t('بدون مصدر')} ({srcCount[''].toLocaleString('en')})</option> : null}
            </select>
          ) : null}
          <button className="btn small" type="submit">{t('بحث')}</button>
          {q || type || city || src ? <Link href={view === 'board' ? '/admin/leads' : `/admin/leads?view=${view}`} className="clear-link">{t('مسح')}</Link> : null}
        </form>
      ) : null}

      {!all.length ? (
        <div className="panel lead-empty">
          <h2>{t('ابدأ بإضافة العملاء المحتملين')}</h2>
          <p className="muted">{t('الصق أرقام المقاولين والمطورين من Excel مباشرة، أو ارفع ملف CSV. النظام يرتّب الأرقام ويشيل المكرر تلقائياً.')}</p>
          {canW ? <p><Link href="/admin/leads/import" className="btn">{t('استيراد من Excel')}</Link> <Link href="/admin/leads/new" className="btn ghost">{t('+ عميل جديد')}</Link></p> : null}
        </div>
      ) : view === 'board' ? (
        <LeadPipeline
          key={leads.map((l) => l.id + l.stage).join(',').length + ':' + leads.length}
          leads={leads.map((l) => ({
            id: l.id, stage: l.stage || 'new', title: l.name || l.company || showPhone(l.phone), sub: l.name && l.company ? l.company : '',
            typeLabel: t(typeOf(l.type).ar), city: l.city || '', consent: l.consent || 'unknown', phonePretty: showPhone(l.phone),
            follow: l.follow, next: l.follow ? l.nextFollowUp : '', updated: l.updated || '', source: l.source || '',
          }))}
          stages={LEAD_STAGES.map((s) => ({ key: s.key, color: s.color, label: t(s.ar) }))}
          canWrite={canW}
          today={today}
          labels={{
            moved: t('تم النقل'), failed: t('ما قدرنا ننقل العميل، حاول مرة ثانية.'), empty: t('اسحب عميل هنا'), moveTo: t('نقل إلى'),
            overdue: t('متأخر'), today: t('اليوم'), next: t('المتابعة'), more: t('عرض المزيد'), leads: t('عميل'), dueNow: t('متابعة مستحقة'),
            consentYes: t('وافق'), consentNo: t('لا تتواصل'), collapse: t('تصغير'), expand: t('توسيع'),
          }}
        />
      ) : (
        <LeadTable showPhone={showPhone} rows={view === 'today' ? due : leads.sort((a, b) => String(b.updated).localeCompare(String(a.updated))).slice(0, 500)} t={t} empty={view === 'today' ? t('ما عندك متابعات مستحقة اليوم 👍') : t('لا يوجد عملاء مطابقين.')} agoFn={ago} total={view === 'list' ? leads.length : 0} />
      )}

      {session.owner && sources.length + (srcCount[''] ? 1 : 0) > 0 ? (
        <details className="panel" style={{ marginTop: 16 }}>
          <summary>{t('تغيير اسم مصدر الداتا (لكل العملاء دفعة وحدة)')}</summary>
          <form action={relabelLeadSource} className="lead-filters" style={{ marginTop: 10 }}>
            <select name="from" required defaultValue="">
              <option value="" disabled>{t('المصدر الحالي')}</option>
              {sources.map((x) => <option key={x} value={x}>{x} ({srcCount[x].toLocaleString('en')})</option>)}
              {srcCount[''] ? <option value="__none">{t('بدون مصدر')} ({srcCount[''].toLocaleString('en')})</option> : null}
            </select>
            <input name="to" list="lead-sources-r" required maxLength={100} placeholder={t('الاسم الجديد، مثال: داتا بيوت')} />
            <datalist id="lead-sources-r">{LEAD_SOURCES.map((x) => <option key={x} value={x} />)}</datalist>
            <button className="btn small" type="submit">{t('تغيير')}</button>
          </form>
        </details>
      ) : null}
    </>
  );
}

function LeadTable({ rows, t, empty, agoFn, total, showPhone }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <div className="table-wrap">
      <table className="quote-table quotes-list">
        <thead>
          <tr>
            <th>{t('العميل')}</th>
            <th>{t('الجوال')}</th>
            <th>{t('النوع')}</th>
            <th>{t('المصدر')}</th>
            <th>{t('المرحلة')}</th>
            <th>{t('المتابعة')}</th>
            <th>{t('آخر تواصل')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => {
            const st = stageOf(l.stage);
            const c = consentOf(l.consent);
            return (
              <tr key={l.id}>
                <td>
                  <Link href={`/admin/leads/${l.id}`}>{l.name || l.company || showPhone(l.phone)}</Link>
                  {l.name && l.company ? <div className="muted">{l.company}</div> : null}
                  {l.consent === 'no' ? <div style={{ color: c.color, fontSize: '0.8rem' }}>{t(c.ar)}</div> : null}
                </td>
                <td dir="ltr">{showPhone(l.phone)}</td>
                <td>{t(typeOf(l.type).ar)}{l.city ? <div className="muted">{l.city}</div> : null}</td>
                <td>{l.source ? <SourceTag source={l.source} /> : '—'}</td>
                <td><span className="status-pill" style={{ background: st.color }}>{t(st.ar)}</span></td>
                <td>{l.nextFollowUp ? <span className={`lc-next ${l.follow}`}>{l.nextFollowUp}</span> : '—'}</td>
                <td>{agoFn(l.lastContact, t)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {total > rows.length ? <p className="muted" style={{ marginTop: 8 }}>{t('يظهر آخر')} {rows.length} {t('من')} {total.toLocaleString('en')}. {t('استخدم البحث للوصول لعميل معيّن.')}</p> : null}
    </div>
  );
}
