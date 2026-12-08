import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

const UID = Date.now().toString().slice(-6);
const TEST_WH_CODE = `KHO-E2E-${UID}`;
const TEST_WH_NAME = `Kho Kiểm Thử E2E ${UID}`;
const TEST_WH_NAME_EDITED = `Kho E2E Đã Sửa ${UID}`;
const TEST_MAT_CODE = `E2EVT${UID}`;
const TEST_MAT_NAME = `Phân bón E2E Test ${UID}`;
const TEST_MAT_NAME_EDITED = `Phân bón E2E Updated ${UID}`;
const TEST_MAT_DEL_CODE = `E2EDEL${UID}`;
const TEST_MAT_DEL_NAME = `Vật tư Nháp Xóa ${UID}`;
const TEST_BATCH_CODE = `LOT-E2E-${UID}`;
const TEST_TOOL_SERIAL = `SN-E2E-TOOL-${UID}`;

async function setBrowserSession(page: Page, request: APIRequestContext, username: string) {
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

test.describe.serial('Kiểm thử toàn diện Vật tư & Nông cụ (8 Tab + Kho + CRUD + Invalid Cases + SoD)', () => {
  let server500Errors: string[] = [];
  let createdBatchReceiptId = '';

  test.beforeEach(async ({ page }) => {
    server500Errors = [];
    page.on('response', (res) => {
      if (res.status() >= 500) {
        server500Errors.push(`${res.status()} ${res.url()}`);
      }
    });
  });

  test.afterEach(async () => {
    expect(server500Errors, `Phát hiện lỗi 500 từ server: ${server500Errors.join(', ')}`).toEqual([]);
  });

  test('1. Hệ thống Kho (WarehouseManagementModal): Xem, Invalid (rỗng/trùng mã/xóa kho đang dùng), Thêm, Sửa, Xóa', async ({
    page,
    request,
  }) => {
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/inventory/materials');
    await expect(page.getByText('Quản trị Kho Vật tư Nông nghiệp')).toBeVisible();

    await page.getByRole('button', { name: 'Hệ thống kho' }).click();
    await expect(page.getByText(/Danh sách điểm kho hiện tại/i)).toBeVisible();

    // Invalid: Delete in-use warehouse (KHO-TT-01) -> backend rejects & shows error message
    const inUseRow = page.locator('div.p-3\\.5').filter({ hasText: 'KHO-TT-01' }).first();
    await expect(inUseRow).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await inUseRow.locator('button[title="Xóa kho"]').click();
    await expect(page.getByText(/Không thể xóa kho đã phát sinh giao dịch/i)).toBeVisible({ timeout: 8000 });
    await expect(inUseRow).toBeVisible();

    // Open add warehouse form
    await page.getByRole('button', { name: 'Thêm điểm kho mới' }).click();

    // Invalid: Submit empty -> stays in form (HTML5 required or error state)
    await page.getByRole('button', { name: 'Lưu thông tin kho' }).click();
    await expect(page.locator('input[placeholder="VD: KHO-TONG-01"]')).toBeVisible();

    // Invalid: Duplicate warehouse_code ('KHO-TT-01') -> backend error alert shown
    await page.locator('input[placeholder="VD: KHO-TONG-01"]').fill('KHO-TT-01');
    await page.locator('input[placeholder*="Kho Vật Tư Nông Nghiệp"]').fill('Kho Trùng Mã');
    await page.getByRole('button', { name: 'Lưu thông tin kho' }).click();
    await expect(page.getByText(/đã tồn tại/i)).toBeVisible({ timeout: 8000 });

    // Valid: Create new warehouse
    await page.locator('input[placeholder="VD: KHO-TONG-01"]').fill(TEST_WH_CODE);
    await page.locator('input[placeholder*="Kho Vật Tư Nông Nghiệp"]').fill(TEST_WH_NAME);
    await page.locator('input[placeholder*="Khu A"]').fill('Khu test E2E Đà Lạt');
    await page.getByRole('button', { name: 'Lưu thông tin kho' }).click();
    await expect(page.getByText(TEST_WH_NAME)).toBeVisible();

    // Edit newly created warehouse
    const whRow = page.locator('div.p-3\\.5').filter({ hasText: TEST_WH_CODE }).filter({ hasText: TEST_WH_NAME }).first();
    await whRow.locator('button[title="Chỉnh sửa kho"]').click();

    const editNameInput = page.locator('input[placeholder*="Kho Vật Tư Nông Nghiệp"]');
    await expect(editNameInput).toBeVisible();
    await editNameInput.fill(TEST_WH_NAME_EDITED);
    await page.getByRole('button', { name: 'Lưu thông tin kho' }).click();
    await expect(page.getByText(TEST_WH_NAME_EDITED)).toBeVisible();

    // Delete newly created unused warehouse
    page.once('dialog', (d) => d.accept());
    const editedCard = page.locator('div.p-3\\.5').filter({ hasText: TEST_WH_CODE }).filter({ hasText: TEST_WH_NAME_EDITED }).first();
    await editedCard.locator('button[title="Xóa kho"]').click();
    await expect(page.getByText(TEST_WH_NAME_EDITED)).not.toBeVisible({ timeout: 8000 });
  });

  test('2. Tab 1 - Danh mục Vật tư: Xem, Lọc, Drawer, Invalid (rỗng/trùng SKU/xóa VT đang dùng), Thêm, Sửa, Xóa', async ({
    page,
    request,
  }) => {
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/inventory/materials');
    await expect(page.getByPlaceholder(/Tìm vật tư theo tên, mã VT/i)).toBeVisible();

    // Filter test by category & search
    const searchInput = page.getByPlaceholder(/Tìm vật tư theo tên, mã VT/i);
    await searchInput.fill('MAT-PHAN-01');
    await expect(page.locator('tbody tr', { hasText: 'MAT-PHAN-01' }).first()).toBeVisible();
    await searchInput.fill('');

    // Open Add Material modal
    await page.getByRole('button', { name: 'Thêm vật tư', exact: true }).click();
    await expect(page.getByText('Thêm mới Vật tư / Nông cụ')).toBeVisible();

    // Invalid 1: Empty SKU / Name disables Save button
    const skuInput = page.locator('input[placeholder="VD: NPK-16168"]');
    const nameInput = page.locator('input[placeholder*="Phân bón NPK 16-16-8"]');
    await skuInput.fill('');
    await nameInput.fill('');
    await expect(page.getByRole('button', { name: 'Thêm mới vật tư' })).toBeDisabled();

    // Invalid 2: Duplicate existing SKU ('MAT-PHAN-01') -> toast error
    await skuInput.fill('MAT-PHAN-01');
    await nameInput.fill('Trùng SKU Test');
    await page.getByRole('button', { name: 'Thêm mới vật tư' }).click();
    await expect(page.getByText(/đã tồn tại|không thể|lỗi|SKU/i).first()).toBeVisible({ timeout: 8000 });

    // Valid: Create active test material
    await skuInput.fill(TEST_MAT_CODE);
    await nameInput.fill(TEST_MAT_NAME);
    await page.getByRole('button', { name: 'Thêm mới vật tư' }).click();
    await expect(page.getByText(TEST_MAT_NAME)).toBeVisible({ timeout: 8000 });

    // Search & View Drawer
    await searchInput.fill(TEST_MAT_NAME);
    const matRow = page.locator('tbody tr', { hasText: TEST_MAT_NAME }).first();
    await expect(matRow).toBeVisible();
    await matRow.click();
    await expect(page.getByText(TEST_MAT_CODE).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // Edit test material
    await matRow.locator('button[title="Chỉnh sửa vật tư"]').click();
    await expect(page.getByText('Chỉnh sửa Vật tư')).toBeVisible();
    await page.locator('input[placeholder*="Phân bón NPK 16-16-8"]').fill(TEST_MAT_NAME_EDITED);
    await page.getByRole('button', { name: 'Lưu cập nhật' }).click();
    await searchInput.fill(TEST_MAT_NAME_EDITED);
    await expect(page.locator('tbody tr', { hasText: TEST_MAT_NAME_EDITED }).first()).toBeVisible();

    // Create & Delete a temporary material
    await searchInput.fill('');
    await page.getByRole('button', { name: 'Thêm vật tư', exact: true }).click();
    await page.locator('input[placeholder="VD: NPK-16168"]').fill(TEST_MAT_DEL_CODE);
    await page.locator('input[placeholder*="Phân bón NPK 16-16-8"]').fill(TEST_MAT_DEL_NAME);
    await page.getByRole('button', { name: 'Thêm mới vật tư' }).click();
    await searchInput.fill(TEST_MAT_DEL_NAME);
    const delRow = page.locator('tbody tr', { hasText: TEST_MAT_DEL_NAME }).first();
    await expect(delRow).toBeVisible();
    await delRow.locator('button[title="Xóa vật tư"]').click();
    await expect(page.getByText('Xác nhận xóa vật tư?')).toBeVisible();
    await page.getByRole('button', { name: 'Xóa vật tư' }).last().click();
    await expect(page.locator('tbody tr', { hasText: TEST_MAT_DEL_CODE })).toHaveCount(0);
    await expect(page.getByText('Không tìm thấy vật tư nào phù hợp')).toBeVisible();
  });

  test('3. Tab 3 (Phiếu Nhập) & Tab 2 (Lô FEFO): Invalid, Nháp->Xóa, Nháp->Hủy, SoD (thukho01 lập / admin_htx duyệt) & Xuất hủy lô', async ({
    page,
    request,
  }) => {
    // Login as thukho01 to create receipt & verify SoD self-approval prevention
    await setBrowserSession(page, request, 'thukho01');
    await page.goto('/inventory/materials');
    await page.getByRole('button', { name: /^Phiếu Nhập kho/i }).click();

    // Invalid Stock-In: missing supplierName or qty <= 0 keeps submit disabled
    await page.getByRole('button', { name: 'Nhập kho', exact: true }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).toBeVisible();
    const optVal = await page.locator('form select').first().locator('option', { hasText: TEST_MAT_CODE }).first().getAttribute('value');
    if (optVal) await page.locator('form select').first().selectOption(optVal);
    await page.locator('form label:has-text("Số lượng") + input').fill('0');
    await expect(page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i })).toBeDisabled();

    // Create DRAFT receipt -> Delete Draft
    await page.locator('form label:has-text("Số lượng") + input').fill('20');
    await page.locator('form label:has-text("Đơn giá") + input').fill('100000');
    await page.locator('input[placeholder*="Nhập tên Nhà cung cấp"]').fill(`NCC E2E Nháp ${UID}`);
    const autoSubCheckbox = page.locator('form input[type="checkbox"]');
    if (await autoSubCheckbox.isChecked()) await autoSubCheckbox.uncheck();
    await page.getByRole('button', { name: 'Lưu nháp phiếu' }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).not.toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: /^Phiếu Nhập kho/i }).click();
    await page.getByPlaceholder(/Tìm theo mã phiếu nhập/i).fill(TEST_MAT_NAME_EDITED);

    const draftRow = page.locator('tbody tr', { hasText: `NCC E2E Nháp ${UID}` }).first();
    await expect(draftRow).toBeVisible();
    await expect(draftRow.getByText('Bản nháp')).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await draftRow.locator('button[title="Xóa phiếu nháp"]').click();
    await expect(page.locator('tbody tr', { hasText: `NCC E2E Nháp ${UID}` })).toHaveCount(0);

    // Create another DRAFT receipt -> Cancel
    await page.getByRole('button', { name: 'Nhập kho', exact: true }).click();
    const matOptVal2 = await page.locator('form select').first().locator('option', { hasText: TEST_MAT_CODE }).first().getAttribute('value');
    if (matOptVal2) await page.locator('form select').first().selectOption(matOptVal2);
    await page.locator('form label:has-text("Số lượng") + input').fill('10');
    await page.locator('form label:has-text("Đơn giá") + input').fill('100000');
    await page.locator('input[placeholder*="Nhập tên Nhà cung cấp"]').fill(`NCC E2E Hủy ${UID}`);
    if (await page.locator('form input[type="checkbox"]').isChecked()) {
      await page.locator('form input[type="checkbox"]').uncheck();
    }
    await page.getByRole('button', { name: 'Lưu nháp phiếu' }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).not.toBeVisible({ timeout: 8000 });
    const cancelRow = page.locator('tbody tr', { hasText: `NCC E2E Hủy ${UID}` }).first();
    await expect(cancelRow).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await cancelRow.locator('button[title="Hủy phiếu"]').click();
    await expect(cancelRow.getByText('Đã hủy')).toBeVisible();

    // Create SUBMITTED receipt with explicit Batch Code -> SoD must block thukho01 from approving
    await page.getByRole('button', { name: 'Nhập kho', exact: true }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).toBeVisible();
    const matOptVal3 = await page.locator('form select').first().locator('option', { hasText: TEST_MAT_CODE }).first().getAttribute('value');
    if (matOptVal3) await page.locator('form select').first().selectOption(matOptVal3);
    await page.locator('form input[placeholder="VD: 15"]').fill('50');
    await page.locator('form label:has-text("Đơn giá") + input').fill('120000');
    await page.locator('input[placeholder*="LOT-2026A"]').fill(TEST_BATCH_CODE);
    await page.locator('form input[type="date"]').first().fill('2027-12-31');
    await page.locator('input[placeholder*="Nhập tên Nhà cung cấp"]').fill(`NCC E2E Chính Thức ${UID}`);
    await page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).not.toBeVisible({ timeout: 8000 });

    const subRow = page.locator('tbody tr', { hasText: `NCC E2E Chính Thức ${UID}` }).first();
    await expect(subRow).toBeVisible();
    await expect(subRow.getByText('Chờ duyệt')).toBeVisible();
    createdBatchReceiptId = (await subRow.locator('td').first().innerText()).trim();
    // SoD check: approve button must be disabled for creator
    await expect(subRow.getByRole('button', { name: 'Duyệt' })).toBeDisabled();

    // Switch to admin_htx to approve the submitted receipt
    await switchBrowserSession(page, request, 'admin_htx');
    await page.reload();
    await page.getByRole('button', { name: /^Phiếu Nhập kho/i }).click();
    await page.getByPlaceholder(/Tìm theo mã phiếu nhập/i).fill(TEST_MAT_NAME_EDITED);
    const approveRow = page.locator('tbody tr', { hasText: `NCC E2E Chính Thức ${UID}` }).first();
    await expect(approveRow).toBeVisible();
    await approveRow.getByRole('button', { name: 'Duyệt' }).click();
    await expect(approveRow.getByText('Đã duyệt')).toBeVisible();

    // Verify new FEFO batch in Tab 2 & test Dispose batch
    await page.getByRole('button', { name: /^Lô Hạn dùng FEFO/i }).click();
    const batchSearch = page.getByPlaceholder(/Tìm mã số lô, tên vật tư/i);
    await batchSearch.fill(TEST_BATCH_CODE);
    const batchRow = page.locator('tbody tr', { hasText: TEST_BATCH_CODE }).first();
    await expect(batchRow).toBeVisible();
    await expect(batchRow).toContainText('50');

    // Invalid KCS check: Receiving an already-expired batch (2024-01-15) must be blocked by KCS gate on approve
    await page.getByRole('button', { name: 'Nhập kho', exact: true }).click();
    const matOptValExp = await page.locator('form select').first().locator('option', { hasText: TEST_MAT_CODE }).first().getAttribute('value');
    if (matOptValExp) await page.locator('form select').first().selectOption(matOptValExp);
    await page.locator('form label:has-text("Số lượng") + input').fill('5');
    await page.locator('form label:has-text("Đơn giá") + input').fill('120000');
    await page.locator('input[placeholder*="LOT-2026A"]').fill(`${TEST_BATCH_CODE}-EXP`);
    await page.locator('form input[type="date"]').first().fill('2024-01-15');
    await page.locator('input[placeholder*="Nhập tên Nhà cung cấp"]').fill(`NCC Lô Hết Hạn ${UID}`);
    await page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).not.toBeVisible({ timeout: 8000 });

    // Valid near-expiry batch (+5 days from today) specifically to test Dispose Batch (Xuất hủy lô) in Tab 2
    const nearExpiryStr = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    await page.getByRole('button', { name: 'Nhập kho', exact: true }).click();
    const matOptVal4 = await page.locator('form select').first().locator('option', { hasText: TEST_MAT_CODE }).first().getAttribute('value');
    if (matOptVal4) await page.locator('form select').first().selectOption(matOptVal4);
    await page.locator('form label:has-text("Số lượng") + input').fill('5');
    await page.locator('form label:has-text("Đơn giá") + input').fill('120000');
    await page.locator('input[placeholder*="LOT-2026A"]').fill(`${TEST_BATCH_CODE}-DAM`);
    await page.locator('form input[type="date"]').first().fill(nearExpiryStr);
    await page.locator('input[placeholder*="Nhập tên Nhà cung cấp"]').fill(`NCC Lô Hỏng ${UID}`);
    await page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i }).click();
    await expect(page.getByText('Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp')).not.toBeVisible({ timeout: 8000 });

    // thukho01 tests KCS rejection on expired batch (then cancels it), and approves near-expiry batch (cross-user SoD)
    await switchBrowserSession(page, request, 'thukho01');
    await page.reload();
    await page.getByRole('button', { name: /^Phiếu Nhập kho/i }).click();
    await page.getByPlaceholder(/Tìm theo mã phiếu nhập/i).fill(TEST_MAT_NAME_EDITED);

    const expReceiptRow = page.locator('tbody tr', { hasText: `NCC Lô Hết Hạn ${UID}` }).first();
    await expect(expReceiptRow).toBeVisible();
    await expReceiptRow.getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText(/đã hết hạn sử dụng.*từ chối nhập kho/i)).toBeVisible({ timeout: 8000 });
    page.once('dialog', (d) => d.accept());
    await expReceiptRow.locator('button[title="Hủy phiếu"]').click();
    await expect(expReceiptRow.getByText('Đã hủy')).toBeVisible();

    const damReceiptRow = page.locator('tbody tr', { hasText: `NCC Lô Hỏng ${UID}` }).first();
    await expect(damReceiptRow).toBeVisible();
    await damReceiptRow.getByRole('button', { name: 'Duyệt' }).click();
    await expect(damReceiptRow.getByText('Đã duyệt')).toBeVisible();

    await switchBrowserSession(page, request, 'admin_htx');
    await page.reload();
    await page.getByRole('button', { name: /^Lô Hạn dùng FEFO/i }).click();
    await page.getByPlaceholder(/Tìm mã số lô, tên vật tư/i).fill(`${TEST_BATCH_CODE}-DAM`);
    const damBatchRow = page.locator('tbody tr', { hasText: `${TEST_BATCH_CODE}-DAM` }).first();
    await expect(damBatchRow).toBeVisible();
    await damBatchRow.getByRole('button', { name: /Xuất hủy/i }).click();
    await expect(page.getByText('Xác nhận xuất hủy lô vật tư')).toBeVisible();
    await page.locator('input[placeholder*="Hết hạn sử dụng"]').fill('Bao bì ẩm mốc hư hỏng test E2E');
    await page.getByRole('button', { name: 'Xác nhận xuất hủy' }).click();
    await expect(damBatchRow.getByText('Đã xuất hủy')).toBeVisible();
  });

  test('4. Tab 4 (Phiếu Xuất, Mẫu 02-VT, Thu hồi vỏ BVTV) & Tab 8 (Cấp phát): Invalid (Vượt tồn, Vượt trần tín dụng, Thu hồi vỏ <=0), CRUD & SoD', async ({
    page,
    request,
  }) => {
    test.setTimeout(60000);
    await setBrowserSession(page, request, 'thukho01');
    await page.goto('/inventory/materials');
    await page.getByRole('button', { name: /Phiếu Xuất & Cấp nợ/i }).click();

    // Invalid 1: Exceeds available stock
    await page.getByRole('button', { name: /Xuất kho \/ Cấp nợ/i }).click();
    await expect(page.getByText('Lập Phiếu Xuất Kho Vật Tư (Mẫu 02-VT)')).toBeVisible();
    const matOpt = await page.locator('form select').first().locator('option', { hasText: TEST_MAT_CODE }).first().getAttribute('value');
    if (matOpt) await page.locator('form select').first().selectOption(matOpt);
    // Select TV003 (credit_limit = 35,000,000, debt = 0)
    const memberSelect1 = page.locator('form select').filter({ hasText: 'TV003' }).first();
    const tv003Val1 = await memberSelect1.locator('option', { hasText: 'TV003' }).first().getAttribute('value');
    if (tv003Val1) await memberSelect1.selectOption(tv003Val1);

    await page.locator('form label:has-text("Số lượng") + input').fill('999999');
    await expect(page.getByText(/Vượt tồn khả dụng/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i })).toBeDisabled();

    // Invalid 2: Credit limit exceeded when issuing high-priced credit advance
    await page.locator('form label:has-text("Số lượng") + input').fill('40');
    await page.locator('form label:has-text("Đơn giá") + input').fill('50000000');
    await expect(page.getByText(/vượt quá trần tín dụng/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i })).toBeDisabled();

    // Create DRAFT issue -> Delete draft
    await page.locator('form label:has-text("Số lượng") + input').fill('5');
    await page.locator('form label:has-text("Đơn giá") + input').fill('120000');
    await page.locator('form textarea').fill(`Phiếu xuất nháp E2E xóa ${UID}`);
    if (await page.locator('form input[type="checkbox"]').isChecked()) {
      await page.locator('form input[type="checkbox"]').uncheck();
    }
    await page.getByRole('button', { name: 'Lưu nháp phiếu' }).click();
    await expect(page.getByText('Lập Phiếu Xuất Kho Vật Tư (Mẫu 02-VT)')).not.toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: /^Phiếu Xuất & Cấp nợ/i }).click();

    const draftIssue = page.locator('tbody tr', { hasText: `Phiếu xuất nháp E2E xóa ${UID}` }).first();
    await expect(draftIssue).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await draftIssue.locator('button[title="Xóa phiếu nháp"]').click();
    await expect(page.locator('tbody tr', { hasText: `Phiếu xuất nháp E2E xóa ${UID}` })).toHaveCount(0);

    // Create SUBMITTED issue for MAT-BVTV-01 (pesticide) -> test SoD + Approve + Print 02-VT + Packaging return
    await page.getByRole('button', { name: /Xuất kho \/ Cấp nợ/i }).click();
    const bvtvOpt = await page.locator('form select').first().locator('option', { hasText: 'MAT-BVTV-01' }).first().getAttribute('value');
    if (bvtvOpt) await page.locator('form select').first().selectOption(bvtvOpt);
    const memberSelect2 = page.locator('form select').filter({ hasText: 'TV003' }).first();
    const tv003Val2 = await memberSelect2.locator('option', { hasText: 'TV003' }).first().getAttribute('value');
    if (tv003Val2) await memberSelect2.selectOption(tv003Val2);
    await page.locator('form label:has-text("Số lượng") + input').fill('2');
    await page.locator('form label:has-text("Đơn giá") + input').fill('310000');
    await page.locator('form textarea').fill(`Xuất BVTV E2E ${UID}`);
    await page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i }).click();
    await expect(page.getByText('Lập Phiếu Xuất Kho Vật Tư (Mẫu 02-VT)')).not.toBeVisible({ timeout: 8000 });

    const subIssue = page.locator('tbody tr', { hasText: `Xuất BVTV E2E ${UID}` }).first();
    await expect(subIssue).toBeVisible();
    await expect(subIssue.getByRole('button', { name: 'Duyệt' })).toBeDisabled(); // SoD blocked for creator

    // Switch to admin_htx: verify pending banner alert shows up & approve
    await switchBrowserSession(page, request, 'admin_htx');
    await page.reload();
    await expect(page.getByText(/phiếu kho đang chờ kiểm tra & phê duyệt/i)).toBeVisible();
    await page.getByRole('button', { name: /^Phiếu Xuất & Cấp nợ/i }).click();

    const approveIssueRow = page.locator('tbody tr', { hasText: `Xuất BVTV E2E ${UID}` }).first();
    await approveIssueRow.getByRole('button', { name: 'Duyệt' }).click();
    await expect(approveIssueRow.getByText('Đã duyệt')).toBeVisible();

    // Open Issue Detail modal (Eye icon)
    await approveIssueRow.locator('button[title="Xem chi tiết các dòng vật tư"]').click();
    await expect(page.getByText(/Chi tiết Phiếu xuất kho/i)).toBeVisible();
    await page.locator('div.fixed.inset-0.z-50 button').first().click();
    await expect(page.getByText(/Chi tiết Phiếu xuất kho/i)).not.toBeVisible();

    // Open Mẫu 02-VT modal & verify R-SYS-011 / R-SYS-012 (Print + PDF + Excel buttons exist)
    await approveIssueRow.getByRole('button', { name: '02-VT' }).click();
    await expect(page.getByRole('button', { name: 'In Phiếu' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải file PDF' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải Excel' }).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // Packaging Return modal (Thu hồi vỏ BVTV): test invalid (unchecked triple-rinse) & valid submit
    const pkgBtn = approveIssueRow.locator('button[title="Ghi nhận thu hồi vỏ BVTV"]');
    if (await pkgBtn.isVisible().catch(() => false)) {
      await pkgBtn.click();
      await expect(page.getByText(/Chỉ tiêu vỏ thuốc BVTV cần thu hồi/i)).toBeVisible();
      await page.locator('form input[type="number"]').fill('2');
      const rinseCheckbox = page.locator('form input[type="checkbox"]');
      if (await rinseCheckbox.isChecked()) await rinseCheckbox.uncheck();
      await page.getByRole('button', { name: 'Xác nhận thu hồi' }).click();
      await expect(page.getByText(/Bắt buộc xác nhận quy trình súc rửa 3 lần/i)).toBeVisible();
      // Valid return
      await rinseCheckbox.check();
      await page.getByRole('button', { name: 'Xác nhận thu hồi' }).click();
      await expect(approveIssueRow.getByText(/2\/2 vỏ/i)).toBeVisible({ timeout: 8000 });
    }

    // Tab 8: Cấp phát Xã viên
    await page.getByRole('button', { name: /Cấp phát Xã viên/i }).click();
    await expect(page.getByText(/Tổng giá trị cấp phát/i)).toBeVisible();
    await page.getByRole('button', { name: /Xuất cấp phát mới/i }).click();
    await expect(page.getByText('Lập Phiếu Xuất Kho Vật Tư (Mẫu 02-VT)')).toBeVisible();
    await page.getByRole('button', { name: 'Hủy' }).click();
  });

  test('5. Tab 5 (Nông cụ TK 005) & /tools/:serial: Cấp phát, Invalid, QR, Chi tiết, Bảo dưỡng, Hiệu chuẩn, Đổi 1:1, Báo hỏng', async ({
    page,
    request,
  }) => {
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/inventory/materials');
    await page.getByRole('button', { name: /Nông cụ \(TK 005\)/i }).click();
    await expect(page.getByText(/Tài Khoản Ngoài Bảng 005/i)).toBeVisible();

    // Open Assign Modal & check required fields block empty submit
    await page.getByRole('button', { name: /Cấp Nông Cụ Mới/i }).click();
    await expect(page.getByText(/Cấp Phát Nông Cụ Định Danh Cho Xã Viên/i)).toBeVisible();
    await page.getByRole('button', { name: 'Lưu cấp phát' }).click();
    // Still inside modal due to required selects
    await expect(page.getByText(/Cấp Phát Nông Cụ Định Danh Cho Xã Viên/i)).toBeVisible();

    // Valid Assign Tool with KCS device type + explicit serial
    const memberSel = page.locator('form select').nth(0);
    const matSel = page.locator('form select').nth(1);
    const firstMemberVal = await memberSel.locator('option').nth(1).getAttribute('value');
    const firstToolVal = await matSel.locator('option').nth(1).getAttribute('value');
    if (firstMemberVal) await memberSel.selectOption(firstMemberVal);
    if (firstToolVal) await matSel.selectOption(firstToolVal);
    await page.locator('input[placeholder*="AT-BRIX-2026-001"]').fill(TEST_TOOL_SERIAL);
    await page.locator('form select').nth(2).selectOption('BRIX_METER');
    await page.locator('input[placeholder*="Atago PAL-1"]').fill('Atago E2E');
    await page.getByRole('button', { name: 'Lưu cấp phát' }).click();

    const toolRow = page.locator('tbody tr', { hasText: TEST_TOOL_SERIAL }).first();
    await expect(toolRow).toBeVisible({ timeout: 8000 });

    // Open QR Modal
    await toolRow.locator('button[title*="Tem QR"]').click();
    await expect(page.getByText(TEST_TOOL_SERIAL).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // Recalibrate KCS Modal
    await toolRow.locator('button[title*="hiệu chuẩn KCS"]').click();
    await expect(page.getByText(/Hiệu Chuẩn & Kiểm Định Thiết Bị/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Lưu Kết Quả Kiểm Định' }).click();

    // Maintenance -> Completed Maintenance
    await toolRow.locator('button[title="Chuyển sang bảo dưỡng định kỳ"]').click();
    await expect(toolRow.getByRole('button', { name: /Bảo dưỡng xong/i })).toBeVisible();
    await toolRow.getByRole('button', { name: /Bảo dưỡng xong/i }).click();
    await expect(toolRow.locator('button[title="Đổi mới 1:1 khi nông cụ bị hỏng kỹ thuật"]')).toBeVisible();

    // Visit /tools/:serial Detail Page
    await toolRow.locator('a', { hasText: TEST_TOOL_SERIAL }).click();
    await expect(page).toHaveURL(new RegExp(`/tools/${TEST_TOOL_SERIAL}`));
    await expect(page.getByText(TEST_TOOL_SERIAL).first()).toBeVisible();
    await page.getByRole('link', { name: /Quay lại Quản lý Nông cụ/i }).click();
    await expect(page.getByText(/Tài Khoản Ngoài Bảng 005/i)).toBeVisible();

    // Replace 1:1 Modal test on the created tool
    const backToolRow = page.locator('tbody tr', { hasText: TEST_TOOL_SERIAL }).first();
    await backToolRow.locator('button[title="Đổi mới 1:1 khi nông cụ bị hỏng kỹ thuật"]').click();
    await expect(page.getByText(/Cơ Chế Đổi Mới 1:1/i)).toBeVisible();
    await page.locator('textarea[placeholder*="Gãy lò xo trợ lực"]').fill('Đổi mới 1:1 kiểm thử E2E');
    await page.getByRole('button', { name: 'Xác nhận Đổi 1:1' }).click();
    await expect(page.locator('tbody tr', { hasText: TEST_TOOL_SERIAL }).first()).toBeVisible({ timeout: 8000 });

    // Old tool became DAMAGED_RETURNED; replacement row can also be transitioned cleanly
    const replacementRow = page.locator('tbody tr', { hasText: `[${TEST_TOOL_SERIAL}]` }).first();
    if (await replacementRow.isVisible().catch(() => false)) {
      const dmgBtn = replacementRow.locator('button[title="Báo hỏng & thu hồi về kho"]');
      if (await dmgBtn.isVisible().catch(() => false)) {
        page.once('dialog', (d) => d.accept());
        await dmgBtn.click();
        await expect(replacementRow.getByText(/Hỏng đã thu hồi/i)).toBeVisible();
      }
    }
  });

  test('6. Tab 6 (Đối soát 3 chiều) & Tab 7 (Kiểm kê kho & Khóa kho INV-RULE-005): Xem, Bằng chứng, Tạo, Invalid rỗng, Chặn xuất khi kiểm kê, Xóa/Duyệt/Hủy', async ({
    page,
    request,
  }) => {
    test.setTimeout(60000);
    await setBrowserSession(page, request, 'admin_htx');
    await page.goto('/inventory/materials');

    // Tab 6: Đối soát 3 chiều
    await page.getByRole('button', { name: /Đối soát cuối vụ \(3 chiều\)/i }).click();
    await expect(page.getByText(/Chạy lại đối soát/i)).toBeVisible();
    await page.getByRole('button', { name: /Chạy lại đối soát/i }).click();
    const evBtn = page.locator('button[title*="bằng chứng"], button:has-text("Bằng chứng")').first();
    if (await evBtn.isVisible().catch(() => false)) {
      await evBtn.click();
      await expect(page.getByText(/Chứng từ|Nhật ký/i).first()).toBeVisible();
      await page.locator('div.fixed.inset-0.z-50 button').filter({ has: page.locator('svg') }).first().click();
    }

    // Tab 7: Kiểm kê kho
    await page.getByRole('button', { name: /^Kiểm kê kho/i }).click();
    await page.getByRole('button', { name: 'Tạo đợt kiểm kê' }).click();

    // Invalid: Submit with 0 items -> error toast
    await page.getByRole('button', { name: 'Tạo phiếu kiểm kê' }).click();
    await expect(page.getByText(/Vui lòng chọn ít nhất 1 mặt hàng/i)).toBeVisible();

    // Test 6A: Create DRAFT count -> Delete Draft Count
    await page.locator('input[placeholder*="Kiểm kê định kỳ"]').fill(`Kiểm kê Nháp Xóa ${UID}`);
    await page.getByRole('button', { name: /Thêm mặt hàng/i }).click();
    await page.getByRole('button', { name: 'Tạo phiếu kiểm kê' }).click();

    const delCountRow = page.locator('tbody tr', { hasText: `Kiểm kê Nháp Xóa ${UID}` }).first();
    await expect(delCountRow).toBeVisible({ timeout: 8000 });
    page.once('dialog', (d) => d.accept());
    await delCountRow.locator('button[title="Xóa bản nháp"]').click();
    await expect(page.locator('tbody tr', { hasText: `Kiểm kê Nháp Xóa ${UID}` })).toHaveCount(0);

    // Test 6B: Create DRAFT count -> Verify INV-RULE-005 lock blocks stock issue approval -> Complete -> View Detail -> Cancel
    await page.getByRole('button', { name: 'Tạo đợt kiểm kê' }).click();
    await page.locator('input[placeholder*="Kiểm kê định kỳ"]').fill(`Kiểm kê E2E ${UID}`);
    await page.getByRole('button', { name: /Thêm mặt hàng/i }).click();
    await page.getByRole('button', { name: 'Tạo phiếu kiểm kê' }).click();

    const countRow = page.locator('tbody tr', { hasText: `Kiểm kê E2E ${UID}` }).first();
    await expect(countRow).toBeVisible({ timeout: 8000 });
    await expect(countRow.getByText('Bản nháp')).toBeVisible();

    // Submit a small issue as admin_htx, then switch to thukho01 to verify INV-RULE-005 blocks approval while DRAFT count is open
    await page.getByRole('button', { name: /Xuất kho \/ Cấp nợ/i }).click();
    const bvtvOpt = await page.locator('form select').first().locator('option', { hasText: 'MAT-BVTV-01' }).first().getAttribute('value');
    if (bvtvOpt) await page.locator('form select').first().selectOption(bvtvOpt);
    const memberSelect6 = page.locator('form select').filter({ hasText: 'TV003' }).first();
    const tv003Val6 = await memberSelect6.locator('option', { hasText: 'TV003' }).first().getAttribute('value');
    if (tv003Val6) await memberSelect6.selectOption(tv003Val6);
    await page.locator('form label:has-text("Số lượng") + input').fill('1');
    await page.locator('form label:has-text("Đơn giá") + input').fill('310000');
    await page.locator('form textarea').fill(`Test INV-RULE-005 ${UID}`);
    await page.getByRole('button', { name: /Lập & Gửi duyệt phiếu/i }).click();
    await expect(page.getByText('Lập Phiếu Xuất Kho Vật Tư (Mẫu 02-VT)')).not.toBeVisible({ timeout: 8000 });

    await switchBrowserSession(page, request, 'thukho01');
    await page.reload();
    await page.getByRole('button', { name: /^Phiếu Xuất & Cấp nợ/i }).click();
    const lockIssueRow = page.locator('tbody tr', { hasText: `Test INV-RULE-005 ${UID}` }).first();
    await expect(lockIssueRow).toBeVisible();
    await lockIssueRow.getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText(/INV-RULE-005|chưa hoàn tất|kiểm kê/i).first()).toBeVisible({ timeout: 8000 });

    // Cancel the locked test issue cleanly
    page.once('dialog', (d) => d.accept());
    await lockIssueRow.locator('button[title="Hủy phiếu"]').click();
    await expect(lockIssueRow.getByText('Đã hủy')).toBeVisible();

    // Complete Draft Count -> View Detail (R-SYS-011 check) -> Cancel (to unlock warehouse cleanly)
    await page.getByRole('button', { name: /^Kiểm kê kho/i }).click();
    const countRowAgain = page.locator('tbody tr', { hasText: `Kiểm kê E2E ${UID}` }).first();
    await countRowAgain.getByRole('button', { name: 'Hoàn tất đếm' }).click();
    await expect(countRowAgain.getByText(/Chờ duyệt điều chỉnh/i)).toBeVisible();
    await countRowAgain.getByRole('button', { name: 'Chi tiết' }).click();
    await expect(page.getByText(/Biên bản kiểm kê vật tư/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'In trực tiếp' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải PDF' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải Excel' }).first()).toBeVisible();
    await page.locator('div.fixed.inset-0.z-50 button').filter({ has: page.locator('svg.lucide-x') }).first().click();

    page.once('dialog', (d) => d.accept());
    await countRowAgain.locator('button[title="Hủy đợt kiểm kê"]').click();
    await expect(countRowAgain.getByText('Đã hủy')).toBeVisible();

    // Test 6C: Create DRAFT count as thukho01 -> Complete -> Approve as admin_htx (full approval cycle)
    await page.getByRole('button', { name: 'Tạo đợt kiểm kê' }).click();
    await page.locator('input[placeholder*="Kiểm kê định kỳ"]').fill(`Kiểm kê Duyệt ${UID}`);
    await page.getByRole('button', { name: /Thêm mặt hàng/i }).click();
    await page.getByRole('button', { name: 'Tạo phiếu kiểm kê' }).click();
    const appCountRow = page.locator('tbody tr', { hasText: `Kiểm kê Duyệt ${UID}` }).first();
    await expect(appCountRow).toBeVisible({ timeout: 8000 });
    await appCountRow.getByRole('button', { name: 'Hoàn tất đếm' }).click();
    await expect(appCountRow.getByText(/Chờ duyệt điều chỉnh/i)).toBeVisible();

    await switchBrowserSession(page, request, 'admin_htx');
    await page.reload();
    await page.getByRole('button', { name: /^Kiểm kê kho/i }).click();
    const approveCountRow = page.locator('tbody tr', { hasText: `Kiểm kê Duyệt ${UID}` }).first();
    await approveCountRow.getByRole('button', { name: 'Duyệt tồn kho' }).click();
    await expect(approveCountRow.getByText('Đã phê duyệt')).toBeVisible({ timeout: 8000 });
  });
});
