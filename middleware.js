import { NextResponse } from 'next/server';

// الكتالوج صار له مسار خاص: app/catalog.pdf/route.js
export async function middleware(request) {
  const { pathname, search } = request.nextUrl;
  // نسخة إنجليزية بروابط مستقلة: /en/... تعرض نفس الصفحة بالإنجليزي
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || '/';
    url.search = search;
    const h = new Headers(request.headers);
    h.set('x-pexon-lang', 'en');
    const res = NextResponse.rewrite(url, { request: { headers: h } });
    res.cookies.set('lang', 'en', { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
    return res;
  }
  return NextResponse.next();
}

export const config = { matcher: ['/en', '/en/:path*'] };
