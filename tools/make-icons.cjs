// Draws the app icons with the same flat shapes as the game, then saves PNGs
// to public/icons. Run: node tools/make-icons.cjs (uses the installed Playwright).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const font = fs.readFileSync(
  path.join(root, 'node_modules/@fontsource/jersey-10/files/jersey-10-latin-400-normal.woff2'),
).toString('base64');

// pad: fraction of the icon kept clear around the art (maskable icons need ~10%+).
const ICONS = [
  { name: 'icon-192.png', size: 192, pad: 0 },
  { name: 'icon-512.png', size: 512, pad: 0 },
  { name: 'icon-maskable-512.png', size: 512, pad: 0.12 },
  { name: 'apple-touch-icon.png', size: 180, pad: 0 },
  { name: 'favicon-32.png', size: 32, pad: 0 },
];

const page = (size, pad) => `<!doctype html><html><head><style>
@font-face{font-family:J;src:url(data:font/woff2;base64,${font}) format('woff2')}
html,body{margin:0;background:#141619}</style></head><body>
<canvas id="c" width="${size}" height="${size}"></canvas>
<script>
document.fonts.load('10px J').then(() => {
  const c = document.getElementById('c'), x = c.getContext('2d'), S = ${size};
  // Background bands: night sky, dusk glow, stands, asphalt.
  x.fillStyle = '#141c36'; x.fillRect(0, 0, S, S);
  x.fillStyle = '#3b3d70'; x.fillRect(0, S * 0.30, S, S * 0.10);
  x.fillStyle = '#f08a5d'; x.fillRect(0, S * 0.40, S, S * 0.04);
  x.fillStyle = '#30334a'; x.fillRect(0, S * 0.44, S, S * 0.06);
  x.fillStyle = '#3a3d43'; x.fillRect(0, S * 0.50, S, S * 0.50);
  // Yellow apron line and white lane line converging.
  x.fillStyle = '#f2c230';
  x.beginPath(); x.moveTo(S*0.02,S); x.lineTo(S*0.10,S); x.lineTo(S*0.42,S*0.5); x.lineTo(S*0.40,S*0.5); x.fill();
  x.fillStyle = 'rgba(255,255,255,.45)';
  x.beginPath(); x.moveTo(S*0.90,S); x.lineTo(S*0.96,S); x.lineTo(S*0.60,S*0.5); x.lineTo(S*0.59,S*0.5); x.fill();
  // The #88 from behind, scaled into the padded area.
  const k = 1 - 2 * ${pad}, ox = S * ${pad}, oy = S * ${pad};
  const r = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(ox + a * S * k, oy + b * S * k, w * S * k, h * S * k); };
  r(0.17, 0.89, 0.66, 0.05, 'rgba(0,0,0,.35)');       // shadow
  r(0.24, 0.47, 0.52, 0.17, '#141618');               // roof glass
  r(0.30, 0.42, 0.40, 0.07, '#e8332a');               // roof
  r(0.17, 0.62, 0.66, 0.08, '#f26b63');               // deck
  r(0.17, 0.70, 0.66, 0.18, '#e8332a');               // bumper face
  r(0.15, 0.68, 0.70, 0.02, '#111');                  // spoiler
  r(0.22, 0.74, 0.13, 0.04, '#ff3b30');               // tail lights
  r(0.65, 0.74, 0.13, 0.04, '#ff3b30');
  r(0.28, 0.82, 0.44, 0.03, '#202327');               // diffuser
  r(0.17, 0.86, 0.10, 0.05, '#141618');               // tires
  r(0.73, 0.86, 0.10, 0.05, '#141618');
  if (S >= 64) {
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = Math.round(0.12 * S * k) + 'px J';
    x.fillText('88', ox + 0.5 * S * k, oy + 0.455 * S * k);
  }
  document.title = 'ready';
});
</script></body></html>`;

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
