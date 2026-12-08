import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

const UID = Date.now().toString().slice(-6);

// 1x1 PNG hợp lệ để test upload ảnh hiện trường (không phụ thuộc file ngoài)
const PNG_1X1_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64'
);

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

async function stubWindowPrint(page: Page) {
  await page.evaluate(() => {
    (window as any).__printCallCount = 0;
    window.print = () => {
      (window as any).__printCallCount += 1;
    };
  });
}

test.describe.serial(
  'Full E2E — Luồng nghiệp vụ Tác vụ ngoài đồng & Hậu kiểm nhật ký (CRUD + View + Print + Tank-Mix nhiều thuốc + Cảnh báo + Invalid + All Tabs + RBAC/Tenant)',
  () => {
    let server500s: string[] = [];

    const testPlotCode = `PLOT-E2E-${UID}`;
    const testSeasonName = `Vụ E2E Tác Nghiệp ${UID}`;
    const tankMixDrug1 = `Radiant 60SC E2E ${UID}`;
    const tankMixDrug2 = `Amistar Top E2E ${UID}`;
    const tankMixDrugOffice1 = `BioTricho E2E ${UID}`;
    const tankMixDrugOffice2 = `Ridomil E2E ${UID}`;
    const fertOutsideName = `NPK Hòn Bồ E2E ${UID}`;
    const careDeleteDesc = `Chăm sóc nháp để xóa E2E ${UID}`;

    let unitId = '';
    let plotId = '';
    let seasonId = '';
    let tankMixLogId = '';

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

    test.afterAll(async ({ request }) => {
      try {
        if (seasonId) {
          const auth = await getE2EAuth(request, 'admin_htx', 'password123');
          await request.post(`${E2E_API_BASE}/crop-seasons/${seasonId}/close`, {
            headers: { Authorization: `Bearer ${auth.token}` },
          });
        }
      } catch {
        // Best-effort cleanup
      }
    });

    test('T1: Tác nghiệp ngoài đồng (/agriculture/field-entry) — Validation lỗi, Chặn chất cấm, Phối trộn Tank-Mix nhiều thuốc & MAX(PHI)', async ({
      page,
      request,
    }) => {
      test.setTimeout(90000);
      const auth = await setBrowserSession(page, request, 'admin_htx');
      const headers = { Authorization: `Bearer ${auth.token}` };

      // 1. Setup isolated production unit, FarmPlot (with polygon), and ACTIVE CropSeason
      const unitsRes = await request.get(`${E2E_API_BASE}/production-units`, { headers });
      expect(unitsRes.ok()).toBeTruthy();
      const unitsBody = await unitsRes.json();
      const units = unitsBody?.data || [];
      expect(units.length).toBeGreaterThan(0);
      unitId = units[0].id;

      const plotRes = await request.post(`${E2E_API_BASE}/production-units/${unitId}/plots`, {
        headers,
        data: {
          plot_code: testPlotCode,
          area: 0.35,
          greenhouse_type: 'HIGH_TECH_GREENHOUSE',
          geometry_geojson: {
            type: 'Polygon',
            coordinates: [
              [
                [108.458, 11.94],
                [108.4588, 11.94],
                [108.4588, 11.9408],
                [108.458, 11.9408],
                [108.458, 11.94],
              ],
            ],
          },
        },
      });
      expect(plotRes.status()).toBe(201);
      plotId = (await plotRes.json()).data.id;

      const seasonRes = await request.post(`${E2E_API_BASE}/crop-seasons`, {
        headers,
        data: {
          production_unit_id: unitId,
          name: testSeasonName,
          crop: 'Ớt Chuông Sweet Palermo',
          start_date: isoDateDaysOffset(-20),
          expected_end_date: isoDateDaysOffset(60),
          expected_harvest_start: isoDateDaysOffset(20),
          puc_quota_kg: 15000,
          status: 'ACTIVE',
        },
      });
      expect(seasonRes.status()).toBe(201);
      seasonId = (await seasonRes.json()).data.id;

      await request.patch(`${E2E_API_BASE}/crop-seasons/${seasonId}`, {
        headers,
        data: { status: 'ACTIVE' },
      });

      const allocRes = await request.post(`${E2E_API_BASE}/crop-seasons/${seasonId}/plots`, {
        headers,
        data: {
          plot_id: plotId,
          allocated_area: 3500,
          planting_date: isoDateDaysOffset(-18),
          expected_harvest_start: isoDateDaysOffset(20),
          expected_harvest_end: isoDateDaysOffset(55),
          target_yield_kg: 5000,
        },
      });
      expect(allocRes.ok()).toBeTruthy();

      // 2. Truy cập trang Tác nghiệp ngoài đồng
      await page.goto('/agriculture/field-entry');
      await expect(page.getByRole('heading', { name: 'Nhật Ký Canh Tác Ngoài Đồng' })).toBeVisible({
        timeout: 15000,
      });

      // Chọn thửa test & mùa vụ test
      const plotCard = page.locator('button', { hasText: testPlotCode }).first();
      await expect(plotCard).toBeVisible({ timeout: 10000 });
      await plotCard.click();

      const seasonSelect = page.locator('select[title="Chọn mùa vụ áp dụng cho thửa đất này"]');
      await seasonSelect.selectOption(seasonId);

      // 3. Invalid Case — Fertigation EC vượt ngưỡng (>10) & pH vượt ngưỡng (>14)
      const ecInput = page.locator('input[placeholder="2.20"]');
      await ecInput.fill('15');
      await page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('EC dung dịch tưới phải nằm trong khoảng từ 0 đến 10');

      await ecInput.fill('2.1');
      await page.locator('input[placeholder="6.00"]').fill('18');
      await page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('pH dung dịch phải nằm trong khoảng chuẩn hóa học từ 0 đến 14');
      await page.locator('input[placeholder="6.00"]').fill('6.0');

      // 4. Chuyển sang Phun Thuốc BVTV (Tank-Mix) & kiểm tra các trường hợp không hợp lệ
      await page.getByRole('button', { name: /Thuốc BVTV/i }).click();
      await expect(page.getByText(/Thành phần Phối trộn Bình phun \(Tank-Mix\)/i)).toBeVisible();

      // Invalid: Bấm lưu khi chưa có GPS -> phải báo lỗi BR-FARM-003 GPS
      const firstDrugNameInput = page.locator('input[placeholder="Nhập tên thuốc thương mại hoặc hoạt chất..."]').nth(0);
      await firstDrugNameInput.fill(tankMixDrug1);
      await page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('bắt buộc phải có tọa độ GPS tại ruộng');

      // Lấy GPS tâm thửa test -> Bấm lưu khi thiếu Ảnh -> phải báo lỗi BR-FARM-003 Ảnh hiện trường
      await page.getByRole('button', { name: new RegExp(`Dùng GPS thửa ${testPlotCode}`) }).click();
      await expect(page.getByText(/Trong ranh giới/i)).toBeVisible();
      await page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('bắt buộc phải chụp ít nhất 1 ảnh hiện trường');

      // Upload ảnh minh chứng PNG
      const photoInput = page.locator('input[type="file"][accept="image/*"]').first();
      await photoInput.setInputFiles({
        name: 'spray-proof.png',
        mimeType: 'image/png',
        buffer: PNG_1X1_BUFFER,
      });
      await expect(page.getByText(/Ảnh minh chứng hiện trường \(1\)/)).toBeVisible({ timeout: 5000 });

      // Invalid: Hoạt chất cấm Thông tư 75/2025/TT-BNNMT (Chlorpyrifos)
      const firstActiveInput = page.locator('input[placeholder="Hoạt chất chính (VD: Azoxystrobin)"]').nth(0);
      await firstActiveInput.fill('Chlorpyrifos');
      await page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('CẤM SỬ DỤNG');

      // 5. Hợp lệ: Phối trộn ĐỒNG THỜI 2 loại thuốc (Tank-Mix) + Thể tích nước + Nhóm IRAC/FRAC
      await page.locator('input[placeholder="VD: 200"]').fill('200');
      await firstActiveInput.fill('Spinetoram');
      await page.locator('input[placeholder="Nhóm IRAC/FRAC (VD: IRAC 6)"]').nth(0).fill('IRAC 5');
      // Phi = 3, qty = 120ml, lot = LOT-TM1
      const itemCards = page.locator('.p-3\\.5.rounded-xl.bg-white');
      await itemCards.nth(0).locator('input[type="number"]').nth(0).fill('3');
      await itemCards.nth(0).locator('input[type="number"]').nth(1).fill('120');
      await itemCards.nth(0).locator('select').nth(1).selectOption('ml');
      await itemCards.nth(0).locator('input[type="text"]').last().fill('LOT-TM1');

      // Bấm "Thêm thuốc/phân phối trộn"
      await page.getByRole('button', { name: 'Thêm thuốc/phân phối trộn' }).click();
      await expect(page.getByText('Thành phần #2:')).toBeVisible();

      // Invalid: Để trống tên thuốc #2 -> phải chặn submit
      await page.locator('input[placeholder="Nhập tên thuốc thương mại hoặc hoạt chất..."]').nth(1).fill('');
      await page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('Thành phần phối trộn #2 chưa có tên thuốc');

      // Nhập đủ thuốc #2 với PHI = 7 ngày -> MAX(3, 7) = 7 ngày
      await page.locator('input[placeholder="Nhập tên thuốc thương mại hoặc hoạt chất..."]').nth(1).fill(tankMixDrug2);
      await page.locator('input[placeholder="Hoạt chất chính (VD: Azoxystrobin)"]').nth(1).fill('Azoxystrobin');
      await page.locator('input[placeholder="Nhóm IRAC/FRAC (VD: IRAC 6)"]').nth(1).fill('FRAC 11');
      await itemCards.nth(1).locator('input[type="number"]').nth(0).fill('7');
      await itemCards.nth(1).locator('input[type="number"]').nth(1).fill('100');
      await itemCards.nth(1).locator('select').nth(1).selectOption('ml');
      await itemCards.nth(1).locator('input[type="text"]').last().fill('LOT-TM2');

      // Xác nhận hiển thị MAX(PHI) = 7 ngày cho 2 thành phần
      await expect(page.getByText(/Thời gian cách ly tổng thể bình phun \(2 thành phần • MAX PHI\):/)).toBeVisible();
      await expect(page.getByText(/7 ngày • Thu hoạch an toàn:/)).toBeVisible();

      // Ghi chú công việc
      await page.locator('input[placeholder*="Tưới phân đợt 2"]').fill(`Phun trộn 2 thuốc phòng trừ tổng hợp E2E ${UID}`);

      // Submit & bắt ID từ API response
      const [createRes] = await Promise.all([
        page.waitForResponse((res) => res.url().includes('/api/v1/farming-logs') && res.request().method() === 'POST'),
        page.getByRole('button', { name: 'Lưu Nhật Ký Tác Nghiệp Ngoài Ruộng' }).click(),
      ]);
      expect(createRes.status()).toBe(201);
      const createBody = await createRes.json();
      tankMixLogId = createBody.data.id;
      expect(createBody.data.phi_days).toBe(7);
      expect(createBody.data.items).toHaveLength(2);
      expect(createBody.data.status).toBe('SUBMITTED');

      // Xác nhận xuất hiện trong Lịch sử ghi chép gần nhất ngoài đồng với Tank-Mix (2 thuốc) & Chờ thẩm định
      await expect(page.getByText('Tank-Mix (2 thuốc)').first()).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(`Phối trộn: ${tankMixDrug1}`).first()).toBeVisible();
      await expect(page.getByText(tankMixDrug2).first()).toBeVisible();
    });

    test('T2: Hệ thống Cảnh báo tức thì khi có tác vụ ngoài đồng mới (Sidebar Badge + Header Bell + Dashboard Action Hub + Bàn Hậu Kiểm)', async ({
      page,
      request,
    }) => {
      test.setTimeout(60000);
      await setBrowserSession(page, request, 'admin_htx');

      // 1. Vào Dashboard kiểm tra cả 3 vị trí cảnh báo: Sidebar Badge, Dashboard Action Hub, Header Bell
      await page.goto('/dashboard');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15000 });

      // Sidebar badge ngay trên mục Hậu kiểm nhật ký & PHI
      const sidebarLogsLink = page.locator('aside a[href="/agriculture/logs"]').first();
      await expect(sidebarLogsLink).toBeVisible();
      await expect(sidebarLogsLink.locator('span').last()).toHaveText(/^\d+$/);

      // Dashboard Alert / Action Hub có task "Hậu kiểm X nhật ký tác vụ ngoài đồng mới"
      await page.getByRole('button', { name: /Trung tâm Tác nghiệp & Nhắc việc/i }).click();
      await expect(page.getByText(/Hậu kiểm \d+ nhật ký tác vụ ngoài đồng mới/)).toBeVisible({ timeout: 10000 });

      // Chuông Thông báo trên Header chứa thông báo tác vụ ngoài đồng mới -> Click nhảy thẳng vào bàn Hậu kiểm đã lọc SUBMITTED
      const bellBtn = page.locator('button[title="Thông báo hệ thống & Nhắc việc"]').first();
      await bellBtn.click();
      const notifItem = page.getByText(new RegExp(`Tác vụ ngoài đồng mới chờ hậu kiểm: ${testPlotCode}`)).first();
      await expect(notifItem).toBeVisible({ timeout: 10000 });
      await notifItem.click();

      // Điều hướng tự động tới /agriculture/logs?tab=all_logs&ics=SUBMITTED
      await page.waitForURL(/\/agriculture\/logs\?tab=all_logs&ics=SUBMITTED/, { timeout: 10000 });
      await expect(page.getByText(/Cần hậu kiểm nội bộ \(ICS\)/)).toBeVisible({ timeout: 10000 });
      await expect(page.locator('select[aria-label="Lọc theo trạng thái ICS"]')).toHaveValue('SUBMITTED');
    });

    test('T3: Bàn Hậu Kiểm (/agriculture/logs) — Đủ 7 Tabs, Thêm Fertigation & IPM Tank-Mix, Xem Chi tiết, Sửa Tank-Mix, Xóa', async ({
      page,
      request,
    }) => {
      test.setTimeout(90000);
      await setBrowserSession(page, request, 'admin_htx');

      await page.goto(`/agriculture/logs?season_id=${seasonId}`);
      await expect(page.getByText('Sổ Nhật Ký Mùa Vụ Số (Digital Season Logbook)')).toBeVisible({ timeout: 15000 });

      // Tab I: Bìa sổ & Đầu vụ (không dùng hardcode giả)
      await expect(page.getByText(`Thửa ${testPlotCode}`)).toBeVisible({ timeout: 10000 });
      await expect(page.getByText('Hợp tác xã Nông nghiệp Tân Tiến')).toBeVisible();

      // Tab II: Sổ Dinh Dưỡng & Fertigation — Invalid EC/pH -> Thêm hợp lệ
      await page.getByRole('button', { name: /II\. Sổ Dinh Dưỡng/i }).click();
      await page.getByRole('button', { name: 'Thêm Lượt Dinh Dưỡng' }).click();
      await page.locator('.fixed form select').first().selectOption(plotId);
      await page.locator('form input[type="checkbox"]').first().check();
      await page.locator('form input[placeholder="Nhập tên phân bón tự mua ngoài..."]').fill(fertOutsideName);
      // Invalid pH = 99
      const fertNumberInputs = page.locator('form input[type="number"]');
      await fertNumberInputs.nth(2).fill('99'); // pH
      await fertNumberInputs.nth(3).fill('5'); // quantity
      await page.getByRole('button', { name: 'Lưu Lượt Dinh Dưỡng' }).click();
      await expect(page.locator('form [role="alert"]')).toContainText('pH dung dịch phải nằm trong khoảng 0 đến 14');

      // Hợp lệ
      await fertNumberInputs.nth(0).fill('2.1');
      await fertNumberInputs.nth(2).fill('6.0');
      await page.getByRole('button', { name: 'Lưu Lượt Dinh Dưỡng' }).click();
      await expect(page.getByText(fertOutsideName)).toBeVisible({ timeout: 10000 });

      // Tab III: Sổ Dịch Hại & BVTV (IPM) — Kiểm tra hiển thị Tank-Mix từ T1 (không silent mock) + Thêm mới Tank-Mix từ Bàn Hậu kiểm
      await page.getByRole('button', { name: /III\. Sổ Dịch Hại/i }).click();
      await expect(page.getByText('Radiant 60SC (Dow Agro)')).toHaveCount(0);
      await expect(page.getByText('Tank-Mix (2 thuốc)')).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(tankMixDrug1)).toBeVisible();
      await expect(page.getByText(tankMixDrug2)).toBeVisible();
      await expect(page.getByText('PHI: 7 ngày')).toBeVisible();

      // Thêm 1 bản ghi Điều tra IPM
      await page.getByRole('button', { name: /Ghi Nhật Ký IPM \/ BVTV/i }).click();
      await page.locator('.fixed form select').first().selectOption(plotId);
      await page.getByRole('button', { name: /Điều tra IPM/i }).click();
      await page.locator('form input[placeholder*="Bọ trĩ"]').fill(`Bọ trĩ Test ${UID}`);
      await page.getByRole('button', { name: 'Lưu Bản Ghi IPM / BVTV' }).click();
      await expect(page.getByText(`Bọ trĩ Test ${UID}`)).toBeVisible({ timeout: 10000 });

      // Thêm 1 bản ghi Phun Thuốc Tank-Mix 2 loại ngay từ Tab III
      await page.getByRole('button', { name: /Ghi Nhật Ký IPM \/ BVTV/i }).click();
      const modalForm = page.locator('.fixed form');
      await modalForm.locator('select').first().selectOption(plotId);
      await modalForm.locator(`button:has-text("Dùng GPS thửa ${testPlotCode}")`).click();
      await modalForm.locator('input[type="file"][accept="image/*"]').setInputFiles({
        name: 'ipm-tank.png',
        mimeType: 'image/png',
        buffer: PNG_1X1_BUFFER,
      });
      await modalForm.locator('input[placeholder="Nhập tên thuốc thương mại hoặc hoạt chất..."]').nth(0).fill(tankMixDrugOffice1);
      await modalForm.locator('input[placeholder="Hoạt chất chính (VD: Azoxystrobin)"]').nth(0).fill('Trichoderma');
      await modalForm.locator('input[type="number"]').nth(1).fill('2'); // phi 2
      await modalForm.getByRole('button', { name: 'Thêm thuốc/phân phối trộn' }).click();
      await modalForm.locator('input[placeholder="Nhập tên thuốc thương mại hoặc hoạt chất..."]').nth(1).fill(tankMixDrugOffice2);
      await modalForm.locator('input[placeholder="Hoạt chất chính (VD: Azoxystrobin)"]').nth(1).fill('Metalaxyl-M');
      await modalForm.locator('input[placeholder="Nhóm IRAC/FRAC (VD: IRAC 6)"]').nth(1).fill('FRAC 4');
      await modalForm.getByText('Thành phần #2:').locator('..').locator('..').locator('input[type="number"]').first().fill('5');
      await expect(modalForm.getByText(/5 ngày • Thu hoạch an toàn:/)).toBeVisible();
      await modalForm.getByRole('button', { name: 'Lưu Bản Ghi IPM / BVTV' }).click();
      await expect(page.getByText(tankMixDrugOffice2)).toBeVisible({ timeout: 10000 });

      // Tab IV: Sổ Thu Hoạch Rải Vụ
      await page.getByRole('button', { name: /IV\. Sổ Thu Hoạch/i }).click();
      await expect(page.getByText('Hạn Mức Sản Lượng Vùng Trồng (PUC Quota)')).toBeVisible();

      // Tab VI: Bàn Giám Sát PHI
      await page.getByRole('button', { name: /Bàn Giám Sát PHI/i }).click();
      await expect(page.getByText(/Đang trong thời gian cách ly \(PHI\)/i)).toBeVisible();

      // Tab VII: Tất Cả Nhật Ký — Xem chi tiết, Sửa Tank-Mix, Thêm CARE nháp & Xóa
      await page.getByRole('button', { name: /Tất Cả Nhật Ký/i }).click();
      const rowTank = page.locator('tbody tr', { hasText: tankMixDrug1 }).first();
      await expect(rowTank).toBeVisible({ timeout: 10000 });

      // Xem chi tiết
      await rowTank.locator('button[title="Xem chi tiết"]').click();
      await expect(page.getByRole('heading', { name: 'Chi Tiết Nhật Ký Canh Tác Điện Tử' })).toBeVisible();
      await expect(page.getByText('Phối trộn Tank-Mix (2 món)')).toBeVisible();
      await page.locator('.fixed button:has(svg.lucide-x)').first().click();

      // Sửa bản ghi Tank-Mix: nâng PHI món #2 từ 7 -> 10 ngày
      await rowTank.locator('button[title="Chỉnh sửa"]').click();
      const editModal = page.locator('.fixed form');
      await expect(editModal.getByText('Thành phần #2:')).toBeVisible();
      await editModal.getByText('Thành phần #2:').locator('..').locator('..').locator('input[type="number"]').first().fill('10');
      await expect(editModal.getByText(/10 ngày • Thu hoạch an toàn:/)).toBeVisible();
      await editModal.getByRole('button', { name: 'Lưu Thay Đổi' }).click();
      await expect(rowTank.getByText(/10 ngày/)).toBeVisible({ timeout: 10000 });

      // Thêm 1 bản ghi Chăm sóc nháp rồi Xóa
      await page.getByRole('button', { name: 'Ghi nhật ký mới' }).click();
      const quickModal = page.locator('.fixed form');
      await quickModal.getByRole('button', { name: /Chăm sóc/i }).click();
      await quickModal.locator('select').nth(0).selectOption(seasonId);
      await quickModal.locator('select').nth(1).selectOption(plotId);
      await quickModal.locator('input[placeholder*="Cây sinh trưởng tốt"]').fill(careDeleteDesc);
      await quickModal.getByRole('button', { name: /Lưu Nhật Ký/i }).click();

      const careRow = page.locator('tbody tr', { hasText: careDeleteDesc }).first();
      await expect(careRow).toBeVisible({ timeout: 10000 });
      await careRow.locator('button[title="Xóa"]').click();
      await page.getByRole('button', { name: 'Xác nhận xóa' }).click();
      await expect(page.locator('tbody tr', { hasText: careDeleteDesc })).toHaveCount(0, { timeout: 10000 });
    });

    test('T4: Thẩm định ICS (Reject -> Verify -> Lock -> Unverify), Cảnh báo từ chối tại ruộng, và In / Xuất PDF / Excel', async ({
      page,
      request,
    }) => {
      test.setTimeout(90000);
      const auth = await setBrowserSession(page, request, 'admin_htx');

      await page.goto(`/agriculture/logs?season_id=${seasonId}&tab=all_logs`);
      await expect(page.getByText('Danh sách nhật ký canh tác')).toBeVisible({ timeout: 15000 });

      // 1. Từ chối (Reject) bản ghi fertOutsideName để test cảnh báo ở FieldLogEntryPage
      const fertRow = page.locator('tbody tr', { hasText: fertOutsideName }).first();
      await expect(fertRow).toBeVisible({ timeout: 10000 });
      await fertRow.locator('button[title*="Từ chối"]').click();
      await page.locator('textarea[placeholder*="Ghi lùi ngày"]').fill('Cần ghi rõ mã lô phân bón tự mua ngoài');
      await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
      await expect(fertRow.getByText('Từ chối')).toBeVisible({ timeout: 10000 });

      // 2. Thẩm định (Verify) bản ghi Tank-Mix -> Khóa chỉ đọc nút Sửa/Xóa + Backend 400 LOG_ALREADY_VERIFIED
      const tankRow = page.locator('tbody tr', { hasText: tankMixDrug1 }).first();
      await tankRow.locator('button[title*="Duyệt hợp chuẩn"]').click();
      await expect(tankRow.getByText('Đã thẩm định')).toBeVisible({ timeout: 10000 });
      await expect(tankRow.locator('button[title="Chỉnh sửa"]')).toHaveCount(0);
      await expect(tankRow.locator('button[title="Xóa"]')).toHaveCount(0);

      // Probe API PATCH & DELETE bị chặn khi VERIFIED
      const patchVerified = await request.patch(`${E2E_API_BASE}/farming-logs/${tankMixLogId}`, {
        headers: { Authorization: `Bearer ${auth.token}` },
        data: { description: 'Tamper after verified' },
      });
      expect(patchVerified.status()).toBe(400);
      expect((await patchVerified.json())?.error?.code).toBe('LOG_ALREADY_VERIFIED');

      // 3. Thu hồi thẩm định (Unverify) có nhập lý do -> mở khóa lại
      await tankRow.locator('button[title*="Thu hồi thẩm định"]').click();
      await page.locator('textarea[placeholder*="Cần cập nhật lại"]').fill('Kiểm tra thu hồi thẩm định E2E');
      await page.getByRole('button', { name: 'Xác nhận thu hồi' }).click();
      await expect(tankRow.locator('button[title="Chỉnh sửa"]')).toBeVisible({ timeout: 10000 });

      // Duyệt lại bản ghi Tank-Mix
      await tankRow.locator('button[title*="Duyệt hợp chuẩn"]').click();
      await expect(tankRow.getByText('Đã thẩm định')).toBeVisible({ timeout: 10000 });

      // 4. Kiểm tra Export Excel toàn cục
      const dlPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Xuất Excel' }).first().click();
      const dl = await dlPromise;
      expect(dl.suggestedFilename()).toMatch(/\.(xlsx|csv)$/i);

      // 5. Mở Hồ Sơ VietGAP A4 (Print + PDF + Excel đa phương thức)
      await page.getByRole('button', { name: 'Hồ Sơ VietGAP A4' }).click();
      await expect(page.getByText(/Hồ Sơ Nhật Ký Canh Tác VietGAP Hoàn Chỉnh/i)).toBeVisible();
      await expect(page.getByText('LOT-2026-X')).toHaveCount(0);
      await expect(page.getByText('Tank-Mix 2 món').first()).toBeVisible();

      await page.getByRole('button', { name: 'Khổ Ngang A4' }).click();
      await stubWindowPrint(page);
      await page.getByRole('button', { name: 'In Hồ Sơ A4' }).click();
      expect(await page.evaluate(() => (window as any).__printCallCount)).toBe(1);

      const dossierExcelPromise = page.waitForEvent('download');
      await page.locator('.fixed').getByRole('button', { name: /Tải Excel/i }).click();
      const dossierExcel = await dossierExcelPromise;
      expect(dossierExcel.suggestedFilename()).toMatch(/\.xlsx$/i);

      // Đóng modal Hồ sơ A4 -> Kiểm tra Tab V (Cân bằng kho & In/PDF/Excel)
      await page.locator('.fixed button:has(svg.lucide-x)').first().click();
      await page.getByRole('button', { name: /V\. Cân Bằng Kho/i }).click();
      await expect(page.getByText(/Biên Bản Cộng Sổ Cân Bằng Kho/i)).toBeVisible();
      await stubWindowPrint(page);
      await page.getByRole('button', { name: 'In', exact: true }).click();
      expect(await page.evaluate(() => (window as any).__printCallCount)).toBe(1);

      // 6. Quay lại FieldLogEntryPage kiểm tra Cảnh báo nhật ký bị từ chối ICS hiện rõ ràng
      await page.goto('/agriculture/field-entry');
      await page.locator('button', { hasText: testPlotCode }).first().click();
      await expect(page.getByText(/nhật ký bị từ chối thẩm định ICS/i)).toBeVisible({ timeout: 10000 });
    });

    test('T5: Bất thường (Ghi trễ >48h & GPS lệch >50m), Khóa đóng băng sổ & RBAC / Cô lập Tenant', async ({
      page,
      request,
    }) => {
      test.setTimeout(60000);
      const auth = await setBrowserSession(page, request, 'admin_htx');
      const headers = { Authorization: `Bearer ${auth.token}` };

      // 1. Tạo bản ghi lùi ngày >48h & GPS lệch >50m ngoài thửa để test bộ lọc bất thường
      const anomalyRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers,
        data: {
          crop_season_id: seasonId,
          plot_id: plotId,
          activity_type: 'CARE',
          activity_date: isoDateDaysOffset(-6),
          description: `Bản ghi trễ & lệch GPS E2E ${UID}`,
          gps_latitude: 11.96,
          gps_longitude: 108.48,
        },
      });
      expect(anomalyRes.status()).toBe(201);
      const anomalyLog = (await anomalyRes.json()).data;
      expect(anomalyLog.is_backdated).toBe(true);
      expect(anomalyLog.is_gps_verified).toBe(false);

      await page.goto(`/agriculture/logs?season_id=${seasonId}&tab=all_logs&anomaly=ALL_FLAGS`);
      await expect(page.getByText(`Bản ghi trễ & lệch GPS E2E ${UID}`).first()).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(/Lùi >48h/).first()).toBeVisible();

      // 2. RBAC: Xã viên không được duyệt thẩm định hoặc thu hồi thẩm định ICS
      const farmerAuth = await getE2EAuth(request, 'xavien01', 'password123');
      const verifyForbidden = await request.post(`${E2E_API_BASE}/farming-logs/${anomalyLog.id}/verify`, {
        headers: { Authorization: `Bearer ${farmerAuth.token}` },
        data: { is_compliant: true },
      });
      expect(verifyForbidden.status()).toBe(403);

      // 3. Cross-tenant isolation:
      // 3a. X-Cooperative-ID không tồn tại -> 404 INVALID_TENANT_ID từ EnforceTenantScope
      const sysAuth = await getE2EAuth(request, 'sys_admin', 'password123');
      const invalidTenantHeaders = {
        Authorization: `Bearer ${sysAuth.token}`,
        'X-Cooperative-ID': '00000000-0000-0000-0000-000000000099',
      };
      const invalidTenantRes = await request.get(`${E2E_API_BASE}/farming-logs/pending-summary`, {
        headers: invalidTenantHeaders,
      });
      expect(invalidTenantRes.status()).toBe(404);
      expect((await invalidTenantRes.json())?.error?.code).toBe('INVALID_TENANT_ID');

      // 3b. X-Cooperative-ID thuộc HTX khác (thật) -> không xem được log của HTX hiện tại & latest_pending_id không khớp
      const coopsRes = await request.get(`${E2E_API_BASE}/cooperatives`, {
        headers: { Authorization: `Bearer ${sysAuth.token}` },
      });
      if (coopsRes.ok()) {
        const coopsList: Array<{ id: string }> = (await coopsRes.json())?.data || [];
        const otherCoop = coopsList.find((c) => c.id !== auth.user.cooperative_id);
        if (otherCoop) {
          const foreignHeaders = {
            Authorization: `Bearer ${sysAuth.token}`,
            'X-Cooperative-ID': otherCoop.id,
          };
          const crossShow = await request.get(`${E2E_API_BASE}/farming-logs/${tankMixLogId}`, { headers: foreignHeaders });
          expect([403, 404]).toContain(crossShow.status());

          const crossPending = await request.get(`${E2E_API_BASE}/farming-logs/pending-summary`, { headers: foreignHeaders });
          expect(crossPending.status()).toBe(200);
          expect((await crossPending.json())?.data?.latest_pending_id).not.toBe(tankMixLogId);
        }
      }

      // 4. Đóng băng khóa sổ mùa vụ (freeze-logbook) -> Chặn ghi/sửa/xóa nhật ký mới (LOGBOOK_FROZEN 403)
      const freezeRes = await request.post(`${E2E_API_BASE}/crop-seasons/${seasonId}/freeze-logbook`, { headers });
      expect(freezeRes.ok()).toBeTruthy();

      const blockedPost = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers,
        data: {
          crop_season_id: seasonId,
          plot_id: plotId,
          activity_type: 'CARE',
          activity_date: isoDateDaysOffset(0),
          description: 'Attempt after freeze',
        },
      });
      expect(blockedPost.status()).toBe(403);
      expect((await blockedPost.json())?.error?.code).toBe('LOGBOOK_FROZEN');
    });
  }
);
