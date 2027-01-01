import { expect, test } from '@playwright/test';

test.describe('Safety Incident Tracking & SOS Command Center', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('renders clean production Safety & SOS view with no dev replay lab UI', async ({
    page,
  }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.getByTestId('kpi-safety-alerts')).toBeVisible();
    await expect(page.getByTestId('admin-safety-overview')).toBeVisible();
    await page.getByTestId('overview-open-safety-btn').click();
    await expect(page.getByTestId('admin-safety-panel')).toBeVisible();
    await expect(page.getByTestId('safety-kpi-strip')).toBeVisible();
    await expect(page.getByTestId('safety-incident-list')).toBeVisible();
    await expect(page.getByTestId('scenario-simulator-panel')).toHaveCount(0);
    await expect(page.getByText('Heuristic Scenario Replay Lab')).toHaveCount(0);
    await expect(page.getByText('All clear — no safety warnings or SOS incidents')).toBeVisible();
  });
});
