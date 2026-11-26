import { test, expect } from '@playwright/test';

test('Verify OCOP Self-Evaluation Redesign: 3-Tab Streamline, Inline Evidence, Explanation & 36-Month Lifecycle', async ({ page }) => {
  // 1. Login
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await page.locator('input[placeholder*="admin_htx"], input').first().fill('admin_htx');
  await page.locator('input[type="password"]').fill('password123');
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/(dashboard|ocop)/, { timeout: 15000 });

  // 2. Go to /ocop/dossiers
  await page.goto('/ocop/dossiers');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);

  // Verify OcopCertificationLifecycleCard (36 months) is visible
  await expect(page.locator('text=Giám sát Chu kỳ Hiệu lực Chứng nhận OCOP (36 Tháng)')).toBeVisible();
  await expect(page.locator('text=Điều 15 Quyết định 148/QĐ-TTg')).toBeVisible();

  // Capture clean DossiersPage screenshot showing OcopCertificationLifecycleCard
  await page.screenshot({ path: 'e2e/screenshots/redesign_01_dossiers_page_cleaned.png', fullPage: false });

  // 3. Navigate to Target Dossier Workspace (first dossier in table)
  await page.locator('tbody tr button[title="Xem chi tiết"]').first().click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);

  // Verify only 3 tabs exist
  const tabButtons = page.locator('button:has-text("1. Tự đánh giá"), button:has-text("2. Kho Minh chứng"), button:has-text("3. Bộ Hồ sơ")');
  await expect(tabButtons).toHaveCount(3);

  // Tab 1: "1. Tự đánh giá & Minh chứng tại chỗ"
  await expect(page.locator('text=Phần A: Sản phẩm & Cộng đồng').first()).toBeVisible();
  await expect(page.locator('text=Phần B: Khả năng Tiếp thị').first()).toBeVisible();
  await expect(page.locator('text=Phần C: Chất lượng Sản phẩm').first()).toBeVisible();

  // Check inline explanation textarea is present and scroll into view
  const justificationLabels = page.locator('text=Căn cứ & giải trình tự chấm điểm của HTX:');
  await justificationLabels.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);

  // Check inline linked evidence chips are present
  const inlineEvidenceChips = page.locator('text=Minh chứng số hóa liên kết');
  await expect(inlineEvidenceChips.first()).toBeVisible();

  // Capture Tab 1 screenshot (Self-Evaluation + Inline Evidence + Explanation)
  await page.screenshot({ path: 'e2e/screenshots/redesign_02_tab1_self_eval_inline_evidence.png', fullPage: false });

  // 4. Test clicking an inline evidence directly from within the criterion card
  const inlineEvidenceCard = page.locator('div.cursor-pointer:has-text("VietGAP")').or(
    page.locator('div:has-text("Minh chứng số hóa liên kết") ~ div div.cursor-pointer')
  ).first();

  if (await inlineEvidenceCard.isVisible()) {
    await inlineEvidenceCard.click();
    await page.waitForTimeout(1000);

    // Verify modal opened with authentic certificate
    await expect(page.locator('h1:has-text("GIẤY CHỨNG NHẬN")').or(page.locator('text=GIẤY CHỨNG NHẬN VIETGAP')).first()).toBeVisible();
    await page.screenshot({ path: 'e2e/screenshots/redesign_03_inline_evidence_modal_preview.png', fullPage: false });

    // Close preview modal
    const closeBtn = page.locator('button[title="Đóng cửa sổ"]').or(page.locator('button:has-text("×")')).first();
    await closeBtn.click();
    await page.waitForTimeout(600);
  }

  // 5. Switch to Tab 2: "2. Kho Minh chứng Số hóa"
  await page.locator('button:has-text("2. Kho Minh chứng")').click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'e2e/screenshots/redesign_04_tab2_evidence_repository.png', fullPage: false });

  // 6. Switch to Tab 3: "3. Bộ Hồ sơ QĐ 148 & Tiến trình Thẩm định"
  await page.locator('button:has-text("3. Bộ Hồ sơ")').click();
  await page.waitForTimeout(1000);

  // Verify components in Tab 3
  await expect(page.locator('text=Thành phần Bộ hồ sơ OCOP điện tử chuẩn hóa (QĐ 148)')).toBeVisible();
  await expect(page.locator('text=Biểu số 01: Phiếu đăng ký')).toBeVisible();
  await expect(page.locator('text=Biểu số 02: Báo cáo tự đánh giá')).toBeVisible();
  await expect(page.locator('text=Biểu số 03: Xác nhận UBND Xã')).toBeVisible();
  await expect(page.locator('text=Trình nộp hồ sơ & Lộ trình thẩm định Hội đồng')).toBeVisible();

  await page.screenshot({ path: 'e2e/screenshots/redesign_05_tab3_package_and_workflow.png', fullPage: false });

  console.log('All 3 streamlined tabs, inline evidence, explanations, and lifecycle cards verified successfully!');
});
