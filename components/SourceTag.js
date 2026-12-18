import { sourceIcon } from '@/lib/leads';

// شارة مصدر الداتا: أيقونة جوجل ماب الرسمية (من خوادم جوجل) أو إيموجي للمصادر الثانية
const GMAPS_ICON = 'https://www.google.com/s2/favicons?domain=maps.google.com&sz=32';

export default function SourceTag({ source, iconOnly = false }) {
  if (!source) return null;
  const icon = sourceIcon(source);
  return (
    <span className="src-tag" title={source}>
      {icon === 'gmaps'
        ? <img src={GMAPS_ICON} alt="" width={16} height={16} style={{ verticalAlign: '-3px' }} loading="lazy" referrerPolicy="no-referrer" />
        : <span aria-hidden="true">{icon}</span>}
      {iconOnly ? null : <span> {source}</span>}
    </span>
  );
}
