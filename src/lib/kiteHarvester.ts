export type PositionStatusLabel = 'Open' | 'Closed';

export interface KitePosition {
  tradingsymbol: string;
  rawSymbol?: string;
  exchange: string;
  product: 'NRML' | 'MIS' | 'CNC' | string;
  quantity: number;
  averagePrice: number;
  lastPrice: number;
  pnl: number;
  changePercent?: number;
  realised: number;
  unrealised: number;
  status: PositionStatusLabel;
}

export interface NiftyTick {
  time: string;
  value: number;
}

export interface KiteHarvestSnapshot {
  loggedIn: boolean;
  sourceUrl: string;
  harvestedAt: string;
  userName: string;
  clientId: string;
  broker: string;
  niftyLevel: number;
  niftyPrevClose: number;
  niftyChange: number;
  niftyChangePct: number;
  niftyDayHigh: number;
  niftyDayLow: number;
  niftyHistory: NiftyTick[];
  positions: KitePosition[];
  scrapedTotalPnl?: number | null;
}

export interface HarvesterRuleConfig {
  loginUrlPattern: string;
  positionsUrl: string;
  userSelector: string;
  niftySelector: string;
  positionsTableSelector: string;
  positionsRowSelector: string;
  pollIntervalMs: number;
  fullDesktopMode: boolean;
}

export interface PositionSummary {
  totalCount: number;
  openCount: number;
  closedCount: number;
  totalPnl: number;
  realisedPnl: number;
  unrealisedPnl: number;
  overallStatus: 'Net Profit' | 'Net Loss' | 'Breakeven' | 'No Positions';
}

export const DEFAULT_HARVESTER_RULES: HarvesterRuleConfig = {
  loginUrlPattern: '/(connect/login|forgot|signup)',
  positionsUrl: 'https://kite.zerodha.com/positions',
  userSelector: '.user-nav .user-id, .user-nav .username, .header-right .user-id, .profile-name',
  niftySelector: '.pinned-instruments .instrument-widget, .marketwatch-wrap .instrument',
  positionsTableSelector: '#page-content.positions table[aria-label="Positions"]',
  positionsRowSelector: '#page-content.positions table[aria-label="Positions"] tbody tr',
  pollIntervalMs: 2000,
  fullDesktopMode: true,
};

export function detectKiteLoginSuccess(params: {
  url: string;
  hasNavShell: boolean;
}): { loggedIn: boolean; stage: 'login_screen' | 'authenticating' | 'authenticated' } {
  const { url, hasNavShell } = params;
  const onAuthScreen = /\/(connect\/login|forgot|signup)/i.test(url);
  if (onAuthScreen) {
    return { loggedIn: false, stage: 'login_screen' };
  }
  if (hasNavShell) {
    return { loggedIn: true, stage: 'authenticated' };
  }
  return { loggedIn: false, stage: 'authenticating' };
}

export function computePositionSummary(
  positions: KitePosition[],
  scrapedTotalPnl?: number | null
): PositionSummary {
  if (positions.length === 0) {
    return {
      totalCount: 0,
      openCount: 0,
      closedCount: 0,
      totalPnl: typeof scrapedTotalPnl === 'number' ? Number(scrapedTotalPnl.toFixed(2)) : 0,
      realisedPnl: 0,
      unrealisedPnl: 0,
      overallStatus: 'No Positions',
    };
  }

  let openCount = 0;
  let closedCount = 0;
  let totalPnl = 0;
  let realisedPnl = 0;
  let unrealisedPnl = 0;

  for (const pos of positions) {
    if (pos.quantity !== 0) {
      openCount += 1;
    } else {
      closedCount += 1;
    }
    totalPnl += pos.pnl;
    realisedPnl += pos.realised;
    unrealisedPnl += pos.unrealised;
  }

  const roundedTotal =
    typeof scrapedTotalPnl === 'number'
      ? Number(scrapedTotalPnl.toFixed(2))
      : Number(totalPnl.toFixed(2));
  const overallStatus =
    roundedTotal > 0 ? 'Net Profit' : roundedTotal < 0 ? 'Net Loss' : 'Breakeven';

  return {
    totalCount: positions.length,
    openCount,
    closedCount,
    totalPnl: roundedTotal,
    realisedPnl: Number(realisedPnl.toFixed(2)),
    unrealisedPnl: Number(unrealisedPnl.toFixed(2)),
    overallStatus,
  };
}

export function formatInr(amount: number): string {
  const num = Number(amount || 0);
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  const formatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₹${formatted}`;
}

export function formatIndexLevel(value: number): string {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseNumericText(raw: string): number {
  const cleaned = raw.replace(/,/g, '').replace(/[^0-9.-]/g, '');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : 0;
}

function stripTags(html: string): string {
  return html
    .replace(/<span[^>]*class="[^"]*weekly[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTdByClass(rowHtml: string, className: string): string | null {
  const regex = new RegExp(
    `<td[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/td>`,
    'i'
  );
  const match = rowHtml.match(regex);
  return match ? match[1] : null;
}

/**
 * Pure DOM HTML scraper for Zerodha Kite's desktop Positions page (#page-content.positions)
 * and top header bar (.user-nav + .pinned-instruments). Never makes any network/API calls.
 */
export function parseKiteDomHtml(rawHtml: string): {
  format: 'dom_html';
  userName: string;
  clientId: string;
  niftyLevel: number;
  niftyChange: number;
  niftyChangePct: number;
  positions: KitePosition[];
  totalPnl: number | null;
  pageTitleCount: string | null;
  error?: string;
} {
  const trimmed = rawHtml.trim();
  if (!trimmed) {
    return {
      format: 'dom_html',
      userName: '',
      clientId: '',
      niftyLevel: 0,
      niftyChange: 0,
      niftyChangePct: 0,
      positions: [],
      totalPnl: null,
      pageTitleCount: null,
      error: 'HTML input is empty. Paste Zerodha Kite #page-content.positions DOM HTML.',
    };
  }

  const userMatch = trimmed.match(
    /class="[^"]*(?:user-id|profile-name|username)[^"]*"[^>]*>([^<]+)</i
  );
  const niftyMatch = trimmed.match(
    /NIFTY\s*50[\s\S]*?class="[^"]*(?:last-price|price|ltp)[^"]*"[^>]*>([^<]+)</i
  );
  const niftyChangeMatch = trimmed.match(
    /NIFTY\s*50[\s\S]*?class="[^"]*(?:change-percent|net-change|change)[^"]*"[^>]*>([^<]+)</i
  );
  const pageTitleMatch = trimmed.match(
    /class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i
  );

  // Extract rows exclusively from <tbody> so <thead> and <tfoot> aren't treated as positions
  const tbodyMatch = trimmed.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const rowsScope = tbodyMatch ? tbodyMatch[1] : trimmed;

  const positions: KitePosition[] = [];
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null = rowRegex.exec(rowsScope);

  while (rowMatch !== null) {
    const rowHtml = rowMatch[1];

    // Prefer Zerodha Kite's semantic td.* class names from #page-content.positions
    const productCell = extractTdByClass(rowHtml, 'product');
    const instrumentCell = extractTdByClass(rowHtml, 'instrument');
    const quantityCell = extractTdByClass(rowHtml, 'quantity');

    if (instrumentCell && quantityCell) {
      const cleanedInstrument = instrumentCell.replace(
        /<span[^>]*class="[^"]*\bweekly\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi,
        ''
      );
      const symbolSpan = cleanedInstrument.match(
        /<span[^>]*class="[^"]*\btradingsymbol\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i
      );
      const exchangeSpan = cleanedInstrument.match(
        /<span[^>]*class="[^"]*\bexchange\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i
      );
      const ariaMatch = cleanedInstrument.match(/aria-label="[^"]*for\s+([A-Z0-9_-]+)/i);

      const avgCell = extractTdByClass(rowHtml, 'average-price');
      const ltpCell = extractTdByClass(rowHtml, 'last-price');
      const pnlCell = extractTdByClass(rowHtml, 'pnl');
      const chgCell = extractTdByClass(rowHtml, 'change-percent');

      const tradingsymbol = symbolSpan
        ? stripTags(symbolSpan[1])
        : stripTags(instrumentCell);
      const exchange = exchangeSpan ? stripTags(exchangeSpan[1]) : 'NFO';
      const product = productCell ? stripTags(productCell) : 'NRML';
      const qty = parseNumericText(stripTags(quantityCell));
      const averagePrice = avgCell ? parseNumericText(stripTags(avgCell)) : 0;
      const lastPrice = ltpCell ? parseNumericText(stripTags(ltpCell)) : 0;
      const pnl = pnlCell ? parseNumericText(stripTags(pnlCell)) : 0;
      const changePercent = chgCell ? parseNumericText(stripTags(chgCell)) : 0;
      const isClosedByClass = /<td[^>]*class="[^"]*\bclosed\b[^"]*"/i.test(rowHtml);
      const isClosed = qty === 0 || isClosedByClass;

      positions.push({
        tradingsymbol,
        rawSymbol: ariaMatch ? ariaMatch[1] : tradingsymbol,
        exchange,
        product,
        quantity: qty,
        averagePrice,
        lastPrice,
        pnl,
        changePercent,
        realised: isClosed ? pnl : 0,
        unrealised: !isClosed ? pnl : 0,
        status: isClosed ? 'Closed' : 'Open',
      });
    } else {
      // Generic fallback for plain <td> tables
      const cellRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
      const cells: string[] = [];
      let cellMatch: RegExpExecArray | null = cellRegex.exec(rowHtml);
      while (cellMatch !== null) {
        cells.push(stripTags(cellMatch[1]));
        cellMatch = cellRegex.exec(rowHtml);
      }
      if (cells.length >= 6 && !rowHtml.toLowerCase().includes('total p&l')) {
        const qty = parseNumericText(cells[2]);
        const pnl = parseNumericText(cells[5]);
        positions.push({
          product: cells[0] || 'NRML',
          tradingsymbol: cells[1] || 'UNKNOWN',
          exchange: (cells[1] || '').includes('NIFTY') ? 'NFO' : 'NSE',
          quantity: qty,
          averagePrice: parseNumericText(cells[3]),
          lastPrice: parseNumericText(cells[4]),
          pnl,
          realised: qty === 0 ? pnl : 0,
          unrealised: qty !== 0 ? pnl : 0,
          status: qty === 0 ? 'Closed' : 'Open',
        });
      }
    }

    rowMatch = rowRegex.exec(rowsScope);
  }

  // Extract Total P&L from <tfoot> if present
  let totalPnl: number | null = null;
  const tfootMatch = trimmed.match(/<tfoot[^>]*>([\s\S]*?)<\/tfoot>/i);
  if (tfootMatch) {
    const tfootDivMatch = tfootMatch[1].match(
      /Total\s*P(?:&amp;|&)L[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>/i
    );
    if (tfootDivMatch) {
      totalPnl = parseNumericText(stripTags(tfootDivMatch[1]));
    }
  }

  const niftyLevel = niftyMatch ? parseNumericText(niftyMatch[1]) : 0;
  const niftyChange = niftyChangeMatch ? parseNumericText(niftyChangeMatch[1]) : 0;

  if (positions.length === 0 && !userMatch && !niftyMatch) {
    return {
      format: 'dom_html',
      userName: '',
      clientId: '',
      niftyLevel: 0,
      niftyChange: 0,
      niftyChangePct: 0,
      positions: [],
      totalPnl: null,
      pageTitleCount: pageTitleMatch ? stripTags(pageTitleMatch[1]) : null,
      error:
        'Could not locate Kite position rows (table[aria-label="Positions"] tbody tr) or header DOM elements.',
    };
  }

  return {
    format: 'dom_html',
    userName: userMatch ? userMatch[1].trim() : '',
    clientId: userMatch ? userMatch[1].trim() : '',
    niftyLevel,
    niftyChange,
    niftyChangePct: niftyLevel > 0 ? Number(((niftyChange / niftyLevel) * 100).toFixed(2)) : 0,
    positions,
    totalPnl,
    pageTitleCount: pageTitleMatch ? stripTags(pageTitleMatch[1]) : null,
  };
}

export const KITE_POSITIONS_HTML_SAMPLE = `<div id="page-content" tabindex="-1" class="page-content positions"><div class="positions format-page"><div class="page-header has-data"><header class="data-table-header"><h3 class="page-title small"><span class="title">Positions (1)</span></h3></header></div><section class="open-positions table-wrapper"><div><section class="table-wrapper open-positions"><div class="net-positions"><div tabindex="-1" id="x4lgqxtrd9i" class="data-table fold-header sticky"><div class="table-content-wrapper"><div class="table-wrapper"><table aria-label="Positions"><thead><tr><th scope="col" class="select-cell"></th><th scope="col" class="product">Product</th><th scope="col" class="instrument">Instrument</th><th scope="col" class="quantity right">Qty.</th><th scope="col" class="average-price right">Avg.</th><th scope="col" class="last-price right">LTP</th><th scope="col" class="pnl right">P&amp;L</th><th scope="col" class="change-percent right">Chg.</th><th scope="col" class="col-menu"></th></tr></thead><tbody><tr aria-selected="false" tabindex="0" data-uid="position.10958082.NRML0" class="focused"><td class="select-cell"></td><td class="open product"><span class="text-label small aqua span-text-right indigo">NRML</span></td><td class="open instrument pos-relative"><a href="" aria-label="Exit position for NIFTY26D0826500CE, opens the order window" class="initial"><span class="tradingsymbol span-text-right">NIFTY 8<sup>th <span class="weekly">w</span></sup> DEC 26500 CE</span> <span class="exchange text-xxsmall dim span-text-right">NFO</span></a></td><td class="text-sell open quantity right"><span class="span-text-right">-1755</span></td><td class="open average-price right"><span class="span-text-right">3.05</span></td><td class="open last-price right"><span class="span-text-right">3.25</span></td><td class="text-red open pnl right"><span class="span-text-right">-351.00</span></td><td class="text-green open change-percent right"><span class="span-text-right">6.56%</span></td><td class="col-menu"></td></tr></tbody><tfoot><tr><td colspan="5"></td><td class="text-right"><span>Total P&amp;L</span></td><td class="text-right"><div class="text-red">-351.00</div></td><td class="change-percent"></td><td class="col-menu"></td></tr></tfoot></table></div></div></div></div></section></div></section></div></div>`;

export const INITIAL_LOGGED_IN_SNAPSHOT: KiteHarvestSnapshot = {
  loggedIn: true,
  sourceUrl: 'https://kite.zerodha.com/positions',
  harvestedAt: '2026-12-05T14:22:18.000Z',
  userName: 'Aarav Mehta',
  clientId: 'AB4821',
  broker: 'ZERODHA',
  niftyLevel: 26318.4,
  niftyPrevClose: 26242.15,
  niftyChange: 76.25,
  niftyChangePct: 0.29,
  niftyDayHigh: 26348.9,
  niftyDayLow: 26198.1,
  niftyHistory: [
    { time: '09:15', value: 26248.1 },
    { time: '09:45', value: 26262.4 },
    { time: '10:15', value: 26251.8 },
    { time: '10:45', value: 26279.3 },
    { time: '11:15', value: 26294.6 },
    { time: '11:45', value: 26286.0 },
    { time: '12:15', value: 26301.25 },
    { time: '12:45', value: 26311.8 },
    { time: '13:15', value: 26305.4 },
    { time: '13:45', value: 26322.1 },
    { time: '14:15', value: 26318.4 },
  ],
  positions: [
    {
      tradingsymbol: 'NIFTY 8th DEC 26500 CE',
      rawSymbol: 'NIFTY26D0826500CE',
      exchange: 'NFO',
      product: 'NRML',
      quantity: -1755,
      averagePrice: 3.05,
      lastPrice: 3.25,
      pnl: -351.0,
      changePercent: 6.56,
      realised: 0,
      unrealised: -351.0,
      status: 'Open',
    },
  ],
  scrapedTotalPnl: -351.0,
};

export function stepMarketSnapshot(
  current: KiteHarvestSnapshot,
  deltaNifty: number
): KiteHarvestSnapshot {
  const nextNifty = Number((current.niftyLevel + deltaNifty).toFixed(2));
  const nextChange = Number((nextNifty - current.niftyPrevClose).toFixed(2));
  const nextPct = Number(((nextChange / current.niftyPrevClose) * 100).toFixed(2));

  const updatedPositions = current.positions.map((pos) => {
    if (pos.quantity === 0) return pos;
    const beta = pos.tradingsymbol.includes('FUT')
      ? 1.0
      : pos.tradingsymbol.includes('CE')
        ? 0.02
        : 0.1;
    const nextLtp = Number(Math.max(0.05, pos.lastPrice + deltaNifty * beta).toFixed(2));
    const nextPnl = Number(((nextLtp - pos.averagePrice) * pos.quantity).toFixed(2));
    const nextChgPct =
      pos.averagePrice > 0
        ? Number((((nextLtp - pos.averagePrice) / pos.averagePrice) * 100).toFixed(2))
        : 0;
    return {
      ...pos,
      lastPrice: nextLtp,
      pnl: nextPnl,
      changePercent: nextChgPct,
      unrealised: nextPnl,
    };
  });

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const nextHistory = [
    ...current.niftyHistory.slice(-14),
    { time: `${hh}:${mm}:${ss}`, value: nextNifty },
  ];

  const nextTotal = Number(
    updatedPositions.reduce((sum, p) => sum + p.pnl, 0).toFixed(2)
  );

  return {
    ...current,
    harvestedAt: now.toISOString(),
    niftyLevel: nextNifty,
    niftyChange: nextChange,
    niftyChangePct: nextPct,
    niftyDayHigh: Math.max(current.niftyDayHigh, nextNifty),
    niftyDayLow: Math.min(current.niftyDayLow, nextNifty),
    niftyHistory: nextHistory,
    positions: updatedPositions,
    scrapedTotalPnl: nextTotal,
  };
}
