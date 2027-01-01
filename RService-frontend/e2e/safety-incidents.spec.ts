import { expect, test } from '@playwright/test';

test.describe('Safety Incident Tracking & SOS Command Center', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('keeps sudden braking warning-only and escalates rear-end collision to SOS with full triage', async ({
    page,
  }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await page.getByTestId('admin-tab-safety').click();
    await expect(page.getByTestId('admin-safety-panel')).toBeVisible();

    // 1. Sudden braking replay MUST emit WARNING ONLY — NO global SOS banner!
    await page.getByTestId('sim-run-sudden-braking').click();
    await expect(page.getByTestId('braking-guardrail-badge')).toBeVisible();
    await expect(page.getByTestId('global-sos-banner')).toBeHidden();
    await expect(page.getByTestId('safety-kpi-strip')).toContainText('1');

    // 2. Rear-end truck collision with 15 students + 1 teacher + 1 driver MUST trigger SOS!
    await page.getByTestId('sim-run-rear-end-collision-sos').click();
    await expect(page.getByTestId('global-sos-banner')).toBeVisible();
    await expect(page.getByTestId('global-sos-banner')).toContainText('17 Occupants at Risk');
    await expect(page.getByTestId('incident-detail-drawer')).toContainText('15');

    // 3. Triage lifecycle: Acknowledge -> Mark Dispatched -> Resolve
    await page.getByTestId('incident-note-input').fill('Emergency rescue unit en route to SCTEX');
    await page.getByTestId('action-ack-btn').click();
    await expect(page.getByTestId('global-sos-banner')).toBeHidden();

    await page.getByTestId('action-dispatch-btn').click();
    await page.getByTestId('action-resolve-btn').click();
    await expect(page.getByTestId('safety-kpi-strip')).toContainText('Closed or false alarm');

    // 4. Tertiary road collision (28 km/h) MUST also escalate to SOS!
    await page.getByTestId('sim-clear-btn').click();
    await page.getByTestId('sim-run-tertiary-road-collision-sos').click();
    await expect(page.getByTestId('global-sos-banner')).toBeVisible();
    await expect(page.getByTestId('incident-detail-drawer')).toContainText('Tertiary');
  });
});
