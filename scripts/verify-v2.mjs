import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(rootDir, 'docs/screenshots');
fs.mkdirSync(outDir, { recursive: true });

// Locate playwright from npx cache or local node_modules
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
  throw new Error('Playwright not found. Install playwright or check npx cache.');
}

const { chromium } = loadPlaywright();

const chromeCandidates = [
  '/Users/mengxionghan/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const executablePath = chromeCandidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  throw new Error('No Chromium / Chrome binary found for headless WebGL verification.');
}

const PORT = 4179;
const server = spawn(
  'pnpm',
  ['--filter', '@cs16/web', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
  { cwd: rootDir, stdio: ['ignore', 'pipe', 'pipe'] }
);

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Preview server startup timeout')), 15000);
  server.stdout.on('data', (chunk) => {
    if (chunk.toString().includes(String(PORT))) {
      clearTimeout(timer);
      resolve();
    }
  });
  server.stderr.on('data', (chunk) => {
    const s = chunk.toString();
    if (s.includes('EADDRINUSE')) {
      clearTimeout(timer);
      reject(new Error(`Port ${PORT} already in use`));
    }
  });
});

const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
});

async function buyItemByText(page, textRegex) {
  const btn = page.locator('#cs-buy-menu button, #buy-items button').filter({ hasText: textRegex }).first();
  if (await btn.isVisible().catch(() => false)) {
    const disabled = await btn.isDisabled().catch(() => true);
    if (!disabled) {
      await btn.click();
      await page.waitForTimeout(200);
      return true;
    }
  }
  return false;
}

async function waitForFreezeToEnd(page, maxWaitMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const t = await page.locator('#hud-timer').textContent().catch(() => '');
    if (t && !t.startsWith('BUY') && t !== '0:00') return t;
    await page.waitForTimeout(400);
  }
  return await page.locator('#hud-timer').textContent().catch(() => '');
}

async function waitForMoneyOrNextRound(page, minMoney, maxWaitMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const moneyText = await page.locator('#hud-money').textContent().catch(() => '$0');
    const money = Number((moneyText || '0').replace(/[^0-9]/g, ''));
    if (money >= minMoney) return money;
    await page.waitForTimeout(800);
  }
  const finalText = await page.locator('#hud-money').textContent().catch(() => '$0');
  return Number((finalText || '0').replace(/[^0-9]/g, ''));
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Measure WebGL FPS
  const fps = await page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    function step() {
      frames++;
      if (performance.now() - t0 >= 1000) resolve(frames);
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }));
  console.log('WebGL headless FPS:', fps);
  if (fps < 10) {
    throw new Error(`Low WebGL FPS (${fps}); check GPU flags`);
  }

  // 1. Lobby screenshot
  const lobbyVisible = await page.locator('#cs-lobby').isVisible();
  if (!lobbyVisible) throw new Error('Lobby overlay #cs-lobby is not visible');
  await page.screenshot({ path: path.join(outDir, 'web-lobby.png') });
  console.log('Captured web-lobby.png');

  // 2. Join CT, wait for LIVE, verify HUD & Buy Menu
  await page.locator('#join-ct').click();
  const liveTimer = await waitForFreezeToEnd(page, 20000);
  console.log('Entered LIVE phase, timer:', liveTimer);
  await page.screenshot({ path: path.join(outDir, 'web-gameplay.png') });
  console.log('Captured web-gameplay.png');

  // Open VGUI Buy Menu
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(300);
  const buyVisible = await page.locator('#cs-buy-menu').isVisible();
  if (!buyVisible) throw new Error('Buy menu #cs-buy-menu did not open with B key');
  await page.screenshot({ path: path.join(outDir, 'web-buymenu.png') });
  console.log('Captured web-buymenu.png');
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(200);

  // Scoreboard check
  await page.keyboard.down('Tab');
  await page.waitForTimeout(200);
  const sbVisible = await page.locator('#cs-scoreboard').isVisible();
  if (!sbVisible) throw new Error('Scoreboard did not open on Tab');
  await page.screenshot({ path: path.join(outDir, 'web-scoreboard.png') });
  await page.keyboard.up('Tab');
  await page.waitForTimeout(150);

  // Pause menu Esc check
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const pauseVisible = await page.locator('#cs-pause-menu').isVisible();
  if (!pauseVisible) throw new Error('Pause menu did not open on Escape');
  await page.screenshot({ path: path.join(outDir, 'web-pause.png') });

  // Switch to 5v5 and walk forward into Mid to capture Bot combat screenshot
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Advance forward & engage Bots for combat screenshot
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3500);
  await page.keyboard.up('KeyW');
  await page.mouse.down({ button: 'left' });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, 'web-combat.png') });
  await page.mouse.up({ button: 'left' });
  console.log('Captured web-combat.png');

  // Wait up to 45s for money >= 3100 (or round end bonus) to test M4A1 & AWP
  const ctMoney = await waitForMoneyOrNextRound(page, 3100, 45000);
  console.log('CT money after combat/round:', ctMoney);
  if (ctMoney >= 3100) {
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(250);
    // Try category 3 (Rifles) if categorized, or click M4A1 directly
    await buyItemByText(page, /3\.\s*Rifles/i);
    if (await buyItemByText(page, /M4A1/i)) {
      await page.keyboard.press('KeyB');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(outDir, 'web-m4a1.png') });
      console.log('Captured web-m4a1.png');
    } else {
      await page.keyboard.press('KeyB');
    }
  }

  // Wait for AWP money ($4750) if possible
  const awpMoney = await waitForMoneyOrNextRound(page, 4750, 45000);
  console.log('CT money for AWP check:', awpMoney);
  if (awpMoney >= 4750) {
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(250);
    await buyItemByText(page, /4\.\s*Sniper/i);
    if (await buyItemByText(page, /AWP/i)) {
      await page.keyboard.press('KeyB');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(outDir, 'web-awp.png') });
      console.log('Captured web-awp.png');

      // Right click to zoom AWP scope
      await page.mouse.click(640, 400, { button: 'right' });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, 'web-awp-scope.png') });
      console.log('Captured web-awp-scope.png');
    } else {
      await page.keyboard.press('KeyB');
    }
  }

  // Switch to T side via Pause Menu and try AK-47 ($2500)
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.locator('#pause-team-t').click();
  await page.waitForTimeout(4400);
  const tMoney = await waitForMoneyOrNextRound(page, 2500, 45000);
  console.log('T money check:', tMoney);
  if (tMoney >= 2500) {
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(250);
    await buyItemByText(page, /3\.\s*Rifles/i);
    if (await buyItemByText(page, /AK-47|CV-47/i)) {
      await page.keyboard.press('KeyB');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(outDir, 'web-ak47.png') });
      console.log('Captured web-ak47.png');
    } else {
      await page.keyboard.press('KeyB');
    }
  }

  console.log('Console errors:', consoleErrors);
  console.log('Page errors:', pageErrors);
  console.log('HTTP errors:', httpErrors);

  if (consoleErrors.length > 0 || pageErrors.length > 0 || httpErrors.length > 0) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
