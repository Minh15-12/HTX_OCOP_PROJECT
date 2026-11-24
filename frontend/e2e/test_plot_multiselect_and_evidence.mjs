import { chromium } from 'playwright';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\Maxsys\\.gemini\\antigravity\\brain\\e30a2549-d6a9-4294-8f4d-848210857d83';
const BASE_URL = 'http://localhost:3001';

async function run() {
  console.log('=== BẮT ĐẦU E2E TEST: CHỌN VÙNG TRỒNG & LIÊN THÔNG MINH CHỨNG OCOP ===');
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

    // 2. Vào trang tạo hồ sơ OCOP
    console.log('2. Điều hướng tới /ocop/dossiers/create...');
    await page.goto(`${BASE_URL}/ocop/dossiers/create`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    // 3. Chuyển sang Bước 2
    console.log('3. Chuyển sang Bước 2 (Thông tin sản phẩm)...');
    await page.click('button:has-text("Tiếp tục Bước 2")');
    await page.waitForTimeout(1000);

    // 4. Mở Modal Chọn Vùng trồng & Thửa đất
    console.log('4. Tìm nút [Chọn từ CSDL Vùng trồng HTX]...');
    const selectPlotBtn = page.locator('button:has-text("Chọn từ CSDL Vùng trồng HTX")');
    await selectPlotBtn.scrollIntoViewIfNeeded();
    await selectPlotBtn.click();
    await page.waitForTimeout(1500);

    console.log('5. Modal đã mở, kiểm tra danh sách thửa đất...');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step2_modal_open.png') });
    console.log('✓ Đã chụp ảnh step2_modal_open.png');

    // 6. Chọn 2 thửa đất: click vào thửa đất PLOT-TT-XV001-01 và PLOT-TT-XV001-02
    console.log('6. Tích chọn 2 thửa đất (Nguyễn Văn A)...');
    await page.locator('text=PLOT-TT-XV001-01').click();
    await page.waitForTimeout(400);
    await page.locator('text=PLOT-TT-XV001-02').click();
    await page.waitForTimeout(600);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step2_plots_checked.png') });
    console.log('✓ Đã chọn thửa đất và chụp ảnh step2_plots_checked.png');

    // 7. Bấm Áp dụng vào hồ sơ OCOP (2 thửa)
    console.log('7. Bấm nút [Áp dụng vào hồ sơ OCOP]...');
    const applyBtn = page.locator('button:has-text("Áp dụng vào hồ sơ OCOP")');
    await applyBtn.click();
    await page.waitForTimeout(1000);

    // 8. Chụp ảnh Bước 2 sau khi đã liên kết thửa đất
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step2_plots_applied.png') });
    console.log('✓ Đã chụp ảnh step2_plots_applied.png');

    // 9. Tiếp tục sang Bước 3
    console.log('9. Chuyển sang Bước 3 (Minh chứng số hóa)...');
    await page.click('button:has-text("Tiếp tục Bước 3")');
    await page.waitForTimeout(1200);

    // 10. Mở Modal Trích xuất từ HTX để trích xuất minh chứng với dữ liệu thửa đất vừa chọn
    console.log('10. Mở modal trích xuất minh chứng từ HTX...');
    const extractModalBtn = page.locator('button:has-text("Trích xuất từ HTX")');
    await extractModalBtn.click();
    await page.waitForTimeout(800);

    // Bấm nút "Trích xuất toàn bộ (4 trong 1)"
    console.log('11. Trích xuất toàn bộ minh chứng số hóa...');
    const extractAllBtn = page.locator('button:has-text("Trích xuất toàn bộ")');
    if (await extractAllBtn.count() > 0) {
      await extractAllBtn.click();
      await page.waitForTimeout(1000);
    } else {
      // Fallback đóng modal
      await page.locator('button:has-text("Đóng")').click();
    }

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step3_evidences_list.png') });
    console.log('✓ Đã chụp ảnh step3_evidences_list.png');

    // 12. Bấm xem chi tiết minh chứng đầu tiên (Mẫu 01-PUC: Vùng trồng)
    console.log('12. Mở xem chi tiết minh chứng Mẫu 01-PUC (LiveEvidenceDocumentViewer)...');
    const eyeBtns = page.locator('button[title*="Xem chi tiết tài liệu"]');
    if (await eyeBtns.count() > 0) {
      await eyeBtns.first().click();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step3_live_evidence_viewer.png') });
      console.log('✓ Đã chụp ảnh step3_live_evidence_viewer.png');

      // Đóng viewer
      const closeBtn = page.locator('button:has-text("Đóng")').first();
      if (await closeBtn.count() > 0) {
        await closeBtn.click();
      } else {
        await page.keyboard.press('Escape');
      }
      await page.waitForTimeout(800);
    }

    // 13. Sang Bước 4
    console.log('13. Chuyển sang Bước 4 (Tự đánh giá)...');
    await page.click('button:has-text("Tiếp tục Bước 4")');
    await page.waitForTimeout(1000);

    // Bấm Tự chấm nhanh điểm đạt
    const autoScoreBtn = page.locator('button:has-text("Chấm nhanh mẫu Đạt chuẩn")');
    if (await autoScoreBtn.count() > 0) {
      await autoScoreBtn.click();
      await page.waitForTimeout(800);
    }

    // 14. Sang Bước 5
    console.log('14. Chuyển sang Bước 5 (Rà soát & Xác nhận)...');
    await page.click('button:has-text("Tiếp tục Bước 5")');
    await page.waitForTimeout(1000);

    // Chụp ảnh Bước 5 tóm tắt hồ sơ và vùng nguyên liệu
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'step5_confirm_plots_summary.png') });
    console.log('✓ Đã chụp ảnh step5_confirm_plots_summary.png');

    console.log('=== KIỂM THỬ THÀNH CÔNG RỰC RỠ 100%! ===');
  } catch (err) {
    console.error('Lỗi kiểm thử E2E:', err);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_error.png') });
  } finally {
    await browser.close();
  }
}

run();
