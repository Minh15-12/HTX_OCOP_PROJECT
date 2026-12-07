import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth } from './helpers/e2eAuthHelper';

test.describe('Phase 1-4 Mobile UX, Public QR 404 & OCOP QD 1489 Smoke E2E', () => {
  test('1. Mobile 375x812: HTX_MEMBER (xavien01) accesses Field Log Entry without fixed sidebar squeezing layout', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const auth = await getE2EAuth(request, 'xavien01');
    await injectE2EAuth(page, auth);

    await page.goto('/agriculture/field-entry');
    await page.waitForLoadState('networkidle');
    await expect(page).not.toHaveURL(/\/auth\/login/);

    const mainBox = await page.locator('main').first().boundingBox();
    expect(mainBox).not.toBeNull();
    expect(mainBox!.width).toBeGreaterThanOrEqual(320);
  });

  test('2. Public QR 404: Non-existent lot code stays on /trace without redirecting to /auth/login', async ({ page }) => {
    await page.goto('/trace/MA-LO-KHONG-TON-TAI-999');
    await page.waitForLoadState('networkidle');
    await expect(page).not.toHaveURL(/\/auth\/login/);
    await expect(page.locator('body')).toContainText(/Không tìm thấy|404|Truy xuất/i);
  });

  test('3. OCOP CriteriaPage displays dynamic QD 1489 selector, live scores, and 2 council levels without District tier', async ({
    page,
    request,
  }) => {
    const auth = await getE2EAuth(request, 'admin_htx');
    await injectE2EAuth(page, auth);
    await page.goto('/ocop/criteria');
    await page.waitForLoadState('networkidle');

    const versionSelect = page.locator('select[aria-label="Chọn phiên bản bộ tiêu chí"]');
    await expect(versionSelect).toBeVisible();
    await expect(versionSelect).toContainText('OCOP-QD1489-2025-FRESH');
    await expect(page.locator('body')).toContainText('Tối đa 10 điểm');
    await expect(page.locator('body')).not.toContainText('Hội đồng cấp Huyện');
  });
});
