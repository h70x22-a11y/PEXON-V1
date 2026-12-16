import { NextResponse } from 'next/server';
import { pushWaEvent, validSignature, verifyToken } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

// تحقق ميتا من الرابط عند تفعيل الويبهوك
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const token = verifyToken();
  if (p.get('hub.mode') === 'subscribe' && token && p.get('hub.verify_token') === token) {
    return new NextResponse(p.get('hub.challenge') || '', { status: 200 });
  }
  return new NextResponse('forbidden', { status: 403 });
}

// الرسائل والأحداث: نتأكد من توقيع ميتا ثم نحفظها
export async function POST(req) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get('x-hub-signature-256'))) {
    return new NextResponse('bad signature', { status: 401 });
  }
  try {
    const body = JSON.parse(raw);
    for (const entry of body.entry || []) {
      for (const ch of entry.changes || []) {
        await pushWaEvent({ waba: entry.id, field: ch.field, value: ch.value });
      }
    }
  } catch {}
  return NextResponse.json({ ok: true });
}
