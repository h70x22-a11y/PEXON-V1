'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { moveQuoteStatus } from '@/app/actions';

const qtyOf = (items) => (items || []).reduce((n, it) => n + (Number(it.qty) || 0), 0);
const fmt = (n) => Number(n || 0).toLocaleString('en');

// لوحة البايب لاين: كل مرحلة عمود، وكل طلب بطاقة تنسحب بين الأعمدة
export default function QuotePipeline({ quotes, statuses, labels, canWrite, locale }) {
  const [items, setItems] = useState(() => quotes.map((q) => ({ ...q, status: q.status || 'new' })));
  const [over, setOver] = useState('');
  const [dragId, setDragId] = useState('');
  const [collapsed, setCollapsed] = useState([]);
  useEffect(() => {
    try { setCollapsed(JSON.parse(localStorage.getItem('pipeline-collapsed') || '[]')); } catch {}
  }, []);
  const [toast, setToast] = useState('');
  const [, start] = useTransition();
  const toastTimer = useRef(null);

  const byStatus = useMemo(() => {
    const m = Object.fromEntries(statuses.map((s) => [s.key, []]));
    for (const q of items) (m[q.status] || m.new).push(q);
    for (const k in m) m[k].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return m;
  }, [items, statuses]);

  const flash = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  };

  const move = (id, to) => {
    const q = items.find((x) => x.id === id);
    if (!q || q.status === to || !canWrite) return;
    const from = q.status;
    setItems((list) => list.map((x) => (x.id === id ? { ...x, status: to } : x)));
    start(async () => {
      try {
        const res = await moveQuoteStatus(id, to);
        if (!res?.ok) throw new Error(res?.error || 'error');
        const st = statuses.find((s) => s.key === to);
        flash(`${labels.moved} ${q.number || ''} ← ${st?.label || to}`);
      } catch (e) {
        setItems((list) => list.map((x) => (x.id === id ? { ...x, status: from } : x)));
        flash(labels.failed);
      }
    });
  };

  const toggle = (key) => {
    setCollapsed((c) => {
      const next = c.includes(key) ? c.filter((k) => k !== key) : [...c, key];
      try { localStorage.setItem('pipeline-collapsed', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const date = (iso) => {
    try { return new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }); } catch { return ''; }
  };

  return (
    <div className="pipe-wrap">
      <div className="pipe">
        {statuses.map((s) => {
          const list = byStatus[s.key] || [];
          const isCol = collapsed.includes(s.key);
          const totalItems = list.reduce((n, q) => n + (q.items?.length || 0), 0);
          const totalQty = list.reduce((n, q) => n + qtyOf(q.items), 0);
          return (
            <section
              key={s.key}
              className={`pipe-col${isCol ? ' collapsed' : ''}${over === s.key ? ' over' : ''}`}
              onDragOver={(e) => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== s.key) setOver(s.key); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(''); }}
              onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain') || dragId; setOver(''); setDragId(''); move(id, s.key); }}
            >
              <header className="pipe-head" style={{ '--c': s.color }}>
                <button type="button" className="pipe-toggle" onClick={() => toggle(s.key)} title={isCol ? labels.expand : labels.collapse}>
                  <i />
                  <span className="pipe-name">{s.label}</span>
                  <span className="pipe-count">{list.length}</span>
                </button>
              </header>
              {!isCol ? (
                <>
                  <div className="pipe-list">
                    {list.length ? list.map((q) => (
                      <article
                        key={q.id}
                        className={`pipe-card${dragId === q.id ? ' dragging' : ''}`}
                        draggable={canWrite}
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', q.id); e.dataTransfer.effectAllowed = 'move'; setDragId(q.id); }}
                        onDragEnd={() => { setDragId(''); setOver(''); }}
                      >
                        <div className="pc-top">
                          <Link href={`/admin/quotes/${q.id}`} className="pc-num"><bdi>{q.number || labels.quote}</bdi></Link>
                          <span className="pc-src">{q.sourceLabel}</span>
                        </div>
                        <Link href={`/admin/quotes/${q.id}`} className="pc-name">{q.name || q.customer}</Link>
                        {q.company ? <div className="pc-company">{q.company}</div> : null}
                        {q.phone ? <div className="pc-company"><bdi dir="ltr">{q.phone}</bdi></div> : null}
                        <dl className="pc-meta">
                          <div><dt>{labels.items}</dt><dd>{fmt(q.items?.length || 0)}</dd></div>
                          <div><dt>{labels.qty}</dt><dd>{fmt(qtyOf(q.items))}</dd></div>
                        </dl>
                        <div className="pc-foot">
                          <span>{date(q.date)}</span>
                          {canWrite ? (
                            <select
                              className="pc-move"
                              value={q.status}
                              aria-label={labels.moveTo}
                              onChange={(e) => move(q.id, e.target.value)}
                            >
                              {statuses.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                            </select>
                          ) : null}
                        </div>
                      </article>
                    )) : <p className="pipe-empty">{labels.empty}</p>}
                  </div>
                  <footer className="pipe-foot">
                    <span><b>{fmt(totalItems)}</b> {labels.items}</span>
                    <span><b>{fmt(totalQty)}</b> {labels.qty}</span>
                  </footer>
                </>
              ) : null}
            </section>
          );
        })}
      </div>
      {toast ? <div className="pipe-toast" role="status">{toast}</div> : null}
    </div>
  );
}
