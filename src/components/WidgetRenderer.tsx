import React, { useEffect, useMemo, useState } from 'react';
import { DashboardWidget } from '../core/widgetRegistry';
import { DataLayerMap } from '../core/dataLayer';
import { compileWidgetDocument } from '../core/renderEngine';

interface WidgetRendererProps {
  widget: DashboardWidget;
  dataMap: DataLayerMap;
}

export const WidgetRenderer: React.FC<WidgetRendererProps> = ({ widget, dataMap }) => {
  const [frameHeight, setFrameHeight] = useState<number>(widget.colSpan === 3 ? 175 : 112);

  const compiled = useMemo(
    () => compileWidgetDocument(widget, dataMap),
    [widget, dataMap]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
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

  const spanClass =
    widget.colSpan === 3
      ? 'lg:col-span-3'
      : widget.colSpan === 2
        ? 'lg:col-span-2'
        : 'lg:col-span-1';

  return (
    <article
      className={`overflow-hidden rounded-lg border border-slate-200 bg-white ${spanClass}`}
      data-testid={`widget-card-${widget.id}`}
    >
      <iframe
        title={widget.title}
        sandbox="allow-scripts"
        srcDoc={compiled.srcDoc}
        style={{ height: `${frameHeight}px` }}
        className="block w-full border-0 bg-white"
      />
    </article>
  );
};
