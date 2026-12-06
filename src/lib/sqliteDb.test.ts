import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { KiteSqliteStore, readSqliteForExternalApp } from './sqliteDb';

test('KiteSqliteStore stores config across re-opens and enforces 1-to-1 scraper_data map with typed values', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitedesk-sqlite-'));
  const dbFile = path.join(tmpDir, 'test.sqlite');

  try {
    const store = new KiteSqliteStore(dbFile);

    // 1. Save configuration (persists across restarts / offline re-open)
    const samplePages = [{ id: 'p1', pageUrl: 'https://kite.zerodha.com/positions', active: true }];
    store.setConfig('page_scrapers', samplePages);
    store.setConfig('dashboard_widgets', [{ id: 'w1', enabled: true }]);

    // 2. Upsert arbitrary types (string, number, array, object) for scrapers
    store.upsertScraperData({
      scraperId: 'scr-user',
      labelKey: 'USER_NAME',
      pageUrl: 'https://kite.zerodha.com/dashboard',
      domain: 'kite.zerodha.com',
      value: 'Aarav Mehta',
      updatedAt: '2026-12-06T08:00:00.000Z',
    });

    store.upsertScraperData({
      scraperId: 'scr-pnl-num',
      labelKey: 'PNL_NUMERIC',
      pageUrl: 'https://kite.zerodha.com/positions',
      domain: 'kite.zerodha.com',
      value: -351.25,
      updatedAt: '2026-12-06T08:00:00.000Z',
    });

    store.upsertScraperData({
      scraperId: 'scr-pos-array',
      labelKey: 'POSITIONS_ARRAY',
      pageUrl: 'https://kite.zerodha.com/positions',
      domain: 'kite.zerodha.com',
      value: ['NRML NIFTY 8th DEC 26500 CE -1755 -351.00'],
      updatedAt: '2026-12-06T08:00:00.000Z',
    });

    store.upsertScraperData({
      scraperId: 'scr-meta-json',
      labelKey: 'MARKET_JSON',
      pageUrl: 'https://kite.zerodha.com/dashboard',
      domain: 'kite.zerodha.com',
      value: { nifty: 26318.4, vix: 13.84, open: true },
      updatedAt: '2026-12-06T08:00:00.000Z',
    });

    // 3. Re-upsert the SAME scraperId -> strictly 1 entry per scraper (no duplicate row)
    store.upsertScraperData({
      scraperId: 'scr-pnl-num',
      labelKey: 'PNL_NUMERIC',
      pageUrl: 'https://kite.zerodha.com/positions',
      domain: 'kite.zerodha.com',
      value: 1240.5,
      updatedAt: '2026-12-06T08:05:00.000Z',
    });

    const rows = store.getAllScraperData();
    assert.equal(rows.length, 4);
    const updatedPnl = rows.find((r) => r.scraperId === 'scr-pnl-num');
    assert.equal(updatedPnl?.value, 1240.5);
    assert.equal(updatedPnl?.valueType, 'number');
    assert.equal(updatedPnl?.updatedAt, '2026-12-06T08:05:00.000Z');
    store.close();

    // 4. Re-open offline (new store instance) -> config & data are preserved
    const reopened = new KiteSqliteStore(dbFile);
    const cfg = reopened.getConfig<typeof samplePages>('page_scrapers');
    assert.deepEqual(cfg?.value, samplePages);
    assert.equal(reopened.getAllScraperData().length, 4);

    // 5. External app read-only check while WAL store is open
    const external = readSqliteForExternalApp(dbFile);
    assert.equal(external.entries.length, 4);
    assert.equal(external.byLabel.USER_NAME.value, 'Aarav Mehta');
    assert.equal(external.byLabel.PNL_NUMERIC.value, 1240.5);
    assert.deepEqual(external.byLabel.POSITIONS_ARRAY.value, [
      'NRML NIFTY 8th DEC 26500 CE -1755 -351.00',
    ]);
    assert.deepEqual(external.byLabel.MARKET_JSON.value, {
      nifty: 26318.4,
      vix: 13.84,
      open: true,
    });
    assert.ok(external.configKeys.includes('page_scrapers'));
    assert.ok(external.configKeys.includes('dashboard_widgets'));

    reopened.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
