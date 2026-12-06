import React, { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  CheckOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  WarningFilled,
} from '@ant-design/icons';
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

const VALUE_TYPE_OPTIONS: { value: ScraperValueType; label: string }[] = [
  { value: 'auto', label: 'auto' },
  { value: 'string', label: 'string' },
  { value: 'number', label: 'number' },
  { value: 'json', label: 'json' },
  { value: 'array', label: 'array' },
];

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
  const [webviewDomDraft, setWebviewDomDraft] = useState<string>(() =>
    pages[0] ? scraperLayer.getPageDomHtml(pages[0].pageUrl) : ''
  );
  const [testingHarvest, setTestingHarvest] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  const [newPageUrl, setNewPageUrl] = useState('');
  const [newPageTimer, setNewPageTimer] = useState<number>(0);

  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editPageUrlDraft, setEditPageUrlDraft] = useState('');

  const [editingScraperId, setEditingScraperId] = useState<string | null>(null);
  const [editScraperDraft, setEditScraperDraft] = useState<{
    labelKey: string;
    name: string;
    domPath: string;
    valueType: ScraperValueType;
    timer: number;
  } | null>(null);

  const [addingScraperPageId, setAddingScraperPageId] = useState<string | null>(null);
  const [newScraperName, setNewScraperName] = useState('');
  const [newScraperLabel, setNewScraperLabel] = useState('');
  const [newScraperDomPath, setNewScraperDomPath] = useState('');
  const [newScraperValueType, setNewScraperValueType] = useState<ScraperValueType>('auto');
  const [newScraperTimer, setNewScraperTimer] = useState<number>(3000);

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

  const handleAddPageScraper = () => {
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
    setNewPageTimer(0);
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

  const handleAddScraperInfo = (page: PageScraper) => {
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
    setNewScraperTimer(3000);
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

  const getScraperError = (scr: ScraperInfo, st?: PageScrapeStatus): string | null => {
    if (!scr.active || !st) return null;
    if (st.failedScraperIds?.[scr.id]) return st.failedScraperIds[scr.id];
    if (
      st.state === 'error' &&
      (!st.failedScraperIds || Object.keys(st.failedScraperIds).length === 0)
    ) {
      return st.errorMessage;
    }
    return null;
  };

  const buildColumns = (page: PageScraper, st?: PageScrapeStatus): ColumnsType<ScraperInfo> => [
    {
      title: '!',
      key: 'errorIndicator',
      width: 48,
      align: 'center',
      render: (_, scr) => {
        const scraperErrMsg = getScraperError(scr, st);
        if (!scraperErrMsg) {
          return (
            <Typography.Text type="secondary" aria-hidden="true">
              ·
            </Typography.Text>
          );
        }
        return (
          <Tooltip title={scraperErrMsg}>
            <span
              role="img"
              aria-label={`Error warning for ${scr.labelKey}: ${scraperErrMsg}`}
              data-testid={`error-warning-${scr.labelKey}`}
              style={{ color: '#dc2626', display: 'inline-flex', alignItems: 'center' }}
            >
              <WarningFilled style={{ fontSize: 16 }} />
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Data Label',
      dataIndex: 'labelKey',
      key: 'labelKey',
      render: (_, scr) => {
        const isEditingRow = editingScraperId === scr.id && editScraperDraft;
        const hasError = Boolean(getScraperError(scr, st));
        if (isEditingRow) {
          return (
            <Input
              size="small"
              aria-label={`Edit label key for ${scr.labelKey}`}
              value={editScraperDraft.labelKey}
              onChange={(e) =>
                setEditScraperDraft({ ...editScraperDraft, labelKey: e.target.value })
              }
              style={{ width: 144, fontFamily: 'var(--font-mono)' }}
            />
          );
        }
        return (
          <Typography.Text
            code
            strong
            style={{
              color: hasError ? '#b91c1c' : undefined,
              fontSize: 12,
            }}
          >
            {`{${scr.labelKey}}`}
          </Typography.Text>
        );
      },
    },
    {
      title: 'Description',
      dataIndex: 'name',
      key: 'name',
      render: (_, scr) => {
        const isEditingRow = editingScraperId === scr.id && editScraperDraft;
        if (isEditingRow) {
          return (
            <Input
              size="small"
              aria-label={`Edit description for ${scr.labelKey}`}
              value={editScraperDraft.name}
              onChange={(e) =>
                setEditScraperDraft({ ...editScraperDraft, name: e.target.value })
              }
              style={{ width: 144 }}
            />
          );
        }
        return <Typography.Text style={{ fontSize: 12 }}>{scr.name}</Typography.Text>;
      },
    },
    {
      title: 'DomPath (XPath / CSS)',
      dataIndex: 'domPath',
      key: 'domPath',
      render: (_, scr) => {
        const isEditingRow = editingScraperId === scr.id && editScraperDraft;
        return (
          <Input
            size="small"
            aria-label={`DomPath for ${scr.labelKey}`}
            value={isEditingRow ? editScraperDraft.domPath : scr.domPath}
            onChange={(e) => {
              if (isEditingRow) {
                setEditScraperDraft({ ...editScraperDraft, domPath: e.target.value });
              } else {
                handleUpdateScraperField(page.id, scr.id, { domPath: e.target.value });
              }
            }}
            style={{ width: 175, fontFamily: 'var(--font-mono)', fontSize: 11 }}
          />
        );
      },
    },
    {
      title: 'Type',
      dataIndex: 'valueType',
      key: 'valueType',
      render: (_, scr) => {
        const isEditingRow = editingScraperId === scr.id && editScraperDraft;
        return (
          <Select
            size="small"
            aria-label={`Data type for ${scr.labelKey}`}
            value={isEditingRow ? editScraperDraft.valueType : scr.valueType || 'auto'}
            options={VALUE_TYPE_OPTIONS}
            onChange={(val) => {
              if (isEditingRow) {
                setEditScraperDraft({ ...editScraperDraft, valueType: val });
              } else {
                handleUpdateScraperField(page.id, scr.id, { valueType: val });
              }
            }}
            style={{ width: 82 }}
          />
        );
      },
    },
    {
      title: 'Timer (ms)',
      dataIndex: 'timer',
      key: 'timer',
      render: (_, scr) => {
        const isEditingRow = editingScraperId === scr.id && editScraperDraft;
        return (
          <InputNumber
            size="small"
            min={0}
            step={500}
            aria-label={`Timer for ${scr.labelKey}`}
            value={isEditingRow ? editScraperDraft.timer : scr.timer}
            onChange={(val) => {
              const num = Number(val ?? 0);
              if (isEditingRow) {
                setEditScraperDraft({ ...editScraperDraft, timer: num });
              } else {
                handleUpdateScraperField(page.id, scr.id, { timer: num });
              }
            }}
            style={{ width: 68, fontFamily: 'var(--font-mono)' }}
          />
        );
      },
    },
    {
      title: 'Live Value',
      key: 'liveValue',
      render: (_, scr) => {
        const rawLive = dataMap[scr.labelKey];
        const liveDisplay =
          rawLive === undefined || rawLive === null
            ? '--'
            : typeof rawLive === 'object'
              ? JSON.stringify(rawLive)
              : String(rawLive);
        return (
          <Typography.Text
            code
            ellipsis={{ tooltip: liveDisplay }}
            style={{ maxWidth: 108, fontSize: 11 }}
          >
            {liveDisplay}
          </Typography.Text>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      align: 'right',
      render: (_, scr) => {
        const isEditingRow = editingScraperId === scr.id && editScraperDraft;
        return (
          <Space size="small">
            {isEditingRow ? (
              <Button
                size="small"
                type="primary"
                aria-label={`Save ${scr.labelKey}`}
                onClick={() => handleSaveEditScraper(page.id, scr.id)}
              >
                Save
              </Button>
            ) : (
              <Button
                size="small"
                aria-label={`Edit ${scr.labelKey}`}
                onClick={() => handleStartEditScraper(scr)}
              >
                Edit
              </Button>
            )}

            <Switch
              size="small"
              checked={scr.active}
              checkedChildren="Active"
              unCheckedChildren="Inactive"
              aria-label={`${scr.active ? 'Deactivate' : 'Activate'} ${scr.labelKey}`}
              onChange={() => handleToggleScraperInfo(page.id, scr.id)}
            />

            <Button
              size="small"
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Remove ${scr.labelKey}`}
              onClick={() => handleDeleteScraperInfo(page.id, scr.id)}
            />
          </Space>
        );
      },
    },
  ];

  const rulesTabContent = (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small">
        <Flex wrap="wrap" justify="space-between" align="center" gap={12}>
          <Typography.Text strong style={{ fontSize: 12 }}>
            Page URL Groups ({pages.length})
          </Typography.Text>
          <Form
            layout="inline"
            onFinish={handleAddPageScraper}
            style={{ rowGap: 8 }}
          >
            <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
              <Input
                id="new-page-url"
                type="url"
                required
                aria-label="New PageScraper URL"
                placeholder="https://example.com/page"
                value={newPageUrl}
                onChange={(e) => setNewPageUrl(e.target.value)}
                className="w-full sm:w-64"
              />
            </Form.Item>
            <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
              <InputNumber
                id="new-page-timer"
                min={0}
                step={1000}
                aria-label="Page reload timer in ms"
                value={newPageTimer}
                onChange={(v) => setNewPageTimer(Number(v ?? 0))}
                style={{ width: 96 }}
              />
            </Form.Item>
            <Form.Item style={{ marginInlineEnd: 0, marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" icon={<PlusOutlined />}>
                Add Page Group
              </Button>
            </Form.Item>
          </Form>
        </Flex>
      </Card>

      {pages.map((page) => {
        const st = statuses[page.id];
        const isPageEditing = editingPageId === page.id;

        return (
          <Card
            key={page.id}
            size="small"
            styles={{ body: { padding: 0 } }}
            title={
              <Flex wrap="wrap" align="center" gap={8} style={{ paddingBlock: 4 }}>
                {st?.state === 'error' && (
                  <WarningFilled
                    style={{ color: '#dc2626', fontSize: 15 }}
                    aria-label={`Error on ${page.pageUrl}`}
                  />
                )}

                {isPageEditing ? (
                  <Space size="small" wrap>
                    <Input
                      size="small"
                      type="url"
                      aria-label="Edit page URL"
                      value={editPageUrlDraft}
                      onChange={(e) => setEditPageUrlDraft(e.target.value)}
                      className="w-full sm:w-72"
                    />
                    <Button
                      size="small"
                      type="primary"
                      icon={<CheckOutlined />}
                      onClick={() => handleSavePageUrl(page.id)}
                    >
                      Save
                    </Button>
                    <Button size="small" onClick={() => setEditingPageId(null)}>
                      Cancel
                    </Button>
                  </Space>
                ) : (
                  <Space size={4}>
                    <Typography.Text code strong style={{ fontSize: 12 }}>
                      {page.pageUrl}
                    </Typography.Text>
                    <Button
                      size="small"
                      type="text"
                      icon={<EditOutlined />}
                      aria-label={`Edit URL for ${page.pageUrl}`}
                      onClick={() => handleStartEditPage(page)}
                    />
                  </Space>
                )}

                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {page.domain}
                </Typography.Text>

                {st?.state === 'error' ? (
                  <Tag key="status-error" color="error" style={{ margin: 0 }}>
                    Error ({st.errorMessage})
                  </Tag>
                ) : st?.state === 'ok' ? (
                  <Tag
                    key="status-ok"
                    color="success"
                    icon={<CheckCircleOutlined />}
                    style={{ margin: 0 }}
                  >
                    OK ({st.matchedCount} matched)
                  </Tag>
                ) : (
                  <Tag key="status-idle" color="default" style={{ margin: 0 }}>
                    {page.active ? 'Ready' : 'Deactivated'}
                  </Tag>
                )}
              </Flex>
            }
            extra={
              <Flex wrap="wrap" align="center" gap={8}>
                <Space size={4}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Reload (ms):
                  </Typography.Text>
                  <InputNumber
                    size="small"
                    min={0}
                    step={1000}
                    aria-label={`Reload timer for ${page.pageUrl}`}
                    value={page.timer}
                    onChange={(v) => handlePageTimerChange(page.id, Number(v ?? 0))}
                    style={{ width: 82 }}
                  />
                </Space>

                <Button
                  size="small"
                  danger={Boolean(page.simulateAuthError)}
                  onClick={() => handleToggleSimulateError(page.id)}
                >
                  {page.simulateAuthError ? 'Failure Simulated' : 'Simulate Failure'}
                </Button>

                <Button
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => {
                    setSelectedWebviewPageId(page.id);
                    setWebviewDomDraft(scraperLayer.getPageDomHtml(page.pageUrl));
                    setWebviewVisible(true);
                    onChangeSubTab('webview');
                  }}
                >
                  View WebView
                </Button>

                <Switch
                  size="small"
                  checked={page.active}
                  checkedChildren="Active"
                  unCheckedChildren="Inactive"
                  aria-label={`Toggle page group ${page.pageUrl}`}
                  onChange={() => handleTogglePageActive(page.id)}
                />

                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={`Delete page group ${page.pageUrl}`}
                  onClick={() => handleDeletePage(page.id)}
                />
              </Flex>
            }
          >
            <Table<ScraperInfo>
              size="small"
              pagination={false}
              rowKey="id"
              dataSource={page.scrapers}
              columns={buildColumns(page, st)}
              scroll={{ x: 'max-content' }}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No scrapers configured for this page yet."
                  />
                ),
              }}
              onRow={(scr) => {
                const hasError = Boolean(getScraperError(scr, st));
                return {
                  'data-error-row': hasError ? 'true' : 'false',
                  style: hasError ? { backgroundColor: '#fef2f2' } : undefined,
                } as React.HTMLAttributes<HTMLElement>;
              }}
            />

            <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2.5">
              {addingScraperPageId === page.id ? (
                <Form
                  layout="inline"
                  onFinish={() => handleAddScraperInfo(page)}
                  style={{ rowGap: 8 }}
                >
                  <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
                    <Input
                      size="small"
                      required
                      placeholder="LABEL_KEY (e.g. DAY_HIGH)"
                      value={newScraperLabel}
                      onChange={(e) => setNewScraperLabel(e.target.value)}
                      style={{ width: 168, fontFamily: 'var(--font-mono)' }}
                    />
                  </Form.Item>
                  <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
                    <Input
                      size="small"
                      placeholder="Description"
                      value={newScraperName}
                      onChange={(e) => setNewScraperName(e.target.value)}
                      style={{ width: 144 }}
                    />
                  </Form.Item>
                  <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
                    <Input
                      size="small"
                      required
                      placeholder="XPath or CSS selector"
                      value={newScraperDomPath}
                      onChange={(e) => setNewScraperDomPath(e.target.value)}
                      style={{ width: 200, fontFamily: 'var(--font-mono)' }}
                    />
                  </Form.Item>
                  <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
                    <Select
                      size="small"
                      aria-label="New scraper value type"
                      value={newScraperValueType}
                      options={VALUE_TYPE_OPTIONS}
                      onChange={(val) => setNewScraperValueType(val)}
                      style={{ width: 92 }}
                    />
                  </Form.Item>
                  <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
                    <InputNumber
                      size="small"
                      min={0}
                      step={500}
                      value={newScraperTimer}
                      onChange={(v) => setNewScraperTimer(Number(v ?? 0))}
                      style={{ width: 82 }}
                    />
                  </Form.Item>
                  <Form.Item style={{ marginInlineEnd: 8, marginBottom: 0 }}>
                    <Button size="small" type="primary" htmlType="submit">
                      Insert Scraper
                    </Button>
                  </Form.Item>
                  <Form.Item style={{ marginInlineEnd: 0, marginBottom: 0 }}>
                    <Button size="small" onClick={() => setAddingScraperPageId(null)}>
                      Cancel
                    </Button>
                  </Form.Item>
                </Form>
              ) : (
                <Button
                  size="small"
                  type="dashed"
                  icon={<PlusOutlined />}
                  onClick={() => setAddingScraperPageId(page.id)}
                >
                  Insert Scraper into {page.domain}
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </Space>
  );

  const webviewTabContent = selectedPage ? (
    <Card size="small">
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        <Flex
          wrap="wrap"
          justify="space-between"
          align="center"
          gap={12}
          className="border-b border-slate-200 pb-3"
        >
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>
              Desktop WebView Inspector
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}>
              Desktop viewport min 1200×800 · 80% Zoom · Never shown on Dashboard
            </Typography.Text>
          </div>

          <Flex wrap="wrap" align="center" gap={8} style={{ maxWidth: '100%' }}>
            <Select
              id="webview-page-select"
              aria-label="Select PageScraper URL"
              value={selectedPage.id}
              onChange={(val) => {
                setSelectedWebviewPageId(val);
                const nextPage = pages.find((p) => p.id === val);
                if (nextPage) {
                  setWebviewDomDraft(scraperLayer.getPageDomHtml(nextPage.pageUrl));
                }
              }}
              options={pages.map((p) => ({ value: p.id, label: p.pageUrl }))}
              className="w-full max-w-full sm:w-auto"
              style={{ minWidth: 240, maxWidth: '100%' }}
            />

            <Button
              data-testid="toggle-webview-btn"
              icon={webviewVisible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              onClick={() => {
                if (!webviewVisible && selectedPage) {
                  setWebviewDomDraft(scraperLayer.getPageDomHtml(selectedPage.pageUrl));
                }
                setWebviewVisible((v) => !v);
              }}
            >
              {webviewVisible ? 'Hide WebView' : 'Show WebView'}
            </Button>

            <Button
              danger={Boolean(selectedPage.simulateAuthError)}
              onClick={() => handleToggleSimulateError(selectedPage.id)}
            >
              {selectedPage.simulateAuthError
                ? 'Resolve Login Issue & Clear Error'
                : 'Simulate Login / Fetch Failure'}
            </Button>

            <Button type="primary" onClick={handleSaveWebviewDomAndRetest}>
              Apply DOM &amp; Re-harvest
            </Button>
          </Flex>
        </Flex>

        {webviewVisible ? (
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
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
                  <div className="flex min-h-[800px] min-w-[1200px] flex-col bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs">
                      <Space size={12}>
                        <Typography.Text strong style={{ fontSize: 12 }}>
                          Desktop WebView Frame
                        </Typography.Text>
                        <Typography.Text code style={{ fontSize: 11 }}>
                          {selectedPage.pageUrl}
                        </Typography.Text>
                      </Space>
                      <Space size={16}>
                        <Typography.Text type="secondary" style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                          Viewport: min 1200×800
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                          Zoom: 80%
                        </Typography.Text>
                        <Tag color={selectedPage.simulateAuthError ? 'error' : 'success'} style={{ margin: 0 }}>
                          {selectedPage.simulateAuthError
                            ? 'Login / Fetch Blocked'
                            : 'Desktop Session OK'}
                        </Tag>
                      </Space>
                    </div>

                    {selectedPage.simulateAuthError ? (
                      <Flex
                        vertical
                        align="center"
                        justify="center"
                        style={{ flex: 1, minHeight: 800, padding: 40, textAlign: 'center' }}
                      >
                        <WarningFilled style={{ fontSize: 40, color: '#dc2626' }} />
                        <Typography.Title level={5} style={{ marginTop: 12 }}>
                          Authentication or Selector Prompt Detected
                        </Typography.Title>
                        <Typography.Text type="secondary" style={{ maxWidth: 420, fontSize: 12 }}>
                          {selectedPage.pageUrl} failed to yield expected DOM nodes. Sign in inside the live NW.js desktop frame or click Resolve Login Issue &amp; Clear Error above.
                        </Typography.Text>
                      </Flex>
                    ) : (
                      <iframe
                        data-testid="desktop-webview-iframe"
                        title={`Desktop WebView Preview for ${selectedPage.domain}`}
                        sandbox=""
                        srcDoc={`<!doctype html><html><head><style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a;background:#fff;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #e2e8f0;padding:10px 12px;text-align:left;font-size:13px}th{background:#f8fafc;color:#475569}.app-nav{display:flex;justify-content:space-between;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:16px}.pinned-instruments,.user-nav{display:flex;gap:16px;align-items:center}.fallback-box{border:1px solid #e2e8f0;border-radius:8px;padding:24px;background:#f8fafc}</style></head><body>${
                          webviewDomDraft.trim()
                            ? webviewDomDraft
                            : `<div class="fallback-box"><h2>Desktop Page Preview: ${selectedPage.pageUrl}</h2><p>Domain: ${selectedPage.domain} · Active Scrapers: ${selectedPage.scrapers.length}</p><p>Paste rendered DOM HTML below or load this page inside NW.js to capture live DOM nodes.</p></div>`
                        }</body></html>`}
                        style={{
                          width: '100%',
                          minHeight: '800px',
                          height: '800px',
                          border: 0,
                          display: 'block',
                          backgroundColor: '#ffffff',
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <Typography.Text
                strong
                style={{ display: 'block', marginBottom: 6, fontSize: 12 }}
              >
                Rendered Page DOM HTML ({selectedPage.domain})
              </Typography.Text>
              <Input.TextArea
                id="webview-dom-editor"
                aria-label={`Rendered Page DOM HTML (${selectedPage.domain})`}
                rows={6}
                value={webviewDomDraft}
                onChange={(e) => setWebviewDomDraft(e.target.value)}
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  backgroundColor: '#020617',
                  color: '#f1f5f9',
                }}
              />
            </div>
          </Space>
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="WebView is currently hidden. Click Show WebView above to open the 1200×800 (80% zoom) desktop inspector."
          />
        )}
      </Space>
    </Card>
  ) : null;

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Flex wrap="wrap" justify="space-between" align="center" gap={12}>
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Scrapers Settings
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Insert, edit, delete, activate or deactivate page-grouped XPath/CSS scrapers and inspect the desktop WebView.
          </Typography.Text>
        </div>

        <Button
          type="primary"
          icon={<ReloadOutlined />}
          loading={testingHarvest}
          onClick={handleReharvestAndVerify}
        >
          Re-harvest &amp; Verify All
        </Button>
      </Flex>

      {settingsFeedback && (
        <Alert type="info" showIcon title={settingsFeedback} />
      )}

      <Tabs
        activeKey={subTab}
        onChange={(key) => onChangeSubTab(key as ScraperSubTab)}
        items={[
          {
            key: 'rules',
            label: 'Page Scrapers & Rules',
            children: rulesTabContent,
          },
          {
            key: 'webview',
            label: 'WebView Inspector (1200×800 · 80%)',
            children: webviewTabContent,
          },
        ]}
      />
    </Space>
  );
};
