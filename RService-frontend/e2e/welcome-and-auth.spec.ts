import { expect, test } from '@playwright/test';

test.describe('S1-S3 Welcome, Create Account, and Sign In', () => {
  test('steps through Welcome carousel to Create Account and shows Google Coming Soon', async ({
    page,
  }) => {
    await page.goto('/welcome');
    await expect(page.getByTestId('welcome-slide-1')).toBeVisible();
    await expect(page.getByText('With a fleet of')).toBeVisible();

    await page.getByTestId('welcome-next').click();
    await expect(page.getByText('Get ready to embark')).toBeVisible();

    await page.getByTestId('welcome-next').click();
    await expect(page.getByText('RSERVICE')).toBeVisible();
    await expect(page.getByText('Our Service for your Service')).toBeVisible();

    await page.getByTestId('getting-started-btn').click();
    await expect(page).toHaveURL(/\/signup$/);

    // Role field switching & Google Coming Soon replacing Facebook
    await expect(page.getByTestId('google-coming-soon-btn')).toBeVisible();
    await expect(page.getByText('Facebook')).toHaveCount(0);
    await expect(page.getByTestId('signup-grade-section')).toBeVisible();
    await expect(page.getByTestId('signup-service-code')).toBeVisible();

    await page.getByTestId('role-select').click();
    await page.getByTestId('role-option-parent').click();
    await expect(page.getByTestId('signup-student-id')).toBeVisible();

    await page.getByTestId('role-select').click();
    await page.getByTestId('role-option-driver').click();
    await expect(page.getByTestId('signup-student-id')).toHaveCount(0);

    await page.getByTestId('google-coming-soon-btn').click();
    await expect(page.getByText(/Google Login is coming soon/i)).toBeVisible();

    await page.getByTestId('open-terms-link').click();
    await expect(page.getByTestId('legal-modal')).toContainText('Terms & Conditions of Use');
    await page.getByTestId('legal-modal-close').click();

    await page.getByTestId('goto-signin').click();
    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByText('Welcome Back,')).toBeVisible();
  });
});
