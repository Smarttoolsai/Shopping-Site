import { test, expect } from '@playwright/test';

const ROUTES = [
  { path: '/', label: 'Storefront Home' },
  { path: '/search', label: 'Catalog Search' },
  { path: '/checkout', label: 'Checkout' },
  { path: '/login', label: 'Login / Authentication' },
  { path: '/register', label: 'Customer Registration' },
  { path: '/account', label: 'Account' },
  { path: '/admin', label: 'Admin Dashboard & Supplier Login Gate' },
];

for (const route of ROUTES) {
  test(`${route.label} (${route.path}) renders cleanly without horizontal overflow or JS errors`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(route.path, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#root', { state: 'attached' });
    await page.waitForTimeout(400);

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    expect(overflow, `Horizontal overflow detected on ${route.path}`).toBeLessThanOrEqual(2);
    expect(errors, `Uncaught page errors on ${route.path}`).toEqual([]);
  });
}

test('Health API endpoints respond safely without secret leakage', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  const v2 = await request.get('/api/v2/health');
  expect(v2.status()).toBe(200);
  const body = await v2.text();
  expect(body).not.toMatch(/apiSecret|ADMIN_PASSCODE|SESSION_SECRET|privateKey/i);
});
