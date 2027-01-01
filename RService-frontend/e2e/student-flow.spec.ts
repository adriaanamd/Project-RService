import { expect, test } from '@playwright/test';

test.describe('Student End-to-End Flow (Live Supabase)', () => {
  test('logs in as John Andrei King and navigates S4, S5, S6, S7, S9, S10', async ({ page }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('john.king@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    await expect(page.getByTestId('map-marker-list')).toContainText('JDC', { timeout: 15_000 });

    // S5 Messages
    await page.getByTestId('nav-messages').click();
    await expect(page).toHaveURL(/\/app\/messages$/);
    await expect(page.getByTestId('service-group-chat-row')).toBeVisible();

    // S6 Conversation & 5 Quick Replies
    await page.getByTestId('service-group-chat-row').click();
    await expect(page).toHaveURL(/\/app\/messages\//);
    await page.getByTestId('quick-reply-toggle').click();
    await expect(page.getByTestId('quick-reply-popup')).toContainText('I will not be riding today.');
    await expect(page.getByTestId('quick-reply-popup')).toContainText('ETA?');
    await page.getByTestId('quick-reply-eta').click();
    await expect(page.getByTestId('conv-messages')).toContainText('ETA?');
    await page.getByTestId('conv-back-btn').click();

    // S7 Transactions -> S9 Feedback
    await page.getByTestId('nav-transactions').click();
    await expect(page).toHaveURL(/\/app\/transactions$/);
    await expect(page.getByTestId('tx-info-card')).toContainText('Juan Dela Cruz');
    await expect(page.getByTestId('history-logs-list')).toBeVisible();

    await page.getByTestId('goto-feedback-btn').click();
    await expect(page).toHaveURL(/\/app\/feedback$/);
    await expect(page.getByText('How would you rate your ride?')).toBeVisible();
    await page.getByTestId('feedback-back-btn').click();

    // S10 Settings & Logout
    await page.getByTestId('nav-settings').click();
    await expect(page).toHaveURL(/\/app\/settings$/);
    await expect(page.getByTestId('settings-fullname')).toContainText('John Andrei King');
    await expect(page.getByTestId('settings-role')).toContainText('Student');
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('confirm-modal-accept').click();
    await expect(page).toHaveURL(/\/signin$/);

    // Re-enable live sharing on the demo student so driver/parent flows see JAK active
    await page.getByTestId('signin-email').fill('john.king@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();
    await expect(page).toHaveURL(/\/app\/map$/, { timeout: 15_000 });
    const studentPill = page.getByTestId('map-sharing-pill');
    if ((await studentPill.textContent())?.includes('Sharing Off')) {
      await studentPill.click();
    }
    await expect(studentPill).toContainText('Sharing Live', { timeout: 10_000 });
    await page.waitForTimeout(2200);
  });
});
