'use client';
import { useEffect, useRef, useState } from 'react';
import { finishSignup, setupWebhook } from '@/app/admin/(panel)/whatsapp/actions';

// زر ربط رقم واتساب للأعمال الموجود (Coexistence) عبر نافذة ميتا الرسمية
export default function WaConnect({ appId, configId, ready }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const info = useRef({});

  useEffect(() => {
    if (!ready) return;
    window.fbAsyncInit = () => window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: 'v25.0' });
    if (!document.getElementById('fb-sdk')) {
      const s = document.createElement('script');
      s.id = 'fb-sdk';
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://connect.facebook.net/en_US/sdk.js';
      document.body.appendChild(s);
    }
    const onMsg = (e) => {
      if (!/(^|\.)facebook\.com$/.test(new URL(e.origin).hostname)) return;
      try {
        const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (d?.type !== 'WA_EMBEDDED_SIGNUP') return;
        info.current = { event: d.event, wabaId: d.data?.waba_id, phoneId: d.data?.phone_number_id };
        if (d.event === 'CANCEL') setMsg('انلغى الربط' + (d.data?.current_step ? ` عند خطوة: ${d.data.current_step}` : ''));
        if (d.event === 'ERROR') setMsg('خطأ من ميتا: ' + (d.data?.error_message || ''));
      } catch {}
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [appId, ready]);

  const connect = () => {
    if (!window.FB) return setMsg('انتظر ثواني لين تحمل نافذة ميتا وجرب مرة ثانية');
    setMsg('');
    window.FB.login(
      (res) => {
        const code = res?.authResponse?.code;
        if (!code) return setMsg((m) => m || 'ما اكتمل الربط');
        setBusy(true);
        setTimeout(async () => {
          try {
            const r = await finishSignup({ code, ...info.current });
            setMsg(`تم الربط ✅ ${r.phoneId ? '(رقم: ' + r.phoneId + ')' : ''}`);
          } catch (e) {
            setMsg('صار خطأ: ' + e.message);
          } finally {
            setBusy(false);
          }
        }, 1500);
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' },
      }
    );
  };

  const hook = async () => {
    setBusy(true);
    try {
      await setupWebhook();
      setMsg('تم تفعيل استقبال الرسائل ✅');
    } catch (e) {
      setMsg('صار خطأ: ' + e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={connect} disabled={!ready || busy}>ربط رقم واتساب للأعمال</button>
        <button className="btn ghost" onClick={hook} disabled={!ready || busy}>تفعيل استقبال الرسائل (Webhook)</button>
      </div>
      {msg ? <p className="muted" style={{ marginTop: 10 }}>{msg}</p> : null}
    </div>
  );
}
