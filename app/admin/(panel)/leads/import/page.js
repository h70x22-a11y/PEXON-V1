import Link from 'next/link';
import { can, requirePerm } from '@/lib/auth';
import { getLeads } from '@/lib/db';
import ConfirmButton from '@/components/ConfirmButton';
import Flash from '@/components/Flash';
import { importLeads, deleteLeadBatch } from '@/app/actions';
import { adminT } from '@/lib/adminLang';
import { LEAD_TYPES, LEAD_SOURCES } from '@/lib/leads';

export default async function ImportLeads({ searchParams }) {
  const { t } = await adminT();
  const session = await requirePerm('leads:write');
  const canD = can(session, 'leads:delete');
  const sp = await searchParams;
  // دفعات الاستيراد السابقة (الأحدث أول)
  const all = await getLeads();
  const groups = new Map();
  for (const l of all) {
    const imp = (l.activities || []).find((a) => a.type === 'system' && String(a.note || '').startsWith('استيراد'));
    if (!imp && !l.batch) continue;
    const key = l.batch || `t:${l.created}`;
    const g = groups.get(key) || { key, at: l.created, count: 0, note: imp?.note || 'استيراد', by: imp?.by || l.owner || '', touched: 0 };
    g.count++;
    if ((l.activities || []).length > 1) g.touched++;
    groups.set(key, g);
  }
  const batches = [...groups.values()].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 15);
  const when = (iso) => { try { return new Date(iso).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }); } catch { return iso; } };
  return (
    <>
      <div className="crumbs"><Link href="/admin/leads">{t('العملاء المحتملين')}</Link> / {t('استيراد')}</div>
      <h1>{t('استيراد العملاء المحتملين')}</h1>
      <Flash params={sp} />
      {sp?.deleted !== undefined ? <div className="flash ok">{t('تم حذف')} {Number(sp.deleted).toLocaleString('en')} {t('عميل من الدفعة.')}</div> : null}

      {batches.length ? (
        <div className="panel" style={{ marginBottom: 18 }}>
          <h2>{t('آخر عمليات الاستيراد')}</h2>
          <div className="table-wrap">
            <table className="quote-table">
              <thead><tr><th>{t('التاريخ')}</th><th>{t('الدفعة')}</th><th>{t('عدد العملاء')}</th><th></th></tr></thead>
              <tbody>
                {batches.map((b, i) => (
                  <tr key={b.key}>
                    <td>{when(b.at)}{i === 0 ? <span className="status-pill" style={{ background: '#37b6ff', marginInlineStart: 6 }}>{t('الأحدث')}</span> : null}</td>
                    <td>{b.note}{b.by ? <div className="muted">{b.by}</div> : null}</td>
                    <td><b>{b.count.toLocaleString('en')}</b>{b.touched ? <div className="muted" style={{ fontSize: '0.8rem' }}>{b.touched} {t('منهم عليهم تحديثات')}</div> : null}</td>
                    <td>
                      {canD ? (
                        <form action={deleteLeadBatch}>
                          <input type="hidden" name="batch" value={b.key} />
                          <ConfirmButton message={`${t('حذف')} ${b.count} ${t('عميل من هذي الدفعة نهائياً؟')}`}>{t('حذف الدفعة')}</ConfirmButton>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="panel" style={{ marginBottom: 18 }}>
        <h2>{t('أسهل طريقة: نسخ ولصق من Excel')}</h2>
        <ol className="lead-steps">
          <li>{t('افتح ملف Excel وحدد الأعمدة مع صف العناوين (الاسم، الشركة، الجوال، المدينة...).')}</li>
          <li>{t('انسخها (Ctrl + C) والصقها في المربع تحت (Ctrl + V).')}</li>
          <li>{t('اضغط استيراد. النظام يتعرف على الأعمدة، ويحوّل الأرقام لصيغة 966، ويتجاهل المكرر والأرقام الغلط.')}</li>
        </ol>
        <p className="muted" style={{ marginBottom: 0 }}>{t('العناوين المفهومة (عربي أو إنجليزي): Company Name / الشركة، City / المدينة، Contact / Phone / الجوال، Name / الاسم، Email، Notes. لو عمود الأرقام اسمه غير معروف، النظام يلقاه تلقائياً من البيانات.')}</p>
      </div>

      <form action={importLeads} className="panel">
        <div className="field">
          <label htmlFor="li-rows">{t('الصق البيانات هنا')}</label>
          <textarea id="li-rows" name="rows" rows={10} dir="auto" placeholder={'الاسم\tالشركة\tالجوال\tالمدينة\nم. أحمد\tشركة البناء المتقدم\t0501234567\tالرياض'} />
        </div>
        <div className="field">
          <label htmlFor="li-file">{t('أو ارفع ملف Excel أو CSV')}</label>
          <input id="li-file" type="file" name="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
          <small>{t('يقبل ملفات Excel (.xlsx) و CSV مباشرة، ويقرأ أول ورقة في الملف.')}</small>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="li-type">{t('نوع العملاء في الملف')}</label>
            <select id="li-type" name="type" defaultValue="">
              <option value="">{t('تلقائي (من اسم الشركة أو عمود النوع)')}</option>
              {LEAD_TYPES.map((x) => <option key={x.key} value={x.key}>{t(x.ar)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="li-city">{t('المدينة (لو ما فيه عمود مدينة)')}</label>
            <input id="li-city" name="city" placeholder={t('الرياض')} maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="li-source">{t('مصدر الداتا')}</label>
            <input id="li-source" name="source" list="lead-sources" placeholder={t('مثال: داتا جوجل ماب')} maxLength={100} />
            <datalist id="lead-sources">{LEAD_SOURCES.map((x) => <option key={x} value={x} />)}</datalist>
          </div>
        </div>
        <button className="btn" type="submit">{t('استيراد')}</button>
      </form>
    </>
  );
}
