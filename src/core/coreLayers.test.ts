import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDomPathOnHtml, isXPathExpression } from './domPathEvaluator';
import { scraperLayer, DEFAULT_PAGE_SCRAPERS } from './scraperLayer';
import { dataLayer } from './dataLayer';
import { compileWidgetDocument, extractTemplateParts } from './renderEngine';
import { DEFAULT_WIDGETS, reorderWidgets, resizeWidget } from './widgetRegistry';
import { KITE_POSITIONS_HTML_SAMPLE } from '../lib/kiteHarvester';

test('isXPathExpression distinguishes XPath from CSS selectors', () => {
  assert.equal(isXPathExpression("//table[@aria-label='Positions']/tfoot//div"), true);
  assert.equal(isXPathExpression('/html/body/div'), true);
  assert.equal(isXPathExpression('#page-content.positions tfoot .text-red'), false);
});

test('evaluateDomPathOnHtml extracts exact Kite Positions nodes via XPath', () => {
  const pnl = evaluateDomPathOnHtml(
    KITE_POSITIONS_HTML_SAMPLE,
    "//table[@aria-label='Positions']/tfoot//div"
  );
  assert.equal(pnl.matched, true);
  assert.equal(pnl.text, '-351.00');

  const symbol = evaluateDomPathOnHtml(
    KITE_POSITIONS_HTML_SAMPLE,
    "//table[@aria-label='Positions']/tbody/tr[1]//span[contains(@class,'tradingsymbol')]"
  );
  assert.equal(symbol.matched, true);
  assert.equal(symbol.text, 'NIFTY 8th DEC 26500 CE');
});

test('extractTemplateParts parses inline <css>...</style> and <script> blocks', () => {
  const sample = `
    <div class="dashboard-widget">
      <label>{USER_NAME}</label>
      <div class="green">P&amp;L</div>
      <div>{PROFIT_AND_LOSS}</div>
    </div>
    <script>console.log('hi');</script>
    <css>.dashboard-widget { color: red; } .green { color: green; }</style>
  `;
  const parts = extractTemplateParts(sample);
  assert.ok(parts.htmlBody.includes('{USER_NAME}'));
  assert.ok(parts.htmlBody.includes('{PROFIT_AND_LOSS}'));
  assert.equal(parts.inlineScript, "console.log('hi');");
  assert.ok(parts.inlineCss.includes('.green { color: green; }'));
});

test('compileWidgetDocument replaces Data Layer labels across HTML, CSS, and Script', () => {
  const pnlWidget = DEFAULT_WIDGETS.find((w) => w.id === 'widget-pnl-status');
  assert.ok(pnlWidget);
  const compiled = compileWidgetDocument(pnlWidget, {
    USER_NAME: 'Aarav Mehta',
    PROFIT_AND_LOSS: '+4,250.00',
    PNL_CLASS: 'green',
    POSITION_STATUS: '2 Open · 1 Closed',
    POSITIONS_HEADER: 'Positions (3)',
  });
  assert.ok(compiled.html.includes('Aarav Mehta'));
  assert.ok(compiled.html.includes('+4,250.00'));
  assert.ok(compiled.srcDoc.includes('.green { color: #16a34a; }'));
  assert.ok(compiled.usedLabels.includes('PROFIT_AND_LOSS'));
});

test('scraperLayer feeds dataLayer via RxJS and emits single dashboard load error on failure', async () => {
  scraperLayer.resetDashboardErrorGate();
  // Test healthy harvest first
  const okStatuses = await scraperLayer.harvestAll({ isDashboardLoad: true });
  assert.ok(okStatuses.some((s) => s.state === 'ok'));
  assert.equal(scraperLayer.dashboardLoadError$.value, null);
  assert.equal(dataLayer.getSnapshot().PROFIT_AND_LOSS, '-351.00');

  // Simulate auth failure on kite positions page and verify single-load error gating
  const failing = DEFAULT_PAGE_SCRAPERS.map((p) =>
    p.id === 'page-kite-positions' ? { ...p, simulateAuthError: true } : p
  );
  scraperLayer.updatePageScrapers(failing);
  scraperLayer.resetDashboardErrorGate();

  await scraperLayer.harvestAll({ isDashboardLoad: true });
  const firstErr = scraperLayer.dashboardLoadError$.value as {
    message: string;
    acknowledged: boolean;
  } | null;
  assert.ok(firstErr);
  assert.ok(firstErr.message.includes('https://kite.zerodha.com/positions'));

  // Dismissing and re-running without reset must NOT spam a second error banner on repeated loads
  scraperLayer.dismissDashboardError();
  await scraperLayer.harvestAll({ isDashboardLoad: true });
  const afterDismiss = scraperLayer.dashboardLoadError$.value as {
    acknowledged: boolean;
  } | null;
  assert.equal(afterDismiss?.acknowledged, true);

  // Restore clean defaults
  scraperLayer.updatePageScrapers(DEFAULT_PAGE_SCRAPERS);
  await scraperLayer.harvestAll({ forceReportErrors: true });
  assert.equal(scraperLayer.dashboardLoadError$.value, null);
  scraperLayer.stopTimers();
});

test('evaluateDomPathTyped extracts arrays, numbers, and JSON objects cleanly', async () => {
  const { evaluateDomPathTyped } = await import('./domPathEvaluator');

  const arrRes = evaluateDomPathTyped(
    KITE_POSITIONS_HTML_SAMPLE,
    "//table[@aria-label='Positions']/tbody/tr",
    'array'
  );
  assert.equal(arrRes.matched, true);
  assert.ok(Array.isArray(arrRes.value));
  assert.equal((arrRes.value as string[]).length, 1);

  const numRes = evaluateDomPathTyped(
    KITE_POSITIONS_HTML_SAMPLE,
    "//table[@aria-label='Positions']/tfoot//div",
    'number'
  );
  assert.equal(numRes.matched, true);
  assert.equal(numRes.value, -351);

  const jsonHtml = `<div id="json-payload">{"nifty":26318.4,"status":"OPEN"}</div>`;
  const jsonRes = evaluateDomPathTyped(jsonHtml, "//div[@id='json-payload']", 'json');
  assert.equal(jsonRes.matched, true);
  assert.deepEqual(jsonRes.value, { nifty: 26318.4, status: 'OPEN' });
});

test('scrapePageGroup records individual failedScraperIds when a selector fails to match', async () => {
  const pageWithBrokenSelector = {
    ...DEFAULT_PAGE_SCRAPERS[0],
    scrapers: [
      ...DEFAULT_PAGE_SCRAPERS[0].scrapers,
      {
        id: 'scr-broken-test',
        labelKey: 'BROKEN_LABEL',
        name: 'Broken Test Selector',
        pageUrl: DEFAULT_PAGE_SCRAPERS[0].pageUrl,
        domPath: "//div[@id='does-not-exist']",
        timer: 0,
        active: true,
      },
    ],
  };

  const status = await scraperLayer.scrapePageGroup(pageWithBrokenSelector);
  assert.equal(status.state, 'error');
  assert.ok(status.failedScraperIds['scr-broken-test']);
  assert.equal(status.failedScraperIds['scr-pnl'], undefined);
});

test('reorderWidgets moves widget to target slot and normalizes sequential order', () => {
  const reordered = reorderWidgets(
    DEFAULT_WIDGETS,
    'widget-positions-table',
    'widget-trader-profile'
  );
  assert.equal(reordered[0].id, 'widget-positions-table');
  assert.equal(reordered[0].order, 1);
  assert.equal(reordered[1].id, 'widget-trader-profile');
  assert.equal(reordered[1].order, 2);
});

test('resizeWidget updates colSpan and clamps custom heightPx cleanly', () => {
  const resized = resizeWidget(DEFAULT_WIDGETS, 'widget-trader-profile', {
    colSpan: 2,
    heightPx: 260,
  });
  const target = resized.find((w) => w.id === 'widget-trader-profile');
  assert.equal(target?.colSpan, 2);
  assert.equal(target?.heightPx, 260);

  const clamped = resizeWidget(resized, 'widget-trader-profile', { heightPx: 40 });
  assert.equal(clamped.find((w) => w.id === 'widget-trader-profile')?.heightPx, 100);

  const autoHeight = resizeWidget(clamped, 'widget-trader-profile', { heightPx: null });
  assert.equal(autoHeight.find((w) => w.id === 'widget-trader-profile')?.heightPx, undefined);
});



