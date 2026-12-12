import Link from 'next/link';
import { requirePerm } from '@/lib/auth';
import Flash from '@/components/Flash';
import { importLeads } from '@/app/actions';
import { adminT } from '@/lib/adminLang';
import { LEAD_TYPES } from '@/lib/leads';

export default async function ImportLeads({ searchParams }) {
  const { t } = await adminT();
  await requirePerm('leads:write');
  const sp = await searchParams;
  return (
    <>
      <div className="crumbs"><Link href="/admin/leads">{t('العملاء المحتملين')}</Link> / {t('استيراد')}</div>
      <h1>{t('استيراد العملاء المحتملين')}</h1>
      <Flash params={sp} />

      <div className="panel" style={{ marginBottom: 18 }}>
        <h2>{t('أسهل طريقة: نسخ ولصق من Excel')}</h2>
        <ol className="lead-steps">
          <li>{t('افتح ملف Excel وحدد الأعمدة مع صف العناوين (الاسم، الشركة، الجوال، المدينة...).')}</li>
          <li>{t('انسخها (Ctrl + C) والصقها في المربع تحت (Ctrl + V).')}</li>
          <li>{t('اضغط استيراد. النظام يتعرف على الأعمدة، ويحوّل الأرقام لصيغة 966، ويتجاهل المكرر والأرقام الغلط.')}</li>
        </ol>
        <p className="muted" style={{ marginBottom: 0 }}>{t('العناوين المفهومة: الاسم، الشركة، الجوال، الإيميل، المدينة، النوع، ملاحظات (بالعربي أو الإنجليزي). لو ما فيه عناوين، يلقى عمود الرقم تلقائياً.')}</p>
      </div>

      <form action={importLeads} className="panel">
        <div className="field">
          <label htmlFor="li-rows">{t('الصق البيانات هنا')}</label>
          <textarea id="li-rows" name="rows" rows={10} dir="auto" placeholder={'الاسم\tالشركة\tالجوال\tالمدينة\nم. أحمد\tشركة البناء المتقدم\t0501234567\tالرياض'} />
        </div>
        <div className="field">
          <label htmlFor="li-file">{t('أو ارفع ملف CSV')}</label>
          <input id="li-file" type="file" name="file" accept=".csv,.txt,text/csv" />
          <small>{t('من Excel: ملف ← حفظ باسم ← CSV UTF-8.')}</small>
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
            <label htmlFor="li-source">{t('مصدر الأرقام')}</label>
            <input id="li-source" name="source" placeholder={t('مثال: معرض البناء، قائمة عملاء سابقين')} maxLength={100} />
          </div>
        </div>
        <button className="btn" type="submit">{t('استيراد')}</button>
      </form>
    </>
  );
}
