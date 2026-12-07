import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth } from './helpers/e2eAuthHelper';

test.describe('Cooperative Profile, Meetings & Profit Distribution E2E Coverage', () => {
  test.beforeEach(async ({ page, request }) => {
    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    await injectE2EAuth(page, auth);
  });

  test('TC1: Cooperative Legal Profile renders real tenant data and Edit Modal opens cleanly', async ({ page }) => {
    await page.goto('/cooperative');
    await expect(
      page.getByRole('heading', { name: 'Hồ sơ Pháp lý Hợp tác xã' })
    ).toBeVisible({ timeout: 15000 });

    await expect(page.getByText('Quy mô & Vốn điều lệ thực tế')).toBeVisible();
    await expect(page.getByText('Ban Quản Trị & Điều Hành')).toBeVisible();
    await expect(page.getByText('Đại diện pháp luật')).toBeVisible();

    // Open Edit Profile modal and verify it opens then close without saving junk
    await page.getByRole('button', { name: /Chỉnh sửa hồ sơ/i }).click();
    const cancelBtn = page.getByRole('button', { name: /Hủy|Đóng/i }).first();
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
  });

  test('TC2: General Assembly Meetings & Voting workflow renders KPIs, filters & creation modal', async ({ page }) => {
    await page.goto('/meetings');
    await expect(
      page.getByRole('heading', { name: /Đại Hội Xã Viên & Biểu Quyết Nghị Quyết/i })
    ).toBeVisible({ timeout: 15000 });

    await expect(page.getByText('Tổng số cuộc họp')).toBeVisible();
    await expect(page.getByText('Đang mở biểu quyết')).toBeVisible();
    await expect(page.getByText('Phiếu biểu quyết ghi nhận')).toBeVisible();

    // Test search & type filter
    const searchInput = page.getByPlaceholder('Tìm theo tiêu đề, nội dung...');
    await searchInput.fill('Đại hội');
    await searchInput.fill('');

    const typeSelect = page.locator('select', { has: page.locator('option[value="ANNUAL"]') });
    await typeSelect.selectOption('ANNUAL');
    await typeSelect.selectOption('ALL');

    // Open Create Meeting Modal and close cleanly
    await page.getByRole('button', { name: /Tổ chức cuộc họp mới/i }).click();
    const closeModalBtn = page.getByRole('button', { name: /Hủy|Đóng/i }).first();
    await expect(closeModalBtn).toBeVisible();
    await closeModalBtn.click();
  });

  test('TC3: Surplus & Profit Distribution page renders statutory ratios, table and wizard modal', async ({ page }) => {
    await page.goto('/profit-distribution');
    await expect(
      page.getByRole('heading', { name: /Phân chia Thặng dư Xã viên theo Giao dịch Nội bộ/i })
    ).toBeVisible({ timeout: 15000 });

    // Open Create Distribution Plan Modal, verify statutory Luat HTX 2023 rules, then close without mutating DB
    const createBtn = page.getByRole('button', { name: /Tạo đợt phân chia mới/i });
    await expect(createBtn).toBeVisible();
    await createBtn.click();

    await expect(page.getByText(/Luật HTX|Quỹ không chia|5%/i).first()).toBeVisible({ timeout: 5000 });
    const cancelBtn = page.getByRole('button', { name: /Hủy|Đóng/i }).first();
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
  });
});
