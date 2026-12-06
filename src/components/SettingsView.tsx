import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Code2,
} from 'lucide-react';
import {
  PageScraper,
  PageScrapeStatus,
  ScraperInfo,
  extractDomainFromUrl,
  scraperLayer,
} from '../core/scraperLayer';
import type { ScraperValueType } from '../core/domPathEvaluator';
import { dataLayer, DataLayerMap } from '../core/dataLayer';
import {
  DashboardWidget,
  widgetRegistry,
} from '../core/widgetRegistry';

export const SettingsView: React.FC = () => {
  const [widgets, setWidgets] = useState<DashboardWidget[]>(() => widgetRegistry.widgets$.value);
  const [pages, setPages] = useState<PageScraper[]>(() => scraperLayer.pageScrapers$.value);
  const [statuses, setStatuses] = useState<Record<string, PageScrapeStatus>>(
    () => scraperLayer.scraperStatuses$.value
  );
  const [dataMap, setDataMap] = useState<DataLayerMap>(() => dataLayer.dataMap$.value);

  // Hideable Scraper WebView state (never shown on Dashboard; only inside Settings)
  const [webviewVisible, setWebviewVisible] = useState(false);
  const [selectedWebviewPageId, setSelectedWebviewPageId] = useState<string>(
    () => scraperLayer.pageScrapers$.value[0]?.id || ''
  );
  const [webviewDomDraft, setWebviewDomDraft] = useState<string>('');
  const [testingHarvest, setTestingHarvest] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  // Widget editor modal/panel state
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [draftWidget, setDraftWidget] = useState<DashboardWidget | null>(null);

  // Add PageScraper form
  const [newPageUrl, setNewPageUrl] = useState('');
  const [newPageTimer, setNewPageTimer] = useState('0');

  // Add ScraperInfo form per page
  const [addingScraperPageId, setAddingScraperPageId] = useState<string | null>(null);
  const [newScraperName, setNewScraperName] = useState('');
  const [newScraperLabel, setNewScraperLabel] = useState('');
  const [newScraperDomPath, setNewScraperDomPath] = useState('');
  const [newScraperValueType, setNewScraperValueType] = useState<ScraperValueType>('auto');
  const [newScraperTimer, setNewScraperTimer] = useState('3000');

  useEffect(() => {
    const s1 = widgetRegistry.widgets$.subscribe(setWidgets);
    const s2 = scraperLayer.pageScrapers$.subscribe(setPages);
    const s3 = scraperLayer.scraperStatuses$.subscribe(setStatuses);
    const s4 = dataLayer.dataMap$.subscribe(setDataMap);
    return () => {
      s1.unsubscribe();
      s2.unsubscribe();
      s3.unsubscribe();
      s4.unsubscribe();
    };
  }, []);

  const selectedPage = pages.find((p) => p.id === selectedWebviewPageId) || pages[0];

  useEffect(() => {
    if (selectedPage) {
      setWebviewDomDraft(scraperLayer.getPageDomHtml(selectedPage.pageUrl));
    }
  }, [selectedPage]);

  const handleTogglePageActive = (pageId: string) => {
    const next = pages.map((p) => (p.id === pageId ? { ...p, active: !p.active } : p));
    scraperLayer.updatePageScrapers(next);
  };

  const handlePageTimerChange = (pageId: string, timerMs: number) => {
    const next = pages.map((p) =>
      p.id === pageId ? { ...p, timer: Math.max(0, timerMs) } : p
    );
    scraperLayer.updatePageScrapers(next);
  };

  const handleToggleSimulateError = (pageId: string) => {
    const next = pages.map((p) =>
      p.id === pageId ? { ...p, simulateAuthError: !p.simulateAuthError } : p
    );
    scraperLayer.updatePageScrapers(next);
  };

  const handleDeletePage = (pageId: string) => {
    const next = pages.filter((p) => p.id !== pageId);
    scraperLayer.updatePageScrapers(next);
  };

  const handleAddPageScraper = (e: React.FormEvent) => {
    e.preventDefault();
    const url = newPageUrl.trim();
    if (!url) return;
    const id = `page-${Date.now()}`;
    const created: PageScraper = {
      id,
      domain: extractDomainFromUrl(url),
      pageUrl: url,
      timer: Math.max(0, Number(newPageTimer) || 0),
      active: true,
      simulateAuthError: false,
      scrapers: [],
    };
    scraperLayer.updatePageScrapers([...pages, created]);
    setNewPageUrl('');
    setNewPageTimer('0');
    setSelectedWebviewPageId(id);
  };

  const handleToggleScraperInfo = (pageId: string, scraperId: string) => {
    const next = pages.map((p) =>
      p.id !== pageId
        ? p
        : {
            ...p,
            scrapers: p.scrapers.map((s) =>
              s.id === scraperId ? { ...s, active: !s.active } : s
            ),
          }
    );
    scraperLayer.updatePageScrapers(next);
  };

  const handleUpdateScraperField = (
    pageId: string,
    scraperId: string,
    patch: Partial<ScraperInfo>
  ) => {
    const next = pages.map((p) =>
      p.id !== pageId
        ? p
        : {
            ...p,
            scrapers: p.scrapers.map((s) =>
              s.id === scraperId ? { ...s, ...patch } : s
            ),
          }
    );
    scraperLayer.updatePageScrapers(next);
  };

  const handleDeleteScraperInfo = (pageId: string, scraperId: string) => {
    const next = pages.map((p) =>
      p.id !== pageId
        ? p
        : { ...p, scrapers: p.scrapers.filter((s) => s.id !== scraperId) }
    );
    scraperLayer.updatePageScrapers(next);
  };

  const handleAddScraperInfo = (e: React.FormEvent, page: PageScraper) => {
    e.preventDefault();
    if (!newScraperLabel.trim() || !newScraperDomPath.trim()) return;
    const normalizedKey = newScraperLabel
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');

    const created: ScraperInfo = {
      id: `scr-${Date.now()}`,
      labelKey: normalizedKey,
      name: newScraperName.trim() || normalizedKey,
      pageUrl: page.pageUrl,
      domPath: newScraperDomPath.trim(),
      valueType: newScraperValueType,
      timer: Math.max(0, Number(newScraperTimer) || 0),
      active: true,
    };

    const next = pages.map((p) =>
      p.id === page.id ? { ...p, scrapers: [...p.scrapers, created] } : p
    );
    scraperLayer.updatePageScrapers(next);
    setAddingScraperPageId(null);
    setNewScraperName('');
    setNewScraperLabel('');
    setNewScraperDomPath('');
    setNewScraperValueType('auto');
    setNewScraperTimer('3000');
  };

  const handleReharvestAndVerify = async () => {
    setTestingHarvest(true);
    try {
      const results = await scraperLayer.harvestAll({ forceReportErrors: true });
      const failedCount = results.filter((r) => r.state === 'error').length;
      const okCount = results.filter((r) => r.state === 'ok').length;
      if (failedCount > 0) {
        setSettingsFeedback(
          `Harvest check finished: ${okCount} page(s) succeeded, ${failedCount} page(s) failed. Toggle Show WebView below to investigate.`
        );
      } else {
        setSettingsFeedback(
          `All ${okCount} active PageScraper groups verified and feeding the Data Layer.`
        );
      }
    } finally {
      setTestingHarvest(false);
    }
  };

  const handleSaveWebviewDomAndRetest = async () => {
    if (!selectedPage) return;
    scraperLayer.setPageDomHtml(selectedPage.pageUrl, webviewDomDraft);
    const cleared = pages.map((p) =>
      p.id === selectedPage.id ? { ...p, simulateAuthError: false } : p
    );
    scraperLayer.updatePageScrapers(cleared);
    await handleReharvestAndVerify();
  };

  const handleOpenWidgetEditor = (widget: DashboardWidget) => {
    setEditingWidgetId(widget.id);
    setDraftWidget({ ...widget });
  };

  const handleCreateCustomWidget = () => {
    const id = `widget-custom-${Date.now()}`;
    const created: DashboardWidget = {
      id,
      title: 'Custom Report Widget',
      description: 'User-defined HTML/CSS/Script widget bound to Data Layer labels.',
      enabled: true,
      order: widgets.length + 1,
      colSpan: 1,
      template: `<div class="dashboard-widget">
  <label>{USER_NAME}</label>
  <div class="green">P&amp;L</div>
  <div>{PROFIT_AND_LOSS}</div>
</div>
<script>
  // Custom widget script
</script>
<css>
  .dashboard-widget { padding: 18px 20px; font-family: sans-serif; color: #0f172a; }
  .green { color: #16a34a; font-weight: 600; margin-top: 6px; }
</style>`,
      css: '',
      script: '',
    };
    setEditingWidgetId(id);
    setDraftWidget(created);
  };

  const handleSaveDraftWidget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftWidget) return;
    const exists = widgets.some((w) => w.id === draftWidget.id);
    const next = exists
      ? widgets.map((w) => (w.id === draftWidget.id ? draftWidget : w))
      : [...widgets, draftWidget];
    widgetRegistry.updateWidgets(next);
    setEditingWidgetId(null);
    setDraftWidget(null);
  };

  const handleDeleteWidget = (id: string) => {
    widgetRegistry.updateWidgets(widgets.filter((w) => w.id !== id));
    if (editingWidgetId === id) {
      setEditingWidgetId(null);
      setDraftWidget(null);
    }
  };

  const isNwjsRuntime = typeof window !== 'undefined' && 'nw' in window;

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Dashboard Widgets &amp; Multi-Page Scraper Settings
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Toggle dashboard widgets, edit HTML/CSS/JS templates, configure page-grouped XPath/DOM scrapers across multiple domains, and toggle the diagnostic WebView.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWebviewVisible((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {webviewVisible ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide WebView</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show WebView</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReharvestAndVerify}
            disabled={testingHarvest}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testingHarvest ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Re-harvest &amp; Verify All</span>
          </button>
        </div>
      </div>

      {settingsFeedback && (
        <div className="rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-800">
          {settingsFeedback}
        </div>
      )}

      {/* Hideable Scraper WebView inside Settings Page (hidden from Dashboard) */}
      {webviewVisible && selectedPage && (
        <section
          aria-label="Diagnostic Scraper WebView"
          className="overflow-hidden rounded-lg border border-slate-300 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Scraper WebView Inspector
              </h2>
              <p className="text-xs text-slate-500">
                Hidden during normal operation. Enable to investigate login prompts or DOM selector changes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="webview-page-select" className="sr-only">
                Select PageScraper URL
              </label>
              <select
                id="webview-page-select"
                value={selectedPage.id}
                onChange={(e) => setSelectedWebviewPageId(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800"
              >
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pageUrl}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSaveWebviewDomAndRetest}
                className="cursor-pointer rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Apply DOM &amp; Re-harvest
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 p-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-2 text-xs font-medium text-slate-700">
                {isNwjsRuntime
                  ? 'Live NW.js <webview> (Full Desktop Mode)'
                  : 'WebView Session Status (Desktop Frame Preview)'}
              </div>
              {isNwjsRuntime ? (
                <div className="h-64 overflow-hidden rounded-md border border-slate-200">
                  {React.createElement('webview', {
                    ref: (el: HTMLElement | null) =>
                      scraperLayer.registerWebview(selectedPage.id, el),
                    src: selectedPage.pageUrl,
                    partition: 'persist:zerodha_kite',
                    allownw: '',
                    style: { width: '100%', height: '100%' },
                  })}
                </div>
              ) : (
                <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-slate-700">{selectedPage.pageUrl}</span>
                    <span
                      className={`font-semibold ${
                        selectedPage.simulateAuthError ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {selectedPage.simulateAuthError ? 'Login / Fetch Blocked' : 'Desktop Session OK'}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    In NW.js desktop runtime, this panel hosts the live Chromium &lt;webview&gt; for {selectedPage.domain}. Here in browser preview you can inspect or edit the page DOM snapshot on the right and click Apply DOM &amp; Re-harvest.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleToggleSimulateError(selectedPage.id)}
                    className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {selectedPage.simulateAuthError
                      ? 'Resolve Login Issue & Clear Error'
                      : 'Simulate Login / Fetch Failure'}
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <label htmlFor="webview-dom-editor" className="mb-2 block text-xs font-medium text-slate-700">
                Rendered Page DOM HTML ({selectedPage.domain})
              </label>
              <textarea
                id="webview-dom-editor"
                rows={7}
                value={webviewDomDraft}
                onChange={(e) => setWebviewDomDraft(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:outline-none"
              />
            </div>
          </div>
        </section>
      )}

      {/* Section 1: Dashboard Widgets (Toggle On/Off + Template Editor) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Dashboard Report Widgets
            </h2>
            <p className="text-xs text-slate-500">
              Toggle each widget on or off, or customize its HTML template ({`{DATA_LABEL}`}), CSS, and script.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateCustomWidget}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Custom Widget</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {widgets.map((widget) => (
            <div
              key={widget.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{widget.title}</h3>
                    <p className="mt-1 text-xs text-slate-500">{widget.description}</p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={widget.enabled}
                    aria-label={`Toggle ${widget.title}`}
                    onClick={() => widgetRegistry.toggleWidget(widget.id)}
                    className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      widget.enabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {widget.enabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-mono text-slate-500">
                  Span {widget.colSpan}/3
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenWidgetEditor(widget)}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Template</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${widget.title}`}
                    onClick={() => handleDeleteWidget(widget.id)}
                    className="cursor-pointer text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Widget Template Editor */}
        {draftWidget && (
          <form
            onSubmit={handleSaveDraftWidget}
            className="space-y-4 rounded-lg border border-slate-300 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Editing Widget: {draftWidget.title}
                </h3>
                <div className="mt-0.5 text-xs text-slate-500">
                  Available Data Layer labels:{' '}
                  <span className="font-mono">
                    {Object.keys(dataMap)
                      .slice(0, 8)
                      .map((k) => `{${k}}`)
                      .join(', ')}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingWidgetId(null);
                    setDraftWidget(null);
                  }}
                  className="cursor-pointer rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Save Widget Template
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="edit-widget-title" className="block text-xs font-medium text-slate-700">
                  Widget Title
                </label>
                <input
                  id="edit-widget-title"
                  type="text"
                  value={draftWidget.title}
                  onChange={(e) =>
                    setDraftWidget({ ...draftWidget, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="edit-widget-desc" className="block text-xs font-medium text-slate-700">
                  Description
                </label>
                <input
                  id="edit-widget-desc"
                  type="text"
                  value={draftWidget.description}
                  onChange={(e) =>
                    setDraftWidget({ ...draftWidget, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="edit-widget-span" className="block text-xs font-medium text-slate-700">
                  Grid Width
                </label>
                <select
                  id="edit-widget-span"
                  value={draftWidget.colSpan}
                  onChange={(e) =>
                    setDraftWidget({
                      ...draftWidget,
                      colSpan: Number(e.target.value) as 1 | 2 | 3,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                >
                  <option value={1}>1 Column (1/3)</option>
                  <option value={2}>2 Columns (2/3)</option>
                  <option value={3}>Full Width (3/3)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="edit-widget-template" className="block text-xs font-medium text-slate-700">
                HTML Template (supports inline &lt;script&gt; and &lt;css&gt;/&lt;style&gt; blocks)
              </label>
              <textarea
                id="edit-widget-template"
                rows={7}
                value={draftWidget.template}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, template: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="edit-widget-css" className="block text-xs font-medium text-slate-700">
                  Additional CSS
                </label>
                <textarea
                  id="edit-widget-css"
                  rows={5}
                  value={draftWidget.css}
                  onChange={(e) =>
                    setDraftWidget({ ...draftWidget, css: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="edit-widget-script" className="block text-xs font-medium text-slate-700">
                  Additional Script (JS)
                </label>
                <textarea
                  id="edit-widget-script"
                  rows={5}
                  value={draftWidget.script}
                  onChange={(e) =>
                    setDraftWidget({ ...draftWidget, script: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100"
                />
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Section 2: PageScraper Groups (Multi-Page & Multi-Domain) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Page Scrapers (Grouped by Page URL &amp; Domain)
            </h2>
            <p className="text-xs text-slate-500">
              Each PageScraper loads a page URL at its configured timer and runs multiple XPath/CSS ScraperInfo extractors at independent intervals.
            </p>
          </div>

          <form onSubmit={handleAddPageScraper} className="flex flex-wrap items-center gap-2">
            <label htmlFor="new-page-url" className="sr-only">
              New PageScraper URL
            </label>
            <input
              id="new-page-url"
              type="url"
              required
              placeholder="https://example.com/page"
              value={newPageUrl}
              onChange={(e) => setNewPageUrl(e.target.value)}
              className="w-64 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
            />
            <label htmlFor="new-page-timer" className="sr-only">
              Page reload timer in ms
            </label>
            <input
              id="new-page-timer"
              type="number"
              min={0}
              step={1000}
              value={newPageTimer}
              onChange={(e) => setNewPageTimer(e.target.value)}
              title="Page reload timer (0 = once)"
              className="w-24 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900"
            />
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Page Group</span>
            </button>
          </form>
        </div>

        <div className="space-y-4">
          {pages.map((page) => {
            const st = statuses[page.id];
            return (
              <div
                key={page.id}
                className="overflow-hidden rounded-lg border border-slate-200 bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {page.pageUrl}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-600">{page.domain}</span>
                      <span className="text-xs text-slate-400">·</span>
                      {st?.state === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Error</span>
                        </span>
                      ) : st?.state === 'ok' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>OK ({st.matchedCount} matched)</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">
                          {page.active ? 'Ready' : 'Disabled'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span>Reload (ms):</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        aria-label={`Reload timer for ${page.pageUrl}`}
                        value={page.timer}
                        onChange={(e) =>
                          handlePageTimerChange(page.id, Number(e.target.value || 0))
                        }
                        className="w-20 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleToggleSimulateError(page.id)}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                        page.simulateAuthError
                          ? 'border-red-300 bg-red-50 text-red-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {page.simulateAuthError ? 'Failure Simulated' : 'Simulate Failure'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWebviewPageId(page.id);
                        setWebviewVisible(true);
                      }}
                      className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Inspect WebView
                    </button>

                    <button
                      type="button"
                      aria-pressed={page.active}
                      onClick={() => handleTogglePageActive(page.id)}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold ${
                        page.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {page.active ? 'Page Active' : 'Page Disabled'}
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete page group ${page.pageUrl}`}
                      onClick={() => handleDeletePage(page.id)}
                      className="cursor-pointer p-1 text-slate-400 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* ScraperInfo rows for this PageScraper */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                        <th className="px-5 py-2 font-medium">Data Label</th>
                        <th className="px-4 py-2 font-medium">Description</th>
                        <th className="px-4 py-2 font-medium">DomPath (XPath / CSS)</th>
                        <th className="px-4 py-2 font-medium">Data Type</th>
                        <th className="px-4 py-2 font-medium">Timer (ms)</th>
                        <th className="px-4 py-2 font-medium">Live Value</th>
                        <th className="px-5 py-2 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {page.scrapers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-5 text-center text-slate-500">
                            No scrapers configured for this page yet.
                          </td>
                        </tr>
                      ) : (
                        page.scrapers.map((scr) => {
                          const rawLive = dataMap[scr.labelKey];
                          const liveDisplay =
                            rawLive === undefined || rawLive === null
                              ? '--'
                              : typeof rawLive === 'object'
                                ? JSON.stringify(rawLive)
                                : String(rawLive);
                          return (
                            <tr key={scr.id} className="hover:bg-slate-50/60">
                              <td className="px-5 py-2.5 font-mono font-semibold text-slate-900">
                                {`{${scr.labelKey}}`}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700">{scr.name}</td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="text"
                                  aria-label={`DomPath for ${scr.labelKey}`}
                                  value={scr.domPath}
                                  onChange={(e) =>
                                    handleUpdateScraperField(page.id, scr.id, {
                                      domPath: e.target.value,
                                    })
                                  }
                                  className="w-64 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-800 focus:bg-white focus:outline-none"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <select
                                  aria-label={`Data type for ${scr.labelKey}`}
                                  value={scr.valueType || 'auto'}
                                  onChange={(e) =>
                                    handleUpdateScraperField(page.id, scr.id, {
                                      valueType: e.target.value as ScraperValueType,
                                    })
                                  }
                                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-800"
                                >
                                  <option value="auto">auto</option>
                                  <option value="string">string</option>
                                  <option value="number">number</option>
                                  <option value="json">json</option>
                                  <option value="array">array</option>
                                </select>
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="number"
                                  min={0}
                                  step={500}
                                  aria-label={`Timer for ${scr.labelKey}`}
                                  value={scr.timer}
                                  onChange={(e) =>
                                    handleUpdateScraperField(page.id, scr.id, {
                                      timer: Number(e.target.value || 0),
                                    })
                                  }
                                  className="w-20 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] tabular-nums text-slate-800"
                                />
                              </td>
                              <td
                                className="max-w-[180px] truncate px-4 py-2.5 font-mono text-[11px] text-slate-700"
                                title={liveDisplay}
                              >
                                {liveDisplay}
                              </td>
                            <td className="px-5 py-2.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  aria-pressed={scr.active}
                                  onClick={() => handleToggleScraperInfo(page.id, scr.id)}
                                  className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-medium ${
                                    scr.active
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-slate-200 bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {scr.active ? 'Enabled' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${scr.labelKey}`}
                                  onClick={() => handleDeleteScraperInfo(page.id, scr.id)}
                                  className="cursor-pointer text-slate-400 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Add ScraperInfo row footer */}
                <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-2.5">
                  {addingScraperPageId === page.id ? (
                    <form
                      onSubmit={(e) => handleAddScraperInfo(e, page)}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        required
                        placeholder="LABEL_KEY (e.g. DAY_HIGH)"
                        value={newScraperLabel}
                        onChange={(e) => setNewScraperLabel(e.target.value)}
                        className="w-44 rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Description"
                        value={newScraperName}
                        onChange={(e) => setNewScraperName(e.target.value)}
                        className="w-40 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="XPath or CSS selector"
                        value={newScraperDomPath}
                        onChange={(e) => setNewScraperDomPath(e.target.value)}
                        className="w-56 rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs"
                      />
                      <select
                        aria-label="New scraper value type"
                        value={newScraperValueType}
                        onChange={(e) =>
                          setNewScraperValueType(e.target.value as ScraperValueType)
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs"
                      >
                        <option value="auto">auto</option>
                        <option value="string">string</option>
                        <option value="number">number</option>
                        <option value="json">json</option>
                        <option value="array">array</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={newScraperTimer}
                        onChange={(e) => setNewScraperTimer(e.target.value)}
                        className="w-20 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs"
                      />
                      <button
                        type="submit"
                        className="cursor-pointer rounded bg-slate-900 px-3 py-1 text-xs font-medium text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingScraperPageId(null)}
                        className="cursor-pointer rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingScraperPageId(page.id)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Scraper to {page.domain}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
