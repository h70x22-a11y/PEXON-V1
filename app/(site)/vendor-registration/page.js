import Link from 'next/link';
import { getLang, t } from '@/lib/i18n';
import { PROCUREMENT_EMAIL, VENDOR_FORM_URL } from '@/lib/contactEmails';

export async function generateMetadata() {
  return { title: t(await getLang()).vendorTitle };
}

export default async function VendorPage() {
  const lang = await getLang();
  const tr = t(lang);
  const v = tr.vendor;

  return (
    <>
      <div className="page-head">
        <div className="container">
          <div className="crumbs"><Link href="/">{tr.home}</Link> / {tr.vendorTitle}</div>
          <h1>{tr.vendorTitle}</h1>
          <p className="muted">{v.intro}</p>
        </div>
      </div>
      <section className="section" style={{ paddingTop: 32 }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <div className="panel" style={{ display: 'grid', gap: 24, justifyItems: 'start' }}>
            <div>
              <div className="muted">{v.emailLabel}</div>
              <a href={`mailto:${PROCUREMENT_EMAIL}`} style={{ fontWeight: 600, fontSize: '1.15rem' }}>
                <bdi>{PROCUREMENT_EMAIL}</bdi>
              </a>
            </div>
            <a className="btn" href={`${VENDOR_FORM_URL}?lang=${lang}`} target="_blank" rel="noopener noreferrer">
              {v.register}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
