import { chromium } from 'playwright';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\Maxsys\\.gemini\\antigravity\\brain\\e30a2549-d6a9-4294-8f4d-848210857d83';
const BASE_URL = 'http://localhost:3001';

async function run() {
  console.log('=== BẮT ĐẦU TEST XÓA HỒ SƠ OCOP ===');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();

  try {
    // 1. Đăng nhập
    console.log('1. Đăng nhập hệ thống...');
    await page.goto(`${BASE_URL}/auth/login`, { waitUntil: 'networkidle' });
    await page.locator('input').first().fill('admin_htx');
    await page.locator('input[type="password"]').fill('password123');
    await page.click('button:has-text("Đăng nhập ngay")');
    await page.waitForURL('**/dashboard', { timeout: 15000 });
    console.log('✓ Đăng nhập thành công.');

    // 2. Vào trang danh sách hồ sơ OCOP (/ocop/dossiers)
    console.log('2. Điều hướng tới /ocop/dossiers...');
    await page.goto(`${BASE_URL}/ocop/dossiers`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    // 3. Chụp ảnh danh sách hồ sơ có nút xóa
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'dossiers_with_delete_button.png') });
    console.log('✓ Đã chụp ảnh dossiers_with_delete_button.png');

    // 4. Tìm các nút xóa có thể click được (không disabled)
    const deleteButtons = page.locator('button[title="Xóa hồ sơ OCOP"]:not([disabled])');
    const deleteCount = await deleteButtons.count();
    console.log(`Tìm thấy ${deleteCount} hồ sơ có thể xóa (Bản nháp / Đang tự đánh giá).`);

    if (deleteCount > 0) {
      // Bấm nút xóa đầu tiên
      console.log('5. Bấm nút xóa hồ sơ bản nháp...');
      await deleteButtons.first().click();
      await page.waitForTimeout(800);

      // Chụp ảnh Modal xác nhận xóa
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'delete_modal_open.png') });
      console.log('✓ Đã chụp ảnh delete_modal_open.png');

      // Bấm Xác nhận xóa
      console.log('6. Xác nhận xóa hồ sơ...');
      const confirmDeleteBtn = page.locator('button:has-text("Xác nhận xóa")');
      await confirmDeleteBtn.click();
      await page.waitForTimeout(2000);

      // Chụp ảnh sau khi xóa
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'dossiers_after_delete.png') });
      console.log('✓ Đã chụp ảnh dossiers_after_delete.png');
    }

    console.log('=== TEST XÓA HỒ SƠ HOÀN TẤT THÀNH CÔNG ===');
  } catch (err) {
    console.error('Lỗi khi test:', err);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'delete_error.png') });
  } finally {
    await browser.close();
  }
}

run();
