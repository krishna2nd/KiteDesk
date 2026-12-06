import React, { useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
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

  const handleSaveDraftWidget = (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            Widget Settings
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Toggle dashboard widgets on or off and customize each widget&apos;s HTML template, CSS, and script.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateCustomWidget}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Custom Widget</span>
        </button>
      </div>

      {/* Horizontal Sub-section Tabs */}
      <div
        role="tablist"
        aria-label="Widget sub-sections"
        className="flex items-center gap-6 overflow-x-auto border-b border-slate-200"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'list'}
          onClick={() => setSubTab('list')}
          className={`relative cursor-pointer whitespace-nowrap pb-2.5 text-xs font-semibold ${
            subTab === 'list' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          All Widgets ({widgets.length})
          {subTab === 'list' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'editor'}
          onClick={() => {
            if (!draftWidget && widgets[0]) setDraftWidget({ ...widgets[0] });
            setSubTab('editor');
          }}
          className={`relative cursor-pointer whitespace-nowrap pb-2.5 text-xs font-semibold ${
            subTab === 'editor' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Template Editor
          {subTab === 'editor' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
            />
          )}
        </button>
      </div>

      {subTab === 'list' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {widgets.map((widget) => (
            <div
              key={widget.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{widget.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{widget.description}</p>
                </div>
                <button
                  type="button"
                  aria-pressed={widget.enabled}
                  aria-label={`Toggle ${widget.title}`}
                  onClick={() => widgetRegistry.toggleWidget(widget.id)}
                  className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    widget.enabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  {widget.enabled ? 'On' : 'Off'}
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-mono text-slate-500">Span {widget.colSpan}/3</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenWidgetEditor(widget)}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Template</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${widget.title}`}
                    onClick={() => handleDeleteWidget(widget.id)}
                    className="cursor-pointer text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'editor' && draftWidget && (
        <form
          onSubmit={handleSaveDraftWidget}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="select-edit-widget" className="text-xs font-medium text-slate-600">
                Widget:
              </label>
              <select
                id="select-edit-widget"
                value={draftWidget.id}
                onChange={(e) => {
                  const found = widgets.find((w) => w.id === e.target.value);
                  if (found) setDraftWidget({ ...found });
                }}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                {widgets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                  </option>
                ))}
                {!widgets.some((w) => w.id === draftWidget.id) && (
                  <option value={draftWidget.id}>{draftWidget.title} (New)</option>
                )}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSubTab('list')}
                className="cursor-pointer rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Widget Template
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-500">
            Data Layer labels:{' '}
            <span className="font-mono">
              {Object.keys(dataMap)
                .slice(0, 10)
                .map((k) => `{${k}}`)
                .join(', ')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label
                htmlFor="edit-widget-title"
                className="block text-xs font-medium text-slate-700"
              >
                Widget Title
              </label>
              <input
                id="edit-widget-title"
                type="text"
                value={draftWidget.title}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, title: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="edit-widget-desc"
                className="block text-xs font-medium text-slate-700"
              >
                Description
              </label>
              <input
                id="edit-widget-desc"
                type="text"
                value={draftWidget.description}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, description: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="edit-widget-span"
                className="block text-xs font-medium text-slate-700"
              >
                Grid Width
              </label>
              <select
                id="edit-widget-span"
                value={draftWidget.colSpan}
                onChange={(e) =>
                  setDraftWidget({
                    ...draftWidget,
                    colSpan: Number(e.target.value) as 1 | 2 | 3,
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
              >
                <option value={1}>1 Column (1/3)</option>
                <option value={2}>2 Columns (2/3)</option>
                <option value={3}>Full Width (3/3)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-widget-template"
              className="block text-xs font-medium text-slate-700"
            >
              HTML Template (supports inline &lt;script&gt; and &lt;css&gt;/&lt;style&gt; blocks)
            </label>
            <textarea
              id="edit-widget-template"
              rows={7}
              value={draftWidget.template}
              onChange={(e) =>
                setDraftWidget({ ...draftWidget, template: e.target.value })
              }
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="edit-widget-css"
                className="block text-xs font-medium text-slate-700"
              >
                Additional CSS
              </label>
              <textarea
                id="edit-widget-css"
                rows={5}
                value={draftWidget.css}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, css: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="edit-widget-script"
                className="block text-xs font-medium text-slate-700"
              >
                Additional Script (JS)
              </label>
              <textarea
                id="edit-widget-script"
                rows={5}
                value={draftWidget.script}
                onChange={(e) =>
                  setDraftWidget({ ...draftWidget, script: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100"
              />
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
