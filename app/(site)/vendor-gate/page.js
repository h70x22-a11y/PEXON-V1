import Link from 'next/link';
import Image from 'next/image';
import { getLang, t } from '@/lib/i18n';
import { PROCUREMENT_EMAIL, VENDOR_FORM_URL } from '@/lib/contactEmails';

// صورة خاصة ببيكسون
const PHOTO = '/vendor-gate-full.jpg';

export async function generateMetadata() {
  const tr = t(await getLang());
  return { title: tr.vendorTitle, description: tr.vendor.intro };
}

export default async function VendorPage() {
  const lang = await getLang();
  const tr = t(lang);
  const v = tr.vendor;

  return (
    <section className="vgate">
      <div className="vgate-photo">
        <Image src={PHOTO} alt={v.photoAlt} width={1320} height={2346} priority quality={90} sizes="(max-width: 800px) 100vw, 420px" />
      </div>
      <div className="vgate-body">
        <div className="vgate-crumbs"><Link href="/">{tr.home}</Link> / {tr.vendorTitle}</div>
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
  );
}
