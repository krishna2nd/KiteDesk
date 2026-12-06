import React, { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Row,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckOutlined,
  CopyOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  ExportOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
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

const SCRAPER_DATA_COLUMNS: ColumnsType<StoredScraperDataRow> = [
  {
    title: 'Scraper ID',
    dataIndex: 'scraperId',
    key: 'scraperId',
    render: (val: string) => (
      <Typography.Text type="secondary" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
        {val}
      </Typography.Text>
    ),
  },
  {
    title: 'Data Label',
    dataIndex: 'labelKey',
    key: 'labelKey',
    render: (val: string) => (
      <Typography.Text strong style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
        {val}
      </Typography.Text>
    ),
  },
  {
    title: 'Type',
    dataIndex: 'valueType',
    key: 'valueType',
    render: (val: string) => <Tag style={{ margin: 0, fontFamily: 'var(--font-mono)' }}>{val}</Tag>,
  },
  {
    title: 'Last Updated Data (JSON)',
    dataIndex: 'dataJson',
    key: 'dataJson',
    render: (val: string) => (
      <Typography.Text
        code
        ellipsis={{ tooltip: val }}
        style={{ maxWidth: 320, fontSize: 11 }}
      >
        {val}
      </Typography.Text>
    ),
  },
  {
    title: 'Domain',
    dataIndex: 'domain',
    key: 'domain',
    render: (val: string) => <Typography.Text style={{ fontSize: 12 }}>{val}</Typography.Text>,
  },
  {
    title: 'Timestamp',
    dataIndex: 'updatedAt',
    key: 'updatedAt',
    align: 'right',
    render: (val: string) => (
      <Typography.Text
        type="secondary"
        style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
      >
        {new Date(val).toLocaleTimeString()}
      </Typography.Text>
    ),
  },
];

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

  const sqliteTabContent = (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Card
        size="small"
        title={
          <div>
            <Typography.Text strong style={{ fontSize: 13 }}>
              SQLite Table: scraper_data (1-to-1 Scraper Map)
            </Typography.Text>
            <Typography.Text
              type="secondary"
              style={{ display: 'block', fontSize: 11, fontWeight: 400 }}
            >
              Every scraper stores one row keyed by scraper_id with its label, type, payload, and timestamp.
            </Typography.Text>
          </div>
        }
        extra={
          <Tag style={{ margin: 0, fontFamily: 'var(--font-mono)' }}>
            PRIMARY KEY (scraper_id)
          </Tag>
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table<StoredScraperDataRow>
          size="small"
          pagination={false}
          rowKey="scraperId"
          dataSource={rows}
          columns={SCRAPER_DATA_COLUMNS}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No scraped rows stored yet. Click Harvest & Sync SQLite above."
              />
            ),
          }}
        />
      </Card>

      <Card size="small" title="SQLite Table: app_config (Offline Reuse)">
        <Row gutter={[12, 12]}>
          {configEntries.map((entry) => (
            <Col key={entry.key} xs={24} sm={12}>
              <Card size="small">
                <Flex justify="space-between" align="center">
                  <div>
                    <Typography.Text strong style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {entry.key}
                    </Typography.Text>
                    <Typography.Text
                      type="secondary"
                      style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 11 }}
                    >
                      {(entry.byteLength / 1024).toFixed(1)} KB JSON
                    </Typography.Text>
                  </div>
                  <Typography.Text
                    type="secondary"
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
                  >
                    {new Date(entry.updatedAt).toLocaleTimeString()}
                  </Typography.Text>
                </Flex>
              </Card>
            </Col>
          ))}
        </Row>
      </Card>
    </Space>
  );

  const externalTabContent = (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      {externalSnapshot ? (
        <Card
          size="small"
          data-testid="external-reader-dashboard"
          title={
            <div>
              <Typography.Text strong style={{ fontSize: 13 }}>
                External App Dashboard Preview (Read-Only SQLite Connection)
              </Typography.Text>
              <Typography.Text
                type="secondary"
                style={{
                  display: 'block',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  fontWeight: 400,
                }}
              >
                Opened {externalSnapshot.dbPath} with readOnly: true at{' '}
                {new Date(externalSnapshot.readAt).toLocaleTimeString()} ·{' '}
                {externalSnapshot.entries.length} labels loaded
              </Typography.Text>
            </div>
          }
          extra={
            <Tag color="success" style={{ margin: 0, fontFamily: 'var(--font-mono)' }}>
              READ-ONLY VERIFIED
            </Tag>
          }
        >
          <Row gutter={[12, 12]}>
            {externalSnapshot.entries.map((entry) => (
              <Col key={entry.scraperId} xs={24} md={12} lg={8}>
                <Card size="small" style={{ backgroundColor: '#f8fafc' }}>
                  <Flex justify="space-between" align="center" gap={8}>
                    <Typography.Text strong style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {entry.labelKey}
                    </Typography.Text>
                    <Tag style={{ margin: 0, fontFamily: 'var(--font-mono)' }}>
                      {entry.valueType}
                    </Tag>
                  </Flex>
                  <div className="mt-2 max-h-20 overflow-auto break-words font-mono text-xs text-slate-800">
                    {formatPayloadPreview(entry.value, entry.dataJson)}
                  </div>
                  <Flex justify="space-between" align="center" style={{ marginTop: 8 }}>
                    <Typography.Text
                      type="secondary"
                      style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
                    >
                      {entry.scraperId}
                    </Typography.Text>
                    <Typography.Text
                      type="secondary"
                      style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
                    >
                      {new Date(entry.updatedAt).toLocaleTimeString()}
                    </Typography.Text>
                  </Flex>
                </Card>
              </Col>
            ))}
          </Row>
        </Card>
      ) : (
        <Card size="small">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Click Read SQLite as External App above to verify read-only access from a separate database connection."
          />
        </Card>
      )}

      <Card
        size="small"
        title={
          <Typography.Text strong style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            external-reader-app.mjs (Read From Another App)
          </Typography.Text>
        }
        extra={
          <Button
            size="small"
            icon={copiedCode ? <CheckOutlined style={{ color: '#16a34a' }} /> : <CopyOutlined />}
            onClick={handleCopySnippet}
          >
            {copiedCode ? 'Copied' : 'Copy'}
          </Button>
        }
        styles={{ body: { padding: 0 } }}
      >
        <pre className="m-0 overflow-auto whitespace-pre-wrap break-words bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
          {EXTERNAL_APP_SNIPPET}
        </pre>
      </Card>
    </Space>
  );

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Flex wrap="wrap" justify="space-between" align="center" gap={12}>
        <div className="max-w-xl">
          <Typography.Title level={4} style={{ margin: 0 }}>
            Database Settings
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Local WAL-mode SQLite storage in{' '}
            <Typography.Text code style={{ fontSize: 11 }}>
              {status.dbPath}
            </Typography.Text>{' '}
            for offline configuration reuse and 1-to-1 scraper data access.
          </Typography.Text>
        </div>

        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={handleSyncAndHarvest}>
            Harvest &amp; Sync SQLite
          </Button>
          <Button
            href="/api/sqlite/download"
            download="kitedesk.sqlite"
            icon={<DownloadOutlined />}
          >
            Download .sqlite DB
          </Button>
          <Button
            type="primary"
            icon={<ExportOutlined />}
            loading={readingExternal}
            onClick={handleReadExternalApp}
          >
            {readingExternal ? 'Reading SQLite...' : 'Read SQLite as External App'}
          </Button>
        </Space>
      </Flex>

      <Row gutter={[12, 12]}>
        <Col xs={24} sm={12} lg={6}>
          <Card size="small">
            <Statistic
              title="Storage Mode"
              value={storageLabel}
              prefix={<DatabaseOutlined />}
              styles={{ content: { fontSize: 13, fontWeight: 600 } }}
            />
            <Typography.Text
              type="secondary"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
            >
              journal_mode = {status.journalMode}
            </Typography.Text>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card size="small">
            <Statistic
              title="1-to-1 Scraper Entries"
              value={rows.length}
              styles={{ content: { fontFamily: 'var(--font-mono)', fontSize: 20 } }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              1 row per scraper_id
            </Typography.Text>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card size="small">
            <Statistic
              title="Stored Config Keys"
              value={configEntries.length || status.configCount}
              styles={{ content: { fontFamily: 'var(--font-mono)', fontSize: 20 } }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              page_scrapers · dashboard_widgets
            </Typography.Text>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card size="small">
            <Statistic
              title="File Size & Sync"
              value={
                status.fileSizeBytes > 0
                  ? `${(status.fileSizeBytes / 1024).toFixed(1)} KB`
                  : 'Ready'
              }
              styles={{ content: { fontFamily: 'var(--font-mono)', fontSize: 18 } }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {status.offlineReused
                ? 'Offline cache active'
                : status.lastSyncedAt
                  ? `Synced ${new Date(status.lastSyncedAt).toLocaleTimeString()}`
                  : 'Waiting for initial sync'}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      {externalError && <Alert type="error" showIcon title={externalError} />}

      <Tabs
        activeKey={subTab}
        onChange={(key) => setSubTab(key as DatabaseSubTab)}
        items={[
          {
            key: 'sqlite',
            label: `SQLite Tables & Data (${rows.length})`,
            children: sqliteTabContent,
          },
          {
            key: 'external',
            label: 'External App Reader',
            children: externalTabContent,
          },
        ]}
      />
    </Space>
  );
};
