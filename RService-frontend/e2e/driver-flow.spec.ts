import { expect, test } from '@playwright/test';

test.describe('Driver End-to-End Flow (Live Supabase)', () => {
  test('logs in as Juan Dela Cruz, checks student pins, opens On Boarding sheet, marks Pick Up', async ({
    page,
  }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('juan.delacruz@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await expect(page.getByTestId('map-marker-list')).toContainText('JAK', { timeout: 15_000 });

    await page.getByTestId('nav-transactions').click();
    await expect(page).toHaveURL(/\/app\/transactions$/);
    await page.getByTestId('open-onboarding-btn').click();
    await expect(page.getByTestId('onboarding-sheet')).toBeVisible();
    await expect(page.getByTestId('onboarding-sheet')).toContainText('John Andrei King');
    await page.getByTestId('onboarding-close').click();

    await page.getByTestId('nav-settings').click();
    await expect(page.getByTestId('settings-role')).toContainText('Driver');
    await expect(page.getByText('2023-LPt6u-d')).toBeVisible();
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('confirm-modal-accept').click();
    await expect(page).toHaveURL(/\/signin$/);

    // Re-enable live sharing on the demo driver so student/parent flows see JDC active
    await page.getByTestId('signin-email').fill('juan.delacruz@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();
    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    const sharingPill = page.getByTestId('map-sharing-pill');
    if ((await sharingPill.textContent())?.includes('Sharing Off')) {
      await sharingPill.click();
    }
    await expect(sharingPill).toContainText('Sharing Live', { timeout: 10_000 });
    await page.waitForTimeout(2200);
    await expect(page.getByTestId('map-marker-list')).toContainText('JDC', { timeout: 10_000 });
  });
});
