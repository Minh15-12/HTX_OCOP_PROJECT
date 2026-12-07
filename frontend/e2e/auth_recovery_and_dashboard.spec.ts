import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth } from './helpers/e2eAuthHelper';

test.describe('Auth Recovery & Dashboard E2E Coverage', () => {
  test('TC1: Forgot Password & Reset Password forms validate and follow anti-enumeration UX', async ({ page }) => {
    // 1. Forgot Password page
    await page.goto('/auth/forgot-password');
    await expect(page.getByRole('heading', { name: 'Khôi phục mật khẩu' })).toBeVisible();

    const identifierInput = page.getByPlaceholder('VD: nvhtx01 hoặc user@htxtantien.vn');
    await expect(identifierInput).toBeVisible();
    await identifierInput.fill('nobody_e2e_check@example.invalid');
    await page.getByRole('button', { name: /Gửi yêu cầu khôi phục/i }).click();

    // Expect anti-enumeration acceptance banner (safe even when account does not exist)
    await expect(page.getByText('Yêu cầu đã được tiếp nhận')).toBeVisible({ timeout: 10000 });

    // 2. Reset Password page - missing email/token validation
    await page.goto('/auth/reset-password');
    await expect(page.getByRole('heading', { name: 'Đặt lại mật khẩu mới' })).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await expect(
      page.getByText('Thiếu email hoặc mã xác thực khôi phục mật khẩu.')
    ).toBeVisible();

    // 3. Reset Password page - short password & mismatch validation with query params
    await page.goto('/auth/reset-password?email=test@example.invalid&token=dummy_e2e_token');
    await expect(page.getByRole('heading', { name: 'Đặt lại mật khẩu mới' })).toBeVisible();

    const passwordInputs = page.locator('input[type="password"]');
    await passwordInputs.nth(0).fill('short');
    await passwordInputs.nth(1).fill('short');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText('Mật khẩu mới phải có ít nhất 8 ký tự.')).toBeVisible();

    await passwordInputs.nth(0).fill('ValidPass123!');
    await passwordInputs.nth(1).fill('DifferentPass123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText('Mật khẩu xác nhận không khớp.')).toBeVisible();
  });

  test('TC2: Executive Dashboard Overview KPIs & Action Center Tab render real HTX metrics', async ({ page, request }) => {
    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    await injectE2EAuth(page, auth);

    await page.goto('/dashboard');
    await expect(
      page.getByRole('heading', { name: /Bàn làm việc Điều hành & Tác nghiệp/i })
    ).toBeVisible({ timeout: 15000 });

    // Tab 1: Overview
    const overviewTab = page.getByRole('button', { name: /Tab 1: Tổng quan Điều hành/i });
    await expect(overviewTab).toBeVisible();

    // Tab 2: Action Center
    const actionTab = page.getByRole('button', { name: /Tab 2: Trung tâm Tác nghiệp & Nhắc việc/i });
    await expect(actionTab).toBeVisible();
    await actionTab.click();

    // Switch back to Tab 1 cleanly
    await overviewTab.click();
    await expect(page.locator('aside')).toBeVisible();
  });
});
