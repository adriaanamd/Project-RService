import { expect, test } from '@playwright/test';

test.describe('Admin Coordinator Portal (Live Supabase / Command Dashboard)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('logs in as Admin and navigates Overview, Users, Fleet, Rides, Links, Feedback, and Audit', async ({
    page,
  }) => {
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.getByTestId('admin-kpi-grid')).toBeVisible();
    await expect(page.getByTestId('admin-overview-panel')).toBeVisible();
    await expect(page.getByText('Juan Dela Cruz', { exact: true }).first()).toBeVisible({
      timeout: 10_000,
    });

    // Users & Roster + search/filter
    await page.getByTestId('admin-tab-users').click();
    await expect(page.getByTestId('admin-users-panel')).toBeVisible();
    await page.getByTestId('users-filter-student').click();
    await expect(page.getByText('John Andrei King')).toBeVisible();
    await page.getByTestId('users-filter-all').click();

    // Open & close Create User Modal
    await page.getByTestId('admin-open-create-btn').click();
    await expect(page.getByTestId('admin-create-modal')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByTestId('admin-create-modal')).toBeHidden();

    // Fleet & Capacity + Interactive Map
    await page.getByTestId('admin-tab-fleet').click();
    await expect(page.getByText('Driver Capacity & Live Fleet')).toBeVisible();
    await expect(page.getByTestId('admin-fleet-map')).toBeVisible();
    await expect(page.getByText('2023-LPt6u-d')).toBeVisible();

    // Ride Operations
    await page.getByTestId('admin-tab-rides').click();
    await expect(page.getByTestId('admin-rides-panel')).toBeVisible();

    // Parent Links Moderation
    await page.getByTestId('admin-tab-links').click();
    await expect(page.getByTestId('admin-links-panel')).toBeVisible();
    await expect(page.getByText('Elena King')).toBeVisible();

    // Service Feedback
    await page.getByTestId('admin-tab-feedback').click();
    await expect(page.getByTestId('admin-feedback-panel')).toBeVisible();

    // Audit & Consents
    await page.getByTestId('admin-tab-audit').click();
    await expect(page.getByText('Security & Action Audit Trail')).toBeVisible();
    await page.getByTestId('audit-subview-consents').click();
    await expect(page.getByTestId('admin-consents-table')).toBeVisible();

    // Sign out
    await page.getByTestId('admin-logout-btn').click();
    await expect(page).toHaveURL(/\/signin$/);
  });
});
