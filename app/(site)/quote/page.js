import Link from 'next/link';
import { getSettings } from '@/lib/db';
import { getLang, t } from '@/lib/i18n';
import { addQuotePhone, createChannelQuote } from '@/app/actions';
import QuoteCart from '@/components/QuoteCart';

export async function generateMetadata() {
  return { title: t(await getLang()).quoteTitle };
}

export default async function QuotePage() {
  const [s, lang] = await Promise.all([getSettings(), getLang()]);
  const tr = t(lang);
  const labels = {
    items: tr.quoteItems,
    empty: tr.quoteEmpty,
    browse: tr.browse,
    addMore: tr.addMore,
    clear: tr.clearCart,
    clearConfirm: tr.clearConfirm,
    clearConfirmShort: tr.clearConfirmShort,
    remove: tr.remove,
    qty: tr.qty,
    sendWhatsapp: tr.sendWhatsapp,
    sendEmail: tr.sendEmail,
    mailSubject: tr.mailSubject,
    mailDetails: tr.mailDetails,
    mailMobile: tr.mailMobile,
    phoneOptional: tr.phoneOptional,
    phoneInvalid: tr.phoneInvalid,
    privacy: tr.privacyTitle,
    mailOpened: tr.mailOpened,
    mailFallback: tr.mailFallback,
    copyRequest: tr.copyRequest,
    copied: tr.copied,
    howToSend: tr.howToSend,
    waIntro: tr.waIntro,
    waNumber: tr.waNumber,
    waCount: tr.waCount,
    waDoc: tr.waDoc,
    waReady: tr.waReady,
    waOpen: tr.waOpen,
  };
  return (
    <>
      <div className="page-head">
        <div className="container">
          <div className="crumbs"><Link href="/">{tr.home}</Link> / {tr.quoteTitle}</div>
          <h1>{tr.quoteTitle}</h1>
          <p className="muted">{tr.quoteIntro}</p>
        </div>
      </div>
      <section className="section" style={{ paddingTop: 32 }}>
        <div className="container">
          <QuoteCart labels={labels} whatsapp={s.whatsapp} email="sales@pexon.sa" createChannelQuote={createChannelQuote} addQuotePhone={addQuotePhone} />
        </div>
      </section>
    </>
  );
}
