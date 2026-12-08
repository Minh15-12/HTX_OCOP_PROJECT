import { test, expect, Page } from '@playwright/test';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

const UID = Date.now().toString().slice(-6);

async function setBrowserSession(page: Page, auth: Awaited<ReturnType<typeof getE2EAuth>>) {
  await page.addInitScript(
    ({ token, user, cooperative }) => {
      if (!sessionStorage.getItem('e2e_session_locked')) {
        localStorage.setItem('htx_ocop_token', token);
        localStorage.setItem('htx_ocop_user', JSON.stringify(user));
        if (cooperative) {
          localStorage.setItem('htx_ocop_cooperative', JSON.stringify(cooperative));
        }
        sessionStorage.setItem('e2e_session_locked', '1');
      }
    },
    { token: auth.token, user: auth.user, cooperative: auth.cooperative }
  );
}

async function stubWindowPrint(page: Page) {
  await page.evaluate(() => {
    (window as any).__printCallCount = 0;
    window.print = () => {
      (window as any).__printCallCount += 1;
    };
  });
}

async function drawPolygonOnMap(
  page: Page,
  mapLocator: ReturnType<Page['locator']>,
  offsets: Array<[number, number]>
) {
  await mapLocator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const box = await mapLocator.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  for (const [dxRatio, dyRatio] of offsets) {
    const x = box.x + box.width * dxRatio;
    const y = box.y + box.height * dyRatio;
    await page.mouse.click(x, y);
    await page.waitForTimeout(150);
  }
}

test.describe.serial('Full E2E — Nghiệp vụ Vùng trồng & Thửa đất (Tab 1, Tab 2, Bản đồ GIS, VN-2000, In/Xuất, Trường hợp lỗi)', () => {
  let adminAuth: Awaited<ReturnType<typeof getE2EAuth>>;
  let server500s: string[] = [];

  const unitCode = `VT-E2E-${UID}`;
  const unitName = `Vùng E2E Lâm Đồng ${UID}`;
  const updatedUnitName = `Vùng E2E Đã Cập Nhật ${UID}`;
  const plotCodeMain = `THUA-E2E-${UID}`;
  const plotCodeDel = `THUA-DEL-${UID}`;
  const plotCodeMapClean = `THUA-MAP-${UID}`;

  let createdUnitId = '';
  let createdMainPlotId = '';

  test.beforeAll(async ({ request }) => {
    adminAuth = await getE2EAuth(request, 'admin_htx', 'password123');
  });

  test.beforeEach(async ({ page }) => {
    server500s = [];
    page.on('response', (res) => {
      if (res.status() >= 500) {
        server500s.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });
    await setBrowserSession(page, adminAuth);
  });

  test.afterEach(() => {
    expect(server500s, `Unexpected HTTP >= 500 responses: ${server500s.join('; ')}`).toEqual([]);
  });

  test('T1: Tab 1 (Vùng trồng & PUC) — Bộ lọc, Xuất Excel, Validation lỗi, Thêm via WebGIS Picker, Sửa, Chuyển Tab/Bản đồ', async ({ page, request }) => {
    test.setTimeout(90000);
    await page.goto('/agriculture/plots');

    await expect(page.getByRole('heading', { name: /Quản trị Vùng sản xuất & Mã số vùng trồng/i })).toBeVisible();

    // Verify all main tabs & view switchers exist
    const tab1 = page.getByRole('button', { name: /Tab 1: Danh Sách Vùng Trồng & Mã PUC/i });
    const tab2 = page.getByRole('button', { name: /Tab 2: Phân Lô Thửa Đất Canh Tác/i });
    const mapSwitch = page.getByRole('button', { name: /Bản Đồ Số GIS/i }).first();
    await expect(tab1).toBeVisible();
    await expect(tab2).toBeVisible();
    await expect(mapSwitch).toBeVisible();

    // Test Tab 1 PUC filter pills (labels include counts like "Tất cả (N)")
    await page.getByRole('button', { name: /^Đã cấp PUC/i }).click();
    await page.getByRole('button', { name: /^Chưa cấp PUC/i }).click();
    await page.getByRole('button', { name: /^Tất cả/i }).first().click();

    // Test crop filter & search on Tab 1 using dynamic existing first unit code
    const firstRowText = (await page.locator('tbody tr').first().innerText()) || '';
    const existingCodeMatch = firstRowText.match(/VT-[A-Z0-9-]+/);
    const existingUnitCode = existingCodeMatch ? existingCodeMatch[0] : 'VT-DALAT-01';

    const cropSelect = page.locator('select').filter({ hasText: 'Tất cả cây trồng' });
    await expect(cropSelect).toBeVisible();
    const searchUnit = page.getByPlaceholder('Tìm mã vùng, tên, mã PUC...');
    await searchUnit.fill(existingUnitCode);
    await expect(page.locator('tbody tr').filter({ hasText: existingUnitCode }).first()).toBeVisible();
    await searchUnit.fill('');

    // Test Export Excel on Tab 1
    const [unitExcelDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất Excel' }).first().click(),
    ]);
    expect(unitExcelDownload.suggestedFilename()).toContain('.xlsx');

    // Open Create Production Unit Modal
    await page.getByRole('button', { name: /Khai báo vùng trồng mới/i }).click();
    const unitModalTitle = page.getByRole('heading', { name: /Khai Báo Vùng Trồng Chuyên Canh Mới/i });
    await expect(unitModalTitle).toBeVisible();

    // NEGATIVE 1: Empty required field fails HTML5 validation
    const unitForm = page.locator('form').filter({ has: page.getByPlaceholder('VD: Vùng Trồng Ớt Chuông Sweet Palermo Hòn Bồ') });
    const isFormValidEmpty = await unitForm.evaluate((el) => (el as HTMLFormElement).checkValidity());
    expect(isFormValidEmpty).toBe(false);

    // NEGATIVE 2: Duplicate existing unit_code -> Backend 409 Conflict displayed in modal error banner
    await page.getByPlaceholder('VD: Vùng Trồng Ớt Chuông Sweet Palermo Hòn Bồ').fill('Test Trùng Mã Vùng');
    await page.getByPlaceholder('VT-DALAT-01').fill(existingUnitCode);
    await page.getByPlaceholder('15.0').fill('2.5');
    await page.getByPlaceholder('Ớt chuông Sweet Palermo', { exact: true }).fill('Ớt chuông');
    await page.getByRole('button', { name: 'Tạo vùng trồng' }).click();
    await expect(page.getByText(/Cảnh báo không thể lưu dữ liệu/i)).toBeVisible();

    // NEGATIVE 3: Backend validation check for area <= 0 (422 / 400)
    const badAreaRes = await request.post(`${E2E_API_BASE}/production-units`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
      data: {
        unit_code: `VT-BAD-${UID}`,
        name: 'Vùng Diện Tích Âm',
        crop: 'Ớt chuông',
        area: 0,
      },
    });
    expect([400, 422]).toContain(badAreaRes.status());

    // POSITIVE: Fill valid data + open WebGIS Studio Modal to draw polygon & compute area
    await page.getByPlaceholder('VD: Vùng Trồng Ớt Chuông Sweet Palermo Hòn Bồ').fill(unitName);
    await page.getByPlaceholder('VT-DALAT-01').fill(unitCode);
    await page.getByPlaceholder('Ớt chuông Sweet Palermo', { exact: true }).fill('Ớt chuông E2E');
    await page.getByPlaceholder('PUC-49-015-9923').fill(`PUC-E2E-${UID}`);

    await page.getByRole('button', { name: /Mở Bản Đồ Vệ Tinh & Vẽ Ranh Giới/i }).click();
    await expect(page.getByText('WGS-84 WebGIS')).toBeVisible();

    // Switch layers inside GisLocationPickerModal
    await page.getByRole('button', { name: /Esri/i }).click();
    await page.getByRole('button', { name: /Vector/i }).click();
    await page.getByRole('button', { name: /Google HD/i }).click();

    // Switch tool PIN -> POLYGON and draw 4 vertices on Leaflet map inside modal
    await page.getByRole('button', { name: /Chọn Ghim Tọa Độ Tâm/i }).click();
    const modalMap = page.locator('.leaflet-container').last();
    await expect(modalMap).toBeVisible();
    await drawPolygonOnMap(page, modalMap, [[0.5, 0.5]]);

    await page.getByRole('button', { name: /Vẽ Đa Giác Ranh Giới/i }).click();
    await drawPolygonOnMap(page, modalMap, [
      [0.35, 0.35],
      [0.65, 0.35],
      [0.65, 0.65],
      [0.35, 0.65],
    ]);
    // Test undo point then re-add 4th point
    await page.getByRole('button', { name: /Hoàn tác đỉnh/i }).click();
    await expect(page.getByRole('button', { name: /Vẽ Đa Giác Ranh Giới \(3 đỉnh\)/i })).toBeVisible();
    await drawPolygonOnMap(page, modalMap, [[0.35, 0.65]]);
    await expect(page.getByRole('button', { name: /Vẽ Đa Giác Ranh Giới \(4 đỉnh\)/i })).toBeVisible();

    await page.getByRole('button', { name: /Áp Dụng Vào Biểu Mẫu/i }).click();

    // Ensure lat/lng & area auto-filled cleanly (> 0)
    const areaVal = await page.getByPlaceholder('15.0').inputValue();
    expect(Number(areaVal)).toBeGreaterThan(0);

    // Submit ProductionUnit creation
    const [createUnitRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/production-units') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Tạo vùng trồng' }).click(),
    ]);
    expect(createUnitRes.status()).toBe(201);
    const createdUnitJson = await createUnitRes.json();
    createdUnitId = createdUnitJson.data?.id || createdUnitJson.id || '';
    expect(createdUnitId).toBeTruthy();

    // Verify new row appears in Tab 1 table (search if paginated past page 1)
    await searchUnit.fill(unitCode);
    const unitRow = page.locator('tbody tr').filter({ hasText: unitCode }).first();
    await expect(unitRow).toBeVisible();

    // EDIT Production Unit: click edit button ("Sửa hồ sơ vùng trồng") on created row
    await unitRow.getByRole('button', { name: 'Sửa hồ sơ vùng trồng' }).click();
    await expect(page.getByRole('heading', { name: /Chỉnh Sửa Vùng Trồng/i })).toBeVisible();
    await page.getByPlaceholder('VD: Vùng Trồng Ớt Chuông Sweet Palermo Hòn Bồ').fill(updatedUnitName);
    await page.locator('select').filter({ hasText: 'Đang chờ đánh giá lại PUC (BR-FARM-005)' }).selectOption('UNDER_PUC_REVIEW');

    const [updateUnitRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/production-units/${createdUnitId}`) && r.request().method() === 'PATCH'),
      page.getByRole('button', { name: 'Lưu thay đổi' }).click(),
    ]);
    expect(updateUnitRes.status()).toBe(200);

    await expect(page.locator('tbody tr').filter({ hasText: updatedUnitName }).first()).toBeVisible();
    await searchUnit.fill('');

    // Test "Chờ thẩm định" filter matches updated unit
    await page.getByRole('button', { name: /^Chờ thẩm định/i }).click();
    await expect(page.locator('tbody tr').filter({ hasText: unitCode }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Tất cả/i }).first().click();

    // Test "Xem bản đồ GIS của vùng này" quick button on row switches to map view, then return to table
    await searchUnit.fill(unitCode);
    await page.locator('tbody tr').filter({ hasText: unitCode }).first().getByRole('button', { name: 'Xem bản đồ GIS của vùng này' }).click();
    await expect(page.locator('.leaflet-container').first()).toBeVisible();
    await page.getByRole('button', { name: /Xem Bảng Dữ Liệu/i }).click();
  });

  test('T2: Tab 2 (Phân Lô Thửa Đất) — Bộ lọc, Validation lỗi, Thêm, Drawer 3 Tab, Phân công, Sửa (PHI), Xóa Guard 422 & Xóa sạch', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/agriculture/plots');

    // Switch to Tab 2 and wait for farm plots data to finish loading
    await page.getByRole('button', { name: /Tab 2: Phân Lô Thửa Đất Canh Tác/i }).click();
    await expect(page.locator('#unit-selector')).toBeVisible();
    await expect(page.locator('tbody tr').first()).toBeVisible();

    // Export Excel on ALL plots first (existing plots > 0)
    const [plotExcelDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất Excel' }).first().click(),
    ]);
    expect(plotExcelDownload.suggestedFilename()).toContain('.xlsx');

    // Select E2E unit in CompactUnitSelectorBar
    await page.locator('#unit-selector').selectOption(createdUnitId);
    await expect(page.getByText(new RegExp(`PUC: PUC-E2E-${UID}`))).toBeVisible();

    // Test status filter pills with counts in parentheses
    await page.getByRole('button', { name: /^Đang canh tác/i }).click();
    await page.getByRole('button', { name: /^Nghỉ vụ/i }).click();
    await page.getByRole('button', { name: /^Tất cả/i }).first().click();

    // Open Add Farm Plot Modal
    await page.getByRole('button', { name: /Thêm thửa đất mới/i }).click();
    await expect(page.getByRole('heading', { name: /Khai Báo Thửa Đất \/ Phân Lô Mới/i })).toBeVisible();

    // NEGATIVE 1: Empty form fails HTML5 validation
    const addPlotForm = page.locator('form').filter({ has: page.getByPlaceholder('Ví dụ: THUA-01') });
    expect(await addPlotForm.evaluate((el) => (el as HTMLFormElement).checkValidity())).toBe(false);

    // POSITIVE: Create Plot 1 (plotCodeMain) using WebGIS Studio Modal
    await page.getByPlaceholder('Ví dụ: THUA-01').fill(plotCodeMain);
    await page.getByRole('button', { name: /Mở Bản Đồ & Vẽ Ranh Giới/i }).click();
    const modalMap = page.locator('.leaflet-container').last();
    await expect(modalMap).toBeVisible();
    await drawPolygonOnMap(page, modalMap, [
      [0.4, 0.4],
      [0.6, 0.4],
      [0.6, 0.6],
      [0.4, 0.6],
    ]);
    await page.getByRole('button', { name: /Áp Dụng Vào Biểu Mẫu/i }).click();

    // Override clean hectare area for deterministic testing
    await page.getByPlaceholder('Ví dụ: 0.5').fill('1.5');
    await expect(page.getByText(/Hạn Mức Sản Lượng Thu Hoạch Trần Sinh Thái/i)).toBeVisible();

    const [createPlot1Res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/production-units/${createdUnitId}/plots`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Xác Nhận Thêm Thửa' }).click(),
    ]);
    expect(createPlot1Res.status()).toBe(201);
    const createdPlot1Json = await createPlot1Res.json();
    createdMainPlotId = createdPlot1Json.data?.id || createdPlot1Json.id || '';
    expect(createdMainPlotId).toBeTruthy();

    await expect(page.locator('tbody tr').filter({ hasText: plotCodeMain }).first()).toBeVisible();

    // NEGATIVE 2: Duplicate plot_code in same unit -> 409 Conflict shown inside modal error banner
    await page.getByRole('button', { name: /Thêm thửa đất mới/i }).click();
    await page.getByPlaceholder('Ví dụ: THUA-01').fill(plotCodeMain);
    await page.getByPlaceholder('Ví dụ: 0.5').fill('0.8');
    const [dupPlotRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/production-units/${createdUnitId}/plots`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Xác Nhận Thêm Thửa' }).click(),
    ]);
    expect(dupPlotRes.status()).toBe(409);
    await expect(page.getByText(/Cảnh báo không thể tạo thửa đất/i)).toBeVisible();

    // Re-use already open AddFarmPlotModal to create Plot 2 (plotCodeDel) for delete test
    await page.getByPlaceholder('Ví dụ: THUA-01').fill(plotCodeDel);
    await page.getByPlaceholder('Ví dụ: 0.5').fill('1.25');
    const [createPlot2Res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/production-units/${createdUnitId}/plots`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Xác Nhận Thêm Thửa' }).click(),
    ]);
    expect(createPlot2Res.status()).toBe(201);
    await expect(page.locator('tbody tr').filter({ hasText: plotCodeDel }).first()).toBeVisible();

    // Also create Plot 3 (plotCodeMapClean - kept unassigned briefly to verify "Chưa phân công" fallback in T3)
    await page.getByRole('button', { name: /Thêm thửa đất mới/i }).click();
    await page.getByPlaceholder('Ví dụ: THUA-01').fill(plotCodeMapClean);
    await page.getByPlaceholder('Ví dụ: 0.5').fill('0.75');
    const [createPlot3Res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/production-units/${createdUnitId}/plots`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Xác Nhận Thêm Thửa' }).click(),
    ]);
    expect(createPlot3Res.status()).toBe(201);

    // VIEW DRAWER (3 sub-tabs) for Plot 1
    const plot1Row = page.locator('tbody tr').filter({ hasText: plotCodeMain }).first();
    await plot1Row.getByRole('button', { name: 'Chi tiết' }).click();
    const drawer = page.locator('.fixed.inset-y-0.right-0');
    await expect(drawer.getByText(/Đạt chuẩn thời gian cách ly \(PHI Clean\)/i)).toBeVisible();

    // Drawer Sub-tab 2: Xã viên (0) -> Truthful empty state + Assign button
    await drawer.getByRole('button', { name: /Xã viên \(/i }).click();
    await expect(drawer.getByText(/Chưa có xã viên nào được phân công/i)).toBeVisible();

    // Drawer Sub-tab 3: Nhật ký canh tác -> Truthful empty state
    await drawer.getByRole('button', { name: /Nhật ký canh tác/i }).click();
    await expect(drawer.getByText(/Chưa có nhật ký ghi chép cho thửa này/i)).toBeVisible();

    // Return to Drawer Sub-tab 2 & click "Gán xã viên ngay" to open PlotAssignmentModal
    await drawer.getByRole('button', { name: /Xã viên \(/i }).click();
    await drawer.getByRole('button', { name: /Gán xã viên ngay/i }).click();
    const assignModal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('button', { name: /Xác nhận Phân công Xã viên/i }) }).last();
    await expect(assignModal).toBeVisible();

    const memberSelect = assignModal.locator('select').first();
    const firstOptVal = await memberSelect.locator('option').first().getAttribute('value');
    if (firstOptVal) {
      await memberSelect.selectOption(firstOptVal);
    }

    const [assignRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/farm-plots/${createdMainPlotId}/member-assignments`) && r.request().method() === 'POST'),
      assignModal.getByRole('button', { name: /Xác nhận Phân công Xã viên/i }).click(),
    ]);
    expect([200, 201]).toContain(assignRes.status());

    // Close PlotAssignmentModal via its header X button, verify Drawer tab updated, then close Drawer
    await assignModal.locator('button').first().click();
    await page.keyboard.press('Escape');

    // EDIT Plot 1: Test invalid area = 0 then valid update to IN_QUARANTINE
    await plot1Row.locator('button[title="Sửa thửa đất"]').click();
    await expect(page.getByRole('heading', { name: new RegExp(`Chỉnh Sửa Thửa Đất \\(${plotCodeMain}\\)`) })).toBeVisible();

    // NEGATIVE 3: Invalid area = 0 blocked in EditFarmPlotModal
    await page.getByPlaceholder('4.5').fill('0');
    await page.getByRole('button', { name: /Lưu Thay Đổi/i }).click();
    await expect(page.getByText(/Vui lòng nhập Mã thửa đất và Diện tích \(> 0\)/i)).toBeVisible();

    // POSITIVE EDIT: Valid area 2.5 ha & status IN_QUARANTINE
    await page.getByPlaceholder('4.5').fill('2.5');
    await page.locator('select').filter({ hasText: 'Cách ly an toàn PHI (IN_QUARANTINE)' }).selectOption('IN_QUARANTINE');
    await page.locator('input[type="date"]').fill('2026-12-30');
    await page.getByPlaceholder('49-302-05-128').fill('49-302-05-999');

    const [editPlotRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/farm-plots/${createdMainPlotId}`) && r.request().method() === 'PATCH'),
      page.getByRole('button', { name: /Lưu Thay Đổi/i }).click(),
    ]);
    expect(editPlotRes.status()).toBe(200);
    await expect(page.locator('tbody tr').filter({ hasText: plotCodeMain }).first().getByText(/Cách ly PHI/i)).toBeVisible();

    // DELETE GUARD NEGATIVE: Attempt deleting Plot 1 (has active member assignment -> 422 ERR_PLOT_HAS_ACTIVITY_RECORDS)
    await page.locator('tbody tr').filter({ hasText: plotCodeMain }).first().locator('button[title="Xóa thửa đất"]').click();
    await expect(page.getByRole('heading', { name: /Xóa \/ Ngưng Canh Tác Thửa Đất/i })).toBeVisible();

    const [blockedDelRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/farm-plots/${createdMainPlotId}`) && r.request().method() === 'DELETE'),
      page.getByRole('button', { name: 'Xác nhận Xóa' }).click(),
    ]);
    expect(blockedDelRes.status()).toBe(422);
    // Cancel modal after guard rejection and verify Plot 1 still exists in table
    const cancelBtn = page.getByRole('button', { name: 'Hủy bỏ' });
    if (await cancelBtn.isVisible()) {
      await cancelBtn.click();
    }
    await expect(page.locator('tbody tr').filter({ hasText: plotCodeMain }).first()).toBeVisible();

    // DELETE POSITIVE: Delete unused Plot 2 (plotCodeDel)
    const plot2Row = page.locator('tbody tr').filter({ hasText: plotCodeDel }).first();
    await plot2Row.locator('button[title="Xóa thửa đất"]').click();
    await expect(page.getByRole('heading', { name: /Xóa \/ Ngưng Canh Tác Thửa Đất/i })).toBeVisible();
    const [okDelRes] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/farm-plots/')),
      page.getByRole('button', { name: 'Xác nhận Xóa' }).click(),
    ]);
    expect(okDelRes.status()).toBe(200);
    await expect(page.locator('tbody tr').filter({ hasText: plotCodeDel })).toHaveCount(0);
  });

  test('T3: Bản Đồ Số GIS, Vẽ Ranh Giới, Lỗi bản đồ, Sổ Đỏ VN-2000, In/PDF/Excel/GeoJSON (Mẫu 01-PUC), RBAC 403', async ({ page, request }) => {
    test.setTimeout(120000);
    const alerts: string[] = [];
    page.on('dialog', async (dialog) => {
      alerts.push(dialog.message());
      await dialog.accept();
    });

    await page.goto('/agriculture/plots');
    await expect(page.getByRole('heading', { name: /Quản trị Vùng sản xuất & Mã số vùng trồng/i })).toBeVisible();

    // Switch to Map View ("Bản Đồ Số GIS")
    await page.getByRole('button', { name: /Bản Đồ Số GIS/i }).first().click();
    const mainMap = page.locator('.leaflet-container').first();
    await expect(mainMap).toBeVisible();
    const mapBox = await mainMap.boundingBox();
    expect(mapBox && mapBox.width > 300 && mapBox.height > 200).toBe(true);

    // Filter MiniGrid by E2E unit pill
    await page.getByRole('button', { name: unitCode, exact: true }).click();
    await expect(page.locator('button').filter({ hasText: plotCodeMain }).first()).toBeVisible();
    await expect(page.locator('button').filter({ hasText: plotCodeMapClean }).first()).toBeVisible();

    // Switch all 4 satellite / vector map layers on FarmPlotToolbar
    await page.getByRole('button', { name: /Esri True-Color/i }).click();
    await page.getByRole('button', { name: /Sentinel-2 NDVI/i }).click();
    await page.getByRole('button', { name: /Vector Địa chính/i }).click();
    await page.getByRole('button', { name: /Vệ tinh Google HD/i }).click();

    // Status filter on map toolbar
    await page.getByRole('button', { name: /Cách ly PHI/i }).first().click();
    await expect(page.locator('button').filter({ hasText: plotCodeMain }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Tất cả/i }).first().click();

    // Test FitBounds, Zoom In/Out, Offline Tile Cache, Fullscreen
    await page.getByRole('button', { name: /Khung Vùng Trồng/i }).click();
    await page.locator('button[title="Phóng to bản đồ"]').click();
    await page.locator('button[title="Thu nhỏ bản đồ"]').click();
    await page.getByRole('button', { name: /Lưu Đệm Ngoại Tuyến/i }).click();
    await page.waitForTimeout(300);

    // Test ActiveCard truthful "Chưa phân công" on unassigned plotCodeMapClean (NO hardcoded Nguyen Van Tien fallback)
    await page.locator('button').filter({ hasText: plotCodeMapClean }).first().click();
    await expect(page.getByText('Chưa phân công')).toBeVisible();
    await expect(page.locator('text=Nguyễn Văn Tiến (XV-001)')).toHaveCount(0);

    // Close ActiveCard before testing unselected drawing error case
    await page.locator('button[title="Đóng thẻ chi tiết"]').click();

    // MAP NEGATIVE: Enter Draw Mode -> click < 3 points (Save button must stay disabled) -> add 3rd point -> attempt Save without activePlot -> expect alert dialog
    await page.getByRole('button', { name: /Vẽ Ranh Giới/i }).click();
    const savePolyBtn = page.getByRole('button', { name: /Lưu vào thửa/i });
    await expect(savePolyBtn).toBeDisabled();

    await drawPolygonOnMap(page, mainMap, [
      [0.22, 0.35],
      [0.30, 0.35],
    ]);
    await expect(savePolyBtn).toBeDisabled();

    // Undo point & complete 3rd point
    await page.getByRole('button', { name: /Lùi/i }).click();
    await drawPolygonOnMap(page, mainMap, [
      [0.30, 0.35],
      [0.30, 0.50],
    ]);
    await expect(savePolyBtn).toBeEnabled();

    const alertCountBefore = alerts.length;
    await savePolyBtn.click();
    await page.waitForTimeout(250);
    expect(alerts.slice(alertCountBefore).some((m) => m.includes('Vui lòng chọn một thửa đất'))).toBe(true);

    // Cancel draw mode
    await page.getByRole('button', { name: /^Hủy$/i }).click();

    // MAP POSITIVE 1: Select plotCodeMain -> Draw 4 vertices -> Save Polygon -> Verify payload sends ha (NOT m2!)
    await page.locator('button').filter({ hasText: plotCodeMain }).first().click();
    await page.getByRole('button', { name: /Vẽ Ranh Giới/i }).click();
    await drawPolygonOnMap(page, mainMap, [
      [0.42, 0.42],
      [0.54, 0.42],
      [0.54, 0.54],
      [0.42, 0.54],
    ]);

    const [saveMapPolyReq, saveMapPolyRes] = await Promise.all([
      page.waitForRequest((req) => req.url().includes(`/farm-plots/`) && req.method() === 'PATCH'),
      page.waitForResponse((res) => res.url().includes(`/farm-plots/`) && res.request().method() === 'PATCH'),
      page.getByRole('button', { name: /Lưu vào thửa/i }).click(),
    ]);
    expect(saveMapPolyRes.status()).toBe(200);
    const polyPayload = JSON.parse(saveMapPolyReq.postData() || '{}');
    expect(polyPayload.geometry_geojson?.type).toBe('Polygon');
    expect(Number(polyPayload.area)).toBeGreaterThanOrEqual(0.01);
    expect(Number(polyPayload.area)).toBeLessThan(500); // Hectares check (previously sent m2 e.g. 5000+)

    // VN-2000 MODAL: Invalid input (< 3 points) & Valid Sample Don Duong Apply
    await page.getByRole('button', { name: /VN-2000/i }).first().click();
    await expect(page.getByRole('heading', { name: /Chuyển Đổi Tọa Độ Địa Chính Sổ Đỏ VN-2000/i })).toBeVisible();

    const applyVn2000Btn = page.getByRole('button', { name: /Áp Dụng Tọa Độ Vào Thửa Đất/i });
    await expect(applyVn2000Btn).toBeDisabled();

    // NEGATIVE 1: Unparseable text keeps submit disabled
    await page.locator('textarea').fill('Du lieu khong hop le ABC XYZ');
    await expect(applyVn2000Btn).toBeDisabled();

    // NEGATIVE 2: Only 2 points -> resolves 2 points (< 3 required) and keeps submit disabled
    await page.locator('textarea').fill('1  1318450.25  452100.80\n2  1318520.60  452140.20');
    await expect(page.getByText(/Kết quả phân giải \(2 đỉnh\)/i)).toBeVisible();
    await expect(applyVn2000Btn).toBeDisabled();

    // POSITIVE: Click sample coordinates & Apply
    await page.getByRole('button', { name: /Điền mẫu thử nghiệm \(Đơn Dương\)/i }).click();
    await expect(page.getByText(/Kết quả phân giải/i)).toBeVisible();
    await expect(applyVn2000Btn).toBeEnabled();

    const [vn2000Req, vn2000Res] = await Promise.all([
      page.waitForRequest((req) => req.url().includes(`/farm-plots/`) && req.method() === 'PATCH'),
      page.waitForResponse((res) => res.url().includes(`/farm-plots/`) && res.request().method() === 'PATCH'),
      applyVn2000Btn.click(),
    ]);
    expect(vn2000Res.status()).toBe(200);
    const vn2000Payload = JSON.parse(vn2000Req.postData() || '{}');
    expect(Array.isArray(vn2000Payload.vn2000_coordinates)).toBe(true);
    expect(vn2000Payload.vn2000_coordinates.length).toBeGreaterThanOrEqual(4);
    expect(Number(vn2000Payload.area)).toBeLessThan(10); // ~0.58 ha

    // Delete clean plotCodeMapClean via API so test leaves minimal clean E2E state
    await request.delete(`${E2E_API_BASE}/farm-plots/${await getPlotIdByCode(request, adminAuth.token, createdUnitId, plotCodeMapClean)}`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });

    // PRINT & MULTI-FORMAT EXPORT MODAL (Mẫu 01-PUC: Print, PDF, Excel, GeoJSON)
    await stubWindowPrint(page);
    await page.getByRole('button', { name: /Xuất Mẫu 01-PUC/i }).click();
    await expect(page.getByRole('heading', { name: /Xuất Hồ Sơ Mã Số Vùng Trồng & Thửa Đất \(Mẫu 01-PUC\)/i })).toBeVisible();
    await expect(page.getByText(unitCode).first()).toBeVisible();
    await expect(page.getByText(plotCodeMain).first()).toBeVisible();

    // In trực tiếp
    await page.getByRole('button', { name: /In Trực Tiếp/i }).click();
    expect(await page.evaluate(() => (window as any).__printCallCount)).toBe(1);

    // Tải Excel (.xlsx)
    const [pucXlsxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Tải Excel \(\.xlsx\)/i }).click(),
    ]);
    expect(pucXlsxDownload.suggestedFilename()).toContain('.xlsx');

    // Tải GeoJSON
    const [pucGeoJsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /^GeoJSON$/i }).click(),
    ]);
    expect(pucGeoJsonDownload.suggestedFilename()).toContain('.geojson');

    // Tải File PDF
    const pdfBtn = page.getByRole('button', { name: /Tải File PDF/i });
    await pdfBtn.click();
    await expect(pdfBtn).toBeEnabled({ timeout: 25000 });

    await page.locator('button[title="Đóng hộp thoại"]').click();

    // RBAC NEGATIVE CHECK: STOREKEEPER (thukho01) has AGRICULTURE.READ only -> 403 on mutations
    const storekeeperAuth = await getE2EAuth(request, 'thukho01', 'password123');
    const headers = { Authorization: `Bearer ${storekeeperAuth.token}` };

    const readPlotsRes = await request.get(`${E2E_API_BASE}/farm-plots`, { headers });
    expect(readPlotsRes.status()).toBe(200);

    const rbacCreateUnit = await request.post(`${E2E_API_BASE}/production-units`, {
      headers,
      data: { unit_code: `VT-RBAC-${UID}`, name: 'Forbidden', crop: 'Test', area: 1 },
    });
    expect(rbacCreateUnit.status()).toBe(403);

    const rbacCreatePlot = await request.post(`${E2E_API_BASE}/production-units/${createdUnitId}/plots`, {
      headers,
      data: { plot_code: `THUA-RBAC-${UID}`, area: 1 },
    });
    expect(rbacCreatePlot.status()).toBe(403);

    const rbacPatchPlot = await request.patch(`${E2E_API_BASE}/farm-plots/${createdMainPlotId}`, {
      headers,
      data: { area: 9.9 },
    });
    expect(rbacPatchPlot.status()).toBe(403);

    const rbacDelPlot = await request.delete(`${E2E_API_BASE}/farm-plots/${createdMainPlotId}`, { headers });
    expect(rbacDelPlot.status()).toBe(403);
  });
});

async function getPlotIdByCode(
  request: Parameters<Parameters<typeof test>[2]>[0]['request'],
  token: string,
  unitId: string,
  plotCode: string
): Promise<string> {
  const res = await request.get(`${E2E_API_BASE}/production-units/${unitId}/plots`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  const list = body.data || body || [];
  const found = Array.isArray(list) ? list.find((p: any) => p.plot_code === plotCode) : null;
  return found?.id || '';
}
