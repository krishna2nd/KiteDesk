import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.resolve(__dirname, '..', 'dist');
if (!fs.existsSync(distDir)) {
  throw new Error('dist/ directory not found. Run vite build first.');
}

const nwjsManifest = {
  name: 'kitedesk-nwjs',
  version: '2.0.0',
  description:
    'Transpiled React + TypeScript + Tailwind + RxJS dashboard running inside NW.js with multi-page DOM scrapers and dynamic widget rendering.',
  main: 'index.html',
  'node-remote': 'https://*.zerodha.com/*',
  'chromium-args': '--disable-features=SameSiteByDefaultCookies --force-device-scale-factor=1',
  window: {
    title: 'KiteDesk — Custom Reactive Trading Dashboard',
    width: 1440,
    height: 900,
    min_width: 1280,
    min_height: 720,
    position: 'center',
    frame: true,
    resizable: true,
  },
  webkit: {
    plugin: false,
  },
};

fs.writeFileSync(
  path.join(distDir, 'package.json'),
  JSON.stringify(nwjsManifest, null, 2) + '\n',
  'utf8'
);

console.log('Prepared NW.js transpiled bundle at dist/package.json (launch with: nw ./dist)');
