import { CONSENT, LEAD_SOURCES, LEAD_STAGES, LEAD_TYPES, maskPhone, prettyPhone } from '@/lib/leads';

// حقول بطاقة العميل المحتمل (للإضافة والتعديل)
export default function LeadFields({ lead = {}, t, hidePhone = false }) {
  return (
    <>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="lf-name">{t('اسم الشخص')}</label>
          <input id="lf-name" name="name" defaultValue={lead.name || ''} maxLength={100} placeholder={t('مثال: م. أحمد العتيبي')} />
        </div>
        <div className="field">
          <label htmlFor="lf-company">{t('الشركة')}</label>
          <input id="lf-company" name="company" defaultValue={lead.company || ''} maxLength={150} />
        </div>
        <div className="field">
          <label htmlFor="lf-phone">{t('رقم الجوال')}</label>
          {hidePhone && lead.phone ? (
            <>
              <input id="lf-phone" name="phone" dir="ltr" defaultValue="" maxLength={40} placeholder={maskPhone(lead.phone)} />
              <input type="hidden" name="keepPhone" value="1" />
              <small>{t('اتركه فاضي عشان يبقى الرقم الحالي.')}</small>
            </>
          ) : (
            <input id="lf-phone" name="phone" dir="ltr" defaultValue={lead.phone ? prettyPhone(lead.phone) : ''} maxLength={40} placeholder="05XXXXXXXX" />
          )}
        </div>
        <div className="field">
          <label htmlFor="lf-email">{t('البريد الإلكتروني')}</label>
          <input id="lf-email" name="email" type="email" dir="ltr" defaultValue={lead.email || ''} maxLength={120} />
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="lf-type">{t('النوع')}</label>
          <select id="lf-type" name="type" defaultValue={lead.type || 'contractor'}>
            {LEAD_TYPES.map((x) => <option key={x.key} value={x.key}>{t(x.ar)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="lf-city">{t('المدينة')}</label>
          <input id="lf-city" name="city" defaultValue={lead.city || ''} maxLength={60} placeholder={t('الرياض')} />
        </div>
        <div className="field">
          <label htmlFor="lf-source">{t('مصدر الداتا')}</label>
          <input id="lf-source" name="source" list="lead-sources" defaultValue={lead.source || ''} maxLength={100} placeholder={t('مثال: داتا جوجل ماب، داتا بيوت')} />
          <datalist id="lead-sources">{LEAD_SOURCES.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="lf-stage">{t('المرحلة')}</label>
          <select id="lf-stage" name="stage" defaultValue={lead.stage || 'new'}>
            {LEAD_STAGES.map((x) => <option key={x.key} value={x.key}>{t(x.ar)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="lf-consent">{t('الموافقة على التواصل')}</label>
          <select id="lf-consent" name="consent" defaultValue={lead.consent || 'unknown'}>
            {CONSENT.map((x) => <option key={x.key} value={x.key}>{t(x.ar)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="lf-next">{t('موعد المتابعة القادم')}</label>
          <input id="lf-next" name="nextFollowUp" type="date" defaultValue={lead.nextFollowUp || ''} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="lf-notes">{t('ملاحظات ثابتة')}</label>
        <textarea id="lf-notes" name="notes" rows={3} defaultValue={lead.notes || ''} maxLength={3000} placeholder={t('مثال: يشتغل على فلل في شمال الرياض، يفضّل ليجراند')} />
      </div>
    </>
  );
}
