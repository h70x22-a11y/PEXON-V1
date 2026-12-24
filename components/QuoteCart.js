'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FaWhatsapp } from 'react-icons/fa6';
import { FiMail, FiMinus, FiPlus, FiTrash2 } from 'react-icons/fi';
import { clearCart, onCartChange, readCart, removeFromCart, setQty } from '@/lib/cart';
import { track } from '@/lib/pixel';

export default function QuoteCart({ labels, whatsapp, email, createChannelQuote, addQuotePhone }) {
  const [items, setItems] = useState(null);
  const [mail, setMail] = useState(null);
  const [waUrl, setWaUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneErr, setPhoneErr] = useState(false);
  const saved = useRef({});
  const [busy, setBusy] = useState(false);
  const [armClear, setArmClear] = useState(false);

  useEffect(() => {
    setItems(readCart());
    return onCartChange((list) => { setItems(list); setWaUrl(''); });
  }, []);

  // نسجل الطلب برقم في لوحة التحكم، ونرجع نصه الجاهز للإرسال. نفس السلة بنفس القناة ما تتسجل مرتين
  async function prepare(channel) {
    const list = items.map((i) => ({ id: i.id, qty: i.qty }));
    const key = `${channel}:${JSON.stringify(list)}`;
    if (!saved.current[key]) {
      try {
        // إذا تأخر السيرفر ما نوقف العميل: نرسل قائمة المنتجات نفسها
        const job = createChannelQuote({ channel, items: list, phone }).then((res) => {
          if (res?.ok) saved.current[key] = { ...res, phone };
        });
        await Promise.race([job, new Promise((done) => setTimeout(done, 6000))]);
      } catch {}
    } else if (phone.trim() && saved.current[key].phone !== phone) {
      try {
        const res = await addQuotePhone({ token: saved.current[key].token, phone });
        if (res?.ok) saved.current[key].phone = phone;
      } catch {}
    }
    const res = saved.current[key];
    if (res) {
      return { number: res.number, text: [labels.waIntro, '', `${labels.waNumber} ${res.number}`.trim(), `${labels.waCount}: ${items.length}`, '', `${labels.waDoc}:`, res.url].join('\n') };
    }
    const lines = [labels.waIntro, ''];
    items.slice(0, 40).forEach((i, n) => lines.push(`${n + 1}. ${i.name}${i.short ? ` (${i.short})` : ''} × ${i.qty}`));
    if (items.length > 40) lines.push(`... (${labels.waCount}: ${items.length})`);
    return { number: '', text: lines.join('\n') };
  }

  // الرقم اختياري، بس لو انكتب لازم يكون كامل
  function phoneOk() {
    const digits = phone.replace(/[^0-9]/g, '').length;
    const ok = !phone.trim() || (digits >= 9 && digits <= 15);
    setPhoneErr(!ok);
    return ok;
  }

  async function sendWhatsapp() {
    if (busy || !phoneOk()) return;
    // على الجوال نحوّل نفس الصفحة: النافذة الفاضية توقف الصفحة الأصلية وتعلّق بيضاء.
    // على الكمبيوتر نفتح نافذة جديدة فوراً عشان المتصفح ما يمنعها
    const mobile = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const win = mobile ? null : window.open('', '_blank');
    setBusy(true);
    try {
      const { text } = await prepare('whatsapp');
      try { track('Contact', { content_name: 'quote_request_whatsapp', num_items: items.length }); } catch {}
      const url = `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`;
      setWaUrl(url);
      if (win && !win.closed) win.location.href = url;
      else window.location.href = url;
    } finally {
      setBusy(false);
    }
  }

  async function sendEmail() {
    if (busy || !phoneOk()) return;
    setBusy(true);
    const { number, text } = await prepare('email');
    track('Contact', { content_name: 'quote_request_email', num_items: items.length });
    const subject = `${labels.mailSubject} ${number}`.trim();
    const body = `${text}\n\n${labels.mailDetails.replace(labels.mailMobile, `${labels.mailMobile} ${phone.trim()}`.trim())}\n`;
    setCopied(false);
    setMail({ subject, body });
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
    setBusy(false);
  }

  async function copyMail() {
    try {
      await navigator.clipboard.writeText(`${mail.subject}\n\n${mail.body}`);
      setCopied(true);
    } catch {}
  }

  if (items === null) return null;

  if (!items.length) {
    return (
      <div className="panel">
        <p className="muted">{labels.empty}</p>
        <Link href="/products" className="btn">{labels.browse}</Link>
      </div>
    );
  }

  return (
    <div className="quote-wrap">
      <div className="panel">
        <div className="section-head" style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: '1.2rem' }}>{labels.items} ({items.length})</h2>
          <button
            type="button"
            className={`btn danger small${armClear ? ' armed' : ''}`}
            title={armClear ? labels.clearConfirm : undefined}
            onClick={() => {
              if (armClear) {
                clearCart();
                setArmClear(false);
              } else {
                setArmClear(true);
                setTimeout(() => setArmClear(false), 4000);
              }
            }}
          >
            {armClear ? labels.clearConfirmShort : labels.clear}
          </button>
        </div>
        <ul className="quote-items">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={`/product/${i.id}`} className="qi-thumb">
                {i.image ? <img src={i.image} alt="" /> : null}
              </Link>
              <div className="qi-info">
                <Link href={`/product/${i.id}`} className="qi-name">{i.name}</Link>
                {i.short ? <span className="muted">{i.short}</span> : null}
              </div>
              <div className="qty" role="group" aria-label={labels.qty}>
                <button type="button" onClick={() => setQty(i.id, i.qty - 1)} aria-label="-"><FiMinus aria-hidden="true" /></button>
                <input type="number" min={1} max={100000} value={i.qty} onChange={(e) => setQty(i.id, e.target.value)} aria-label={labels.qty} />
                <button type="button" onClick={() => setQty(i.id, i.qty + 1)} aria-label="+"><FiPlus aria-hidden="true" /></button>
              </div>
              <button type="button" className="qi-remove" onClick={() => removeFromCart(i.id)} aria-label={labels.remove} title={labels.remove}>
                <FiTrash2 aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <Link href="/products" style={{ color: 'var(--primary)', fontWeight: 600 }}>+ {labels.addMore}</Link>
      </div>

      <div className="panel">
        <h2 style={{ fontSize: '1.2rem' }}>{labels.howToSend}</h2>
        <div className="field">
          <label htmlFor="q-phone">{labels.phoneOptional}</label>
          <input id="q-phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" maxLength={30} placeholder="05XXXXXXXX" value={phone} onChange={(e) => { setPhone(e.target.value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); setPhoneErr(false); }} aria-invalid={phoneErr} aria-describedby="q-phone-hint" />
          <p id="q-phone-hint" className="muted" style={{ margin: '6px 0 0', fontSize: '0.88rem', ...(phoneErr ? { color: 'var(--danger)' } : {}) }}>
            {phoneErr ? labels.phoneInvalid : <Link href="/privacy" style={{ textDecoration: 'underline' }}>{labels.privacy}</Link>}
          </p>
        </div>
        <div className="quote-actions">
          {whatsapp ? (
            <button type="button" className="btn wa" onClick={sendWhatsapp} disabled={busy}>
              <FaWhatsapp aria-hidden="true" /> {labels.sendWhatsapp}
            </button>
          ) : null}
          <button type="button" className="btn" onClick={sendEmail} disabled={busy}>
            <FiMail aria-hidden="true" /> {labels.sendEmail}
          </button>
        </div>
        {waUrl ? (
          <div className="flash ok" role="status" style={{ margin: '14px 0 0' }}>
            <p style={{ margin: '0 0 10px' }}>{labels.waReady}</p>
            <a href={waUrl} className="btn small wa"><FaWhatsapp aria-hidden="true" /> {labels.waOpen}</a>
          </div>
        ) : null}
        {mail ? (
          <div className="flash ok" role="status" style={{ margin: '14px 0 0' }}>
            <p style={{ margin: '0 0 8px' }}>{labels.mailOpened}</p>
            <p style={{ margin: '0 0 10px' }}>{labels.mailFallback} <bdi dir="ltr"><strong>{email}</strong></bdi></p>
            <button type="button" className="btn small ghost" onClick={copyMail}>{copied ? labels.copied : labels.copyRequest}</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
