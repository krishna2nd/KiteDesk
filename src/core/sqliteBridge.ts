import { BehaviorSubject } from 'rxjs';
import type { SqliteValueType } from '../lib/sqliteDb';

export interface StoredScraperDataRow {
  scraperId: string;
  labelKey: string;
  pageUrl: string;
  domain: string;
  valueType: SqliteValueType;
  dataJson: string;
  value: unknown;
  updatedAt: string;
}

export interface ConfigEntrySummary {
  key: string;
  updatedAt: string;
  byteLength: number;
}

export interface SqliteBridgeStatus {
  mode: 'sqlite-server' | 'sqlite-nwjs' | 'offline-cache';
  hydrated: boolean;
  dbPath: string;
  journalMode: string;
  fileSizeBytes: number;
  configCount: number;
  dataCount: number;
  lastSyncedAt: string | null;
  offlineReused: boolean;
  pendingSync: boolean;
  error: string | null;
}

export interface ExternalReaderSnapshot {
  readAt: string;
  dbPath: string;
  entries: StoredScraperDataRow[];
  byLabel: Record<
    string,
    { value: unknown; valueType: SqliteValueType; updatedAt: string; scraperId: string }
  >;
  configKeys: string[];
}

export interface BootstrapResult {
  pageScrapers: unknown[] | null;
  dashboardWidgets: unknown[] | null;
  scraperData: StoredScraperDataRow[];
  reusedOffline: boolean;
}

interface OfflineSnapshotCache {
  page_scrapers?: unknown;
  dashboard_widgets?: unknown;
  scraper_data: StoredScraperDataRow[];
  updatedAt: string;
}

const OFFLINE_CACHE_KEY = 'kitedesk.sqlite_offline_cache.v1';

function detectValueTypeLocal(value: unknown): SqliteValueType {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : 'string';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'object') return 'object';
  return 'string';
}

function readOfflineCache(): OfflineSnapshotCache {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as OfflineSnapshotCache;
        if (parsed && typeof parsed === 'object') {
          return {
            page_scrapers: parsed.page_scrapers,
            dashboard_widgets: parsed.dashboard_widgets,
            scraper_data: Array.isArray(parsed.scraper_data) ? parsed.scraper_data : [],
            updatedAt: parsed.updatedAt || new Date().toISOString(),
          };
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }
  return { scraper_data: [], updatedAt: new Date().toISOString() };
}

function writeOfflineCache(patch: Partial<OfflineSnapshotCache>) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = readOfflineCache();
    const next: OfflineSnapshotCache = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}

interface NwjsNodeSqliteHandle {
  dbPath: string;
  db: {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      get: (...args: unknown[]) => Record<string, unknown> | undefined;
      all: (...args: unknown[]) => Array<Record<string, unknown>>;
      run: (...args: unknown[]) => { changes?: number };
    };
  };
  DatabaseSyncCtor: new (path: string, opts?: { readOnly?: boolean }) => {
    prepare: (sql: string) => {
      all: (...args: unknown[]) => Array<Record<string, unknown>>;
    };
    close: () => void;
  };
}

class SqliteBridgeService {
  readonly status$ = new BehaviorSubject<SqliteBridgeStatus>({
    mode: 'sqlite-server',
    hydrated: false,
    dbPath: 'data/kitedesk.sqlite',
    journalMode: 'wal',
    fileSizeBytes: 0,
    configCount: 0,
    dataCount: 0,
    lastSyncedAt: null,
    offlineReused: false,
    pendingSync: false,
    error: null,
  });

  readonly scraperDataRows$ = new BehaviorSubject<StoredScraperDataRow[]>([]);
  readonly configEntries$ = new BehaviorSubject<ConfigEntrySummary[]>([]);

  private nwHandle: NwjsNodeSqliteHandle | null = null;
  private pendingBatch = new Map<
    string,
    {
      scraperId: string;
      labelKey: string;
      pageUrl: string;
      domain: string;
      value: unknown;
      updatedAt: string;
    }
  >();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private hydratePromise: Promise<BootstrapResult> | null = null;

  private ensureNwjsSqlite(): NwjsNodeSqliteHandle | null {
    if (this.nwHandle) return this.nwHandle;
    if (typeof window === 'undefined') return null;

    const w = window as unknown as {
      nw?: unknown;
      require?: (id: string) => unknown;
    };

    if (!w.nw || typeof w.require !== 'function') return null;

    try {
      const sqliteMod = w.require('node:sqlite') as {
        DatabaseSync: new (path: string, opts?: { readOnly?: boolean }) => NwjsNodeSqliteHandle['db'] & { close: () => void };
      };
      const fsMod = w.require('fs') as { mkdirSync: (p: string, o?: { recursive?: boolean }) => void };
      const pathMod = w.require('path') as { resolve: (...p: string[]) => string; dirname: (p: string) => string };

      const dbPath = pathMod.resolve(process.cwd(), 'data', 'kitedesk.sqlite');
      fsMod.mkdirSync(pathMod.dirname(dbPath), { recursive: true });
      const db = new sqliteMod.DatabaseSync(dbPath);
      db.exec(`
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
      `);
      this.nwHandle = {
        dbPath,
        db,
        DatabaseSyncCtor: sqliteMod.DatabaseSync,
      };
      return this.nwHandle;
    } catch {
      return null;
    }
  }

  /**
   * Loads persisted configuration and last harvested 1-to-1 scraper data
   * from local SQLite (NW.js disk DB or Express SQLite API), falling back cleanly
   * to the offline cache if opened offline.
   */
  async hydrate(): Promise<BootstrapResult> {
    if (this.hydratePromise) return this.hydratePromise;

    this.hydratePromise = this.performHydrate();
    try {
      return await this.hydratePromise;
    } finally {
      this.hydratePromise = null;
    }
  }

  private async performHydrate(): Promise<BootstrapResult> {
    const nwDb = this.ensureNwjsSqlite();
    if (nwDb) {
      const cfgPages = nwDb.db
        .prepare('SELECT value_json FROM app_config WHERE key = ?')
        .get('page_scrapers') as { value_json?: string } | undefined;
      const cfgWidgets = nwDb.db
        .prepare('SELECT value_json FROM app_config WHERE key = ?')
        .get('dashboard_widgets') as { value_json?: string } | undefined;
      const dataRowsRaw = nwDb.db
        .prepare(
          'SELECT scraper_id, label_key, page_url, domain, value_type, data_json, updated_at FROM scraper_data ORDER BY label_key ASC'
        )
        .all();

      const rows: StoredScraperDataRow[] = dataRowsRaw.map((r) => ({
        scraperId: String(r.scraper_id),
        labelKey: String(r.label_key),
        pageUrl: String(r.page_url),
        domain: String(r.domain),
        valueType: String(r.value_type) as SqliteValueType,
        dataJson: String(r.data_json),
        value: JSON.parse(String(r.data_json)),
        updatedAt: String(r.updated_at),
      }));

      const pageScrapers = cfgPages?.value_json ? JSON.parse(cfgPages.value_json) : null;
      const dashboardWidgets = cfgWidgets?.value_json ? JSON.parse(cfgWidgets.value_json) : null;

      writeOfflineCache({
        page_scrapers: pageScrapers ?? undefined,
        dashboard_widgets: dashboardWidgets ?? undefined,
        scraper_data: rows,
      });

      this.scraperDataRows$.next(rows);
      this.status$.next({
        ...this.status$.value,
        mode: 'sqlite-nwjs',
        hydrated: true,
        dbPath: nwDb.dbPath,
        journalMode: 'wal',
        configCount: (cfgPages ? 1 : 0) + (cfgWidgets ? 1 : 0),
        dataCount: rows.length,
        lastSyncedAt: new Date().toISOString(),
        offlineReused: false,
        pendingSync: false,
        error: null,
      });

      return { pageScrapers, dashboardWidgets, scraperData: rows, reusedOffline: false };
    }

    if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return this.loadFromOfflineCache('Browser is offline; reusing cached SQLite data.');
    }

    try {
      const resp = await fetch('/api/sqlite/bootstrap', { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const payload = (await resp.json()) as {
        ok: boolean;
        stats?: {
          dbPath: string;
          journalMode: string;
          fileSizeBytes: number;
          configCount: number;
          dataCount: number;
        };
        configEntries?: ConfigEntrySummary[];
        config?: {
          pageScrapers: unknown[] | null;
          dashboardWidgets: unknown[] | null;
        };
        scraperData?: StoredScraperDataRow[];
      };

      const rows = Array.isArray(payload.scraperData) ? payload.scraperData : [];
      const pageScrapers = payload.config?.pageScrapers ?? null;
      const dashboardWidgets = payload.config?.dashboardWidgets ?? null;

      writeOfflineCache({
        page_scrapers: pageScrapers ?? undefined,
        dashboard_widgets: dashboardWidgets ?? undefined,
        scraper_data: rows,
      });

      this.scraperDataRows$.next(rows);
      if (Array.isArray(payload.configEntries)) {
        this.configEntries$.next(payload.configEntries);
      }

      this.status$.next({
        mode: 'sqlite-server',
        hydrated: true,
        dbPath: payload.stats?.dbPath || 'data/kitedesk.sqlite',
        journalMode: payload.stats?.journalMode || 'wal',
        fileSizeBytes: payload.stats?.fileSizeBytes || 0,
        configCount: payload.stats?.configCount || 0,
        dataCount: rows.length,
        lastSyncedAt: new Date().toISOString(),
        offlineReused: false,
        pendingSync: false,
        error: null,
      });

      return { pageScrapers, dashboardWidgets, scraperData: rows, reusedOffline: false };
    } catch {
      return this.loadFromOfflineCache('SQLite server unreachable; reused offline storage snapshot.');
    }
  }

  private loadFromOfflineCache(reason: string): BootstrapResult {
    const cached = readOfflineCache();
    this.scraperDataRows$.next(cached.scraper_data);
    this.status$.next({
      ...this.status$.value,
      mode: 'offline-cache',
      hydrated: true,
      dataCount: cached.scraper_data.length,
      offlineReused: true,
      pendingSync: true,
      error: reason,
    });
    return {
      pageScrapers: Array.isArray(cached.page_scrapers) ? cached.page_scrapers : null,
      dashboardWidgets: Array.isArray(cached.dashboard_widgets) ? cached.dashboard_widgets : null,
      scraperData: cached.scraper_data,
      reusedOffline: true,
    };
  }

  async saveConfig(key: 'page_scrapers' | 'dashboard_widgets', value: unknown): Promise<void> {
    writeOfflineCache({ [key]: value });

    const nwDb = this.ensureNwjsSqlite();
    if (nwDb) {
      const updatedAt = new Date().toISOString();
      nwDb.db
        .prepare(
          `INSERT INTO app_config (key, value_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        )
        .run(key, JSON.stringify(value), updatedAt);

      this.status$.next({
        ...this.status$.value,
        mode: 'sqlite-nwjs',
        lastSyncedAt: updatedAt,
        pendingSync: false,
      });
      return;
    }

    if (typeof fetch !== 'function') return;

    try {
      const resp = await fetch('/api/sqlite/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const payload = (await resp.json()) as {
        configEntries?: ConfigEntrySummary[];
        scraperData?: StoredScraperDataRow[];
        stats?: {
          dbPath: string;
          journalMode: string;
          fileSizeBytes: number;
          configCount: number;
          dataCount: number;
        };
      };
      if (Array.isArray(payload.scraperData)) {
        this.scraperDataRows$.next(payload.scraperData);
        writeOfflineCache({ scraper_data: payload.scraperData });
      }
      if (Array.isArray(payload.configEntries)) {
        this.configEntries$.next(payload.configEntries);
      }
      this.status$.next({
        ...this.status$.value,
        mode: 'sqlite-server',
        dbPath: payload.stats?.dbPath || this.status$.value.dbPath,
        journalMode: payload.stats?.journalMode || this.status$.value.journalMode,
        fileSizeBytes: payload.stats?.fileSizeBytes ?? this.status$.value.fileSizeBytes,
        configCount: payload.stats?.configCount ?? this.status$.value.configCount,
        dataCount: payload.stats?.dataCount ?? this.scraperDataRows$.value.length,
        lastSyncedAt: new Date().toISOString(),
        offlineReused: false,
        pendingSync: false,
        error: null,
      });
    } catch {
      this.status$.next({
        ...this.status$.value,
        mode: 'offline-cache',
        pendingSync: true,
        error: 'Saved to offline cache; will sync to SQLite when online.',
      });
    }
  }

  queueScraperData(entry: {
    scraperId: string;
    labelKey: string;
    pageUrl: string;
    domain: string;
    value: unknown;
    updatedAt: string;
  }) {
    if (!entry.scraperId) return;
    // Strict 1-to-1 map in memory buffer as well: latest value overwrites prior for same scraperId
    this.pendingBatch.set(entry.scraperId, entry);

    // Update local observable & offline cache immediately
    const valueType = detectValueTypeLocal(entry.value);
    const dataJson = JSON.stringify(entry.value === undefined ? null : entry.value);
    const nextRow: StoredScraperDataRow = {
      scraperId: entry.scraperId,
      labelKey: entry.labelKey,
      pageUrl: entry.pageUrl,
      domain: entry.domain,
      valueType,
      dataJson,
      value: entry.value,
      updatedAt: entry.updatedAt,
    };

    const existing = this.scraperDataRows$.value.filter(
      (r) => r.scraperId !== entry.scraperId && r.labelKey !== entry.labelKey
    );
    const merged = [...existing, nextRow].sort((a, b) => a.labelKey.localeCompare(b.labelKey));
    this.scraperDataRows$.next(merged);
    writeOfflineCache({ scraper_data: merged });

    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        void this.flushPendingData();
      }, 40);
    }
  }

  async flushPendingData(): Promise<void> {
    if (this.pendingBatch.size === 0) return;
    const items = Array.from(this.pendingBatch.values());
    this.pendingBatch.clear();

    const nwDb = this.ensureNwjsSqlite();
    if (nwDb) {
      const delDup = nwDb.db.prepare('DELETE FROM scraper_data WHERE label_key = ? AND scraper_id != ?');
      const upsert = nwDb.db.prepare(`
        INSERT INTO scraper_data (scraper_id, label_key, page_url, domain, value_type, data_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(scraper_id) DO UPDATE SET
          label_key  = excluded.label_key,
          page_url   = excluded.page_url,
          domain     = excluded.domain,
          value_type = excluded.value_type,
          data_json  = excluded.data_json,
          updated_at = excluded.updated_at
      `);
      nwDb.db.exec('BEGIN');
      try {
        for (const item of items) {
          const vt = detectValueTypeLocal(item.value);
          const json = JSON.stringify(item.value === undefined ? null : item.value);
          delDup.run(item.labelKey, item.scraperId);
          upsert.run(
            item.scraperId,
            item.labelKey,
            item.pageUrl,
            item.domain,
            vt,
            json,
            item.updatedAt
          );
        }
        nwDb.db.exec('COMMIT');
      } catch (e) {
        nwDb.db.exec('ROLLBACK');
        throw e;
      }
      this.status$.next({
        ...this.status$.value,
        mode: 'sqlite-nwjs',
        dataCount: this.scraperDataRows$.value.length,
        lastSyncedAt: new Date().toISOString(),
        pendingSync: false,
      });
      return;
    }

    if (typeof fetch !== 'function') return;

    try {
      const resp = await fetch('/api/sqlite/data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const payload = (await resp.json()) as {
        scraperData?: StoredScraperDataRow[];
        stats?: {
          dbPath: string;
          journalMode: string;
          fileSizeBytes: number;
          configCount: number;
          dataCount: number;
        };
      };
      if (Array.isArray(payload.scraperData)) {
        this.scraperDataRows$.next(payload.scraperData);
        writeOfflineCache({ scraper_data: payload.scraperData });
      }
      this.status$.next({
        ...this.status$.value,
        mode: 'sqlite-server',
        dbPath: payload.stats?.dbPath || this.status$.value.dbPath,
        fileSizeBytes: payload.stats?.fileSizeBytes ?? this.status$.value.fileSizeBytes,
        configCount: payload.stats?.configCount ?? this.status$.value.configCount,
        dataCount: payload.stats?.dataCount ?? this.scraperDataRows$.value.length,
        lastSyncedAt: new Date().toISOString(),
        offlineReused: false,
        pendingSync: false,
        error: null,
      });
    } catch {
      this.status$.next({
        ...this.status$.value,
        mode: 'offline-cache',
        pendingSync: true,
      });
    }
  }

  /**
   * Simulates an independent external application opening data/kitedesk.sqlite
   * in read-only mode to render a dashboard from stored scraper_data.
   */
  async readAsExternalApp(): Promise<ExternalReaderSnapshot> {
    await this.flushPendingData();

    const nwDb = this.ensureNwjsSqlite();
    if (nwDb) {
      const ro = new nwDb.DatabaseSyncCtor(nwDb.dbPath, { readOnly: true });
      try {
        const rows = ro
          .prepare(
            'SELECT scraper_id, label_key, page_url, domain, value_type, data_json, updated_at FROM scraper_data ORDER BY label_key ASC'
          )
          .all();
        const cfgRows = ro.prepare('SELECT key FROM app_config ORDER BY key ASC').all();
        const entries: StoredScraperDataRow[] = rows.map((r) => ({
          scraperId: String(r.scraper_id),
          labelKey: String(r.label_key),
          pageUrl: String(r.page_url),
          domain: String(r.domain),
          valueType: String(r.value_type) as SqliteValueType,
          dataJson: String(r.data_json),
          value: JSON.parse(String(r.data_json)),
          updatedAt: String(r.updated_at),
        }));
        const byLabel: ExternalReaderSnapshot['byLabel'] = {};
        for (const e of entries) {
          byLabel[e.labelKey] = {
            value: e.value,
            valueType: e.valueType,
            updatedAt: e.updatedAt,
            scraperId: e.scraperId,
          };
        }
        return {
          readAt: new Date().toISOString(),
          dbPath: nwDb.dbPath,
          entries,
          byLabel,
          configKeys: cfgRows.map((c) => String(c.key)),
        };
      } finally {
        ro.close();
      }
    }

    const resp = await fetch('/api/sqlite/external-read', { cache: 'no-store' });
    if (!resp.ok) {
      throw new Error(`External SQLite read failed (HTTP ${resp.status})`);
    }
    const payload = (await resp.json()) as ExternalReaderSnapshot & { ok: boolean };
    return {
      readAt: payload.readAt,
      dbPath: payload.dbPath,
      entries: payload.entries || [],
      byLabel: payload.byLabel || {},
      configKeys: payload.configKeys || [],
    };
  }
}

export const sqliteBridge = new SqliteBridgeService();
