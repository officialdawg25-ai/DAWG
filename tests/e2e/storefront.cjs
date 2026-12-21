// Usage: VITE_SUPABASE_URL=https://mock.supabase.co VITE_SUPABASE_ANON_KEY=mock npx vite build --outDir /tmp/dawg-mock && node tests/e2e/storefront.cjs /tmp/dawg-mock local
// Browser checks for DAWG against a mocked Supabase REST API.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const dist = process.argv[2]; const label = process.argv[3];
const serve = () => new Promise(r => { const s = http.createServer((q, res) => { let f = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html'); res.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html'); res.end(fs.readFileSync(f)); }).listen(0, () => r(s)); });
const product = { id: 'p1', slug: 'grit-hoodie', name: 'GRIT Hoodie', description: 'Heavyweight', collection_id: 'c1', target_gender: 'unisex', status: 'active', price_cents: 89900, compare_at_price_cents: null, currency: 'ZAR', image_url: null, sku: 'G1', featured: true, has_variants: true, published_at: '2026-01-01T00:00:00Z', collections: { name: 'GRIT', slug: 'grit' } };
const collection = { id: 'c1', slug: 'grit', name: 'GRIT', description: 'Discipline', image_url: null, art_media_url: null, art_media_type: null, banner_media_url: null, banner_headline: null, banner_subtitle: null, banner_alignment: 'left', story_title: null, story_content: null, status: 'active', sort_order: 1 };
const variant = { id: 'v1', product_id: 'p1', size: 'M', colour: 'Black', sku: 'G1-M', price_cents: null, status: 'active', available: true };
async function page(browser, { fail = false, cart } = {}) {
  const ctx = await browser.newContext(); const pg = await ctx.newPage(); const errors = []; const authCalls = [];
  pg.on('pageerror', e => errors.push(e.message));
  let failing = fail;
  await pg.route('https://mock.supabase.co/**', route => {
    const u = route.request().url();
    if (u.includes('/auth/v1/user')) {
      authCalls.push({ method: route.request().method(), body: route.request().postData() });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'a@b.co', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }) });
    }
    if (failing && u.includes('/rest/v1/')) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"unavailable"}' });
    const body = u.includes('/collections') ? [collection] : u.includes('/public_product_variants') ? [variant] : u.includes('/products') ? [product] : u.includes('storefront_hero') ? null : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  if (cart !== undefined) await ctx.addInitScript(c => localStorage.setItem('dawg-cart', c), cart);
  return { pg, errors, ctx, authCalls, recover: () => { failing = false; } };
}
(async () => {
  const srv = await serve(); const base = `http://localhost:${srv.address().port}`;
  const browser = await chromium.launch(); const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok, detail });
  // 1. corrupt bag in storage
  for (const raw of ['null', '{"x":1}', '[{"product":null}]']) {
    const t = await page(browser, { cart: raw }); await t.pg.goto(base + '/#/shop'); await t.pg.waitForTimeout(800);
    const text = await t.pg.locator('body').innerText();
    check(`renders with corrupt stored bag ${raw}`, t.errors.length === 0 && text.length > 50, t.errors[0] || ''); await t.ctx.close();
  }
  // 2. backend outage on the shop page
  { const t = await page(browser, { fail: true }); await t.pg.goto(base + '/#/shop'); await t.pg.waitForTimeout(3000);
    const text = await t.pg.locator('body').innerText();
    check('outage shows a connection error, not "first drop on its way"', /couldn’t load the collection/i.test(text) && !/first drop is on its way/i.test(text), text.match(/first drop is on its way|couldn’t load the collection/i)?.[0] || 'neither');
    t.recover(); const btn = t.pg.getByRole('button', { name: 'Try again' });
    if (await btn.count()) { await btn.click(); await t.pg.waitForTimeout(600); }
    check('"Try again" recovers once the backend is back', /GRIT Hoodie/.test(await t.pg.locator('body').innerText())); await t.ctx.close(); }
  // 3. stale price in a stored bag
  { const stale = JSON.stringify([{ product: { ...product, price_cents: 100 }, variant, quantity: 2 }]);
    const t = await page(browser, { cart: stale }); await t.pg.goto(base + '/#/bag'); await t.pg.waitForTimeout(900);
    const text = await t.pg.locator('body').innerText();
    check('stored stale price replaced by live price (R 1 798,00 for 2)', /1\s?798,00/.test(text) && !/R\s?2,00/.test(text.replace(/\u00a0/g,' ')), (text.match(/R[\s\u00a0]?[\d\s\u00a0]+,\d\d/g) || []).join(' | ')); await t.ctx.close(); }
  // 4. dialog keyboard support
  { const t = await page(browser); await t.pg.goto(base + '/#/account'); await t.pg.waitForTimeout(600);
    const opener = t.pg.getByRole('button', { name: /sign in/i }).first();
    if (await opener.count()) { await opener.click(); await t.pg.waitForTimeout(200); }
    const open = await t.pg.locator('[role="dialog"]').count();
    const focusInDialog = await t.pg.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
    await t.pg.keyboard.press('Escape'); await t.pg.waitForTimeout(200);
    check('auth dialog: focus moves inside on open', open === 1 && focusInDialog, `dialogs=${open}`);
    check('auth dialog: Escape closes', open === 1 && (await t.pg.locator('[role="dialog"]').count()) === 0); await t.ctx.close(); }
  // 5. menu button state
  { const t = await page(browser); await t.pg.setViewportSize({ width: 375, height: 800 }); await t.pg.goto(base + '/#/shop'); await t.pg.waitForTimeout(500);
    const b = t.pg.locator('.mobile-menu-trigger'); const a = await b.getAttribute('aria-expanded'); await b.click(); const c = await b.getAttribute('aria-expanded');
    check('mobile menu exposes aria-expanded', a === 'false' && c === 'true', `${a} -> ${c}`); await t.ctx.close(); }
  // 6. password reset link: the customer is asked for a new password, and it is saved
  { const t = await page(browser);
    const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated', email: 'a@b.co' })}.sig`;
    await t.pg.goto(base + `/#access_token=${jwt}&expires_in=3600&expires_at=${Math.floor(Date.now() / 1000) + 3600}&refresh_token=r1&token_type=bearer&type=recovery`);
    await t.pg.waitForTimeout(1500);
    const title = await t.pg.locator('#auth-title').textContent().catch(() => null);
    check('reset link opens "Choose a new password"', title === 'Choose a new password.', String(title));
    if (title) { await t.pg.locator('[role="dialog"] input[type="password"]').fill('n3w-passw0rd'); await t.pg.getByRole('button', { name: /save new password/i }).click(); await t.pg.waitForTimeout(800); }
    const put = t.authCalls.find(c => c.method === 'PUT');
    check('new password is sent with updateUser', !!put && /n3w-passw0rd/.test(put.body || ''), put ? 'PUT /auth/v1/user' : 'no PUT');
    check('reset flow: no page errors', t.errors.length === 0, t.errors[0] || ''); await t.ctx.close(); }
  await browser.close(); srv.close();
  console.log(`== ${label}`); for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`);
})();
