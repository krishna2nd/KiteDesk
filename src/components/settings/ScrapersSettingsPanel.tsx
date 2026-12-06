import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  PageScraper,
  PageScrapeStatus,
  ScraperInfo,
  extractDomainFromUrl,
  scraperLayer,
} from '../../core/scraperLayer';
import type { ScraperValueType } from '../../core/domPathEvaluator';
import { DataLayerMap } from '../../core/dataLayer';

export type ScraperSubTab = 'rules' | 'webview';

interface ScrapersSettingsPanelProps {
  subTab: ScraperSubTab;
  onChangeSubTab: (tab: ScraperSubTab) => void;
  pages: PageScraper[];
  statuses: Record<string, PageScrapeStatus>;
  dataMap: DataLayerMap;
}

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const ScrapersSettingsPanel: React.FC<ScrapersSettingsPanelProps> = ({
  subTab,
  onChangeSubTab,
  pages,
  statuses,
  dataMap,
}) => {
  const [webviewVisible, setWebviewVisible] = useState(true);
  const [selectedWebviewPageId, setSelectedWebviewPageId] = useState<string>(
    () => pages[0]?.id || ''
  );
  const [webviewDomDraft, setWebviewDomDraft] = useState<string>('');
  const [testingHarvest, setTestingHarvest] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  // Add PageScraper form
  const [newPageUrl, setNewPageUrl] = useState('');
  const [newPageTimer, setNewPageTimer] = useState('0');

  // Edit PageScraper URL inline
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editPageUrlDraft, setEditPageUrlDraft] = useState('');

  // Edit ScraperInfo inline row
  const [editingScraperId, setEditingScraperId] = useState<string | null>(null);
  const [editScraperDraft, setEditScraperDraft] = useState<{
    labelKey: string;
    name: string;
    domPath: string;
    valueType: ScraperValueType;
    timer: number;
  } | null>(null);

  // Add ScraperInfo form per page
  const [addingScraperPageId, setAddingScraperPageId] = useState<string | null>(null);
  const [newScraperName, setNewScraperName] = useState('');
  const [newScraperLabel, setNewScraperLabel] = useState('');
  const [newScraperDomPath, setNewScraperDomPath] = useState('');
  const [newScraperValueType, setNewScraperValueType] = useState<ScraperValueType>('auto');
  const [newScraperTimer, setNewScraperTimer] = useState('3000');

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

  const handleStartEditPage = (page: PageScraper) => {
    setEditingPageId(page.id);
    setEditPageUrlDraft(page.pageUrl);
  };

  const handleSavePageUrl = (pageId: string) => {
    const trimmed = editPageUrlDraft.trim();
    if (!trimmed) return;
    const oldPage = pages.find((p) => p.id === pageId);
    const domain = extractDomainFromUrl(trimmed);
    const next = pages.map((p) =>
      p.id !== pageId
        ? p
        : {
            ...p,
            pageUrl: trimmed,
            domain,
            scrapers: p.scrapers.map((s) => ({ ...s, pageUrl: trimmed })),
          }
    );
    if (oldPage && oldPage.pageUrl !== trimmed) {
      const prevHtml = scraperLayer.getPageDomHtml(oldPage.pageUrl);
      if (prevHtml) scraperLayer.setPageDomHtml(trimmed, prevHtml);
    }
    scraperLayer.updatePageScrapers(next);
    setEditingPageId(null);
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

  const handleStartEditScraper = (scr: ScraperInfo) => {
    setEditingScraperId(scr.id);
    setEditScraperDraft({
      labelKey: scr.labelKey,
      name: scr.name,
      domPath: scr.domPath,
      valueType: scr.valueType || 'auto',
      timer: scr.timer,
    });
  };

  const handleSaveEditScraper = (pageId: string, scraperId: string) => {
    if (!editScraperDraft) return;
    const normalizedKey = editScraperDraft.labelKey
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    if (!normalizedKey || !editScraperDraft.domPath.trim()) return;

    handleUpdateScraperField(pageId, scraperId, {
      labelKey: normalizedKey,
      name: editScraperDraft.name.trim() || normalizedKey,
      domPath: editScraperDraft.domPath.trim(),
      valueType: editScraperDraft.valueType,
      timer: Math.max(0, Number(editScraperDraft.timer) || 0),
    });
    setEditingScraperId(null);
    setEditScraperDraft(null);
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
          `Harvest check finished: ${okCount} page(s) succeeded, ${failedCount} page(s) have scraper errors. Check rows marked with red warning icons or inspect the WebView.`
        );
      } else {
        setSettingsFeedback(
          `All ${okCount} active PageScraper groups verified and feeding the Data Layer & SQLite.`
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

  const isNwjsRuntime = typeof window !== 'undefined' && 'nw' in window;

  const configureNwWebviewRef = (pageId: string) => (el: HTMLElement | null) => {
    scraperLayer.registerWebview(pageId, el);
    if (!el) return;
    const wv = el as HTMLElement & {
      setUserAgentOverride?: (ua: string) => void;
      setZoom?: (factor: number) => void;
      dataset: DOMStringMap;
    };
    if (wv.dataset.kiteZoomBound === '1') return;
    wv.dataset.kiteZoomBound = '1';

    if (typeof wv.setUserAgentOverride === 'function') {
      wv.setUserAgentOverride(DESKTOP_UA);
    }
    const applyZoom = () => {
      if (typeof wv.setZoom === 'function') {
        try {
          wv.setZoom(0.8);
        } catch {
          // Ignore if not ready
        }
      }
    };
    el.addEventListener('contentload', applyZoom);
    el.addEventListener('loadstop', applyZoom);
    applyZoom();
  };

  return (
    <div className="space-y-5">
      {/* Header + Horizontal Sub-section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            Scrapers Settings
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Insert, edit, delete, activate or deactivate page-grouped XPath/CSS scrapers and inspect the desktop WebView.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReharvestAndVerify}
          disabled={testingHarvest}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${testingHarvest ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Re-harvest &amp; Verify All</span>
        </button>
      </div>

      {/* Horizontal Tabs in Right Content Panel */}
      <div
        role="tablist"
        aria-label="Scrapers sub-sections"
        className="flex items-center gap-6 overflow-x-auto border-b border-slate-200"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'rules'}
          onClick={() => onChangeSubTab('rules')}
          className={`relative cursor-pointer whitespace-nowrap pb-2.5 text-xs font-semibold ${
            subTab === 'rules'
              ? 'text-slate-900'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Page Scrapers &amp; Rules
          {subTab === 'rules' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'webview'}
          onClick={() => onChangeSubTab('webview')}
          className={`relative cursor-pointer whitespace-nowrap pb-2.5 text-xs font-semibold ${
            subTab === 'webview'
              ? 'text-slate-900'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          WebView Inspector (1200×800 · 80%)
          {subTab === 'webview' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
            />
          )}
        </button>
      </div>

      {settingsFeedback && (
        <div className="rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-800">
          {settingsFeedback}
        </div>
      )}

      {subTab === 'rules' && (
        <div className="space-y-4">
          {/* Add PageScraper Group Bar */}
          <form
            onSubmit={handleAddPageScraper}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3"
          >
            <span className="text-xs font-medium text-slate-700">
              Page URL Groups ({pages.length})
            </span>
            <div className="flex flex-wrap items-center gap-2">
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
                className="w-full max-w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none sm:w-64"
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
                className="w-24 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900"
              />
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Page Group</span>
              </button>
            </div>
          </form>

          {/* PageScraper Group Cards */}
          <div className="space-y-4">
            {pages.map((page) => {
              const st = statuses[page.id];
              const isPageEditing = editingPageId === page.id;
              return (
                <div
                  key={page.id}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {st?.state === 'error' && (
                        <AlertTriangle
                          className="h-4 w-4 shrink-0 text-red-600"
                          aria-label={`Error on ${page.pageUrl}`}
                        />
                      )}

                      {isPageEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="url"
                            aria-label="Edit page URL"
                            value={editPageUrlDraft}
                            onChange={(e) => setEditPageUrlDraft(e.target.value)}
                            className="w-full max-w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 sm:w-72"
                          />
                          <button
                            type="button"
                            onClick={() => handleSavePageUrl(page.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPageId(null)}
                            className="cursor-pointer rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="font-mono text-xs font-semibold text-slate-900">
                            {page.pageUrl}
                          </span>
                          <button
                            type="button"
                            aria-label={`Edit URL for ${page.pageUrl}`}
                            onClick={() => handleStartEditPage(page)}
                            className="cursor-pointer text-slate-400 hover:text-slate-700"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </>
                      )}

                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-600">{page.domain}</span>
                      <span className="text-xs text-slate-400">·</span>
                      {st?.state === 'error' ? (
                        <span className="text-xs font-semibold text-red-700">
                          Error ({st.errorMessage})
                        </span>
                      ) : st?.state === 'ok' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>OK ({st.matchedCount} matched)</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">
                          {page.active ? 'Ready' : 'Deactivated'}
                        </span>
                      )}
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
                          onChangeSubTab('webview');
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
                        {page.active ? 'Active' : 'Inactive'}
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

                  {/* ScraperInfo Settings Table with Far-Left Error Warning Sign */}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                          <th className="w-10 px-3 py-2 text-center font-medium" aria-label="Status">
                            !
                          </th>
                          <th className="px-3 py-2 font-medium">Data Label</th>
                          <th className="px-3 py-2 font-medium">Description</th>
                          <th className="px-3 py-2 font-medium">DomPath (XPath / CSS)</th>
                          <th className="px-3 py-2 font-medium">Type</th>
                          <th className="px-3 py-2 font-medium">Timer (ms)</th>
                          <th className="px-3 py-2 font-medium">Live Value</th>
                          <th className="px-4 py-2 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {page.scrapers.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-5 py-5 text-center text-slate-500">
                              No scrapers configured for this page yet.
                            </td>
                          </tr>
                        ) : (
                          page.scrapers.map((scr) => {
                            const scraperErrMsg =
                              scr.active && st
                                ? st.failedScraperIds?.[scr.id] ||
                                  (st.state === 'error' &&
                                  (!st.failedScraperIds ||
                                    Object.keys(st.failedScraperIds).length === 0)
                                    ? st.errorMessage
                                    : null)
                                : null;
                            const hasError = Boolean(scraperErrMsg);
                            const isEditingRow = editingScraperId === scr.id && editScraperDraft;
                            const rawLive = dataMap[scr.labelKey];
                            const liveDisplay =
                              rawLive === undefined || rawLive === null
                                ? '--'
                                : typeof rawLive === 'object'
                                  ? JSON.stringify(rawLive)
                                  : String(rawLive);

                            return (
                              <tr
                                key={scr.id}
                                data-error-row={hasError ? 'true' : 'false'}
                                className={
                                  hasError ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-slate-50/60'
                                }
                              >
                                {/* Far-left warning indicator for error labels */}
                                <td className="px-3 py-2.5 text-center">
                                  {hasError ? (
                                    <span
                                      role="img"
                                      aria-label={`Error warning for ${scr.labelKey}: ${scraperErrMsg}`}
                                      title={scraperErrMsg || 'Failed to fetch data'}
                                      data-testid={`error-warning-${scr.labelKey}`}
                                      className="inline-flex items-center justify-center text-red-600"
                                    >
                                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                                    </span>
                                  ) : (
                                    <span className="text-slate-300" aria-hidden="true">
                                      ·
                                    </span>
                                  )}
                                </td>

                                <td
                                  className={`px-3 py-2.5 font-mono font-semibold ${
                                    hasError ? 'text-red-700' : 'text-slate-900'
                                  }`}
                                >
                                  {isEditingRow ? (
                                    <input
                                      type="text"
                                      aria-label={`Edit label key for ${scr.labelKey}`}
                                      value={editScraperDraft.labelKey}
                                      onChange={(e) =>
                                        setEditScraperDraft({
                                          ...editScraperDraft,
                                          labelKey: e.target.value,
                                        })
                                      }
                                      className="w-36 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900"
                                    />
                                  ) : (
                                    `{${scr.labelKey}}`
                                  )}
                                </td>

                                <td className="px-3 py-2.5 text-slate-700">
                                  {isEditingRow ? (
                                    <input
                                      type="text"
                                      aria-label={`Edit description for ${scr.labelKey}`}
                                      value={editScraperDraft.name}
                                      onChange={(e) =>
                                        setEditScraperDraft({
                                          ...editScraperDraft,
                                          name: e.target.value,
                                        })
                                      }
                                      className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
                                    />
                                  ) : (
                                    scr.name
                                  )}
                                </td>

                                <td className="px-3 py-2.5">
                                  <input
                                    type="text"
                                    aria-label={`DomPath for ${scr.labelKey}`}
                                    value={isEditingRow ? editScraperDraft.domPath : scr.domPath}
                                    onChange={(e) => {
                                      if (isEditingRow) {
                                        setEditScraperDraft({
                                          ...editScraperDraft,
                                          domPath: e.target.value,
                                        });
                                      } else {
                                        handleUpdateScraperField(page.id, scr.id, {
                                          domPath: e.target.value,
                                        });
                                      }
                                    }}
                                    className="w-56 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-800 focus:bg-white focus:outline-none"
                                  />
                                </td>

                                <td className="px-3 py-2.5">
                                  <select
                                    aria-label={`Data type for ${scr.labelKey}`}
                                    value={
                                      isEditingRow
                                        ? editScraperDraft.valueType
                                        : scr.valueType || 'auto'
                                    }
                                    onChange={(e) => {
                                      const val = e.target.value as ScraperValueType;
                                      if (isEditingRow) {
                                        setEditScraperDraft({
                                          ...editScraperDraft,
                                          valueType: val,
                                        });
                                      } else {
                                        handleUpdateScraperField(page.id, scr.id, {
                                          valueType: val,
                                        });
                                      }
                                    }}
                                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 font-mono text-[11px] text-slate-800"
                                  >
                                    <option value="auto">auto</option>
                                    <option value="string">string</option>
                                    <option value="number">number</option>
                                    <option value="json">json</option>
                                    <option value="array">array</option>
                                  </select>
                                </td>

                                <td className="px-3 py-2.5">
                                  <input
                                    type="number"
                                    min={0}
                                    step={500}
                                    aria-label={`Timer for ${scr.labelKey}`}
                                    value={isEditingRow ? editScraperDraft.timer : scr.timer}
                                    onChange={(e) => {
                                      const num = Number(e.target.value || 0);
                                      if (isEditingRow) {
                                        setEditScraperDraft({
                                          ...editScraperDraft,
                                          timer: num,
                                        });
                                      } else {
                                        handleUpdateScraperField(page.id, scr.id, {
                                          timer: num,
                                        });
                                      }
                                    }}
                                    className="w-16 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] tabular-nums text-slate-800"
                                  />
                                </td>

                                <td
                                  className="max-w-[140px] truncate px-3 py-2.5 font-mono text-[11px] text-slate-700"
                                  title={liveDisplay}
                                >
                                  {liveDisplay}
                                </td>

                                <td className="px-4 py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {isEditingRow ? (
                                      <button
                                        type="button"
                                        aria-label={`Save ${scr.labelKey}`}
                                        onClick={() => handleSaveEditScraper(page.id, scr.id)}
                                        className="cursor-pointer rounded bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white"
                                      >
                                        Save
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        aria-label={`Edit ${scr.labelKey}`}
                                        onClick={() => handleStartEditScraper(scr)}
                                        className="cursor-pointer rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                      >
                                        Edit
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      aria-pressed={scr.active}
                                      aria-label={`${scr.active ? 'Deactivate' : 'Activate'} ${scr.labelKey}`}
                                      onClick={() => handleToggleScraperInfo(page.id, scr.id)}
                                      className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-medium ${
                                        scr.active
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                          : 'border-slate-200 bg-slate-100 text-slate-500'
                                      }`}
                                    >
                                      {scr.active ? 'Active' : 'Inactive'}
                                    </button>

                                    <button
                                      type="button"
                                      aria-label={`Remove ${scr.labelKey}`}
                                      onClick={() => handleDeleteScraperInfo(page.id, scr.id)}
                                      className="cursor-pointer p-1 text-slate-400 hover:text-red-700"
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

                  {/* Insert ScraperInfo Footer */}
                  <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-2.5">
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
                          className="w-40 rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Description"
                          value={newScraperName}
                          onChange={(e) => setNewScraperName(e.target.value)}
                          className="w-36 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                        />
                        <input
                          type="text"
                          required
                          placeholder="XPath or CSS selector"
                          value={newScraperDomPath}
                          onChange={(e) => setNewScraperDomPath(e.target.value)}
                          className="w-52 rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs"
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
                          Insert Scraper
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
                        <span>Insert Scraper into {page.domain}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Horizontal Tab 2: Desktop WebView Inspector (min 1200x800, 80% zoom) */}
      {subTab === 'webview' && selectedPage && (
        <section
          aria-label="Diagnostic Scraper WebView"
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Desktop WebView Inspector
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                Desktop viewport min 1200×800 · 80% Zoom · Never shown on Dashboard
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
                className="w-full max-w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 sm:w-auto"
              >
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pageUrl}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setWebviewVisible((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
                onClick={() => handleToggleSimulateError(selectedPage.id)}
                className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {selectedPage.simulateAuthError
                  ? 'Resolve Login Issue & Clear Error'
                  : 'Simulate Login / Fetch Failure'}
              </button>

              <button
                type="button"
                onClick={handleSaveWebviewDomAndRetest}
                className="cursor-pointer rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Apply DOM &amp; Re-harvest
              </button>
            </div>
          </div>

          {webviewVisible ? (
            <div className="space-y-4">
              {/* Desktop 1200x800 @ 80% Zoom WebView Container */}
              <div className="overflow-auto rounded-lg border border-slate-300 bg-slate-100 p-3">
                <div
                  data-testid="desktop-webview-panel"
                  style={{ minWidth: '1200px', minHeight: '800px', zoom: 0.8 }}
                  className="overflow-hidden rounded-md border border-slate-300 bg-white"
                >
                  {isNwjsRuntime ? (
                    React.createElement('webview', {
                      ref: configureNwWebviewRef(selectedPage.id),
                      src: selectedPage.pageUrl,
                      partition: 'persist:zerodha_kite',
                      allownw: '',
                      style: {
                        width: '100%',
                        minWidth: '1200px',
                        minHeight: '800px',
                        height: '800px',
                      },
                    })
                  ) : (
                    <div className="flex h-[800px] min-w-[1200px] flex-col bg-white">
                      {/* Simulated Desktop Browser Chrome */}
                      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-slate-900">
                            Desktop WebView Frame
                          </span>
                          <span className="font-mono text-slate-500">
                            {selectedPage.pageUrl}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 font-mono text-[11px] text-slate-600">
                          <span>Viewport: min 1200×800</span>
                          <span>Zoom: 80%</span>
                          <span
                            className={`font-semibold ${
                              selectedPage.simulateAuthError
                                ? 'text-red-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {selectedPage.simulateAuthError
                              ? 'Login / Fetch Blocked'
                              : 'Desktop Session OK'}
                          </span>
                        </div>
                      </div>

                      {selectedPage.simulateAuthError ? (
                        <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                          <AlertTriangle
                            className="h-10 w-10 text-red-600"
                            aria-hidden="true"
                          />
                          <h3 className="mt-3 text-base font-semibold text-slate-900">
                            Authentication or Selector Prompt Detected
                          </h3>
                          <p className="mt-1 max-w-md text-xs text-slate-600">
                            {selectedPage.pageUrl} failed to yield expected DOM nodes. Sign in inside the live NW.js desktop frame or click Resolve Login Issue &amp; Clear Error above.
                          </p>
                        </div>
                      ) : (
                        <iframe
                          title={`Desktop WebView Preview for ${selectedPage.domain}`}
                          sandbox=""
                          srcDoc={`<!doctype html><html><head><style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a;background:#fff}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #e2e8f0;padding:10px 12px;text-align:left;font-size:13px}th{background:#f8fafc;color:#475569}.app-nav{display:flex;justify-content:space-between;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:16px}.pinned-instruments,.user-nav{display:flex;gap:16px;align-items:center}</style></head><body>${webviewDomDraft}</body></html>`}
                          className="h-full w-full flex-1 border-0"
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Editable Rendered Page DOM Snapshot */}
              <div>
                <label
                  htmlFor="webview-dom-editor"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Rendered Page DOM HTML ({selectedPage.domain})
                </label>
                <textarea
                  id="webview-dom-editor"
                  rows={6}
                  value={webviewDomDraft}
                  onChange={(e) => setWebviewDomDraft(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-5 py-8 text-center text-xs text-slate-500">
              WebView is currently hidden. Click Show WebView above to open the 1200×800 (80% zoom) desktop inspector.
            </div>
          )}
        </section>
      )}
    </div>
  );
};
