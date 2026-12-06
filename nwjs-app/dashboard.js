/**
 * KiteDesk NW.js Pure DOM Dashboard Controller
 * Forces desktop user-agent and full desktop window dimensions so Zerodha Kite renders
 * its full desktop #page-content.positions table, then scrapes DOM periodically.
 */

(function () {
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

  // Maximize NW.js window so Kite always opens in full desktop mode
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
    return `${sign}₹${formatted}`;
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

    // Automatically open /positions once login succeeds so positions DOM is present
    if (!snapshot.onPositionsPage && !navigatedToPositionsAfterLogin && webview) {
      navigatedToPositionsAfterLogin = true;
      webview.src = 'https://kite.zerodha.com/positions';
      return;
    }

    const time = new Date(snapshot.harvestedAt).toLocaleTimeString();
    sessionMeta.textContent = `DOM Scraped · ${snapshot.userName} · ${time}`;
    dashUserName.textContent = snapshot.userName || 'Kite Trader';
    dashClientId.textContent = `Client ID ${snapshot.clientId || '--'}`;

    if (typeof snapshot.niftyLevel === 'number') {
      dashNiftyLevel.textContent = snapshot.niftyLevel.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      const sign = snapshot.niftyChange >= 0 ? '+' : '';
      dashNiftyChange.textContent = `${sign}${Number(snapshot.niftyChange || 0).toFixed(2)}`;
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
    dashPosSummary.textContent = `${openCount} open · ${closedCount} closed`;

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
        return `
          <tr>
            <td>${p.product}</td>
            <td class="symbol-cell">${p.tradingsymbol} <span class="exch">${p.exchange}</span></td>
            <td class="${isOpen ? 'status-open' : 'status-closed'}">${p.status}</td>
            <td class="num mono">${p.quantity}</td>
            <td class="num mono">${Number(p.averagePrice).toFixed(2)}</td>
            <td class="num mono">${Number(p.lastPrice).toFixed(2)}</td>
            <td class="num mono ${pnlClass}">${formatInr(p.pnl)}</td>
            <td class="num mono ${chgClass}">${Number(p.changePercent || 0).toFixed(2)}%</td>
          </tr>
        `;
      })
      .join('');
  }

  function runDomScrape() {
    if (!window.KiteHarvesterBridge || !webview) return;
    window.KiteHarvesterBridge.harvestFromWebview(webview, (snapshot) => {
      renderDashboard(snapshot);
    });
  }

  if (webview) {
    if (typeof webview.setUserAgentOverride === 'function') {
      webview.setUserAgentOverride(DESKTOP_USER_AGENT);
    }

    webview.addEventListener('loadstop', () => {
      if (typeof webview.getURL === 'function') {
        kiteUrlEl.textContent = webview.getURL();
      }
      runDomScrape();
    });

    webview.addEventListener('contentload', () => {
      runDomScrape();
      if (!pollTimer) {
        pollTimer = setInterval(runDomScrape, 2000);
      }
    });
  }

  // Start in full desktop Kite view until user logs in or switches to dashboard
  setPaneVisibility(true);

  btnViewKite.addEventListener('click', () => {
    setPaneVisibility(!showingKiteDesktop);
  });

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
})();
