/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { TopBar, AppTab } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { SettingsView, SettingsSection, ScraperSubTab } from './components/SettingsView';
import { sqliteBridge } from './core/sqliteBridge';
import { DEFAULT_PAGE_SCRAPERS, PageScraper, scraperLayer } from './core/scraperLayer';
import { DEFAULT_WIDGETS, DashboardWidget, widgetRegistry } from './core/widgetRegistry';
import { dataLayer } from './core/dataLayer';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('scrapers');
  const [scraperSubTab, setScraperSubTab] = useState<ScraperSubTab>('rules');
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

  const handleOpenSettings = (openWebview = false) => {
    setSettingsSection('scrapers');
    setScraperSubTab(openWebview ? 'webview' : 'rules');
    setActiveTab('settings');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar activeTab={activeTab} onSelectTab={setActiveTab} />

      <main>
        {activeTab === 'dashboard' && (
          <DashboardView
            bootReady={bootReady}
            onOpenSettings={(openWebview) => handleOpenSettings(Boolean(openWebview))}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            initialSection={settingsSection}
            initialScraperSubTab={scraperSubTab}
          />
        )}
      </main>
    </div>
  );
}
