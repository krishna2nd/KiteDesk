export interface NwjsProjectFile {
  name: string;
  path: string;
  language: 'json' | 'html' | 'javascript' | 'css' | 'markdown';
  summary: string;
  content: string;
}

export const NWJS_PROJECT_FILES: NwjsProjectFile[] = [
  {
    name: 'package.json',
    path: 'kitedesk-nwjs/package.json',
    language: 'json',
    summary:
      'NW.js manifest enforcing full desktop dimensions (1280px+ min width) and persistent Kite WebView sessions.',
    content: `{
  "name": "kitedesk-nwjs",
  "version": "1.0.0",
  "description": "NW.js desktop app that opens Zerodha Kite in full desktop mode, detects login success, navigates to Positions, and harvests data exclusively via DOM scraping.",
  "main": "index.html",
  "node-remote": "https://*.zerodha.com/*",
  "chromium-args": "--disable-features=SameSiteByDefaultCookies --force-device-scale-factor=1",
  "window": {
    "title": "KiteDesk — Zerodha Kite Custom Dashboard",
    "width": 1440,
    "height": 900,
    "min_width": 1280,
    "min_height": 720,
    "position": "center",
    "frame": true,
    "resizable": true
  },
  "webkit": {
    "plugin": false
  }
}`,
  },
  {
    name: 'harvester.js',
    path: 'kitedesk-nwjs/harvester.js',
    language: 'javascript',
    summary:
      'Zero-API guest DOM scraper injected into Kite <webview>. Extracts User Name, NIFTY 50 widget, and #page-content.positions table[aria-label="Positions"] rows + Total P&L.',
    content: `/**
 * KiteDesk NW.js Pure DOM Harvester
 * Zero web API calls. Scrapes everything directly from the rendered Zerodha Kite desktop DOM,
 * specifically targeting #page-content.positions, table[aria-label="Positions"], header user profile,
 * and pinned NIFTY 50 index widget.
 */

const KITE_GUEST_DOM_HARVEST_SCRIPT = \`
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
    return (clone.textContent || '').replace(/\\\\s+/g, ' ').trim();
  }

  function isLoginSuccess() {
    const href = window.location.href;
    const onAuthPage = /\\\\/(connect\\\\/login|forgot|signup)/i.test(href);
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
      userName: nameEl ? nameEl.textContent.replace(/\\\\s+/g, ' ').trim() : '',
      clientId: idEl ? idEl.textContent.replace(/\\\\s+/g, ' ').trim() : ''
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

      const product = productEl ? productEl.textContent.replace(/\\\\s+/g, ' ').trim() : 'NRML';
      const tradingsymbol = cleanInstrumentText(symbolEl);
      const exchange = exchangeEl ? exchangeEl.textContent.replace(/\\\\s+/g, ' ').trim() : 'NFO';
      const ariaLabel = exitLinkEl ? exitLinkEl.getAttribute('aria-label') || '' : '';
      const rawMatch = ariaLabel.match(/for\\\\s+([A-Z0-9_-]+)/i);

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
\`;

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
}`,
  },
  {
    name: 'index.html',
    path: 'kitedesk-nwjs/index.html',
    language: 'html',
    summary: 'Full-desktop NW.js shell with toggleable Kite Desktop <webview> and Custom Dashboard.',
    content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>KiteDesk — NW.js Zerodha Kite DOM Dashboard</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <div class="shell">
      <header class="topbar">
        <div class="brand">KiteDesk</div>
        <div class="session-meta" id="session-meta">Waiting for Kite login in full desktop mode...</div>
        <div class="topbar-actions">
          <button id="btn-view-kite" class="btn-secondary" type="button">Show Kite Desktop</button>
          <button id="btn-open-positions" class="btn-secondary" type="button">Open Positions Page</button>
          <button id="btn-harvest-now" class="btn-primary" type="button">Scrape DOM Now</button>
        </div>
      </header>

      <main class="workspace">
        <section class="kite-pane" id="kite-pane">
          <div class="pane-bar">
            <span class="pane-title">Zerodha Kite (Full Desktop Mode)</span>
            <span class="pane-url" id="kite-url">https://kite.zerodha.com</span>
          </div>
          <webview
            id="kite-webview"
            src="https://kite.zerodha.com"
            partition="persist:zerodha_kite"
            allownw
          ></webview>
        </section>

        <section class="dashboard-pane" id="dashboard-pane">
          <div class="metrics-row">
            <article class="metric-card">
              <div class="metric-label">User Name</div>
              <div class="metric-value" id="dash-user-name">Not signed in</div>
              <div class="metric-sub" id="dash-client-id">Complete login in Kite Desktop view</div>
            </article>

            <article class="metric-card">
              <div class="metric-label">Current NIFTY 50 Level</div>
              <div class="metric-value mono" id="dash-nifty-level">--</div>
              <div class="metric-sub mono" id="dash-nifty-change">Waiting for market watch DOM</div>
            </article>

            <article class="metric-card">
              <div class="metric-label">Position Status</div>
              <div class="metric-value mono" id="dash-total-pnl">--</div>
              <div class="metric-sub" id="dash-pos-summary">0 open · 0 closed</div>
            </article>
          </div>

          <div class="table-card">
            <div class="table-header">
              <h2>Positions (DOM Scraped)</h2>
              <div class="filter-group">
                <button class="filter-btn active" data-filter="all" type="button">All</button>
                <button class="filter-btn" data-filter="open" type="button">Open</button>
                <button class="filter-btn" data-filter="closed" type="button">Closed</button>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Instrument</th>
                    <th>Status</th>
                    <th class="num">Qty.</th>
                    <th class="num">Avg.</th>
                    <th class="num">LTP</th>
                    <th class="num">P&amp;L</th>
                    <th class="num">Chg.</th>
                  </tr>
                </thead>
                <tbody id="positions-tbody">
                  <tr>
                    <td colspan="8" class="empty-cell">
                      Sign in to Zerodha Kite in full desktop mode to begin scraping #page-content.positions.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>

    <script src="sqliteStore.js"></script>
    <script src="harvester.js"></script>
    <script src="dashboard.js"></script>
  </body>
</html>`,
  },
  {
    name: 'dashboard.js',
    path: 'kitedesk-nwjs/dashboard.js',
    language: 'javascript',
    summary:
      'Maximizes window, enforces desktop UA, auto-opens /positions post-login, and scrapes DOM locally with zero API requests.',
    content: `(function () {
  const DESKTOP_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  const webview = document.getElementById('kite-webview');
  const sessionMeta = document.getElementById('session-meta');
  const kiteUrlEl = document.getElementById('kite-url');
  const kitePane = document.getElementById('kite-pane');
  const dashboardPane = document.getElementById('dashboard-pane');
  const btnViewKite = document.getElementById('btn-view-kite');
  const btnOpenPositions = document.getElementById('btn-open-positions');
  const btnHarvestNow = document.getElementById('btn-harvest-now');

  const dashUserName = document.getElementById('dash-user-name');
  const dashClientId = document.getElementById('dash-client-id');
  const dashNiftyLevel = document.getElementById('dash-nifty-level');
  const dashNiftyChange = document.getElementById('dash-nifty-change');
  const dashTotalPnl = document.getElementById('dash-total-pnl');
  const dashPosSummary = document.getElementById('dash-pos-summary');
  const positionsTbody = document.getElementById('positions-tbody');

  let activeFilter = 'all';
  let latestSnapshot = null;
  let pollTimer = null;
  let showingKiteDesktop = true;
  let navigatedToPositionsAfterLogin = false;

  if (typeof nw !== 'undefined' && nw.Window) {
    try {
      nw.Window.get().maximize();
    } catch (e) {}
  }

  function formatInr(amount) {
    const num = Number(amount || 0);
    const sign = num > 0 ? '+' : num < 0 ? '-' : '';
    const formatted = Math.abs(num).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return \`\${sign}₹\${formatted}\`;
  }

  function setPaneVisibility(showKite) {
    showingKiteDesktop = showKite;
    kitePane.classList.toggle('hidden', !showKite);
    dashboardPane.classList.toggle('hidden', showKite);
    btnViewKite.textContent = showKite ? 'Show Custom Dashboard' : 'Show Kite Desktop';
  }

  function renderDashboard(snapshot) {
    latestSnapshot = snapshot;
    if (!snapshot || !snapshot.loggedIn) {
      navigatedToPositionsAfterLogin = false;
      sessionMeta.textContent = 'Waiting for Kite login in full desktop mode...';
      dashUserName.textContent = 'Not signed in';
      dashClientId.textContent = 'Complete login in Kite Desktop view';
      return;
    }

    if (!snapshot.onPositionsPage && !navigatedToPositionsAfterLogin && webview) {
      navigatedToPositionsAfterLogin = true;
      webview.src = 'https://kite.zerodha.com/positions';
      return;
    }

    const time = new Date(snapshot.harvestedAt).toLocaleTimeString();
    sessionMeta.textContent = \`DOM Scraped · \${snapshot.userName} · \${time}\`;
    dashUserName.textContent = snapshot.userName || 'Kite Trader';
    dashClientId.textContent = \`Client ID \${snapshot.clientId || '--'}\`;

    if (typeof snapshot.niftyLevel === 'number') {
      dashNiftyLevel.textContent = snapshot.niftyLevel.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      const sign = snapshot.niftyChange >= 0 ? '+' : '';
      dashNiftyChange.textContent = \`\${sign}\${Number(snapshot.niftyChange || 0).toFixed(2)}\`;
      dashNiftyChange.className =
        'metric-sub mono ' + (snapshot.niftyChange >= 0 ? 'pos-green' : 'pos-red');
    }

    const positions = Array.isArray(snapshot.positions) ? snapshot.positions : [];
    const openCount = positions.filter((p) => p.quantity !== 0).length;
    const closedCount = positions.filter((p) => p.quantity === 0).length;
    const totalPnl =
      typeof snapshot.totalPnl === 'number'
        ? snapshot.totalPnl
        : positions.reduce((acc, p) => acc + Number(p.pnl || 0), 0);

    dashTotalPnl.textContent = formatInr(totalPnl);
    dashTotalPnl.className = 'metric-value mono ' + (totalPnl >= 0 ? 'pos-green' : 'pos-red');
    dashPosSummary.textContent = \`\${openCount} open · \${closedCount} closed\`;

    const filtered = positions.filter((p) => {
      if (activeFilter === 'open') return p.quantity !== 0;
      if (activeFilter === 'closed') return p.quantity === 0;
      return true;
    });

    if (filtered.length === 0) {
      positionsTbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">No matching positions scraped from table[aria-label="Positions"].</td></tr>';
      return;
    }

    positionsTbody.innerHTML = filtered
      .map((p) => {
        const isOpen = p.quantity !== 0;
        const pnlClass = p.pnl >= 0 ? 'pos-green' : 'pos-red';
        const chgClass = p.changePercent >= 0 ? 'pos-green' : 'pos-red';
        return \`
          <tr>
            <td>\${p.product}</td>
            <td class="symbol-cell">\${p.tradingsymbol} <span class="exch">\${p.exchange}</span></td>
            <td class="\${isOpen ? 'status-open' : 'status-closed'}">\${p.status}</td>
            <td class="num mono">\${p.quantity}</td>
            <td class="num mono">\${Number(p.averagePrice).toFixed(2)}</td>
            <td class="num mono">\${Number(p.lastPrice).toFixed(2)}</td>
            <td class="num mono \${pnlClass}">\${formatInr(p.pnl)}</td>
            <td class="num mono \${chgClass}">\${Number(p.changePercent || 0).toFixed(2)}%</td>
          </tr>
        \`;
      })
      .join('');
  }

  function runDomScrape() {
    if (!window.KiteHarvesterBridge || !webview) return;
    window.KiteHarvesterBridge.harvestFromWebview(webview, (snapshot) => {
      renderDashboard(snapshot);
      if (snapshot && snapshot.loggedIn && window.KiteSqliteBridge) {
        window.KiteSqliteBridge.upsertData({
          scraperId: 'scr-user-name',
          labelKey: 'USER_NAME',
          pageUrl: snapshot.url,
          domain: 'kite.zerodha.com',
          value: snapshot.userName,
          updatedAt: snapshot.harvestedAt
        });
        if (typeof snapshot.niftyLevel === 'number') {
          window.KiteSqliteBridge.upsertData({
            scraperId: 'scr-nifty-level',
            labelKey: 'NIFTY_LEVEL',
            pageUrl: snapshot.url,
            domain: 'kite.zerodha.com',
            value: snapshot.niftyLevel,
            updatedAt: snapshot.harvestedAt
          });
        }
        if (typeof snapshot.totalPnl === 'number') {
          window.KiteSqliteBridge.upsertData({
            scraperId: 'scr-pnl',
            labelKey: 'PROFIT_AND_LOSS',
            pageUrl: snapshot.url,
            domain: 'kite.zerodha.com',
            value: snapshot.totalPnl,
            updatedAt: snapshot.harvestedAt
          });
        }
        window.KiteSqliteBridge.upsertData({
          scraperId: 'scr-positions-array',
          labelKey: 'POSITIONS_ARRAY',
          pageUrl: snapshot.url,
          domain: 'kite.zerodha.com',
          value: snapshot.positions || [],
          updatedAt: snapshot.harvestedAt
        });
      }
    });
  }

  if (webview) {
    if (typeof webview.setUserAgentOverride === 'function') {
      webview.setUserAgentOverride(DESKTOP_USER_AGENT);
    }

    function applyDesktopZoom() {
      if (typeof webview.setZoom === 'function') {
        try {
          webview.setZoom(0.8);
        } catch (e) {}
      }
    }

    webview.addEventListener('loadstop', () => {
      applyDesktopZoom();
      if (typeof webview.getURL === 'function') {
        kiteUrlEl.textContent = webview.getURL();
      }
      runDomScrape();
    });

    webview.addEventListener('contentload', () => {
      applyDesktopZoom();
      runDomScrape();
      if (!pollTimer) pollTimer = setInterval(runDomScrape, 2000);
    });
  }

  setPaneVisibility(true);
  btnViewKite.addEventListener('click', () => setPaneVisibility(!showingKiteDesktop));
  btnOpenPositions.addEventListener('click', () => {
    if (webview) {
      webview.src = 'https://kite.zerodha.com/positions';
      setPaneVisibility(true);
    }
  });
  btnHarvestNow.addEventListener('click', () => {
    runDomScrape();
    setPaneVisibility(false);
  });

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.getAttribute('data-filter') || 'all';
      if (latestSnapshot) renderDashboard(latestSnapshot);
    });
  });
})();`,
  },
  {
    name: 'styles.css',
    path: 'kitedesk-nwjs/styles.css',
    language: 'css',
    summary: 'Full-desktop WebView + custom dashboard stylesheet for NW.js.',
    content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; height: 100vh; overflow: hidden; }
.shell { display: flex; flex-direction: column; height: 100vh; }
.topbar { height: 56px; padding: 0 24px; background: #ffffff; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.brand { font-weight: 700; font-size: 16px; }
.session-meta { font-size: 13px; color: #475569; }
.topbar-actions { display: flex; gap: 10px; }
.btn-primary { background: #0f172a; color: #ffffff; border: 1px solid #0f172a; padding: 7px 14px; border-radius: 6px; font-size: 13px; cursor: pointer; }
.btn-secondary { background: #ffffff; color: #334155; border: 1px solid #cbd5e1; padding: 7px 14px; border-radius: 6px; font-size: 13px; cursor: pointer; }
.workspace { flex: 1; display: flex; min-height: 0; }
.kite-pane { width: 100%; min-width: 1200px; min-height: 800px; display: flex; flex-direction: column; background: #ffffff; overflow: auto; }
.kite-pane.hidden, .dashboard-pane.hidden { display: none; }
.pane-bar { padding: 10px 16px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 12px; color: #64748b; }
#kite-webview { flex: 1; width: 100%; min-width: 1200px; min-height: 800px; height: 100%; }
.dashboard-pane { flex: 1; padding: 24px; overflow-y: auto; display: flex; flex-direction: column; gap: 20px; }
.metrics-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.metric-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px 20px; }
.metric-label { font-size: 12px; font-weight: 500; color: #64748b; margin-bottom: 8px; }
.metric-value { font-size: 22px; font-weight: 600; }
.metric-sub { font-size: 12px; color: #64748b; margin-top: 6px; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.pos-green { color: #16a34a; }
.pos-red { color: #dc2626; }
.table-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
.table-header { padding: 16px 20px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { padding: 10px 16px; border-bottom: 1px solid #f1f5f9; text-align: left; }
th.num, td.num { text-align: right; }
.exch { font-size: 11px; color: #64748b; margin-left: 4px; }`,
  },
  {
    name: 'README.md',
    path: 'kitedesk-nwjs/README.md',
    language: 'markdown',
    summary: 'Step-by-step instructions to run NW.js in full desktop mode with pure DOM scraping.',
    content: `# KiteDesk — NW.js Zerodha Kite DOM Harvester & Custom Dashboard

Desktop NW.js application that opens https://kite.zerodha.com in full desktop mode (zero web API calls), detects login success, navigates to https://kite.zerodha.com/positions, and scrapes everything directly from #page-content.positions.

## How to Run

1. Download NW.js SDK (v0.86+) from https://nwjs.io/downloads/
2. Extract this zip into a folder named kitedesk-nwjs/
3. Run:
   nw ./kitedesk-nwjs
4. Sign in to Zerodha Kite; after login success, the app opens /positions automatically and scrapes User Name, NIFTY 50 level, and table[aria-label="Positions"] rows + Total P&L directly from the DOM.
5. Configuration and 1-to-1 scraper_data rows are saved locally in ./data/kitedesk.sqlite (WAL mode). Run \`node kitedesk-nwjs/external-reader.mjs\` from any separate app to read the live SQLite data.`,
  },
  {
    name: 'sqliteStore.js',
    path: 'kitedesk-nwjs/sqliteStore.js',
    language: 'javascript',
    summary:
      'NW.js / Node 26 local SQLite persistence module using node:sqlite WAL mode for offline config reuse and 1-to-1 scraper_data storage.',
    content: `(function () {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const fs = require('fs');
    const path = require('path');

    const dbPath = path.resolve(process.cwd(), 'data', 'kitedesk.sqlite');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    db.exec(\`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS app_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS scraper_data (
        scraper_id TEXT PRIMARY KEY,
        label_key  TEXT NOT NULL UNIQUE,
        page_url   TEXT NOT NULL,
        domain     TEXT NOT NULL,
        value_type TEXT NOT NULL,
        data_json  TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    \`);

    function detectType(v) {
      if (v === null || v === undefined) return 'null';
      if (Array.isArray(v)) return 'array';
      if (typeof v === 'object') return 'object';
      return typeof v;
    }

    window.KiteSqliteBridge = {
      dbPath,
      saveConfig(key, value) {
        db.prepare(
          'INSERT INTO app_config (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at'
        ).run(key, JSON.stringify(value), new Date().toISOString());
      },
      upsertData(entry) {
        const type = detectType(entry.value);
        const json = JSON.stringify(entry.value === undefined ? null : entry.value);
        const ts = entry.updatedAt || new Date().toISOString();
        db.prepare('DELETE FROM scraper_data WHERE label_key = ? AND scraper_id != ?').run(entry.labelKey, entry.scraperId);
        db.prepare(\`
          INSERT INTO scraper_data (scraper_id, label_key, page_url, domain, value_type, data_json, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(scraper_id) DO UPDATE SET
            label_key = excluded.label_key,
            page_url = excluded.page_url,
            domain = excluded.domain,
            value_type = excluded.value_type,
            data_json = excluded.data_json,
            updated_at = excluded.updated_at
        \`).run(entry.scraperId, entry.labelKey, entry.pageUrl, entry.domain, type, json, ts);
      }
    };
  } catch (err) {
    console.warn('node:sqlite unavailable in current NW.js runtime:', err.message);
  }
})();`,
  },
  {
    name: 'external-reader.mjs',
    path: 'kitedesk-nwjs/external-reader.mjs',
    language: 'javascript',
    summary:
      'Standalone companion script demonstrating how another app reads ./data/kitedesk.sqlite in read-only mode to display dashboard data.',
    content: `import { DatabaseSync } from 'node:sqlite';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'data', 'kitedesk.sqlite');
const db = new DatabaseSync(dbPath, { readOnly: true });

const rows = db.prepare(\`
  SELECT scraper_id, label_key, value_type, data_json, updated_at, page_url
  FROM scraper_data
  ORDER BY label_key ASC
\`).all();

console.log('=== External Companion Dashboard Data ===');
for (const row of rows) {
  console.log(\`[\${row.label_key}] (\${row.value_type}) @ \${row.updated_at}:\`, JSON.parse(row.data_json));
}

db.close();`,
  },
];
