import Link from 'next/link';
import { can, requirePerm } from '@/lib/auth';
import QuotePipeline from '@/components/QuotePipeline';
import { getMessages } from '@/lib/db';
import Flash from '@/components/Flash';
import AdminFilters from '@/components/AdminFilters';
import { cleanDate, inRange, matchesRecord } from '@/lib/adminFilters';
import { QUOTE_SOURCES, QUOTE_STATUSES, sourceOf, statusOf } from '@/lib/quotes';
import { adminT } from '@/lib/adminLang';

const totalQty = (items) => (items || []).reduce((n, it) => n + (Number(it.qty) || 0), 0);

function formatDate(iso, locale = 'ar') {
  try {
    return new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'Asia/Riyadh' });
  } catch {
    return iso;
  }
}

export default async function AdminQuotes({ searchParams }) {
  const { t, lang, locale, dir } = await adminT();
  const session = await requirePerm('quotes');
  const canW = can(session, 'quotes:write');
  const sp = await searchParams;
  const all = (await getMessages()).filter((m) => m.type === 'quote');
  const view = sp?.view === 'list' ? 'list' : 'board';
  const status = view === 'board' ? '' : String(sp?.status || '');
  const src = QUOTE_SOURCES.some((s) => s.key === sp?.src) ? sp.src : '';
  const srcKey = (m) => sourceOf(m.source).key;
  const from = cleanDate(sp?.from);
  const to = cleanDate(sp?.to);
  const quotes = all.filter(
    (m) =>
      (!status || (m.status || 'new') === status) &&
      (!src || srcKey(m) === src) &&
      inRange(m.date, from, to) &&
      matchesRecord(m, sp?.q, [m.number, m.name, m.company, m.phone, m.email])
  );
  const count = (key) => all.filter((m) => (m.status || 'new') === key).length;

  return (
    <>
      <div className="quotes-head">
        <h1>{t('طلبات عروض الأسعار (')}{all.length})</h1>
        <div className="view-toggle" role="tablist">
          <Link href="/admin/quotes" className={view === 'board' ? 'active' : ''} role="tab">{t('البايب لاين')}</Link>
          <Link href="/admin/quotes?view=list" className={view === 'list' ? 'active' : ''} role="tab">{t('القائمة')}</Link>
        </div>
      </div>
      <Flash params={sp} okText={t('تم الحذف.')} />
      <p className="muted" style={{ marginTop: 0 }}>{t('سجل متابعة: يوضح كل طلب ومن وين جا. ينسجل الطلب لما يضغط العميل زر الإرسال، والرسالة نفسها توصلك على الواتساب أو sales@pexon.sa.')}</p>
      <div className="status-tabs">
        {[['', t('كل القنوات'), all.length], ...QUOTE_SOURCES.map((s) => [s.key, t(s.ar), all.filter((m) => srcKey(m) === s.key).length])]
          .filter(([key, , n]) => key !== 'website' || n)
          .map(([key, label, n]) => {
            const p = new URLSearchParams();
            if (view === 'list') p.set('view', 'list');
            if (status) p.set('status', status);
            if (key) p.set('src', key);
            return <Link key={key || 'all'} href={`/admin/quotes${p.size ? `?${p}` : ''}`} className={src === key ? 'active' : ''}>{label} ({n})</Link>;
          })}
      </div>

      {view === 'list' ? (
      <div className="status-tabs">
        <Link href="/admin/quotes?view=list" className={!status ? 'active' : ''}>{t('الكل (')}{all.length})</Link>
        {QUOTE_STATUSES.map((s) => (
          <Link key={s.key} href={`/admin/quotes?view=list&status=${s.key}${src ? `&src=${src}` : ''}`} className={status === s.key ? 'active' : ''}>
            <i style={{ background: s.color }} /> {t(s.ar)} ({count(s.key)})
          </Link>
        ))}
      </div>
      ) : null}

      {all.length ? (
        <AdminFilters action="/admin/quotes" sp={sp} hidden={view === 'list' ? { status, view, src } : { src }} placeholder={t('رقم الطلب، اسم العميل، الشركة، أو رقم الجوال')} />
      ) : null}

      {view === 'board' && all.length ? (
        <>
        <div className="quote-totals">
          <div><span>{t('عدد الطلبات')}</span><strong>{quotes.length.toLocaleString('en')}</strong></div>
          <div><span>{t('عدد المنتجات')}</span><strong>{quotes.reduce((n, m) => n + (m.items?.length || 0), 0).toLocaleString('en')}</strong></div>
          <div><span>{t('مجموع الكميات')}</span><strong>{quotes.reduce((n, m) => n + totalQty(m.items), 0).toLocaleString('en')}</strong></div>
        </div>
        <QuotePipeline
          key={quotes.map((q) => q.id + (q.status || '')).join(',')}
          quotes={quotes.map((q) => ({ id: q.id, number: q.number || '', name: q.name || '', company: q.company || '', phone: q.phone || '', sourceLabel: t(sourceOf(q.source).ar), customer: t(sourceOf(q.source).customer), date: q.date, status: q.status || 'new', items: (q.items || []).map((it) => ({ qty: it.qty })) }))}
          statuses={QUOTE_STATUSES.map((st) => ({ key: st.key, color: st.color, label: t(st.ar) }))}
          canWrite={canW}
          locale={locale}
          labels={{
            items: t('منتج'), qty: t('مجموع الكميات'), empty: t('اسحب طلب هنا'), quote: t('عرض'),
            moveTo: t('نقل إلى'), moved: t('تم نقل'), failed: t('ما قدرنا ننقل الطلب، حاول مرة ثانية.'),
            collapse: t('تصغير'), expand: t('توسيع'),
          }}
        />
        </>
      ) : quotes.length ? (
        <>
        <div className="quote-totals">
          <div><span>{t('عدد الطلبات')}</span><strong>{quotes.length.toLocaleString('en')}</strong></div>
          <div><span>{t('عدد المنتجات')}</span><strong>{quotes.reduce((n, m) => n + (m.items?.length || 0), 0).toLocaleString('en')}</strong></div>
          <div><span>{t('مجموع الكميات')}</span><strong>{quotes.reduce((n, m) => n + totalQty(m.items), 0).toLocaleString('en')}</strong></div>
        </div>
        <div className="table-wrap">
          <table className="quote-table quotes-list">
            <thead>
              <tr>
                <th>{t('رقم الطلب')}</th>
                <th>{t('التاريخ')}</th>
                <th>{t('العميل')}</th>
                <th>{t('القناة')}</th>
                <th>{t('عدد المنتجات')}</th>
                <th>{t('مجموع الكميات')}</th>
                <th>{t('الحالة')}</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((m) => {
                const st = statusOf(m.status);
                return (
                  <tr key={m.id}>
                    <td><Link href={`/admin/quotes/${m.id}`}><bdi>{m.number || t('عرض')}</bdi></Link></td>
                    <td>{formatDate(m.date, locale)}</td>
                    <td>
                      <Link href={`/admin/quotes/${m.id}`}>{m.name || t(sourceOf(m.source).customer)}</Link>
                      {m.company ? <div className="muted">{m.company}</div> : null}
                      {m.phone ? <div className="muted"><bdi dir="ltr">{m.phone}</bdi></div> : null}
                    </td>
                    <td>{t(sourceOf(m.source).ar)}</td>
                    <td>{m.items?.length || 0}</td>
                    <td><strong>{totalQty(m.items).toLocaleString('en')}</strong></td>
                    <td><span className="status-pill" style={{ background: st.color }}>{t(st.ar)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <p className="muted">{all.length ? t('لا توجد طلبات مطابقة.') : t('لا توجد طلبات عروض أسعار حتى الآن. تظهر هنا الطلبات المرسلة من سلة الموقع.')}</p>
      )}
    </>
  );
}
