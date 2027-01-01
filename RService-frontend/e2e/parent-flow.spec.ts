import { expect, test } from '@playwright/test';

test.describe('Parent End-to-End Flow (Live Supabase)', () => {
  test('logs in as Elena King and views linked child John Andrei King', async ({ page }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('parent.king@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await expect(page.getByTestId('map-marker-list')).toContainText('JAK', { timeout: 15_000 });

    await page.getByTestId('nav-transactions').click();
    await expect(page.getByTestId('tx-info-card')).toContainText('John Andrei King');
    await expect(page.getByTestId('history-logs-list')).toBeVisible();

    await page.getByTestId('nav-settings').click();
    await expect(page.getByTestId('settings-role')).toContainText('Parent');
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('confirm-modal-accept').click();
    await expect(page).toHaveURL(/\/signin$/);
  });
});
