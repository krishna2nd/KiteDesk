import { BehaviorSubject } from 'rxjs';
import { sqliteBridge } from './sqliteBridge';

export interface DashboardWidget {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
  order: number;
  colSpan: 1 | 2 | 3;
  heightPx?: number;
  template: string;
  css: string;
  script: string;
}

export function reorderWidgets(
  widgets: DashboardWidget[],
  sourceId: string,
  targetId: string
): DashboardWidget[] {
  if (sourceId === targetId) return widgets;
  const sorted = [...widgets].sort((a, b) => a.order - b.order);
  const fromIdx = sorted.findIndex((w) => w.id === sourceId);
  const toIdx = sorted.findIndex((w) => w.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return widgets;
  const [moved] = sorted.splice(fromIdx, 1);
  sorted.splice(toIdx, 0, moved);
  return sorted.map((w, idx) => ({ ...w, order: idx + 1 }));
}

export function resizeWidget(
  widgets: DashboardWidget[],
  id: string,
  size: { colSpan?: 1 | 2 | 3; heightPx?: number | null }
): DashboardWidget[] {
  return widgets.map((w) => {
    if (w.id !== id) return w;
    const next: DashboardWidget = { ...w };
    if (size.colSpan === 1 || size.colSpan === 2 || size.colSpan === 3) {
      next.colSpan = size.colSpan;
    }
    if (size.heightPx === null) {
      delete next.heightPx;
    } else if (typeof size.heightPx === 'number' && Number.isFinite(size.heightPx)) {
      next.heightPx = Math.min(Math.max(Math.round(size.heightPx), 100), 640);
    }
    return next;
  });
}

export const DEFAULT_WIDGETS: DashboardWidget[] = [
  {
    id: 'widget-trader-profile',
    title: 'Trader Profile',
    description: 'Displays the logged-in Zerodha Kite user name scraped from the header DOM.',
    enabled: true,
    order: 1,
    colSpan: 1,
    template: `<div class="dashboard-widget">
  <div class="label-title">User Name</div>
  <div class="user-value">{USER_NAME}</div>
  <div class="meta-line">DOM Source · kite.zerodha.com · Synced {LAST_UPDATED}</div>
</div>`,
    css: `.dashboard-widget {
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
  padding: 18px 20px;
  background: #ffffff;
  color: #0f172a;
}
.label-title {
  font-size: 12px;
  font-weight: 500;
  color: #64748b;
}
.user-value {
  margin-top: 8px;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.meta-line {
  margin-top: 8px;
  font-size: 12px;
  color: #64748b;
}`,
    script: `// Widget initialized with live Data Layer labels`,
  },
  {
    id: 'widget-nifty-level',
    title: 'Current NIFTY 50 Level',
    description: 'Shows live NIFTY 50 spot price and change scraped from Kite MarketWatch header.',
    enabled: true,
    order: 2,
    colSpan: 1,
    template: `<div class="dashboard-widget">
  <div class="label-title">Current NIFTY 50 Level</div>
  <div class="row">
    <span class="spot-price">{NIFTY_LEVEL}</span>
    <span class="spot-chg" id="nifty-chg">{NIFTY_CHANGE}</span>
  </div>
  <div class="meta-line">Lead Contract: {PRIMARY_INSTRUMENT} · LTP {PRIMARY_LTP}</div>
</div>`,
    css: `.dashboard-widget {
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
  padding: 18px 20px;
  background: #ffffff;
  color: #0f172a;
}
.label-title {
  font-size: 12px;
  font-weight: 500;
  color: #64748b;
}
.row {
  margin-top: 8px;
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.spot-price {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 24px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.spot-chg {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 12px;
  font-weight: 600;
  color: #16a34a;
}
.spot-chg.neg {
  color: #dc2626;
}
.meta-line {
  margin-top: 8px;
  font-size: 12px;
  color: #64748b;
}`,
    script: `const chg = document.getElementById('nifty-chg');
if (chg && chg.textContent.trim().startsWith('-')) {
  chg.classList.add('neg');
}`,
  },
  {
    id: 'widget-pnl-status',
    title: 'P&L & Position Status',
    description: 'Custom template widget displaying {USER_NAME}, {PROFIT_AND_LOSS}, and {POSITION_STATUS}.',
    enabled: true,
    order: 3,
    colSpan: 1,
    template: `<div class="dashboard-widget">
  <label class="widget-kicker">Position Status · {USER_NAME}</label>
  <div class="pnl-row">
    <span class="pnl-label {PNL_CLASS}">P&amp;L</span>
    <span class="pnl-val {PNL_CLASS}" id="pnl-value">{PROFIT_AND_LOSS}</span>
  </div>
  <div class="status-line">{POSITION_STATUS} · {POSITIONS_HEADER}</div>
</div>
<script>
  const valEl = document.getElementById('pnl-value');
  if (valEl) {
    const raw = valEl.textContent.trim();
    if (!raw.includes('₹') && raw !== '--') {
      valEl.textContent = (raw.startsWith('-') ? '-₹' + raw.slice(1) : '₹' + raw);
    }
  }
</script>
<css>
  .dashboard-widget {
    font-family: "Plus Jakarta Sans", system-ui, sans-serif;
    padding: 18px 20px;
    background: #ffffff;
    color: #0f172a;
  }
  .widget-kicker {
    display: block;
    font-size: 12px;
    font-weight: 500;
    color: #64748b;
  }
  .pnl-row {
    margin-top: 8px;
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .pnl-label {
    font-size: 12px;
    font-weight: 600;
  }
  .pnl-val {
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 24px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .green { color: #16a34a; }
  .red { color: #dc2626; }
  .status-line {
    margin-top: 8px;
    font-size: 12px;
    color: #64748b;
  }
</style>`,
    css: ``,
    script: ``,
  },
  {
    id: 'widget-positions-table',
    title: 'Positions Table Report',
    description: 'Full-width table widget rendered from scraped #page-content.positions rows.',
    enabled: true,
    order: 4,
    colSpan: 3,
    template: `<div class="dashboard-widget">
  <div class="table-bar">
    <div>
      <strong>{POSITIONS_HEADER}</strong>
      <span class="sub"> · {POSITION_STATUS} · Qty {PRIMARY_QTY} · Chg {PRIMARY_CHG_PCT}</span>
    </div>
    <input id="pos-filter" type="search" placeholder="Filter instrument..." />
  </div>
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
    <tbody id="pos-body">
      {POSITIONS_TABLE_ROWS}
    </tbody>
  </table>
</div>`,
    css: `.dashboard-widget {
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
  background: #ffffff;
  color: #0f172a;
}
.table-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid #e2e8f0;
  font-size: 13px;
}
.sub { color: #64748b; font-size: 12px; }
input#pos-filter {
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  width: 190px;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
th {
  text-align: left;
  padding: 10px 16px;
  font-size: 12px;
  font-weight: 500;
  color: #64748b;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}
td {
  padding: 11px 16px;
  border-bottom: 1px solid #f1f5f9;
}
th.num, td.num { text-align: right; }
.mono {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
}
.muted { color: #94a3b8; font-size: 11px; margin-left: 4px; }
.open { color: #15803d; font-weight: 600; }
.closed { color: #64748b; }`,
    script: `const input = document.getElementById('pos-filter');
const tbody = document.getElementById('pos-body');
if (input && tbody) {
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    tbody.querySelectorAll('tr').forEach((tr) => {
      tr.style.display = !q || tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });
}`,
  },
  {
    id: 'widget-nse-vix',
    title: 'NSE India VIX (Multi-Domain)',
    description: 'Optional widget populated when the www.nseindia.com PageScraper is enabled in Settings.',
    enabled: false,
    order: 5,
    colSpan: 1,
    template: `<div class="dashboard-widget">
  <div class="label-title">India VIX (www.nseindia.com)</div>
  <div class="vix-val">{INDIA_VIX}</div>
  <div class="meta-line">Multi-domain scraper output</div>
</div>`,
    css: `.dashboard-widget {
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
  padding: 18px 20px;
  background: #ffffff;
  color: #0f172a;
}
.label-title { font-size: 12px; font-weight: 500; color: #64748b; }
.vix-val {
  margin-top: 8px;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 22px;
  font-weight: 600;
}
.meta-line { margin-top: 8px; font-size: 12px; color: #64748b; }`,
    script: ``,
  },
];

const WIDGET_STORAGE_KEY = 'kitedesk.widgets.v2';

function loadInitialWidgets(): DashboardWidget[] {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(WIDGET_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback
    }
  }
  return DEFAULT_WIDGETS;
}

class WidgetRegistryService {
  readonly widgets$ = new BehaviorSubject<DashboardWidget[]>(loadInitialWidgets());

  hydrateFromStorage(next: DashboardWidget[]) {
    if (!Array.isArray(next) || next.length === 0) return;
    this.widgets$.next(next);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
  }

  updateWidgets(next: DashboardWidget[]) {
    this.widgets$.next(next);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
    void sqliteBridge.saveConfig('dashboard_widgets', next);
  }

  toggleWidget(id: string) {
    const next = this.widgets$.value.map((w) =>
      w.id === id ? { ...w, enabled: !w.enabled } : w
    );
    this.updateWidgets(next);
  }

  setWidgetEnabled(id: string, enabled: boolean) {
    const next = this.widgets$.value.map((w) =>
      w.id === id ? { ...w, enabled } : w
    );
    this.updateWidgets(next);
  }

  reorderWidgets(sourceId: string, targetId: string) {
    const next = reorderWidgets(this.widgets$.value, sourceId, targetId);
    this.updateWidgets(next);
  }

  moveWidget(id: string, direction: 'up' | 'down') {
    const sorted = [...this.widgets$.value].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((w) => w.id === id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const next = reorderWidgets(sorted, id, sorted[targetIdx].id);
    this.updateWidgets(next);
  }

  resizeWidget(id: string, size: { colSpan?: 1 | 2 | 3; heightPx?: number | null }) {
    const next = resizeWidget(this.widgets$.value, id, size);
    this.updateWidgets(next);
  }

  resetDefaults() {
    this.updateWidgets(DEFAULT_WIDGETS);
  }
}

export const widgetRegistry = new WidgetRegistryService();
