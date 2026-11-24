import { test, expect } from '@playwright/test';

test('Capture full scrolled screenshots of PHI and Table tabs', async ({ page }) => {
  const port = '3001';
  await page.goto(`http://localhost:${port}/login`);
  await page.waitForLoadState('networkidle');

  await page.click('button[type="submit"]');
  await page.waitForURL(`**/dashboard`, { timeout: 10000 }).catch(() => {});

  // Go to farming logs
  await page.goto(`http://localhost:${port}/agriculture/logs`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);

  // Switch to Bàn Giám Sát PHI
  const phiTab = page.locator('button:has-text("Bàn Giám Sát PHI")');
  await phiTab.click();
  await page.waitForTimeout(1000);

  // Scroll down a bit
  await page.evaluate(() => window.scrollBy(0, 450));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/phi_tab_content.png', fullPage: false });

  // Switch to Tất Cả Nhật Ký
  const allLogsTab = page.locator('button:has-text("Tất Cả Nhật Ký")');
  await allLogsTab.click();
  await page.waitForTimeout(1000);

  // Scroll down to see table rows and action buttons
  await page.evaluate(() => window.scrollBy(0, 450));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/table_tab_content.png', fullPage: false });

  console.log('Scrolled screenshots captured.');
});
