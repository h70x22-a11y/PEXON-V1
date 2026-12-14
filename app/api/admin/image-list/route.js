import { getSession } from '@/lib/auth';
import { getCategories, getProducts, getSettings } from '@/lib/db';

export const dynamic = 'force-dynamic';

// قائمة كل صور الموقع (المنتجات والأقسام والإعدادات) عشان تنزل كملف مضغوط من لوحة التحكم. للمالك فقط.
export async function GET() {
  const s = await getSession();
  if (!s?.owner) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const [products, categories, settings] = await Promise.all([getProducts(), getCategories(), getSettings()]);
  const out = [];
  const add = (folder, name, url) => {
    if (typeof url === 'string' && url.trim()) out.push({ folder, name: String(name || '').trim(), url: url.trim() });
  };
  for (const p of products || []) {
    add('products', p.name || p.id, p.image);
    for (const [i, u] of (Array.isArray(p.images) ? p.images : []).entries()) add('products', `${p.name || p.id} ${i + 2}`, typeof u === 'string' ? u : u?.url);
  }
  for (const c of categories || []) add('categories', c.name || c.id, c.image);
  for (const [k, v] of Object.entries(settings || {})) if (typeof v === 'string' && /\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(v)) add('site', k, v);
  return Response.json({ count: out.length, items: out }, { headers: { 'Cache-Control': 'no-store' } });
}
