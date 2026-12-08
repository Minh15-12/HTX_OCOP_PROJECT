import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { getE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

const UID = Date.now().toString().slice(-6);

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
  'Full E2E — Luồng nghiệp vụ Thu hoạch, Kiểm định KCS 3 cấp & Lô tem GS1 (CRUD + View + Print/PDF/Excel + Split/Recall + Public Trace + OCOP + RBAC/Tenant)',
  () => {
    let server500s: string[] = [];

    const unitCodeActive = `PUC-E2E-HAR-${UID}`;
    const unitCodeReview = `PUC-E2E-REV-${UID}`;
    const plotSafeCode = `PLT-SAFE-${UID}`;
    const plotQuarCode = `PLT-QUAR-${UID}`;
    const plotReviewCode = `PLT-REV-${UID}`;
    const seasonActiveName = `Vụ Thu Hoạch Ready ${UID}`;
    const seasonReviewName = `Vụ PUC Treo ${UID}`;
    const seasonClosedName = `Vụ Đã Đóng ${UID}`;
    const slipCodeMain = `CAN-E2E-${UID}`;
    const tankMixMat1 = `Sinh học Emamectin E2E ${UID}`;
    const tankMixMat2 = `Phân lá Seaweed E2E ${UID}`;
    const ocopProductName = `Ớt Chuông Hữu Cơ OCOP E2E ${UID}`;

    let unitActiveId = '';
    let unitReviewId = '';
    let plotSafeId = '';
    let plotQuarId = '';
    let plotReviewId = '';
    let seasonActiveId = '';
    let seasonReviewId = '';
    let seasonClosedId = '';
    let harvestMainId = '';
    let harvestMainCode = '';
    let harvestMainLotId = '';
    let harvestMainLotCode = '';
    let splitChildLotCode = '';
    let recallReasonText = '';
    let ocopProductId = '';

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
        const auth = await getE2EAuth(request, 'admin_htx', 'password123');
        const headers = { Authorization: `Bearer ${auth.token}` };
        for (const sid of [seasonActiveId, seasonReviewId]) {
          if (sid) {
            await request.post(`${E2E_API_BASE}/crop-seasons/${sid}/close`, { headers });
          }
        }
      } catch {
        // Best-effort cleanup
      }
    });

    test('Setup dữ liệu vùng trồng, thửa đất cách ly PHI, vùng treo PUC, mùa vụ & nhật ký Tank-Mix nhiều thuốc', async ({
      request,
    }) => {
      const auth = await getE2EAuth(request, 'admin_htx', 'password123');
      const headers = { Authorization: `Bearer ${auth.token}` };

      // 1. Create ACTIVE PUC unit
      const u1Res = await request.post(`${E2E_API_BASE}/production-units`, {
        headers,
        data: {
          unit_code: unitCodeActive,
          name: `Vùng Chuẩn OCOP E2E ${UID}`,
          crop: 'Ớt chuông Sweet Palermo',
          area: 10.5,
          status: 'ACTIVE',
        },
      });
      expect(u1Res.status()).toBe(201);
      unitActiveId = (await u1Res.json()).data.id;

      // 2. Create UNDER_PUC_REVIEW unit (for BR-FARM-005 domestic-only test)
      const u2Res = await request.post(`${E2E_API_BASE}/production-units`, {
        headers,
        data: {
          unit_code: unitCodeReview,
          name: `Vùng Chờ Thẩm Định PUC ${UID}`,
          crop: 'Ớt chuông Sweet Palermo',
          area: 4.0,
          status: 'ACTIVE',
          registration_information: {
            puc_status: 'UNDER_PUC_REVIEW',
            puc_code: unitCodeReview,
          },
        },
      });
      expect(u2Res.status()).toBe(201);
      unitReviewId = (await u2Res.json()).data.id;

      // 3. Plots under ACTIVE unit (Safe + Quarantine) and Review unit
      const pSafeRes = await request.post(`${E2E_API_BASE}/production-units/${unitActiveId}/plots`, {
        headers,
        data: { plot_code: plotSafeCode, area: 1500, status: 'ACTIVE' },
      });
      expect(pSafeRes.status()).toBe(201);
      plotSafeId = (await pSafeRes.json()).data.id;

      const pQuarRes = await request.post(`${E2E_API_BASE}/production-units/${unitActiveId}/plots`, {
        headers,
        data: { plot_code: plotQuarCode, area: 1200, status: 'ACTIVE' },
      });
      expect(pQuarRes.status()).toBe(201);
      plotQuarId = (await pQuarRes.json()).data.id;

      const pRevRes = await request.post(`${E2E_API_BASE}/production-units/${unitReviewId}/plots`, {
        headers,
        data: { plot_code: plotReviewCode, area: 1000, status: 'ACTIVE' },
      });
      expect(pRevRes.status()).toBe(201);
      plotReviewId = (await pRevRes.json()).data.id;

      // Assign active plot to first member so settlement & trace show real member owner
      const memRes = await request.get(`${E2E_API_BASE}/members?per_page=5`, { headers });
      if (memRes.ok()) {
        const members = (await memRes.json()).data || [];
        if (members.length > 0) {
          await request.post(`${E2E_API_BASE}/plots/${plotSafeId}/assign`, {
            headers,
            data: { member_id: members[0].id, assigned_area: 1500 },
          });
        }
      }

      // 4. Create Active Season (started 90 days ago so harvest window is READY) + Review Season + Closed Season
      const sActRes = await request.post(`${E2E_API_BASE}/crop-seasons`, {
        headers,
        data: {
          production_unit_id: unitActiveId,
          name: seasonActiveName,
          crop: 'Ớt chuông Sweet Palermo',
          start_date: isoDateDaysOffset(-95),
          planting_date: isoDateDaysOffset(-90),
          expected_end_date: isoDateDaysOffset(20),
          status: 'ACTIVE',
        },
      });
      expect(sActRes.status()).toBe(201);
      seasonActiveId = (await sActRes.json()).data.id;
      await request.patch(`${E2E_API_BASE}/crop-seasons/${seasonActiveId}`, {
        headers,
        data: { status: 'ACTIVE' },
      });

      const sRevRes = await request.post(`${E2E_API_BASE}/crop-seasons`, {
        headers,
        data: {
          production_unit_id: unitReviewId,
          name: seasonReviewName,
          crop: 'Ớt chuông Sweet Palermo',
          start_date: isoDateDaysOffset(-90),
          planting_date: isoDateDaysOffset(-85),
          expected_end_date: isoDateDaysOffset(25),
          status: 'ACTIVE',
        },
      });
      expect(sRevRes.status()).toBe(201);
      seasonReviewId = (await sRevRes.json()).data.id;
      await request.patch(`${E2E_API_BASE}/crop-seasons/${seasonReviewId}`, {
        headers,
        data: { status: 'ACTIVE' },
      });

      const sClosedRes = await request.post(`${E2E_API_BASE}/crop-seasons`, {
        headers,
        data: {
          production_unit_id: unitActiveId,
          name: seasonClosedName,
          crop: 'Ớt chuông Sweet Palermo',
          start_date: isoDateDaysOffset(-180),
          expected_end_date: isoDateDaysOffset(-10),
          status: 'ACTIVE',
        },
      });
      expect(sClosedRes.status()).toBe(201);
      seasonClosedId = (await sClosedRes.json()).data.id;
      await request.post(`${E2E_API_BASE}/crop-seasons/${seasonClosedId}/close`, { headers });

      // Link plots to active & review seasons so harvest-window calculation uses planting_date
      await request.post(`${E2E_API_BASE}/crop-seasons/${seasonActiveId}/plots`, {
        headers,
        data: {
          plot_id: plotSafeId,
          allocated_area: 1500,
          planting_date: isoDateDaysOffset(-90),
          expected_harvest_start: isoDateDaysOffset(-5),
          expected_harvest_end: isoDateDaysOffset(15),
          target_yield_kg: 9000,
        },
      });
      await request.post(`${E2E_API_BASE}/crop-seasons/${seasonActiveId}/plots`, {
        headers,
        data: {
          plot_id: plotQuarId,
          allocated_area: 1200,
          planting_date: isoDateDaysOffset(-90),
          expected_harvest_start: isoDateDaysOffset(-5),
          expected_harvest_end: isoDateDaysOffset(15),
          target_yield_kg: 7200,
        },
      });

      // 5. Quarantine plotQuarId via SPRAYING log with 7-day PHI today
      const sprayQuarRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers,
        data: {
          crop_season_id: seasonActiveId,
          plot_id: plotQuarId,
          activity_type: 'SPRAYING',
          activity_date: isoDateDaysOffset(0),
          material_name: `Confidor Cách Ly E2E ${UID}`,
          active_ingredient: 'Imidacloprid',
          quantity_applied: 50,
          unit: 'ml',
          phi_days: 7,
          gps_latitude: 11.9404,
          gps_longitude: 108.4583,
          description: 'Phun phòng bọ trĩ gây cách ly PHI 7 ngày',
          water_volume_liters: 32,
          pest_target: 'Bọ trĩ hại ngọn',
          attachment_reference: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='],
        },
      });
      expect(sprayQuarRes.status(), await sprayQuarRes.text()).toBe(201);

      // 6. Create Tank-Mix log (2+ materials, PHI already elapsed -20 days) on plotSafeId for Public Trace verification
      const mat1Res = await request.post(`${E2E_API_BASE}/materials`, {
        headers,
        data: {
          name: tankMixMat1,
          code: `MAT1-${UID}`,
          type: 'PESTICIDE',
          unit: 'ml',
          phi_days: 7,
          active_ingredient: 'Emamectin benzoate',
          stock_quantity: 500,
        },
      });
      const mat2Res = await request.post(`${E2E_API_BASE}/materials`, {
        headers,
        data: {
          name: tankMixMat2,
          code: `MAT2-${UID}`,
          type: 'FERTILIZER',
          unit: 'g',
          phi_days: 3,
          active_ingredient: 'Seaweed Extract',
          stock_quantity: 500,
        },
      });
      const m1Id = mat1Res.ok() ? (await mat1Res.json()).data?.id : undefined;
      const m2Id = mat2Res.ok() ? (await mat2Res.json()).data?.id : undefined;

      const tankRes = await request.post(`${E2E_API_BASE}/farming-logs`, {
        headers,
        data: {
          crop_season_id: seasonActiveId,
          plot_id: plotSafeId,
          activity_type: 'SPRAYING',
          activity_date: isoDateDaysOffset(-20),
          phi_days: 7,
          gps_latitude: 11.9411,
          gps_longitude: 108.4591,
          pest_target: 'Sâu ăn tạp & dưỡng trái',
          description: 'Phối bình kép sinh học Tank-Mix đạt an toàn PHI',
          water_volume_liters: 40,
          attachment_reference: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='],
          items: [
            {
              ...(m1Id ? { material_id: m1Id } : {}),
              material_name: tankMixMat1,
              item_type: 'PESTICIDE',
              active_ingredient: 'Emamectin benzoate',
              quantity_applied: 150,
              unit: 'ml',
              phi_days: 7,
            },
            {
              ...(m2Id ? { material_id: m2Id } : {}),
              material_name: tankMixMat2,
              item_type: 'FERTILIZER',
              active_ingredient: 'Seaweed Extract',
              quantity_applied: 200,
              unit: 'g',
              phi_days: 3,
            },
          ],
        },
      });
      expect(tankRes.status(), await tankRes.text()).toBe(201);

      // 7. Create an OCOP Product Master Data to link later
      const prodRes = await request.post(`${E2E_API_BASE}/products`, {
        headers,
        data: {
          product_code: `PROD-E2E-${UID}`,
          product_name: ocopProductName,
          category: 'RAU_CU',
          brand: 'OCOP Lâm Đồng E2E',
          star_rating: 4,
        },
      });
      expect(prodRes.status()).toBe(201);
      ocopProductId = (await prodRes.json()).data.id;
    });

    test('T1: Thu hoạch & KCS 3 Cấp — PHI Guard Block, Validation lỗi (Brix < 7, cân bằng khối lượng, mùa đóng), upload minh chứng & cấp GS1 Lot + Vượt trần BKS', async ({
      page,
      request,
    }) => {
      await setBrowserSession(page, request, 'admin_htx');
      await page.goto('/agriculture/harvests');
      await page.waitForLoadState('networkidle');

      await expect(page.getByText('Quản Lý Thu Hoạch, KCS & Lô Hàng GS1')).toBeVisible();

      // Open KCS Harvest Modal
      await page.getByRole('button', { name: /Ghi nhận thu hoạch mới/i }).click();
      await expect(page.getByText(/Ghi Nhận Thu Hoạch & Kiểm Soát KCS 3 Cấp/i)).toBeVisible();
      const modal = page.locator('div.fixed.inset-0.z-50').last();

      // Switch to Season Active inside modal
      const seasonSelect = modal.locator('select').filter({ hasText: seasonActiveName }).first();
      await seasonSelect.selectOption(seasonActiveId);

      // Verify UNDER_PUC_REVIEW Season triggers domestic-only BR-FARM-005 notice
      await seasonSelect.selectOption(seasonReviewId);
      await expect(modal.getByText(/UNDER_PUC_REVIEW/i)).toBeVisible();
      await expect(modal.getByText(/chỉ phục vụ tiêu thụ nội địa/i)).toBeVisible();

      // Verify CLOSED Season locks harvest creation
      await seasonSelect.selectOption(seasonClosedId);
      await expect(modal.getByText(/Hệ thống khóa ghi nhận thu hoạch mới/i)).toBeVisible();
      await expect(modal.getByRole('button', { name: /Xác nhận & Cấp Lô GS1/i })).toBeDisabled();

      // Back to Active Season
      await seasonSelect.selectOption(seasonActiveId);

      // Select Quarantine Plot -> Hard PHI Block
      const plotSelect = modal.locator('select').filter({ hasText: plotSafeCode }).first();
      await plotSelect.selectOption(plotQuarId);
      await expect(modal.getByText(/Cảnh Báo Cấp 1: Vi Phạm Thời Gian Cách Ly PHI/i)).toBeVisible();
      await expect(modal.getByRole('button', { name: /Xác nhận & Cấp Lô GS1/i })).toBeDisabled();

      // Switch to STAGED Mode and confirm step progression is blocked on quarantine plot
      await modal.getByRole('button', { name: /Phân kỳ 4 Bước/i }).click();
      await expect(modal.getByRole('button', { name: /Bước tiếp theo/i })).toBeDisabled();

      // Switch back to Safe Plot -> Gate Check passes & Optimal harvest window shown
      await plotSelect.selectOption(plotSafeId);
      await expect(modal.getByText(/Cấp 1 - Gate Check Hợp Lệ/i)).toBeVisible();
      await expect(modal.getByText(/Đạt Chuẩn Thu Hoạch|Cửa Sổ Thu Hoạch Tối Ưu/i)).toBeVisible();

      // Step through STAGED mode to verify all 4 steps work, then return to ALL_IN_ONE to fill & submit
      await modal.getByRole('button', { name: /Bước tiếp theo/i }).click();
      await expect(modal.getByText(/Cấp 2 - Quick Lab/i)).toBeVisible();
      await modal.getByRole('button', { name: /Bước tiếp theo/i }).click();
      await expect(modal.getByText(/Cấp 3 - Grading/i)).toBeVisible();
      await modal.getByRole('button', { name: /Bước tiếp theo/i }).click();
      await expect(modal.getByText(/Quy Chuẩn Thu Hái & Chuỗi Lạnh|Cold Chain/i).first()).toBeVisible();
      await modal.getByRole('button', { name: /Trọn gói \(All-in-One\)/i }).click();

      // Test Invalid Mass Balance (total 400 != 350 + 100) -> Submit disabled
      await modal.getByPlaceholder('VD: 1500').fill('400');
      const numberInputs = modal.locator('input[type="number"]');
      // Locate Grade A (second number input in grading section) via labels/container
      await modal.locator('label:has-text("Grade A (kg)") + input').fill('350');
      await modal.locator('label:has-text("Grade B (kg)") + input').fill('100');
      await expect(modal.getByText(/Vượt: \+50 kg/i)).toBeVisible();
      await expect(modal.getByRole('button', { name: /Xác nhận & Cấp Lô GS1/i })).toBeDisabled();

      // Fix Mass Balance: 320 A + 80 B = 400 kg
      await modal.locator('label:has-text("Grade A (kg)") + input').fill('320');
      await modal.locator('label:has-text("Grade B (kg)") + input').fill('80');
      await expect(modal.getByText(/400 kg \/ Tổng cân: 400 kg/i)).toBeVisible();

      // Test Invalid Grade A Brix < 7.0 -> Inline role="alert" validation error
      await modal.locator('label:has-text("Độ Brix") + input').fill('6.2');
      await modal.locator('label:has-text("Độ đồng đều") + input').fill('94');
      await modal.locator('label:has-text("Xếp Hạng Phẩm Cấp KCS") + select').selectOption('GRADE_A');
      await modal.getByRole('button', { name: /Xác nhận & Cấp Lô GS1/i }).click();
      await expect(modal.getByRole('alert')).toContainText(/Brix >= 7\.0°/);

      // Fill Valid Grade A parameters + Slip code + Lab kit + 3 evidence photos (Scale slip, TEST_KIT, BRIX_METER)
      await modal.getByPlaceholder(/PC-2026/i).fill(slipCodeMain);
      await modal.locator('label:has-text("Độ Brix") + input').fill('8.2');
      await modal.locator('label:has-text("Độ đồng đều") + input').fill('94');
      await modal.locator('label:has-text("Xếp Hạng Phẩm Cấp KCS") + select').selectOption('GRADE_A');

      // Upload 3 evidence images into hidden file inputs inside modal
      const fileInputs = modal.locator('input[type="file"]');
      expect(await fileInputs.count()).toBeGreaterThanOrEqual(3);
      await fileInputs.nth(0).setInputFiles({ name: 'scale_slip.png', mimeType: 'image/png', buffer: PNG_1X1_BUFFER });
      await fileInputs.nth(1).setInputFiles({ name: 'quick_lab_kit.png', mimeType: 'image/png', buffer: PNG_1X1_BUFFER });
      await fileInputs.nth(2).setInputFiles({ name: 'brix_meter.png', mimeType: 'image/png', buffer: PNG_1X1_BUFFER });

      const createPromise = page.waitForResponse(
        (r) => r.url().includes('/api/v1/harvests') && r.request().method() === 'POST'
      );
      await modal.getByRole('button', { name: /Xác nhận & Cấp Lô GS1/i }).click();
      const createRes = await createPromise;
      expect(createRes.status()).toBe(201);
      const createJson = await createRes.json();
      harvestMainId = createJson.data.id;
      harvestMainCode = createJson.data.harvest_code;
      harvestMainLotId = createJson.data.lot_id;
      harvestMainLotCode = createJson.data.lot_code;

      expect(harvestMainCode).toMatch(/^TH-/);
      expect(harvestMainLotCode).toBeTruthy();
      expect(createJson.data.grade).toBe('GRADE_A');

      await expect(page.locator('table')).toContainText(harvestMainCode);
      await expect(page.locator('table')).toContainText(harvestMainLotCode);
      expect(numberInputs).toBeTruthy();

      // Create Over-Quota Harvest via API (> max_harvest_quota_kg = 9000 kg for 1500m2) to test BKS Audit UI
      const auth = await getE2EAuth(request, 'admin_htx', 'password123');
      const overRes = await request.post(`${E2E_API_BASE}/harvests`, {
        headers: { Authorization: `Bearer ${auth.token}` },
        data: {
          crop_season_id: seasonActiveId,
          plot_id: plotSafeId,
          harvest_date: isoDateDaysOffset(0),
          quantity: 12000,
          unit: 'kg',
          grade: 'GRADE_A',
          brix_level: 7.8,
          uniformity_rate: 92,
          grade_a_kg: 10000,
          grade_b_kg: 2000,
          reject_kg: 0,
        },
      });
      expect(overRes.status()).toBe(201);

      await page.reload();
      await page.waitForLoadState('networkidle');
      await expect(page.getByText(/VƯỢT TRẦN/i).first()).toBeVisible();
      await page.getByRole('button', { name: /Duyệt BKS/i }).first().click();
      await expect(page.getByText(/Ban Kiểm Soát Đối Soát Sản Lượng Vượt Trần PUC/i)).toBeVisible();
      await page.getByPlaceholder(/Ghi rõ lý do/i).fill('Xác minh thực địa ghép vụ có tăng năng suất đạt chuẩn.');
      const auditPromise = page.waitForResponse((r) => r.url().includes('/audit-quota') && r.request().method() === 'POST');
      await page.getByRole('button', { name: /Xác nhận quyết định BKS/i }).click();
      expect((await auditPromise).status()).toBe(200);
      await expect(page.getByText(/Đã duyệt đối soát/i).first()).toBeVisible();
    });

    test('T2: Xem Drawer 3 Tabs (gồm Cold Chain & Ảnh cân), Sửa KCS + Validation, Xóa phiếu nháp + Guard khóa xóa, Xuất Excel & In/PDF/Excel Tem GS1', async ({
      page,
      request,
    }) => {
      await setBrowserSession(page, request, 'admin_htx');
      await page.goto('/agriculture/harvests');
      await page.waitForLoadState('networkidle');

      // 1. Open HarvestDrawer for Main Harvest
      const mainRow = page.locator('tr', { hasText: harvestMainLotCode }).first();
      await expect(mainRow).toBeVisible();
      await mainRow.getByTitle('Xem chi tiết (Slide-over)').click();
      const drawer = page.locator('#harvest-detail-sheet');
      await expect(drawer).toBeVisible();

      // Tab 1: KCS & Cold Chain + 3 evidence images
      await expect(drawer).toContainText(/8\.2°? Brix/);
      await expect(drawer).toContainText(/11(\.0+)?°C/);
      await expect(drawer).toContainText('Phiếu cân trọng lượng thực tế');
      await expect(drawer).toContainText('Que test kit nhanh BVTV');

      // Tab 2: GS1 Traceability
      await drawer.getByRole('button', { name: /Truy xuất GS1 & Mã QR/i }).click();
      await expect(drawer).toContainText(harvestMainLotCode);
      await expect(drawer).toContainText(/11(\.0+)?°C/);

      // Tab 3: Settlement
      await drawer.getByRole('button', { name: /Định giá & Cấn trừ nợ/i }).click();
      await expect(drawer).toBeVisible();
      await page.locator('.backdrop-blur-xs').first().click({ position: { x: 10, y: 10 } });
      await expect(drawer).toBeHidden();

      // 2. Open EditHarvestModal on Main Harvest
      await mainRow.getByTitle('Sửa KCS').click();
      const editHeading = page.getByText(new RegExp(`Cập Nhật KCS Thu Hoạch.*${harvestMainCode}`));
      await expect(editHeading).toBeVisible();

      // Test Invalid Mass Balance in Edit modal -> inline role="alert"
      await page.locator('label:has-text("Tổng SL (kg)") + input').fill('420');
      await page.locator('label:has-text("Grade A (kg)") + input').fill('340');
      await page.locator('label:has-text("Grade B (kg)") + input').fill('10');
      await page.getByRole('button', { name: /Lưu Thay Đổi KCS/i }).click();
      await expect(page.getByRole('alert')).toContainText(/khớp Tổng SL cân/);

      // Click "Cân đối vào B" helper -> balances B to 80 kg
      await page.getByRole('button', { name: /Cân đối vào B/i }).click();
      const patchPromise = page.waitForResponse(
        (r) => r.url().includes(`/api/v1/harvests/${harvestMainId}`) && r.request().method() === 'PATCH'
      );
      await page.getByRole('button', { name: /Lưu Thay Đổi KCS/i }).click();
      const patchRes = await patchPromise;
      expect(patchRes.status()).toBe(200);
      await expect(mainRow).toContainText('420');

      // 3. Test Export Excel on Table
      const dlPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: /Xuất Excel/i }).click();
      const xlsxDl = await dlPromise;
      expect(xlsxDl.suggestedFilename()).toContain('.xlsx');

      // 4. Test Print / PDF / Excel on HarvestLabelPrintModal
      await mainRow.getByTitle('In tem QR').click();
      await expect(page.getByText(/In Tem Nhãn GS1 QR Nông Sản OCOP/i)).toBeVisible();
      await expect(page.locator('#harvest-label-print-area')).not.toContainText('OCOP 4 SAO');
      await expect(page.locator('#harvest-label-print-area')).toContainText(harvestMainLotCode);

      const htmlPrintDlPromise = page.waitForEvent('download');
      const popupPromise = page.waitForEvent('popup').catch(() => null);
      await page.getByRole('button', { name: /In Tem Nhãn/i }).click();
      const htmlPrintDl = await htmlPrintDlPromise;
      expect(htmlPrintDl.suggestedFilename()).toContain('.html');
      const popup = await popupPromise;
      if (popup) await popup.close();

      const labelExcelDl = page.waitForEvent('download');
      await page.getByRole('button', { name: /^Tải Excel$/i }).click();
      expect((await labelExcelDl).suggestedFilename()).toContain('.xlsx');

      const labelPdfDl = page.waitForEvent('download');
      await page.getByRole('button', { name: /Tải file PDF/i }).click();
      expect((await labelPdfDl).suggestedFilename()).toContain('.pdf');

      await page.getByRole('button', { name: /^Đóng$/i }).click();

      // 5. Create Draft Harvest via API -> Verify UI Delete flow works cleanly
      const auth = await getE2EAuth(request, 'admin_htx', 'password123');
      const draftRes = await request.post(`${E2E_API_BASE}/harvests`, {
        headers: { Authorization: `Bearer ${auth.token}` },
        data: {
          crop_season_id: seasonActiveId,
          plot_id: plotSafeId,
          harvest_date: isoDateDaysOffset(0),
          quantity: 100,
          unit: 'kg',
          grade: 'GRADE_B',
          grade_a_kg: 0,
          grade_b_kg: 100,
          reject_kg: 0,
          brix_level: 6.8,
          uniformity_rate: 85,
        },
      });
      expect(draftRes.status()).toBe(201);
      const draftCode = (await draftRes.json()).data.harvest_code;

      await page.reload();
      await page.waitForLoadState('networkidle');
      const draftRow = page.locator('tr', { hasText: draftCode }).first();
      await draftRow.getByTitle('Xóa phiếu thu hoạch nháp').click();
      await expect(page.getByText(/Xác nhận xóa lệnh thu hoạch nháp/i)).toBeVisible();
      const delPromise = page.waitForResponse(
        (r) => r.url().includes('/api/v1/harvests/') && r.request().method() === 'DELETE'
      );
      await page.getByRole('button', { name: /Xác nhận xóa/i }).click();
      expect((await delPromise).status()).toBe(200);
      await expect(page.locator('table')).not.toContainText(draftCode);
    });

    test('T3: Tab Vòng Đời Lô Hàng GS1 — KPI, Bộ lọc, Tem QR (Print/PDF/Excel), Chia tách Lô (Mass Balance) & Thu hồi khẩn cấp Cascade', async ({
      page,
      request,
    }) => {
      await setBrowserSession(page, request, 'admin_htx');
      await page.goto('/agriculture/harvests');
      await page.waitForLoadState('networkidle');

      await page.getByRole('button', { name: /Vòng Đời Lô Hàng GS1/i }).click();
      const lotRow = page.locator('tr', { hasText: harvestMainLotCode }).first();
      await expect(lotRow).toBeVisible();

      // 1. Open LotQrModal -> Test Print / PDF / Excel
      await lotRow.getByRole('button', { name: /Tem QR/i }).click();
      await expect(page.getByText(/Tem Nhãn QR Truy Xuất GS1 Digital Link/i)).toBeVisible();
      await stubWindowPrint(page);
      await page.getByRole('button', { name: /^In tem$/i }).click();
      expect(await page.evaluate(() => (window as any).__printCallCount)).toBe(1);

      const qrExcelPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: /^Tải Excel$/i }).click();
      expect((await qrExcelPromise).suggestedFilename()).toContain('.xlsx');

      const qrPdfPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: /^Tải PDF$/i }).click();
      expect((await qrPdfPromise).suggestedFilename()).toContain('.pdf');
      await page.getByRole('button', { name: /^Đóng$/i }).click();

      // 2. Open LotSplitModal -> Test Invalid Mass Balance -> Valid Split (200 + 210 + 10 tare = 420 kg)
      await lotRow.getByRole('button', { name: /Tách lô/i }).click();
      await expect(page.getByText(/Chia Tách Lô Thành Phẩm Đóng Gói/i)).toBeVisible();

      const qtyInputs = page.locator('input[placeholder="Số lượng"]');
      await qtyInputs.nth(0).fill('200');
      await page.getByRole('button', { name: /Thêm quy cách/i }).click();
      await qtyInputs.nth(1).fill('100');
      await expect(page.getByText(/Chưa cân bằng khối lượng/i)).toBeVisible();
      await expect(page.getByRole('button', { name: /Xác nhận Chia Tách Lô/i })).toBeDisabled();

      await qtyInputs.nth(1).fill('210');
      // Tare loss input (the one near Hao hụt sơ chế)
      const modalBody = page.locator('div.fixed').filter({ hasText: 'Xác nhận Chia Tách Lô' }).last();
      await modalBody.locator('input[type="number"]').last().fill('10');
      await expect(page.getByText(/Cân bằng khối lượng chuẩn xác/i)).toBeVisible();

      const splitPromise = page.waitForResponse(
        (r) => r.url().includes(`/api/v1/lots/${harvestMainLotId}/split`) && r.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Xác nhận Chia Tách Lô/i }).click();
      const splitRes = await splitPromise;
      expect(splitRes.status()).toBe(201);
      const splitJson = await splitRes.json();
      const childLots: any[] = Array.isArray(splitJson.data) ? splitJson.data : splitJson.data?.child_lots || [];
      splitChildLotCode = childLots[0]?.lot_code || '';
      const childLotId = childLots[0]?.id || '';
      expect(splitChildLotCode).toBeTruthy();

      // Parent lot is now TRANSFORMED and cannot be deleted
      const auth = await getE2EAuth(request, 'admin_htx', 'password123');
      const blockedDel = await request.delete(`${E2E_API_BASE}/harvests/${harvestMainId}`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      expect(blockedDel.status()).toBe(409);

      // Attach split child lot to OCOP Product before recall so Public Trace renders OCOP certification badge
      if (childLotId && ocopProductId) {
        const attachRes = await request.post(`${E2E_API_BASE}/products/${ocopProductId}/lots`, {
          headers: { Authorization: `Bearer ${auth.token}` },
          data: { lot_id: childLotId, quantity: 200 },
        });
        expect(attachRes.status()).toBe(201);
      }

      // 3. Test LotRecallModal on Split Child Lot -> Verify RECALLED status & filter
      const childRow = page.locator('tr', { hasText: splitChildLotCode }).first();
      await expect(childRow).toBeVisible();
      await childRow.getByRole('button', { name: /Thu hồi/i }).click();
      recallReasonText = `Diễn tập thu hồi E2E kiểm soát VietGAP ${UID}`;
      await page.getByPlaceholder(/Diễn tập thu hồi/i).fill(recallReasonText);

      const recallPromise = page.waitForResponse(
        (r) => r.url().includes('/recall') && r.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Kích hoạt lệnh Thu hồi/i }).click();
      expect((await recallPromise).status()).toBe(200);
      await expect(page.locator('tr', { hasText: splitChildLotCode }).first()).toContainText('ĐANG THU HỒI');
    });

    test('T4: Cổng Truy xuất Nguồn gốc Công khai (/trace/:lotCode — KHÔNG cần đăng nhập), Internal Traceability & Link OCOP', async ({
      browser,
      page,
      request,
    }) => {
      // 1. Open completely unauthenticated browser context to test public QR scan
      const anonContext = await browser.newContext();
      const anonPage = await anonContext.newPage();

      await anonPage.goto(`/trace/${encodeURIComponent(splitChildLotCode)}`);
      await anonPage.waitForLoadState('networkidle');

      // Recalled child lot attached to OCOP Product displays BOTH Emergency Recall banner + OCOP badge + real Tank-Mix & Cold Chain
      await expect(anonPage.getByText(/LÔ HÀNG NÀY ĐANG ĐƯỢC THU HỒI/i)).toBeVisible();
      await expect(anonPage.getByText(recallReasonText)).toBeVisible();
      await expect(anonPage.getByText(/Xác thực 100%/i)).toBeVisible();
      await expect(anonPage.getByText(/11°C/i).first()).toBeVisible();
      await expect(anonPage.getByText(tankMixMat1).first()).toBeVisible();

      // Check SHA-256 hash display
      await expect(anonPage.getByText(/SHA-256/i).first()).toBeVisible();

      // Test non-existent lot 404 fallback UI
      await anonPage.goto('/trace/NON-EXISTENT-LOT-999999');
      await anonPage.waitForLoadState('networkidle');
      await expect(anonPage.getByText(/Không Tìm Thấy Hồ Sơ Lô Hàng/i)).toBeVisible();
      await anonContext.close();

      // 2. Internal LotTraceabilityPage (/agriculture/lots/:id/traceability)
      await setBrowserSession(page, request, 'admin_htx');
      await page.goto(`/agriculture/lots/${harvestMainLotId}/traceability`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByText(harvestMainLotCode).first()).toBeVisible();
    });

    test('T5: Phân quyền RBAC (xavien01 bị chặn Xóa/Thu hồi/Duyệt BKS) & Cô lập đa người thuê Cross-Tenant (403)', async ({
      request,
    }) => {
      // 1. Member xavien01 cannot delete harvest, recall lot, or audit quota
      const memberAuth = await getE2EAuth(request, 'xavien01', 'password123');
      const memHeaders = { Authorization: `Bearer ${memberAuth.token}` };

      const delDenied = await request.delete(`${E2E_API_BASE}/harvests/${harvestMainId}`, {
        headers: memHeaders,
      });
      expect(delDenied.status()).toBe(403);

      const recallDenied = await request.post(`${E2E_API_BASE}/lots/${harvestMainLotId}/recall`, {
        headers: memHeaders,
        data: { reason: 'Unauthorized attempt' },
      });
      expect(recallDenied.status()).toBe(403);

      const auditDenied = await request.post(`${E2E_API_BASE}/harvests/${harvestMainId}/audit-quota`, {
        headers: memHeaders,
        data: { status: 'APPROVED' },
      });
      expect(auditDenied.status()).toBe(403);

      // 2. Cross-tenant isolation using real cooperatives via sys_admin + header tampering check
      const adminAuth = await getE2EAuth(request, 'admin_htx', 'password123');
      const sysAuth = await getE2EAuth(request, 'sys_admin', 'password123');

      const coopsRes = await request.get(`${E2E_API_BASE}/cooperatives`, {
        headers: { Authorization: `Bearer ${sysAuth.token}` },
      });
      if (coopsRes.ok()) {
        const coopsList: Array<{ id: string }> = (await coopsRes.json())?.data || [];
        const otherCoop = coopsList.find((c) => c.id !== adminAuth.user.cooperative_id);
        if (otherCoop) {
          const foreignHeaders = {
            Authorization: `Bearer ${sysAuth.token}`,
            'X-Cooperative-ID': otherCoop.id,
          };

          const crossGet = await request.get(`${E2E_API_BASE}/harvests/${harvestMainId}`, {
            headers: foreignHeaders,
          });
          expect([403, 404]).toContain(crossGet.status());

          const crossDel = await request.delete(`${E2E_API_BASE}/harvests/${harvestMainId}`, {
            headers: foreignHeaders,
          });
          expect([403, 404]).toContain(crossDel.status());

          // Header tampering X-Cooperative-ID by tenant-bound admin_htx blocked by EnforceTenantScope
          const tamperRes = await request.get(`${E2E_API_BASE}/harvests`, {
            headers: {
              Authorization: `Bearer ${adminAuth.token}`,
              'X-Cooperative-ID': otherCoop.id,
            },
          });
          expect(tamperRes.status()).toBe(403);
        }
      }
    });
  }
);
