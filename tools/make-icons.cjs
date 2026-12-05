// Draws the app icons with the same flat shapes as the game, then saves PNGs
// to public/icons. Run: node tools/make-icons.cjs (uses the installed Playwright).
const { chromium } = require('playwright');
const path = require('path');

const { page, root } = require('./icon-art.cjs');

// pad: fraction of the icon kept clear around the art (maskable icons need ~10%+).
const ICONS = [
  { name: 'icon-192.png', size: 192, pad: 0 },
  { name: 'icon-512.png', size: 512, pad: 0 },
  { name: 'icon-maskable-512.png', size: 512, pad: 0.12 },
  { name: 'apple-touch-icon.png', size: 180, pad: 0 },
  { name: 'favicon-32.png', size: 32, pad: 0 },
];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const icon of ICONS) {
    await p.setViewportSize({ width: icon.size, height: icon.size });
    await p.setContent(page(icon.size, icon.pad));
    await p.waitForFunction(() => document.title === 'ready');
    await p.locator('#c').screenshot({ path: path.join(root, 'public/icons', icon.name) });
  }
  await b.close();
  console.log('icons written to public/icons');
})();
