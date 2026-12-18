import { clientIp, getSession } from '@/lib/auth';
import { getLeads, logActivity } from '@/lib/db';
import { normalizePhone, stageOf, typeOf } from '@/lib/leads';

export const dynamic = 'force-dynamic';

const norm = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
// نص vCard: نهرّب الفواصل والفواصل المنقوطة والأسطر
const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, ' ').replace(/[,;]/g, (c) => `\\${c}`).trim();

// يصدّر العملاء المحتملين كملف جهات اتصال (vcf) عشان تطلع أسماءهم في الواتساب بعد ما ينضاف الملف للجوال.
// للمالك فقط لأن فيه الأرقام كاملة، ويحترم نفس فلاتر صفحة العملاء.
export async function GET(request) {
  const s = await getSession();
  if (!s?.owner) return new Response('unauthorized', { status: 401 });
  const sp = new URL(request.url).searchParams;
  const q = norm(sp.get('q') || '');
  const type = sp.get('type') || '';
  const city = sp.get('city') || '';
  const src = sp.get('src') || '';
  const stage = sp.get('stage') || '';

  const leads = (await getLeads())
    .filter((l) => (!type || l.type === type) && (!city || l.city === city) && (!stage || l.stage === stage) && (!src || (src === '__none' ? !l.source : l.source === src)))
    .filter((l) => !q || norm([l.name, l.company, l.phone, l.email, l.city, l.notes, l.source].join(' ')).includes(q))
    .filter((l) => normalizePhone(l.phone));

  const cards = leads.map((l) => {
    const company = l.company || l.name || '';
    const display = l.name && l.company ? `${l.name} - ${l.company}` : company;
    const phone = `+${normalizePhone(l.phone)}`;
    return [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${esc(display)}`,
      `N:${esc(display)};;;;`,
      company ? `ORG:${esc(company)}` : '',
      `TEL;TYPE=CELL:${phone}`,
      l.email ? `EMAIL:${esc(l.email)}` : '',
      `NOTE:${esc(`PEXON - ${typeOf(l.type).ar} - ${stageOf(l.stage).ar}${l.city ? ` - ${l.city}` : ''}`)}`,
      'END:VCARD',
    ].filter(Boolean).join('\r\n');
  });

  await logActivity({ userId: s.id, name: s.name, section: 'leads', action: 'export', what: `تصدير جهات اتصال (${cards.length})`, ip: await clientIp() });

  return new Response(cards.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="pexon-leads-${new Date().toISOString().slice(0, 10)}.vcf"`,
      'Cache-Control': 'no-store',
    },
  });
}
