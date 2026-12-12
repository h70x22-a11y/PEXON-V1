'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { addLeadActivity, logLeadWhatsapp } from '@/app/actions';

const addDays = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
};

// أزرار التواصل السريع + تسجيل التحديث + موعد المتابعة
export default function LeadActions({ lead, waUrl, callUrl, labels, waCount, waLimit }) {
  const router = useRouter();
  const [type, setType] = useState('call');
  const [note, setNote] = useState('');
  const [next, setNext] = useState(lead.nextFollowUp || '');
  const [msg, setMsg] = useState('');
  const [count, setCount] = useState(waCount);
  const [pending, start] = useTransition();
  const blocked = lead.consent === 'no';

  const save = (extra = {}) => {
    start(async () => {
      const res = await addLeadActivity({ id: lead.id, type, note, next, ...extra });
      if (res?.ok) {
        setNote('');
        setMsg(labels.saved);
        router.refresh();
      } else setMsg(res?.error === 'empty' ? labels.empty : labels.failed);
      setTimeout(() => setMsg(''), 3000);
    });
  };

  const openWa = () => {
    if (blocked) return;
    if (count >= waLimit && !confirm(labels.overLimit)) return;
    window.open(waUrl, '_blank', 'noopener');
    start(async () => {
      const res = await logLeadWhatsapp(lead.id);
      if (res?.ok) { setCount(res.count); router.refresh(); }
    });
  };

  return (
    <div className="panel lead-actions">
      {blocked ? <div className="flash err" style={{ marginTop: 0 }}>{labels.optout}</div> : null}
      <div className="la-quick">
        <button type="button" className="btn wa" onClick={openWa} disabled={blocked || !waUrl}>💬 {labels.wa}</button>
        {callUrl ? <a className={`btn ghost${blocked ? ' disabled' : ''}`} href={blocked ? undefined : callUrl}>📞 {labels.call}</a> : null}
        <span className={`la-wa-count${count >= waLimit ? ' full' : ''}`}>{labels.waToday}: {count}/{waLimit}</span>
      </div>
      <p className="muted" style={{ fontSize: '0.85rem', margin: '6px 0 14px' }}>{labels.waHint}</p>

      <h3 style={{ margin: '0 0 8px' }}>{labels.logTitle}</h3>
      <div className="la-types" role="radiogroup">
        {labels.types.map((x) => (
          <button key={x.key} type="button" className={`chip${type === x.key ? ' active' : ''}`} onClick={() => setType(x.key)} aria-pressed={type === x.key}>
            {x.icon} {x.label}
          </button>
        ))}
      </div>
      <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={labels.notePh} maxLength={2000} style={{ marginTop: 8 }} />

      <div className="la-next">
        <span>{labels.next}:</span>
        {[[1, labels.d1], [3, labels.d3], [7, labels.w1], [14, labels.w2], [30, labels.m1]].map(([n, l]) => (
          <button key={n} type="button" className={`chip${next === addDays(n) ? ' active' : ''}`} onClick={() => setNext(addDays(n))}>{l}</button>
        ))}
        <input type="date" value={next} onChange={(e) => setNext(e.target.value)} style={{ width: 'auto' }} />
        {next ? <button type="button" className="chip" onClick={() => setNext('')}>✕ {labels.none}</button> : null}
      </div>

      <div className="la-save">
        <button type="button" className="btn" onClick={() => save()} disabled={pending}>{pending ? labels.saving : labels.save}</button>
        {lead.consent !== 'yes' && !blocked ? <button type="button" className="btn small ghost" onClick={() => save({ consent: 'yes', type: type === 'note' ? 'note' : type, note: note || labels.consentNote })} disabled={pending}>✅ {labels.agreed}</button> : null}
        {!blocked ? <button type="button" className="btn small danger" onClick={() => { if (confirm(labels.optoutConfirm)) save({ consent: 'no', next: '', note: note || labels.optoutNote }); }} disabled={pending}>⛔ {labels.doNot}</button> : null}
        {msg ? <span className="la-msg">{msg}</span> : null}
      </div>
    </div>
  );
}
