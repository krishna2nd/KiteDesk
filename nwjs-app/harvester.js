/**
 * KiteDesk NW.js Pure DOM Harvester
 * Zero web API calls. Scrapes everything directly from the rendered Zerodha Kite desktop DOM,
 * specifically targeting #page-content.positions, table[aria-label="Positions"], header user profile,
 * and pinned NIFTY 50 index widget.
 */

const KITE_GUEST_DOM_HARVEST_SCRIPT = `
(function () {
  function parseNumeric(text) {
    if (!text) return null;
    const cleaned = String(text).replace(/,/g, '').replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function cleanInstrumentText(el) {
    if (!el) return '';
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.weekly').forEach((node) => node.remove());
    return (clone.textContent || '').replace(/\\s+/g, ' ').trim();
  }

  function isLoginSuccess() {
    const href = window.location.href;
    const onAuthPage = /\\/(connect\\/login|forgot|signup)/i.test(href);
    const hasShell = Boolean(
      document.querySelector('.app-nav, .user-nav, .pinned-instruments, #page-content.positions')
    );
    return !onAuthPage && hasShell;
  }

  function scrapeUserFromDom() {
    const nameEl = document.querySelector(
      '.user-nav .user-id, .user-nav .username, .header-right .user-id, .profile-name, [data-testid="user-name"]'
    );
    const idEl = document.querySelector('.user-nav .user-id, .client-id');
    return {
      userName: nameEl ? nameEl.textContent.replace(/\\s+/g, ' ').trim() : '',
      clientId: idEl ? idEl.textContent.replace(/\\s+/g, ' ').trim() : ''
    };
  }

  function scrapeNiftyFromDom() {
    const widgets = document.querySelectorAll(
      '.pinned-instruments .instrument-widget, .marketwatch-wrap .instrument, .index-widget'
    );
    for (const el of widgets) {
      const label = (el.textContent || '').toUpperCase();
      if (label.includes('NIFTY 50') || label.includes('NIFTY50')) {
        const priceEl = el.querySelector('.last-price, .price, .ltp');
        const changeEl = el.querySelector('.change-percent, .change, .net-change');
        const price = parseNumeric(priceEl ? priceEl.textContent : '');
        const changeText = changeEl ? changeEl.textContent.trim() : '';
        const changeVal = parseNumeric(changeText) || 0;
        if (price !== null) {
          return { level: price, change: changeVal, changeText };
        }
      }
    }
    return null;
  }

  function scrapePositionsFromDom() {
    const table = document.querySelector(
      '#page-content.positions .net-positions table[aria-label="Positions"], .net-positions table[aria-label="Positions"], table[aria-label="Positions"]'
    );
    if (!table) {
      return { onPositionsPage: false, positions: [], totalPnl: null };
    }

    const rows = table.querySelectorAll('tbody tr');
    const positions = [];

    rows.forEach((tr) => {
      const productEl = tr.querySelector('td.product');
      const symbolEl = tr.querySelector('td.instrument .tradingsymbol');
      const exchangeEl = tr.querySelector('td.instrument .exchange');
      const exitLinkEl = tr.querySelector('td.instrument a[aria-label]');
      const qtyEl = tr.querySelector('td.quantity');
      const avgEl = tr.querySelector('td.average-price');
      const ltpEl = tr.querySelector('td.last-price');
      const pnlEl = tr.querySelector('td.pnl');
      const chgEl = tr.querySelector('td.change-percent');

      if (!symbolEl || !qtyEl) return;

      const product = productEl ? productEl.textContent.replace(/\\s+/g, ' ').trim() : 'NRML';
      const tradingsymbol = cleanInstrumentText(symbolEl);
      const exchange = exchangeEl ? exchangeEl.textContent.replace(/\\s+/g, ' ').trim() : 'NFO';
      const ariaLabel = exitLinkEl ? exitLinkEl.getAttribute('aria-label') || '' : '';
      const rawMatch = ariaLabel.match(/for\\s+([A-Z0-9_-]+)/i);

      const quantity = parseNumeric(qtyEl.textContent) ?? 0;
      const averagePrice = parseNumeric(avgEl ? avgEl.textContent : '') ?? 0;
      const lastPrice = parseNumeric(ltpEl ? ltpEl.textContent : '') ?? 0;
      const pnl = parseNumeric(pnlEl ? pnlEl.textContent : '') ?? 0;
      const changePercent = parseNumeric(chgEl ? chgEl.textContent : '') ?? 0;
      const isClosed = quantity === 0 || (productEl && productEl.classList.contains('closed'));

      positions.push({
        tradingsymbol,
        rawSymbol: rawMatch ? rawMatch[1] : tradingsymbol,
        exchange,
        product,
        quantity,
        averagePrice,
        lastPrice,
        pnl,
        changePercent,
        status: isClosed ? 'Closed' : 'Open'
      });
    });

    const tfootPnlEl = table.querySelector('tfoot tr td.text-right div, tfoot tr td:nth-child(3)');
    const totalPnl = tfootPnlEl ? parseNumeric(tfootPnlEl.textContent) : null;

    return {
      onPositionsPage: true,
      positions,
      totalPnl
    };
  }

  const loggedIn = isLoginSuccess();
  if (!loggedIn) {
    return {
      loggedIn: false,
      url: window.location.href,
      harvestedAt: new Date().toISOString()
    };
  }

  const user = scrapeUserFromDom();
  const nifty = scrapeNiftyFromDom();
  const posResult = scrapePositionsFromDom();

  return {
    loggedIn: true,
    url: window.location.href,
    onPositionsPage: posResult.onPositionsPage,
    harvestedAt: new Date().toISOString(),
    userName: user.userName || user.clientId || 'Kite Trader',
    clientId: user.clientId || '--',
    niftyLevel: nifty ? nifty.level : null,
    niftyChange: nifty ? nifty.change : 0,
    positions: posResult.positions,
    totalPnl: posResult.totalPnl
  };
})();
`;

if (typeof window !== 'undefined') {
  window.KiteHarvesterBridge = {
    GUEST_SCRIPT: KITE_GUEST_DOM_HARVEST_SCRIPT,
    harvestFromWebview(webview, onSnapshot) {
      if (!webview || typeof webview.executeScript !== 'function') return;
      webview.executeScript({ code: KITE_GUEST_DOM_HARVEST_SCRIPT }, (results) => {
        if (Array.isArray(results) && results[0]) {
          onSnapshot(results[0]);
        }
      });
    }
  };
}
