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
 * No placeholder div: Google draws the opt-in as its own dialog on top of the page.
 * Google only serves it on the website claimed for merchantId in Merchant Center (or a subdomain of it).
 *
 * Fires `st:google-optin` on document: detail.status is requested | shown | not_shown | error.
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
    document.dispatchEvent(new CustomEvent('st:google-optin', {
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

  emit('requested', 'opt-in requested');
  if (window.gapi && window.gapi.load) { render(); return; }

  if (p.locale) window.___gcfg = { ...window.___gcfg, lang: p.locale };  // read once, when platform.js loads
  window.renderOptIn = render;
  const s = document.createElement('script');
  s.src = 'https://apis.google.com/js/platform.js?onload=renderOptIn';
  s.async = true;
  s.onerror = () => emit('error', 'platform.js failed to load');
  document.body.appendChild(s);
})();
