import { test, expect, Page, Request } from '@playwright/test';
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

test.describe.serial('Full E2E — Nghiệp vụ Xã viên & Vốn góp điều lệ (Tất cả Tab, CRUD, In/Xuất, Trường hợp lỗi)', () => {
  let adminAuth: Awaited<ReturnType<typeof getE2EAuth>>;
  let server500s: string[] = [];

  const createdMemberName = `E2E XA VIEN ${UID}`;
  const createdMemberCccd = `079092${UID}`;
  const createdMemberPhone = `0987${UID}`;
  let createdMemberCode = '';
  let createdMemberId = '';

  const rejectMemberName = `E2E TU CHOI ${UID}`;
  const rejectMemberCccd = `079093${UID}`;
  const rejectMemberPhone = `0988${UID}`;

  const landCertNo = `SD-${UID}`;
  const capitalLandCertNo = `CL-${UID}`;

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

  test('T1: /members Tab 1 & Tab 3 — Bộ lọc, Validation lỗi Wizard 5 bước, Thêm, Sửa, Duyệt/Từ chối, Xem Drawer 3 Tab, In/PDF/Excel', async ({ page, request }) => {
    test.setTimeout(60000);
    await page.goto('/members');
    await expect(page.getByRole('heading', { name: 'Quản lý Xã viên Hợp tác xã' })).toBeVisible();

    // Verify all 3 main tabs are visible
    const tab1 = page.getByRole('button', { name: /Tab 1: Sổ Đăng Ký Xã Viên/i });
    const tab2 = page.getByRole('button', { name: /Tab 2: Đất Đai & QSDĐ Đóng Góp/i });
    const tab3 = page.getByRole('button', { name: /Tab 3: Đơn Chờ Xét Duyệt/i });
    await expect(tab1).toBeVisible();
    await expect(tab2).toBeVisible();
    await expect(tab3).toBeVisible();

    // Test filters on Tab 1
    const searchInput = page.getByPlaceholder('Tìm theo tên xã viên, mã XV, CCCD...');
    await searchInput.fill('TV001');
    await expect(page.locator('tbody tr').filter({ hasText: 'TV001' }).first()).toBeVisible();
    await searchInput.fill('');

    const statusSelect = page.locator('select').filter({ hasText: 'Trạng thái: Tất cả' });
    await statusSelect.selectOption('ACTIVE');
    await statusSelect.selectOption('ALL');

    const typeSelect = page.locator('select').filter({ hasText: 'Loại xã viên: Tất cả' });
    await typeSelect.selectOption('LIEN_KET_GOP_VON');
    await typeSelect.selectOption('ALL');

    // Top Excel export button
    const downloadToolbarPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Xuất Excel' }).click();
    const toolbarDownload = await downloadToolbarPromise;
    expect(toolbarDownload.suggestedFilename()).toContain('.xlsx');

    // Open 5-step Member Wizard and test ALL invalid cases
    await page.getByRole('button', { name: /Thêm xã viên mới/i }).click();
    const wizardHeading = page.getByRole('heading', { name: 'Thêm mới Xã viên' });
    await expect(wizardHeading).toBeVisible();
    const wizardModal = page.locator('div.fixed').filter({ has: wizardHeading });

    // Step 1 Invalid: Empty fields
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByText('Vui lòng nhập Họ và tên xã viên', { exact: true })).toBeVisible();
    await expect(wizardModal.getByText('Vui lòng nhập Số CCCD (12 chữ số)').first()).toBeVisible();

    // Step 1 Invalid: CCCD shorter than 12 digits
    await wizardModal.getByPlaceholder('NGUYỄN VĂN A').fill(createdMemberName);
    await wizardModal.locator('input[type="date"]').nth(0).fill('1990-05-15');
    await wizardModal.getByPlaceholder('Đúng 12 chữ số').fill('123456');
    await wizardModal.locator('input[type="date"]').nth(1).fill('2021-06-01');
    await wizardModal.getByPlaceholder('VD: Cục Cảnh sát QLHC về trật tự xã hội').fill('Cục Cảnh sát QLHC');
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByText('Số CCCD phải bao gồm đúng 12 chữ số').first()).toBeVisible();

    // Step 1 Valid
    await wizardModal.getByPlaceholder('Đúng 12 chữ số').fill(createdMemberCccd);
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByRole('heading', { name: 'Địa chỉ' })).toBeVisible();

    // Step 2 Invalid: Empty address & invalid phone (not 10 digits)
    await wizardModal.getByPlaceholder('10 chữ số').fill('09123');
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByText('Số điện thoại phải bao gồm đúng 10 chữ số').first()).toBeVisible();

    // Step 2 Valid
    await wizardModal.getByPlaceholder('VD: Thôn 2, Xã Mê Linh...').fill(`Thôn 3, E2E ${UID}`);
    await wizardModal.getByPlaceholder('10 chữ số').fill(createdMemberPhone);
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByRole('heading', { name: /Vốn góp & Loại Thành viên/i })).toBeVisible();

    // Step 3 Invalid: Committed capital = 0
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByText('Vốn cam kết phải lớn hơn 0 VNĐ').first()).toBeVisible();

    // Step 3 Valid: Multiple installments (20M committed, 10M initial so member can also contribute more later!)
    await wizardModal.locator('label').filter({ hasText: 'Đóng nhiều đợt' }).click();
    const step3Inputs = wizardModal.locator('input[type="number"]');
    await step3Inputs.nth(0).fill('20000000');
    await step3Inputs.nth(1).fill('10000000');
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByRole('heading', { name: /Ngân hàng & Lợi nhuận/i })).toBeVisible();

    // Step 4 -> Step 5 -> Submit
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(wizardModal.getByRole('heading', { name: /Tổng kết Hồ sơ/i })).toBeVisible();
    await wizardModal.getByRole('button', { name: /Tạo hồ sơ Xã viên/i }).click();
    await expect(wizardHeading).not.toBeVisible();

    // Verify member created and visible via search
    await searchInput.fill(createdMemberName);
    const createdRow = page
      .locator('tbody tr')
      .filter({ hasText: createdMemberName })
      .filter({ hasNotText: 'Không tìm thấy' })
      .first();
    await expect(createdRow).toBeVisible({ timeout: 10000 });
    createdMemberCode = (await createdRow.locator('td').nth(0).innerText()).trim();
    expect(createdMemberCode).toMatch(/^TV\d+/);

    // Fetch created member ID via API for deeper assertions
    const memListRes = await request.get(`${E2E_API_BASE}/members?search=${encodeURIComponent(createdMemberCode)}`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    expect(memListRes.ok()).toBeTruthy();
    const memListJson = await memListRes.json();
    createdMemberId = memListJson.data[0].id;

    // Invalid API checks: Duplicate CCCD & Duplicate member_code
    const dupCccdRes = await request.post(`${E2E_API_BASE}/members`, {
      headers: { Authorization: `Bearer ${adminAuth.token}`, Accept: 'application/json' },
      data: {
        member_code: `TVE${UID}`,
        member_type: 'OFFICIAL',
        identity_information: { full_name: 'DUP CCCD TEST', citizen_id: createdMemberCccd },
      },
    });
    expect(dupCccdRes.status()).toBe(409);

    const dupCodeRes = await request.post(`${E2E_API_BASE}/members`, {
      headers: { Authorization: `Bearer ${adminAuth.token}`, Accept: 'application/json' },
      data: {
        member_code: createdMemberCode,
        member_type: 'OFFICIAL',
        identity_information: { full_name: 'DUP CODE TEST', citizen_id: `079099${UID}` },
      },
    });
    expect(dupCodeRes.status()).toBe(409);

    // Create a 2nd pending member via Wizard to test Reject workflow on Tab 3
    await searchInput.fill('');
    await page.getByRole('button', { name: /Thêm xã viên mới/i }).click();
    await expect(wizardHeading).toBeVisible();
    await wizardModal.getByPlaceholder('NGUYỄN VĂN A').fill(rejectMemberName);
    await wizardModal.locator('input[type="date"]').nth(0).fill('1991-04-20');
    await wizardModal.getByPlaceholder('Đúng 12 chữ số').fill(rejectMemberCccd);
    await wizardModal.locator('input[type="date"]').nth(1).fill('2021-06-01');
    await wizardModal.getByPlaceholder('VD: Cục Cảnh sát QLHC về trật tự xã hội').fill('Cục Cảnh sát QLHC');
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await wizardModal.getByPlaceholder('VD: Thôn 2, Xã Mê Linh...').fill(`Thôn 4, E2E ${UID}`);
    await wizardModal.getByPlaceholder('10 chữ số').fill(rejectMemberPhone);
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await wizardModal.locator('input[type="number"]').nth(0).fill('10000000');
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await wizardModal.getByRole('button', { name: 'Tiếp tục' }).click();
    await wizardModal.getByRole('button', { name: /Tạo hồ sơ Xã viên/i }).click();
    await expect(wizardHeading).not.toBeVisible();

    // Switch to Tab 3 (Đơn Chờ Xét Duyệt)
    await tab3.click();
    await searchInput.fill(UID);
    const pendingRejectRow = page.locator('tbody tr').filter({ hasText: rejectMemberName }).first();
    await expect(pendingRejectRow).toBeVisible();

    // Test Reject flow -> triggers RefundNoticeModal since 10M was contributed!
    await pendingRejectRow.getByRole('button', { name: 'Từ chối' }).click();
    await expect(page.getByRole('heading', { name: 'Phê duyệt hồ sơ xã viên mới' })).toBeVisible();
    await page.getByRole('button', { name: /Từ chối duyệt/i }).click();
    await page.getByPlaceholder(/Ví dụ: Hồ sơ chứng từ không đủ điều kiện/i).fill('Kiểm thử từ chối E2E');
    await page.getByRole('button', { name: /Xác nhận từ chối kết nạp/i }).click();
    // Wait for RefundNoticeModal triggered by rejecting a member who paid 10M initial capital
    const refundCloseBtn = page.getByRole('button', { name: /Để sau \(Lưu vào Nhắc việc\)/i });
    await expect(refundCloseBtn).toBeVisible({ timeout: 10000 });
    await refundCloseBtn.click();
    await expect(refundCloseBtn).not.toBeVisible();

    // Approve the main E2E member on Tab 3
    const pendingApproveRow = page
      .locator('tbody tr')
      .filter({ hasText: createdMemberName })
      .filter({ hasNotText: 'Không tìm thấy' })
      .first();
    await expect(pendingApproveRow).toBeVisible();
    await pendingApproveRow.getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByRole('heading', { name: 'Phê duyệt hồ sơ xã viên mới' })).toBeVisible();
    await page.getByRole('button', { name: /Đồng ý phê duyệt/i }).click();

    // Switch back to Tab 1 and verify status is ACTIVE ("Đang hoạt động")
    await tab1.click();
    await searchInput.fill(createdMemberCode);
    const activeRow = page
      .locator('tbody tr')
      .filter({ hasText: createdMemberCode })
      .filter({ hasNotText: 'Không tìm thấy' })
      .first();
    await expect(activeRow).toContainText('Đang hoạt động');

    // View Member Drawer & all 3 sub-tabs inside Drawer
    await activeRow.locator('button[title="Xem thông tin chi tiết"]').click();
    const drawer = page.locator('#member-detail-sheet');
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText(createdMemberName);
    await expect(drawer).toContainText(createdMemberCccd);

    await drawer.getByRole('button', { name: 'Vốn góp & Tài chính' }).click();
    await expect(drawer).toContainText('Vốn góp & Cổ phần điều lệ');
    await expect(drawer).toContainText('10.000.000');

    await drawer.getByRole('button', { name: 'Hồ sơ & Lịch sử' }).click();
    await expect(drawer).toContainText(`Don_Xin_Gia_Nhap_${createdMemberCode}.pdf`);

    // Edit Member from Drawer Header: first test INVALID edit (blank full name)
    await drawer.locator('button[title="Chỉnh sửa thông tin"]').click();
    const editDialog = page.locator('[aria-labelledby="member-edit-title"]');
    await expect(editDialog).toBeVisible();
    await editDialog.locator('#field-full_name').fill('   ');
    await editDialog.getByRole('button', { name: /Cập nhật Thông tin/i }).click();
    await expect(page.getByText('Họ tên không được để trống')).toBeVisible();

    // Valid Edit: restore full name & update occupation + address
    await editDialog.locator('#field-full_name').fill(`${createdMemberName} UPDATED`);
    await editDialog.locator('#field-address').fill(`Thôn 3 Mới, Mê Linh, E2E ${UID}`);
    await editDialog.getByRole('button', { name: /Cập nhật Thông tin/i }).click();
    await expect(editDialog).not.toBeVisible();
    await expect(drawer).toContainText(`${createdMemberName} UPDATED`);

    // Test Print / PDF / Excel of Member Profile (Sổ tờ khai hồ sơ xã viên)
    await drawer.locator('button[title="In hồ sơ xã viên"]').click();
    await expect(page.locator('#printable-member-profile')).toBeVisible();
    await expect(page.locator('#printable-member-profile')).toContainText('SỔ TỜ KHAI HỒ SƠ XÃ VIÊN');
    await expect(page.locator('#printable-member-profile')).toContainText(createdMemberCode);

    const profileExcelPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Tải Excel \(\.xlsx\)/i }).first().click();
    const profileExcel = await profileExcelPromise;
    expect(profileExcel.suggestedFilename()).toContain(`To_Khai_Xa_Vien_${createdMemberCode}`);

    // Click PDF button and verify no crash + Print button invokes window.print
    await stubWindowPrint(page);
    await page.getByRole('button', { name: /In A4 \(Trình duyệt\)/i }).first().click();
    const printCount = await page.evaluate(() => (window as any).__printCallCount);
    expect(printCount).toBe(1);

    const profilePdfBtn = page.getByRole('button', { name: /Tải File PDF \(\.pdf\)/i }).first();
    const pdfDownloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await profilePdfBtn.click();
    const pdfDl = await pdfDownloadPromise;
    if (pdfDl) {
      expect(pdfDl.suggestedFilename()).toContain('.pdf');
    }

    // Close Profile Modal & Drawer
    await page.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await expect(page.locator('#printable-member-profile')).not.toBeVisible();
    await drawer.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(drawer).not.toBeVisible();
  });

  test('T2: /members Tab 2 (Đất Đai & QSDĐ Đóng Góp) — Thêm, Xem, Tìm kiếm, Xuất Excel, Xóa & Trường hợp không hợp lệ', async ({ page }) => {
    await page.goto('/members');
    await page.getByRole('button', { name: /Tab 2: Đất Đai & QSDĐ Đóng Góp/i }).click();
    await expect(page.getByText('Tổng diện tích đất đóng góp')).toBeVisible();

    // Open Land Contribution Modal
    await page.getByRole('button', { name: /Góp đất mới/i }).click();
    const modalHeading = page.getByRole('heading', { name: /Góp Vốn Quyền Sử Dụng Đất/i });
    await expect(modalHeading).toBeVisible();

    // Negative test: submit empty form via form submit
    await page.evaluate(() => {
      const form = document.querySelector('form');
      if (form) form.noValidate = true;
    });
    await page.getByRole('button', { name: /Xác nhận góp vốn đất/i }).click();
    await expect(page.getByText('Số Giấy chứng nhận QSDĐ (sổ đỏ) là bắt buộc')).toBeVisible();

    // Negative test: empty plot / area <= 0
    await page.getByPlaceholder('VD: BD 123456').fill(landCertNo);
    await page.getByRole('button', { name: /Xác nhận góp vốn đất/i }).click();
    await expect(page.getByText('Số thửa đất và số tờ bản đồ là bắt buộc')).toBeVisible();

    await page.getByPlaceholder('VD: 105').fill('108');
    await page.getByPlaceholder('VD: 12').fill('15');
    await page.getByRole('button', { name: /Xác nhận góp vốn đất/i }).click();
    await expect(page.getByText('Diện tích đất góp phải lớn hơn 0')).toBeVisible();

    // Valid Land Contribution — select our E2E member & keep/select landUseType
    const memberSelect = page.locator('form select').nth(0);
    await memberSelect.selectOption({ index: 0 });
    if (createdMemberId) {
      await memberSelect.selectOption(createdMemberId);
    }
    const numberInputs = page.locator('form input[type="number"]');
    await numberInputs.nth(0).fill('500');
    await numberInputs.nth(1).fill('200000');
    await page.locator('form select').nth(2).selectOption('NOTARIZED');
    await expect(page.locator('form').getByText('100.000.000 ₫', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Xác nhận góp vốn đất/i }).click();
    await expect(modalHeading).not.toBeVisible({ timeout: 10000 });

    // Search & Verify created land record in table
    const landSearch = page.getByPlaceholder('Tìm theo tên xã viên, số sổ đỏ, số thửa...');
    await landSearch.fill(landCertNo);
    const landRow = page.locator('tbody tr').filter({ hasText: landCertNo }).first();
    await expect(landRow).toBeVisible({ timeout: 10000 });
    await expect(landRow).toContainText('500 m²');
    await expect(landRow).toContainText('100.000.000 ₫');
    await expect(landRow).toContainText('Đã công chứng');

    // Negative test: Duplicate Sổ đỏ certificate number -> should show error and stay open
    await page.getByRole('button', { name: /Góp đất mới/i }).click();
    await expect(modalHeading).toBeVisible();
    if (createdMemberId) {
      await page.locator('form select').nth(0).selectOption(createdMemberId);
    }
    await page.getByPlaceholder('VD: BD 123456').fill(landCertNo);
    await page.getByPlaceholder('VD: 105').fill('109');
    await page.getByPlaceholder('VD: 12').fill('16');
    await page.locator('form input[type="number"]').nth(0).fill('200');
    await page.locator('form input[type="number"]').nth(1).fill('100000');
    await page.getByRole('button', { name: /Xác nhận góp vốn đất/i }).click();
    await expect(page.locator('form').getByText(/đã tồn tại/i)).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: 'Hủy' }).click();
    await expect(modalHeading).not.toBeVisible();

    // Export Excel on Tab 2
    const landExcelPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Xuất Excel Danh Sách/i }).click();
    const landExcel = await landExcelPromise;
    expect(landExcel.suggestedFilename()).toContain('dat_dai_gop_von_htx');

    // Delete the E2E land record (handles window.confirm)
    page.once('dialog', (dialog) => dialog.accept());
    await landRow.locator('button[title="Xóa hồ sơ góp đất"]').click();
    await expect(landRow).not.toBeVisible({ timeout: 10000 });
  });

  test('T3: /members — Vòng đời Đình chỉ / Khôi phục / Quyết toán / Chấm dứt (TERMINATED) & Khóa chỉnh sửa / Chặn nợ', async ({ page, request }) => {
    await page.goto('/members');
    const searchInput = page.getByPlaceholder('Tìm theo tên xã viên, mã XV, CCCD...');

    // 1. Verify already-TERMINATED member (TV030) cannot be edited (Backend 422 lock)
    await searchInput.fill('TV030');
    const tv030Row = page.locator('tbody tr').filter({ hasText: 'TV030' }).first();
    await expect(tv030Row).toBeVisible();
    await expect(tv030Row).toContainText('Đã chấm dứt');
    await tv030Row.locator('button[title="Cập nhật thông tin xã viên"]').click();
    const editModal = page.locator('[aria-labelledby="member-edit-title"]');
    await expect(editModal).toBeVisible();
    const patchPromise = page.waitForResponse((res) => res.url().includes('/members/') && res.request().method() === 'PATCH');
    await editModal.getByRole('button', { name: /Cập nhật Thông tin/i }).click();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(422);

    // 2. Test full lifecycle transitions on our E2E created member
    await searchInput.fill(createdMemberCode);
    const e2eRow = page.locator('tbody tr').filter({ hasText: createdMemberCode }).first();
    await expect(e2eRow).toBeVisible();

    // ACTIVE -> SUSPENDED
    await e2eRow.getByRole('button', { name: 'Đình chỉ' }).click();
    await expect(e2eRow).toContainText('Tạm đình chỉ', { timeout: 10000 });

    // SUSPENDED -> ACTIVE
    await e2eRow.getByRole('button', { name: 'Khôi phục' }).click();
    await expect(e2eRow).toContainText('Đang hoạt động', { timeout: 10000 });

    // ACTIVE -> PENDING_TERMINATION
    await e2eRow.getByRole('button', { name: 'Quyết toán' }).click();
    await expect(e2eRow).toContainText('Chờ quyết toán', { timeout: 10000 });

    // PENDING_TERMINATION -> TERMINATED via 4-condition TerminationCheckModal
    await e2eRow.getByRole('button', { name: 'Chấm dứt' }).click();
    const termHeading = page.getByText('Kiểm Tra 4 Điều Kiện Chấm Dứt Tư Cách');
    await expect(termHeading).toBeVisible();
    await expect(page.getByText('Đã tất toán 100% công nợ vật tư.')).toBeVisible();
    await page.getByRole('button', { name: /Xác nhận chấm dứt tư cách/i }).click();
    await expect(termHeading).not.toBeVisible({ timeout: 10000 });
    await expect(e2eRow).toContainText('Đã chấm dứt', { timeout: 10000 });

    // 3. Negative backend rule: TERMINATED member cannot add new capital contribution
    if (createdMemberId) {
      const termCapRes = await request.post(`${E2E_API_BASE}/members/${createdMemberId}/capital-contributions`, {
        headers: { Authorization: `Bearer ${adminAuth.token}`, Accept: 'application/json' },
        data: { contribution_type: 'TIEN_MAT', amount: 1000000, transaction_date: '2026-12-08' },
      });
      expect(termCapRes.status()).toBe(422);
    }
  });

  test('T4: /capital — Sổ vốn điều lệ: KPI Cards, Bộ lọc, Pending Modal, Góp vốn Tiền mặt/CK/QSDĐ, Chặn >30% & <=0, In GCN & Phiếu thu (Print/PDF/Excel)', async ({ page, request }) => {
    test.setTimeout(60000);
    await page.goto('/capital');
    await expect(page.getByRole('heading', { name: /Quản lý Vốn góp & Chứng nhận Vốn/i })).toBeVisible();

    // Verify 6 KPI Cards + Table + Pagination
    await expect(page.getByText('Tổng vốn góp', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Khối liên kết')).toBeVisible();
    await expect(page.getByText('Chờ duyệt', { exact: true }).first()).toBeVisible();

    // Open Pending Capital Modal from Card 6
    await page.locator('div').filter({ hasText: /^Chờ duyệt/ }).first().click();
    const pendingHeading = page.getByRole('heading', { name: 'Giao dịch Góp vốn Chờ Phê duyệt' });
    await expect(pendingHeading).toBeVisible();
    await page.getByRole('button', { name: 'Đóng cửa sổ' }).click();
    await expect(pendingHeading).not.toBeVisible();

    // Test Top Export Excel on CapitalPage
    const capExcelPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Xuất Excel' }).click();
    const capExcel = await capExcelPromise;
    expect(capExcel.suggestedFilename()).toContain('.xlsx');

    // Search & filter TV009
    const searchInput = page.getByPlaceholder('Tìm theo tên, mã xã viên, CCCD...');
    const statusSelect = page.locator('select').filter({ hasText: 'Trạng thái: Tất cả' });
    await statusSelect.selectOption('CHUA_DU');
    await statusSelect.selectOption('ALL');
    await searchInput.fill('TV009');
    const tv009Row = page.locator('tbody tr').filter({ hasText: 'TV009' }).first();
    await expect(tv009Row).toBeVisible();

    // Negative check 1: Direct API amount <= 0 -> 422
    const tv009Res = await request.get(`${E2E_API_BASE}/members?search=TV009`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    const tv009Id = (await tv009Res.json()).data[0].id;
    const zeroAmtRes = await request.post(`${E2E_API_BASE}/members/${tv009Id}/capital-contributions`, {
      headers: { Authorization: `Bearer ${adminAuth.token}`, Accept: 'application/json' },
      data: { contribution_type: 'TIEN_MAT', amount: 0, transaction_date: '2026-12-08' },
    });
    expect(zeroAmtRes.status()).toBe(422);

    // Negative check 2: Over 30% Charter Capital on Backend (800M / 2.5B = 32% > 30%) -> 422
    const overCapApiRes = await request.post(`${E2E_API_BASE}/members/${tv009Id}/capital-contributions`, {
      headers: { Authorization: `Bearer ${adminAuth.token}`, Accept: 'application/json' },
      data: { contribution_type: 'TIEN_MAT', amount: 800000000, transaction_date: '2026-12-08' },
    });
    expect(overCapApiRes.status()).toBe(422);

    // Negative check 3: Frontend > 30% Ceiling Guard inside CapitalRecordModal
    await page.getByRole('button', { name: /Ghi nhận góp vốn/i }).click();
    await expect(page.getByText('Bước 1: Chọn Xã viên & Hình thức tài sản')).toBeVisible();
    await page.locator('form select').first().selectOption(tv009Id);
    await page.getByRole('button', { name: /Tiếp theo/i }).click();
    await expect(page.getByText('Bước 2: Định giá & Thông tin tài sản góp')).toBeVisible();

    await page.locator('form input[type="number"]').first().fill('600000000');
    await page.getByRole('button', { name: /Kiểm tra ranh giới Luật/i }).click();
    await expect(page.getByText(/VƯỢT TRẦN 30%/i)).toBeVisible();
    const saveCapBtn = page.getByRole('button', { name: /Lưu & Cấp Giấy chứng nhận Vốn/i });
    await expect(saveCapBtn).toBeDisabled();

    // Go back to Step 2 and enter valid TIEN_MAT amount 5,000,000
    await page.getByRole('button', { name: /Quay lại/i }).click();
    await page.locator('form input[type="number"]').first().fill('5000000');
    await page.locator('form input[type="text"]').nth(1).fill(`E2E CASH ${UID}`);
    await page.getByRole('button', { name: /Kiểm tra ranh giới Luật/i }).click();
    await expect(page.getByText(/HỢP LỆ/i)).toBeVisible();
    await expect(saveCapBtn).toBeEnabled();
    await saveCapBtn.click();
    await expect(page.getByText('Bước 3: Xác nhận & Kiểm tra ranh giới Luật 2023')).not.toBeVisible({ timeout: 10000 });

    // Valid Bank Transfer (CHUYEN_KHOAN)
    await page.getByRole('button', { name: /Ghi nhận góp vốn/i }).click();
    await page.locator('form select').first().selectOption(tv009Id);
    await page.locator('form div.cursor-pointer').filter({ hasText: 'Chuyển khoản' }).first().click();
    await page.getByRole('button', { name: /Tiếp theo/i }).click();
    await page.locator('form input[type="number"]').first().fill('5000000');
    await page.locator('form input[type="text"]').nth(1).fill(`E2E BANK ${UID}`);
    await page.getByRole('button', { name: /Kiểm tra ranh giới Luật/i }).click();
    await page.getByRole('button', { name: /Lưu & Cấp Giấy chứng nhận Vốn/i }).click();
    await expect(page.getByText('Bước 3: Xác nhận & Kiểm tra ranh giới Luật 2023')).not.toBeVisible({ timeout: 10000 });

    // Valid Land Contribution inside CapitalRecordModal
    await page.getByRole('button', { name: /Ghi nhận góp vốn/i }).click();
    await page.locator('form select').first().selectOption(tv009Id);
    await page.locator('form div.cursor-pointer').filter({ hasText: 'Quyền sử dụng đất (QSDĐ)' }).first().click();
    await page.getByRole('button', { name: /Tiếp theo/i }).click();
    await page.getByPlaceholder('BD 123456').fill(capitalLandCertNo);
    await page.getByPlaceholder('Số Thửa').fill('88');
    await page.getByPlaceholder('Số Tờ').fill('9');
    const landNums = page.locator('form input[type="number"]');
    await landNums.nth(0).fill('200');
    await landNums.nth(1).fill('150000');
    await page.getByRole('button', { name: /Kiểm tra ranh giới Luật/i }).click();
    await expect(page.getByText('30.000.000 ₫').first()).toBeVisible();
    await page.getByRole('button', { name: /Lưu & Cấp Giấy chứng nhận Vốn/i }).click();
    await expect(page.getByText('Bước 3: Xác nhận & Kiểm tra ranh giới Luật 2023')).not.toBeVisible({ timeout: 10000 });

    // Negative check 4: Duplicate Sổ đỏ certificate inside capital contribution -> 409 DUPLICATE_LAND_CERTIFICATE
    const dupCapLandRes = await request.post(`${E2E_API_BASE}/members/${tv009Id}/capital-contributions`, {
      headers: { Authorization: `Bearer ${adminAuth.token}`, Accept: 'application/json' },
      data: {
        contribution_type: 'LAND',
        amount: 10000000,
        transaction_date: '2026-12-08',
        land_certificate_no: capitalLandCertNo,
        plot_number: '88',
        map_sheet_number: '9',
        land_area_sqm: 100,
        appraised_unit_price: 100000,
      },
    });
    expect(dupCapLandRes.status()).toBe(409);

    // Negative check 5: Cross-role RBAC (STOREKEEPER thukho01 only has MEMBER.READ, forbidden to mutate)
    const storekeeperAuth = await getE2EAuth(request, 'thukho01', 'password123');
    const rbacMemberCreate = await request.post(`${E2E_API_BASE}/members`, {
      headers: { Authorization: `Bearer ${storekeeperAuth.token}`, Accept: 'application/json' },
      data: { member_code: `TVRB${UID}`, identity_information: { full_name: 'RBAC TEST' } },
    });
    expect(rbacMemberCreate.status()).toBe(403);
    const rbacCapCreate = await request.post(`${E2E_API_BASE}/members/${tv009Id}/capital-contributions`, {
      headers: { Authorization: `Bearer ${storekeeperAuth.token}`, Accept: 'application/json' },
      data: { contribution_type: 'TIEN_MAT', amount: 1000000, transaction_date: '2026-12-08' },
    });
    expect(rbacCapCreate.status()).toBe(403);

    // Open Certificate Modal from TV009 row (QR icon) & test Print / PDF / Excel
    await tv009Row.locator('button[title="Xem & In Giấy chứng nhận vốn góp điện tử"]').click();
    const certPrintable = page.locator('#printable-certificate');
    await expect(certPrintable).toBeVisible();
    await expect(certPrintable).toContainText('GIẤY CHỨNG NHẬN');

    const certExcelPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Tải Excel \(\.xlsx\)/i }).first().click();
    const certExcel = await certExcelPromise;
    expect(certExcel.suggestedFilename()).toContain('GCN_Von_Gop');

    await stubWindowPrint(page);
    await page.getByRole('button', { name: /In A4 \(Trình duyệt\)/i }).first().click();
    expect(await page.evaluate(() => (window as any).__printCallCount)).toBe(1);

    const certPdfPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await page.getByRole('button', { name: /Tải File PDF \(\.pdf\)/i }).first().click();
    const certPdf = await certPdfPromise;
    if (certPdf) {
      expect(certPdf.suggestedFilename()).toContain('.pdf');
    }
    await page.getByRole('button', { name: /Thoát \/ Đóng/i }).first().click();
    await expect(certPrintable).not.toBeVisible();

    // Open Capital Member Drawer (reuses MemberDrawer with initialTab='capital') and open Voucher Print Modal
    await tv009Row.locator('button[title="Xem chi tiết vốn góp"]').click();
    const capDrawer = page.locator('#member-detail-sheet');
    await expect(capDrawer).toBeVisible();
    const printVoucherBtn = capDrawer.getByRole('button', { name: /In Phiếu thu/i }).first();
    await expect(printVoucherBtn).toBeVisible();
    await printVoucherBtn.click();

    const voucherPrintable = page.locator('#printable-voucher-content');
    await expect(voucherPrintable).toBeVisible();
    const voucherExcelPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Tải Excel \(\.xlsx\)/i }).first().click();
    const voucherExcel = await voucherExcelPromise;
    expect(voucherExcel.suggestedFilename()).toContain('Chung_Tu_');

    await stubWindowPrint(page);
    await page.getByRole('button', { name: /In A4 \(Trình duyệt\)/i }).first().click();
    expect(await page.evaluate(() => (window as any).__printCallCount)).toBe(1);

    await page.getByRole('button', { name: 'Đóng cửa sổ' }).click();
    await expect(voucherPrintable).not.toBeVisible();
    await capDrawer.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(capDrawer).not.toBeVisible();
  });
});
