/**
 * StackTome — Google Customer Reviews opt-in, DEMO adapter
 * Hosted with the test page only. It is not a StackTome CDN release and makes no StackTome API calls.
 *
 * Same embed contract as the Trustpilot collector (one script tag with filter-params):
 *   <script src="https://support.stacktome.com/review_collection_widget/google/widget.js"
 *     filter-params='{"mode":"embed","merchantId":"123","reference":"ORDER-123","email":"...",
 *                     "deliveryCountry":"GB","estimatedDeliveryDate":"2026-01-31"}'>
 *   </script>
 *
 * Nothing here is tied to one website: Google checks the page's own domain against the website claimed
 * for merchantId, so the same file works for any merchant whose claimed site the page is on.
 *
 * Optional thumbs gate, as in the Trustpilot collector: add "prefilter":true and "supportEmail":"...".
 * 👍 asks Google for the opt-in, 👎 shows the support email. The thumbs and the support message go into
 *   <div id="stacktome-widget-google-optin"></div>
 * (Trustpilot convention: #stacktome-widget-{widgetId}; widgetId defaults to "google-optin").
 * Without that div they appear just before the script tag. Google's own dialog always opens over the page.
 * Google only serves it on the website claimed for merchantId in Merchant Center (or a subdomain of it).
 *
 * Fires `st:google-optin` on document: detail.status is requested | shown | not_shown | error,
 * and with the gate also prefilter_shown | thumbs_up | thumbs_down. Calling preventDefault() on thumbs_up
 * stops the opt-in (the test page uses it to continue on the verified domain).
 * Google documents no callback for the customer's YES / NO, so that answer is not reported.
 */
(function () {
  'use strict';
  const TAG = '[ST Google Opt-in demo]';
  const script = document.currentScript;
  if (!script) return;

  let p;
  try {
    p = JSON.parse(script.getAttribute('filter-params') || '{}');
  } catch (e) {
    console.error(TAG, 'Invalid filter-params JSON:', e);
    return;
  }

  function emit(status, message) {
    if (status === 'error' || status === 'not_shown') console.error(TAG, message);
    return document.dispatchEvent(new CustomEvent('st:google-optin', {
      cancelable: status === 'thumbs_up',
      detail: { status, message, order_id: p.reference, merchant_id: p.merchantId, page_host: location.hostname },
    }));
  }

  if (p.mode && p.mode !== 'embed') { emit('error', `mode "${p.mode}" is not supported, use "embed"`); return; }
  const missing = ['merchantId', 'reference', 'email', 'deliveryCountry', 'estimatedDeliveryDate'].filter(k => !p[k]);
  if (missing.length) { emit('error', 'missing filter-params: ' + missing.join(', ')); return; }

  // StackTome names → Google names
  const options = {
    merchant_id: Number(p.merchantId),
    order_id: p.reference,
    email: p.email,
    delivery_country: p.deliveryCountry,
    estimated_delivery_date: p.estimatedDeliveryDate,
  };
  if (p.optInStyle) options.opt_in_style = p.optInStyle;

  const frames = () => [...document.querySelectorAll('iframe')].filter(f => /\/customerreviews\/optin/.test(f.src));

  // Google adds the iframe at once but keeps its dialog hidden until the opt-in loads,
  // so only a visible dialog counts as shown.
  function watch(before) {
    const deadline = Date.now() + 12000;
    const poll = setInterval(() => {
      const frame = frames().find(f => !before.has(f));
      const box = frame && (frame.closest('div[role=dialog]') || frame);
      if (box) {
        const r = box.getBoundingClientRect();
        if (getComputedStyle(box).visibility === 'visible' && r.width > 50 && r.height > 50) {
          clearInterval(poll);
          emit('shown', 'opt-in dialog visible');
          return;
        }
      }
      if (Date.now() > deadline) {
        clearInterval(poll);
        emit('not_shown', frame
          ? `Google kept the opt-in hidden on ${location.hostname}`
          : 'Google added no opt-in iframe');
      }
    }, 250);
  }

  function render() {
    window.gapi.load('surveyoptin', () => {
      try {
        const before = new Set(frames());
        window.gapi.surveyoptin.render(options);
        watch(before);
      } catch (e) {
        emit('error', 'render failed: ' + e.message);
      }
    });
  }

  function requestOptIn() {
    emit('requested', 'opt-in requested');
    if (window.gapi && window.gapi.load) { render(); return; }

    if (p.locale) window.___gcfg = { ...window.___gcfg, lang: p.locale };  // read once, when platform.js loads
    window.renderOptIn = render;
    const s = document.createElement('script');
    s.src = 'https://apis.google.com/js/platform.js?onload=renderOptIn';
    s.async = true;
    s.onerror = () => emit('error', 'platform.js failed to load');
    document.body.appendChild(s);
  }

  function showSupportContact(box) {
    const link = document.createElement('a');
    link.href = `mailto:${p.supportEmail}?subject=${encodeURIComponent('Feedback on order ' + p.reference)}`;
    link.textContent = p.supportEmail;
    const title = document.createElement('strong');
    title.textContent = 'Sorry to hear that';
    const text = document.createElement('p');
    text.style.margin = '6px 0 0';
    text.append('Please email us at ', link, ' and we will help.');
    box.replaceChildren(title, text);
  }

  // Trustpilot convention: <div id="stacktome-widget-{widgetId}">. Looked up once the page is parsed,
  // so the script may come before the div.
  function placeholder() {
    return document.getElementById('stacktome-widget-' + (p.widgetId || 'google-optin'));
  }

  function showPrefilter() {
    const box = document.createElement('div');
    box.className = 'st-google-prefilter';
    box.style.cssText = 'text-align:center;padding:24px;font-family:sans-serif';
    // No question text, as in the Trustpilot gate: the page supplies its own heading.
    const button = 'font-size:24px;border:none;background:none;cursor:pointer;margin:0 12px';
    box.innerHTML = `
      <button type="button" data-choice="up" aria-label="Thumbs up" style="${button}">👍</button>
      <button type="button" data-choice="down" aria-label="Thumbs down" style="${button}">👎</button>`;
    box.addEventListener('click', (e) => {
      const button = e.target.closest('[data-choice]');
      if (!button) return;
      if (button.dataset.choice === 'down') {
        showSupportContact(box);
        emit('thumbs_down', 'support email shown');
        return;
      }
      box.remove();
      if (emit('thumbs_up', 'opt-in wanted')) requestOptIn();
    });
    const target = placeholder();
    if (target) target.replaceChildren(box);
    else {
      if (p.widgetId) console.warn(TAG, `#stacktome-widget-${p.widgetId} not found, showing the thumbs before the script tag`);
      script.before(box);
    }
    emit('prefilter_shown', 'thumbs shown');
  }

  if (!p.prefilter) { requestOptIn(); return; }
  if (!/^[^\s@<>"'?&]+@[^\s@<>"'?&]+\.[^\s@<>"'?&]+$/.test(p.supportEmail || '')) {
    emit('error', 'prefilter needs a valid supportEmail');
    return;
  }
  // Keep the tag's position now: currentScript is only set while the script first runs.
  if (document.readyState === 'loading' && !placeholder()) document.addEventListener('DOMContentLoaded', showPrefilter);
  else showPrefilter();
})();
