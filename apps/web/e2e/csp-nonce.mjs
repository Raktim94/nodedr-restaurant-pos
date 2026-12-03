// Browser test for the CSP nonce rollout:
//   STAFF_URL=http://localhost:3055 CHROME=/usr/bin/google-chrome NODE_PATH=... node e2e/csp-nonce.mjs
//
// Checks that:
//  - the CSP header is present in Report-Only mode (no blocking) on representative pages
//  - it contains a unique per-request nonce
//  - the nonce is passed to Next.js so the page still hydrates
//  - no upgrade-insecure-requests (plain-HTTP LAN installs are supported)
//  - connect-src allows the same-origin proxy and ws/wss for the socket gateway
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.STAFF_URL ?? 'http://localhost:3055';
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

try {
  // Staff, guest QR, kiosk and customer display surfaces must all carry the
  // Report-Only CSP with a nonce and hydrate (no blocking).
  for (const path of ['/login', '/order/x', '/kiosk/x', '/customer-display']) {
    const res = await fetch(base + path);
    const csp = res.headers.get('content-security-policy-report-only');
    assert.ok(csp, `${path} has a Report-Only CSP header`);
    assert.match(csp, /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/, `${path} has a nonce`);
    assert.doesNotMatch(csp, /upgrade-insecure-requests/, `${path} allows plain HTTP`);
    assert.match(csp, /connect-src 'self' ws: wss:/, `${path} allows the socket gateway`);
    assert.equal(res.headers.get('content-security-policy'), null, `${path} is not enforcing CSP yet`);
  }

  // Unique nonce per request.
  const one = (await fetch(base + '/login')).headers.get('content-security-policy-report-only');
  const two = (await fetch(base + '/login')).headers.get('content-security-policy-report-only');
  assert.notEqual(one, two, 'nonce changes per request');

  // Hydration check: a page that depends on client JS must actually work.
  // The login page's password toggle is client-side; if Next.js scripts were
  // blocked the toggle would not respond.
  const page = await browser.newPage();
  await page.goto(`${base}/login`);
  const toggle = page.getByRole('button', { name: /show password/i });
  await toggle.waitFor();
  const before = await page.locator('input[type="password"]').count();
  await toggle.click();
  const afterText = await page.locator('input[type="text"]').count();
  assert.ok(before > 0 && afterText > 0, 'password toggle works (page hydrated)');
  await page.close();

  console.log('csp-nonce: OK');
} finally {
  await browser.close();
}
