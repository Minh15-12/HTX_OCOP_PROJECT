import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth } from './helpers/e2eAuthHelper';

test.describe('OCOP Merged Split-View, Dynamic Criteria & Clone Verification', () => {
  test('TC-E2E-01: CriteriaPage version switcher and Clone modal for SYSTEM_ADMIN', async ({
    page,
    request,
  }) => {
    const apiErrors: string[] = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/v1/') && res.status() >= 500) {
        apiErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    const auth = await getE2EAuth(request, 'sys_admin', 'password123');
    await injectE2EAuth(page, auth);

    await page.goto('/ocop/criteria');
    await page.waitForLoadState('networkidle');

    const versionSelect = page.locator('select[aria-label="Chọn phiên bản bộ tiêu chí"]');
    await expect(versionSelect).toBeVisible({ timeout: 10000 });
    const optionCount = await versionSelect.locator('option').count();
    expect(optionCount).toBeGreaterThan(0);

    // Open Clone modal
    const cloneBtn = page.getByRole('button', { name: /Nhân bản \(Clone\)/i });
    await expect(cloneBtn).toBeVisible();
    await cloneBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Nhân bản Phiên bản Bộ tiêu chí')).toBeVisible();

    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(dialog).toBeHidden();
    expect(apiErrors).toEqual([]);
  });

  test('TC-E2E-02: DossierSelfEvalTab Split-View & URGENT / DISCREPANCY filters', async ({
    page,
    request,
  }) => {
    const apiErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().includes('/api/v1/') && res.status() >= 500) {
        apiErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    await injectE2EAuth(page, auth);

    await page.goto('/ocop/dossiers');
    await page.waitForLoadState('networkidle');

    const detailBtn = page.locator('tbody tr button[title="Xem chi tiết"]').first();
    await expect(detailBtn).toBeVisible({ timeout: 10000 });
    await detailBtn.click();
    await page.waitForLoadState('networkidle');

    // Verify new split-view panel & filter buttons exist
    await expect(page.getByText('Trình xem Minh chứng Gắn liền (Split-View)')).toBeVisible({
      timeout: 10000,
    });

    const urgentFilterBtn = page.getByRole('button', { name: /Cần xem gấp/i });
    const discrepancyFilterBtn = page.getByRole('button', { name: /Chênh lệch gợi ý/i });
    const allFilterBtn = page.getByRole('button', { name: /^Tất cả \(/i });

    await expect(urgentFilterBtn).toBeVisible();
    await expect(discrepancyFilterBtn).toBeVisible();
    await expect(allFilterBtn).toBeVisible();

    // Test switching filters
    await urgentFilterBtn.click();
    await discrepancyFilterBtn.click();
    await allFilterBtn.click();

    // Click an inline evidence preview button (Eye icon) or quick-open button in Split-View
    const eyeBtn = page.locator('button[title="Bấm để xem văn bản số hóa bên khung phải"]').first();
    if (await eyeBtn.isVisible()) {
      await eyeBtn.click();
      await expect(page.locator('button[title="Đóng khung xem trước"]')).toBeVisible({
        timeout: 8000,
      });
      await page.locator('button[title="Đóng khung xem trước"]').click();
      await expect(page.getByText('Trình xem Minh chứng Gắn liền (Split-View)')).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(apiErrors).toEqual([]);
  });
});
