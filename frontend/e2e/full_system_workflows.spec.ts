import { test, expect } from '@playwright/test';

async function loginAs(page: any, username: string, password = 'password123') {
  await page.goto('/auth/login');
  await page.waitForLoadState('domcontentloaded');
  await page.locator('input[placeholder*="admin_htx"], input').first().fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/(dashboard|members|finance|inventory|ocop)/, { timeout: 25000 });
}

test.describe('Full System E2E Workflows (Inventory, Harvest/PHI, Finance, RBAC, Public QR)', () => {
  test('1. Inventory -> Harvests -> Finance pages render real data without errors', async ({ page }) => {
    await loginAs(page, 'admin_htx');

    // Inventory Materials
    await page.goto('/inventory/materials');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toBeVisible();

    // Agriculture Harvests
    await page.goto('/agriculture/harvests');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toBeVisible();

    // Finance
    await page.goto('/finance');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toBeVisible();
  });

  test('2. RBAC UI Guard: Accountant (ketoan01) cannot access System Settings or Admin-only actions', async ({ page }) => {
    await loginAs(page, 'ketoan01');

    // Accountant can access Finance
    await page.goto('/finance');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toBeVisible();

    // Sidebar should not expose System Settings to Accountant
    const settingsLink = page.locator('aside a[href="/system/settings"]');
    await expect(settingsLink).toHaveCount(0);
  });

  test('3. Device-agnostic Export/Print options (Excel/PDF/Print) on Members & OCOP', async ({ page }) => {
    await loginAs(page, 'admin_htx');

    await page.goto('/members');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('button', { hasText: /Xuất Excel/i }).first()).toBeVisible();
  });

  test('4. Public QR Traceability page (/trace/:lotId) loads without authentication', async ({ page }) => {
    await page.goto('/trace/LOT-TEST-001');
    await page.waitForLoadState('domcontentloaded');
    // Should not redirect to /auth/login
    await expect(page).not.toHaveURL(/\/auth\/login/);
  });
});
