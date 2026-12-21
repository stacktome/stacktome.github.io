/**
 * Runs the Google opt-in test page on a merchant's own domain, where Google serves the dialog. DEMO only.
 *
 * Usage: create a page on the claimed website (e.g. a Shopify page) whose HTML is just
 *   <script src="https://support.stacktome.com/review_collection_widget/google/store-page.js"></script>
 *
 * It replaces that page's content with the test page; the address stays on the merchant's domain.
 */
(function () {
  'use strict';
  const src = document.currentScript && document.currentScript.src;
  if (!src) return;
  const base = new URL('.', src).href;

  async function load() {
    try {
      const res = await fetch(base + 'index.html');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      // Load widget.js and the image from the demo folder, not from the merchant's site.
      const html = (await res.text()).replace(/(['"])(widget\.js|optin-dialog\.png)/g, `$1${base}$2`);
      // Stop the theme's running animations and timers; their elements are about to go.
      for (let id = requestAnimationFrame(() => {}); id > 0; id--) cancelAnimationFrame(id);
      for (let id = setTimeout(() => {}); id > 0; id--) clearTimeout(id);
      document.open();
      document.write(html);
      document.close();
    } catch (e) {
      console.error('[ST Google Opt-in demo] could not load the test page:', e);
      document.body.append('Could not load the Google opt-in test page: ' + e.message);
    }
  }
  if (document.readyState === 'complete') load();
  else window.addEventListener('load', load);
})();
