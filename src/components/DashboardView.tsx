import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Empty, Flex, Layout, Row, Space, Typography } from 'antd';
import {
  CloseOutlined,
  FullscreenExitOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { widgetRegistry, DashboardWidget } from '../core/widgetRegistry';
import { dataLayer, DataLayerMap } from '../core/dataLayer';
import { compileWidgetDocument } from '../core/renderEngine';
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
  const [fullWindowWidgetId, setFullWindowWidgetId] = useState<string | null>(null);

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
    scraperLayer.resetDashboardErrorGate();
    void scraperLayer.harvestAll({ isDashboardLoad: true });
    scraperLayer.restartTimers();
  }, [bootReady]);

  useEffect(() => {
    if (!fullWindowWidgetId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullWindowWidgetId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullWindowWidgetId]);

  const handleManualReharvest = async () => {
    setHarvesting(true);
    try {
      await scraperLayer.harvestAll({ forceReportErrors: true });
      await sqliteBridge.flushPendingData();
    } finally {
      setHarvesting(false);
    }
  };

  const handleCloseAndDeactivateWidget = (widgetId: string) => {
    if (fullWindowWidgetId === widgetId) {
      setFullWindowWidgetId(null);
    }
    widgetRegistry.setWidgetEnabled(widgetId, false);
  };

  const enabledWidgets = [...widgets]
    .filter((w) => w.enabled)
    .sort((a, b) => a.order - b.order);

  const activeFullWidget = useMemo(
    () => enabledWidgets.find((w) => w.id === fullWindowWidgetId) || null,
    [enabledWidgets, fullWindowWidgetId]
  );

  const fullWindowCompiled = useMemo(
    () => (activeFullWidget ? compileWidgetDocument(activeFullWidget, dataMap) : null),
    [activeFullWidget, dataMap]
  );

  const activePagesCount = pageScrapers.filter((p) => p.active).length;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 px-4 py-6 sm:px-6">
      <Flex wrap="wrap" justify="space-between" align="center" gap={16}>
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Custom Widget Dashboard
          </Typography.Title>
          <Space size={8} wrap style={{ marginTop: 4 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {enabledWidgets.length} active widgets
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              ·
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {activePagesCount} active page scrapers
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              ·
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {storageStatus.mode === 'offline-cache'
                ? 'Offline Cache Re-used'
                : `SQLite (${storageStatus.dataCount} entries)`}
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              ·
            </Typography.Text>
            <Typography.Text
              type="secondary"
              code
              style={{ fontSize: 12, background: 'transparent', border: 'none', padding: 0 }}
            >
              Data Layer updated {String(dataMap.LAST_UPDATED || '--')}
            </Typography.Text>
          </Space>
        </div>

        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={harvesting}
            onClick={handleManualReharvest}
          >
            Re-harvest Data
          </Button>
          <Button
            icon={<SettingOutlined />}
            onClick={() => onOpenSettings(false)}
          >
            Configure Widgets &amp; Scrapers
          </Button>
        </Space>
      </Flex>

      {loadError && !loadError.acknowledged && (
        <Alert
          type="error"
          showIcon
          closable={{ onClose: () => scraperLayer.dismissDashboardError() }}
          data-testid="dashboard-scrape-error"
          title="Scraper Fetch Error"
          description={loadError.message}
          action={
            <Button
              size="small"
              type="primary"
              danger
              onClick={() => onOpenSettings(true)}
            >
              Open Settings &amp; WebView
            </Button>
          }
        />
      )}

      {enabledWidgets.length === 0 ? (
        <Card>
          <Empty
            description={
              <Flex vertical gap={4}>
                <Typography.Text strong>
                  All Dashboard Widgets Are Toggled Off
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Enable one or more report widgets in Settings to render your scraped data on the dashboard.
                </Typography.Text>
              </Flex>
            }
          >
            <Button type="primary" onClick={() => onOpenSettings(false)}>
              Enable Widgets in Settings
            </Button>
          </Empty>
        </Card>
      ) : (
        <section aria-label="Active dashboard widgets">
          <Row gutter={[16, 16]}>
            {enabledWidgets.map((widget) => (
              <WidgetRenderer
                key={widget.id}
                widget={widget}
                dataMap={dataMap}
                onFullWindow={(w) => setFullWindowWidgetId(w.id)}
                onCloseWidget={handleCloseAndDeactivateWidget}
              />
            ))}
          </Row>
        </section>
      )}

      {activeFullWidget && fullWindowCompiled && (
        <Layout
          data-testid="widget-fullwindow-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeFullWidget.title} full window view`}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            zIndex: 1000,
            backgroundColor: '#ffffff',
          }}
        >
          <Layout.Header
            style={{
              height: 48,
              lineHeight: '48px',
              paddingInline: 20,
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Space size={10}>
              <Typography.Text strong style={{ fontSize: 14 }}>
                {activeFullWidget.title}
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Full Window View
              </Typography.Text>
            </Space>

            <Space size={8}>
              <Button
                size="small"
                icon={<FullscreenExitOutlined />}
                data-testid="exit-fullwindow-btn"
                onClick={() => setFullWindowWidgetId(null)}
              >
                Exit Full Window
              </Button>
              <Button
                size="small"
                danger
                icon={<CloseOutlined />}
                data-testid="fullwindow-deactivate-btn"
                onClick={() => handleCloseAndDeactivateWidget(activeFullWidget.id)}
              >
                Close &amp; Deactivate
              </Button>
            </Space>
          </Layout.Header>

          <Layout.Content
            style={{
              width: '100%',
              height: 'calc(100vh - 48px)',
              backgroundColor: '#ffffff',
              overflow: 'hidden',
            }}
          >
            <iframe
              title={`${activeFullWidget.title} (Full Window)`}
              sandbox="allow-scripts"
              srcDoc={fullWindowCompiled.srcDoc}
              style={{
                width: '100%',
                height: '100%',
                border: 0,
                display: 'block',
              }}
            />
          </Layout.Content>
        </Layout>
      )}
    </div>
  );
};
