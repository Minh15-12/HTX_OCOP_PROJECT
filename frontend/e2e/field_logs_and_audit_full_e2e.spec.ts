import { test, expect, Page, APIRequestContext } from '@playwright/test';
import zlib from 'node:zlib';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

const UID = Date.now().toString().slice(-6);

function makeUniquePngBuffer(seed = Date.now()): Buffer {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
  const width = 48;
  const height = 48;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const s = Math.abs(Math.floor(seed));
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const idx = rowStart + 1 + x * 3;
      raw[idx] = ((s * 17 + x * 7 + y * 3) % 255) & 0xff;
      raw[idx + 1] = ((s * 31 + y * 9) % 255) & 0xff;
      raw[idx + 2] = ((s * 11 + (x ^ y) * 13) % 255) & 0xff;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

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
      await page.getByRole('button', { name: /Tưới nhỏ giọt/i }).first().click();
      const ecInput = page.locator('input[placeholder="2.20"]');
      await ecInput.fill('15');
      await page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('Chỉ số EC nước tưới phải nằm trong khoảng từ 0 đến 10');

      await ecInput.fill('2.1');
      await page.locator('input[placeholder="6.00"]').fill('18');
      await page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('Độ pH phải nằm trong khoảng từ 0 đến 14');
      await page.locator('input[placeholder="6.00"]').fill('6.0');

      // 4. Chuyển sang Phun thuốc sâu bệnh & kiểm tra các trường hợp không hợp lệ
      await page.getByRole('radio', { name: /Phun thuốc sâu bệnh/i }).click();
      await expect(page.getByRole('heading', { name: /Thuốc trừ sâu \/ bệnh đã phun/i })).toBeVisible();
      await page.getByRole('button', { name: /Nhập tay tên thuốc \/ hoạt chất/i }).first().click();

      // Invalid: Bấm lưu khi chưa có GPS -> phải báo lỗi BR-FARM-003 GPS
      const firstDrugNameInput = page.locator('input[placeholder*="Tên thuốc in trên vỏ chai"]').nth(0);
      await firstDrugNameInput.fill(tankMixDrug1);
      await page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('bắt buộc bấm "Lấy vị trí tại ruộng"');

      // Lấy GPS tâm thửa test -> Bấm lưu khi thiếu Ảnh -> phải báo lỗi BR-FARM-003 Ảnh hiện trường
      await page.getByRole('button', { name: new RegExp(`Dùng GPS thửa ${testPlotCode}`) }).click();
      await expect(page.getByText(/Đúng trong thửa/i)).toBeVisible();
      await page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('bắt buộc chụp ít nhất 1 ảnh');

      // Upload ảnh minh chứng PNG duy nhất
      const photoInput = page.locator('input[type="file"][accept="image/*"]').first();
      await photoInput.setInputFiles({
        name: `spray-proof-${UID}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Number(UID) + 111),
      });
      await expect(page.getByText(/Ảnh chụp tại ruộng \(1\)/)).toBeVisible({ timeout: 5000 });

      // Invalid: Hoạt chất cấm Thông tư 75/2025/TT-BNNMT (Chlorpyrifos Ethyl) -> cảnh báo & khóa nút nộp
      const firstActiveInput = page.locator('input[placeholder*="Tên hoạt chất trên nhãn"]').nth(0);
      await firstActiveInput.fill('Chlorpyrifos Ethyl');
      await expect(page.getByText(/ĐÈN ĐỎ KHÓA: THUỐC BỊ CẤM/i)).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole('button', { name: /Không thể lưu \(Đang có thuốc BỊ CẤM\)/i })).toBeDisabled();

      // 5. Hợp lệ: Phối trộn ĐỒNG THỜI 2 loại thuốc + Thể tích nước + Nhóm kháng thuốc
      await page.locator('input[placeholder="VD: 200 lít"]').fill('200');
      await firstActiveInput.fill('Spinetoram');
      await expect(page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' })).toBeEnabled({ timeout: 10000 });
      await page.locator('input[placeholder*="Mã nhóm thuốc nếu biết"]').nth(0).fill('IRAC 5');
      // Phi = 3, qty = 120ml, lot = LOT-TM1
      const itemCards = page.locator('.p-3\\.5.rounded-xl.bg-white');
      await itemCards.nth(0).locator('input[type="number"]').nth(0).fill('3');
      await itemCards.nth(0).locator('input[type="number"]').nth(1).fill('120');
      await itemCards.nth(0).locator('select').last().selectOption('ml');
      await itemCards.nth(0).locator('input[type="text"]').last().fill('LOT-TM1');

      // Bấm "Pha thêm thuốc khác vào chung bình"
      await page.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i }).click();
      await expect(page.getByText('Thuốc #2')).toBeVisible();
      await page.getByRole('button', { name: /Nhập tay tên thuốc \/ hoạt chất/i }).first().click();

      // Invalid: Để trống tên thuốc #2 -> phải chặn submit
      await page.locator('input[placeholder*="Tên thuốc in trên vỏ chai"]').nth(1).fill('');
      await page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' }).click();
      await expect(page.locator('[role="alert"]')).toContainText('Thuốc #2 chưa có tên thuốc');

      // Nhập đủ thuốc #2 với PHI = 7 ngày -> MAX(3, 7) = 7 ngày
      await page.locator('input[placeholder*="Tên thuốc in trên vỏ chai"]').nth(1).fill(tankMixDrug2);
      await page.locator('input[placeholder*="Tên hoạt chất trên nhãn"]').nth(1).fill('Azoxystrobin');
      await page.locator('input[placeholder*="Mã nhóm thuốc nếu biết"]').nth(1).fill('FRAC 11');
      await itemCards.nth(1).locator('input[type="number"]').nth(0).fill('7');
      await itemCards.nth(1).locator('input[type="number"]').nth(1).fill('100');
      await itemCards.nth(1).locator('select').last().selectOption('ml');
      await itemCards.nth(1).locator('input[type="text"]').last().fill('LOT-TM2');

      // Xác nhận hiển thị MAX(PHI) = 7 ngày cho 2 loại thuốc
      await expect(page.getByText(/Ngày được phép hái bán an toàn \(2 loại thuốc\):/)).toBeVisible();
      await expect(page.getByText(/Đợi 7 ngày • Từ ngày/)).toBeVisible();

      // Ghi chú công việc
      await page.locator('input[placeholder*="Phun sáng sớm"]').fill(`Phun trộn 2 thuốc phòng trừ tổng hợp E2E ${UID}`);

      // Mở Modal xem lại -> Xác nhận gửi & bắt ID từ API response
      await page.getByRole('button', { name: 'Kiểm tra & Nộp Nhật Ký' }).click();
      const confirmBtn = page.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i });
      await expect(confirmBtn).toBeVisible({ timeout: 8000 });
      const [createRes] = await Promise.all([
        page.waitForResponse((res) => res.url().endsWith('/api/v1/farming-logs') && res.request().method() === 'POST'),
        confirmBtn.click(),
      ]);
      expect(createRes.status()).toBe(201);
      const createBody = await createRes.json();
      tankMixLogId = createBody.data.id;
      expect(createBody.data.phi_days).toBe(7);
      expect(createBody.data.items).toHaveLength(2);
      expect(createBody.data.status).toBe('SUBMITTED');

      // Xác nhận xuất hiện trong Lịch sử ghi chép gần nhất ngoài đồng với Tank-Mix (2 thuốc) & Chờ thẩm định
      await expect(page.getByText('Tank-Mix (2 thuốc)').first()).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(`Thuốc phun: ${tankMixDrug1}`).first()).toBeVisible();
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
      await expect(page.getByText(/Bàn Hậu kiểm Nội bộ ICS \(Phễu 3 Luồng\)/)).toBeVisible({ timeout: 10000 });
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
      await expect(page.getByRole('button', { name: `Thửa ${testPlotCode}` })).toBeVisible({ timeout: 10000 });
      await expect(page.getByText('Hợp tác xã Nông nghiệp Tân Tiến')).toBeVisible();

      // Tab II: Sổ Dinh Dưỡng & Fertigation — Invalid EC/pH -> Thêm hợp lệ
      await page.getByRole('button', { name: /II\. Sổ Dinh Dưỡng/i }).click();
      await page.getByRole('button', { name: 'Thêm Lượt Dinh Dưỡng' }).click();
      await page.locator('.fixed form select').first().selectOption(plotId);
      await page.locator('form input[type="checkbox"]').first().check();
      await page.locator('form input[placeholder="Nhập tên phân bón tự mua ngoài..."]').fill(fertOutsideName);
      await page.locator('.fixed form input[type="file"]').setInputFiles({
        name: `fert-outside-${UID}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Number(UID) + 333),
      });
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
        name: `ipm-tank-${UID}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Number(UID) + 222),
      });
      await modalForm.getByRole('button', { name: /Nhập tay tên thuốc \/ hoạt chất/i }).first().click();
      await modalForm.locator('input[placeholder*="Tên thuốc in trên vỏ chai"]').nth(0).fill(tankMixDrugOffice1);
      await modalForm.locator('input[placeholder*="Tên hoạt chất trên nhãn"]').nth(0).fill('Chitosan');
      await modalForm.locator('.p-3\\.5.rounded-xl.bg-white').nth(0).locator('input[type="number"]').nth(0).fill('2');
      await modalForm.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i }).click();
      await expect(modalForm.getByText('Thuốc #2')).toBeVisible();
      await modalForm.getByRole('button', { name: /Nhập tay tên thuốc \/ hoạt chất/i }).first().click();
      await modalForm.locator('input[placeholder*="Tên thuốc in trên vỏ chai"]').nth(1).fill(tankMixDrugOffice2);
      await modalForm.locator('input[placeholder*="Tên hoạt chất trên nhãn"]').nth(1).fill('Azoxystrobin');
      await modalForm.locator('input[placeholder*="Mã nhóm thuốc nếu biết"]').nth(1).fill('FRAC 11');
      await modalForm.locator('.p-3\\.5.rounded-xl.bg-white').nth(1).locator('input[type="number"]').nth(0).fill('5');
      await expect(modalForm.getByText(/Đợi 5 ngày • Từ ngày/)).toBeVisible();
      await modalForm.getByRole('button', { name: 'Lưu Bản Ghi IPM / BVTV' }).click();
      await expect(page.locator('table').getByText(tankMixDrugOffice2).first()).toBeVisible({ timeout: 10000 });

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
      await expect(editModal.getByText('Thuốc #2')).toBeVisible();
      await editModal.locator('.p-3\\.5.rounded-xl.bg-white').nth(1).locator('input[type="number"]').nth(0).fill('10');
      await expect(editModal.getByText(/Đợi 10 ngày • Từ ngày/)).toBeVisible();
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

      // 6. Quay lại FieldLogEntryPage kiểm tra Cảnh báo nhật ký bị từ chối ICS hiện rõ ràng ở banner đầu trang
      await page.goto('/agriculture/field-entry');
      await page.locator('button', { hasText: testPlotCode }).first().click();
      const rejectedBanner = page.getByLabel('Cảnh báo nhật ký cần sửa lại');
      await expect(rejectedBanner).toBeVisible({ timeout: 10000 });
      await expect(rejectedBanner).toContainText(fertOutsideName);
    });

    test('T5: Bất thường (>48h & GPS), Đính chính sau thu hoạch gây Truy hồi PHI, Khóa sổ & RBAC / Cô lập Tenant', async ({
      page,
      request,
    }) => {
      test.setTimeout(90000);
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

      // 2. Bút toán Đính chính Bất biến (LogAmendmentModal) gây PHI Breach Recall sau thu hoạch
      const preLogDesc = `Phun chuẩn để test Amendment PHI Breach ${UID}`;
      const preLogRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers,
        data: {
          crop_season_id: seasonId,
          plot_id: plotId,
          activity_type: 'CARE',
          activity_date: isoDateDaysOffset(-12),
          phi_days: 2,
          description: preLogDesc,
          gps_latitude: 11.9404,
          gps_longitude: 108.4584,
        },
      });
      expect(preLogRes.status()).toBe(201);
      const preLog = (await preLogRes.json()).data;
      const verifyPreRes = await request.post(`${E2E_API_BASE}/farming-logs/${preLog.id}/verify`, {
        headers,
        data: { is_compliant: true },
      });
      expect(verifyPreRes.ok()).toBeTruthy();

      // Tạo thu hoạch 2 ngày trước (vượt xa ngày an toàn ban đầu là -10 -> hợp lệ lúc tạo)
      const harvestRes = await request.post(`${E2E_API_BASE}/harvests`, {
        headers,
        data: {
          crop_season_id: seasonId,
          plot_id: plotId,
          harvest_date: isoDateDaysOffset(-2),
          quantity: 120,
          unit: 'KG',
          quality_information: { grade: 'LOAI_1' },
        },
      });
      expect(harvestRes.status()).toBe(201);

      await page.goto(`/agriculture/logs?season_id=${seasonId}&tab=all_logs`);
      const preLogRow = page.locator('tbody tr', { hasText: preLogDesc }).first();
      await expect(preLogRow).toBeVisible({ timeout: 15000 });
      await preLogRow.locator('button[title*="Lập bút toán đính chính"]').click();
      await expect(page.getByText(/Lập Bút Toán Đính Chính Bất Biến/i)).toBeVisible();
      await page.locator('input[placeholder="VD: 14"]').fill('25');
      await page.locator('textarea[placeholder*="Kiểm tra bao bì"]').fill('Kiểm tra phát hiện PHI thực tế 25 ngày vượt ngày thu hoạch');
      await page.getByRole('button', { name: /Ký Ghi Bút Toán Đính Chính/i }).click();
      await expect(page.getByText(/CẢNH BÁO TRUY HỒI LÔ \(PHI BREACH DETECTED\)/i)).toBeVisible({ timeout: 10000 });
      await page.getByRole('button', { name: /Đã hiểu & Chuyển tổ KCS thu hồi/i }).click();

      // 3. RBAC: Xã viên không được duyệt thẩm định hoặc thu hồi thẩm định ICS
      const farmerAuth = await getE2EAuth(request, 'xavien01', 'password123');
      const verifyForbidden = await request.post(`${E2E_API_BASE}/farming-logs/${anomalyLog.id}/verify`, {
        headers: { Authorization: `Bearer ${farmerAuth.token}` },
        data: { is_compliant: true },
      });
      expect(verifyForbidden.status()).toBe(403);

      // 4. Cross-tenant isolation:
      // 4a. X-Cooperative-ID không tồn tại -> 404 INVALID_TENANT_ID từ EnforceTenantScope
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

      // 4b. X-Cooperative-ID thuộc HTX khác (thật) -> không xem được log của HTX hiện tại & latest_pending_id không khớp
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

      // 5. Đóng băng khóa sổ mùa vụ (freeze-logbook) -> Chặn ghi/sửa/xóa nhật ký mới (LOGBOOK_FROZEN 403)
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
