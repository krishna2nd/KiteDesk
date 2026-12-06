import React, { useEffect, useState } from 'react';
import { Check, Copy, Database, Download, ExternalLink, RefreshCw } from 'lucide-react';
import {
  ConfigEntrySummary,
  ExternalReaderSnapshot,
  SqliteBridgeStatus,
  StoredScraperDataRow,
  sqliteBridge,
} from '../../core/sqliteBridge';
import { scraperLayer } from '../../core/scraperLayer';

type DatabaseSubTab = 'sqlite' | 'external';

const EXTERNAL_APP_SNIPPET = `import { DatabaseSync } from 'node:sqlite';

// Open KiteDesk's local WAL-mode SQLite file in read-only mode from any external app
const db = new DatabaseSync('./data/kitedesk.sqlite', { readOnly: true });

// Strictly 1-to-1 row per scraper (contains label_key, value_type, data_json, updated_at)
const rows = db.prepare(\`
  SELECT scraper_id, label_key, value_type, data_json, updated_at, page_url
  FROM scraper_data
  ORDER BY label_key ASC
\`).all();

const dashboardData = Object.fromEntries(
  rows.map((r) => [
    r.label_key,
    {
      value: JSON.parse(r.data_json),
      type: r.value_type,
      updatedAt: r.updated_at,
    },
  ])
);

console.log('External Dashboard Data:', dashboardData);
db.close();`;

function formatPayloadPreview(value: unknown, dataJson: string): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return dataJson;
}

export const DatabaseSettingsPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<DatabaseSubTab>('sqlite');
  const [status, setStatus] = useState<SqliteBridgeStatus>(() => sqliteBridge.status$.value);
  const [rows, setRows] = useState<StoredScraperDataRow[]>(
    () => sqliteBridge.scraperDataRows$.value
  );
  const [configEntries, setConfigEntries] = useState<ConfigEntrySummary[]>(
    () => sqliteBridge.configEntries$.value
  );
  const [externalSnapshot, setExternalSnapshot] = useState<ExternalReaderSnapshot | null>(null);
  const [readingExternal, setReadingExternal] = useState(false);
  const [externalError, setExternalError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    const s1 = sqliteBridge.status$.subscribe(setStatus);
    const s2 = sqliteBridge.scraperDataRows$.subscribe(setRows);
    const s3 = sqliteBridge.configEntries$.subscribe(setConfigEntries);
    void sqliteBridge.hydrate();
    return () => {
      s1.unsubscribe();
      s2.unsubscribe();
      s3.unsubscribe();
    };
  }, []);

  const handleReadExternalApp = async () => {
    setReadingExternal(true);
    setExternalError(null);
    setSubTab('external');
    try {
      const snap = await sqliteBridge.readAsExternalApp();
      setExternalSnapshot(snap);
    } catch (err) {
      setExternalError(
        err instanceof Error ? err.message : 'Unable to open SQLite file in read-only mode.'
      );
    } finally {
      setReadingExternal(false);
    }
  };

  const handleSyncAndHarvest = async () => {
    await scraperLayer.harvestAll({ forceReportErrors: true });
    await sqliteBridge.flushPendingData();
    await sqliteBridge.hydrate();
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(EXTERNAL_APP_SNIPPET);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const storageLabel =
    status.mode === 'sqlite-nwjs'
      ? 'Local NW.js Disk SQLite'
      : status.mode === 'sqlite-server'
        ? 'Local SQLite File (WAL Mode)'
        : 'Offline Local Cache (Re-used)';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            Database Settings
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Local WAL-mode SQLite storage in{' '}
            <span className="font-mono text-slate-700">{status.dbPath}</span> for offline configuration reuse and 1-to-1 scraper data access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncAndHarvest}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Harvest &amp; Sync SQLite</span>
          </button>

          <a
            href="/api/sqlite/download"
            download="kitedesk.sqlite"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .sqlite DB</span>
          </a>

          <button
            type="button"
            onClick={handleReadExternalApp}
            disabled={readingExternal}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {readingExternal ? 'Reading SQLite...' : 'Read SQLite as External App'}
            </span>
          </button>
        </div>
      </div>

      {/* Horizontal Sub-section Tabs */}
      <div
        role="tablist"
        aria-label="Database sub-sections"
        className="flex items-center gap-6 overflow-x-auto border-b border-slate-200"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'sqlite'}
          onClick={() => setSubTab('sqlite')}
          className={`relative cursor-pointer whitespace-nowrap pb-2.5 text-xs font-semibold ${
            subTab === 'sqlite' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          SQLite Tables &amp; Data ({rows.length})
          {subTab === 'sqlite' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'external'}
          onClick={() => setSubTab('external')}
          className={`relative cursor-pointer whitespace-nowrap pb-2.5 text-xs font-semibold ${
            subTab === 'external' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          External App Reader
          {subTab === 'external' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
            />
          )}
        </button>
      </div>

      {/* Storage Metrics Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">Storage Mode</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Database className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>{storageLabel}</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-500">
            journal_mode = {status.journalMode}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">1-to-1 Scraper Entries</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {rows.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            1 row per scraper_id
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">Stored Config Keys</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {configEntries.length || status.configCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            page_scrapers · dashboard_widgets
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">File Size &amp; Sync</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {status.fileSizeBytes > 0
              ? `${(status.fileSizeBytes / 1024).toFixed(1)} KB`
              : 'Ready'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {status.offlineReused
              ? 'Offline cache active'
              : status.lastSyncedAt
                ? `Synced ${new Date(status.lastSyncedAt).toLocaleTimeString()}`
                : 'Waiting for initial sync'}
          </div>
        </div>
      </div>

      {externalError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          {externalError}
        </div>
      )}

      {subTab === 'sqlite' && (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  SQLite Table: scraper_data (1-to-1 Scraper Map)
                </h2>
                <p className="text-xs text-slate-500">
                  Every scraper stores one row keyed by scraper_id with its label, type, payload, and timestamp.
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                PRIMARY KEY (scraper_id)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-4 py-2 font-medium">Scraper ID</th>
                    <th className="px-4 py-2 font-medium">Data Label</th>
                    <th className="px-4 py-2 font-medium">Type</th>
                    <th className="px-4 py-2 font-medium">Last Updated Data (JSON)</th>
                    <th className="px-4 py-2 font-medium">Domain</th>
                    <th className="px-4 py-2 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No scraped rows stored yet. Click Harvest &amp; Sync SQLite above.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.scraperId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {row.scraperId}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {row.labelKey}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {row.valueType}
                        </td>
                        <td
                          className="max-w-sm truncate px-4 py-2.5 font-mono text-[11px] text-slate-800"
                          title={row.dataJson}
                        >
                          {row.dataJson}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{row.domain}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-500">
                          {new Date(row.updatedAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">
              SQLite Table: app_config (Offline Reuse)
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {configEntries.map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-center justify-between rounded-md border border-slate-200 px-3.5 py-2 text-xs"
                >
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{entry.key}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {(entry.byteLength / 1024).toFixed(1)} KB JSON
                    </div>
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-500">
                    {new Date(entry.updatedAt).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'external' && (
        <div className="space-y-4">
          {externalSnapshot ? (
            <section
              aria-label="External Reader App Dashboard"
              data-testid="external-reader-dashboard"
              className="space-y-4 rounded-lg border border-slate-300 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    External App Dashboard Preview (Read-Only SQLite Connection)
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    Opened {externalSnapshot.dbPath} with readOnly: true at{' '}
                    {new Date(externalSnapshot.readAt).toLocaleTimeString()} ·{' '}
                    {externalSnapshot.entries.length} labels loaded
                  </p>
                </div>
                <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800">
                  READ-ONLY VERIFIED
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {externalSnapshot.entries.map((entry) => (
                  <div
                    key={entry.scraperId}
                    className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {entry.labelKey}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {entry.valueType}
                      </span>
                    </div>
                    <div className="mt-2 max-h-20 overflow-auto break-words font-mono text-xs text-slate-800">
                      {formatPayloadPreview(entry.value, entry.dataJson)}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono">{entry.scraperId}</span>
                      <span className="font-mono tabular-nums">
                        {new Date(entry.updatedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-600">
              Click <span className="font-semibold text-slate-900">Read SQLite as External App</span> above to verify read-only access from a separate database connection.
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
              <span className="font-mono text-xs font-semibold text-slate-900">
                external-reader-app.mjs (Read From Another App)
              </span>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {EXTERNAL_APP_SNIPPET}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
