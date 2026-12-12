import Link from 'next/link';
import { requirePerm } from '@/lib/auth';
import Flash from '@/components/Flash';
import LeadFields from '@/components/LeadFields';
import { createLead } from '@/app/actions';
import { adminT } from '@/lib/adminLang';

export default async function NewLead({ searchParams }) {
  const { t } = await adminT();
  await requirePerm('leads:write');
  const sp = await searchParams;
  return (
    <>
      <div className="crumbs"><Link href="/admin/leads">{t('العملاء المحتملين')}</Link> / {t('عميل جديد')}</div>
      <h1>{t('عميل محتمل جديد')}</h1>
      <Flash params={sp} />
      <form action={createLead} className="panel">
        <LeadFields t={t} />
        <button className="btn" type="submit">{t('حفظ العميل')}</button>
      </form>
    </>
  );
}
