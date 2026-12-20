import { notFound } from 'next/navigation';
import HubPage, { hubMetadata } from '@/components/HubPage';
import { AMP_SLUGS, ampFromSlug, isolatorAmpHub } from '@/lib/isolatorAmps';

// صفحات مفتاح فصل 30 و60 و100 و200 أمبير
export const dynamicParams = false;
export function generateStaticParams() {
  return AMP_SLUGS.map((amp) => ({ amp }));
}

export async function generateMetadata({ params }) {
  const a = ampFromSlug((await params).amp);
  return a ? hubMetadata(isolatorAmpHub(a)) : {};
}

export default async function Page({ params }) {
  const a = ampFromSlug((await params).amp);
  if (!a) notFound();
  return <HubPage cfg={isolatorAmpHub(a)} />;
}
