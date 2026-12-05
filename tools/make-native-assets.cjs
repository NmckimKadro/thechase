// Draws the Android and iOS app icons and splash screens from the same art as
// the web icons, into the Capacitor projects. Run after changing the art:
//   node tools/make-native-assets.cjs   (uses the installed Playwright)
const { chromium } = require('playwright');
const path = require('path');

const { page, font, root } = require('./icon-art.cjs');

const RES = path.join(root, 'android/app/src/main/res');
const IOS = path.join(root, 'ios/App/App/Assets.xcassets');

// Android launcher icons: legacy square, round, and the adaptive foreground
// (108 dp, of which the launcher shows about the middle 72).
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
// Splash sizes Capacitor's template uses, by density.
const SPLASH = {
  mdpi: [480, 320],
  hdpi: [800, 480],
  xhdpi: [1280, 720],
  xxhdpi: [1600, 960],
  xxxhdpi: [1920, 1280],
};

/** The splash: the game's dark background, a checkered flag and the name. */
const splash = (w, h) => `<!doctype html><html><head><style>
@font-face{font-family:J;src:url(data:font/woff2;base64,${font}) format('woff2')}
html,body{margin:0;background:#141619}</style></head><body>
<canvas id="c" width="${w}" height="${h}"></canvas>
<script>
document.fonts.load('10px J').then(() => {
  const c = document.getElementById('c'), x = c.getContext('2d');
  const W = ${w}, H = ${h};
  x.fillStyle = '#141619'; x.fillRect(0, 0, W, H);
  // Sized from the short side, so it sits in the middle of any screen shape.
  const u = Math.min(W, H) / 100;
  const flag = 10 * u, cell = flag / 4;
  const textSize = 13 * u;
  x.font = textSize + 'px J';
  const label = 'The Chase';
  const tw = x.measureText(label).width;
  const gap = 4 * u;
  const total = flag + gap + tw;
  const fx = (W - total) / 2, fy = H / 2 - flag / 2;
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) {
      x.fillStyle = (r + k) % 2 ? '#0c0e10' : '#f1f0ea';
      x.fillRect(fx + k * cell, fy + r * cell, cell, cell);
    }
  x.fillStyle = '#ffd23f';
  x.textBaseline = 'middle';
  x.fillText(label, fx + flag + gap, H / 2 + textSize * 0.06);
  document.title = 'ready';
});
</script></body></html>`;

/** The icon art clipped to a circle, for Android's round launcher icon. */
const round = (size) =>
  page(size, 0)
    .replace('html,body{margin:0;background:#141619}', 'html,body{margin:0;background:transparent}')
    .replace(
    "const c = document.getElementById('c'), x = c.getContext('2d'), S = " + size + ';',
    "const c = document.getElementById('c'), x = c.getContext('2d'), S = " +
      size +
      '; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); x.clip();',
  );

async function shoot(p, html, w, h, file) {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(html);
  await p.waitForFunction(() => document.title === 'ready');
  await p.locator('#c').screenshot({ path: file, omitBackground: true });
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [d, k] of Object.entries(DENSITIES)) {
    const dir = path.join(RES, `mipmap-${d}`);
    const s = Math.round(48 * k);
    await shoot(p, page(s, 0), s, s, path.join(dir, 'ic_launcher.png'));
    await shoot(p, round(s), s, s, path.join(dir, 'ic_launcher_round.png'));
    // Adaptive foreground: full-bleed art, the car kept inside the middle 61%.
    const f = Math.round(108 * k);
    await shoot(p, page(f, 0.2), f, f, path.join(dir, 'ic_launcher_foreground.png'));
  }
  for (const [d, [w, h]] of Object.entries(SPLASH)) {
    await shoot(p, splash(w, h), w, h, path.join(RES, `drawable-land-${d}`, 'splash.png'));
    await shoot(p, splash(h, w), h, w, path.join(RES, `drawable-port-${d}`, 'splash.png'));
  }
  await shoot(p, splash(480, 320), 480, 320, path.join(RES, 'drawable', 'splash.png'));
  await shoot(
    p,
    page(1024, 0),
    1024,
    1024,
    path.join(IOS, 'AppIcon.appiconset', 'AppIcon-512@2x.png'),
  );
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await shoot(p, splash(2732, 2732), 2732, 2732, path.join(IOS, 'Splash.imageset', name));
  }
  await b.close();
  console.log('Android and iOS icons and splash screens written');
})();
