'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import SourceTag from '@/components/SourceTag';
import { moveLeadStage } from '@/app/actions';

const PAGE = 40;

// بايب لاين العملاء المحتملين: سحب وإفلات بين المراحل
export default function LeadPipeline({ leads, stages, labels, canWrite, today }) {
  const [items, setItems] = useState(leads);
  const [over, setOver] = useState('');
  const [dragId, setDragId] = useState('');
  const [collapsed, setCollapsed] = useState([]);
  const [shown, setShown] = useState({});
  const [toast, setToast] = useState('');
  const [, start] = useTransition();
  const timer = useRef(null);

  useEffect(() => {
    try { setCollapsed(JSON.parse(localStorage.getItem('lead-pipe-collapsed') || '["lost"]')); } catch {}
  }, []);

  const rank = (l) => (l.follow === 'overdue' ? 0 : l.follow === 'today' ? 1 : l.follow === 'later' ? 2 : 3);
  const byStage = useMemo(() => {
    const m = Object.fromEntries(stages.map((s) => [s.key, []]));
    for (const l of items) (m[l.stage] || m.new).push(l);
    for (const k in m) m[k].sort((a, b) => rank(a) - rank(b) || String(a.next || '9').localeCompare(String(b.next || '9')) || String(b.updated).localeCompare(String(a.updated)));
    return m;
  }, [items, stages]);

  const flash = (msg) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 3000);
  };

  const move = (id, to) => {
    const l = items.find((x) => x.id === id);
    if (!l || l.stage === to || !canWrite) return;
    const from = l.stage;
    setItems((list) => list.map((x) => (x.id === id ? { ...x, stage: to } : x)));
    start(async () => {
      try {
        const res = await moveLeadStage(id, to);
        if (!res?.ok) throw new Error('x');
        flash(`${labels.moved}: ${l.title} ← ${stages.find((s) => s.key === to)?.label}`);
      } catch {
        setItems((list) => list.map((x) => (x.id === id ? { ...x, stage: from } : x)));
        flash(labels.failed);
      }
    });
  };

  const toggle = (key) => setCollapsed((c) => {
    const next = c.includes(key) ? c.filter((k) => k !== key) : [...c, key];
    try { localStorage.setItem('lead-pipe-collapsed', JSON.stringify(next)); } catch {}
    return next;
  });

  return (
    <div className="pipe-wrap">
      <div className="pipe">
        {stages.map((s) => {
          const list = byStage[s.key] || [];
          const isCol = collapsed.includes(s.key);
          const lim = shown[s.key] || PAGE;
          const due = list.filter((l) => l.follow === 'overdue' || l.follow === 'today').length;
          return (
            <section
              key={s.key}
              className={`pipe-col${isCol ? ' collapsed' : ''}${over === s.key ? ' over' : ''}`}
              onDragOver={(e) => { if (!dragId) return; e.preventDefault(); if (over !== s.key) setOver(s.key); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(''); }}
              onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain') || dragId; setOver(''); setDragId(''); move(id, s.key); }}
            >
              <header className="pipe-head" style={{ '--c': s.color }}>
                <button type="button" className="pipe-toggle" onClick={() => toggle(s.key)} title={isCol ? labels.expand : labels.collapse}>
                  <i />
                  <span className="pipe-name">{s.label}</span>
                  <span className="pipe-count">{list.length.toLocaleString('en')}</span>
                </button>
              </header>
              {!isCol ? (
                <>
                  <div className="pipe-list">
                    {list.length ? list.slice(0, lim).map((l) => (
                      <article
                        key={l.id}
                        className={`pipe-card lead-card${dragId === l.id ? ' dragging' : ''}${l.consent === 'no' ? ' optout' : ''}`}
                        draggable={canWrite}
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', l.id); e.dataTransfer.effectAllowed = 'move'; setDragId(l.id); }}
                        onDragEnd={() => { setDragId(''); setOver(''); }}
                      >
                        <div className="pc-top">
                          <Link href={`/admin/leads/${l.id}`} className="pc-name" style={{ marginTop: 0 }}>{l.title}</Link>
                          {l.follow === 'overdue' ? <span className="lc-due late">{labels.overdue}</span> : l.follow === 'today' ? <span className="lc-due today">{labels.today}</span> : null}
                        </div>
                        {l.sub ? <div className="pc-company">{l.sub}</div> : null}
                        <div className="lc-tags">
                          <span>{l.typeLabel}</span>
                          {l.city ? <span>{l.city}</span> : null}
                          {l.source ? <span><SourceTag source={l.source} iconOnly /></span> : null}
                          {l.consent === 'yes' ? <span className="ok">{labels.consentYes}</span> : l.consent === 'no' ? <span className="no">{labels.consentNo}</span> : null}
                        </div>
                        <div className="pc-foot">
                          <span dir="ltr">{l.phonePretty}</span>
                          {canWrite ? (
                            <select className="pc-move" value={l.stage} aria-label={labels.moveTo} onChange={(e) => move(l.id, e.target.value)}>
                              {stages.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                            </select>
                          ) : null}
                        </div>
                        {l.next ? <div className={`lc-next ${l.follow}`}>{labels.next}: {l.next}</div> : null}
                      </article>
                    )) : <p className="pipe-empty">{labels.empty}</p>}
                    {list.length > lim ? (
                      <button type="button" className="btn small ghost" onClick={() => setShown((m) => ({ ...m, [s.key]: lim + PAGE }))}>
                        {labels.more} ({(list.length - lim).toLocaleString('en')})
                      </button>
                    ) : null}
                  </div>
                  <footer className="pipe-foot">
                    <span><b>{list.length.toLocaleString('en')}</b> {labels.leads}</span>
                    {due ? <span className="lc-foot-due"><b>{due}</b> {labels.dueNow}</span> : null}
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
