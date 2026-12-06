import React, { useEffect, useState } from 'react';
import { Card, Menu, Typography } from 'antd';
import type { MenuProps } from 'antd';
import {
  AppstoreOutlined,
  DatabaseOutlined,
  GlobalOutlined,
} from '@ant-design/icons';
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

const MENU_ITEMS: MenuProps['items'] = [
  {
    key: 'scrapers',
    icon: <GlobalOutlined />,
    label: 'Scrapers Settings',
  },
  {
    key: 'widgets',
    icon: <AppstoreOutlined />,
    label: 'Widget Settings',
  },
  {
    key: 'database',
    icon: <DatabaseOutlined />,
    label: 'Database Settings',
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
        <aside
          aria-label="Settings menu"
          className="w-full shrink-0 md:sticky md:top-20 md:w-60"
        >
          <Card size="small" styles={{ body: { padding: 8 } }}>
            <Typography.Text
              type="secondary"
              style={{
                display: 'block',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.06em',
                padding: '4px 12px 8px',
                textTransform: 'uppercase',
              }}
            >
              Settings
            </Typography.Text>
            <Menu
              mode="inline"
              selectedKeys={[activeSection]}
              items={MENU_ITEMS}
              onClick={(info) => setActiveSection(info.key as SettingsSection)}
              style={{
                borderInlineEnd: 'none',
              }}
            />
          </Card>
        </aside>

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
