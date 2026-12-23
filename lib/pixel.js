// أحداث Meta Pixel: ما ترسل شي إلا إذا الزائر وافق ونحمّل البكسل
// أسماء الأحداث المقابلة في Google Analytics
const GA_EVENTS = { AddToCart: 'add_to_cart', Lead: 'generate_lead', Contact: 'contact' };

// أحداث سناب القياسية: طلب عرض السعر نسجله SIGN_UP (حدث العملاء المحتملين في إعلانات سناب)
const SNAP_EVENTS = { AddToCart: 'ADD_CART', Lead: 'SIGN_UP', Contact: 'SIGN_UP' };

const VISIT_EVENTS = { AddToCart: 'add', Lead: 'lead', Contact: 'contact' };

export function sendVisit(data) {
  try {
    const body = JSON.stringify(data);
    if (navigator.sendBeacon) navigator.sendBeacon('/api/visit', new Blob([body], { type: 'text/plain' }));
    else fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {}
}

export function track(event, params) {
  if (typeof window === 'undefined') return;
  if (VISIT_EVENTS[event]) sendVisit({ k: 'event', e: VISIT_EVENTS[event] });
  try {
    if (typeof window.fbq === 'function') window.fbq('track', event, params || {});
  } catch {}
  try {
    if (typeof window.snaptr === 'function' && SNAP_EVENTS[event]) {
      const p = params || {};
      window.snaptr('track', SNAP_EVENTS[event], {
        ...(p.content_ids ? { item_ids: p.content_ids } : {}),
        ...(p.num_items ? { number_items: p.num_items } : {}),
        ...(event !== 'AddToCart' && p.content_name ? { sign_up_method: p.content_name } : {}),
      });
    }
  } catch {}
  try {
    if (typeof window.gtag === 'function') {
      const p = params || {};
      window.gtag('event', GA_EVENTS[event] || event, {
        ...(p.content_name ? { method: p.content_name } : {}),
        ...(p.num_items ? { items_count: p.num_items } : {}),
        ...(p.content_ids ? { items: p.content_ids.map((id) => ({ item_id: id, item_name: p.content_name })) } : {}),
      });
    }
  } catch {}
}

export const CONSENT_KEY = 'pexon-consent';

export function readConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

export function openConsent() {
  window.dispatchEvent(new Event('pexon-consent-open'));
}
