import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

const UID = Date.now().toString().slice(-6);

function isoDateDaysOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function setBrowserSession(page: Page, request: APIRequestContext, username = 'admin_htx') {
  const auth = await getE2EAuth(request, username, 'password123');
  const coopObj = {
    id: auth.user.cooperative_id || 'a60ccf85-7301-43f7-b6d3-b25f72c75b78',
    cooperative_code: auth.user.cooperative_code || 'HTX-TANTIEN-01',
    legal_name: auth.user.cooperative_name || 'Hợp tác xã Nông nghiệp Tân Tiến',
    status: 'ACTIVE',
  };
  await page.addInitScript(
    ({ token, user, coop }) => {
      if (!sessionStorage.getItem('e2e_session_locked')) {
        localStorage.setItem('htx_ocop_token', token);
        localStorage.setItem('htx_ocop_user', JSON.stringify(user));
        localStorage.setItem('htx_ocop_cooperative', JSON.stringify(coop));
        sessionStorage.setItem('e2e_session_locked', '1');
      }
    },
    { token: auth.token, user: auth.user, coop: coopObj }
  );
  return auth;
}

async function switchBrowserSession(page: Page, request: APIRequestContext, username: string) {
  const auth = await getE2EAuth(request, username, 'password123');
  const coopObj = {
    id: auth.user.cooperative_id || 'a60ccf85-7301-43f7-b6d3-b25f72c75b78',
    cooperative_code: auth.user.cooperative_code || 'HTX-TANTIEN-01',
    legal_name: auth.user.cooperative_name || 'Hợp tác xã Nông nghiệp Tân Tiến',
    status: 'ACTIVE',
  };
  await page.evaluate(
    ({ token, user, coop }) => {
      sessionStorage.setItem('e2e_session_locked', '1');
      localStorage.setItem('htx_ocop_token', token);
      localStorage.setItem('htx_ocop_user', JSON.stringify(user));
      localStorage.setItem('htx_ocop_cooperative', JSON.stringify(coop));
    },
    { token: auth.token, user: auth.user, coop: coopObj }
  );
  return auth;
}

async function stubWindowPrint(page: Page) {
  await page.evaluate(() => {
    (window as any).__printCallCount = 0;
    window.print = () => {
      (window as any).__printCallCount += 1;
    };
  });
}

test.describe.serial('Full E2E — Luồng nghiệp vụ Kế hoạch Mùa vụ & Giống cây trồng (CRUD + View + Print + BOM/Cấp vật tư + Tiến độ & Cảnh báo + Invalid + All Tabs)', () => {
  let server500s: string[] = [];

  const draftSeasonName = `Vụ Nháp Xóa E2E ${UID}`;
  const mainSeasonName = `Vụ E2E Palermo ${UID}`;
  const mainSeasonUpdatedName = `Vụ E2E Palermo Đã Sửa ${UID}`;
  const cancelSeasonName = `Vụ Hủy E2E ${UID}`;

  const cropCode = `CROP-E2E-${UID}`;
  const cropName = `Ớt Chuông E2E Giống Mới ${UID}`;
  const cropNameUpdated = `Ớt Chuông E2E Đã Cập Nhật ${UID}`;

  let mainSeasonId = '';
  let mainUnitId = '';

  test.beforeEach(async ({ page }) => {
    server500s = [];
    page.on('response', (res) => {
      if (res.status() >= 500) {
        server500s.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });
  });

  test.afterEach(() => {
    expect(server500s, `Unexpected HTTP >= 500 responses: ${server500s.join('; ')}`).toEqual([]);
  });

  test('T1: Tab 1 (Kế hoạch Mùa vụ) — View, Bộ lọc, Scope, Xuất Excel, Validation lỗi, Thêm, Xóa nháp, Cảnh báo kích hoạt, Sửa', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/agriculture/seasons');

    await expect(page.getByRole('heading', { name: /Quản trị Mùa vụ & Giống Cây Trồng/i })).toBeVisible();

    // Verify main tabs & view switchers
    const tabSeasons = page.getByRole('button', { name: /Kế Hoạch Mùa Vụ/i });
    const tabCrops = page.getByRole('button', { name: /Danh Mục Giống Cây Trồng/i });
    await expect(tabSeasons).toBeVisible();
    await expect(tabCrops).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bảng danh sách' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tiến độ Gantt' })).toBeVisible();

    // Verify KPI stats cards & Quick guide bar
    await expect(page.getByText('Tổng số mùa vụ')).toBeVisible();
    await expect(page.getByText('Quy trình mùa vụ:')).toBeVisible();

    // Test Scope Switchers
    await page.getByRole('button', { name: /Đang sản xuất/i }).click();
    await page.getByRole('button', { name: /Lịch sử đã đóng/i }).click();
    await expect(page.getByText(/Chế độ tra cứu quá khứ/i)).toBeVisible();
    await page.getByRole('button', { name: /Tất cả vụ/i }).click();

    // Test Search + Filter + Empty State Reset
    const searchInput = page.getByPlaceholder('Tìm theo tên mùa vụ, cây trồng, mã vùng...');
    await searchInput.fill(`KHONG_TON_TAI_${UID}`);
    await expect(page.getByText('Không tìm thấy mùa vụ phù hợp')).toBeVisible();
    await page.getByRole('button', { name: 'Đặt lại bộ lọc tìm kiếm' }).click();
    await expect(searchInput).toHaveValue('');

    // Test Status Filter including CANCELLED option
    const statusSelect = page.locator('select').filter({ hasText: 'Tất cả trạng thái' });
    await expect(statusSelect.locator('option[value="CANCELLED"]')).toHaveCount(1);

    // Export Excel on Table
    const [seasonsExcel] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất Excel' }).first().click(),
    ]);
    expect(seasonsExcel.suggestedFilename()).toContain('.xlsx');

    // Open Create Season Modal & test Invalid Cases
    await page.getByRole('button', { name: 'Khai báo mùa vụ mới' }).click();
    const modalHeading = page.getByRole('heading', { name: 'Khai báo mùa vụ canh tác mới' });
    await expect(modalHeading).toBeVisible();

    // Invalid 1: Empty required fields
    await page.getByRole('button', { name: 'Khởi tạo mùa vụ' }).click();
    await expect(page.getByRole('alert')).toContainText('Vui lòng điền đầy đủ tất cả các trường bắt buộc');

    // Find VT-DALAT-01 option (which has 7 plots)
    const unitSelect = page.locator('form select').first();
    const dalatOption = unitSelect.locator('option', { hasText: 'VT-DALAT-01' }).first();
    if ((await dalatOption.count()) > 0) {
      mainUnitId = (await dalatOption.getAttribute('value')) || '';
    } else {
      const firstRealOpt = unitSelect.locator('option').nth(1);
      mainUnitId = (await firstRealOpt.getAttribute('value')) || '';
    }
    expect(mainUnitId).toBeTruthy();

    // Invalid 2: expected_end_date <= start_date
    await page.getByPlaceholder(/VD: Vụ Ớt Chuông/i).fill(draftSeasonName);
    await unitSelect.selectOption(mainUnitId);
    await page.getByPlaceholder(/VD: Ớt chuông Sweet Palermo/i).fill('Ớt chuông Sweet Palermo Đỏ F1');
    const dateInputs = page.locator('form input[type="date"]');
    await dateInputs.nth(0).fill(isoDateDaysOffset(10));
    await dateInputs.nth(1).fill(isoDateDaysOffset(5));
    await page.getByRole('button', { name: 'Khởi tạo mùa vụ' }).click();
    await expect(page.getByRole('alert')).toContainText('Ngày dự kiến kết thúc phải sau ngày bắt đầu gieo trồng');

    // Invalid 3: negative puc_quota_kg
    await dateInputs.nth(1).fill(isoDateDaysOffset(90));
    await page.getByPlaceholder('VD: 26250').fill('-100');
    await page.getByRole('button', { name: 'Khởi tạo mùa vụ' }).click();
    await expect(page.getByRole('alert')).toContainText('Hạn mức sản lượng PUC Quota không được nhỏ hơn 0');

    // Valid: Create Draft Season (future start_date -> PLANNED without overdue warning)
    await page.getByPlaceholder('VD: 26250').fill('5000');
    await page.getByRole('button', { name: 'Khởi tạo mùa vụ' }).click();
    await expect(modalHeading).toBeHidden({ timeout: 10000 });
    const draftRow = page.locator('tbody tr').filter({ hasText: draftSeasonName }).first();
    await expect(draftRow).toBeVisible({ timeout: 10000 });
    await expect(draftRow).toContainText('Chưa bắt đầu');

    // Delete Draft Season (Xóa mùa vụ nháp)
    await draftRow.locator('button[aria-label="Thao tác khác"]').click();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Xóa mùa vụ nháp' }).click();
    await expect(page.locator('tbody tr').filter({ hasText: draftSeasonName })).toHaveCount(0, { timeout: 10000 });

    // Create Main Season (start_date = -95 days, expected_end_date = +25 days -> triggers pending activation warning + Stage 4 once active!)
    await page.getByRole('button', { name: 'Khai báo mùa vụ mới' }).click();
    await page.getByPlaceholder(/VD: Vụ Ớt Chuông/i).fill(mainSeasonName);
    await unitSelect.selectOption(mainUnitId);
    await page.getByPlaceholder(/VD: Ớt chuông Sweet Palermo/i).fill('Ớt chuông Sweet Palermo Đỏ F1');
    const mainDateInputs = page.locator('form input[type="date"]');
    await mainDateInputs.nth(0).fill(isoDateDaysOffset(-95));
    await mainDateInputs.nth(1).fill(isoDateDaysOffset(25));
    await page.getByPlaceholder(/VD: Syngenta Seeds/i).fill('Rijk Zwaan E2E');
    await page.getByPlaceholder('VD: 26250').fill('30000');
    await page.getByPlaceholder(/VD: Công ty CP Nông sản/i).fill('Siêu thị Co.opMart E2E');
    await page.getByPlaceholder(/VD: PHC-VN-LAMDONG/i).fill(`PHC-E2E-${UID}`);

    const [createMainRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/crop-seasons') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Khởi tạo mùa vụ' }).click(),
    ]);
    expect(createMainRes.status()).toBe(201);
    const createMainJson = await createMainRes.json();
    mainSeasonId = createMainJson?.data?.id || '';
    expect(mainSeasonId).toBeTruthy();

    const mainRow = page.locator('tbody tr').filter({ hasText: mainSeasonName }).first();
    await expect(mainRow).toBeVisible({ timeout: 10000 });

    // Verify Stage Transition Warning on Table & Banner for PLANNED past start_date
    await expect(page.getByText(/Cảnh báo chuyển tiếp giai đoạn mùa vụ:/i)).toBeVisible();
    await expect(mainRow).toContainText('Chờ kích hoạt');
    await expect(mainRow).toContainText('Đã tới ngày gieo, cần bấm Bắt đầu vụ');
    await expect(mainRow.getByRole('button', { name: 'Bắt đầu vụ' })).toBeVisible();

    // Edit Main Season via ... menu
    await mainRow.locator('button[aria-label="Thao tác khác"]').click();
    await page.getByRole('button', { name: 'Chỉnh sửa mùa vụ' }).click();
    await expect(page.getByRole('heading', { name: 'Chỉnh sửa kế hoạch mùa vụ' })).toBeVisible();
    await page.getByPlaceholder(/VD: Vụ Ớt Chuông/i).fill(mainSeasonUpdatedName);
    await page.getByPlaceholder('VD: 26250').fill('32000');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();

    await expect(page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first()).toBeVisible({ timeout: 10000 });
  });

  test('T2: Drawer Tab 1 (Kế hoạch & Cảnh báo chuyển giai đoạn) & Tab 2 (Thửa đất & Rải vụ: Bulk, Single, Delete, Invalid)', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);
    const auth = await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/agriculture/seasons');

    const mainRow = page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first();
    await expect(mainRow).toBeVisible({ timeout: 10000 });
    await mainRow.getByRole('button', { name: 'Giao khoán' }).click();

    const drawer = page.locator('#crop-season-detail-sheet');
    await expect(drawer).toBeVisible();

    // --- DRAWER TAB 1: Thông tin & Kế hoạch ---
    await expect(drawer.getByText('Cân đối Hợp đồng Bao tiêu & Hạn mức PUC OCOP')).toBeVisible();
    await expect(drawer.getByText(/Thiếu hụt sản lượng cam kết/i)).toBeVisible();
    await expect(drawer.getByText(/Cảnh báo chuyển tiếp giai đoạn: Đã đến ngày xuống giống!/i)).toBeVisible();

    // While PLANNED, Stage 1 must NOT be marked "Đang thực hiện"
    await expect(drawer.getByText('Đang thực hiện')).toHaveCount(0);

    // Click "Bắt đầu vụ ngay" inside warning banner -> transitions PLANNED -> ACTIVE
    await drawer.getByRole('button', { name: 'Bắt đầu vụ ngay' }).first().click();
    await expect(drawer.getByRole('button', { name: 'Chuyển Thu hoạch' })).toBeVisible({ timeout: 10000 });
    await expect(drawer.locator('span').filter({ hasText: /^Đang diễn ra$/ }).first()).toBeVisible();

    // Now elapsed ~95/120 days -> Stage 4 is active AND Stage 4 harvesting transition warning appears!
    await expect(drawer.getByText('Đang thực hiện')).toBeVisible();
    await expect(
      drawer.getByText(/Cảnh báo chuyển tiếp giai đoạn: Chu kỳ bước vào Thu hoạch rộ & Kiểm soát PHI/i)
    ).toBeVisible();

    // Negative API checks:
    // 1) Cannot delete an ACTIVE season
    const delActiveRes = await request.delete(`${E2E_API_BASE}/crop-seasons/${mainSeasonId}`, {
      headers: { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' },
    });
    expect(delActiveRes.status()).toBe(400);

    // 2) Cannot jump backwards ACTIVE -> PLANNED
    const invalidTransitionRes = await request.patch(`${E2E_API_BASE}/crop-seasons/${mainSeasonId}`, {
      headers: { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' },
      data: { status: 'PLANNED' },
    });
    expect(invalidTransitionRes.status()).toBe(400);

    // --- DRAWER TAB 2: Thửa đất & Rải vụ ---
    await drawer.getByRole('button', { name: /Thửa đất & Rải vụ/i }).click();
    await expect(drawer.getByText('Chưa có thửa đất nào được phân bổ cho mùa vụ này')).toBeVisible();

    // Invalid Single Allocation
    await drawer.getByRole('button', { name: 'Thêm đơn lẻ' }).first().click();
    await expect(page.getByRole('heading', { name: 'Phân bổ Thửa đất vào Mùa vụ' })).toBeVisible();

    const areaInput = page.locator('form input[type="number"]').first();
    await areaInput.fill('0');
    await page.getByRole('button', { name: 'Xác nhận phân bổ thửa' }).click();
    await expect(page.getByRole('alert')).toContainText('diện tích tham gia vụ hợp lệ');

    await areaInput.fill('3000');
    const allocDates = page.locator('form input[type="date"]');
    await allocDates.nth(1).fill(isoDateDaysOffset(-10));
    await allocDates.nth(2).fill(isoDateDaysOffset(-20));
    await page.getByRole('button', { name: 'Xác nhận phân bổ thửa' }).click();
    await expect(page.getByRole('alert')).toContainText('Ngày kết thúc thu hoạch phải sau ngày bắt đầu thu hoạch');

    // Valid Single Allocation
    await allocDates.nth(0).fill(isoDateDaysOffset(-95));
    await allocDates.nth(1).fill(isoDateDaysOffset(-20));
    await allocDates.nth(2).fill(isoDateDaysOffset(25));
    await page.getByRole('button', { name: 'Xác nhận phân bổ thửa' }).click();
    await expect(page.getByRole('heading', { name: 'Phân bổ Thửa đất vào Mùa vụ' })).toBeHidden({ timeout: 10000 });
    await expect(drawer.getByText('Đợt rải vụ #1')).toBeVisible({ timeout: 10000 });

    // Bulk Plot Allocation (Invalid dates -> fix -> allocate remaining plots)
    await drawer.getByRole('button', { name: 'Phân bổ hàng loạt' }).first().click();
    await expect(page.getByRole('heading', { name: 'Phân bổ Thửa đất Hàng loạt vào Mùa vụ' })).toBeVisible();

    // Select first available checkbox row in Bulk modal
    const bulkModalHeading = page.getByRole('heading', { name: 'Phân bổ Thửa đất Hàng loạt vào Mùa vụ' });
    const bulkContainer = page.locator('div').filter({ has: bulkModalHeading }).last();
    const selectAllBtn = page.getByRole('button', { name: 'Chọn tất cả' });
    await selectAllBtn.click();

    const bulkDates = page.locator('input[type="date"]');
    const bCount = await bulkDates.count();
    await bulkDates.nth(bCount - 2).fill(isoDateDaysOffset(-10));
    await bulkDates.nth(bCount - 1).fill(isoDateDaysOffset(-20));
    await page.getByRole('button', { name: /Xác nhận phân bổ \d+ thửa đất/i }).click();
    await expect(page.getByRole('alert')).toContainText('Ngày kết thúc thu hoạch phải sau ngày bắt đầu thu hoạch');

    // Fix bulk dates & confirm
    await bulkDates.nth(bCount - 3).fill(isoDateDaysOffset(-90));
    await bulkDates.nth(bCount - 2).fill(isoDateDaysOffset(-15));
    await bulkDates.nth(bCount - 1).fill(isoDateDaysOffset(25));
    await page.getByRole('button', { name: /Xác nhận phân bổ \d+ thửa đất/i }).click();
    await expect(bulkModalHeading).toBeHidden({ timeout: 10000 });
    await expect(drawer.getByText('Đợt rải vụ #2')).toBeVisible({ timeout: 10000 });

    // Delete 1 allocated plot (Hủy phân bổ thửa đất)
    const beforeDeleteCount = await drawer.getByText(/Đợt rải vụ #/).count();
    page.once('dialog', (d) => d.accept());
    await drawer.locator('button[title="Hủy phân bổ thửa đất"]').last().click();
    await expect(page.getByText(/Đã hủy phân bổ thửa đất khỏi mùa vụ/i)).toBeVisible({ timeout: 10000 });
    await expect(drawer.getByText(/Đợt rải vụ #/)).toHaveCount(beforeDeleteCount - 1, { timeout: 10000 });
  });

  test('T3: Drawer Tab 3 (BOM, Nạp Preset, Sửa/Xóa dòng, In/Xuất PDF+Excel, Cấp vật tư 02-VT -> SoD -> Thủ kho duyệt -> Sync BOM)', async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/agriculture/seasons');

    const mainRow = page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first();
    await mainRow.getByRole('button', { name: 'Giao khoán' }).click();

    const drawer = page.locator('#crop-season-detail-sheet');
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: /Dự toán Vật tư \(BOM\)/i }).click();

    // 1. Test Invalid BOM (quantity <= 0)
    await drawer.getByRole('button', { name: 'Lập / Sửa BOM' }).click();
    await expect(page.getByRole('heading', { name: /Lập Dự toán Định mức Vật tư/i })).toBeVisible();
    const bomQtyInput = page.locator('form input[type="number"]').first();
    await bomQtyInput.fill('0');
    await page.getByRole('button', { name: 'Lưu bảng dự toán BOM' }).click();
    await expect(page.getByRole('alert')).toContainText('lớn hơn 0');
    await page.getByRole('button', { name: 'Hủy bỏ' }).click();

    // 2. Load VietGAP Preset (Nạp định mức mẫu)
    await drawer.getByRole('button', { name: 'Nạp định mức mẫu' }).click();
    await expect(page.getByRole('heading', { name: /Nạp Định mức Vật tư Mẫu/i })).toBeVisible();
    await page.getByRole('button', { name: 'Nạp định mức vào Kế hoạch mùa vụ' }).click();
    await expect(page.getByRole('heading', { name: /Nạp Định mức Vật tư Mẫu/i })).toBeHidden({ timeout: 10000 });
    await expect(drawer.getByText('Tổng chi phí vật tư dự toán:')).toBeVisible({ timeout: 10000 });

    // 3. Edit BOM: Add a row then remove a row and save
    await drawer.getByRole('button', { name: 'Lập / Sửa BOM' }).click();
    await page.getByRole('button', { name: 'Thêm dòng vật tư' }).click();
    const removeRowBtns = page.locator('button[title="Xóa dòng này"]');
    expect(await removeRowBtns.count()).toBeGreaterThan(1);
    await removeRowBtns.last().click();
    await page.getByRole('button', { name: 'Lưu bảng dự toán BOM' }).click();
    await expect(page.getByRole('heading', { name: /Lập Dự toán Định mức Vật tư/i })).toBeHidden({ timeout: 10000 });

    // 4. Export BOM Excel
    const [bomExcel] = await Promise.all([
      page.waitForEvent('download'),
      drawer.getByRole('button', { name: 'Xuất Excel' }).click(),
    ]);
    expect(bomExcel.suggestedFilename()).toContain('.xlsx');

    // 5. Open PrintSeasonPlanModal -> Verify content + Print + PDF + Excel
    await drawer.getByRole('button', { name: 'In hồ sơ BOM' }).click();
    await expect(page.getByText('KẾ HOẠCH SẢN XUẤT MÙA VỤ & DỰ TOÁN ĐỊNH MỨC VẬT TƯ (BOM)')).toBeVisible();
    await expect(page.locator('#printable-season-plan')).toContainText(mainSeasonUpdatedName);
    await expect(page.locator('#printable-season-plan')).toContainText('II. PHÁC ĐỒ SINH TRƯỞNG 4 GIAI ĐOẠN VIETGAP');
    await expect(page.locator('#printable-season-plan')).toContainText('III. DỰ TOÁN ĐỊNH MỨC VẬT TƯ ĐẦU VÀO');
    await expect(page.locator('#printable-season-plan')).toContainText('BAN GIÁM ĐỐC HTX DUYỆT');

    // Test Direct Print (window.print)
    await stubWindowPrint(page);
    await page.getByRole('button', { name: 'In trực tiếp' }).first().click();
    const printCount = await page.evaluate(() => (window as any).__printCallCount);
    expect(printCount).toBe(1);

    // Test PDF Download
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải File PDF' }).first().click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toContain('.pdf');

    // Test Excel Download from Print Modal
    const [modalExcel] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải Excel' }).first().click(),
    ]);
    expect(modalExcel.suggestedFilename()).toContain('.xlsx');

    // Close Print Modal
    await page.locator('button[aria-label="Đóng"]').last().click();

    // 6. Cấp vật tư từ BOM (Đề xuất xuất kho)
    await drawer.getByRole('button', { name: 'Đề xuất xuất kho' }).click();
    await expect(page.getByRole('heading', { name: /Lập Đề xuất Xuất kho Vật tư theo Định mức BOM/i })).toBeVisible();

    // Keep small qty = 1 on first line and 0 on others so stock is guaranteed available & within member credit limit
    const issueQtyInputs = page.locator('div.fixed input[type="number"]');
    const qtyCount = await issueQtyInputs.count();
    expect(qtyCount).toBeGreaterThan(0);
    await issueQtyInputs.nth(0).fill('1');
    for (let i = 1; i < qtyCount; i++) {
      await issueQtyInputs.nth(i).fill('0');
    }

    const [createIssueRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/stock-issues') && r.request().method() === 'POST'),
      page.getByRole('button', { name: /Lập & Gửi duyệt Phiếu 02-VT/i }).click(),
    ]);
    expect(createIssueRes.status()).toBe(201);
    const issueJson = await createIssueRes.json();
    const createdIssueNumber = issueJson?.data?.issue_number || issueJson?.data?.id || '';
    await expect(page.getByRole('heading', { name: /Lập Đề xuất Xuất kho Vật tư theo Định mức BOM/i })).toBeHidden({
      timeout: 10000,
    });

    // 7. Verify SoD in /inventory/materials (creator admin_htx cannot self-approve), then switch to thukho01 to approve
    await page.goto('/inventory/materials');
    await page.getByRole('button', { name: /Phiếu Xuất & Cấp nợ/i }).click();
    const issueRowAsCreator = page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first();
    await expect(issueRowAsCreator).toBeVisible({ timeout: 10000 });
    await expect(issueRowAsCreator).toContainText('Chờ duyệt');
    await expect(issueRowAsCreator.getByRole('button', { name: 'Duyệt' })).toBeDisabled();

    // Switch session to Storekeeper (thukho01) -> approve issue
    await switchBrowserSession(page, request, 'thukho01');
    await page.reload();
    await page.getByRole('button', { name: /Phiếu Xuất & Cấp nợ/i }).click();
    const issueRowAsKeeper = page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first();
    await expect(issueRowAsKeeper).toBeVisible({ timeout: 10000 });
    const approveBtn = issueRowAsKeeper.getByRole('button', { name: 'Duyệt' });
    await expect(approveBtn).toBeEnabled();
    await approveBtn.click();
    await expect(issueRowAsKeeper).toContainText('Đã duyệt', { timeout: 10000 });

    // Switch back to admin_htx and verify BOM issued_quantity synced!
    await switchBrowserSession(page, request, 'admin_htx');
    await page.goto('/agriculture/seasons');
    const mainRowBack = page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first();
    await mainRowBack.getByRole('button', { name: 'Giao khoán' }).click();
    const drawerBack = page.locator('#crop-season-detail-sheet');
    await drawerBack.getByRole('button', { name: /Dự toán Vật tư \(BOM\)/i }).click();
    await expect(drawerBack.getByText(/1 \/ \d+ đã xuất/i)).toBeVisible({ timeout: 10000 });
  });

  test('T4: Drawer Tab 4 & 5 (Nhật ký & Thu hoạch), Gantt & Agenda, Chuyển Thu hoạch, Quá hạn, Đóng vụ & Khóa chỉ đọc, Hủy vụ', async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);
    const auth = await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/agriculture/seasons');

    // 1. Check Gantt & Agenda views
    await page.getByRole('button', { name: 'Tiến độ Gantt' }).click();
    await expect(page.getByText(/Biểu đồ Tiến độ Gantt/i)).toBeVisible();
    await expect(page.getByText('Gieo trồng & Chăm sóc')).toBeVisible();

    const ganttSelect = page.locator('select').filter({ hasText: 'Tổng quan tất cả mùa vụ' });
    await ganttSelect.selectOption(mainSeasonId);
    await expect(page.getByText(/Vạch đỏ: Hôm nay/i)).toBeVisible();

    // Switch to Agenda view
    await page.getByRole('button', { name: /Lịch trình \(Agenda\)/i }).click();
    await expect(page.getByText('Tổng thửa tham gia')).toBeVisible();
    await expect(page.getByText('Tiến độ sinh trưởng').first()).toBeVisible();

    // Open Drawer from Gantt/Agenda
    await page.getByRole('button', { name: 'Chi tiết mùa vụ' }).click();
    const drawer = page.locator('#crop-season-detail-sheet');
    await expect(drawer).toBeVisible();

    // Check Tab 4 (Nhật ký Canh tác) & Tab 5 (Sản lượng Thu hoạch)
    await drawer.getByRole('button', { name: /Nhật ký Canh tác/i }).click();
    await expect(drawer.getByText('Tổng nhật ký ghi')).toBeVisible();

    await drawer.getByRole('button', { name: /Sản lượng Thu hoạch/i }).click();
    await expect(drawer.getByText('Lũy kế sản lượng')).toBeVisible();

    // Transition ACTIVE -> HARVESTING from Drawer Header
    await drawer.getByRole('button', { name: 'Chuyển Thu hoạch' }).click();
    await expect(drawer.getByText(/Đang thu hoạch/i).first()).toBeVisible({ timeout: 10000 });

    // Close Drawer & return to Table View
    await drawer.locator('button[title="Đóng chi tiết"]').click();
    await page.getByRole('button', { name: 'Bảng danh sách' }).click();

    // Make mainSeason overdue (expected_end_date = yesterday) to verify overdue warning & Close button
    const mainRow = page.locator('tbody tr').filter({ hasText: mainSeasonUpdatedName }).first();
    await mainRow.locator('button[aria-label="Thao tác khác"]').click();
    await page.getByRole('button', { name: 'Chỉnh sửa mùa vụ' }).click();
    const editDates = page.locator('form input[type="date"]');
    await editDates.nth(1).fill(isoDateDaysOffset(-1));
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();

    await expect(mainRow).toContainText('Quá hạn dự kiến — Cần đối soát & đóng vụ', { timeout: 10000 });

    // Close season (Đóng vụ -> CloseSeasonModal -> COMPLETED)
    await mainRow.getByRole('button', { name: 'Đóng vụ' }).click();
    await expect(page.getByRole('heading', { name: 'Đóng & Kết Thúc Mùa Vụ' })).toBeVisible();
    await expect(page.getByText('Quy tắc nghiệp vụ BR-FARM-002')).toBeVisible();
    await page.getByRole('button', { name: 'Xác nhận Đóng Mùa Vụ' }).click();
    await expect(mainRow).toContainText('Đã kết thúc', { timeout: 10000 });

    // Verify Read-only enforcement on COMPLETED season in UI & API
    await mainRow.locator('button[aria-label="Thao tác khác"]').click();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa mùa vụ' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Đóng & Khóa sổ vụ' })).toHaveCount(0);
    await page.locator('body').click({ position: { x: 10, y: 10 } });

    await mainRow.getByRole('button', { name: 'Giao khoán' }).click();
    await expect(drawer.getByText(/Mùa vụ đang ở trạng thái Đã kết thúc/i)).toBeVisible();
    await drawer.getByRole('button', { name: /Thửa đất & Rải vụ/i }).click();
    await expect(drawer.getByRole('button', { name: 'Phân bổ hàng loạt' })).toHaveCount(0);
    await drawer.getByRole('button', { name: /Dự toán Vật tư \(BOM\)/i }).click();
    await expect(drawer.getByRole('button', { name: 'Đề xuất xuất kho' })).toHaveCount(0);
    await drawer.locator('button[title="Đóng chi tiết"]').click();

    // API guard: cannot save BOM on COMPLETED season
    const closedBomRes = await request.post(`${E2E_API_BASE}/crop-seasons/${mainSeasonId}/boms`, {
      headers: { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' },
      data: { items: [] },
    });
    expect([400, 422]).toContain(closedBomRes.status());

    // Create & Cancel a season (CANCELLED flow)
    await page.getByRole('button', { name: 'Khai báo mùa vụ mới' }).click();
    await page.getByPlaceholder(/VD: Vụ Ớt Chuông/i).fill(cancelSeasonName);
    await page.locator('form select').first().selectOption(mainUnitId);
    await page.getByPlaceholder(/VD: Ớt chuông Sweet Palermo/i).fill('Ớt chuông Sweet Palermo Đỏ F1');
    await page.getByRole('button', { name: 'Khởi tạo mùa vụ' }).click();

    const cancelRow = page.locator('tbody tr').filter({ hasText: cancelSeasonName }).first();
    await expect(cancelRow).toBeVisible({ timeout: 10000 });
    await cancelRow.locator('button[aria-label="Thao tác khác"]').click();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Hủy mùa vụ' }).click();
    await expect(cancelRow).toContainText('Đã hủy', { timeout: 10000 });

    // Also check seeded season with real logs & harvests if present
    const seededRow = page.locator('tbody tr').filter({ hasText: /Sweet Palermo/i }).first();
    if ((await seededRow.count()) > 0) {
      await seededRow.getByRole('button', { name: 'Giao khoán' }).click();
      await drawer.getByRole('button', { name: /Nhật ký Canh tác/i }).click();
      await expect(drawer.getByText('Tổng nhật ký ghi')).toBeVisible();
      await drawer.getByRole('button', { name: /Sản lượng Thu hoạch/i }).click();
      await expect(drawer.getByText('Lũy kế sản lượng')).toBeVisible();
      await drawer.locator('button[title="Đóng chi tiết"]').click();
    }
  });

  test('T5: Tab 2 (Danh Mục Giống Cây Trồng) — Search, Filter, Export CSV, Invalid Cases, CRUD + View Drawer + RBAC/Cross-Tenant', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/agriculture/seasons');

    // Switch to Tab 2
    await page.getByRole('button', { name: /Danh Mục Giống Cây Trồng/i }).click();
    await expect(page.getByRole('button', { name: 'Thêm giống cây', exact: true })).toBeVisible();

    // Capture an existing crop code for duplicate test
    const firstCropCode = ((await page.locator('tbody tr td').first().innerText()) || '').split('\n')[0].trim();

    // Search & Category filter
    const cropSearch = page.getByPlaceholder('Tìm theo mã giống, tên giống, tên khoa học...');
    await cropSearch.fill(firstCropCode || 'PALERMO');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await cropSearch.fill('');

    // Export CSV
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất CSV' }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toContain('.csv');

    // Open Create Crop Modal -> Test Invalid Cases
    await page.getByRole('button', { name: 'Thêm giống cây', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Thêm Giống Cây Trồng Mới' })).toBeVisible();

    // Invalid 1: Empty name
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByRole('alert')).toContainText('Vui lòng nhập đầy đủ Mã giống cây và Tên giống cây trồng');

    // Invalid 2: days_to_first_harvest > growth_duration_days
    await page.getByPlaceholder('VD: CROP-PALERMO-RED').fill(cropCode);
    await page.getByPlaceholder('VD: Ớt Chuông Sweet Palermo Đỏ Đà Lạt').fill(cropName);
    const cropNums = page.locator('form input[type="number"]');
    await cropNums.nth(0).fill('90');
    await cropNums.nth(1).fill('120');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByRole('alert')).toContainText('Số ngày thu bói phải từ 1 ngày và không vượt quá tổng chu kỳ sinh trưởng');

    // Invalid 3: Duplicate crop_code
    if (firstCropCode) {
      await cropNums.nth(1).fill('60');
      await page.getByPlaceholder('VD: CROP-PALERMO-RED').fill(firstCropCode);
      await page.locator('form button[type="submit"]').click();
      await expect(page.getByRole('alert')).toBeVisible({ timeout: 8000 });
    }

    // Valid: Create Crop
    await page.getByPlaceholder('VD: CROP-PALERMO-RED').fill(cropCode);
    await page.getByPlaceholder('VD: Ớt Chuông Sweet Palermo Đỏ Đà Lạt').fill(cropName);
    await cropNums.nth(0).fill('120');
    await cropNums.nth(1).fill('75');
    await cropNums.nth(2).fill('5');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByRole('heading', { name: 'Thêm Giống Cây Trồng Mới' })).toBeHidden({ timeout: 10000 });

    const cropRow = page.locator('tbody tr').filter({ hasText: cropCode }).first();
    await expect(cropRow).toBeVisible({ timeout: 10000 });
    await expect(cropRow).toContainText(cropName);

    // View Crop Detail Drawer
    await cropRow.locator('button[title="Xem chi tiết giống cây"]').click();
    await expect(page.getByText('Thông số tham chiếu lập kế hoạch & rải vụ')).toBeVisible();
    await expect(page.getByText('Cách ly PHI mặc định')).toBeVisible();
    await page.locator('div[role="dialog"] button').first().click();

    // Edit Crop
    await cropRow.locator('button[title="Chỉnh sửa"]').click();
    await expect(page.getByRole('heading', { name: 'Chỉnh sửa Giống Cây Trồng' })).toBeVisible();
    await page.getByPlaceholder('VD: Ớt Chuông Sweet Palermo Đỏ Đà Lạt').fill(cropNameUpdated);
    await page.getByRole('button', { name: 'Cập nhật', exact: true }).click();
    await expect(page.locator('tbody tr').filter({ hasText: cropNameUpdated }).first()).toBeVisible({ timeout: 10000 });

    // Delete Crop
    const updatedCropRow = page.locator('tbody tr').filter({ hasText: cropNameUpdated }).first();
    page.once('dialog', (d) => d.accept());
    await updatedCropRow.locator('button[title="Xóa"]').click();
    await expect(page.locator('tbody tr').filter({ hasText: cropCode })).toHaveCount(0, { timeout: 10000 });

    // Cross-Tenant Isolation & RBAC Checks
    const sysAdminAuth = await getE2EAuth(request, 'sys_admin', 'password123');
    const foreignCoopId = '00000000-0000-0000-0000-000000000099';
    const crossTenantRes = await request.get(`${E2E_API_BASE}/crop-seasons/${mainSeasonId}`, {
      headers: {
        Authorization: `Bearer ${sysAdminAuth.token}`,
        'X-Cooperative-ID': foreignCoopId,
        Accept: 'application/json',
      },
    });
    expect([403, 404]).toContain(crossTenantRes.status());

    const memberAuth = await getE2EAuth(request, 'xavien01', 'password123');
    const rbacCreateSeasonRes = await request.post(`${E2E_API_BASE}/crop-seasons`, {
      headers: { Authorization: `Bearer ${memberAuth.token}`, Accept: 'application/json' },
      data: {
        production_unit_id: mainUnitId,
        name: 'Unauthorized Season',
        crop: 'Ớt chuông',
        start_date: isoDateDaysOffset(1),
        expected_end_date: isoDateDaysOffset(60),
      },
    });
    expect(rbacCreateSeasonRes.status()).toBe(403);

    const rbacCreateCropRes = await request.post(`${E2E_API_BASE}/crops`, {
      headers: { Authorization: `Bearer ${memberAuth.token}`, Accept: 'application/json' },
      data: {
        crop_code: `UNAUTH-${UID}`,
        name: 'Unauthorized Crop',
        category: 'Rau củ quả OCOP',
      },
    });
    expect(rbacCreateCropRes.status()).toBe(403);
  });
});
