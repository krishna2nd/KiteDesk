import React, { useEffect, useState } from 'react';
import { Database, Globe, LayoutGrid } from 'lucide-react';
import {
  PageScraper,
  PageScrapeStatus,
  scraperLayer,
} from '../core/scraperLayer';
import { dataLayer, DataLayerMap } from '../core/dataLayer';
import { DashboardWidget, widgetRegistry } from '../core/widgetRegistry';
import {
  ScrapersSettingsPanel,
  ScraperSubTab,
} from './settings/ScrapersSettingsPanel';
import { WidgetsSettingsPanel } from './settings/WidgetsSettingsPanel';
import { DatabaseSettingsPanel } from './settings/DatabaseSettingsPanel';

export type SettingsSection = 'scrapers' | 'widgets' | 'database';
export type { ScraperSubTab };

interface SettingsViewProps {
  initialSection?: SettingsSection;
  initialScraperSubTab?: ScraperSubTab;
}

const SETTINGS_MENU: Array<{
  id: SettingsSection;
  label: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'scrapers',
    label: 'Scrapers Settings',
    description: 'Page rules & desktop WebView',
    icon: Globe,
  },
  {
    id: 'widgets',
    label: 'Widget Settings',
    description: 'Toggle & template editor',
    icon: LayoutGrid,
  },
  {
    id: 'database',
    label: 'Database Settings',
    description: 'SQLite tables & external read',
    icon: Database,
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialSection = 'scrapers',
  initialScraperSubTab = 'rules',
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection);
  const [scraperSubTab, setScraperSubTab] = useState<ScraperSubTab>(initialScraperSubTab);

  const [widgets, setWidgets] = useState<DashboardWidget[]>(() => widgetRegistry.widgets$.value);
  const [pages, setPages] = useState<PageScraper[]>(() => scraperLayer.pageScrapers$.value);
  const [statuses, setStatuses] = useState<Record<string, PageScrapeStatus>>(
    () => scraperLayer.scraperStatuses$.value
  );
  const [dataMap, setDataMap] = useState<DataLayerMap>(() => dataLayer.dataMap$.value);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setScraperSubTab(initialScraperSubTab);
  }, [initialScraperSubTab]);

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

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        {/* Left Navigation Menu */}
        <aside
          aria-label="Settings menu"
          className="w-full shrink-0 rounded-lg border border-slate-200 bg-white p-2 md:sticky md:top-20 md:w-60"
        >
          <div className="px-3 py-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Settings
          </div>
          <nav className="flex flex-row gap-1 overflow-x-auto md:flex-col">
            {SETTINGS_MENU.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveSection(item.id)}
                  className={`flex shrink-0 cursor-pointer items-start gap-2.5 rounded-md px-3 py-2.5 text-left ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isActive ? 'text-white' : 'text-slate-500'
                    }`}
                  />
                  <div>
                    <div className="whitespace-nowrap text-xs font-semibold">
                      {item.label}
                    </div>
                    <div
                      className={`hidden text-[11px] md:block ${
                        isActive ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Content Panel */}
        <section
          aria-label="Settings content panel"
          className="min-w-0 flex-1"
        >
          {activeSection === 'scrapers' && (
            <ScrapersSettingsPanel
              subTab={scraperSubTab}
              onChangeSubTab={setScraperSubTab}
              pages={pages}
              statuses={statuses}
              dataMap={dataMap}
            />
          )}

          {activeSection === 'widgets' && (
            <WidgetsSettingsPanel widgets={widgets} dataMap={dataMap} />
          )}

          {activeSection === 'database' && <DatabaseSettingsPanel />}
        </section>
      </div>
    </div>
  );
};
