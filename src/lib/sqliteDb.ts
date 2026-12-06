import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export type SqliteValueType = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'null';

export interface ScraperDataInput {
  scraperId: string;
  labelKey: string;
  pageUrl: string;
  domain: string;
  value: unknown;
  updatedAt?: string;
}

export interface ScraperDataRow {
  scraperId: string;
  labelKey: string;
  pageUrl: string;
  domain: string;
  valueType: SqliteValueType;
  dataJson: string;
  value: unknown;
  updatedAt: string;
}

export interface ConfigEntry<T = unknown> {
  key: string;
  value: T;
  updatedAt: string;
}

export interface SqliteDbStats {
  dbPath: string;
  journalMode: string;
  configCount: number;
  dataCount: number;
  fileSizeBytes: number;
}

export function detectValueType(value: unknown): SqliteValueType {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : 'string';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'object') return 'object';
  return 'string';
}

export function parseStoredJsonValue(dataJson: string): unknown {
  try {
    return JSON.parse(dataJson);
  } catch {
    return dataJson;
  }
}

export function resolveSafeDbPath(customPath?: string): string {
  const baseDir = process.cwd();
  const target = customPath
    ? path.resolve(baseDir, customPath)
    : path.resolve(baseDir, 'data', 'kitedesk.sqlite');

  // Ensure path stays within project root or OS temp dir for tests
  const tmpDir = path.resolve('/tmp');
  const inProject = target.startsWith(baseDir + path.sep) || target === baseDir;
  const inTmp = target.startsWith(tmpDir + path.sep);
  if (!inProject && !inTmp) {
    throw new Error('Invalid SQLite database path outside allowed workspace directory.');
  }
  return target;
}

export class KiteSqliteStore {
  readonly dbPath: string;
  private db: DatabaseSync;

  constructor(customPath?: string) {
    this.dbPath = resolveSafeDbPath(customPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA synchronous = NORMAL;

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

      CREATE INDEX IF NOT EXISTS idx_scraper_data_label ON scraper_data(label_key);
    `);
  }

  getConfig<T = unknown>(key: string): ConfigEntry<T> | null {
    const stmt = this.db.prepare(
      'SELECT key, value_json, updated_at FROM app_config WHERE key = ?'
    );
    const row = stmt.get(key) as
      | { key: string; value_json: string; updated_at: string }
      | undefined;
    if (!row) return null;
    return {
      key: row.key,
      value: parseStoredJsonValue(row.value_json) as T,
      updatedAt: row.updated_at,
    };
  }

  listConfigEntries(): Array<{ key: string; updatedAt: string; byteLength: number }> {
    const stmt = this.db.prepare(
      'SELECT key, length(value_json) AS byte_length, updated_at FROM app_config ORDER BY key ASC'
    );
    const rows = stmt.all() as Array<{
      key: string;
      byte_length: number;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      key: r.key,
      byteLength: Number(r.byte_length || 0),
      updatedAt: r.updated_at,
    }));
  }

  setConfig(key: string, value: unknown): { key: string; updatedAt: string } {
    const updatedAt = new Date().toISOString();
    const valueJson = JSON.stringify(value);
    const stmt = this.db.prepare(`
      INSERT INTO app_config (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `);
    stmt.run(key, valueJson, updatedAt);
    return { key, updatedAt };
  }

  /**
   * Stores strictly one entry per scraper (1-to-1 map via PRIMARY KEY scraper_id).
   * Replaces any prior value and updates timestamp in place.
   */
  upsertScraperData(input: ScraperDataInput): ScraperDataRow {
    const updatedAt = input.updatedAt || new Date().toISOString();
    const valueType = detectValueType(input.value);
    const dataJson = JSON.stringify(input.value === undefined ? null : input.value);

    const clearDuplicateLabel = this.db.prepare(
      'DELETE FROM scraper_data WHERE label_key = ? AND scraper_id != ?'
    );
    const upsertStmt = this.db.prepare(`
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

    this.db.exec('BEGIN');
    try {
      clearDuplicateLabel.run(input.labelKey, input.scraperId);
      upsertStmt.run(
        input.scraperId,
        input.labelKey,
        input.pageUrl,
        input.domain,
        valueType,
        dataJson,
        updatedAt
      );
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      scraperId: input.scraperId,
      labelKey: input.labelKey,
      pageUrl: input.pageUrl,
      domain: input.domain,
      valueType,
      dataJson,
      value: parseStoredJsonValue(dataJson),
      updatedAt,
    };
  }

  upsertScraperDataBatch(inputs: ScraperDataInput[]): ScraperDataRow[] {
    if (inputs.length === 0) return [];
    const results: ScraperDataRow[] = [];
    for (const item of inputs) {
      results.push(this.upsertScraperData(item));
    }
    return results;
  }

  pruneScraperData(validScraperIds: string[]): number {
    if (validScraperIds.length === 0) {
      const info = this.db.prepare('DELETE FROM scraper_data').run();
      return Number(info.changes || 0);
    }
    const placeholders = validScraperIds.map(() => '?').join(', ');
    const stmt = this.db.prepare(
      `DELETE FROM scraper_data WHERE scraper_id NOT IN (${placeholders})`
    );
    const info = stmt.run(...validScraperIds);
    return Number(info.changes || 0);
  }

  getAllScraperData(): ScraperDataRow[] {
    const stmt = this.db.prepare(
      'SELECT scraper_id, label_key, page_url, domain, value_type, data_json, updated_at FROM scraper_data ORDER BY label_key ASC'
    );
    const rows = stmt.all() as Array<{
      scraper_id: string;
      label_key: string;
      page_url: string;
      domain: string;
      value_type: SqliteValueType;
      data_json: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      scraperId: r.scraper_id,
      labelKey: r.label_key,
      pageUrl: r.page_url,
      domain: r.domain,
      valueType: r.value_type,
      dataJson: r.data_json,
      value: parseStoredJsonValue(r.data_json),
      updatedAt: r.updated_at,
    }));
  }

  checkpoint() {
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  }

  getStats(): SqliteDbStats {
    const jm = this.db.prepare('PRAGMA journal_mode').get() as
      | { journal_mode?: string }
      | undefined;
    const cfg = this.db.prepare('SELECT COUNT(*) AS cnt FROM app_config').get() as {
      cnt: number;
    };
    const dat = this.db.prepare('SELECT COUNT(*) AS cnt FROM scraper_data').get() as {
      cnt: number;
    };
    let fileSizeBytes = 0;
    try {
      fileSizeBytes = fs.statSync(this.dbPath).size;
    } catch {
      fileSizeBytes = 0;
    }
    return {
      dbPath: this.dbPath,
      journalMode: String(jm?.journal_mode || 'wal'),
      configCount: Number(cfg?.cnt || 0),
      dataCount: Number(dat?.cnt || 0),
      fileSizeBytes,
    };
  }

  close() {
    this.db.close();
  }
}

/**
 * Simulates / implements an external app opening the local SQLite database
 * in read-only mode to display harvested data in its own dashboard.
 */
export function readSqliteForExternalApp(customPath?: string): {
  readAt: string;
  dbPath: string;
  entries: ScraperDataRow[];
  byLabel: Record<string, { value: unknown; valueType: SqliteValueType; updatedAt: string; scraperId: string }>;
  configKeys: string[];
} {
  const dbPath = resolveSafeDbPath(customPath);
  if (!fs.existsSync(dbPath)) {
    throw new Error(`SQLite database not found at ${dbPath}`);
  }
  const roDb = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const dataRows = roDb
      .prepare(
        'SELECT scraper_id, label_key, page_url, domain, value_type, data_json, updated_at FROM scraper_data ORDER BY label_key ASC'
      )
      .all() as Array<{
      scraper_id: string;
      label_key: string;
      page_url: string;
      domain: string;
      value_type: SqliteValueType;
      data_json: string;
      updated_at: string;
    }>;

    const cfgRows = roDb
      .prepare('SELECT key FROM app_config ORDER BY key ASC')
      .all() as Array<{ key: string }>;

    const entries: ScraperDataRow[] = [];
    const byLabel: Record<
      string,
      { value: unknown; valueType: SqliteValueType; updatedAt: string; scraperId: string }
    > = {};

    for (const r of dataRows) {
      const parsedVal = parseStoredJsonValue(r.data_json);
      const item: ScraperDataRow = {
        scraperId: r.scraper_id,
        labelKey: r.label_key,
        pageUrl: r.page_url,
        domain: r.domain,
        valueType: r.value_type,
        dataJson: r.data_json,
        value: parsedVal,
        updatedAt: r.updated_at,
      };
      entries.push(item);
      byLabel[r.label_key] = {
        value: parsedVal,
        valueType: r.value_type,
        updatedAt: r.updated_at,
        scraperId: r.scraper_id,
      };
    }

    return {
      readAt: new Date().toISOString(),
      dbPath,
      entries,
      byLabel,
      configKeys: cfgRows.map((c) => c.key),
    };
  } finally {
    roDb.close();
  }
}
