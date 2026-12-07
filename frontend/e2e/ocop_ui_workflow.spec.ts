import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth } from './helpers/e2eAuthHelper';

test.describe('OCOP System & Farmer Usability E2E Workflow', () => {
  test.beforeEach(async ({ page, request }) => {
    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    await injectE2EAuth(page, auth);
  });

  test('should display OCOP dossiers list with HTX Nông nghiệp Tân Tiến', async ({ page }) => {
    await page.goto('/ocop/dossiers');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('h1')).toContainText('Hồ sơ');
    await expect(page.locator('tbody tr').first()).toBeVisible();
  });

  test('should inspect dossier detail, 3-tab workspace, and evidence vault', async ({ page }) => {
    await page.goto('/ocop/dossiers');
    await page.waitForLoadState('networkidle');

    await page.locator('tbody tr button[title="Xem chi tiết"]').first().click();
    await page.waitForLoadState('networkidle');

    // Verify 3-tab structure
    const tabButtons = page.locator('button:has-text("1. Tự đánh giá"), button:has-text("2. Kho Minh chứng"), button:has-text("4. Bộ Hồ sơ")');
    await expect(tabButtons).toHaveCount(3);

    // Tab 1: Self-evaluation
    await expect(page.locator('text=Phần A').first()).toBeVisible();

    // Tab 2: Evidence vault
    await page.locator('button:has-text("2. Kho Minh chứng")').first().click();
    await page.waitForTimeout(800);
    await expect(page.locator('tbody tr').first()).toBeVisible();
  });
});
