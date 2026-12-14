import { getCatalogUrl } from '@/lib/catalogUrl';
import { isOwnBlob } from '@/lib/blobHost';

// يعرض الكتالوج على رابط الموقع نفسه (pexon.sa/catalog.pdf) ويبقى العنوان كما هو.
// كل طلب يجيب الملف من مخزننا مباشرة، وممنوع الكاش (no-store) عشان ما ينحفظ جزء من الملف ويطلع خربان.
export const runtime = 'edge';
export const dynamic = 'force-dynamic';

async function serve(request, method) {
  const url = await getCatalogUrl();
  if (!url || !isOwnBlob(url) || !new URL(url).pathname.toLowerCase().endsWith('.pdf')) {
    return Response.redirect(new URL('/products', request.url), 307);
  }
  const range = request.headers.get('range');
  const up = await fetch(url, { method, headers: range ? { Range: range } : {}, cache: 'no-store' });
  if (!up.ok && up.status !== 206) return Response.redirect(new URL('/products', request.url), 307);

  const h = new Headers();
  h.set('Content-Type', 'application/pdf');
  h.set('Content-Disposition', 'inline; filename="PEXON_Product_Catalog_2026.pdf"');
  h.set('X-Content-Type-Options', 'nosniff');
  // الملف الكامل يحفظه متصفح العميل يوم (private: ما ينحفظ في كاش Vercel)، فالفتح الثاني فوري.
  // الأجزاء (206) ما تنحفظ أبداً.
  h.set('Cache-Control', up.status === 200 ? 'private, max-age=86400' : 'no-store');
  h.set('Accept-Ranges', 'bytes');
  for (const k of ['content-length', 'content-range', 'etag', 'last-modified']) {
    const v = up.headers.get(k);
    if (v) h.set(k, v);
  }
  return new Response(method === 'HEAD' ? null : up.body, { status: up.status, headers: h });
}

export function GET(request) {
  return serve(request, 'GET');
}
export function HEAD(request) {
  return serve(request, 'HEAD');
}
