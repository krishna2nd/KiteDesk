import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Col, Space, Tooltip, Typography } from 'antd';
import { CloseOutlined, FullscreenOutlined } from '@ant-design/icons';
import { DashboardWidget } from '../core/widgetRegistry';
import { DataLayerMap } from '../core/dataLayer';
import { compileWidgetDocument } from '../core/renderEngine';

interface WidgetRendererProps {
  widget: DashboardWidget;
  dataMap: DataLayerMap;
  onFullWindow: (widget: DashboardWidget) => void;
  onCloseWidget: (id: string) => void;
}

export const WidgetRenderer: React.FC<WidgetRendererProps> = ({
  widget,
  dataMap,
  onFullWindow,
  onCloseWidget,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [frameHeight, setFrameHeight] = useState<number>(widget.colSpan === 3 ? 175 : 112);

  const compiled = useMemo(
    () => compileWidgetDocument(widget, dataMap),
    [widget, dataMap]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        iframeRef.current &&
        event.source === iframeRef.current.contentWindow &&
        event.data &&
        event.data.type === 'kitedesk-widget-height' &&
        event.data.id === widget.id &&
        typeof event.data.height === 'number' &&
        event.data.height > 20
      ) {
        setFrameHeight(Math.min(Math.max(event.data.height, 88), 520));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [widget.id]);

  const lgSpan = widget.colSpan === 3 ? 24 : widget.colSpan === 2 ? 16 : 8;
  const resolvedHeight =
    typeof widget.heightPx === 'number' && widget.heightPx > 0 ? widget.heightPx : frameHeight;

  return (
    <Col xs={24} lg={lgSpan}>
      <Card
        size="small"
        data-testid={`widget-card-${widget.id}`}
        title={
          <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 600 }}>
            {widget.title}
          </Typography.Text>
        }
        extra={
          <Space size={2}>
            <Tooltip title="Full window view">
              <Button
                size="small"
                type="text"
                icon={<FullscreenOutlined />}
                aria-label={`Full window view for ${widget.title}`}
                data-testid={`widget-fullwindow-${widget.id}`}
                onClick={() => onFullWindow(widget)}
              />
            </Tooltip>
            <Tooltip title="Close and deactivate widget">
              <Button
                size="small"
                type="text"
                icon={<CloseOutlined />}
                aria-label={`Close ${widget.title}`}
                data-testid={`widget-close-${widget.id}`}
                onClick={() => onCloseWidget(widget.id)}
              />
            </Tooltip>
          </Space>
        }
        styles={{
          header: { minHeight: 36, padding: '0 12px' },
          body: { padding: 0, overflow: 'hidden' },
        }}
      >
        <iframe
          ref={iframeRef}
          title={widget.title}
          sandbox="allow-scripts"
          srcDoc={compiled.srcDoc}
          style={{ height: `${resolvedHeight}px`, display: 'block', width: '100%', border: 0 }}
        />
      </Card>
    </Col>
  );
};
