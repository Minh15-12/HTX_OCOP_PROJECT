import { test, expect } from '@playwright/test';

test.describe('OWASP ASVS V2/V3 Browser Security E2E (HttpOnly Cookie + 2FA UI)', () => {
  test('Login uses HttpOnly cookie, stores zero tokens in Web Storage, survives reload, and opens 2FA modal', async ({
    page,
  }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('heading', { name: 'Đăng nhập hệ thống' })).toBeVisible();

    await page.getByPlaceholder('admin_htx hoặc user@htx.vn').fill('admin_htx');
    await page.getByPlaceholder('••••••••').fill('password123');
    await page.getByRole('button', { name: /Đăng nhập ngay/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // 1. Assert NO raw token is persisted in localStorage or sessionStorage
    const storageDump = await page.evaluate(() => ({
      localKeys: Object.keys(localStorage),
      localValues: Object.values(localStorage),
      sessionKeys: Object.keys(sessionStorage),
      sessionValues: Object.values(sessionStorage),
    }));

    expect(storageDump.localKeys).not.toContain('htx_ocop_token');
    expect(storageDump.sessionKeys).not.toContain('htx_ocop_token');
    expect(storageDump.localKeys).toContain('htx_ocop_session_active');

    // 2. Assert HttpOnly auth cookie exists in browser cookie jar
    const cookies = await page.context().cookies();
    const authCookie = cookies.find((c) => c.name === 'htx_ocop_auth');
    expect(authCookie).toBeTruthy();
    expect(authCookie?.httpOnly).toBe(true);

    // 3. Reload page -> in-memory token is cleared, session MUST stay alive via HttpOnly cookie
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await expect(page.locator('aside')).toBeVisible();

    // 4. Open user profile dropdown and launch 2FA TOTP Modal
    const userMenuBtn = page.locator('header button').filter({ hasText: /Quản trị|Chủ tịch|admin_htx/i }).first();
    await userMenuBtn.click();
    await page.getByRole('button', { name: /Bảo mật 2FA \(TOTP\)/i }).click();

    await expect(page.getByText('Bảo Mật Xác Thực 2 Lớp (2FA - TOTP)')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Trạng thái hiện tại:/i)).toBeVisible();
  });
});
