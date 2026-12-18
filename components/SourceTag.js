import { sourceIcon } from '@/lib/leads';

// شارة مصدر الداتا: أيقونة رسمية (جوجل ماب / كلود) تُحمّل من خوادم جوجل، أو إيموجي للمصادر الثانية
const OFFICIAL_ICONS = {
  gmaps: 'https://www.google.com/s2/favicons?domain=maps.google.com&sz=32',
  claude: 'https://www.google.com/s2/favicons?domain=claude.ai&sz=32',
};

export default function SourceTag({ source, iconOnly = false }) {
  if (!source) return null;
  const icon = sourceIcon(source);
  return (
    <span className="src-tag" title={source}>
      {OFFICIAL_ICONS[icon]
        ? <img src={OFFICIAL_ICONS[icon]} alt="" width={16} height={16} style={{ verticalAlign: '-3px' }} loading="lazy" referrerPolicy="no-referrer" />
        : <span aria-hidden="true">{icon}</span>}
      {iconOnly ? null : <span> {source}</span>}
    </span>
  );
}
