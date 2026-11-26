import { test, expect } from '@playwright/test';

test('Verify OCOP Evidences Data Standardization and Click-to-View Modal', async ({ page }) => {
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');

  await page.locator('input[placeholder*="admin_htx"], input').first().fill('admin_htx');
  await page.locator('input[type="password"]').fill('password123');
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/(dashboard|ocop)/, { timeout: 15000 });

  // 1. Go to /ocop/dossiers and open the first dossier
  await page.goto('/ocop/dossiers');
  await page.waitForLoadState('networkidle');
  await page.locator('tbody tr button[title="Xem chi tiết"]').first().click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);

  // 2. Switch to "2. Kho Minh chứng" tab
  const evidencesTab = page.locator('button:has-text("2. Kho Minh chứng")').first();
  await evidencesTab.click();
  await page.waitForTimeout(1500);

  // Scroll down to view table clearly
  await page.evaluate(() => window.scrollBy(0, 350));
  await page.waitForTimeout(500);

  // Capture table screenshot demonstrating standardized criteria and distinct SHA-256 hashes
  await page.screenshot({ path: 'e2e/screenshots/ocop_evidences_table_standardized.png', fullPage: false });

  // Verify that criteria codes are NOT all "1.1"
  const criteriaBadges = await page.locator('tbody tr td button').allInnerTexts();
  console.log('Criteria badges in table:', criteriaBadges);
  expect(criteriaBadges.some(c => c.includes('TC-') || c.includes('2.1') || c.includes('1.2') || c.includes('B.1') || c.includes('C.2'))).toBeTruthy();

  // 3. Click on the first evidence row to open Document Viewer Modal
  const firstRow = page.locator('tbody tr').first();
  await firstRow.click();
  await page.waitForTimeout(1000);

  // Verify modal is open and close button is visible
  const closeBtn = page.locator('button[title="Đóng cửa sổ"]').first();
  await expect(closeBtn).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: 'e2e/screenshots/evidence_preview_modal.png', fullPage: false });

  // Close the modal
  await closeBtn.click();
  await page.waitForTimeout(500);

  console.log('All tests passed successfully! Document modal and data verified.');
});
