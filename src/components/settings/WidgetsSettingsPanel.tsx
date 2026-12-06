import React, { useEffect, useRef, useState } from 'react';
import {
  Button,
  Card,
  Col,
  Flex,
  Form,
  Input,
  InputNumber,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CodeOutlined,
  DeleteOutlined,
  HolderOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { DashboardWidget, widgetRegistry } from '../../core/widgetRegistry';
import { DataLayerMap } from '../../core/dataLayer';

type WidgetSubTab = 'list' | 'editor';

interface WidgetsSettingsPanelProps {
  widgets: DashboardWidget[];
  dataMap: DataLayerMap;
}

export const WidgetsSettingsPanel: React.FC<WidgetsSettingsPanelProps> = ({
  widgets,
  dataMap,
}) => {
  const [subTab, setSubTab] = useState<WidgetSubTab>('list');
  const [draftWidget, setDraftWidget] = useState<DashboardWidget | null>(
    () => widgets[0] || null
  );
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const resizeStateRef = useRef<{
    widgetId: string;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
  } | null>(null);

  const orderedWidgets = [...widgets].sort((a, b) => a.order - b.order);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const state = resizeStateRef.current;
      if (!state) return;

      const gridWidth = gridRef.current?.clientWidth || 960;
      const nextWidth = state.startWidth + (e.clientX - state.startX);
      const ratio = nextWidth / gridWidth;
      const snappedSpan: 1 | 2 | 3 = ratio >= 0.78 ? 3 : ratio >= 0.45 ? 2 : 1;

      const nextHeight = Math.min(
        Math.max(Math.round(state.startHeight + (e.clientY - state.startY)), 110),
        640
      );

      widgetRegistry.resizeWidget(state.widgetId, {
        colSpan: snappedSpan,
        heightPx: nextHeight,
      });
    };

    const onMouseUp = () => {
      resizeStateRef.current = null;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const handleOpenWidgetEditor = (widget: DashboardWidget) => {
    setDraftWidget({ ...widget });
    setSubTab('editor');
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
    setDraftWidget(created);
    setSubTab('editor');
  };

  const handleSaveDraftWidget = () => {
    if (!draftWidget) return;
    const exists = widgets.some((w) => w.id === draftWidget.id);
    const next = exists
      ? widgets.map((w) => (w.id === draftWidget.id ? draftWidget : w))
      : [...widgets, draftWidget];
    widgetRegistry.updateWidgets(next);
    setSubTab('list');
  };

  const handleDeleteWidget = (id: string) => {
    const remaining = widgets.filter((w) => w.id !== id);
    widgetRegistry.updateWidgets(remaining);
    if (draftWidget?.id === id) {
      setDraftWidget(remaining[0] || null);
    }
  };

  const startCardResize = (e: React.MouseEvent, widget: DashboardWidget) => {
    e.preventDefault();
    e.stopPropagation();
    const cardEl = (e.currentTarget as HTMLElement).closest('.ant-card') as HTMLElement | null;
    resizeStateRef.current = {
      widgetId: widget.id,
      startX: e.clientX,
      startY: e.clientY,
      startWidth: cardEl?.offsetWidth || 320,
      startHeight: widget.heightPx || cardEl?.offsetHeight || 170,
    };
  };

  const listContent = (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Drag and drop cards (or use move arrows) to arrange Dashboard order, and resize width (1/3, 2/3, Full) or height directly below.
      </Typography.Text>

      <div ref={gridRef}>
        <Row gutter={[12, 12]}>
          {orderedWidgets.map((widget, idx) => {
            const lgSpan = widget.colSpan === 3 ? 24 : widget.colSpan === 2 ? 16 : 8;
            const isDragging = draggedWidgetId === widget.id;
            const isDragOver = dragOverWidgetId === widget.id && draggedWidgetId !== widget.id;

            return (
              <Col key={widget.id} xs={24} lg={lgSpan}>
                <div
                  draggable
                  data-testid={`settings-widget-card-${widget.id}`}
                  data-widget-order={widget.order}
                  onDragStart={(e) => {
                    setDraggedWidgetId(widget.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', widget.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverWidgetId !== widget.id) {
                      setDragOverWidgetId(widget.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverWidgetId === widget.id) {
                      setDragOverWidgetId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const sourceId = draggedWidgetId || e.dataTransfer.getData('text/plain');
                    if (sourceId && sourceId !== widget.id) {
                      widgetRegistry.reorderWidgets(sourceId, widget.id);
                    }
                    setDraggedWidgetId(null);
                    setDragOverWidgetId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedWidgetId(null);
                    setDragOverWidgetId(null);
                  }}
                  style={{ height: '100%' }}
                >
                  <Card
                    size="small"
                    style={{
                      position: 'relative',
                      height: '100%',
                      minHeight: widget.heightPx || undefined,
                      opacity: isDragging ? 0.55 : 1,
                      border: isDragOver ? '2px dashed #0f172a' : undefined,
                      transition: 'border-color 0.15s ease',
                    }}
                    styles={{
                      body: {
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        height: '100%',
                        paddingBottom: 18,
                      },
                    }}
                  >
                    <div>
                      <Flex justify="space-between" align="flex-start" gap={8}>
                        <Flex align="flex-start" gap={8} style={{ minWidth: 0 }}>
                          <Tooltip title="Drag to reorder widget">
                            <span
                              data-testid={`drag-handle-${widget.id}`}
                              style={{
                                cursor: 'grab',
                                color: '#64748b',
                                paddingTop: 2,
                                display: 'inline-flex',
                              }}
                            >
                              <HolderOutlined />
                            </span>
                          </Tooltip>
                          <div style={{ minWidth: 0 }}>
                            <Space size={6} wrap>
                              <Tag style={{ margin: 0, fontFamily: 'var(--font-mono)' }}>
                                #{idx + 1}
                              </Tag>
                              <Typography.Title level={5} style={{ margin: 0, fontSize: 14 }}>
                                {widget.title}
                              </Typography.Title>
                            </Space>
                            <Typography.Paragraph
                              type="secondary"
                              style={{ margin: '4px 0 0', fontSize: 12 }}
                            >
                              {widget.description}
                            </Typography.Paragraph>
                          </div>
                        </Flex>

                        <Space size={4} style={{ flexShrink: 0 }}>
                          <Tooltip title="Move earlier">
                            <Button
                              size="small"
                              type="text"
                              disabled={idx === 0}
                              icon={<ArrowUpOutlined />}
                              aria-label={`Move ${widget.title} up`}
                              onClick={() => widgetRegistry.moveWidget(widget.id, 'up')}
                            />
                          </Tooltip>
                          <Tooltip title="Move later">
                            <Button
                              size="small"
                              type="text"
                              disabled={idx === orderedWidgets.length - 1}
                              icon={<ArrowDownOutlined />}
                              aria-label={`Move ${widget.title} down`}
                              onClick={() => widgetRegistry.moveWidget(widget.id, 'down')}
                            />
                          </Tooltip>
                          <Switch
                            size="small"
                            checked={widget.enabled}
                            checkedChildren="On"
                            unCheckedChildren="Off"
                            aria-label={`Toggle ${widget.title}`}
                            onChange={() => widgetRegistry.toggleWidget(widget.id)}
                          />
                        </Space>
                      </Flex>

                      <Flex
                        wrap="wrap"
                        align="center"
                        gap={10}
                        className="mt-3 rounded-md bg-slate-50 px-2.5 py-2"
                      >
                        <Space size={6}>
                          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                            Width:
                          </Typography.Text>
                          <Segmented
                            size="small"
                            aria-label={`Resize width for ${widget.title}`}
                            value={widget.colSpan}
                            options={[
                              { label: '1/3', value: 1 },
                              { label: '2/3', value: 2 },
                              { label: 'Full', value: 3 },
                            ]}
                            onChange={(val) =>
                              widgetRegistry.resizeWidget(widget.id, {
                                colSpan: val as 1 | 2 | 3,
                              })
                            }
                          />
                        </Space>

                        <Space size={6}>
                          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                            Height (px):
                          </Typography.Text>
                          <InputNumber
                            size="small"
                            min={100}
                            max={640}
                            step={20}
                            placeholder="Auto"
                            aria-label={`Resize height for ${widget.title}`}
                            value={widget.heightPx ?? null}
                            onChange={(val) =>
                              widgetRegistry.resizeWidget(widget.id, {
                                heightPx: val === null ? null : Number(val),
                              })
                            }
                            style={{ width: 78, fontFamily: 'var(--font-mono)' }}
                          />
                          {typeof widget.heightPx === 'number' && (
                            <Button
                              size="small"
                              type="text"
                              onClick={() =>
                                widgetRegistry.resizeWidget(widget.id, { heightPx: null })
                              }
                            >
                              Auto
                            </Button>
                          )}
                        </Space>
                      </Flex>
                    </div>

                    <Flex
                      justify="space-between"
                      align="center"
                      className="mt-3 border-t border-slate-100 pt-2.5"
                    >
                      <Typography.Text
                        type="secondary"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
                      >
                        Span {widget.colSpan}/3 · {widget.heightPx ? `${widget.heightPx}px` : 'Auto height'}
                      </Typography.Text>
                      <Space size="small">
                        <Button
                          size="small"
                          type="link"
                          icon={<CodeOutlined />}
                          onClick={() => handleOpenWidgetEditor(widget)}
                        >
                          Edit Template
                        </Button>
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          aria-label={`Delete ${widget.title}`}
                          onClick={() => handleDeleteWidget(widget.id)}
                        />
                      </Space>
                    </Flex>

                    <Tooltip title="Drag to resize width & height">
                      <div
                        role="separator"
                        aria-label={`Drag resize handle for ${widget.title}`}
                        data-testid={`resize-handle-${widget.id}`}
                        onMouseDown={(e) => startCardResize(e, widget)}
                        style={{
                          position: 'absolute',
                          right: 4,
                          bottom: 4,
                          width: 14,
                          height: 14,
                          cursor: 'nwse-resize',
                          borderRight: '2px solid #94a3b8',
                          borderBottom: '2px solid #94a3b8',
                          borderBottomRightRadius: 2,
                        }}
                      />
                    </Tooltip>
                  </Card>
                </div>
              </Col>
            );
          })}
        </Row>
      </div>
    </Space>
  );

  const editorContent = draftWidget ? (
    <Card size="small">
      <Form layout="vertical" onFinish={handleSaveDraftWidget}>
        <Flex
          wrap="wrap"
          justify="space-between"
          align="center"
          gap={12}
          className="mb-4 border-b border-slate-200 pb-3"
        >
          <Space wrap>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Widget:
            </Typography.Text>
            <Select
              id="select-edit-widget"
              aria-label="Select widget to edit"
              value={draftWidget.id}
              onChange={(val) => {
                const found = widgets.find((w) => w.id === val);
                if (found) setDraftWidget({ ...found });
              }}
              style={{ minWidth: 220 }}
              options={[
                ...orderedWidgets.map((w) => ({ value: w.id, label: w.title })),
                ...(!widgets.some((w) => w.id === draftWidget.id)
                  ? [{ value: draftWidget.id, label: `${draftWidget.title} (New)` }]
                  : []),
              ]}
            />
          </Space>

          <Space>
            <Button onClick={() => setSubTab('list')}>Cancel</Button>
            <Button type="primary" htmlType="submit">
              Save Widget Template
            </Button>
          </Space>
        </Flex>

        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          Data Layer labels:{' '}
          <Typography.Text code style={{ fontSize: 11 }}>
            {Object.keys(dataMap)
              .slice(0, 10)
              .map((k) => `{${k}}`)
              .join(', ')}
          </Typography.Text>
        </Typography.Paragraph>

        <Row gutter={16}>
          <Col xs={24} md={8}>
            <Form.Item label="Widget Title">
              <Input
                id="edit-widget-title"
                value={draftWidget.title}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, title: e.target.value })
                }
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item label="Description">
              <Input
                id="edit-widget-desc"
                value={draftWidget.description}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, description: e.target.value })
                }
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item label="Grid Width">
              <Select
                id="edit-widget-span"
                value={draftWidget.colSpan}
                onChange={(val) =>
                  setDraftWidget({
                    ...draftWidget,
                    colSpan: val as 1 | 2 | 3,
                  })
                }
                options={[
                  { value: 1, label: '1 Column (1/3)' },
                  { value: 2, label: '2 Columns (2/3)' },
                  { value: 3, label: 'Full Width (3/3)' },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item label="HTML Template (supports inline <script> and <css>/<style> blocks)">
          <Input.TextArea
            id="edit-widget-template"
            rows={7}
            value={draftWidget.template}
            onChange={(e) =>
              setDraftWidget({ ...draftWidget, template: e.target.value })
            }
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              backgroundColor: '#020617',
              color: '#f1f5f9',
            }}
          />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item label="Additional CSS" style={{ marginBottom: 0 }}>
              <Input.TextArea
                id="edit-widget-css"
                rows={5}
                value={draftWidget.css}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, css: e.target.value })
                }
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  backgroundColor: '#020617',
                  color: '#f1f5f9',
                }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Additional Script (JS)" style={{ marginBottom: 0 }}>
              <Input.TextArea
                id="edit-widget-script"
                rows={5}
                value={draftWidget.script}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, script: e.target.value })
                }
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  backgroundColor: '#020617',
                  color: '#f1f5f9',
                }}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Card>
  ) : null;

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Flex wrap="wrap" justify="space-between" align="center" gap={12}>
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Widget Settings
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Drag and drop to reorder widgets, resize width or height, toggle visibility, and edit widget templates.
          </Typography.Text>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={handleCreateCustomWidget}
        >
          Add Custom Widget
        </Button>
      </Flex>

      <Tabs
        activeKey={subTab}
        onChange={(key) => {
          if (key === 'editor' && !draftWidget && orderedWidgets[0]) {
            setDraftWidget({ ...orderedWidgets[0] });
          }
          setSubTab(key as WidgetSubTab);
        }}
        items={[
          {
            key: 'list',
            label: `All Widgets (${widgets.length})`,
            children: listContent,
          },
          {
            key: 'editor',
            label: 'Template Editor',
            children: editorContent,
          },
        ]}
      />
    </Space>
  );
};
