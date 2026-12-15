import { test, expect, Page, APIRequestContext } from '@playwright/test';
import zlib from 'node:zlib';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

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
  const width = 64;
  const height = 64;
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
      const band = ((Math.floor(x / 8) + Math.floor(y / 8) + s) % 5) * 48;
      raw[idx] = (band + ((s * 13 + x * 3) % 40)) & 0xff;
      raw[idx + 1] = (((s * 31 + y * 5 + band) % 255)) & 0xff;
      raw[idx + 2] = (((s * 7 + (x ^ y) * 19) % 255)) & 0xff;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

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

test.describe.serial(
  'Full Verification — Kiểm tra đầy đủ dữ liệu & Toàn bộ các trường hợp Tác nghiệp ngoài đồng + Hậu kiểm ICS 3 Luồng',
  () => {
    let server500s: string[] = [];
    let apiPendingSummary: any = null;
    let totalLogsCount = 0;
    let mainActiveSeasonId = '';
    let mainActiveSeasonLogsCount = 0;
    let mainSeasonTierCounts = {
      pending: 0,
      greenPending: 0,
      yellowPending: 0,
      redPending: 0,
      rejected: 0,
    };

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

    test('C1: Kiểm tra tính đầy đủ dữ liệu gốc trên API (nhiều trang >100 logs, 3 luồng ICS, REJECTED, PHI, Catalog 58 hoạt chất)', async ({
      request,
    }) => {
      const auth = await getE2EAuth(request, 'admin_htx', 'password123');
      const headers = { Authorization: `Bearer ${auth.token}` };

      // 1. Check pending-summary
      const summaryRes = await request.get(`${E2E_API_BASE}/farming-logs/pending-summary`, { headers });
      expect(summaryRes.ok()).toBeTruthy();
      apiPendingSummary = (await summaryRes.json()).data;

      expect(apiPendingSummary.pending_count).toBeGreaterThanOrEqual(10);
      expect(apiPendingSummary.green_pending_count).toBeGreaterThanOrEqual(4);
      expect(apiPendingSummary.yellow_pending_count).toBeGreaterThanOrEqual(3);
      expect(apiPendingSummary.red_pending_count).toBeGreaterThanOrEqual(3);
      expect(apiPendingSummary.rejected_count).toBeGreaterThanOrEqual(2);
      expect(apiPendingSummary.critical_conflict_count).toBeGreaterThanOrEqual(1);

      // 2. Fetch ALL pages of /farming-logs to compare completeness with UI
      const page1Res = await request.get(`${E2E_API_BASE}/farming-logs?per_page=100&page=1`, { headers });
      expect(page1Res.ok()).toBeTruthy();
      const page1Body = await page1Res.json();
      const total = Number(page1Body.meta?.total ?? page1Body.data.length);
      const lastPage = Number(page1Body.meta?.last_page ?? 1);
      const allLogs: any[] = [...(page1Body.data || [])];
      for (let p = 2; p <= lastPage; p += 1) {
        const pRes = await request.get(`${E2E_API_BASE}/farming-logs?per_page=100&page=${p}`, { headers });
        expect(pRes.ok()).toBeTruthy();
        allLogs.push(...((await pRes.json()).data || []));
      }
      totalLogsCount = allLogs.length;
      expect(totalLogsCount).toBe(total);
      expect(totalLogsCount).toBeGreaterThanOrEqual(50);

      // Verify real multi-page pagination behavior with smaller page size
      const pagedSmallRes = await request.get(`${E2E_API_BASE}/farming-logs?per_page=25&page=1`, { headers });
      expect(pagedSmallRes.ok()).toBeTruthy();
      const pagedSmallBody = await pagedSmallRes.json();
      expect(Number(pagedSmallBody.meta?.last_page ?? 1)).toBeGreaterThanOrEqual(2);

      // 3. Identify the active season with most ICS items (same deterministic pick as UI)
      const seasonsRes = await request.get(`${E2E_API_BASE}/crop-seasons`, { headers });
      expect(seasonsRes.ok()).toBeTruthy();
      const seasons = (await seasonsRes.json()).data || [];
      const activeSeasons = seasons.filter((s: any) => s.status === 'ACTIVE');
      expect(activeSeasons.length).toBeGreaterThanOrEqual(1);

      let bestSeason = activeSeasons[0];
      let bestScore = -1;
      for (const s of activeSeasons) {
        const sLogs = allLogs.filter((l) => l.crop_season_id === s.id);
        const actionCnt = sLogs.filter((l) => ['SUBMITTED', 'REJECTED'].includes((l.status || '').toUpperCase())).length;
        const score = actionCnt * 10000 + sLogs.length;
        if (score > bestScore) {
          bestScore = score;
          bestSeason = s;
        }
      }
      mainActiveSeasonId = bestSeason.id;
      const seasonLogs = allLogs.filter((l) => l.crop_season_id === mainActiveSeasonId && l.status !== 'VOIDED');
      mainActiveSeasonLogsCount = allLogs.filter((l) => l.crop_season_id === mainActiveSeasonId).length;
      const seasonPending = seasonLogs.filter((l) => (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED');
      mainSeasonTierCounts = {
        pending: seasonPending.length,
        greenPending: seasonPending.filter((l) => (l.ics_risk_tier || 'GREEN') === 'GREEN').length,
        yellowPending: seasonPending.filter((l) => l.ics_risk_tier === 'YELLOW').length,
        redPending: seasonPending.filter((l) => l.ics_risk_tier === 'RED').length,
        rejected: seasonLogs.filter((l) => (l.status || '').toUpperCase() === 'REJECTED').length,
      };
      expect(mainSeasonTierCounts.redPending).toBeGreaterThanOrEqual(3);
      expect(mainSeasonTierCounts.yellowPending).toBeGreaterThanOrEqual(3);
      expect(mainSeasonTierCounts.greenPending).toBeGreaterThanOrEqual(4);
      expect(mainSeasonTierCounts.rejected).toBeGreaterThanOrEqual(2);

      // 4. Verify Agrochemical Catalog has >= 50 active ingredients including banned Chlorpyrifos Ethyl
      const catRes = await request.get(`${E2E_API_BASE}/agrochemical-catalog/ingredients`, { headers });
      expect(catRes.ok()).toBeTruthy();
      const catBody = await catRes.json();
      const ingredients = catBody.data || [];
      expect(ingredients.length).toBeGreaterThanOrEqual(50);
      expect(ingredients.some((i: any) => i.canonical_name === 'Chlorpyrifos Ethyl' && i.regulatory_status === 'BANNED')).toBeTruthy();

      // 5. Verify quarantine plot exists
      const plotsRes = await request.get(`${E2E_API_BASE}/farm-plots?per_page=100`, { headers });
      expect(plotsRes.ok()).toBeTruthy();
      const plots = (await plotsRes.json()).data || [];
      expect(plots.some((p: any) => p.status === 'IN_QUARANTINE')).toBeTruthy();
    });

    test('C2: Nông dân (/agriculture/field-entry) — Đầy đủ phiếu trả về đầu trang, cảnh báo PHI, hướng dẫn 3 bước, Tank-Mix Đỏ/Vàng/Cấm & W-A-L-E-S, Modal sửa/hủy', async ({
      page,
      request,
    }) => {
      await setBrowserSession(page, request, 'xavien01');

      // Monitor all /farming-logs page calls to verify complete loading
      const farmingLogPagesCalled: string[] = [];
      let farmingLogLastPage = 1;
      page.on('response', async (res) => {
        if (res.url().includes('/api/v1/farming-logs?') && res.status() === 200) {
          farmingLogPagesCalled.push(res.url());
          try {
            const body = await res.json();
            if (body?.meta?.last_page) farmingLogLastPage = Math.max(farmingLogLastPage, Number(body.meta.last_page));
          } catch {
            // ignore
          }
        }
      });

      await page.goto('/agriculture/field-entry');

      // 1. Banner cảnh báo đỏ ngay đầu trang phải hiển thị ĐỦ các phiếu REJECTED + hướng dẫn 3 bước
      const rejectedBanner = page.getByLabel('Cảnh báo nhật ký cần sửa lại');
      await expect(rejectedBanner).toBeVisible({ timeout: 15000 });
      await expect(rejectedBanner).toContainText(/Cần Sửa \/ Ghi Lại Ngay/i);
      await expect(rejectedBanner).toContainText('Xem lý do trả về');
      await expect(rejectedBanner).toContainText('Chọn đúng cách xử lý');
      await expect(rejectedBanner).toContainText('Giữ chuẩn VietGAP');

      // Verify full page loading completed and all rejected items appeared
      expect(farmingLogPagesCalled.length).toBeGreaterThanOrEqual(1);
      if (farmingLogLastPage > 1) {
        expect(farmingLogPagesCalled.some((u) => u.includes('page=2'))).toBeTruthy();
      }
      await expect(rejectedBanner.getByRole('button', { name: /Sửa & Gửi lại ngay/i }).first()).toBeVisible();
      const rejectedButtonsCount = await rejectedBanner.getByRole('button', { name: /Sửa & Gửi lại ngay/i }).count();
      expect(rejectedButtonsCount).toBeGreaterThanOrEqual(2);

      // 2. Thanh Hướng dẫn nhanh 3 bước ghi mới ngoài đồng
      const guideBtn = page.getByRole('button', { name: /Hướng dẫn nhanh 3 bước ghi Nhật ký An toàn/i });
      await expect(guideBtn).toBeVisible();
      await guideBtn.click();
      await expect(page.getByText('Bước 1: Chọn đúng thửa đất')).toBeVisible();
      await expect(page.getByText(/Bước 2: Chọn việc & xem đèn an toàn/i)).toBeVisible();
      await expect(page.getByText('Bước 3: Chụp ảnh nhãn & Bấm Gửi')).toBeVisible();

      // 3. Chọn thửa đang cách ly PHI (PLOT-TT-XV001-01) -> kiểm tra cảnh báo PHI cam hiện ra rõ ràng
      const quarantinePlotBtn = page.getByRole('button', { name: /PLOT-TT-XV001-01/i }).first();
      await expect(quarantinePlotBtn).toBeVisible();
      await quarantinePlotBtn.click();
      await expect(page.getByText(/Cảnh báo cách ly PHI trên thửa PLOT-TT-XV001-01/i)).toBeVisible();
      await expect(page.getByText(/khóa ghi nhận Thu hoạch/i)).toBeVisible();

      // 3b. Xác minh đúng 9 công việc chuẩn (không trùng lặp) & form đổi động theo từng việc
      const activityRadios = page.getByRole('radiogroup', { name: 'Chọn hoạt động ngoài ruộng' }).getByRole('radio');
      expect(await activityRadios.count()).toBe(9);

      // Chuyển sang Bón phân: mặc định ẩn EC/pH khi chọn Bón gốc, mở ra khi chọn Tưới nhỏ giọt
      await page.getByRole('radio', { name: /Bón phân/i }).click();
      await expect(page.getByRole('heading', { name: 'Thông tin bón phân' })).toBeVisible();
      await expect(page.getByText('Độ dinh dưỡng nước tưới (EC)')).toBeHidden();
      await page.getByRole('button', { name: /Tưới nhỏ giọt/i }).first().click();
      await expect(page.getByText('Độ dinh dưỡng nước tưới (EC)')).toBeVisible();

      // Chuyển sang Thăm vườn & Sâu bệnh -> hiện form chọn sâu bệnh nhanh
      await page.getByRole('radio', { name: /Thăm vườn & Sâu bệnh/i }).click();
      await expect(page.getByRole('button', { name: /Vườn khỏe, chưa thấy sâu bệnh/i })).toBeVisible();

      // Chuyển sang Thả thiên địch -> gọi check-compatibility (200) không báo lỗi 422 và hiện khung kiểm tra 21 ngày
      const bioCompatPromise = page.waitForResponse(
        (r) => r.url().includes('/farming-logs/check-compatibility') && r.request().method() === 'POST'
      );
      await page.getByRole('radio', { name: /Thả thiên địch/i }).click();
      const bioCompatRes = await bioCompatPromise;
      expect(bioCompatRes.status()).toBe(200);
      await expect(page.getByRole('heading', { name: /Thông tin thả thiên địch/i })).toBeVisible();

      // 4. Mở Modal Sửa & Gửi lại từ banner đầu trang -> kiểm tra chip lý do nhanh ở cả 2 tab CORRECT & VOID
      await rejectedBanner.getByRole('button', { name: /Sửa & Gửi lại ngay/i }).first().click();
      await expect(page.getByText(/Lý do ICS từ chối:/i)).toBeVisible();
      await expect(page.getByText(/Đọc kỹ lý do ở trên/)).toBeVisible();
      await expect(page.getByText(/\+ Ghi nhầm liều lượng \/ đơn vị/)).toBeVisible();

      // Switch to tab VOID -> check chip + nguyên tắc Không tẩy xóa
      await page.getByRole('button', { name: /Đánh dấu Hủy \(Ghi nhầm \/ Trùng\)/i }).click();
      await expect(page.getByText(/Nguyên tắc VietGAP/i)).toBeVisible();
      const voidChip = page.getByRole('button', { name: /\+ Bấm gửi trùng 2 lần liên tiếp/i });
      await expect(voidChip).toBeVisible();
      await voidChip.click();
      await expect(page.locator('textarea[placeholder*="gợi ý"]').last()).toHaveValue(/Bấm gửi trùng 2 lần/);
      await page.getByRole('button', { name: 'Đóng' }).first().click();
      await expect(page.getByText(/Nguyên tắc VietGAP/i)).toBeHidden();

      // 5. Form Phun thuốc ngoài đồng: kiểm tra bảng đèn giao thông (chờ, ĐỎ, VÀNG + thứ tự 1-2-3, CẤM)
      await page.getByRole('radio', { name: /Phun thuốc sâu bệnh/i }).click();
      await expect(page.getByText(/Kiểm tra An toàn Bình thuốc/i)).toBeVisible();

      // Thêm dòng thứ 2 để pha chung 2 thuốc và chuyển sang chế độ Tự mua ngoài tiệm (Nhập tay)
      await page.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i }).click();
      const externalTabBtns = page.getByRole('button', { name: /Tự mua ngoài tiệm \(Nhập tay\)/i });
      await externalTabBtns.nth(0).click();
      await externalTabBtns.nth(1).click();

      const activeIngredientInputs = page.locator('input[placeholder*="VD: Abamectin"]');
      expect(await activeIngredientInputs.count()).toBeGreaterThanOrEqual(2);

      // 5a: Xung đột MỨC ĐỎ (Copper Hydroxide + Trichoderma) + kiểm tra mở TankMixConflictModal
      const materialNameInputs = page.locator('input[placeholder*="VD: Radiant 60SC"]');
      await materialNameInputs.nth(0).fill('Norshield 86.2WG');
      await materialNameInputs.nth(1).fill('Trichoderma Bio-VT');
      await activeIngredientInputs.nth(0).fill('Copper Hydroxide');
      await activeIngredientInputs.nth(1).fill('Trichoderma');
      await expect(page.getByText(/ĐÈN ĐỎ NGUY HIỂM: KHÔNG ĐƯỢC PHA CHUNG BÌNH/i)).toBeVisible({ timeout: 10000 });
      await expect(page.getByText('Hướng dẫn xử lý cho bà con:')).toBeVisible();
      await expect(page.getByRole('button', { name: /Chưa pha — Tách làm 2 bình riêng/i })).toBeVisible();

      await page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
      await page.locator('input[type="file"]').first().setInputFiles({
        name: `e2e_red_${Date.now()}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Date.now() + 101),
      });
      await page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
      await expect(page.getByText(/Cảnh báo Tương kỵ Nghiêm trọng \(Mức Đỏ\)/i)).toBeVisible({ timeout: 8000 });
      await expect(page.getByRole('button', { name: /Chưa pha \/ Tách bình riêng/i })).toBeVisible();
      await page.getByRole('button', { name: /Đã lỡ pha & phun mất rồi/i }).click();
      await expect(page.getByRole('button', { name: /Xác nhận Đã Phun & Mở Test KCS/i })).toBeVisible();
      await page.getByRole('button', { name: 'Đóng', exact: true }).first().click();

      // 5b: Lưu ý MỨC VÀNG + Thứ tự đổ thuốc vào bình đánh số 1 -> 2
      await activeIngredientInputs.nth(0).fill('Emamectin benzoate');
      await activeIngredientInputs.nth(1).fill('Petroleum Oil');
      await expect(page.getByText(/ĐÈN VÀNG LƯU Ý: CẦN PHA THỬ TRƯỚC/i)).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(/pha thử 1 ít trong ca nước sạch/i)).toBeVisible();
      await expect(page.getByText(/Thứ tự đổ thuốc vào bình/i)).toBeVisible();

      // 5c: Thuốc CẤM SỬ DỤNG (Chlorpyrifos Ethyl) -> hiện đèn đỏ khóa + nút xóa nhanh + khóa submit
      await activeIngredientInputs.nth(0).fill('Chlorpyrifos Ethyl');
      await expect(page.getByText(/ĐÈN ĐỎ KHÓA: THUỐC BỊ CẤM/i)).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole('button', { name: /Xóa thuốc bị cấm khỏi bình ngay/i })).toBeVisible();
      const disabledSubmitBtn = page.getByRole('button', { name: /Không thể lưu \(Đang có thuốc BỊ CẤM\)/i });
      await expect(disabledSubmitBtn).toBeDisabled();

      // 6. Test tạo mới + Hủy mềm thực tế bằng tài khoản xavien01 rồi kiểm tra cache tự refresh (không chạm 12 demo logs)
      const activePlotBtnC2 = page.getByRole('button', { name: /PLOT-TT-XV003-01/i }).first();
      await activePlotBtnC2.click();
      await page.getByRole('radio', { name: /Bón phân/i }).click();
      await page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
      const uniqueDesc = `E2E Kiểm thử tạo & hủy nhanh ${Date.now()}`;
      await page.locator('input[placeholder*="Bón lót phân hữu cơ"]').fill(uniqueDesc);

      // Attach unique valid image via file input
      const fileInput = page.locator('input[type="file"]').first();
      await fileInput.setInputFiles({
        name: `e2e_field_${Date.now()}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Date.now() + 202),
      });

      const submitBtn = page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i });
      await expect(submitBtn).toBeEnabled();
      await submitBtn.click();

      // Confirm inside FieldLogReviewModal
      const confirmSendBtn = page.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i });
      await expect(confirmSendBtn).toBeVisible({ timeout: 8000 });
      const createRespPromise = page.waitForResponse(
        (r) => r.url().endsWith('/api/v1/farming-logs') && r.request().method() === 'POST'
      );
      await confirmSendBtn.click();
      const createResp = await createRespPromise;
      expect(createResp.ok()).toBeTruthy();

      // Verify timeline refreshes automatically and displays newly created item
      await expect(page.getByText(uniqueDesc)).toBeVisible({ timeout: 10000 });

      // Open Sửa / Hủy on that exact new timeline row and soft-void it to keep DB clean
      const newLogRow = page
        .locator('div', { hasText: uniqueDesc })
        .filter({ has: page.getByRole('button', { name: /Sửa \/ Hủy/i }) })
        .last();
      await newLogRow.getByRole('button', { name: /Sửa \/ Hủy/i }).click();
      await page.getByRole('button', { name: /Đánh dấu Hủy \(Ghi nhầm \/ Trùng\)/i }).click();
      await page.getByRole('button', { name: /\+ Không có đợt phun\/chăm sóc này/i }).click();
      const voidRespPromise = page.waitForResponse((r) => r.url().includes('/void') && r.request().method() === 'POST');
      await page.getByRole('button', { name: /Xác Nhận Hủy Bản Ghi \(VOIDED\)/i }).click();
      const voidResp = await voidRespPromise;
      expect(voidResp.ok()).toBeTruthy();

      // Verify ['farming-logs'] cache invalidation updates status badge to Đã hủy (VOIDED) without page reload!
      await expect(page.getByText('Đã hủy (VOIDED)').first()).toBeVisible({ timeout: 10000 });
    });

    test('C3: Kỹ sư / Quản trị ICS (/agriculture/logs) — Tự chọn vụ ACTIVE có dữ liệu, Phễu 3 Luồng khớp 100% số lượng, Soát Nhanh 2 cột, Chuẩn hóa thuốc mới, Duyệt lô Luồng Xanh', async ({
      page,
      request,
    }) => {
      // Refresh live ground-truth counts for the target ACTIVE season right before C3 runs
      const adminAuth = await getE2EAuth(request, 'admin_htx', 'password123');
      const headers = { Authorization: `Bearer ${adminAuth.token}` };
      const firstPageRes = await request.get(`${E2E_API_BASE}/farming-logs?per_page=100&page=1`, { headers });
      const firstPageJson = await firstPageRes.json();
      const liveLogs: any[] = [...(firstPageJson.data || [])];
      const lp = Number(firstPageJson.meta?.last_page ?? 1);
      for (let p = 2; p <= lp; p += 1) {
        const pRes = await request.get(`${E2E_API_BASE}/farming-logs?per_page=100&page=${p}`, { headers });
        liveLogs.push(...((await pRes.json()).data || []));
      }
      const liveSeasonLogsAll = liveLogs.filter((l) => l.crop_season_id === mainActiveSeasonId);
      const liveSeasonActive = liveSeasonLogsAll.filter((l) => (l.status || '').toUpperCase() !== 'VOIDED');
      const liveSeasonPending = liveSeasonActive.filter((l) => (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED');
      mainActiveSeasonLogsCount = liveSeasonLogsAll.length;
      mainSeasonTierCounts = {
        pending: liveSeasonPending.length,
        greenPending: liveSeasonPending.filter((l) => (l.ics_risk_tier || 'GREEN') === 'GREEN').length,
        yellowPending: liveSeasonPending.filter((l) => l.ics_risk_tier === 'YELLOW').length,
        redPending: liveSeasonPending.filter((l) => l.ics_risk_tier === 'RED').length,
        rejected: liveSeasonActive.filter((l) => (l.status || '').toUpperCase() === 'REJECTED').length,
      };

      await setBrowserSession(page, request, 'canbo_nongnghiep01');

      const logPagesCalled: string[] = [];
      page.on('response', (res) => {
        if (res.url().includes('/api/v1/farming-logs?') && res.status() === 200) {
          logPagesCalled.push(res.url());
        }
      });

      // Navigate WITHOUT ?season_id= to verify smart default ACTIVE season selection!
      await page.goto('/agriculture/logs');

      // 1. Verify header automatically selected the ACTIVE season containing our ICS workload
      const seasonSelect = page.locator('main select').first();
      await expect(seasonSelect).toHaveValue(mainActiveSeasonId, { timeout: 15000 });
      expect(logPagesCalled.length).toBeGreaterThanOrEqual(1);
      if (lp > 1) {
        expect(logPagesCalled.some((u) => u.includes('page=2'))).toBeTruthy();
      }

      // 2. Verify top ICS HeaderBar shows exact live counts matching API/DB
      await expect(page.getByText(/Bàn Hậu kiểm Nội bộ ICS \(Phễu 3 Luồng\)/i)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ghi Nhật Ký Ngoài Đồng' })).toBeVisible();

      const redHeaderPill = page.getByRole('button', { name: new RegExp(`🔴\\s*${mainSeasonTierCounts.redPending}\\s*Luồng Đỏ`, 'i') });
      const yellowHeaderPill = page.getByRole('button', { name: new RegExp(`🟡\\s*${mainSeasonTierCounts.yellowPending}\\s*Luồng Vàng`, 'i') });
      const greenHeaderPill = page.getByRole('button', { name: new RegExp(`🟢\\s*${mainSeasonTierCounts.greenPending}\\s*Luồng Xanh`, 'i') });
      const rejectedHeaderPill = page.getByRole('button', { name: new RegExp(`❌\\s*${mainSeasonTierCounts.rejected}\\s*Đã trả về`, 'i') });

      await expect(redHeaderPill).toBeVisible();
      await expect(yellowHeaderPill).toBeVisible();
      await expect(greenHeaderPill).toBeVisible();
      await expect(rejectedHeaderPill).toBeVisible();

      // Verify Tab VII keeps Playwright-compatible text AND indicates Hậu kiểm ICS
      await expect(
        page.getByRole('button', { name: new RegExp(`Hậu kiểm ICS.*Tất Cả Nhật Ký \\(${mainActiveSeasonLogsCount}\\)`, 'i') })
      ).toBeVisible();

      // 3. Click 🔴 Luồng Đỏ -> must jump to Tab VII, sync Status = SUBMITTED, and render EXACT redPending rows!
      await redHeaderPill.click();
      await expect(page.getByText(/Phễu Phân Luồng Hậu Kiểm ICS/i)).toBeVisible();
      await expect(page.getByLabel('Lọc theo trạng thái ICS')).toHaveValue('SUBMITTED');
      await expect(page.getByText(new RegExp(`Đang hiển thị\\s*${mainSeasonTierCounts.redPending}\\s*/\\s*${mainActiveSeasonLogsCount}`, 'i'))).toBeVisible();
      const redTableRows = page.locator('tbody tr');
      expect(await redTableRows.count()).toBe(mainSeasonTierCounts.redPending);
      await expect(page.getByText('Ảnh trùng SHA').first()).toBeVisible();

      // 4. Click 🟡 Luồng Vàng inside IcsRiskLaneBar -> must render EXACT yellowPending rows!
      await page.getByRole('button', { name: /Luồng Vàng \(Cần rà soát\)/i }).click();
      await expect(page.getByLabel('Lọc theo trạng thái ICS')).toHaveValue('SUBMITTED');
      await expect(page.getByText(new RegExp(`Đang hiển thị\\s*${mainSeasonTierCounts.yellowPending}\\s*/\\s*${mainActiveSeasonLogsCount}`, 'i'))).toBeVisible();
      expect(await page.locator('tbody tr').count()).toBe(mainSeasonTierCounts.yellowPending);

      // 5. Click 🟢 Luồng Xanh inside IcsRiskLaneBar -> count matches 100%!
      await page.getByRole('button', { name: /Luồng Xanh \(Chuẩn duyệt lô\)/i }).click();
      await expect(page.getByLabel('Lọc theo trạng thái ICS')).toHaveValue('SUBMITTED');
      await expect(page.getByText(new RegExp(`Đang hiển thị\\s*${mainSeasonTierCounts.greenPending}\\s*/\\s*${mainActiveSeasonLogsCount}`, 'i'))).toBeVisible();

      // 6. Click ❌ Đã trả về in HeaderBar -> shows ALL REJECTED rows with full non-truncated text!
      await rejectedHeaderPill.click();
      await expect(page.getByLabel('Lọc theo trạng thái ICS')).toHaveValue('REJECTED');
      expect(await page.locator('tbody tr').count()).toBe(mainSeasonTierCounts.rejected);

      // 7. Click "Mở Soát Nhanh 2 Cột (Đỏ → Vàng)" -> inspect Red & Yellow cases in Split-View
      await page.getByRole('button', { name: /Mở Soát Nhanh 2 Cột/i }).click();
      await expect(page.getByText(new RegExp(`Hàng đợi Hậu kiểm \\(${mainSeasonTierCounts.pending}\\)`))).toBeVisible();

      // Verify first queue item is RED (priority sorting: RED -> YELLOW -> GREEN)
      const firstQueueBadge = page.locator('button', { hasText: 'RED' }).first();
      await expect(firstQueueBadge).toBeVisible();

      // Inspect RED queue items and verify duplicate SHA-256 photo warning appears
      const redQueueCount = await page.locator('button', { hasText: 'RED' }).count();
      expect(redQueueCount).toBeGreaterThanOrEqual(3);
      let foundDupPhotoWarning = false;
      for (let idx = 0; idx < redQueueCount; idx += 1) {
        await page.locator('button', { hasText: 'RED' }).nth(idx).click();
        await page.waitForTimeout(300);
        if ((await page.getByText(/CẢNH BÁO TRÙNG MÃ BĂM SHA-256/i).count()) > 0) {
          foundDupPhotoWarning = true;
          await expect(page.getByText(/CẢNH BÁO TRÙNG MÃ BĂM SHA-256/i)).toBeVisible();
          break;
        }
      }
      expect(foundDupPhotoWarning).toBeTruthy();

      // Inspect queue item with unknown external pesticide GoldMancozeb 80WP (seeded on plotB: PLOT-TT-XV001-02 or similar YELLOW)
      const extQueueItem = page.locator('button', { hasText: 'YELLOW' }).filter({ hasText: /Phun thuốc sâu bệnh|Thuốc BVTV/i }).first();
      await expect(extQueueItem).toBeVisible();
      const extCount = await page.locator('button', { hasText: 'YELLOW' }).filter({ hasText: /Phun thuốc sâu bệnh|Thuốc BVTV/i }).count();
      let foundUnknownPromo = false;
      for (let idx = 0; idx < extCount; idx += 1) {
        await page.locator('button', { hasText: 'YELLOW' }).filter({ hasText: /Phun thuốc sâu bệnh|Thuốc BVTV/i }).nth(idx).click();
        await page.waitForTimeout(400);
        if ((await page.getByText(/GoldMancozeb 80WP/i).count()) > 0) {
          foundUnknownPromo = true;
          await expect(page.getByText(/Phát hiện thuốc mới \/ tự mua ngoài danh mục chuẩn HTX/i)).toBeVisible();
          break;
        }
      }
      expect(foundUnknownPromo).toBeTruthy();

      // 8. Click "Duyệt Lô Luồng Xanh" in HeaderBar -> verify Batch Verify modal opens cleanly with eligible Green logs
      await page.getByRole('button', { name: new RegExp(`Duyệt Lô Luồng Xanh \\(${mainSeasonTierCounts.greenPending}\\)`, 'i') }).click();
      await expect(page.getByText(/Duyệt Nhanh Có Kiểm Soát \(Luồng Xanh\)/i)).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole('button', { name: /Ký Duyệt Lô \(\d+ bản ghi\)/i })).toBeVisible();
      await page.getByRole('button', { name: 'Hủy', exact: true }).click();
      await expect(page.getByText(/Duyệt Nhanh Có Kiểm Soát \(Luồng Xanh\)/i)).toBeHidden();
    });

    test('C4: Vòng đời Thực chiến khép kín (SoD admin_htx → Nông dân gửi Xanh + Thuốc ngoài DM Vàng → ICS Từ chối → Nông dân Sửa & Gửi lại v1 → ICS Duyệt đơn + Duyệt Lô khóa Spot-Check)', async ({
      browser,
      request,
    }) => {
      const uid = Date.now().toString().slice(-6);
      const descGreen = `E2E-C4-GREEN Chăm sóc cây ${uid}`;
      const extDrugName = `ThuocNgoaiE2E_${uid} 50WP`;
      const descYellow = `E2E-C4-YELLOW Phun ngoài danh mục ${uid}`;

      const openAs = async (username: string) => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await context.newPage();
        page.on('response', (res) => {
          if (res.status() >= 500) {
            server500s.push(`${res.status()} ${res.request().method()} ${res.url()}`);
          }
        });
        await setBrowserSession(page, request, username);
        return { context, page };
      };

      // Step 1: Nông dân xavien01 tạo 2 phiếu mới (1 Xanh CARE trên XV003 + 1 Vàng SPRAYING thuốc mua ngoài trên XV004) ở đúng mùa ACTIVE
      const s1 = await openAs('xavien01');
      try {
        await s1.page.goto('/agriculture/field-entry');
        const plotCardA = s1.page.getByRole('button', { name: /PLOT-TT-XV003-01/i }).first();
        await expect(plotCardA).toBeVisible({ timeout: 15000 });
        await plotCardA.click();

        // Đảm bảo chọn đúng mùa vụ ACTIVE chính
        const seasonDropdown = s1.page.locator('main select').first();
        if ((await seasonDropdown.count()) > 0) {
          await seasonDropdown.selectOption(mainActiveSeasonId).catch(() => {});
        }

        // 1a. Phiếu A (CARE - Luồng Xanh)
        await s1.page.getByRole('radio', { name: /Chăm sóc & Tỉa cành/i }).click();
        await s1.page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
        await s1.page.locator('input[placeholder*="Tỉa nhánh phụ"]').fill(descGreen);
        await s1.page.locator('input[type="file"]').first().setInputFiles({
          name: `c4_green_${uid}.png`,
          mimeType: 'image/png',
          buffer: makeUniquePngBuffer(Number(uid) + 11),
        });
        await s1.page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
        const postGreen = s1.page.waitForResponse(
          (r) => r.url().endsWith('/api/v1/farming-logs') && r.request().method() === 'POST'
        );
        await s1.page.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i }).click();
        expect((await postGreen).ok()).toBeTruthy();
        await expect(s1.page.getByText(descGreen)).toBeVisible({ timeout: 10000 });

        // 1b. Phiếu B (SPRAYING thuốc tự mua ngoài danh mục - Luồng Vàng trên thửa PLOT-TT-XV017-01 cùng vụ ACTIVE chính)
        const plotCardB = s1.page.getByRole('button', { name: /PLOT-TT-XV017-01/i }).first();
        await expect(plotCardB).toBeVisible({ timeout: 10000 });
        await plotCardB.click();
        if ((await seasonDropdown.count()) > 0) {
          await seasonDropdown.selectOption(mainActiveSeasonId).catch(() => {});
        }
        await s1.page.getByRole('radio', { name: /Phun thuốc sâu bệnh/i }).click();
        await s1.page.getByRole('button', { name: /Tự mua ngoài tiệm \(Nhập tay\)/i }).first().click();
        await s1.page.locator('input[placeholder*="VD: Radiant 60SC"]').first().fill(extDrugName);
        await s1.page.locator('input[placeholder*="VD: Abamectin"]').first().fill(`HoatChatLa_${uid}`);
        await s1.page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
        await s1.page.locator('input[placeholder*="Phun sáng sớm"]').fill(descYellow);
        await s1.page.locator('input[type="file"]').first().setInputFiles({
          name: `c4_yellow_${uid}.png`,
          mimeType: 'image/png',
          buffer: makeUniquePngBuffer(Number(uid) + 22),
        });
        await s1.page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
        const postYellow = s1.page.waitForResponse(
          (r) => r.url().endsWith('/api/v1/farming-logs') && r.request().method() === 'POST'
        );
        await s1.page.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i }).click();
        expect((await postYellow).ok()).toBeTruthy();
        await expect(s1.page.getByText(descYellow)).toBeVisible({ timeout: 10000 });
      } finally {
        await s1.context.close();
      }

      // Step 2: admin_htx kiểm tra SoD trong Duyệt Lô Luồng Xanh (không hiện phiếu do chính Nguyễn Văn Phú tự tạo!)
      const s2 = await openAs('admin_htx');
      try {
        await s2.page.goto('/agriculture/logs');
        await expect(s2.page.locator('main select').first()).toHaveValue(mainActiveSeasonId, { timeout: 15000 });
        await s2.page.getByRole('button', { name: /Duyệt Lô Luồng Xanh/i }).click();
        const modal = s2.page
          .locator('div.fixed.inset-0')
          .filter({ hasText: 'Duyệt Nhanh Có Kiểm Soát (Luồng Xanh)' })
          .first();
        await expect(modal).toBeVisible({ timeout: 10000 });
        await expect(modal.getByText(descGreen)).toBeVisible();
        await expect(modal.getByText('Nguyễn Văn Phú')).toHaveCount(0);
        await s2.page.getByRole('button', { name: 'Hủy', exact: true }).click();
      } finally {
        await s2.context.close();
      }

      // Step 3: Kỹ sư canbo_nongnghiep01 mở Soát Nhanh 2 cột -> từ chối Phiếu B (thuốc ngoài DM)
      const s3 = await openAs('canbo_nongnghiep01');
      try {
        await s3.page.goto('/agriculture/logs');
        await expect(s3.page.locator('main select').first()).toHaveValue(mainActiveSeasonId, { timeout: 15000 });
        await s3.page.getByRole('button', { name: /Mở Soát Nhanh 2 Cột/i }).click();

        const yellowBtns = s3.page.locator('button', { hasText: 'YELLOW' }).filter({ hasText: /Phun thuốc sâu bệnh|Thuốc BVTV/i });
        const countY = await yellowBtns.count();
        let foundB = false;
        for (let i = 0; i < countY; i += 1) {
          await yellowBtns.nth(i).click();
          await s3.page.waitForTimeout(350);
          if ((await s3.page.getByText(extDrugName).count()) > 0) {
            foundB = true;
            await expect(s3.page.getByText(/Phát hiện thuốc mới \/ tự mua ngoài danh mục chuẩn HTX/i)).toBeVisible();
            break;
          }
        }
        expect(foundB).toBeTruthy();

        await s3.page.getByRole('button', { name: /Sai đơn vị \/ liều lượng hoặc tên hoạt chất/i }).click();
        const rejectResp = s3.page.waitForResponse((r) => r.url().includes('/reject') && r.request().method() === 'POST');
        await s3.page.getByRole('button', { name: /Từ chối & Yêu cầu giải trình/i }).click();
        expect((await rejectResp).ok()).toBeTruthy();
      } finally {
        await s3.context.close();
      }

      // Step 4: Nông dân xavien01 vào lại /agriculture/field-entry -> thấy ngay Phiếu B ở khung đỏ đầu trang -> Sửa & Gửi lại v1
      const s4 = await openAs('xavien01');
      try {
        await s4.page.goto('/agriculture/field-entry');
        const rejectedBanner = s4.page.getByLabel('Cảnh báo nhật ký cần sửa lại');
        await expect(rejectedBanner).toBeVisible({ timeout: 15000 });
        const cardB = rejectedBanner
          .locator('div.rounded-2xl.bg-white')
          .filter({ hasText: extDrugName })
          .first();
        await expect(cardB).toBeVisible({ timeout: 10000 });
        await cardB.getByRole('button', { name: /Sửa & Gửi lại ngay/i }).click();

        // Bấm chọn lý do mẫu và lưu phiên bản mới
        await s4.page.getByRole('button', { name: /\+ Ghi nhầm liều lượng \/ đơn vị/i }).click();
        const correctResp = s4.page.waitForResponse((r) => r.url().includes('/correct') && r.request().method() === 'POST');
        await s4.page.getByRole('button', { name: /Lưu Phiên Bản Mới & Gửi Lại ICS/i }).click();
        expect((await correctResp).ok()).toBeTruthy();

        // Phiếu B đã quay lại SUBMITTED nên biến mất khỏi khung đỏ cần sửa
        await expect(rejectedBanner.getByText(extDrugName)).toBeHidden({ timeout: 10000 });
      } finally {
        await s4.context.close();
      }

      // Step 5: Kỹ sư duyệt Phiếu B (v1) trong Split-View + Duyệt Lô Luồng Xanh Phiếu A với Spot-Check Guard
      const s5 = await openAs('canbo_nongnghiep01');
      try {
        await s5.page.goto('/agriculture/logs');
        await expect(s5.page.locator('main select').first()).toHaveValue(mainActiveSeasonId, { timeout: 15000 });

        // 5a. Split-view duyệt Phiếu B (có Sửa lại v1 & lịch sử giải trình)
        await s5.page.getByRole('button', { name: /Mở Soát Nhanh 2 Cột/i }).click();
        const yellowBtns = s5.page.locator('button', { hasText: 'YELLOW' }).filter({ hasText: /Phun thuốc sâu bệnh|Thuốc BVTV/i });
        const countY = await yellowBtns.count();
        let foundResubmittedB = false;
        for (let i = 0; i < countY; i += 1) {
          await yellowBtns.nth(i).click();
          await s5.page.waitForTimeout(350);
          if ((await s5.page.getByText(extDrugName).count()) > 0) {
            foundResubmittedB = true;
            await expect(s5.page.getByText(/Sửa lại v1/i)).toBeVisible();
            await expect(s5.page.getByText(/Lịch sử giải trình sửa sai \(1 lần\)/i)).toBeVisible();
            break;
          }
        }
        expect(foundResubmittedB).toBeTruthy();

        const verifyBResp = s5.page.waitForResponse((r) => r.url().includes('/verify') && r.request().method() === 'POST');
        await s5.page.getByRole('button', { name: /Phê chuẩn & Chuyển tiếp/i }).click();
        expect((await verifyBResp).ok()).toBeTruthy();

        // 5b. Duyệt Lô Luồng Xanh: Test Spot-Check guard + duyệt đúng 1 Phiếu A
        await s5.page.getByRole('button', { name: /Duyệt Lô Luồng Xanh/i }).click();
        const batchModal = s5.page
          .locator('div.fixed.inset-0')
          .filter({ hasText: 'Duyệt Nhanh Có Kiểm Soát (Luồng Xanh)' })
          .first();
        await expect(batchModal).toBeVisible({ timeout: 10000 });
        await expect(batchModal.getByText(descGreen)).toBeVisible();

        // Không được phép có bất kỳ bản ghi nào bị tự động tích "Đã kiểm mẫu" khi vừa mở modal!
        await expect(batchModal.locator('button:has-text("Đã kiểm mẫu")')).toHaveCount(0);

        // Bỏ tick toàn bộ checkbox trừ dòng descGreen (chú ý keep descGreen checked!)
        const rowItems = batchModal.locator('div.rounded-2xl.border.transition.overflow-hidden');
        const itemCount = await rowItems.count();
        for (let i = 0; i < itemCount; i += 1) {
          const row = rowItems.nth(i);
          const isTarget = (await row.getByText(descGreen).count()) > 0;
          const cb = row.locator('input[type="checkbox"]');
          if (!isTarget && (await cb.isChecked())) {
            await cb.uncheck();
          }
        }
        const batchSubmitBtn = batchModal.getByRole('button', { name: /Ký Duyệt Lô \(1 bản ghi\)/i });
        await expect(batchSubmitBtn).toBeDisabled();

        // Bắt buộc mở xem nội dung & ảnh thực tế qua "Xem & Kiểm mẫu", có cả nút "Từ chối phiếu này" lẫn "Xác nhận đã đọc & khớp thực tế"
        const targetRow = rowItems.filter({ hasText: descGreen }).first();
        await targetRow.getByRole('button', { name: /Xem & Kiểm mẫu/i }).click();
        await expect(targetRow.getByRole('button', { name: /Từ chối phiếu này/i })).toBeVisible();
        const confirmSpotBtn = targetRow.getByRole('button', { name: /Xác nhận đã đọc & khớp thực tế/i });
        await expect(confirmSpotBtn).toBeVisible();
        await confirmSpotBtn.click();
        await expect(batchSubmitBtn).toBeEnabled();

        const batchResp = s5.page.waitForResponse(
          (r) => r.url().includes('/farming-logs/batch-verify') && r.request().method() === 'POST'
        );
        await batchSubmitBtn.click();
        const batchRes = await batchResp;
        expect(batchRes.ok()).toBeTruthy();
        await expect(s5.page.getByText(/Đã ký duyệt hàng loạt 1 nhật ký Luồng Xanh thành công/i)).toBeVisible({
          timeout: 10000,
        });
      } finally {
        await s5.context.close();
      }
    });

    test('C5: Nhật ký ngoài đồng mở rộng — Khóa Thu hoạch PHI, Chọn kho HTX + Khóa an toàn + Máy tính bình, Tối đa 4 thuốc, Gửi thật sự cố ĐỎ, Hoạt động khác, Offline->Sync & Lọc Quản lý', async ({
      page,
      request,
    }) => {
      test.setTimeout(120000);
      const uid = Date.now().toString().slice(-6);
      const farmerAuth = await setBrowserSession(page, request, 'xavien01');
      const farmerHeaders = { Authorization: `Bearer ${farmerAuth.token}` };

      await page.goto('/agriculture/field-entry');
      await expect(page.getByRole('heading', { name: 'Nhật Ký Canh Tác Ngoài Đồng' })).toBeVisible({ timeout: 15000 });

      // 1. Khóa HARVEST trên thửa đang cách ly PHI (PLOT-TT-XV001-01) trên cả UI lẫn Backend
      const qPlotBtn = page.getByRole('button', { name: /PLOT-TT-XV001-01/i }).first();
      await expect(qPlotBtn).toBeVisible();
      await qPlotBtn.click();
      await page.getByRole('radio', { name: /Thu hoạch/i }).click();
      await expect(page.getByText('🔒 Đang cách ly thuốc').first()).toBeVisible();
      await expect(page.getByText(/KHÓA THU HOẠCH DO ĐANG CÁCH LY THUỐC/i)).toBeVisible();
      await page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
      await expect(page.locator('[role="alert"]')).toContainText(/Chưa được phép thu hoạch trước ngày an toàn/i);

      // Probe API HARVEST khi đang cách ly PHI -> 422 ERR_HARVEST_PHI_VIOLATION
      const todayIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
      const plotsRes = await request.get(`${E2E_API_BASE}/farm-plots?per_page=100`, { headers: farmerHeaders });
      const qPlot = ((await plotsRes.json()).data || []).find((p: any) => p.plot_code === 'PLOT-TT-XV001-01');
      if (qPlot?.id) {
        const harvestLogAttempt = await request.post(`${E2E_API_BASE}/farming-logs`, {
          headers: farmerHeaders,
          data: {
            crop_season_id: mainActiveSeasonId,
            plot_id: qPlot.id,
            activity_type: 'HARVEST',
            activity_date: todayIso,
            description: `E2E-C5 Blocked HARVEST ${uid}`,
          },
        });
        expect(harvestLogAttempt.status()).toBe(422);
        expect((await harvestLogAttempt.json())?.error?.code).toBe('ERR_HARVEST_PHI_VIOLATION');
      }

      // 2. Chọn thửa PLOT-TT-XV003-01 -> Test Kho HTX + Khóa trường an toàn + Máy tính theo bình + Giới hạn tối đa 4 thành phần
      await page.getByRole('button', { name: /PLOT-TT-XV003-01/i }).first().click();
      const seasonSel = page.locator('main select').first();
      if ((await seasonSel.count()) > 0) {
        await seasonSel.selectOption(mainActiveSeasonId).catch(() => {});
      }
      await page.getByRole('radio', { name: /Phun thuốc sâu bệnh/i }).click();

      const firstCard = page.locator('.p-3\\.5.rounded-xl.bg-white').first();
      const matDropdown = firstCard.locator('select').first();
      const selectableOptVal = await matDropdown.evaluate((sel: HTMLSelectElement) => {
        const opt = Array.from(sel.options).find((o) => o.value && !o.disabled);
        return opt?.value || '';
      });
      if (selectableOptVal) {
        await matDropdown.selectOption(selectableOptVal);
        await expect(firstCard.getByText('Tự điền theo Kho HTX')).toBeVisible();
        await expect(firstCard.getByText(/Gợi ý cách ly từ Kho HTX|Chế phẩm sinh học \/ không cần cách ly/i)).toBeVisible();
        await expect(firstCard.locator('input[type="number"]').first()).toHaveAttribute('readonly', '');
      }

      // Tính theo bình: 25 x 4 = 100
      await firstCard.getByRole('button', { name: /Tính theo số bình/i }).click();
      await firstCard.locator('input[placeholder="VD: 25"]').fill('25');
      await firstCard.locator('input[placeholder="VD: 4"]').fill('4');
      const totalQtyInput = firstCard.locator('div:has(> label:has-text("Tổng lượng thuốc đã dùng")) input[type="number"]');
      await expect(totalQtyInput).toHaveValue('100');

      // Thêm tối đa 4 thành phần -> khi đủ 4 nút thêm sẽ ẩn gọn
      await page.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i }).click();
      await page.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i }).click();
      await page.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i }).click();
      await expect(page.getByText('Thuốc #4')).toBeVisible();
      await expect(page.getByRole('button', { name: /Pha thêm thuốc khác vào chung bình/i })).toBeHidden();

      // Xóa bớt về 2 thành phần để gửi thật sự cố Mức ĐỎ (Copper Hydroxide + Trichoderma)
      await page.getByRole('button', { name: 'Xóa thuốc thứ 4' }).click();
      await page.getByRole('button', { name: 'Xóa thuốc thứ 3' }).click();
      await expect(page.getByText('Thuốc #3')).toBeHidden();

      // Chuyển sang Tự mua ngoài tiệm (Nhập tay) cho thuốc #1 & #2 với xung đột Mức ĐỎ
      const c5ExternalBtns = page.getByRole('button', { name: /Tự mua ngoài tiệm \(Nhập tay\)/i });
      await c5ExternalBtns.nth(0).click();
      await c5ExternalBtns.nth(1).click();
      await page.locator('input[placeholder*="VD: Radiant 60SC"]').nth(0).fill(`Norshield Red ${uid}`);
      await page.locator('input[placeholder*="VD: Radiant 60SC"]').nth(1).fill(`Tricho Red ${uid}`);
      await page.locator('input[placeholder*="VD: Abamectin"]').nth(0).fill('Copper Hydroxide');
      await page.locator('input[placeholder*="VD: Abamectin"]').nth(1).fill('Trichoderma');
      await expect(page.getByText(/ĐÈN ĐỎ NGUY HIỂM: KHÔNG ĐƯỢC PHA CHUNG BÌNH/i)).toBeVisible({ timeout: 10000 });

      await page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
      const redDesc = `E2E-C5-RED Sự cố pha chung thực địa ${uid}`;
      await page.locator('input[placeholder*="Phun sáng sớm"]').fill(redDesc);
      await page.locator('input[type="file"]').first().setInputFiles({
        name: `c5_red_${uid}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Number(uid) + 404),
      });

      await page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
      await expect(page.getByText(/Cảnh báo Tương kỵ Nghiêm trọng \(Mức ĐỎ\)/i)).toBeVisible({ timeout: 8000 });
      await page.getByRole('button', { name: /Đã lỡ pha & phun mất rồi/i }).click();

      // Kiểm tra bắt buộc giải trình tối thiểu 10 ký tự
      const incidentNote = page.locator('textarea[placeholder*="lỡ pha chung bình 200L"]');
      await incidentNote.fill('ngắn');
      await page.getByRole('button', { name: /Xác nhận Đã Phun & Mở Test KCS/i }).click();
      await expect(page.getByText(/tối thiểu 10 ký tự/i)).toBeVisible();

      // Nhập giải trình hợp lệ -> Gửi thật sự cố ĐỎ & kiểm tra response server
      await incidentNote.fill(`E2E-C5-RED Lỡ pha Copper Hydroxide với Trichoderma lúc sáng ${uid}`);
      const redSubmitPromise = page.waitForResponse(
        (r) => r.url().endsWith('/api/v1/farming-logs') && r.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Xác nhận Đã Phun & Mở Test KCS/i }).click();
      const redRes = await redSubmitPromise;
      expect(redRes.status()).toBe(201);
      const redJson = (await redRes.json()).data;
      expect(redJson.ics_risk_tier).toBe('RED');
      expect(redJson.compatibility_status).toBe('CRITICAL_CONFLICT');
      expect(redJson.requires_kcs_lab).toBe(true);
      await expect(page.getByText(redDesc)).toBeVisible({ timeout: 10000 });

      // 3. Test thêm hoạt động khác: Làm đất & Giá thể (LAND_PREPARATION)
      await page.getByRole('radio', { name: /Làm đất & Giá thể/i }).click();
      await page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
      const landDesc = `E2E-C5-LAND Làm đất xử lý giá thể ${uid}`;
      await page.locator('input[placeholder*="Xới đất lên luống"]').fill(landDesc);
      await page.locator('input[type="file"]').first().setInputFiles({
        name: `c5_land_${uid}.png`,
        mimeType: 'image/png',
        buffer: makeUniquePngBuffer(Number(uid) + 505),
      });
      await page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
      const landRespPromise = page.waitForResponse(
        (r) => r.url().endsWith('/api/v1/farming-logs') && r.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i }).click();
      expect((await landRespPromise).status()).toBe(201);
      await expect(page.getByText(landDesc)).toBeVisible({ timeout: 10000 });

      // 4. Test Offline IndexedDB -> Online -> Đồng bộ /batch-sync
      const offlineDesc = `E2E-C5-OFFLINE Ghi nhận lúc mất sóng ${uid}`;
      try {
        await page.getByRole('radio', { name: /Chăm sóc & Tỉa cành/i }).click();
        await page.getByRole('button', { name: /Dùng GPS thửa/i }).click();
        await page.locator('input[placeholder*="Tỉa nhánh phụ"]').fill(offlineDesc);
        await page.locator('input[type="file"]').first().setInputFiles({
          name: `c5_offline_${uid}.png`,
          mimeType: 'image/png',
          buffer: makeUniquePngBuffer(Number(uid) + 606),
        });

        await page.context().setOffline(true);
        await page.evaluate(() => window.dispatchEvent(new Event('offline')));

        await page.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }).click();
        await page.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i }).click();

        await expect(page.getByText(/Hàng đợi nhật ký ngoại tuyến \(1 bản ghi\)/i)).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('Mất sóng ruộng')).toBeVisible();

        await page.context().setOffline(false);
        await page.evaluate(() => window.dispatchEvent(new Event('online')));

        const syncRespPromise = page.waitForResponse(
          (r) => r.url().includes('/farming-logs/batch-sync') && r.request().method() === 'POST'
        );
        await page.getByRole('button', { name: /Đồng bộ ngay \(1\)/i }).click();
        const syncRes = await syncRespPromise;
        expect(syncRes.ok()).toBeTruthy();
        await expect(page.getByText(/Hàng đợi nhật ký ngoại tuyến/i)).toBeHidden({ timeout: 10000 });
        await expect(page.getByText(offlineDesc)).toBeVisible({ timeout: 10000 });
      } finally {
        await page.context().setOffline(false);
      }

      // 5. Góc nhìn Quản lý/Kỹ sư trên /agriculture/field-entry: Tìm mã thửa & Lọc xã viên
      const mgrCtx = await page.context().browser()!.newContext({ viewport: { width: 1280, height: 800 } });
      const mgrPage = await mgrCtx.newPage();
      try {
        await setBrowserSession(mgrPage, request, 'canbo_nongnghiep01');
        await mgrPage.goto('/agriculture/field-entry');
        await expect(mgrPage.getByRole('button', { name: /Sang Bàn Hậu Kiểm HTX/i })).toBeVisible({ timeout: 15000 });

        const searchPlotInput = mgrPage.locator('input[placeholder="Tìm mã thửa..."]');
        if ((await searchPlotInput.count()) > 0) {
          await searchPlotInput.fill('XV003');
          await expect(mgrPage.getByRole('button', { name: /PLOT-TT-XV003-01/i })).toBeVisible();
          await searchPlotInput.fill('');
        }
        const memberFilterLabel = mgrPage.getByText('Lọc xã viên:');
        if ((await memberFilterLabel.count()) > 0) {
          const memberSelect = mgrPage.locator('section').filter({ has: memberFilterLabel }).locator('select').first();
          const secondOption = await memberSelect.locator('option').nth(1).getAttribute('value');
          if (secondOption) {
            await memberSelect.selectOption(secondOption);
            await memberSelect.selectOption('ALL');
          }
        }
      } finally {
        await mgrCtx.close();
      }
    });

    test('C6: Hậu kiểm ICS mở rộng — Bấm Chuẩn hóa Từ điển HTX từ Split-View, Full Filters + Lightbox, Sửa/Giải trình, Đính chính & Thu hồi', async ({
      browser,
      request,
    }) => {
      test.setTimeout(120000);
      const uid = Date.now().toString().slice(-6);
      const promoteDrug = `E2E_PromoteDrug_${uid} 25SC`;
      const amendDesc = `E2E-C6-AMEND Chăm sóc kiểm tra đính chính ${uid}`;
      const unverifyDesc = `E2E-C6-UNVERIFY Chăm sóc kiểm tra thu hồi ${uid}`;

      const farmerAuth = await getE2EAuth(request, 'xavien01', 'password123');
      const officerAuth = await getE2EAuth(request, 'canbo_nongnghiep01', 'password123');
      const farmerHeaders = { Authorization: `Bearer ${farmerAuth.token}` };
      const officerHeaders = { Authorization: `Bearer ${officerAuth.token}` };

      const plotsRes = await request.get(`${E2E_API_BASE}/farm-plots?per_page=100`, { headers: officerHeaders });
      const allPlots = (await plotsRes.json()).data || [];
      const plotXv11 = allPlots.find((p: any) => p.plot_code === 'PLOT-TT-XV011-01');
      const plotXv17 = allPlots.find((p: any) => p.plot_code === 'PLOT-TT-XV017-01') || plotXv11;
      expect(plotXv11?.id).toBeTruthy();

      const getPlotCenter = (plot: any) => {
        const coords = plot?.geometry_geojson?.coordinates || plot?.geometry_geojson?.geometry?.coordinates;
        if (Array.isArray(coords)) {
          const ring = Array.isArray(coords[0]) && Array.isArray(coords[0][0]) ? coords[0] : coords;
          if (Array.isArray(ring) && ring.length > 0) {
            let sLat = 0;
            let sLng = 0;
            let cnt = 0;
            for (const pt of ring) {
              if (Array.isArray(pt) && pt.length >= 2) {
                sLng += Number(pt[0]);
                sLat += Number(pt[1]);
                cnt += 1;
              }
            }
            if (cnt > 0) return { lat: sLat / cnt, lng: sLng / cnt };
          }
        }
        if (typeof plot?.gps_coordinates === 'string') {
          const parts = plot.gps_coordinates.split(',').map((v: string) => parseFloat(v.trim()));
          if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
            return { lat: parts[0], lng: parts[1] };
          }
        }
        return { lat: 11.9502, lng: 108.4697 };
      };

      const gps11 = getPlotCenter(plotXv11);
      const gps17 = getPlotCenter(plotXv17);

      const todayIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
      const toDataUrl = (seed: number) => `data:image/png;base64,${makeUniquePngBuffer(seed).toString('base64')}`;

      // Setup 1 YELLOW unknown-drug log + 2 clean logs (for Amendment & Unverify)
      const yellowPromoteRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers: farmerHeaders,
        data: {
          crop_season_id: mainActiveSeasonId,
          plot_id: plotXv11.id,
          activity_type: 'SPRAYING',
          activity_date: todayIso,
          description: `E2E-C6-PROMOTE Phun thuốc ngoài DM ${uid}`,
          gps_latitude: gps11.lat,
          gps_longitude: gps11.lng,
          attachment_reference: [toDataUrl(Number(uid) + 701)],
          items: [
            {
              material_name: promoteDrug,
              active_ingredient: `E2EActivePromote_${uid}`,
              quantity_applied: 80,
              unit: 'ml',
              phi_days: 3,
              is_external_purchase: true,
            },
          ],
        },
      });
      expect(yellowPromoteRes.status()).toBe(201);
      expect((await yellowPromoteRes.json()).data.ics_risk_tier).toBe('YELLOW');

      const amendSeedRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers: farmerHeaders,
        data: {
          crop_season_id: mainActiveSeasonId,
          plot_id: plotXv17.id,
          activity_type: 'CARE',
          activity_date: todayIso,
          description: amendDesc,
          gps_latitude: gps17.lat,
          gps_longitude: gps17.lng,
          attachment_reference: [toDataUrl(Number(uid) + 702)],
        },
      });
      expect(amendSeedRes.status()).toBe(201);

      const unverifySeedRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers: farmerHeaders,
        data: {
          crop_season_id: mainActiveSeasonId,
          plot_id: plotXv17.id,
          activity_type: 'CARE',
          activity_date: todayIso,
          description: unverifyDesc,
          gps_latitude: gps17.lat,
          gps_longitude: gps17.lng,
          attachment_reference: [toDataUrl(Number(uid) + 703)],
        },
      });
      expect(unverifySeedRes.status()).toBe(201);

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      page.on('response', (res) => {
        if (res.status() >= 500) {
          server500s.push(`${res.status()} ${res.request().method()} ${res.url()}`);
        }
      });

      try {
        await setBrowserSession(page, request, 'canbo_nongnghiep01');
        await page.goto('/agriculture/logs');
        await expect(page.locator('main select').first()).toHaveValue(mainActiveSeasonId, { timeout: 15000 });

        // 1. Split-View: bấm thực thi nút "Chuẩn hóa vào Từ điển HTX"
        await page.getByRole('button', { name: /Mở Soát Nhanh 2 Cột/i }).click();
        const yellowBtns = page.locator('button', { hasText: 'YELLOW' }).filter({ hasText: /Phun thuốc sâu bệnh|Thuốc BVTV/i });
        const yCount = await yellowBtns.count();
        let foundPromote = false;
        for (let i = 0; i < yCount; i += 1) {
          await yellowBtns.nth(i).click();
          await page.waitForTimeout(300);
          if ((await page.getByText(promoteDrug).count()) > 0) {
            foundPromote = true;
            break;
          }
        }
        expect(foundPromote).toBeTruthy();

        const promotePhiInput = page.locator('div:has(> label:has-text("PHI chuẩn (ngày):")) input[type="number"]');
        await promotePhiInput.fill('5');
        const promoteRespPromise = page.waitForResponse(
          (r) => r.url().includes('/agrochemical-catalog/ingredients/promote') && r.request().method() === 'POST'
        );
        await page.getByRole('button', { name: /Chuẩn hóa vào Từ điển HTX/i }).click();
        expect((await promoteRespPromise).ok()).toBeTruthy();
        await expect(page.getByText(new RegExp(`Đã chuẩn hóa "${promoteDrug}" vào Từ điển HTX`, 'i'))).toBeVisible({
          timeout: 8000,
        });

        // 2. Chuyển sang Chế độ Bảng -> Test full bộ lọc + Xóa lọc + Lightbox phóng to ảnh
        await page.getByRole('button', { name: 'Xem dạng Bảng' }).click();
        await expect(page.locator('table')).toBeVisible({ timeout: 10000 });

        const searchInput = page.locator('input[placeholder*="Tìm theo mã thửa"]');
        await searchInput.fill(amendDesc);
        await expect(page.locator('tbody tr', { hasText: amendDesc })).toBeVisible();

        // Click thumbnail ảnh trong bảng để kiểm tra Lightbox phóng to
        await page.locator('tbody tr', { hasText: amendDesc }).first().locator('button[title="Bấm để xem ảnh phóng to"]').click();
        await expect(page.locator('img[alt="Minh chứng chi tiết"]')).toBeVisible({ timeout: 5000 });
        await page.locator('.fixed button:has(svg.lucide-x)').first().click();

        await page.getByRole('button', { name: 'Xóa lọc' }).click();

        // Filter theo bất thường BACKDATED & GPS_UNVERIFIED
        await page.getByLabel('Lọc theo trạng thái ICS').selectOption('ALL');
        await page.getByLabel('Lọc theo cảnh báo bất thường').selectOption('BACKDATED');
        await expect(page.getByText(/Lùi >48h/).first()).toBeVisible();
        await page.getByLabel('Lọc theo cảnh báo bất thường').selectOption('GPS_UNVERIFIED');
        await page.getByLabel('Lọc theo thửa đất').selectOption(plotXv11.id);
        await page.getByLabel('Từ ngày').fill(todayIso);
        await page.getByLabel('Đến ngày').fill(todayIso);
        await page.getByRole('button', { name: 'Xóa lọc' }).click();

        // 3. Duyệt AMEND row -> Mở Xem chi tiết -> Lập Đính chính Bất biến (LogAmendmentModal) -> Xem lại trong DetailModal
        await searchInput.fill(amendDesc);
        const amendRow = page.locator('tbody tr', { hasText: amendDesc }).first();
        await expect(amendRow).toBeVisible();
        await amendRow.locator('button[title*="Duyệt hợp chuẩn"]').click();
        await expect(amendRow.getByText('Đã thẩm định')).toBeVisible({ timeout: 10000 });

        await amendRow.locator('button[title="Xem chi tiết"]').click();
        await page.getByRole('button', { name: /Đính chính bất biến \(Amendment\)/i }).click();
        await page.locator('input[placeholder="VD: Mancozeb"]').fill('Azoxystrobin');
        await page.locator('input[placeholder="VD: 14"]').fill('7');
        await page.locator('textarea[placeholder*="Kiểm tra bao bì"]').fill(`E2E-C6 Đính chính bổ sung kiểm định ${uid}`);
        const amendRespPromise = page.waitForResponse(
          (r) => r.url().includes('/amendments') && r.request().method() === 'POST'
        );
        await page.getByRole('button', { name: /Ký Ghi Bút Toán Đính Chính/i }).click();
        expect((await amendRespPromise).ok()).toBeTruthy();

        await amendRow.locator('button[title="Xem chi tiết"]').click();
        await expect(page.getByText(/Bút toán đính chính bổ sung bất biến \(1\)/i)).toBeVisible({ timeout: 10000 });
        await page.getByRole('button', { name: 'Đóng' }).last().click();

        // 4. Duyệt UNVERIFY row -> Thu hồi thẩm định có lý do -> Nút Chỉnh sửa mở khóa lại
        await searchInput.fill(unverifyDesc);
        const unvRow = page.locator('tbody tr', { hasText: unverifyDesc }).first();
        await expect(unvRow).toBeVisible();
        await unvRow.locator('button[title*="Duyệt hợp chuẩn"]').click();
        await expect(unvRow.getByText('Đã thẩm định')).toBeVisible({ timeout: 10000 });

        await unvRow.locator('button[title*="Thu hồi thẩm định"]').click();
        await page.locator('textarea[placeholder*="Cần cập nhật lại"]').fill(`E2E-C6 Thu hồi để mở khóa ${uid}`);
        await page.getByRole('button', { name: 'Xác nhận thu hồi' }).click();
        await expect(unvRow.locator('button[title="Chỉnh sửa"]')).toBeVisible({ timeout: 10000 });
      } finally {
        await ctx.close();
      }
    });
  }
);

