import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectKiteLoginSuccess,
  computePositionSummary,
  parseKiteDomHtml,
  formatInr,
  formatIndexLevel,
  stepMarketSnapshot,
  INITIAL_LOGGED_IN_SNAPSHOT,
  KITE_POSITIONS_HTML_SAMPLE,
} from './kiteHarvester';
import { buildZipArchive } from './zipBuilder';
import { NWJS_PROJECT_FILES } from './nwjsTemplates';

test('detectKiteLoginSuccess identifies login screen vs authenticated desktop shell', () => {
  const loginRes = detectKiteLoginSuccess({
    url: 'https://kite.zerodha.com/connect/login?v=3',
    hasNavShell: false,
  });
  assert.equal(loginRes.loggedIn, false);
  assert.equal(loginRes.stage, 'login_screen');

  const authedRes = detectKiteLoginSuccess({
    url: 'https://kite.zerodha.com/positions',
    hasNavShell: true,
  });
  assert.equal(authedRes.loggedIn, true);
  assert.equal(authedRes.stage, 'authenticated');
});

test('parseKiteDomHtml parses exact Zerodha Kite #page-content.positions HTML', () => {
  const result = parseKiteDomHtml(KITE_POSITIONS_HTML_SAMPLE);
  assert.equal(result.error, undefined);
  assert.equal(result.pageTitleCount, 'Positions (1)');
  assert.equal(result.positions.length, 1);

  const pos = result.positions[0];
  assert.equal(pos.product, 'NRML');
  assert.equal(pos.tradingsymbol, 'NIFTY 8th DEC 26500 CE');
  assert.equal(pos.rawSymbol, 'NIFTY26D0826500CE');
  assert.equal(pos.exchange, 'NFO');
  assert.equal(pos.quantity, -1755);
  assert.equal(pos.averagePrice, 3.05);
  assert.equal(pos.lastPrice, 3.25);
  assert.equal(pos.pnl, -351);
  assert.equal(pos.changePercent, 6.56);
  assert.equal(pos.status, 'Open');
  assert.equal(result.totalPnl, -351);
});

test('parseKiteDomHtml extracts userName and NIFTY 50 when desktop header DOM is included', () => {
  const combinedHtml = `
    <div class="app-nav">
      <div class="pinned-instruments">
        <div class="instrument-widget">
          <span>NIFTY 50</span>
          <span class="last-price">26,318.40</span>
          <span class="net-change">+76.25</span>
        </div>
      </div>
      <div class="user-nav"><span class="user-id">AB4821</span></div>
    </div>
    ${KITE_POSITIONS_HTML_SAMPLE}
  `;
  const result = parseKiteDomHtml(combinedHtml);
  assert.equal(result.error, undefined);
  assert.equal(result.userName, 'AB4821');
  assert.equal(result.niftyLevel, 26318.4);
  assert.equal(result.niftyChange, 76.25);
  assert.equal(result.positions.length, 1);
});

test('parseKiteDomHtml returns validation error on empty or non-Kite HTML', () => {
  const emptyRes = parseKiteDomHtml('   ');
  assert.ok(emptyRes.error);

  const unrelatedRes = parseKiteDomHtml('<div>Hello world</div>');
  assert.ok(unrelatedRes.error);
});

test('computePositionSummary handles short open positions and scraped Total P&L', () => {
  const summary = computePositionSummary(
    INITIAL_LOGGED_IN_SNAPSHOT.positions,
    INITIAL_LOGGED_IN_SNAPSHOT.scrapedTotalPnl
  );
  assert.equal(summary.totalCount, 1);
  assert.equal(summary.openCount, 1);
  assert.equal(summary.closedCount, 0);
  assert.equal(summary.totalPnl, -351);
  assert.equal(summary.overallStatus, 'Net Loss');
});

test('formatInr and formatIndexLevel format Indian numbers cleanly', () => {
  assert.equal(formatInr(-351), '-₹351.00');
  assert.equal(formatInr(2418.75), '+₹2,418.75');
  assert.equal(formatIndexLevel(26318.4), '26,318.40');
});

test('stepMarketSnapshot updates NIFTY level and short position M2M accurately', () => {
  const next = stepMarketSnapshot(INITIAL_LOGGED_IN_SNAPSHOT, 25);
  assert.equal(next.niftyLevel, 26343.4);
  assert.equal(next.positions[0].lastPrice, 3.75);
  // (-1755) * (3.75 - 3.05) = -1228.50
  assert.equal(next.positions[0].pnl, -1228.5);
});

test('buildZipArchive produces valid PKzip archive with zero-API NW.js harvester', () => {
  const bytes = buildZipArchive(
    NWJS_PROJECT_FILES.map((f) => ({ path: f.path, content: f.content }))
  );
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const harvesterFile = NWJS_PROJECT_FILES.find((f) => f.name === 'harvester.js');
  assert.ok(harvesterFile);
  assert.equal(harvesterFile.content.includes('/oms/'), false);
  assert.equal(harvesterFile.content.includes('table[aria-label="Positions"]'), true);
});
