import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth } from './helpers/e2eAuthHelper';

test.describe('Finance, OCOP Create Wizard, Evidences, Reports, Audit & Settings E2E Coverage', () => {
  test.beforeEach(async ({ page, request }) => {
    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    await injectE2EAuth(page, auth);
  });

  test('TC1: Finance Cashbook, Debts Aging & Harvest Settlements tabs render KPIs and workflows', async ({ page }) => {
    await page.goto('/finance');
    await expect(
      page.getByRole('heading', { name: /Quản trị Dòng tiền, Công nợ & Quyết toán Mùa vụ/i })
    ).toBeVisible({ timeout: 15000 });

    await expect(page.getByText('Tổng thu tiền vào quỹ')).toBeVisible();
    await expect(page.getByText('Tổng chi tiền ra quỹ')).toBeVisible();
    await expect(page.getByText('Tồn quỹ khả dụng')).toBeVisible();
    await expect(page.getByText('Nợ phải thu xã viên')).toBeVisible();

    await page.getByRole('button', { name: /Công nợ Phải thu \/ Phải trả/i }).click();
    await page.getByRole('button', { name: /Quyết toán & Cấn trừ Thu mua/i }).click();
    await page.getByRole('button', { name: /Sổ quỹ Thu - Chi/i }).click();
  });

  test('TC2: OCOP Dossier Creation Wizard progresses through Steps 1-5 using Quick-Picker without DB pollution', async ({ page }) => {
    await page.goto('/ocop/dossiers/new');
    await expect(
      page.getByRole('heading', { name: /Chuẩn bị Hồ sơ Phân hạng OCOP/i })
    ).toBeVisible({ timeout: 15000 });

    // Step 1 -> Step 2
    await page.getByRole('button', { name: /Tiếp tục Bước 2: Sản phẩm OCOP/i }).click();
    await expect(page.getByRole('button', { name: /Chọn Nhanh Từ Danh Mục HTX/i })).toBeVisible();

    // Open Quick-Picker modal and pick the first seeded product
    await page.getByRole('button', { name: /Chọn Nhanh Từ Danh Mục HTX/i }).click();
    await expect(
      page.getByRole('heading', { name: /Chọn Nhanh Từ Danh Mục Sản Phẩm OCOP Của HTX/i })
    ).toBeVisible();

    const pickProductBtn = page.getByRole('button', { name: 'Chọn sản phẩm này vào hồ sơ OCOP' }).first();
    await expect(pickProductBtn).toBeVisible({ timeout: 10000 });
    await pickProductBtn.click();

    // Step 2 -> Step 3 -> Step 4 -> Step 5 Confirm Preview
    const nextStep3Btn = page.getByRole('button', { name: /Tiếp tục Bước 3: Hồ sơ minh chứng/i });
    await expect(nextStep3Btn).toBeEnabled({ timeout: 8000 });
    await nextStep3Btn.click();

    const nextStep4Btn = page.getByRole('button', { name: /Tiếp tục Bước 4 \(Tự chấm điểm\)/i });
    await expect(nextStep4Btn).toBeVisible();
    await nextStep4Btn.click();

    const nextStep5Btn = page.getByRole('button', { name: /Tiếp tục Bước 5 \(Xác nhận\)/i });
    await expect(nextStep5Btn).toBeVisible();
    await nextStep5Btn.click();
    await expect(page.getByRole('button', { name: /Hoàn tất|Nộp|Lưu/i }).first()).toBeVisible({ timeout: 8000 });
  });

  test('TC3: OCOP Evidences Vault, Evaluation, Decisions & OCOP Reports pages render cleanly', async ({ page }) => {
    await page.goto('/ocop/evidences');
    await expect(page.getByRole('heading', { name: 'Kho minh chứng số' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Làm mới/i }).click();

    await page.goto('/ocop/reports');
    await expect(
      page.getByRole('heading', { name: /Trung tâm Báo cáo & Phân tích Sẵn sàng OCOP/i })
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Tổng số hồ sơ OCOP')).toBeVisible();

    // Authorized Council direct routes
    await page.goto('/ocop/evaluation');
    await expect(
      page.getByRole('heading', { name: /Hội Đồng Đánh Giá & Phân Hạng OCOP/i })
    ).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Chấm Điểm Độc Lập/i }).click();
    await page.getByRole('button', { name: /Tổng Hợp & Hạ Sao/i }).click();
    await page.getByRole('button', { name: /Phiên Đánh Giá/i }).click();

    await page.goto('/ocop/decisions');
    await expect(
      page.getByRole('heading', { name: /Quyết Định Công Nhận & Giấy Chứng Nhận OCOP/i })
    ).toBeVisible({ timeout: 15000 });
  });

  test('TC4: Reports Center (incl. BCTC TT 71/2024), Audit SHA-256 Chain Verify & System Settings 7 Tabs', async ({ page }) => {
    // 1. Reports Center
    await page.goto('/reports');
    await expect(
      page.getByRole('heading', { name: /Trung tâm Báo cáo - Thống kê Hoạt động HTX & OCOP/i })
    ).toBeVisible({ timeout: 15000 });

    const reportTabs = [
      /Báo Cáo Xã Viên & Vốn Góp/i,
      /Sổ Quỹ Tiền Mặt & Dòng Tiền/i,
      /BCTC \(TT 71\/2024\)/i,
      /Mùa Vụ & An Toàn Canh Tác/i,
      /Tiến Độ Đánh Giá & Xếp Hạng OCOP/i,
    ];
    for (const label of reportTabs) {
      await page.getByRole('button', { name: label }).click();
    }

    // 2. Audit Trail & SHA-256 Chain Verification Modal
    await page.goto('/audit');
    await expect(
      page.getByRole('heading', { name: /Nhật ký Hệ thống Audit Trail \(SHA-256\)/i })
    ).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /Kiểm tra toàn vẹn chuỗi Hash/i }).click();
    const closeVerifyBtn = page.getByRole('button', { name: /Đóng|Hoàn tất|Hủy/i }).first();
    await expect(closeVerifyBtn).toBeVisible({ timeout: 8000 });
    await closeVerifyBtn.click();

    // 3. System Settings (7 tabs)
    await page.goto('/system/settings');
    await expect(page.getByRole('heading', { name: 'Cài đặt hệ thống' })).toBeVisible({ timeout: 15000 });

    const settingsTabs = [
      'Mô hình Liên hiệp / Chi nhánh',
      'Cấu hình nghiệp vụ',
      'Vai trò & Phân quyền',
      'Người dùng',
      'Nhật ký hệ thống',
      'Sao lưu & Phục hồi',
      'Tổng quan',
    ];
    for (const label of settingsTabs) {
      await page.getByRole('button', { name: label }).click();
    }
  });
});
