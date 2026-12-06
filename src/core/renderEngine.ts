import { DashboardWidget } from './widgetRegistry';
import { DataLayerMap } from './dataLayer';

export interface CompiledWidgetOutput {
  html: string;
  css: string;
  script: string;
  srcDoc: string;
  usedLabels: string[];
}

/**
 * Extracts inline <script>...</script> and <css>...</css>|<css>...</style>|<style>...</style>
 * blocks from a widget template string, returning the remaining HTML body + extracted assets.
 */
export function extractTemplateParts(rawTemplate: string): {
  htmlBody: string;
  inlineCss: string;
  inlineScript: string;
} {
  let working = rawTemplate;
  const cssBlocks: string[] = [];
  const scriptBlocks: string[] = [];

  working = working.replace(
    /<(?:css|style)(?:\s[^>]*)?>([\s\S]*?)<\/(?:css|style)>/gi,
    (_full, inner: string) => {
      if (inner.trim()) cssBlocks.push(inner.trim());
      return '';
    }
  );

  working = working.replace(
    /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi,
    (_full, inner: string) => {
      if (inner.trim()) scriptBlocks.push(inner.trim());
      return '';
    }
  );

  return {
    htmlBody: working.trim(),
    inlineCss: cssBlocks.join('\n'),
    inlineScript: scriptBlocks.join('\n'),
  };
}

export function formatDataLabelValue(value: unknown): string {
  if (value === null || value === undefined) return '--';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Replaces {DATA_LABEL} placeholders in text using values from the Data Layer.
 */
export function bindDataLabels(source: string, dataMap: DataLayerMap): {
  output: string;
  usedLabels: string[];
} {
  const usedLabels = new Set<string>();
  const output = source.replace(/\{([A-Z0-9_]+)\}/g, (_match, key: string) => {
    usedLabels.add(key);
    return key in dataMap ? formatDataLabelValue(dataMap[key]) : '--';
  });
  return {
    output,
    usedLabels: Array.from(usedLabels),
  };
}

/**
 * Render Engine: combines HTML template, CSS (<css>/<style> + widget.css), scripts,
 * and live Data Layer values into an isolated executable HTML document for the widget.
 */
export function compileWidgetDocument(
  widget: DashboardWidget,
  dataMap: DataLayerMap
): CompiledWidgetOutput {
  const { htmlBody, inlineCss, inlineScript } = extractTemplateParts(widget.template);

  const combinedCssRaw = [inlineCss, widget.css].filter(Boolean).join('\n');
  const combinedScriptRaw = [inlineScript, widget.script].filter(Boolean).join('\n');

  const boundHtml = bindDataLabels(htmlBody, dataMap);
  const boundCss = bindDataLabels(combinedCssRaw, dataMap);
  const boundScript = bindDataLabels(combinedScriptRaw, dataMap);

  const allLabels = Array.from(
    new Set([...boundHtml.usedLabels, ...boundCss.usedLabels, ...boundScript.usedLabels])
  );

  const srcDoc = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { background: #ffffff; color: #0f172a; overflow: hidden; }
      ${boundCss.output}
    </style>
  </head>
  <body>
    ${boundHtml.output}
    <script>
      (function () {
        try {
          ${boundScript.output}
        } catch (err) {
          console.error('Widget script error:', err);
        }
        function notifyHeight() {
          var contentHeight = 0;
          for (var i = 0; i < document.body.children.length; i++) {
            var el = document.body.children[i];
            if (el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE') {
              var rect = el.getBoundingClientRect();
              contentHeight = Math.max(contentHeight, Math.ceil(rect.bottom));
            }
          }
          var h = contentHeight || document.body.scrollHeight;
          window.parent.postMessage({ type: 'kitedesk-widget-height', id: ${JSON.stringify(widget.id)}, height: h }, '*');
        }
        notifyHeight();
        if (typeof ResizeObserver !== 'undefined') {
          new ResizeObserver(notifyHeight).observe(document.body);
        }
      })();
    </script>
  </body>
</html>`;

  return {
    html: boundHtml.output,
    css: boundCss.output,
    script: boundScript.output,
    srcDoc,
    usedLabels: allLabels,
  };
}
