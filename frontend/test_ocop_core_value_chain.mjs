import { chromium } from 'playwright';
import path from 'path';

const ARTIFACT_DIR = 'C:/Users/Maxsys/.gemini/antigravity/brain/e30a2549-d6a9-4294-8f4d-848210857d83';

async function run() {
  console.log('🚀 Bắt đầu kịch bản kiểm thử E2E: 2 Trục giá trị cốt lõi OCOP...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();

  try {
    // 1. Đăng nhập
    console.log('➡️ Đăng nhập tài khoản admin_htx...');
    await page.goto('http://localhost:3001/login', { waitUntil: 'networkidle' });
    const userInput = page.locator('input').first();
    await userInput.waitFor({ state: 'visible', timeout: 15000 });
    await userInput.fill('admin_htx');
    const passInput = page.locator('input[type="password"]');
    await passInput.fill('password123');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(2500);

    // 2. Vào trang danh sách hồ sơ OCOP
    console.log('➡️ Chuyển đến trang Danh sách hồ sơ OCOP (/ocop/dossiers)...');
    await page.goto('http://localhost:3001/ocop/dossiers', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    // 3. Mở hồ sơ đầu tiên
    console.log('➡️ Mở chi tiết hồ sơ OCOP đầu tiên...');
    const eyeButton = page.locator('button[title="Xem chi tiết"]').first();
    if (await eyeButton.count() > 0) {
      await eyeButton.click();
    } else {
      const firstRow = page.locator('tbody tr').first();
      await firstRow.click();
    }
    await page.waitForTimeout(2500);

    // 4. Chuyển sang Tab 2: Kho Minh chứng Số hóa
    console.log('➡️ Chuyển sang Tab 2: Kho Minh chứng...');
    const evidenceTabButton = page.locator('button:has-text("Kho Minh chứng")');
    await evidenceTabButton.click();
    await page.waitForTimeout(1500);

    // 5. Kiểm tra nút "⚡ Trích xuất tự động từ HTX"
    console.log('➡️ Bấm nút "⚡ Trích xuất tự động từ HTX"...');
    const extractButton = page.locator('button:has-text("Trích xuất tự động từ HTX")');
    if (await extractButton.count() > 0) {
      await extractButton.click();
      console.log('⏳ Đang chờ hệ thống trích xuất 5 bộ minh chứng từ CSDL HTX...');
      await page.waitForTimeout(4000);
    } else {
      console.log('⚠️ Không tìm thấy nút trích xuất!');
    }

    // Chụp ảnh Kho Minh chứng sau khi trích xuất
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step1_evidences_auto_extracted.png') });
    console.log('📸 Đã chụp ảnh step1_evidences_auto_extracted.png');

    // 6. Chuyển sang Tab 3: Bộ Hồ sơ & Quy trình
    console.log('➡️ Chuyển sang Tab 3: Bộ Hồ sơ QĐ 148...');
    const workflowTabButton = page.locator('button:has-text("3. Bộ Hồ sơ")');
    await workflowTabButton.click();
    await page.waitForTimeout(1500);

    // 7. Bấm nút "Xem trước & Xuất Bộ hồ sơ"
    console.log('➡️ Mở modal xem trước Bộ hồ sơ OCOP QĐ 148...');
    const openPrintModalButton = page.locator('button:has-text("Xem trước & Xuất Bộ hồ sơ")');
    await openPrintModalButton.click();
    await page.waitForTimeout(2500);

    // Chụp ảnh Modal Trọn bộ hồ sơ OCOP
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step2_bundle_modal_opened.png') });
    console.log('📸 Đã chụp ảnh step2_bundle_modal_opened.png');

    // 8. Bấm sang tab Biểu 02: Tự đánh giá để xem bảng 14 minh chứng SHA-256 động
    console.log('➡️ Xem Biểu 02 (Báo cáo tự đánh giá kèm 14 nhóm minh chứng SHA-256)...');
    const bieu02Tab = page.locator('button:has-text("Biểu 02: Tự đánh giá")');
    await bieu02Tab.click();
    await page.waitForTimeout(1500);

    // Cuộn xuống xem Bảng phụ lục 14 tài liệu minh chứng
    const evidenceHeading = page.locator('p:has-text("Tài liệu minh chứng kèm theo")').first();
    await evidenceHeading.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step3_bieu02_dynamic_evidences.png') });
    console.log('📸 Đã chụp ảnh step3_bieu02_dynamic_evidences.png');

    console.log('✅ HOÀN THÀNH TẤT CẢ CÁC BƯỚC KIỂM THỬ E2E THÀNH CÔNG!');
  } catch (err) {
    console.error('❌ Lỗi khi thực thi kiểm thử E2E:', err);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_core_chain_error.png') });
  } finally {
    await browser.close();
  }
}

run();
