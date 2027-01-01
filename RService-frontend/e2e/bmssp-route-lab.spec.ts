import { expect, test } from '@playwright/test';

test.describe('BMSSP Route Lab (Leaflet + World OSM Road Network)', () => {
  test.use({ viewport: { width: 1280, height: 860 } });

  test('loads real RSHS III Olongapo road network, runs BMSSP with exact Dijkstra parity, and renders trace controls', async ({
    page,
  }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await page.getByTestId('admin-tab-route-lab').click();

    await expect(page.getByTestId('admin-route-lab-panel')).toBeVisible();
    await expect(page.getByTestId('route-lab-map')).toBeVisible();
    await expect(page.getByTestId('network-meta-strip')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('parity-badge')).toContainText('Exact Parity', {
      timeout: 15_000,
    });
    await expect(page.getByTestId('trace-controls')).toBeVisible();
    await expect(page.getByTestId('routing-assignments')).toBeVisible();

    const isolationCheck = await page.evaluate(() => {
      const frame = document.querySelector('.rl-map-frame');
      return frame ? getComputedStyle(frame).isolation : null;
    });
    expect(isolationCheck).toBe('isolate');
  });

  test('toggles BMSSP overlay drawer on S4 student Leaflet map', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('john.king@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await page.getByTestId('map-bmssp-toggle').click();
    await expect(page.getByTestId('map-bmssp-drawer')).toBeVisible();
    await expect(page.getByTestId('map-bmssp-drawer')).toContainText('Exact Dijkstra parity', {
      timeout: 15_000,
    });
  });
});
