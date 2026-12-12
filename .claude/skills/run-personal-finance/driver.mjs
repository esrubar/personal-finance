// UI driver: logs in through the real login form, visits each route given as an argument,
// takes a full-page screenshot of each and reports real console/network errors.
//   node .claude/skills/run-personal-finance/driver.mjs /overview /expenses
// Exit code 1 if any error was seen after login. Uses the system Google Chrome (headless) via
// playwright-core installed OUTSIDE the repo (see SKILL.md), so no project dependency changes.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PW_PREFIX = process.env.PW_PREFIX ?? join(homedir(), '.cache', 'run-personal-finance');
const { chromium } = createRequire(join(PW_PREFIX, 'noop.js'))('playwright-core');

const FRONT = process.env.FRONT_URL ?? 'http://localhost:5173';
const OUT = process.env.SHOTS_DIR ?? '/tmp/pf-shots';
const USER = process.env.PF_USER ?? 'devuser';
const PASS = process.env.PF_PASS ?? 'devpass';
const HEADED = process.env.HEADED === '1';
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/overview'];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: !HEADED });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();

// Before login the app calls /api/auth/me and gets an expected 401; antd logs deprecation
// "Warning:" lines through console.error. Neither is a real failure, so both are ignored.
let loggedIn = false;
const errors = [];
const record = (msg) => loggedIn && !msg.startsWith('Warning:') && errors.push(msg);
page.on('console', (m) => m.type() === 'error' && record(m.text()));
page.on('pageerror', (e) => record(String(e)));
page.on('response', (r) => r.status() >= 400 && record(`HTTP ${r.status()} ${r.url()}`));

await page.goto(FRONT);
await page.getByPlaceholder('Usuario').fill(USER);
await page.getByPlaceholder('Contraseña').fill(PASS);
await page.locator('button[type=submit]').click();
try {
  await page.waitForURL('**/overview', { timeout: 15000 });
} catch {
  await page.screenshot({ path: join(OUT, 'login_failed.png') });
  console.error(`login failed for "${USER}" (did you run seed.sh?) -> ${join(OUT, 'login_failed.png')}`);
  await browser.close();
  process.exit(1);
}
loggedIn = true;
console.log('logged in as', USER);

for (const route of routes) {
  await page.goto(FRONT + route);
  await page.waitForLoadState('networkidle');
  const file = join(OUT, (route.replace(/\W+/g, '_').replace(/^_|_$/g, '') || 'root') + '.png');
  await page.screenshot({ path: file, fullPage: true });
  console.log('shot', route, '->', file);
}

await browser.close();
if (errors.length) {
  console.log('ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('no errors');
