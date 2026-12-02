import { test, expect, APIRequestContext, Page } from '@playwright/test';

const API_BASE = process.env.PLAYWRIGHT_API_URL || 'http://localhost:8000/api/v1';

let cachedAuth: { token: string; user: any } | null = null;

async function getAuth(request: APIRequestContext, username = 'admin_htx', password = 'password123') {
  if (cachedAuth) return cachedAuth;
  const res = await request.post(`${API_BASE}/auth/login`, {
    data: { username, password },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const token = body?.data?.token || body?.token;
  const user = body?.data?.user || body?.user;
  expect(token).toBeTruthy();
  cachedAuth = { token, user };
  return cachedAuth;
}

async function injectAuthSession(page: Page, auth: { token: string; user: any }) {
  await page.goto('/login');
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem('htx_ocop_token', token);
      if (user) {
        localStorage.setItem('htx_ocop_user', JSON.stringify(user));
      }
    },
    auth
  );
}

test.describe.configure({ mode: 'serial' });

test.describe('Hậu kiểm Nhật ký Canh tác (ICS) & Giám sát Cách ly PHI', () => {
  test('1. Giao diện Hậu kiểm ICS, Bộ lọc nâng cao & Tab Giám sát PHI', async ({ page, request }) => {
    const auth = await getAuth(request);
    await injectAuthSession(page, auth);
    await page.goto('/agriculture/logs');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // Kiểm tra header & các tab chuẩn VietGAP
    await expect(page.locator('h1')).toContainText('Sổ Nhật Ký Mùa Vụ Số');
    const allLogsTab = page.locator('button:has-text("Tất Cả Nhật Ký")');
    const phiTab = page.locator('button:has-text("Bàn Giám Sát PHI")');
    await expect(allLogsTab).toBeVisible();
    await expect(phiTab).toBeVisible();

    // Chuyển sang tab Tất Cả Nhật Ký
    await allLogsTab.click();
    await page.waitForTimeout(600);

    // Kiểm tra các bộ lọc nâng cao ICS
    const icsStatusSelect = page.locator('select[aria-label="Lọc theo trạng thái ICS"]');
    const anomalySelect = page.locator('select[aria-label="Lọc theo cảnh báo bất thường"]');
    const plotSelect = page.locator('select[aria-label="Lọc theo thửa đất"]');
    const dateFromInput = page.locator('input[aria-label="Từ ngày"]');
    const dateToInput = page.locator('input[aria-label="Đến ngày"]');

    await expect(icsStatusSelect).toBeVisible();
    await expect(anomalySelect).toBeVisible();
    await expect(plotSelect).toBeVisible();
    await expect(dateFromInput).toBeVisible();
    await expect(dateToInput).toBeVisible();

    // Thử lọc theo từng trạng thái ICS và xóa lọc
    await icsStatusSelect.selectOption('VERIFIED');
    await page.waitForTimeout(300);
    const clearFilterBtn = page.locator('button:has-text("Xóa lọc")');
    await expect(clearFilterBtn).toBeVisible();
    await clearFilterBtn.click();
    await expect(icsStatusSelect).toHaveValue('ALL');

    // Chuyển sang tab Bàn Giám Sát PHI
    await phiTab.click();
    await page.waitForTimeout(600);
    await expect(page.getByText('Đang trong thời gian cách ly (PHI)', { exact: true })).toBeVisible();
    await expect(page.getByText('Đã hết hạn cách ly — An toàn', { exact: true })).toBeVisible();

    // Chuyển đổi chế độ Timeline <-> Bảng chi tiết
    const tableViewBtn = page.locator('button:has-text("Bảng chi tiết")');
    const timelineBtn = page.locator('button:has-text("Tiến trình Timeline")');
    await tableViewBtn.click();
    await page.waitForTimeout(300);
    await timelineBtn.click();
    await page.waitForTimeout(300);
  });

function extractList(body: any): any[] {
  if (Array.isArray(body?.data?.data)) return body.data.data;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body)) return body;
  return [];
}

  test('2. Luồng Hậu kiểm ICS đầy đủ: Chờ duyệt -> Từ chối -> Thẩm định (SHA-256) -> Thu hồi thẩm định -> Dọn dẹp', async ({ page, request }) => {
    const auth = await getAuth(request);
    const headers = { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' };

    const seasonsRes = await request.get(`${API_BASE}/crop-seasons`, { headers });
    expect(seasonsRes.ok()).toBeTruthy();
    const seasons = extractList(await seasonsRes.json());
    expect(seasons.length).toBeGreaterThan(0);

    const plotsRes = await request.get(`${API_BASE}/farm-plots`, { headers });
    expect(plotsRes.ok()).toBeTruthy();
    const plots = extractList(await plotsRes.json());
    expect(plots.length).toBeGreaterThan(0);

    const materialsRes = await request.get(`${API_BASE}/materials`, { headers });
    const materialsBody = materialsRes.ok() ? await materialsRes.json() : {};
    const materials = materialsBody?.data?.data || materialsBody?.data || [];
    const targetMaterialId = materials[0]?.id || undefined;

    const activeSeason =
      seasons.find(
        (s: any) =>
          s.status !== 'COMPLETED' &&
          s.status !== 'CANCELLED' &&
          s.logbook_status !== 'FROZEN_ARCHIVED' &&
          plots.some((p: any) => p.production_unit_id === s.production_unit_id)
      ) || seasons[0];
    const targetPlot = plots.find((p: any) => p.production_unit_id === activeSeason.production_unit_id) || plots[0];

    // Tạo 1 bản ghi nhật ký phun thuốc có PHI = 7 ngày hôm nay KHÔNG gắn material_id (kiểm chứng fix lỗi 500 phi_calculations.material_id nullable)
    const todayStr = new Date().toISOString().slice(0, 10);
    const uniqueTag = `E2E_ICS_PHI_${Date.now()}`;
    const createRes = await request.post(`${API_BASE}/farming-logs`, {
      headers,
      data: {
        crop_season_id: activeSeason.id,
        plot_id: targetPlot.id,
        activity_type: 'SPRAYING',
        activity_date: todayStr,
        description: `Kiểm thử hậu kiểm ${uniqueTag}`,
        active_ingredient: `Matrine ${uniqueTag}`,
        phi_days: 7,
        quantity_applied: 1.5,
        unit: 'Lít',
        gps_latitude: 11.9501,
        gps_longitude: 108.4712,
        attachment_reference: ['/images/logs/e2e-spray-test.jpg'],
        items: [
          {
            material_name: uniqueTag,
            item_type: 'PESTICIDE',
            active_ingredient: `Matrine ${uniqueTag}`,
            quantity_applied: 1.5,
            unit: 'Lít',
            phi_days: 7,
          },
        ],
      },
    });
    expect(createRes.status()).toBe(201);
    const createdLog = (await createRes.json())?.data;
    expect(createdLog?.id).toBeTruthy();
    const logId = createdLog.id;

    try {
      await injectAuthSession(page, auth);
      await page.goto(`/agriculture/logs?season_id=${activeSeason.id}`);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);

      // Chuyển sang tab Tất Cả Nhật Ký & lọc theo ngày hôm nay + thửa đất
      await page.locator('button:has-text("Tất Cả Nhật Ký")').click();
      await page.waitForTimeout(500);
      await page.locator('select[aria-label="Lọc theo thửa đất"]').selectOption(targetPlot.id);
      await page.locator('input[aria-label="Từ ngày"]').fill(todayStr);
      await page.locator('input[aria-label="Đến ngày"]').fill(todayStr);
      await page.waitForTimeout(400);

      const targetRow = page.locator('tbody tr', { hasText: uniqueTag });
      await expect(targetRow).toBeVisible({ timeout: 10000 });
      await expect(targetRow).toContainText('Chờ duyệt ICS');

      // Bước A: Từ chối thẩm định (Reject)
      const rejectBtn = targetRow.locator('button[title*="Từ chối thẩm định"]');
      await expect(rejectBtn).toBeVisible();
      await rejectBtn.click();

      await expect(page.locator('text=Từ Chối Nhật Ký & Yêu Cầu Giải Trình')).toBeVisible();
      const confirmRejectBtn = page.locator('button:has-text("Xác nhận từ chối")');
      await expect(confirmRejectBtn).toBeDisabled();

      await page.locator('textarea[placeholder*="Ghi lùi ngày"]').fill('Thiếu ảnh chụp nhãn thuốc E2E');
      await expect(confirmRejectBtn).toBeEnabled();
      await confirmRejectBtn.click();

      await expect(targetRow).toContainText('Từ chối', { timeout: 10000 });
      await expect(targetRow).toContainText('Thiếu ảnh chụp nhãn thuốc E2E');

      // Kiểm tra bản ghi bị REJECTED phải bị loại khỏi Bàn Giám Sát PHI
      await page.locator('button:has-text("Bàn Giám Sát PHI")').click();
      await page.waitForTimeout(500);
      await page.locator('input[placeholder*="Tìm thửa đất, hoạt chất"]').fill(uniqueTag);
      await page.waitForTimeout(300);
      await expect(page.locator(`text=Matrine ${uniqueTag}`)).toHaveCount(0);

      // Quay lại Tất Cả Nhật Ký -> Bước B: Duyệt hợp chuẩn VietGAP (Verify + SHA-256)
      await page.locator('button:has-text("Tất Cả Nhật Ký")').click();
      await page.waitForTimeout(500);
      await expect(targetRow).toBeVisible();

      const verifyBtn = targetRow.locator('button[title*="Duyệt hợp chuẩn VietGAP"]');
      await expect(verifyBtn).toBeVisible();
      await verifyBtn.click();

      await expect(targetRow).toContainText('Đã thẩm định', { timeout: 10000 });
      await expect(targetRow).toContainText('🔒'); // SHA-256 hash badge

      // Khi đã thẩm định, nút Chỉnh sửa & Xóa phải ẩn (khóa chỉ đọc)
      await expect(targetRow.locator('button[title="Chỉnh sửa"]')).toHaveCount(0);
      await expect(targetRow.locator('button[title="Xóa"]')).toHaveCount(0);

      // Kiểm tra khôi phục PHI Guard sau khi verify lại bản ghi từng bị reject
      const harvestCheckRes = await request.post(`${API_BASE}/harvests`, {
        headers,
        data: {
          crop_season_id: activeSeason.id,
          plot_id: targetPlot.id,
          harvest_date: todayStr,
          quantity: 50,
          unit: 'Kg',
        },
      });
      expect(harvestCheckRes.ok()).toBeFalsy();

      // Reload trang để xác nhận dữ liệu bền vững trong DB
      await page.reload();
      await page.waitForLoadState('networkidle');
      await page.locator('button:has-text("Tất Cả Nhật Ký")').click();
      await page.locator('select[aria-label="Lọc theo thửa đất"]').selectOption(targetPlot.id);
      await page.locator('input[aria-label="Từ ngày"]').fill(todayStr);
      await page.locator('input[aria-label="Đến ngày"]').fill(todayStr);
      await page.waitForTimeout(400);
      await expect(targetRow).toContainText('Đã thẩm định');

      // Kiểm tra bản ghi đã duyệt có xuất hiện trên Bàn Giám Sát PHI & hiển thị tên người thực hiện (không phải UUID)
      await page.locator('button:has-text("Bàn Giám Sát PHI")').click();
      await page.waitForTimeout(500);
      await page.locator('input[placeholder*="Tìm thửa đất, hoạt chất"]').fill(uniqueTag);
      await page.waitForTimeout(400);
      await expect(page.locator(`text=Matrine ${uniqueTag}`).first()).toBeVisible();
      await expect(page.locator(`text=${auth.user.id}`)).toHaveCount(0);

      // Bước C: Thu hồi thẩm định (Unverify)
      await page.locator('button:has-text("Tất Cả Nhật Ký")').click();
      await page.waitForTimeout(500);
      const unverifyBtn = targetRow.locator('button[title*="Thu hồi thẩm định"]');
      await expect(unverifyBtn).toBeVisible();
      await unverifyBtn.click();

      await expect(page.locator('text=Xác Nhận Thu Hồi Thẩm Định Nhật Ký')).toBeVisible();
      const confirmUnverifyBtn = page.locator('button:has-text("Xác nhận thu hồi")');
      await expect(confirmUnverifyBtn).toBeDisabled();
      await page.locator('textarea[placeholder*="Cần cập nhật lại định lượng"]').fill('Mở khóa kiểm thử E2E');
      await confirmUnverifyBtn.click();

      await expect(targetRow).toContainText('Chờ duyệt ICS', { timeout: 10000 });
      await expect(targetRow.locator('button[title="Chỉnh sửa"]')).toBeVisible();
    } finally {
      await request.delete(`${API_BASE}/farming-logs/${logId}`, { headers }).catch(() => {});
    }
  });

  test('3. Chốt chặn PHI Guard (R-COP-001): Chặn thu hoạch khi thửa đất đang trong thời gian cách ly PHI', async ({ page, request }) => {
    const auth = await getAuth(request);
    const headers = { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' };

    const seasonsRes = await request.get(`${API_BASE}/crop-seasons`, { headers });
    const seasons = extractList(await seasonsRes.json());
    const plotsRes = await request.get(`${API_BASE}/farm-plots`, { headers });
    const plots = extractList(await plotsRes.json());
    const materialsRes = await request.get(`${API_BASE}/materials`, { headers });
    const targetMaterialId = (materialsRes.ok() ? extractList(await materialsRes.json()) : [])[0]?.id || undefined;

    const activeSeason =
      seasons.find(
        (s: any) =>
          s.status !== 'COMPLETED' &&
          s.status !== 'CANCELLED' &&
          s.logbook_status !== 'FROZEN_ARCHIVED' &&
          plots.some((p: any) => p.production_unit_id === s.production_unit_id)
      ) || seasons[0];
    const targetPlot = plots.find((p: any) => p.production_unit_id === activeSeason.production_unit_id) || plots[0];

    const todayStr = new Date().toISOString().slice(0, 10);
    const createRes = await request.post(`${API_BASE}/farming-logs`, {
      headers,
      data: {
        crop_season_id: activeSeason.id,
        plot_id: targetPlot.id,
        activity_type: 'SPRAYING',
        activity_date: todayStr,
        description: 'E2E PHI Guard Harvest Block Test',
        material_id: targetMaterialId,
        active_ingredient: 'Abamectin E2E',
        phi_days: 10,
        quantity_applied: 1.0,
        unit: 'Lít',
        gps_latitude: 11.9501,
        gps_longitude: 108.4712,
        attachment_reference: ['/images/logs/e2e-phi-guard.jpg'],
      },
    });
    expect(createRes.status()).toBe(201);
    const logId = (await createRes.json())?.data?.id;

    try {
      // Kiểm tra Backend API PHI Guard (R-COP-001) từ chối thu hoạch trong thời gian cách ly
      const harvestRes = await request.post(`${API_BASE}/harvests`, {
        headers,
        data: {
          crop_season_id: activeSeason.id,
          plot_id: targetPlot.id,
          harvest_date: todayStr,
          quantity: 100,
          unit: 'Kg',
          grade_a_kg: 85,
          grade_b_kg: 15,
          reject_kg: 0,
        },
      });
      expect(harvestRes.ok()).toBeFalsy();
      const harvestErr = await harvestRes.json();
      const errCode = harvestErr?.error?.code || harvestErr?.error_code || harvestErr?.code || '';
      const errMsg = JSON.stringify(harvestErr);
      expect(errCode === 'ERR_HARVEST_PHI_VIOLATION' || errMsg.includes('PHI') || errMsg.includes('cách ly')).toBeTruthy();

      // Kiểm tra trang Thu hoạch hiển thị bình thường
      await injectAuthSession(page, auth);
      await page.goto('/agriculture/harvests');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
      await expect(page.locator('h1, h2').first()).toBeVisible();
    } finally {
      if (logId) {
        await request.delete(`${API_BASE}/farming-logs/${logId}`, { headers }).catch(() => {});
      }
    }
  });

  test('4. Kiểm tra Nhật ký có cờ bất thường (Ghi trễ > 48h) được gắn nhãn cảnh báo ICS', async ({ page, request }) => {
    const auth = await getAuth(request);
    const headers = { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' };

    const seasonsRes = await request.get(`${API_BASE}/crop-seasons`, { headers });
    const seasons = extractList(await seasonsRes.json());
    const plotsRes = await request.get(`${API_BASE}/farm-plots`, { headers });
    const plots = extractList(await plotsRes.json());

    const activeSeason =
      seasons.find(
        (s: any) =>
          s.status !== 'COMPLETED' &&
          s.status !== 'CANCELLED' &&
          s.logbook_status !== 'FROZEN_ARCHIVED' &&
          plots.some((p: any) => p.production_unit_id === s.production_unit_id)
      ) || seasons[0];
    const targetPlot = plots.find((p: any) => p.production_unit_id === activeSeason.production_unit_id) || plots[0];

    // Tạo nhật ký lùi ngày 5 ngày (> 48h)
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const uniqueTag = `E2E_BACKDATED_${Date.now()}`;
    const createRes = await request.post(`${API_BASE}/farming-logs`, {
      headers,
      data: {
        crop_season_id: activeSeason.id,
        plot_id: targetPlot.id,
        activity_type: 'CARE',
        activity_date: fiveDaysAgo,
        description: uniqueTag,
      },
    });
    expect(createRes.status()).toBe(201);
    const createdLog = (await createRes.json())?.data;
    const logId = createdLog?.id;
    expect(createdLog?.is_backdated).toBe(true);

    try {
      await injectAuthSession(page, auth);
      await page.goto(`/agriculture/logs?season_id=${activeSeason.id}`);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);

      // Chuyển sang tab Tất Cả Nhật Ký & lọc theo Ghi trễ > 48h + ngày thực hiện
      await page.locator('button:has-text("Tất Cả Nhật Ký")').click();
      await page.waitForTimeout(400);
      await page.locator('select[aria-label="Lọc theo cảnh báo bất thường"]').selectOption('BACKDATED');
      await page.locator('select[aria-label="Lọc theo thửa đất"]').selectOption(targetPlot.id);
      await page.locator('input[aria-label="Từ ngày"]').fill(fiveDaysAgo);
      await page.locator('input[aria-label="Đến ngày"]').fill(fiveDaysAgo);
      await page.waitForTimeout(500);

      const targetRow = page.locator('tbody tr', { hasText: fiveDaysAgo }).first();
      await expect(targetRow).toBeVisible();
      await expect(targetRow).toContainText('Lùi >48h');
    } finally {
      if (logId) {
        await request.delete(`${API_BASE}/farming-logs/${logId}`, { headers }).catch(() => {});
      }
    }
  });
});
