import { test, expect } from '@playwright/test';

test('Verify OCOP Evidences Data Standardization and Click-to-View Modal', async ({ page }) => {
  const port = '3001';
  await page.goto(`http://localhost:${port}/login`);
  await page.waitForLoadState('networkidle');

  await page.click('button[type="submit"]');
  await page.waitForURL(`**/dashboard`, { timeout: 10000 }).catch(() => {});

  // 1. Go directly to OCOP-2026-DALAT-001 dossier detail page
  await page.goto(`http://localhost:${port}/ocop/dossiers/2c972717-5706-4739-9957-63cd6b16483d`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);

  // 2. Switch to "4. Minh chứng số" tab
  const evidencesTab = page.locator('button:has-text("Minh chứng số")').first();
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

  // 3. Click on the VietGAP Certificate row to open Document Viewer Modal
  const vietgapRow = page.locator('tr:has-text("VietGAP")').first();
  await vietgapRow.click();
  await page.waitForTimeout(1000);

  // Verify modal is open and shows VietGAP Certificate
  await expect(page.locator('h1:has-text("GIẤY CHỨNG NHẬN VIETGAP")')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/vietgap_certificate_modal.png', fullPage: false });

  // Close the modal
  const closeBtn = page.locator('button[title="Đóng cửa sổ"]').first();
  await closeBtn.click();
  await page.waitForTimeout(800);

  // 4. Click on the QUATEST 3 row to open QUATEST 3 test report modal
  const quatestRow = page.locator('tr:has-text("QUATEST")').first();
  await quatestRow.click();
  await page.waitForTimeout(1000);

  // Verify modal displays QUATEST 3 Test Report with Brix 9.4
  await expect(page.locator('h1:has-text("PHIẾU KẾT QUẢ THỬ NGHIỆM")')).toBeVisible();
  await expect(page.locator('text=9.4°Bx').or(page.locator('text=9.4')).first()).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/quatest3_report_modal.png', fullPage: false });

  // Close modal
  await page.locator('button[title="Đóng cửa sổ"]').first().click();
  await page.waitForTimeout(800);

  // 5. Click on GS1 Barcode row
  const gs1Row = page.locator('tr:has-text("GS1")').first();
  await gs1Row.click();
  await page.waitForTimeout(1000);

  // Verify modal displays GS1 Barcode & Traceability QR
  await expect(page.locator('h1:has-text("MÃ SỐ MÃ VẠCH")')).toBeVisible();
  await expect(page.locator('text=893853123401').first()).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/gs1_barcode_modal.png', fullPage: false });

  console.log('All tests passed successfully! All document modals and data verified.');
});
