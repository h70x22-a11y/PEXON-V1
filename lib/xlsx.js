import { inflateRawSync } from 'zlib';

// قارئ مبسّط لملفات Excel (.xlsx) بدون مكتبات: يفك الـ zip ويقرأ أول ورقة ويرجعها نص مفصول بتاب
function unzip(buf) {
  // نلقى نهاية الدليل المركزي
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ملف Excel غير صالح.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    files[name] = { method, csize, local };
    p += 46 + nameLen + extraLen + commentLen;
  }
  return (name) => {
    const f = files[name];
    if (!f) return null;
    const lp = f.local;
    const start = lp + 30 + buf.readUInt16LE(lp + 26) + buf.readUInt16LE(lp + 28);
    const data = buf.subarray(start, start + f.csize);
    return (f.method === 8 ? inflateRawSync(data) : data).toString('utf8');
  };
}

const unesc = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&amp;/g, '&');

const colIndex = (ref) => {
  const letters = String(ref).replace(/[0-9]/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

export function xlsxToText(buffer) {
  const read = unzip(Buffer.from(buffer));
  // أول ورقة حسب ترتيب المصنف
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const wb = read('xl/workbook.xml');
  const rels = read('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const rid = (wb.match(/<sheet\b[^>]*r:id="([^"]+)"/) || [])[1];
    const target = rid && (rels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`)) || [])[1];
    if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  }
  const sheet = read(sheetPath);
  if (!sheet) throw new Error('ما لقينا ورقة بيانات في الملف.');
  const ssXml = read('xl/sharedStrings.xml') || '';
  const shared = [...ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) =>
    unesc([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))
  );
  const rows = [];
  for (const rm of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const body = cm[2] || '';
      const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
      const type = (attrs.match(/\bt="([^"]+)"/) || [])[1];
      let v = '';
      if (type === 's') v = shared[Number((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1])] || '';
      else if (type === 'inlineStr') v = unesc([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
      else {
        v = unesc((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || '');
        // أرقام الجوال المحفوظة كرقم: 5.01234567E8 → 501234567
        if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(v)) { const n = Number(v); if (Number.isFinite(n) && Math.abs(n) >= 1e6) v = String(Math.round(n)); }
      }
      const idx = ref ? colIndex(ref) : cells.length;
      cells[idx] = String(v).replace(/[\t\r\n]+/g, ' ').trim();
    }
    if (cells.some((c) => c)) rows.push(Array.from(cells, (c) => c || '').join('\t'));
  }
  return rows.join('\n');
}
