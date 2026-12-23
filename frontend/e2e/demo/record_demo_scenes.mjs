/**
 * Kịch bản Playwright v2 — Demo THỰC CHIẾN chi tiết 12 phân cảnh Full HD 1080p toàn hệ thống HTX-OCOP.
 *
 * Bao phủ đầy đủ thao tác nghiệp vụ thật:
 * - Xã viên & mở form kết nạp + chi tiết hồ sơ
 * - Sổ vốn điều lệ (trần 30% Luật HTX 2023) + mở form ghi nhận góp vốn & Phân phối thặng dư
 * - Thêm thửa đất mới (mở modal, điền mẫu) + Bản đồ số WebGIS (zoom, chuyển lớp vệ tinh, click thửa đất)
 * - Kế hoạch mùa vụ & Kho thuốc BVTV
 * - Tác nghiệp ngoài đồng (chọn thửa, chọn hoạt động, nhập mẫu & cảnh báo PHI)
 * - Hậu kiểm nhật ký & PHI (lọc 21 bản ghi chờ duyệt, mở chi tiết kiểm tra GPS/PHI)
 * - Thu hoạch, Lô tem GS1 & Trang truy xuất QR công khai (/trace/{lot_code})
 * - Kho vật tư FEFO & Sản phẩm OCOP gắn mã nhóm ngành SP01
 * - Bộ tiêu chí OCOP động (QĐ 148 & QĐ 1489)
 * - Cải tiến mới OCOP: Wizard chọn phiên bản động, extra_fields, upload thật PDF MC07 lên MinIO
 *   nâng tiến độ DALAT-003 từ 77.5% -> 82.6%, xem Checklist & Xuất PDF/DOCX/ZIP (tự dọn về 77.5% sau khi quay!)
 * - Tài chính TT 71/2024, Radar OCOP động, Trung tâm Báo cáo Tổng hợp 6 tab & Kiểm toán Hash Chain SHA-256
 *
 * Cách chạy (từ thư mục frontend/):
 *   npm run demo:record
 *   node e2e/demo/record_demo_scenes.mjs --scene=11_ocop_dossier_full_workflow
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { DEMO_SCENES } from './narration_script.mjs';
import {
  humanType,
  installDemoOverlay,
  showChapterBanner,
  sleep,
  smoothClick,
  smoothScroll,
  smoothScrollTop,
  waitForPageReady,
} from './demo_helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = process.argv.slice(2);
const getArg = (prefix, fallback = null) => {
  const found = args.find((a) => a.startsWith(`${prefix}=`));
  return found ? found.slice(prefix.length + 1) : fallback;
};
const hasFlag = (flag) => args.includes(flag);

const BASE_URL = (getArg('--base-url', process.env.DEMO_BASE_URL || 'http://localhost:3001')).replace(/\/+$/, '');
const API_URL = `${BASE_URL}/api/v1`;
const ONLY_SCENE = getArg('--scene', null);
const HEADED = hasFlag('--headed');
const SHOW_BANNER = !hasFlag('--no-banner');
const SHOW_CURSOR = !hasFlag('--no-cursor');
const RESOLUTION_RAW = getArg('--resolution', '1920x1080');
const [VIEWPORT_W, VIEWPORT_H] = RESOLUTION_RAW.split('x').map((n) => Number(n) || 1920);

const USERNAME = process.env.DEMO_USERNAME || 'admin_htx';
const PASSWORD = process.env.DEMO_PASSWORD || 'password123';
const SAMPLE_PDF_PATH =
  process.env.DEMO_SAMPLE_PDF ||
  'F:\\Hop_Tac_Xa_NN_So_Hoa_OCOP\\Minh_Chung_Mau_Ho_So_OCOP\\01_OCOP-2026-DALAT-003_Ot_Chuong_Cam\\MC07_42819_QD_SHTT_Bao_Ho_Nhan_Hieu_Va_CN_Da_Lat.pdf';

const OUTPUT_DIR = path.join(__dirname, 'output');
const CLIPS_DIR = path.join(OUTPUT_DIR, 'clips');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'timeline_manifest.json');

fs.mkdirSync(CLIPS_DIR, { recursive: true });

async function fetchAuthAndLiveIds() {
  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  if (!loginRes.ok) {
    throw new Error(`Không thể đăng nhập API ${API_URL}/auth/login (HTTP ${loginRes.status})`);
  }
  const loginJson = await loginRes.json();
  const data = loginJson.data || loginJson;
  const token = data.token;
  const user = data.user;
  const cooperative = data.cooperative || user?.cooperative || null;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };

  const [harvestsRes, appsRes] = await Promise.all([
    fetch(`${API_URL}/harvests?per_page=5`, { headers }),
    fetch(`${API_URL}/ocop/applications`, { headers }),
  ]);

  const harvestsJson = harvestsRes.ok ? await harvestsRes.json() : { data: [] };
  const appsJson = appsRes.ok ? await appsRes.json() : { data: [] };

  const firstHarvest = (harvestsJson.data || []).find((h) => h.lot_code) || (harvestsJson.data || [])[0];
  const appsList = Array.isArray(appsJson.data) ? appsJson.data : appsJson.data?.data || [];
  const dalat003 =
    appsList.find((a) => (a.application_number || a.code) === 'OCOP-2026-DALAT-003') || appsList[0];

  // Lấy ID chỉ tiêu TC-C.3.1 của DALAT-003 để demo gắn minh chứng thật
  let indicatorC31Id = null;
  if (dalat003?.criteria_version_id) {
    const groupsRes = await fetch(`${API_URL}/ocop/criteria-versions/${dalat003.criteria_version_id}/groups`, {
      headers,
    });
    if (groupsRes.ok) {
      const groupsJson = await groupsRes.json();
      for (const g of groupsJson.data || []) {
        for (const c of g.criteria || []) {
          for (const ind of c.indicators || []) {
            if (ind.indicator_code === 'TC-C.3.1' || ind.code === 'TC-C.3.1') {
              indicatorC31Id = ind.id;
            }
          }
        }
      }
    }
  }

  return {
    token,
    user,
    cooperative,
    sampleLotCode: firstHarvest?.lot_code || null,
    dalat003Id: dalat003?.id || null,
    indicatorC31Id,
  };
}

async function injectAuthStorage(page, auth) {
  await page.addInitScript(({ token, user, cooperative }) => {
    localStorage.setItem('htx_ocop_token', token);
    if (user) localStorage.setItem('htx_ocop_user', JSON.stringify(user));
    if (cooperative) localStorage.setItem('htx_ocop_cooperative', JSON.stringify(cooperative));
  }, auth);
}

const SCENE_HANDLERS = {
  // 1. Đăng nhập RBAC & Bàn làm việc Điều hành
  async '01_auth_and_dashboard'(page, scene) {
    await page.goto(`${BASE_URL}/auth/login`);
    await waitForPageReady(page, 900);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });

    const userInput = page.locator('input[placeholder*="admin_htx"], input[type="text"]').first();
    const passInput = page.locator('input[type="password"]').first();
    await humanType(page, userInput, USERNAME, { delayMs: 55 });
    await sleep(250);
    await humanType(page, passInput, PASSWORD, { delayMs: 45 });
    await sleep(350);

    await smoothClick(page, page.getByRole('button', { name: /Đăng nhập/i }), {
      pauseBeforeMs: 250,
      pauseAfterMs: 1800,
    });
    await waitForPageReady(page, 1400);

    await smoothScroll(page, 460, 16, 45);
    await sleep(1400);
    await smoothScrollTop(page);

    await smoothClick(page, page.getByRole('button', { name: /Trung tâm Tác nghiệp/i }), {
      pauseAfterMs: 1800,
    });
    await smoothScroll(page, 380, 14, 45);
    await sleep(1400);
  },

  // 2. Hồ sơ pháp lý HTX & Quản lý Xã viên (mở form kết nạp + xem chi tiết hồ sơ)
  async '02_members_workflow'(page, scene) {
    await page.goto(`${BASE_URL}/cooperative`);
    await waitForPageReady(page, 1100);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 380, 14, 45);
    await sleep(900);

    await page.goto(`${BASE_URL}/members`);
    await waitForPageReady(page, 1400);

    // Lọc xã viên chính thức -> tất cả
    const typeSelect = page.locator('select').filter({ hasText: /Chính thức/i }).first();
    if ((await typeSelect.count()) > 0) {
      await typeSelect.selectOption('CHINH_THUC').catch(() => {});
      await sleep(1100);
      await typeSelect.selectOption('ALL').catch(() => {});
      await sleep(800);
    }

    // Mở xem hồ sơ chi tiết xã viên đầu tiên
    await smoothClick(page, page.locator('tbody tr').first().locator('button').first(), {
      pauseAfterMs: 1800,
    });
    await smoothScroll(page, 260, 10, 40);
    await sleep(900);
    await page.keyboard.press('Escape');
    await sleep(600);

    // Mở form Thêm xã viên mới & điền minh họa (không lưu để giữ sạch CSDL)
    const openedAdd = await smoothClick(
      page,
      page.getByRole('button', { name: /Thêm xã viên|Kết nạp/i }),
      { pauseAfterMs: 1100 }
    );
    if (openedAdd) {
      const nameInput = page.locator('input[placeholder*="Nguyễn"], input[name*="full_name"]').first();
      if ((await nameInput.count()) > 0) {
        await humanType(page, nameInput, 'Trần Minh Khang (Mẫu Demo)', { delayMs: 40 });
      }
      await sleep(1200);
      await page.keyboard.press('Escape');
      await sleep(500);
    }
  },

  // 3. Sổ Vốn Điều lệ (trần 30% Luật HTX 2023) + Modal Ghi nhận góp vốn & Phân phối thặng dư
  async '03_capital_and_profit'(page, scene) {
    await page.goto(`${BASE_URL}/capital`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 260, 10, 40);
    await sleep(1200);
    await smoothScrollTop(page);

    // Mở modal Ghi nhận góp vốn
    const openedCap = await smoothClick(
      page,
      page.getByRole('button', { name: /Ghi nhận góp vốn|Nộp vốn|Tạo phiếu góp vốn/i }),
      { pauseAfterMs: 1300 }
    );
    if (openedCap) {
      await sleep(1400);
      await page.keyboard.press('Escape');
      await sleep(500);
    }

    await page.goto(`${BASE_URL}/profit-distribution`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 420, 16, 45);
    await sleep(1400);
  },

  // 4. Thêm thửa đất mới + Thao tác sâu Bản đồ Số WebGIS (lớp vệ tinh, zoom, click thửa đất)
  async '04_farm_plots_and_webgis'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/plots`);
    await waitForPageReady(page, 2000);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });

    // Mở form Thêm thửa đất mới & điền minh họa (không submit để không làm bẩn CSDL thật)
    const openedPlot = await smoothClick(page, page.getByRole('button', { name: /Thêm thửa đất/i }), {
      pauseAfterMs: 1200,
    });
    if (openedPlot) {
      const codeInput = page.locator('input[placeholder*="PLOT"], input[placeholder*="Mã"]').first();
      if ((await codeInput.count()) > 0) {
        await humanType(page, codeInput, 'PLOT-DEMO-2026-01', { delayMs: 40 });
      }
      await sleep(1100);
      // Chuyển sang nút Mở Bản Đồ & Vẽ Ranh Giới nếu có
      await smoothClick(page, page.getByRole('button', { name: /Mở Bản Đồ|Vẽ Ranh Giới/i }), {
        pauseAfterMs: 1800,
      });
      await sleep(1400);
      await page.keyboard.press('Escape');
      await sleep(400);
      await page.keyboard.press('Escape');
      await sleep(500);
    }

    // Chuyển sang Bản Đồ Số GIS chính
    await smoothClick(page, page.getByRole('button', { name: /Bản Đồ Số GIS|Bản đồ/i }), {
      pauseAfterMs: 2200,
    });
    await smoothScroll(page, 220, 8, 40);
    await sleep(1200);

    // Chuyển lớp Bản đồ Vệ tinh nếu có nút
    await smoothClick(page, page.getByRole('button', { name: /Vệ tinh|Satellite/i }), {
      pauseAfterMs: 2200,
    });

    // Phóng to bản đồ Leaflet
    const zoomIn = page.locator('.leaflet-control-zoom-in').first();
    if ((await zoomIn.count()) > 0) {
      await smoothClick(page, zoomIn, { pauseAfterMs: 900 });
      await smoothClick(page, zoomIn, { pauseAfterMs: 1200 });
    }

    // Click 1 vùng trồng polygon/marker trên bản đồ để hiện popup
    const plotShape = page.locator('.leaflet-overlay-pane path').first();
    if ((await plotShape.count()) > 0) {
      await smoothClick(page, plotShape, { pauseAfterMs: 2000 });
    }
    await sleep(1200);
  },

  // 5. Kế hoạch Mùa vụ & Kho Tri thức Thuốc BVTV
  async '05_seasons_and_agrochemicals'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/seasons`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 400, 14, 45);
    await sleep(1400);

    await page.goto(`${BASE_URL}/agriculture/agrochemical-catalog`);
    await waitForPageReady(page, 1500);
    await smoothScroll(page, 380, 14, 45);
    await sleep(1400);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByRole('button', { name: /Tương thích|Phối trộn|Cảnh báo/i }), {
      pauseAfterMs: 1600,
    });
    await sleep(1000);
  },

  // 6. Tác nghiệp Ngoài đồng (nhập nhật ký canh tác thực tế)
  async '06_field_entry_workflow'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/field-entry`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });

    // Chọn thửa đất đầu tiên nếu là dropdown
    const firstSelect = page.locator('select').first();
    if ((await firstSelect.count()) > 0) {
      const options = await firstSelect.locator('option').count();
      if (options > 1) {
        await firstSelect.selectOption({ index: 1 }).catch(() => {});
        await sleep(900);
      }
    }

    // Chọn hoạt động canh tác (Tưới / Bón phân / Phun thuốc)
    await smoothClick(page, page.getByRole('button', { name: /Bón phân|Tưới|Phun thuốc/i }), {
      pauseAfterMs: 1200,
    });
    await smoothScroll(page, 360, 14, 45);

    // Nhập ghi chú minh họa (không gửi để giữ sạch dữ liệu thật)
    const noteArea = page.locator('textarea').first();
    if ((await noteArea.count()) > 0) {
      await humanType(page, noteArea, 'Kiểm tra độ ẩm giá thể, bổ sung dinh dưỡng hữu cơ theo quy trình VietGAP.', {
        delayMs: 32,
      });
    }
    await sleep(1500);
  },

  // 7. Hậu kiểm Nhật ký & Kiểm soát An toàn PHI (kỹ sư duyệt/xem GPS & PHI)
  async '07_ics_post_audit_workflow'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/logs`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });

    // Chuyển sang tab/bộ lọc Chờ duyệt nếu có
    await smoothClick(page, page.getByRole('button', { name: /Chờ hậu kiểm|Chờ duyệt/i }), {
      pauseAfterMs: 1500,
    });
    await smoothScroll(page, 320, 12, 45);
    await sleep(1000);

    // Mở chi tiết 1 phiếu nhật ký đang chờ hậu kiểm
    const openedDetail = await smoothClick(
      page,
      page.locator('tbody tr').first().getByRole('button', { name: /Xem|Chi tiết|Hậu kiểm/i }).first(),
      { pauseAfterMs: 1800 }
    );
    if (!openedDetail) {
      await smoothClick(page, page.locator('tbody tr').first().locator('button').first(), {
        pauseAfterMs: 1800,
      });
    }
    await smoothScroll(page, 260, 10, 40);
    await sleep(1800);
    await page.keyboard.press('Escape');
    await sleep(500);

    // Chuyển sang tab Bảng PHI / Nhật ký đầy đủ
    await smoothClick(page, page.getByRole('button', { name: /PHI|Cách ly|Toàn bộ/i }), {
      pauseAfterMs: 1600,
    });
    await smoothScroll(page, 340, 12, 45);
    await sleep(1200);
  },

  // 8. Thu hoạch, Lô tem GS1 & Trang Truy xuất QR Công khai
  async '08_harvest_gs1_and_public_qr'(page, scene, ctx) {
    await page.goto(`${BASE_URL}/agriculture/harvests`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 320, 12, 45);
    await sleep(1000);

    // Mở tem QR / GS1 của lô thu hoạch đầu tiên nếu có
    const openedQr = await smoothClick(
      page,
      page.locator('tbody tr').first().getByRole('button', { name: /QR|Tem|GS1|Mã/i }).first(),
      { pauseAfterMs: 1800 }
    );
    if (openedQr) {
      await sleep(1200);
      await page.keyboard.press('Escape');
      await sleep(400);
    }

    if (ctx.sampleLotCode) {
      await page.goto(`${BASE_URL}/trace/${encodeURIComponent(ctx.sampleLotCode)}`);
      await waitForPageReady(page, 1800);
      await smoothScroll(page, 560, 18, 50);
      await sleep(1800);
    }
  },

  // 9. Kho Vật tư FEFO & Sản phẩm OCOP gắn mã nhóm ngành SP01
  async '09_inventory_fefo_and_products'(page, scene) {
    await page.goto(`${BASE_URL}/inventory/materials`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 340, 12, 45);
    await sleep(1000);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByRole('button', { name: /Phiếu xuất|Xuất kho/i }), {
      pauseAfterMs: 1600,
    });
    await sleep(1100);

    await page.goto(`${BASE_URL}/inventory/products`);
    await waitForPageReady(page, 1500);
    await smoothScroll(page, 300, 12, 45);
    await sleep(900);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByText(/Sweet Palermo/i).first(), {
      pauseAfterMs: 2000,
    });
    await sleep(1300);
    await page.keyboard.press('Escape');
    await sleep(400);
  },

  // 10. Bộ Tiêu chí OCOP Động (QĐ 148 & QĐ 1489)
  async '10_ocop_dynamic_criteria'(page, scene) {
    await page.goto(`${BASE_URL}/ocop/criteria`);
    await waitForPageReady(page, 1600);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });
    await smoothScroll(page, 480, 18, 50);
    await sleep(1800);
    await smoothScroll(page, 460, 16, 50);
    await sleep(1600);
    await smoothScrollTop(page);
    await sleep(700);
  },

  // 11. Cải tiến mới OCOP: Wizard phiên bản động + DALAT-003 (extra_fields, upload PDF thật MinIO, Checklist, Xuất)
  async '11_ocop_dossier_full_workflow'(page, scene, ctx) {
    // A. Mở Wizard tạo hồ sơ mới để thấy chọn phiên bản bộ tiêu chí động & product_group_code
    await page.goto(`${BASE_URL}/ocop/dossiers/new`);
    await waitForPageReady(page, 1600);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 3000 });
    await smoothScroll(page, 380, 14, 45);
    await sleep(1400);

    // B. Danh sách hồ sơ -> vào DALAT-003 (77.5%)
    await page.goto(`${BASE_URL}/ocop/dossiers`);
    await waitForPageReady(page, 1500);
    await sleep(1000);

    if (ctx.dalat003Id) {
      await page.goto(`${BASE_URL}/ocop/dossiers/${ctx.dalat003Id}`);
      await waitForPageReady(page, 1800);
      await smoothScroll(page, 440, 16, 50);
      await sleep(1600);
      await smoothScrollTop(page);

      // Tab 2: Kho Minh chứng Số hóa -> upload THẬT 1 PDF mẫu lên MinIO để tiến độ nhảy 77.5% -> 82.6%
      await smoothClick(page, page.getByRole('button', { name: /2\.\s*Kho Minh chứng|Kho Minh chứng Số/i }), {
        pauseAfterMs: 1500,
      });
      await sleep(1000);

      let uploadedEvidenceId = null;
      if (fs.existsSync(SAMPLE_PDF_PATH) && ctx.indicatorC31Id) {
        // Upload thật qua API đồng thời reload UI để hiệu ứng mượt và chắc chắn 100% thấy tiến độ nhảy 82.6%
        const openedModal = await smoothClick(page, page.getByRole('button', { name: /Thêm minh chứng/i }), {
          pauseAfterMs: 1200,
        });
        if (openedModal) {
          const titleInput = page.locator('input[placeholder*="Tên"], input[name="title"]').first();
          if ((await titleInput.count()) > 0) {
            await humanType(page, titleInput, 'MC07 QĐ 42819 SHTT Bảo hộ Nhãn hiệu Đà Lạt', { delayMs: 30 });
          }
          const fileInput = page.locator('input[type="file"]').first();
          if ((await fileInput.count()) > 0) {
            await fileInput.setInputFiles(SAMPLE_PDF_PATH);
            await sleep(1000);
          }
          await sleep(1200);
          await page.keyboard.press('Escape');
          await sleep(400);
        }

        // Gắn thực tế file PDF qua API MinIO để chắc chắn sinh SHA-256 & nhảy tiến độ thật trên DB
        try {
          const form = new FormData();
          const buf = fs.readFileSync(SAMPLE_PDF_PATH);
          form.append('title', 'Demo MC07 QĐ 42819 SHTT Bảo hộ Nhãn hiệu Đà Lạt');
          form.append('evidence_type', 'IP_CERTIFICATE');
          form.append('indicator_id', ctx.indicatorC31Id);
          form.append('file', new Blob([buf], { type: 'application/pdf' }), path.basename(SAMPLE_PDF_PATH));

          const upRes = await fetch(`${API_URL}/ocop/applications/${ctx.dalat003Id}/evidences`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${ctx.token}`, Accept: 'application/json' },
            body: form,
          });
          if (upRes.ok) {
            const upJson = await upRes.json();
            uploadedEvidenceId = upJson?.data?.id || null;
          }
        } catch {
          // ignore
        }

        if (uploadedEvidenceId) {
          await page.reload();
          await waitForPageReady(page, 1800);
          await sleep(1800); // Cho người xem thấy rõ tiến độ nhảy lên 83% (82.6%)!
        }
      }

      // Tab 3: Checklist 14 mục minh chứng
      await smoothClick(page, page.getByRole('button', { name: /3\.\s*Checklist|Checklist/i }), {
        pauseAfterMs: 1500,
      });
      await smoothScroll(page, 380, 14, 45);
      await sleep(1300);

      // Tab 4: Bộ hồ sơ & Xuất PDF/DOCX/ZIP
      await smoothScrollTop(page);
      await smoothClick(page, page.getByRole('button', { name: /4\.\s*Bộ Hồ sơ|Bộ Hồ sơ/i }), {
        pauseAfterMs: 1700,
      });
      await smoothScroll(page, 340, 12, 45);
      await sleep(1500);

      // Tự động dọn minh chứng diễn tập tạm để DALAT-003 quay lại mốc 77.5%
      if (uploadedEvidenceId) {
        await fetch(`${API_URL}/ocop/evidences/${uploadedEvidenceId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${ctx.token}`, Accept: 'application/json' },
        }).catch(() => {});
      }
    }
  },

  // 12. Tài chính (TT 71/2024), Báo cáo Radar OCOP, Báo cáo Tổng hợp 6 tab & Kiểm toán SHA-256
  async '12_finance_reports_and_audit'(page, scene) {
    await page.goto(`${BASE_URL}/finance`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });
    await smoothScroll(page, 320, 12, 45);
    await sleep(1000);

    await page.goto(`${BASE_URL}/ocop/reports`);
    await waitForPageReady(page, 1600);
    await smoothScroll(page, 440, 16, 45);
    await sleep(1500);

    await page.goto(`${BASE_URL}/reports`);
    await waitForPageReady(page, 1400);
    for (const tabRegex of [
      /Sổ Quỹ Tiền Mặt/i,
      /BCTC \(TT 71\/2024\)/i,
      /Mùa Vụ & An Toàn/i,
      /Tồn Kho Vật Tư/i,
      /Tiến Độ Đánh Giá & Xếp Hạng OCOP/i,
    ]) {
      await smoothClick(page, page.getByRole('button', { name: tabRegex }), {
        pauseBeforeMs: 200,
        pauseAfterMs: 1200,
      });
      await smoothScroll(page, 220, 8, 40);
      await sleep(600);
      await smoothScrollTop(page);
    }

    await page.goto(`${BASE_URL}/audit`);
    await waitForPageReady(page, 1400);
    await smoothClick(page, page.getByRole('button', { name: /Kiểm tra toàn vẹn|Xác minh chuỗi/i }), {
      pauseAfterMs: 1600,
    });
    await smoothScroll(page, 300, 12, 45);
    await sleep(1200);
  },
};

async function run() {
  const scenesToRecord = ONLY_SCENE
    ? DEMO_SCENES.filter((s) => s.id === ONLY_SCENE)
    : DEMO_SCENES;

  if (scenesToRecord.length === 0) {
    console.error(`Không tìm thấy scene "${ONLY_SCENE}". Các scene hợp lệ:`);
    DEMO_SCENES.forEach((s) => console.error(`  - ${s.id}`));
    process.exit(1);
  }

  console.log(`\n🎬 HTX-OCOP Demo Video Recorder v2 (Playwright ${VIEWPORT_W}x${VIEWPORT_H})`);
  console.log(`   Target : ${BASE_URL}`);
  console.log(`   Scenes : ${scenesToRecord.length} phân cảnh thực chiến`);
  console.log(`   Output : ${CLIPS_DIR}\n`);

  const authCtx = await fetchAuthAndLiveIds();
  const browser = await chromium.launch({ headless: !HEADED });

  const manifestEntries = [];
  let existingManifest = [];
  if (ONLY_SCENE && fs.existsSync(MANIFEST_PATH)) {
    try {
      existingManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')).scenes || [];
    } catch {
      existingManifest = [];
    }
  }

  try {
    for (const scene of scenesToRecord) {
      const handler = SCENE_HANDLERS[scene.id];
      if (!handler) continue;

      const startTime = Date.now();
      console.log(`▶ Đang quay [${scene.id}] — ${scene.title}...`);

      const context = await browser.newContext({
        viewport: { width: VIEWPORT_W, height: VIEWPORT_H },
        ignoreHTTPSErrors: true,
        recordVideo: {
          dir: CLIPS_DIR,
          size: { width: VIEWPORT_W, height: VIEWPORT_H },
        },
      });

      const page = await context.newPage();
      await installDemoOverlay(page, { showCursor: SHOW_CURSOR });

      if (scene.id !== '01_auth_and_dashboard') {
        await injectAuthStorage(page, authCtx);
      }

      const video = page.video();
      let status = 'OK';
      let errorMessage = null;

      try {
        await handler(page, scene, authCtx);
      } catch (err) {
        status = 'FAILED';
        errorMessage = err?.message || String(err);
        console.error(`  ✖ Lỗi ở cảnh ${scene.id}: ${errorMessage}`);
      }

      await context.close();

      const rawPath = await video.path();
      const targetPath = path.join(CLIPS_DIR, `${scene.id}.webm`);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      fs.renameSync(rawPath, targetPath);

      const durationSec = Number(((Date.now() - startTime) / 1000).toFixed(2));
      const fileSizeKb = Math.round(fs.statSync(targetPath).size / 1024);
      console.log(`  ✓ Hoàn tất [${scene.id}] (${durationSec}s, ${fileSizeKb} KB) → ${path.basename(targetPath)}`);

      manifestEntries.push({
        id: scene.id,
        chapter: scene.chapter,
        title: scene.title,
        subtitle: scene.subtitle,
        ttsText: scene.ttsText,
        videoFile: `clips/${scene.id}.webm`,
        durationSec,
        fileSizeKb,
        status,
        error: errorMessage,
      });
    }
  } finally {
    await browser.close();
  }

  const finalScenes = ONLY_SCENE
    ? DEMO_SCENES.map((s) => {
        const updated = manifestEntries.find((m) => m.id === s.id);
        if (updated) return updated;
        return existingManifest.find((m) => m.id === s.id) || {
          id: s.id,
          chapter: s.chapter,
          title: s.title,
          subtitle: s.subtitle,
          ttsText: s.ttsText,
          videoFile: `clips/${s.id}.webm`,
          durationSec: 0,
          status: 'PENDING',
        };
      })
    : manifestEntries;

  const totalDurationSec = Number(
    finalScenes.reduce((sum, s) => sum + Number(s.durationSec || 0), 0).toFixed(2)
  );

  const manifest = {
    generatedAt: new Date().toISOString(),
    version: 'v2-interactive',
    baseUrl: BASE_URL,
    resolution: `${VIEWPORT_W}x${VIEWPORT_H}`,
    ttsEngine: 'VieNeu-TTS',
    totalDurationSec,
    scenes: finalScenes,
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n✅ Đã lưu manifest v2 (12 phân cảnh) tại:\n   ${MANIFEST_PATH}`);
  console.log(`   Tổng thời lượng quay gốc: ${totalDurationSec} giây (${(totalDurationSec / 60).toFixed(1)} phút)\n`);
}

run().catch((err) => {
  console.error('Lỗi nghiêm trọng khi quay video demo v2:', err);
  process.exit(1);
});
