import { expect, test } from '@playwright/test';

test('browser reaches PostgreSQL through the API', async ({ page }) => {
  await page.goto('/health');
  await expect(page.getByRole('heading', { name: 'Project foundation' })).toBeVisible();
  await expect(page.getByText('All systems operational')).toBeVisible();
  await expect(page.getByText(/Database time:/)).toBeVisible();
  const response = page.waitForResponse(res => res.url().includes('/api/health?verbose=true') && res.status() === 200);
  await page.getByRole('button', { name: 'Run health check' }).click();
  await response;
  await expect(page.getByText('All systems operational')).toBeVisible();
});

test('browser displays an API failure and recovers on retry', async ({ page }) => {
  await page.route('**/api/health?*', route => route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': 'http://localhost:5173' }, body: 'Unavailable' }));
  await page.goto('/health');
  await expect(page.getByRole('alert')).toContainText('503');
  await page.unroute('**/api/health?*');
  await page.getByRole('button', { name: 'Run health check' }).click();
  await expect(page.getByText('All systems operational')).toBeVisible();
});
