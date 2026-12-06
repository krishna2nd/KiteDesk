import { BehaviorSubject, Subject, Subscription, interval } from 'rxjs';
import { KITE_POSITIONS_HTML_SAMPLE, parseKiteDomHtml } from '../lib/kiteHarvester';
import { ScraperValueType, evaluateDomPathTyped } from './domPathEvaluator';
import { sqliteBridge } from './sqliteBridge';

export interface ScraperInfo {
  id: string;
  labelKey: string;
  name: string;
  pageUrl: string;
  domPath: string; // XPath / XNode path or CSS selector
  valueType?: ScraperValueType; // 'auto' | 'string' | 'number' | 'json' | 'array'
  timer: number; // 0 = scrape once on load; > 0 = setInterval(timer ms)
  active: boolean;
}

export interface PageScraper {
  id: string;
  domain: string;
  pageUrl: string;
  timer: number; // 0 = load once; > 0 = reload page every timer ms
  active: boolean;
  simulateAuthError?: boolean;
  scrapers: ScraperInfo[];
}

export interface ScraperEmission {
  scraperId: string;
  labelKey: string;
  value: unknown;
  pageUrl: string;
  domain: string;
  scrapedAt: string;
  synthetic?: boolean; // Derived helper labels for widgets (not persisted as extra SQLite scrapers)
}

export interface PageScrapeStatus {
  pageId: string;
  pageUrl: string;
  domain: string;
  state: 'idle' | 'ok' | 'error' | 'disabled';
  lastScrapedAt: string | null;
  errorMessage: string | null;
  matchedCount: number;
  failedScraperIds: Record<string, string>;
}

export interface DashboardScrapeError {
  id: string;
  failedPages: Array<{ pageUrl: string; reason: string }>;
  message: string;
  acknowledged: boolean;
}

export const DEFAULT_PAGE_DOM_FIXTURES: Record<string, string> = {
  'https://kite.zerodha.com/positions': `<div class="app-nav">
    <div class="pinned-instruments">
      <div class="instrument-widget">
        <span>NIFTY 50</span>
        <span class="last-price">26,318.40</span>
        <span class="net-change">+76.25 (+0.29%)</span>
      </div>
    </div>
    <div class="user-nav"><span class="user-id">Aarav Mehta (AB4821)</span></div>
  </div>
  ${KITE_POSITIONS_HTML_SAMPLE}`,
  'https://kite.zerodha.com/dashboard': `<div class="app-nav">
    <div class="pinned-instruments">
      <div class="instrument-widget">
        <span>NIFTY 50</span>
        <span class="last-price">26,318.40</span>
        <span class="net-change">+76.25 (+0.29%)</span>
      </div>
    </div>
    <div class="user-nav">
      <span class="user-id">Aarav Mehta</span>
      <span class="client-id">AB4821</span>
    </div>
  </div>`,
  'https://www.nseindia.com/market-data/live-equity-market': `<div id="nse-market-strip">
    <div id="vix-value">13.84 (-2.15%)</div>
    <div id="advance-decline">1,412 Adv / 748 Dec</div>
  </div>`,
};

export const DEFAULT_PAGE_SCRAPERS: PageScraper[] = [
  {
    id: 'page-kite-positions',
    domain: 'kite.zerodha.com',
    pageUrl: 'https://kite.zerodha.com/positions',
    timer: 0,
    active: true,
    simulateAuthError: false,
    scrapers: [
      {
        id: 'scr-pnl',
        labelKey: 'PROFIT_AND_LOSS',
        name: 'Total P&L (tfoot)',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//table[@aria-label='Positions']/tfoot//div",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-pos-count',
        labelKey: 'POSITIONS_HEADER',
        name: 'Positions Count',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//h3[contains(@class,'page-title')]//span[contains(@class,'title')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-symbol',
        labelKey: 'PRIMARY_INSTRUMENT',
        name: 'Lead Position Instrument',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//table[@aria-label='Positions']/tbody/tr[1]//span[contains(@class,'tradingsymbol')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-qty',
        labelKey: 'PRIMARY_QTY',
        name: 'Lead Position Qty',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//table[@aria-label='Positions']/tbody/tr[1]//td[contains(@class,'quantity')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-ltp',
        labelKey: 'PRIMARY_LTP',
        name: 'Lead Position LTP',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//table[@aria-label='Positions']/tbody/tr[1]//td[contains(@class,'last-price')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-chg',
        labelKey: 'PRIMARY_CHG_PCT',
        name: 'Lead Position Chg %',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//table[@aria-label='Positions']/tbody/tr[1]//td[contains(@class,'change-percent')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-positions-array',
        labelKey: 'POSITIONS_ARRAY',
        name: 'Positions Rows Array',
        pageUrl: 'https://kite.zerodha.com/positions',
        domPath: "//table[@aria-label='Positions']/tbody/tr",
        valueType: 'array',
        timer: 3000,
        active: true,
      },
    ],
  },
  {
    id: 'page-kite-dashboard',
    domain: 'kite.zerodha.com',
    pageUrl: 'https://kite.zerodha.com/dashboard',
    timer: 0,
    active: true,
    simulateAuthError: false,
    scrapers: [
      {
        id: 'scr-user-name',
        labelKey: 'USER_NAME',
        name: 'Logged-in User Name',
        pageUrl: 'https://kite.zerodha.com/dashboard',
        domPath: "//div[contains(@class,'user-nav')]//span[contains(@class,'user-id')]",
        valueType: 'string',
        timer: 0,
        active: true,
      },
      {
        id: 'scr-nifty-level',
        labelKey: 'NIFTY_LEVEL',
        name: 'NIFTY 50 Spot Level',
        pageUrl: 'https://kite.zerodha.com/dashboard',
        domPath: "//div[contains(@class,'instrument-widget')][contains(.,'NIFTY 50')]//span[contains(@class,'last-price')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
      {
        id: 'scr-nifty-chg',
        labelKey: 'NIFTY_CHANGE',
        name: 'NIFTY 50 Net Change',
        pageUrl: 'https://kite.zerodha.com/dashboard',
        domPath: "//div[contains(@class,'instrument-widget')][contains(.,'NIFTY 50')]//span[contains(@class,'net-change')]",
        valueType: 'string',
        timer: 3000,
        active: true,
      },
    ],
  },
  {
    id: 'page-nse-live',
    domain: 'www.nseindia.com',
    pageUrl: 'https://www.nseindia.com/market-data/live-equity-market',
    timer: 10000,
    active: false,
    simulateAuthError: false,
    scrapers: [
      {
        id: 'scr-india-vix',
        labelKey: 'INDIA_VIX',
        name: 'India VIX Index',
        pageUrl: 'https://www.nseindia.com/market-data/live-equity-market',
        domPath: "//div[@id='vix-value']",
        valueType: 'string',
        timer: 10000,
        active: true,
      },
    ],
  },
];

export function extractDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'custom-domain';
  }
}

export function buildPositionsRowsHtml(rawHtml: string): string {
  const parsed = parseKiteDomHtml(rawHtml);
  if (parsed.error || parsed.positions.length === 0) return '';
  return parsed.positions
    .map((p) => {
      const pnlColor = p.pnl >= 0 ? '#16a34a' : '#dc2626';
      const chgColor = (p.changePercent ?? 0) >= 0 ? '#16a34a' : '#dc2626';
      return `<tr>
        <td class="mono">${p.product}</td>
        <td><strong>${p.tradingsymbol}</strong> <span class="muted">${p.exchange}</span></td>
        <td class="${p.status === 'Open' ? 'open' : 'closed'}">${p.status}</td>
        <td class="num mono">${p.quantity}</td>
        <td class="num mono">${p.averagePrice.toFixed(2)}</td>
        <td class="num mono">${p.lastPrice.toFixed(2)}</td>
        <td class="num mono" style="color:${pnlColor}">${p.pnl.toFixed(2)}</td>
        <td class="num mono" style="color:${chgColor}">${(p.changePercent ?? 0).toFixed(2)}%</td>
      </tr>`;
    })
    .join('');
}

const STORAGE_KEY = 'kitedesk.pageScrapers.v2';

function loadInitialPageScrapers(): PageScraper[] {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to defaults
    }
  }
  return DEFAULT_PAGE_SCRAPERS;
}

class ScraperLayerService {
  readonly pageScrapers$ = new BehaviorSubject<PageScraper[]>(loadInitialPageScrapers());
  readonly scraperStatuses$ = new BehaviorSubject<Record<string, PageScrapeStatus>>({});
  readonly dataEmissions$ = new Subject<ScraperEmission>();
  readonly dashboardLoadError$ = new BehaviorSubject<DashboardScrapeError | null>(null);

  private pageFixtures: Record<string, string> = { ...DEFAULT_PAGE_DOM_FIXTURES };
  private activeTimerSubs: Subscription[] = [];
  private webviewNodes = new Map<string, HTMLElement>();
  private dashboardErrorIssuedForLoad = false;

  setPageDomHtml(pageUrl: string, html: string) {
    this.pageFixtures[pageUrl] = html;
  }

  getPageDomHtml(pageUrl: string): string {
    return this.pageFixtures[pageUrl] || '';
  }

  registerWebview(pageId: string, element: HTMLElement | null) {
    if (element) {
      this.webviewNodes.set(pageId, element);
    } else {
      this.webviewNodes.delete(pageId);
    }
  }

  hydrateFromStorage(pages: PageScraper[]) {
    if (!Array.isArray(pages) || pages.length === 0) return;
    this.pageScrapers$.next(pages);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pages));
      } catch {
        // Ignore quota
      }
    }
    this.restartTimers();
  }

  updatePageScrapers(next: PageScraper[]) {
    this.pageScrapers$.next(next);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
    }
    void sqliteBridge.saveConfig('page_scrapers', next);
    this.restartTimers();
  }

  dismissDashboardError() {
    const current = this.dashboardLoadError$.value;
    if (current) {
      this.dashboardLoadError$.next({ ...current, acknowledged: true });
    }
  }

  resetDashboardErrorGate() {
    this.dashboardErrorIssuedForLoad = false;
  }

  /**
   * Executes DOM scraping for a single PageScraper group (either inside an NW.js <webview>
   * via executeScript or against the loaded desktop DOM document for that URL).
   */
  async scrapePageGroup(page: PageScraper): Promise<PageScrapeStatus> {
    if (!page.active) {
      const disabledStatus: PageScrapeStatus = {
        pageId: page.id,
        pageUrl: page.pageUrl,
        domain: page.domain,
        state: 'disabled',
        lastScrapedAt: null,
        errorMessage: null,
        matchedCount: 0,
        failedScraperIds: {},
      };
      this.setStatus(page.id, disabledStatus);
      return disabledStatus;
    }

    if (page.simulateAuthError) {
      const failedScraperIds: Record<string, string> = {};
      for (const s of page.scrapers) {
        if (s.active) {
          failedScraperIds[s.id] = `Failed to fetch data from ${page.pageUrl}`;
        }
      }
      const errStatus: PageScrapeStatus = {
        pageId: page.id,
        pageUrl: page.pageUrl,
        domain: page.domain,
        state: 'error',
        lastScrapedAt: new Date().toISOString(),
        errorMessage: `Failed to fetch data from ${page.pageUrl} (login session expired or selector blocked).`,
        matchedCount: 0,
        failedScraperIds,
      };
      this.setStatus(page.id, errStatus);
      return errStatus;
    }

    let htmlSource = this.pageFixtures[page.pageUrl] || '';

    // In NW.js desktop runtime, pull live outerHTML from the registered <webview>
    const wv = this.webviewNodes.get(page.id) as
      | (HTMLElement & { executeScript?: (opts: { code: string }, cb: (res: unknown[]) => void) => void })
      | undefined;

    if (wv && typeof wv.executeScript === 'function') {
      try {
        const remoteHtml = await new Promise<string>((resolve) => {
          wv.executeScript!(
            { code: 'document.documentElement ? document.documentElement.outerHTML : ""' },
            (results) => {
              resolve(Array.isArray(results) && typeof results[0] === 'string' ? results[0] : '');
            }
          );
        });
        if (remoteHtml) {
          htmlSource = remoteHtml;
          this.pageFixtures[page.pageUrl] = remoteHtml;
        }
      } catch {
        // Retain cached DOM fixture if WebView is still loading
      }
    }

    if (!htmlSource.trim()) {
      const failedScraperIds: Record<string, string> = {};
      for (const s of page.scrapers) {
        if (s.active) {
          failedScraperIds[s.id] = `Empty page DOM from ${page.pageUrl}`;
        }
      }
      const errStatus: PageScrapeStatus = {
        pageId: page.id,
        pageUrl: page.pageUrl,
        domain: page.domain,
        state: 'error',
        lastScrapedAt: new Date().toISOString(),
        errorMessage: `Failed to fetch data from ${page.pageUrl} (empty page DOM).`,
        matchedCount: 0,
        failedScraperIds,
      };
      this.setStatus(page.id, errStatus);
      return errStatus;
    }

    const now = new Date().toISOString();
    let matchedCount = 0;
    const failedScraperIds: Record<string, string> = {};
    const activeScrapers = page.scrapers.filter((s) => s.active);

    for (const scraper of activeScrapers) {
      const res = evaluateDomPathTyped(
        htmlSource,
        scraper.domPath,
        scraper.valueType || 'auto'
      );
      if (res.matched) {
        matchedCount += 1;
        this.dataEmissions$.next({
          scraperId: scraper.id,
          labelKey: scraper.labelKey,
          value: res.value,
          pageUrl: page.pageUrl,
          domain: page.domain,
          scrapedAt: now,
          synthetic: false,
        });
      } else {
        failedScraperIds[scraper.id] = `DOM path "${scraper.domPath}" matched 0 nodes on ${page.pageUrl}`;
      }
    }

    // Derived helper labels for widget templates (not stored as extra SQLite scraper rows)
    if (page.pageUrl.includes('positions')) {
      const parsedPos = parseKiteDomHtml(htmlSource);
      if (!parsedPos.error && parsedPos.positions.length > 0) {
        const openCount = parsedPos.positions.filter((p) => p.quantity !== 0).length;
        const closedCount = parsedPos.positions.filter((p) => p.quantity === 0).length;
        this.dataEmissions$.next({
          scraperId: 'derived-position-status',
          labelKey: 'POSITION_STATUS',
          value: `${openCount} Open · ${closedCount} Closed`,
          pageUrl: page.pageUrl,
          domain: page.domain,
          scrapedAt: now,
          synthetic: true,
        });
        this.dataEmissions$.next({
          scraperId: 'derived-open-count',
          labelKey: 'OPEN_POSITIONS_COUNT',
          value: String(openCount),
          pageUrl: page.pageUrl,
          domain: page.domain,
          scrapedAt: now,
          synthetic: true,
        });
        this.dataEmissions$.next({
          scraperId: 'derived-closed-count',
          labelKey: 'CLOSED_POSITIONS_COUNT',
          value: String(closedCount),
          pageUrl: page.pageUrl,
          domain: page.domain,
          scrapedAt: now,
          synthetic: true,
        });
        this.dataEmissions$.next({
          scraperId: 'derived-positions-table-rows',
          labelKey: 'POSITIONS_TABLE_ROWS',
          value: buildPositionsRowsHtml(htmlSource),
          pageUrl: page.pageUrl,
          domain: page.domain,
          scrapedAt: now,
          synthetic: true,
        });
      }
    }

    if (activeScrapers.length > 0 && matchedCount === 0) {
      const errStatus: PageScrapeStatus = {
        pageId: page.id,
        pageUrl: page.pageUrl,
        domain: page.domain,
        state: 'error',
        lastScrapedAt: now,
        errorMessage: `Failed to fetch data from ${page.pageUrl} (0 DOM paths matched).`,
        matchedCount: 0,
        failedScraperIds,
      };
      this.setStatus(page.id, errStatus);
      return errStatus;
    }

    const okStatus: PageScrapeStatus = {
      pageId: page.id,
      pageUrl: page.pageUrl,
      domain: page.domain,
      state: Object.keys(failedScraperIds).length > 0 ? 'error' : 'ok',
      lastScrapedAt: now,
      errorMessage:
        Object.keys(failedScraperIds).length > 0
          ? `${Object.keys(failedScraperIds).length} scraper(s) failed on ${page.pageUrl}.`
          : null,
      matchedCount,
      failedScraperIds,
    };
    this.setStatus(page.id, okStatus);
    return okStatus;
  }

  /**
   * Runs a full harvest pass across all active PageScrapers.
   * Only emits a dashboard error banner once per dashboard load (unless explicitly re-harvested).
   */
  async harvestAll(options?: { isDashboardLoad?: boolean; forceReportErrors?: boolean }): Promise<PageScrapeStatus[]> {
    const pages = this.pageScrapers$.value;
    const statuses = await Promise.all(pages.map((p) => this.scrapePageGroup(p)));

    const failed = statuses
      .filter((s) => s.state === 'error')
      .map((s) => ({
        pageUrl: s.pageUrl,
        reason: s.errorMessage || `Failed to fetch data from ${s.pageUrl}`,
      }));

    if (failed.length === 0) {
      this.dashboardLoadError$.next(null);
      this.dashboardErrorIssuedForLoad = false;
    } else if (options?.forceReportErrors || (options?.isDashboardLoad && !this.dashboardErrorIssuedForLoad)) {
      this.dashboardErrorIssuedForLoad = true;
      const urls = failed.map((f) => f.pageUrl).join(', ');
      this.dashboardLoadError$.next({
        id: `err-${Date.now()}`,
        failedPages: failed,
        message: `Failed to fetch data from ${urls}. Open Scraper Settings and show the WebView to investigate.`,
        acknowledged: false,
      });
    }

    return statuses;
  }

  restartTimers() {
    this.stopTimers();
    const pages = this.pageScrapers$.value;

    for (const page of pages) {
      if (!page.active) continue;

      if (page.timer > 0) {
        const sub = interval(page.timer).subscribe(() => {
          void this.scrapePageGroup(page);
        });
        this.activeTimerSubs.push(sub);
      }

      for (const scraper of page.scrapers) {
        if (!scraper.active || scraper.timer <= 0) continue;
        const sub = interval(scraper.timer).subscribe(() => {
          const html = this.pageFixtures[page.pageUrl] || '';
          if (!html || page.simulateAuthError) return;
          const res = evaluateDomPathTyped(
            html,
            scraper.domPath,
            scraper.valueType || 'auto'
          );
          if (res.matched) {
            this.dataEmissions$.next({
              scraperId: scraper.id,
              labelKey: scraper.labelKey,
              value: res.value,
              pageUrl: page.pageUrl,
              domain: page.domain,
              scrapedAt: new Date().toISOString(),
              synthetic: false,
            });
          }
        });
        this.activeTimerSubs.push(sub);
      }
    }
  }

  stopTimers() {
    for (const sub of this.activeTimerSubs) {
      sub.unsubscribe();
    }
    this.activeTimerSubs = [];
  }

  private setStatus(pageId: string, status: PageScrapeStatus) {
    this.scraperStatuses$.next({
      ...this.scraperStatuses$.value,
      [pageId]: status,
    });
  }
}

export const scraperLayer = new ScraperLayerService();
