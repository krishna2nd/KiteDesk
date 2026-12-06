import { BehaviorSubject } from 'rxjs';
import { scraperLayer, ScraperEmission } from './scraperLayer';
import { sqliteBridge, StoredScraperDataRow } from './sqliteBridge';

export type DataLayerMap = Record<string, unknown>;

const INITIAL_DATA_MAP: DataLayerMap = {
  USER_NAME: 'Aarav Mehta (AB4821)',
  NIFTY_LEVEL: '26,318.40',
  NIFTY_CHANGE: '+76.25 (+0.29%)',
  PROFIT_AND_LOSS: '-351.00',
  PNL_CLASS: 'red',
  POSITIONS_HEADER: 'Positions (1)',
  POSITION_STATUS: '1 Open · 0 Closed',
  OPEN_POSITIONS_COUNT: '1',
  CLOSED_POSITIONS_COUNT: '0',
  PRIMARY_INSTRUMENT: 'NIFTY 8th DEC 26500 CE',
  PRIMARY_QTY: '-1755',
  PRIMARY_LTP: '3.25',
  PRIMARY_CHG_PCT: '6.56%',
  POSITIONS_ARRAY: [],
  INDIA_VIX: '--',
  LAST_UPDATED: '--',
  POSITIONS_TABLE_ROWS: '',
};

class DataLayerService {
  readonly dataMap$ = new BehaviorSubject<DataLayerMap>(INITIAL_DATA_MAP);
  readonly storedRows$ = new BehaviorSubject<Record<string, StoredScraperDataRow>>({});

  constructor() {
    scraperLayer.dataEmissions$.subscribe((emission) => {
      this.applyEmission(emission);
    });
  }

  /**
   * Hydrates the Data Layer immediately from persisted SQLite rows on app boot
   * or offline launch, preserving timestamps and typed JSON/array/string values.
   */
  hydrateFromRows(rows: StoredScraperDataRow[]) {
    if (!Array.isArray(rows) || rows.length === 0) return;

    const nextMap: DataLayerMap = { ...this.dataMap$.value };
    const nextStored: Record<string, StoredScraperDataRow> = { ...this.storedRows$.value };
    let latestIso = '';

    for (const row of rows) {
      nextMap[row.labelKey] = row.value;
      nextStored[row.labelKey] = row;
      if (row.updatedAt > latestIso) {
        latestIso = row.updatedAt;
      }
      if (row.labelKey === 'PROFIT_AND_LOSS') {
        const numeric = parseFloat(String(row.value).replace(/,/g, '').replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(numeric)) {
          nextMap.PNL_CLASS = numeric >= 0 ? 'green' : 'red';
        }
      }
    }

    if (latestIso) {
      nextMap.LAST_UPDATED = new Date(latestIso).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }

    this.storedRows$.next(nextStored);
    this.dataMap$.next(nextMap);
  }

  applyEmission(emission: ScraperEmission) {
    const prev = this.dataMap$.value;
    const next: DataLayerMap = {
      ...prev,
      [emission.labelKey]: emission.value,
      LAST_UPDATED: new Date(emission.scrapedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };

    if (emission.labelKey === 'PROFIT_AND_LOSS') {
      const numeric = parseFloat(String(emission.value).replace(/,/g, '').replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(numeric)) {
        next.PNL_CLASS = numeric >= 0 ? 'green' : 'red';
      }
    }

    this.dataMap$.next(next);

    // Strictly 1-to-1 persistence in SQLite scraper_data for configured ScraperInfo items
    if (!emission.synthetic && emission.scraperId) {
      sqliteBridge.queueScraperData({
        scraperId: emission.scraperId,
        labelKey: emission.labelKey,
        pageUrl: emission.pageUrl,
        domain: emission.domain,
        value: emission.value,
        updatedAt: emission.scrapedAt,
      });
    }
  }

  patchData(patch: Record<string, unknown>) {
    this.dataMap$.next({
      ...this.dataMap$.value,
      ...patch,
    });
  }

  getSnapshot(): DataLayerMap {
    return this.dataMap$.value;
  }
}

export const dataLayer = new DataLayerService();
