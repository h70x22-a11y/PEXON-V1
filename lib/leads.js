// العملاء المحتملين (مقاولين ومطورين): المراحل والأنواع وأدوات الأرقام

export const LEAD_STAGES = [
  { key: 'new', ar: 'جديد', color: '#94a3b8' },
  { key: 'contacted', ar: 'تم التواصل', color: '#37b6ff' },
  { key: 'interested', ar: 'مهتم', color: '#f2a541' },
  { key: 'catalog', ar: 'أُرسل الكتالوج', color: '#7c5cff' },
  { key: 'quote', ar: 'طلب عرض سعر', color: '#0ea5e9' },
  { key: 'customer', ar: 'صار عميل', color: '#16a34a' },
  { key: 'lost', ar: 'غير مهتم', color: '#9aa3af' },
];
export const stageOf = (key) => LEAD_STAGES.find((s) => s.key === key) || LEAD_STAGES[0];
export const stageIndex = (key) => Math.max(0, LEAD_STAGES.findIndex((s) => s.key === key));

export const LEAD_TYPES = [
  { key: 'contractor', ar: 'مقاول' },
  { key: 'developer', ar: 'مطوّر عقاري' },
  { key: 'engineer', ar: 'مكتب هندسي / استشاري' },
  { key: 'electrician', ar: 'فني / مقاول كهرباء' },
  { key: 'other', ar: 'أخرى' },
];
// مصادر الداتا: اقتراحات جاهزة، وكل مصدر له أيقونة (gmaps / claude = الأيقونة الرسمية من موقعهم)
export const LEAD_SOURCES = ['داتا بيوت', 'داتا جوجل ماب', 'داتا دليل المقاولات', 'واتساب', 'الموقع', 'إضافة يدوية'];
const SRC_ICONS = [[/جوجل|قوقل|google|maps?/i, 'gmaps'], [/بيوت/, '🏠'], [/كلود|claude|دليل|مقاولات/i, 'claude'], [/واتس|whats/i, '💬'], [/موقع|website/i, '🌐'], [/يدوي|manual/i, '✍️'], [/معرض/, '🏛️']];
export const sourceIcon = (s) => (SRC_ICONS.find(([re]) => re.test(String(s || ''))) || [null, '📁'])[1];
export const typeOf = (key) => LEAD_TYPES.find((s) => s.key === key) || LEAD_TYPES[LEAD_TYPES.length - 1];

// الموافقة على التواصل التسويقي
export const CONSENT = [
  { key: 'unknown', ar: 'لم يُسأل', color: '#94a3b8' },
  { key: 'yes', ar: 'وافق', color: '#16a34a' },
  { key: 'no', ar: 'لا تتواصل', color: '#dc2626' },
];
export const consentOf = (key) => CONSENT.find((s) => s.key === key) || CONSENT[0];

export const ACTIVITY_TYPES = [
  { key: 'call', ar: 'اتصال', icon: '📞' },
  { key: 'whatsapp', ar: 'واتساب', icon: '💬' },
  { key: 'email', ar: 'إيميل', icon: '📧' },
  { key: 'meeting', ar: 'زيارة / اجتماع', icon: '🤝' },
  { key: 'note', ar: 'ملاحظة', icon: '📝' },
  { key: 'system', ar: 'تحديث', icon: '⚙️' },
];
export const activityOf = (key) => ACTIVITY_TYPES.find((s) => s.key === key) || ACTIVITY_TYPES[4];

// حد الرسائل اليومي عشان ما ينحظر رقم الواتساب
export const WA_DAILY_LIMIT = 20;

// تحويل أي صيغة رقم سعودي إلى 9665XXXXXXXX (وأي رقم دولي يبقى بأرقامه)
export function normalizePhone(raw) {
  let d = String(raw || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^0-9+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (/^05\d{8}$/.test(d)) d = '966' + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = '966' + d;
  else if (/^9660\d{9}$/.test(d)) d = '966' + d.slice(4);
  return d.length >= 9 && d.length <= 15 ? d : '';
}

// للموظفين: يظهر آخر 4 أرقام بس
export const maskPhone = (p) => {
  const d = String(p || '');
  return d.length > 4 ? `${/^9665/.test(d) ? '05X' : '+…'} XXX ${d.slice(-4)}` : '';
};

export const prettyPhone = (p) => {
  const d = String(p || '');
  return /^9665\d{8}$/.test(d) ? `0${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : d ? `+${d}` : '';
};

// الرسالة الجاهزة للواتساب (المستخدم يرسلها بنفسه لشخص واحد)
export function waTemplate(lead) {
  const who = lead.name ? ` ${lead.name}` : '';
  const team = !lead.name && lead.company ? `\nأسعد الله أوقاتكم فريق ${lead.company}.` : '\nأسعد الله أوقاتكم.';
  return `السلام عليكم ورحمة الله وبركاته${who}،${team}\nنتواصل معكم من بيكسون PEXON، متخصصين في توريد المواد الكهربائية للمشاريع، بعلامات تجارية متنوعة.\nلو عندكم مشروع حالي أو قادم، يسعدنا نخدمكم بعرض سعر سريع وتوصيل لجميع مناطق المملكة.\nتحبون نرسل لكم الكتالوج؟`;
}

export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

export const riyadhDay = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });

// حالة المتابعة: متأخر / اليوم / قادم / بدون
export function followState(lead, today = riyadhDay()) {
  if (!lead.nextFollowUp || ['customer', 'lost'].includes(lead.stage) || lead.consent === 'no') return '';
  if (lead.nextFollowUp < today) return 'overdue';
  if (lead.nextFollowUp === today) return 'today';
  return 'later';
}

// تحليل نص ملصوق من Excel (أعمدة بتاب) أو ملف CSV
const HEADERS = {
  name: ['name', 'full name', 'contact name', 'contact person', 'person', 'الاسم', 'اسم', 'الاسم الكامل', 'اسم الشخص', 'اسم المسؤول', 'المسؤول', 'الشخص'],
  company: ['company', 'company name', 'company_name', 'companyname', 'organization', 'organisation', 'business', 'business name', 'الشركة', 'شركة', 'اسم الشركة', 'المؤسسة', 'اسم المؤسسة', 'المنشأة', 'اسم المنشأة'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'contact number', 'contact no', 'tel', 'telephone', 'number', 'whatsapp', 'الجوال', 'جوال', 'رقم الجوال', 'الهاتف', 'رقم', 'رقم الهاتف', 'رقم التواصل', 'التواصل', 'واتساب', 'الواتساب'],
  email: ['email', 'e-mail', 'mail', 'البريد', 'الإيميل', 'الايميل', 'البريد الإلكتروني'],
  city: ['city', 'location', 'region', 'المدينة', 'مدينة', 'المنطقة', 'الموقع'],
  type: ['type', 'category', 'النوع', 'نوع', 'التصنيف', 'النشاط'],
  notes: ['notes', 'note', 'comments', 'ملاحظات', 'ملاحظة'],
};
const TYPE_WORDS = [
  ['developer', /مطور|تطوير|develop|real estate|عقار|estates|properties/i],
  ['engineer', /هندس|استشار|consult|engineer/i],
  ['electrician', /كهرب|electric/i],
  ['contractor', /مقاول|contract|مقاولات/i],
];
export const guessType = (s) => (TYPE_WORDS.find(([, re]) => re.test(String(s || ''))) || ['other'])[0];

function splitLine(line, sep) {
  if (sep === '\t') return line.split('\t');
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parseLeadRows(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const first = splitLine(lines[0], sep).map((c) => c.trim().toLowerCase().replace(/\s+/g, ' '));
  const map = {};
  first.forEach((h, i) => {
    for (const [k, words] of Object.entries(HEADERS)) if (map[k] === undefined && words.includes(h)) map[k] = i;
  });
  const firstHasPhone = splitLine(lines[0], sep).some((c) => normalizePhone(c));
  const hasHeader = !firstHasPhone && (Object.keys(map).length > 0 || first.some((h) => h === 'contact' || h === 'جهة الاتصال'));
  if (hasHeader && map.phone === undefined) {
    // نلقى عمود الأرقام من البيانات نفسها (مثل عمود اسمه Contact)
    const sample = lines.slice(1, 51).map((l) => splitLine(l, sep));
    let best = -1, bestN = 0;
    first.forEach((_, i) => {
      if (Object.values(map).includes(i)) return;
      const n = sample.filter((c) => normalizePhone(c[i])).length;
      if (n > bestN) { best = i; bestN = n; }
    });
    if (best >= 0) map.phone = best;
  }
  const rows = (hasHeader ? lines.slice(1) : lines).map((l) => splitLine(l, sep).map((c) => c.trim()));
  return rows.map((cells) => {
    let r;
    if (hasHeader) {
      r = Object.fromEntries(Object.entries(map).map(([k, i]) => [k, cells[i] || '']));
    } else {
      // بدون عناوين: نلقى عمود الرقم تلقائياً، وأول نص قبله الاسم، والثاني الشركة
      const pi = cells.findIndex((c) => normalizePhone(c));
      const others = cells.filter((_, i) => i !== pi && cells[i]);
      const rest = pi >= 0 ? cells[pi].replace(/[+0-9٠-٩()\-\s]{7,}/g, ' ').trim() : '';
      if (rest) others.unshift(rest);
      r = { phone: pi >= 0 ? cells[pi] : '', name: others[0] || '', company: others[1] || '', city: others[2] || '' };
    }
    return r;
  });
}
