import { test, expect } from '@playwright/test';

test.describe('OCOP System & Farmer Usability E2E Workflow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/auth/login');
    await page.waitForLoadState('networkidle');
    await page.locator('input[placeholder*="admin_htx"], input').first().fill('admin_htx');
    await page.locator('input[type="password"]').fill('password123');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/(dashboard|ocop)/, { timeout: 15000 });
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
    const tabButtons = page.locator('button:has-text("1. Tự đánh giá"), button:has-text("2. Kho Minh chứng"), button:has-text("3. Bộ Hồ sơ")');
    await expect(tabButtons).toHaveCount(3);

    // Tab 1: Self-evaluation
    await expect(page.locator('text=Phần A').first()).toBeVisible();

    // Tab 2: Evidence vault
    await page.locator('button:has-text("2. Kho Minh chứng")').first().click();
    await page.waitForTimeout(800);
    await expect(page.locator('tbody tr').first()).toBeVisible();
  });
});
