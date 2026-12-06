import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { KiteSqliteStore, readSqliteForExternalApp, ScraperDataInput } from './src/lib/sqliteDb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ALLOWED_CONFIG_KEYS = new Set(['page_scrapers', 'dashboard_widgets', 'app_settings']);

function isValidScraperDataInput(item: unknown): item is ScraperDataInput {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.scraperId === 'string' &&
    obj.scraperId.trim().length > 0 &&
    typeof obj.labelKey === 'string' &&
    obj.labelKey.trim().length > 0 &&
    typeof obj.pageUrl === 'string' &&
    typeof obj.domain === 'string' &&
    'value' in obj
  );
}

async function startServer() {
  const app = express();
  const dbStore = new KiteSqliteStore(process.env.KITEDESK_DB_PATH);

  app.use(express.json({ limit: '2mb' }));

  // Local SQLite bootstrap: loads persisted configuration + last 1-to-1 scraper_data
  app.get('/api/sqlite/bootstrap', (_req, res) => {
    try {
      const pageScrapers = dbStore.getConfig('page_scrapers');
      const dashboardWidgets = dbStore.getConfig('dashboard_widgets');
      const appSettings = dbStore.getConfig('app_settings');
      const configEntries = dbStore.listConfigEntries();
      const scraperData = dbStore.getAllScraperData();
      const stats = dbStore.getStats();

      res.json({
        ok: true,
        stats,
        configEntries,
        config: {
          pageScrapers: pageScrapers?.value ?? null,
          dashboardWidgets: dashboardWidgets?.value ?? null,
          appSettings: appSettings?.value ?? null,
        },
        scraperData,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to read SQLite database.',
      });
    }
  });

  // Persist configuration keys inside app_config
  app.put('/api/sqlite/config', (req, res) => {
    try {
      const { key, value } = req.body as { key?: unknown; value?: unknown };
      if (typeof key !== 'string' || !ALLOWED_CONFIG_KEYS.has(key)) {
        res.status(400).json({ ok: false, error: 'Invalid configuration key.' });
        return;
      }
      if (value === undefined) {
        res.status(400).json({ ok: false, error: 'Missing configuration value.' });
        return;
      }

      const saved = dbStore.setConfig(key, value);

      // Keep 1-to-1 scraper_data clean when scrapers are removed from page_scrapers
      if (key === 'page_scrapers' && Array.isArray(value)) {
        const activeIds: string[] = [];
        for (const page of value) {
          if (page && typeof page === 'object' && Array.isArray((page as { scrapers?: unknown[] }).scrapers)) {
            for (const s of (page as { scrapers: Array<{ id?: unknown }> }).scrapers) {
              if (s && typeof s.id === 'string' && s.id.trim()) {
                activeIds.push(s.id);
              }
            }
          }
        }
        dbStore.pruneScraperData(activeIds);
      }

      res.json({
        ok: true,
        updatedAt: saved.updatedAt,
        configEntries: dbStore.listConfigEntries(),
        scraperData: dbStore.getAllScraperData(),
        stats: dbStore.getStats(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save configuration to SQLite.',
      });
    }
  });

  // Store 1-to-1 harvested data per scraperId with timestamp and arbitrary JSON type
  app.put('/api/sqlite/data', (req, res) => {
    try {
      const { items } = req.body as { items?: unknown };
      if (!Array.isArray(items)) {
        res.status(400).json({ ok: false, error: 'Expected items array.' });
        return;
      }
      const validItems = items.filter(isValidScraperDataInput);
      if (validItems.length !== items.length) {
        res.status(400).json({ ok: false, error: 'One or more scraper data entries are invalid.' });
        return;
      }

      dbStore.upsertScraperDataBatch(validItems);
      res.json({
        ok: true,
        scraperData: dbStore.getAllScraperData(),
        stats: dbStore.getStats(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to store scraper data in SQLite.',
      });
    }
  });

  // External app read-only check: opens data/kitedesk.sqlite via a separate read-only handle
  app.get('/api/sqlite/external-read', (_req, res) => {
    try {
      dbStore.checkpoint();
      const snapshot = readSqliteForExternalApp(process.env.KITEDESK_DB_PATH);
      res.json({ ok: true, ...snapshot });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to read SQLite database in read-only mode.',
      });
    }
  });

  // Download a portable single-file checkpointed copy of kitedesk.sqlite
  app.get('/api/sqlite/download', (_req, res) => {
    try {
      dbStore.checkpoint();
      const fileBytes = fs.readFileSync(dbStore.dbPath);
      res.setHeader('Content-Type', 'application/x-sqlite3');
      res.setHeader('Content-Disposition', 'attachment; filename="kitedesk.sqlite"');
      res.send(fileBytes);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to export SQLite database.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KiteDesk server running at http://localhost:${PORT} (SQLite: ${dbStore.dbPath})`);
  });
}

startServer();
