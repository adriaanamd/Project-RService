import { expect, test } from '@playwright/test';

test.describe('Admin Coordinator Portal (Live Supabase)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('logs in as Admin and navigates Users, Fleet, and Audit tabs', async ({ page }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.getByTestId('admin-kpi-grid')).toBeVisible();
    await expect(page.getByText('Juan Dela Cruz', { exact: true }).first()).toBeVisible({ timeout: 10_000 });

    await page.getByTestId('admin-tab-fleet').click();
    await expect(page.getByText('2023-LPt6u-d')).toBeVisible();

    await page.getByTestId('admin-tab-audit').click();
    await expect(page.getByText('Security & Action Audit Trail')).toBeVisible();

    await page.getByTestId('admin-logout-btn').click();
    await expect(page).toHaveURL(/\/signin$/);
  });
});
