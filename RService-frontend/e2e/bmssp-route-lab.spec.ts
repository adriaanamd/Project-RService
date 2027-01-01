import { expect, test } from '@playwright/test';

test.describe('BMSSP Routing (Driver, Student, and Coordinator Dispatch)', () => {
  test.use({ viewport: { width: 1280, height: 860 } });

  test('loads real RSHS III Olongapo road network in Dispatch & Routes with exact Dijkstra parity', async ({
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

  test('opens active ordered pickup queue automatically for Driver on S4 Leaflet map', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('juan.delacruz@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await expect(page.getByTestId('driver-route-sheet')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('driver-route-sheet')).toContainText('Active Route Queue');
    await expect(page.getByTestId('driver-next-stop')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('driver-route-options')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('driver-trip-home').click();
    await expect(page.getByTestId('driver-next-stop')).toBeVisible();
  });

  test('toggles clean Routes & ETA sheet on S4 student Leaflet map', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('john.king@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await expect(page.getByTestId('map-bmssp-toggle')).toContainText('Routes & ETA');
    await page.getByTestId('map-bmssp-toggle').click();
    await expect(page.getByTestId('driver-route-sheet')).toBeVisible();
    await expect(page.getByTestId('driver-route-sheet')).toContainText('Shuttle Routes & ETA');
  });
});
