import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(
  'C:/Users/Adriaan M. Dimate/.gemini/antigravity/brain/95503d5f-a4c3-4027-a497-36f36f16baa4/screenshots',
);

test.describe('Visual Reconstruction Screenshot Capture (S1-S10 + Admin)', () => {
  test('captures mobile S1-S10 and desktop Admin screenshots', async ({ page }) => {
    test.setTimeout(90_000);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    await page.setViewportSize({ width: 390, height: 844 });

    // S1 Welcome Slides
    await page.goto('/welcome');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 's1-slide1.png') });
    await page.getByTestId('welcome-next').click();
    await page.waitForTimeout(400);
    await page.getByTestId('welcome-next').click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, 's1-slide3.png') });

    // S2 Create Account
    await page.getByTestId('getting-started-btn').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 's2-signup.png') });

    // S3 Sign In
    await page.getByTestId('goto-signin').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 's3-signin.png') });

    // Sign in as Student -> S4 Map, S5 Messages, S6 Conversation, S7 Transactions, S9 Feedback, S10 Settings
    await page.getByTestId('signin-email').fill('john.king@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();
    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await page.waitForTimeout(2300);
    await page.screenshot({ path: path.join(OUT_DIR, 's4-map.png') });

    await page.getByTestId('nav-messages').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 's5-messages.png') });

    await page.locator('[data-testid^="direct-chat-"]').first().click();
    await page.waitForTimeout(400);
    await page.getByTestId('quick-reply-toggle').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 's6-conversation.png') });
    await page.getByTestId('conv-back-btn').click();

    await page.getByTestId('nav-transactions').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 's7-transactions.png') });

    await page.getByTestId('goto-feedback-btn').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 's9-feedback.png') });
    await page.getByTestId('feedback-back-btn').click();

    await page.getByTestId('nav-settings').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 's10-settings.png') });
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('confirm-modal-accept').click();

    // Driver S8 On Boarding sheet
    await expect(page).toHaveURL(/\/signin$/);
    await page.getByTestId('signin-email').fill('juan.delacruz@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();
    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await page.getByTestId('nav-transactions').click();
    await page.getByTestId('open-onboarding-btn').click();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: path.join(OUT_DIR, 's8-onboarding.png') });
    await page.getByTestId('onboarding-close').click();
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('confirm-modal-accept').click();

    // Desktop Admin Portal
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.getByText('Juan Dela Cruz', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(2200);
    await page.screenshot({ path: path.join(OUT_DIR, 'admin-portal.png') });

    // Sign out Admin and restore live sharing on demo Student & Driver for subsequent E2E tests
    await page.getByTestId('admin-logout-btn').click();
    await page.getByTestId('confirm-modal-accept').click();
    await expect(page).toHaveURL(/\/signin$/, { timeout: 10_000 });

    for (const email of ['john.king@rservice.rshs3.edu.ph', 'juan.delacruz@rservice.rshs3.edu.ph']) {
      await page.goto('/signin');
      await page.getByTestId('signin-email').fill(email);
      await page.getByTestId('signin-password').fill('RService2026!');
      await page.getByTestId('signin-btn').click();
      await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
      const pill = page.getByTestId('map-sharing-pill');
      if ((await pill.textContent())?.includes('Sharing Off')) {
        await pill.click();
      }
      await expect(pill).toContainText('Sharing Live', { timeout: 10_000 });
      await page.waitForTimeout(2200);
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
    }
  });
});
