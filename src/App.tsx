/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { TopBar, AppTab } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { SettingsView } from './components/SettingsView';
import { SqliteStorageView } from './components/SqliteStorageView';
import { NwjsBuildView } from './components/NwjsBuildView';
import { NWJS_PROJECT_FILES } from './lib/nwjsTemplates';
import { buildZipArchive } from './lib/zipBuilder';
import { sqliteBridge } from './core/sqliteBridge';
import { DEFAULT_PAGE_SCRAPERS, PageScraper, scraperLayer } from './core/scraperLayer';
import { DEFAULT_WIDGETS, DashboardWidget, widgetRegistry } from './core/widgetRegistry';
import { dataLayer } from './core/dataLayer';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [bootReady, setBootReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function bootstrapFromSqlite() {
      try {
        const res = await sqliteBridge.hydrate();
        if (cancelled) return;

        if (Array.isArray(res.pageScrapers) && res.pageScrapers.length > 0) {
          scraperLayer.hydrateFromStorage(res.pageScrapers as PageScraper[]);
        } else {
          await sqliteBridge.saveConfig('page_scrapers', DEFAULT_PAGE_SCRAPERS);
        }

        if (Array.isArray(res.dashboardWidgets) && res.dashboardWidgets.length > 0) {
          widgetRegistry.hydrateFromStorage(res.dashboardWidgets as DashboardWidget[]);
        } else {
          await sqliteBridge.saveConfig('dashboard_widgets', DEFAULT_WIDGETS);
        }

        if (res.scraperData.length > 0) {
          dataLayer.hydrateFromRows(res.scraperData);
        }
      } finally {
        if (!cancelled) {
          setBootReady(true);
        }
      }
    }

    void bootstrapFromSqlite();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadBundle = () => {
    const zipBytes = buildZipArchive(
      NWJS_PROJECT_FILES.map((file) => ({
        path: file.path,
        content: file.content,
      }))
    );
    const buffer = zipBytes.buffer.slice(
      zipBytes.byteOffset,
      zipBytes.byteOffset + zipBytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'kitedesk-nwjs-app.zip';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadBundle={handleDownloadBundle}
      />

      <main>
        {activeTab === 'dashboard' && (
          <DashboardView
            bootReady={bootReady}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'settings' && <SettingsView />}

        {activeTab === 'sqlite' && <SqliteStorageView />}

        {activeTab === 'nwjs' && <NwjsBuildView />}
      </main>
    </div>
  );
}
