// صفحات مفاتيح الفصل حسب الأمبير: /isolators/30-amp و60 و100 و200
// كل صفحة تعرض مفاتيح جنرال إلكتريك بنفس الأمبير (خارجي NEMA 3R وداخلي NEMA 1) مع شرح وأسئلة خاصة بالمقاس
const GE = 'ph-ge-general-electric';
const ampOf = (p) => Number((String(p.name).match(/\b(\d{2,3})\s*A\b/i) || [])[1] || 0);
const isGeSwitch = (p) => p.categoryId === GE && /safety switch/i.test(p.name);
const outdoor = (p) => /3R|outdoor/i.test(p.name);

export const AMP_SLUGS = ['30-amp', '60-amp', '100-amp', '200-amp'];
export const ampFromSlug = (slug) => (AMP_SLUGS.includes(slug) ? Number(slug.split('-')[0]) : 0);

// روابط المقاسات (تظهر في صفحة مفاتيح الفصل الرئيسية وفي كل صفحة مقاس)
export const AMP_LINKS = {
  ar: AMP_SLUGS.map((s) => [`مفتاح فصل ${s.split('-')[0]} أمبير`, `/isolators/${s}`]),
  en: AMP_SLUGS.map((s) => [`${s.split('-')[0]} A isolator`, `/isolators/${s}`]),
};

// الموديلات المتوفرة لكل مقاس (من أسماء منتجات جنرال إلكتريك في الكتالوج)
const MODELS = {
  30: { gd: ['TGN3321', 'TGN3321R'], hd: ['THN3361', 'THN3361R'] },
  60: { gd: ['TGN3322', 'TGN3322R'], hd: ['THN3362', 'THN3362R'] },
  100: { hd: ['THN3363', 'THN3363R'] },
  200: { hd: ['THN3364', 'THN3364R'] },
};

const USES = {
  30: {
    ar: ['وحدات المكيفات الخارجية والمكيفات المركزية الصغيرة', 'المضخات والمحركات الصغيرة', 'السخانات المركزية والمعدات الخفيفة'],
    en: ['Outdoor AC units and small central AC units', 'Pumps and small motors', 'Central water heaters and light equipment'],
  },
  60: {
    ar: ['المكيفات المركزية الأكبر', 'لوحات التوزيع الفرعية في الفلل والمحلات', 'المضخات والمعدات المتوسطة'],
    en: ['Larger central AC units', 'Sub-distribution boards in villas and shops', 'Pumps and medium equipment'],
  },
  100: {
    ar: ['المدخل الرئيسي للفلل والشقق الكبيرة', 'لوحات التوزيع الفرعية في المباني التجارية', 'المعدات الصناعية والتشلرات الصغيرة'],
    en: ['Main supply of villas and large apartments', 'Sub-distribution boards in commercial buildings', 'Industrial equipment and small chillers'],
  },
  200: {
    ar: ['مدخل الخدمة بعد العداد للفلل والمباني', 'اللوحة الرئيسية في العمائر والمحلات التجارية', 'المعدات الكبيرة والتشلرات'],
    en: ['Service entrance after the meter for villas and buildings', 'Main board of residential and commercial buildings', 'Large equipment and chillers'],
  },
};

function arContent(a) {
  const m = MODELS[a];
  const others = AMP_SLUGS.filter((s) => !s.startsWith(`${a}-`));
  const gd = m.gd ? ` و General Duty (${m.gd.join(' / ')})` : '';
  const duty = m.gd ? 'Heavy Duty أو General Duty' : 'Heavy Duty';
  return {
    title: `مفتاح فصل ${a} أمبير`,
    h1: `مفتاح فصل ${a} أمبير خارجي وداخلي`,
    seo: `مفتاح فصل ${a} أمبير خارجي وداخلي بدون فيوز | جنرال إلكتريك أصلي – PEXON`,
    meta: `مفتاح فصل ${a} أمبير من جنرال إلكتريك الأصلي: خارجي NEMA 3R للأماكن المكشوفة وداخلي NEMA 1، بدون فيوز (Non-Fusible)، ${duty}. متوفر في الرياض مع عرض سعر سريع وتوصيل لجميع مناطق المملكة.`,
    lead: [
      `مفتاح فصل ${a} أمبير يفصل الكهرباء يدوياً عن الجهاز أو الخط عشان الصيانة والسلامة. عندنا موديلات جنرال إلكتريك الأصلية بنسختين: خارجي بصندوق NEMA 3R يتحمل المطر والغبار، وداخلي NEMA 1 لغرف الكهرباء.`,
      `يستخدم عادة في: ${USES[a].ar.join('، ')}. الاختيار النهائي حسب حسابات الأحمال وقرار مهندس الكهرباء.`,
    ],
    table: { title: `موديلات مفتاح فصل ${a} أمبير المتوفرة`, rows: [
      ['الموديل', 'المكان', 'النوع'],
      ...m.hd.map((x) => [x, /R$/.test(x) ? 'خارجي NEMA 3R' : 'داخلي NEMA 1', 'Heavy Duty، 3 فاز، 600 فولت، بدون فيوز']),
      ...(m.gd || []).map((x) => [x, /R$/.test(x) ? 'خارجي NEMA 3R' : 'داخلي NEMA 1', 'General Duty، بدون فيوز']),
    ] },
    tipsTitle: `قبل ما تطلب مفتاح فصل ${a} أمبير`,
    tips: [
      `تأكد إن القاطع اللي يغذي الخط ما يزيد عن ${a} أمبير. لو أكبر، اختر مفتاح فصل بمقاس أعلى.`,
      'في السطح وجنب المكيفات والأماكن المكشوفة استخدم الخارجي (الموديل اللي ينتهي بحرف R).',
      'كل مفاتيح الفصل اللي نوفرها بدون فيوز، فلازم تكون الحماية من قاطع مناسب في اللوحة.',
      `Heavy Duty${gd ? ' أقوى ويتحمل الاستخدام المتكرر والأحمال التجارية، و General Duty للاستخدامات السكنية الخفيفة' : ' مصمم للاستخدام المتكرر والأحمال التجارية والصناعية'}.`,
      'التركيب بإشراف كهربائي مختص وحسب الكود الكهربائي السعودي SBC 401.',
    ],
    faq: [
      [`هل مفتاح فصل ${a} أمبير متوفر خارجي؟`, `إيه، متوفر خارجي بصندوق NEMA 3R (${m.hd.filter((x) => /R$/.test(x)).concat((m.gd || []).filter((x) => /R$/.test(x))).join(' و ')})، ومتوفر داخلي NEMA 1 بعد.`],
      [`هل مفتاح فصل ${a} أمبير بفيوز ولا بدون؟`, `الموديلات المتوفرة عندنا بدون فيوز (Non-Fusible). وظيفتها الفصل فقط، والحماية من القاطع اللي في اللوحة. إذا مشروعك يطلب نوع بفيوز (Fusible)، أرسل لنا المواصفة ونشوف لك البديل.`],
      [`هل يشتغل على 3 فاز؟`, m.gd ? `موديلات Heavy Duty (${m.hd.join(' و ')}) ثلاثية الأقطاب 600 فولت وتناسب 3 فاز. وموديلات General Duty للاستخدامات الأخف، اسألنا عن المناسب لخطك.` : `إيه، الموديلات ${m.hd.join(' و ')} ثلاثية الأقطاب 600 فولت وتناسب 3 فاز.`],
      [`وش الفرق بين مفتاح فصل ${a} أمبير والقاطع ${a} أمبير؟`, 'القاطع يحمي ويفصل تلقائياً عند زيادة الحمل أو القصر. مفتاح الفصل ما يحمي، وظيفته إنك تفصل الكهرباء بيدك بأمان وقت الصيانة، ويكون غالباً جنب الجهاز أو بعد العداد.'],
      ['هل المنتج أصلي؟', 'إيه، مفاتيح فصل جنرال إلكتريك (GE) أصلية، وتقدر تطلب عرض سعر بالكمية اللي تحتاجها.'],
      ['هل توصلون؟', 'إيه، التوصيل سريع ومجاني داخل الرياض، ونوصّل لجميع مناطق المملكة.'],
    ],
    related: [['كل مفاتيح الفصل', '/isolators'], ...others.map((s) => [`مفتاح فصل ${s.split('-')[0]} أمبير`, `/isolators/${s}`]), ['دليل اختيار مفتاح الفصل', '/blog/disconnect-switch-guide'], ['مقاس الكيبل حسب الأمبير', '/blog/cable-size-by-ampere']],
    cta: `اطلب عرض سعر لمفتاح فصل ${a} أمبير`,
  };
}

function enContent(a) {
  const m = MODELS[a];
  const others = AMP_SLUGS.filter((s) => !s.startsWith(`${a}-`));
  return {
    title: `${a} A isolator`,
    h1: `${a} amp disconnect switch, indoor and outdoor`,
    seo: `${a} Amp Disconnect Switch, Outdoor & Indoor, Non-Fused | Genuine GE – PEXON`,
    meta: `${a} amp safety switch from genuine GE: outdoor NEMA 3R and indoor NEMA 1, non-fusible, ${m.gd ? 'heavy duty or general duty' : 'heavy duty'}. In stock in Riyadh with quick quotations and delivery across Saudi Arabia.`,
    lead: [
      `A ${a} A disconnect switch lets you isolate equipment or a circuit manually for maintenance and safety. We supply genuine GE models in two versions: outdoor in a NEMA 3R enclosure that withstands rain and dust, and indoor NEMA 1 for electrical rooms.`,
      `Typical uses: ${USES[a].en.join(', ')}. The final selection follows the load calculation and the electrical engineer's decision.`,
    ],
    table: { title: `Available ${a} A models`, rows: [
      ['Model', 'Location', 'Type'],
      ...m.hd.map((x) => [x, /R$/.test(x) ? 'Outdoor NEMA 3R' : 'Indoor NEMA 1', 'Heavy duty, 3-pole, 600 V, non-fusible']),
      ...(m.gd || []).map((x) => [x, /R$/.test(x) ? 'Outdoor NEMA 3R' : 'Indoor NEMA 1', 'General duty, non-fusible']),
    ] },
    tipsTitle: `Before ordering a ${a} A isolator`,
    tips: [
      `Make sure the breaker feeding the circuit is not larger than ${a} A; if it is, choose a higher rating.`,
      'On roofs, next to AC units and in exposed places use the outdoor version (model ending in R).',
      'All switches we supply are non-fusible, so the circuit must be protected by a suitable breaker in the board.',
      'Installation by a qualified electrician in line with the Saudi Electrical Code SBC 401.',
    ],
    faq: [
      [`Is the ${a} A isolator available for outdoor use?`, `Yes, in an outdoor NEMA 3R enclosure, and also as an indoor NEMA 1 version.`],
      [`Is it fused or non-fused?`, 'The models we stock are non-fusible: they only disconnect, and protection comes from the breaker in the board. If your project needs a fusible type, send us the specification.'],
      [`Does it work on three-phase?`, `The heavy-duty models (${m.hd.join(', ')}) are 3-pole, 600 V and suit three-phase circuits.`],
      ['Do you deliver?', 'Yes, fast and free delivery within Riyadh, and delivery to all regions of Saudi Arabia.'],
    ],
    related: [['All isolators', '/isolators'], ...others.map((s) => [`${s.split('-')[0]} A isolator`, `/isolators/${s}`]), ['How to choose a disconnect switch', '/blog/disconnect-switch-guide']],
    cta: `Request a quote for a ${a} A isolator`,
  };
}

export function isolatorAmpHub(a) {
  const test = (p) => isGeSwitch(p) && ampOf(p) === a;
  return {
    path: `/isolators/${a}-amp`,
    parent: { path: '/isolators', ar: 'مفاتيح فصل', en: 'Isolators' },
    sections: [
      { key: 'outdoor', href: `/category/${GE}`, limit: 12, test: (p) => test(p) && outdoor(p),
        ar: [`مفتاح فصل ${a} أمبير خارجي (NEMA 3R)`, 'صندوق مقاوم للمطر والغبار، للسطوح وجنب المكيفات والعدادات والأماكن المكشوفة.'],
        en: [`${a} A outdoor isolators (NEMA 3R)`, 'Rain and dust resistant enclosure for roofs, next to AC units, meters and exposed locations.'] },
      { key: 'indoor', href: `/category/${GE}`, limit: 12, test: (p) => test(p) && !outdoor(p),
        ar: [`مفتاح فصل ${a} أمبير داخلي (NEMA 1)`, 'لغرف الكهرباء والمستودعات والأماكن المغلقة الجافة.'],
        en: [`${a} A indoor isolators (NEMA 1)`, 'For electrical rooms, warehouses and dry enclosed spaces.'] },
    ],
    C: { ar: arContent(a), en: enContent(a) },
  };
}
