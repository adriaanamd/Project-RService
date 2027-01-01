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
    await expect(page.getByTestId('admin-overview-charts')).toBeVisible();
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

    // Parent Links Moderation + Triple Confirmation Check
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

    // Sign out requires "Are you sure?" confirmation
    await page.getByTestId('admin-logout-btn').click();
    await expect(page.getByText('Sign Out of Coordinator Portal?')).toBeVisible();
    await page.getByTestId('confirm-modal-accept').click();
    await expect(page).toHaveURL(/\/signin$/);
  });

  test('renders mobile viewport cleanly with charts and sticky topbar above scrolled map', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/signin');
    await page.getByTestId('signin-email').fill('admin@rservice.rshs3.edu.ph');
    await page.getByTestId('signin-password').fill('RService2026!');
    await page.getByTestId('signin-btn').click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.getByTestId('admin-overview-charts')).toBeVisible();
    await page.waitForTimeout(1200);

    // Scroll so the Leaflet map intersects behind the sticky topbar
    await page.evaluate(() => {
      const mapEl = document.querySelector('[data-testid="admin-fleet-map"]');
      if (mapEl) {
        const y = mapEl.getBoundingClientRect().top + window.scrollY - 30;
        window.scrollTo(0, y);
      }
    });
    await page.waitForTimeout(300);

    const layoutCheck = await page.evaluate(() => {
      const topbar = document.querySelector('.rs-admin-topbar');
      const mapEl = document.querySelector('[data-testid="admin-fleet-map"]');
      const rect = topbar?.getBoundingClientRect();
      const mapRect = mapEl?.getBoundingClientRect();
      const topHit = rect ? document.elementFromPoint(Math.min(window.innerWidth - 10, 180), Math.max(4, rect.top + 20)) : null;
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        topbarTop: rect?.top ?? -1,
        mapTop: mapRect?.top ?? -1,
        topHitTag: topHit ? `${topHit.tagName}.${topHit.className}` : null,
        topbarOnTop: Boolean(topbar && topHit && topbar.contains(topHit)),
        mapHasIsolation: mapEl ? getComputedStyle(mapEl).isolation === 'isolate' : false,
      };
    });

    expect(layoutCheck.overflowX).toBe(false);
    expect(layoutCheck.mapHasIsolation).toBe(true);
    expect(layoutCheck.topbarTop).toBeGreaterThanOrEqual(0);
    expect(layoutCheck.topbarOnTop, JSON.stringify(layoutCheck)).toBe(true);
  });
});
