import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, Settings, X } from 'lucide-react';
import { widgetRegistry, DashboardWidget } from '../core/widgetRegistry';
import { dataLayer, DataLayerMap } from '../core/dataLayer';
import {
  scraperLayer,
  DashboardScrapeError,
  PageScraper,
} from '../core/scraperLayer';
import { sqliteBridge, SqliteBridgeStatus } from '../core/sqliteBridge';
import { WidgetRenderer } from './WidgetRenderer';

interface DashboardViewProps {
  bootReady?: boolean;
  onOpenSettings: (openWebview?: boolean) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  bootReady = true,
  onOpenSettings,
}) => {
  const [widgets, setWidgets] = useState<DashboardWidget[]>(() => widgetRegistry.widgets$.value);
  const [dataMap, setDataMap] = useState<DataLayerMap>(() => dataLayer.dataMap$.value);
  const [pageScrapers, setPageScrapers] = useState<PageScraper[]>(
    () => scraperLayer.pageScrapers$.value
  );
  const [loadError, setLoadError] = useState<DashboardScrapeError | null>(
    () => scraperLayer.dashboardLoadError$.value
  );
  const [storageStatus, setStorageStatus] = useState<SqliteBridgeStatus>(
    () => sqliteBridge.status$.value
  );
  const [harvesting, setHarvesting] = useState(false);

  useEffect(() => {
    const subWidgets = widgetRegistry.widgets$.subscribe(setWidgets);
    const subData = dataLayer.dataMap$.subscribe(setDataMap);
    const subPages = scraperLayer.pageScrapers$.subscribe(setPageScrapers);
    const subError = scraperLayer.dashboardLoadError$.subscribe(setLoadError);
    const subStorage = sqliteBridge.status$.subscribe(setStorageStatus);

    return () => {
      subWidgets.unsubscribe();
      subData.unsubscribe();
      subPages.unsubscribe();
      subError.unsubscribe();
      subStorage.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!bootReady) return;
    // Run once when Dashboard loads after SQLite hydration (emits at most one error banner on failure)
    scraperLayer.resetDashboardErrorGate();
    void scraperLayer.harvestAll({ isDashboardLoad: true });
    scraperLayer.restartTimers();
  }, [bootReady]);

  const handleManualReharvest = async () => {
    setHarvesting(true);
    try {
      await scraperLayer.harvestAll({ forceReportErrors: true });
      await sqliteBridge.flushPendingData();
    } finally {
      setHarvesting(false);
    }
  };

  const enabledWidgets = [...widgets]
    .filter((w) => w.enabled)
    .sort((a, b) => a.order - b.order);

  const activePagesCount = pageScrapers.filter((p) => p.active).length;

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Custom Widget Dashboard
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{enabledWidgets.length} active widgets</span>
            <span aria-hidden="true">·</span>
            <span>{activePagesCount} active page scrapers</span>
            <span aria-hidden="true">·</span>
            <span>
              {storageStatus.mode === 'offline-cache'
                ? 'Offline Cache Re-used'
                : `SQLite (${storageStatus.dataCount} entries)`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Data Layer updated {String(dataMap.LAST_UPDATED || '--')}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleManualReharvest}
            disabled={harvesting}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${harvesting ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Re-harvest Data</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSettings(false)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Configure Widgets &amp; Scrapers</span>
          </button>
        </div>
      </div>

      {/* Single consolidated error notification shown once per dashboard load when a scraper fails */}
      {loadError && !loadError.acknowledged && (
        <div
          role="alert"
          data-testid="dashboard-scrape-error"
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <div className="font-semibold">Scraper Fetch Error</div>
              <p className="mt-0.5 text-xs text-red-800">{loadError.message}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenSettings(true)}
              className="cursor-pointer rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
            >
              Open Settings &amp; WebView
            </button>
            <button
              type="button"
              aria-label="Dismiss scraper error"
              onClick={() => scraperLayer.dismissDashboardError()}
              className="cursor-pointer rounded-md p-1 text-red-700 hover:bg-red-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Widget Grid driven by WidgetRegistry + DataLayer + RenderEngine */}
      {enabledWidgets.length === 0 ? (
        <section className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            All Dashboard Widgets Are Toggled Off
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs text-slate-600">
            Enable one or more report widgets in Settings to render your scraped data on the dashboard.
          </p>
          <button
            type="button"
            onClick={() => onOpenSettings(false)}
            className="mt-5 cursor-pointer rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Enable Widgets in Settings
          </button>
        </section>
      ) : (
        <section
          aria-label="Active dashboard widgets"
          className="grid grid-cols-1 gap-4 lg:grid-cols-3"
        >
          {enabledWidgets.map((widget) => (
            <WidgetRenderer key={widget.id} widget={widget} dataMap={dataMap} />
          ))}
        </section>
      )}
    </div>
  );
};
