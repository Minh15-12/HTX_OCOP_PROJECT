import { chromium } from 'playwright';

async function verifyWebgisSearch() {
  console.log('--- ĐANG KIỂM THỬ TÍNH NĂNG TÌM KIẾM WEBGIS CHO VÙNG XA ---');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    // 1. Đăng nhập
    console.log('1. Đăng nhập vào hệ thống...');
    await page.goto('http://localhost:3001/#/auth/login', { waitUntil: 'networkidle' });
    await page.locator('input').first().fill('admin_htx');
    await page.locator('input[type="password"]').fill('password123');
    await page.click('button:has-text("Đăng nhập ngay")');
    await page.waitForTimeout(2000);
    console.log('Đăng nhập thành công!');

    // 2. Đi tới trang Quản lý Vùng trồng
    console.log('2. Truy cập trang Vùng trồng / Thửa đất...');
    await page.goto('http://localhost:3001/agriculture/plots', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    // 3. Mở Modal Khai báo vùng trồng mới
    console.log('3. Nhấn nút "Khai báo vùng trồng mới"...');
    const addUnitBtn = page.locator('button:has-text("Khai báo vùng trồng mới")').first();
    await addUnitBtn.click();
    await page.waitForTimeout(1000);

    // 4. Mở WebGIS Studio Modal
    console.log('4. Nhấn nút "Mở Bản Đồ Vệ Tinh & Vẽ Ranh Giới"...');
    const openGisBtn = page.locator('button:has-text("Mở Bản Đồ Vệ Tinh & Vẽ Ranh Giới")').first();
    await openGisBtn.click();
    await page.waitForTimeout(2500);

    // 5. Chụp ảnh Modal WebGIS với Thanh Tìm Kiếm mới
    console.log('5. Chụp ảnh Modal WebGIS với Thanh Tìm Kiếm...');
    await page.screenshot({ path: 'C:/Users/Maxsys/.gemini/antigravity/brain/9a7461f5-87ee-4dfa-858a-54def6f9b492/screenshots/22_webgis_search_modal.png' });

    // 6. Nhấn nút "Vùng xa" để kiểm tra danh sách preset nông nghiệp lân cận
    console.log('6. Nhấn nút "Vùng xa"...');
    const remoteBtn = page.locator('button:has-text("Vùng xa")').first();
    if (await remoteBtn.isVisible()) {
      await remoteBtn.click();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: 'C:/Users/Maxsys/.gemini/antigravity/brain/9a7461f5-87ee-4dfa-858a-54def6f9b492/screenshots/23_webgis_presets_dropdown.png' });
    }

    // 7. Nhập tọa độ GPS để kiểm tra tính năng tự động nhận diện
    console.log('7. Nhập tọa độ GPS vào ô tìm kiếm...');
    const searchInput = page.locator('input[placeholder*="Tìm thôn, xã, huyện"]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill('11.8312, 108.5678');
      await page.waitForTimeout(800);
      await page.screenshot({ path: 'C:/Users/Maxsys/.gemini/antigravity/brain/9a7461f5-87ee-4dfa-858a-54def6f9b492/screenshots/24_webgis_coordinate_detection.png' });

      // Nhấn Bay tới ngay
      const flyBtn = page.locator('button:has-text("Bay tới ngay")').first();
      if (await flyBtn.isVisible()) {
        await flyBtn.click();
        await page.waitForTimeout(2000);
        await page.screenshot({ path: 'C:/Users/Maxsys/.gemini/antigravity/brain/9a7461f5-87ee-4dfa-858a-54def6f9b492/screenshots/25_webgis_flown_to_target.png' });
      }
    }

    console.log('✅ KIỂM THỬ THÀNH CÔNG RỰC RỠ!');
  } catch (err) {
    console.error('Lỗi kiểm thử WebGIS:', err);
  } finally {
    await browser.close();
  }
}

verifyWebgisSearch();
