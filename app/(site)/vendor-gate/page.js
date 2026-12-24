import Link from 'next/link';
import Image from 'next/image';
import { getLang, t } from '@/lib/i18n';
import { PROCUREMENT_EMAIL, VENDOR_FORM_URL } from '@/lib/contactEmails';

// برج المملكة، نسخة معدلة الألوان من صورة Hala AlGhanim (@hala097) بترخيص Unsplash المجاني
// https://unsplash.com/photos/f5ZB0LHwi0s
const PHOTO = '/vendor-gate-tower.jpg';

export async function generateMetadata() {
  const tr = t(await getLang());
  return { title: tr.vendorTitle, description: tr.vendor.intro };
}

export default async function VendorPage() {
  const lang = await getLang();
  const tr = t(lang);
  const v = tr.vendor;

  return (
    <>
    <section className="vgate">
      <div className="vgate-photo">
        <Image src={PHOTO} alt={v.photoAlt} width={960} height={1200} priority quality={90} sizes="(max-width: 800px) 100vw, 35vw" />
      </div>
      <div className="vgate-body">
        <h1>{tr.vendorTitle}</h1>
        <p>{v.intro}</p>
        <a className="vgate-btn" href={`${VENDOR_FORM_URL}?lang=${lang}`} target="_blank" rel="noopener noreferrer">
          {v.register}
        </a>
        <div className="vgate-mail">
          {v.emailLabel}: <a href={`mailto:${PROCUREMENT_EMAIL}`}><bdi>{PROCUREMENT_EMAIL}</bdi></a>
        </div>
      </div>
    </section>
    <div className="container vgate-crumbs"><Link href="/">{tr.home}</Link> <span aria-hidden="true">›</span> <span className="muted">{tr.vendorTitle}</span></div>
    </>
  );
}
