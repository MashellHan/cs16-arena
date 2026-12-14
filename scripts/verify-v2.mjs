import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(rootDir, 'docs/screenshots');
const distDir = path.join(rootDir, 'apps/web/dist');
fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error(`Missing built web dist at ${distDir}. Run pnpm build first.`);
}

function loadPlaywright() {
  const candidates = [
    path.join(rootDir, 'node_modules/playwright/package.json'),
    '/Users/mengxionghan/.npm/_npx/86170c4cd1c5da32/node_modules/playwright/package.json',
  ];
  for (const pkgPath of candidates) {
    if (fs.existsSync(pkgPath)) {
      const req = createRequire(pkgPath);
      return req(path.dirname(pkgPath));
    }
  }
  throw new Error('Playwright not found.');
}

const { chromium } = loadPlaywright();

const chromeCandidates = [
  '/Users/mengxionghan/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const executablePath = chromeCandidates.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chromium binary found.');

const mimeMap = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const httpServer = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.join(distDir, rel);
  if (!full.startsWith(distDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(rel === 'favicon.ico' ? 204 : 404);
    res.end();
    return;
  }
  const ext = path.extname(full);
  res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
const PORT = httpServer.address().port;
console.log(`Static dist server listening on http://127.0.0.1:${PORT}/?qa=1`);

const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
});

async function snap(page, cdp, filename) {
  await page.waitForTimeout(150);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, filename), Buffer.from(data, 'base64'));
  console.log(`Captured ${filename}`);
}

async function waitForFreezeToEnd(page, maxWaitMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const phase = await page.evaluate(() => window.__cs16QA?.getSnapshot()?.phase);
    if (phase === 'LIVE') return;
    await page.waitForTimeout(250);
  }
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const cdp = await page.context().newCDPSession(page);
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto(`http://127.0.0.1:${PORT}/?qa=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const hasQA = await page.evaluate(() => Boolean(window.__cs16QA));
  if (!hasQA) throw new Error('window.__cs16QA hook not found!');

  // 1. VGUI Lobby
  await snap(page, cdp, 'web-lobby.png');

  // 2. Join CT (5v5) -> Buy Menu (with $16000 so items are unlocked & crisp) + Scoreboard + Pause
  await page.locator('#join-ct').click();
  await page.waitForTimeout(500);

  await page.evaluate(() => window.__cs16QA.grantMoney(16000));
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(250);
  await snap(page, cdp, 'web-buymenu.png');
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(150);

  await page.keyboard.down('Tab');
  await page.waitForTimeout(200);
  await snap(page, cdp, 'web-scoreboard.png');
  await page.keyboard.up('Tab');
  await page.waitForTimeout(150);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await snap(page, cdp, 'web-pause.png');
  await page.keyboard.press('Escape');

  // Wait for LIVE phase, capture CT Mid facing Mid Doors with USP & gloves
  await waitForFreezeToEnd(page, 20000);
  await page.evaluate(() => window.__cs16QA.setPlayerPose(0, 0, -24, Math.PI, 0));
  await page.waitForTimeout(600);
  await snap(page, cdp, 'web-gameplay.png');

  // 3. M4A1 viewmodel (CT Mid facing Mid Doors)
  await page.evaluate(() => {
    window.__cs16QA.giveWeapon('m4a1');
    window.__cs16QA.setPlayerPose(0, 0, -20, Math.PI, 0);
  });
  await page.waitForTimeout(700); // wait for draw animation to settle
  await snap(page, cdp, 'web-m4a1.png');

  // 4. Bot combat scene: stage T enemies directly in front of player in Mid and fire M4A1
  await page.evaluate(() => {
    window.__cs16QA.setPlayerPose(0, 0, -18, Math.PI, 0);
    window.__cs16QA.stageBotSightline();
  });
  await page.waitForTimeout(250);
  await page.mouse.down({ button: 'left' });
  await page.waitForTimeout(120);
  await snap(page, cdp, 'web-combat.png');
  await page.mouse.up({ button: 'left' });

  // 5. AWP unscoped & AWP scoped (1x zoom)
  await page.evaluate(() => {
    window.__cs16QA.giveWeapon('awp');
    window.__cs16QA.setPlayerPose(0, 0, -19, Math.PI, 0);
    window.__cs16QA.stageBotSightline();
  });
  await page.waitForTimeout(750);
  await snap(page, cdp, 'web-awp.png');

  await page.mouse.click(640, 400, { button: 'right' });
  await page.waitForTimeout(250);
  await snap(page, cdp, 'web-awp-scope.png');

  // 6. Switch to T side & hold AK-47 looking from T Ramp toward Mid Doors
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.locator('#pause-team-t').click();
  await waitForFreezeToEnd(page, 20000);
  await page.evaluate(() => {
    window.__cs16QA.giveWeapon('ak47');
    window.__cs16QA.setPlayerPose(0, 0, 26, 0, 0);
  });
  await page.waitForTimeout(750);
  await snap(page, cdp, 'web-ak47.png');

  const requiredShots = [
    'web-lobby.png',
    'web-gameplay.png',
    'web-buymenu.png',
    'web-scoreboard.png',
    'web-pause.png',
    'web-combat.png',
    'web-m4a1.png',
    'web-awp.png',
    'web-awp-scope.png',
    'web-ak47.png',
  ];
  const missing = requiredShots.filter((f) => !fs.existsSync(path.join(outDir, f)));
  console.log('Missing screenshots:', missing);
  console.log('Console errors:', consoleErrors);
  console.log('Page errors:', pageErrors);
  console.log('HTTP errors:', httpErrors);

  if (missing.length > 0 || consoleErrors.length > 0 || pageErrors.length > 0 || httpErrors.length > 0) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  httpServer.close();
}
