/**
 * Kịch bản Playwright v3 — DEMO THỰC THI THẬT 100% TOÀN HỆ THỐNG (14 phân cảnh, Full HD 1080p).
 *
 * Nguyên tắc vàng của bản v3:
 * - KHÔNG bấm Escape hủy form giả vờ, KHÔNG gọi API ngầm thay thao tác người dùng!
 * - Mọi nghiệp vụ trọng tâm (Kế toán Thu/Chi -> Duyệt -> Ghi sổ, Góp vốn, Tải lên PDF OCOP -> MinIO -> SHA-256,
 *   Xác minh chuỗi băm Audit SHA-256, Lọc kênh quỹ báo cáo...) đều bấm nút THẬT ngay trên giao diện và chờ
 *   kết quả thật hiển thị trên màn hình.
 * - Sau khi kết thúc quay, chạy lệnh khôi phục CSDL từ bản sao lưu /tmp/htx_ocop_pre_demo_v3.dump.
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

  return {
    token,
    user,
    cooperative,
    sampleLotCode: firstHarvest?.lot_code || null,
    dalat003Id: dalat003?.id || null,
  };
}

async function injectAuthStorage(page, auth) {
  await page.addInitScript(({ token, user, cooperative }) => {
    localStorage.setItem('htx_ocop_token', token);
    if (user) localStorage.setItem('htx_ocop_user', JSON.stringify(user));
    if (cooperative) localStorage.setItem('htx_ocop_cooperative', JSON.stringify(cooperative));
  }, auth);
}

/**
 * Helper thực hiện trọn vòng đời Phiếu Thu/Chi THẬT trên giao diện CashbookTab:
 * Lập Phiếu Nháp -> bấm Duyệt -> bấm Ghi sổ.
 */
async function createApproveAndPostVoucher(page, { type, amount, paymentMethod, partnerName, description }) {
  const opened = await smoothClick(page, page.getByRole('button', { name: /Lập phiếu Thu \/ Chi/i }), {
    pauseAfterMs: 900,
  });
  if (!opened) return false;

  const modal = page.locator('form').filter({ hasText: /Lưu Phiếu Nháp/i }).first();
  // Loại phiếu
  await modal.locator('select').first().selectOption(type);
  await sleep(300);

  // Số tiền
  const amountInput = modal.locator('input[type="number"]').first();
  await amountInput.click();
  await amountInput.fill(String(amount));
  await sleep(300);

  // Kênh quỹ
  const paySelect = modal.locator('select').filter({ hasText: /TK 112/i }).first();
  await paySelect.selectOption(paymentMethod);
  await sleep(300);

  // Đối tác
  const partnerInput = modal.locator('input[placeholder*="Tên xã viên"]').first();
  await humanType(page, partnerInput, partnerName, { delayMs: 28 });

  // Diễn giải
  const descArea = modal.locator('textarea').first();
  await humanType(page, descArea, description, { delayMs: 22 });
  await sleep(700);

  // Submit Lưu Phiếu Nháp
  await smoothClick(page, modal.getByRole('button', { name: /Lưu Phiếu Nháp/i }), {
    pauseAfterMs: 2000,
  });

  // Duyệt trên đúng dòng vừa tạo
  const row = page.locator('tbody tr').filter({ hasText: partnerName }).first();
  if ((await row.count()) > 0) {
    await row.scrollIntoViewIfNeeded().catch(() => {});
    await sleep(600);
    await smoothClick(page, row.getByRole('button', { name: /^Duyệt$/i }), { pauseAfterMs: 1800 });
    await smoothClick(page, row.getByRole('button', { name: /^Ghi sổ$/i }), { pauseAfterMs: 2200 });
  }
  return true;
}

const SCENE_HANDLERS = {
  // 1. Đăng nhập RBAC & Dashboard
  async '01_auth_and_dashboard'(page, scene) {
    await page.goto(`${BASE_URL}/auth/login`);
    await waitForPageReady(page, 900);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });

    const userInput = page.locator('input[placeholder*="admin_htx"], input[type="text"]').first();
    const passInput = page.locator('input[type="password"]').first();
    await humanType(page, userInput, USERNAME, { delayMs: 50 });
    await sleep(200);
    await humanType(page, passInput, PASSWORD, { delayMs: 40 });
    await smoothClick(page, page.getByRole('button', { name: /Đăng nhập/i }), {
      pauseBeforeMs: 250,
      pauseAfterMs: 1800,
    });
    await waitForPageReady(page, 1400);

    await smoothScroll(page, 460, 14, 45);
    await sleep(1200);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByRole('button', { name: /Trung tâm Tác nghiệp/i }), {
      pauseAfterMs: 1800,
    });
    await sleep(1000);
  },

  // 2. Xã viên & Ghi nhận Góp vốn thật (Wizard 3 bước)
  async '02_members_and_capital_real'(page, scene) {
    await page.goto(`${BASE_URL}/members`);
    await waitForPageReady(page, 1200);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2500 });

    const typeSelect = page.locator('select').filter({ hasText: /Chính thức/i }).first();
    if ((await typeSelect.count()) > 0) {
      await typeSelect.selectOption('CHINH_THUC').catch(() => {});
      await sleep(900);
      await typeSelect.selectOption('ALL').catch(() => {});
      await sleep(600);
    }

    await smoothClick(page, page.locator('tbody tr').first().locator('button').first(), {
      pauseAfterMs: 1400,
    });
    await page.keyboard.press('Escape');
    await sleep(500);

    // Chuyển sang Sổ vốn điều lệ và thao tác thật Wizard 3 bước Ghi nhận góp vốn
    await page.goto(`${BASE_URL}/capital`);
    await waitForPageReady(page, 1300);
    await sleep(800);

    const openedCap = await smoothClick(
      page,
      page.getByRole('button', { name: /Ghi nhận góp vốn|Nộp vốn/i }),
      { pauseAfterMs: 1000 }
    );
    if (openedCap) {
      // Bước 1: Chọn hình thức Chuyển khoản -> Tiếp tục
      await smoothClick(page, page.getByText(/Chuyển khoản/i).first(), { pauseAfterMs: 500 });
      await smoothClick(page, page.getByRole('button', { name: /Tiếp tục|Bước tiếp/i }), { pauseAfterMs: 900 });

      // Bước 2: Nhập số tiền góp vốn 20.000.000 ₫ -> Tiếp tục
      const capAmount = page.locator('form input[type="number"]').first();
      if ((await capAmount.count()) > 0) {
        await capAmount.fill('20000000');
        await sleep(500);
      }
      await smoothClick(page, page.getByRole('button', { name: /Tiếp tục|Bước tiếp/i }), { pauseAfterMs: 900 });

      // Bước 3: Bấm Xác nhận / Lưu THẬT!
      await sleep(800);
      await smoothClick(page, page.getByRole('button', { name: /Xác nhận|Ghi nhận|Hoàn tất|Lưu/i }).last(), {
        pauseAfterMs: 2200,
      });
    }
    await sleep(1200);
  },

  // 3. Vùng trồng & Bản đồ Vệ tinh WebGIS
  async '03_farm_plots_webgis_real'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/plots`);
    await waitForPageReady(page, 1800);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2500 });

    await smoothClick(page, page.getByRole('button', { name: /Bản Đồ Số GIS|Bản đồ/i }), {
      pauseAfterMs: 1800,
    });
    await smoothClick(page, page.getByRole('button', { name: /Vệ tinh Google HD|Vệ tinh/i }), {
      pauseAfterMs: 2000,
    });
    await smoothClick(page, page.getByRole('button', { name: /Cách ly PHI/i }), {
      pauseAfterMs: 1500,
    });
    await smoothClick(page, page.getByRole('button', { name: /Tất cả \(/i }), {
      pauseAfterMs: 1300,
    });

    const zoomIn = page.locator('.leaflet-control-zoom-in').first();
    if ((await zoomIn.count()) > 0) {
      await smoothClick(page, zoomIn, { pauseAfterMs: 800 });
      await smoothClick(page, zoomIn, { pauseAfterMs: 1000 });
    }
    const shape = page.locator('.leaflet-overlay-pane path').first();
    if ((await shape.count()) > 0) {
      await smoothClick(page, shape, { pauseAfterMs: 1800 });
    }
    await sleep(800);
  },

  // 4. Kế hoạch mùa vụ & Kho thuốc BVTV
  async '04_seasons_and_agrochemicals'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/seasons`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });
    await smoothScroll(page, 380, 14, 45);
    await sleep(1200);

    await page.goto(`${BASE_URL}/agriculture/agrochemical-catalog`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 360, 14, 45);
    await sleep(1200);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByRole('button', { name: /Tương thích|Phối trộn/i }), {
      pauseAfterMs: 1400,
    });
  },

  // 5. Tác nghiệp ngoài đồng -> Hậu kiểm Nhật ký PHI (ICS)
  async '05_field_entry_and_ics_approve'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/field-entry`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2500 });

    const firstSelect = page.locator('select').first();
    if ((await firstSelect.count()) > 0 && (await firstSelect.locator('option').count()) > 1) {
      await firstSelect.selectOption({ index: 1 }).catch(() => {});
      await sleep(700);
    }
    await smoothClick(page, page.getByRole('button', { name: /Bón phân|Tưới/i }), {
      pauseAfterMs: 1000,
    });
    const noteArea = page.locator('textarea').first();
    if ((await noteArea.count()) > 0) {
      await humanType(page, noteArea, 'Demo thực tế: Bổ sung dinh dưỡng hữu cơ theo chuẩn VietGAP.', {
        delayMs: 25,
      });
    }
    await sleep(1000);

    // Chuyển sang Hậu kiểm Nhật ký & PHI
    await page.goto(`${BASE_URL}/agriculture/logs`);
    await waitForPageReady(page, 1400);
    await smoothClick(page, page.getByRole('button', { name: /Chờ hậu kiểm|Chờ duyệt/i }), {
      pauseAfterMs: 1400,
    });
    await smoothScroll(page, 280, 10, 40);

    // Mở chi tiết phiếu đầu tiên để xem GPS/PHI và thử bấm Duyệt thật
    await smoothClick(page, page.locator('tbody tr').first().locator('button').first(), {
      pauseAfterMs: 1600,
    });
    const approveBtn = page.getByRole('button', { name: /Phê duyệt|Duyệt nhật ký|Chấp thuận/i }).first();
    if ((await approveBtn.count()) > 0) {
      await smoothClick(page, approveBtn, { pauseAfterMs: 1800 });
    }
    await sleep(1200);
  },

  // 6. Thu hoạch, Lô tem GS1 & Truy xuất QR công khai
  async '06_harvest_gs1_and_public_qr'(page, scene, ctx) {
    await page.goto(`${BASE_URL}/agriculture/harvests`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });
    await smoothScroll(page, 280, 10, 40);
    await sleep(900);

    const qrOpened = await smoothClick(
      page,
      page.locator('tbody tr').first().getByRole('button', { name: /QR|Tem|GS1/i }).first(),
      { pauseAfterMs: 1600 }
    );
    if (qrOpened) {
      await sleep(1000);
      await page.keyboard.press('Escape');
      await sleep(400);
    }

    if (ctx.sampleLotCode) {
      await page.goto(`${BASE_URL}/trace/${encodeURIComponent(ctx.sampleLotCode)}`);
      await waitForPageReady(page, 1600);
      await smoothScroll(page, 500, 16, 45);
      await sleep(1500);
    }
  },

  // 7. Kho Vật tư FEFO & Sản phẩm OCOP gắn mã nhóm SP01
  async '07_inventory_fefo_and_products'(page, scene) {
    await page.goto(`${BASE_URL}/inventory/materials`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });
    await smoothScroll(page, 280, 10, 40);
    await sleep(800);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByRole('button', { name: /Phiếu xuất|Xuất kho/i }), {
      pauseAfterMs: 1500,
    });
    await sleep(1000);

    await page.goto(`${BASE_URL}/inventory/products`);
    await waitForPageReady(page, 1400);
    await smoothClick(page, page.getByText(/Sweet Palermo/i).first(), {
      pauseAfterMs: 1800,
    });
    await sleep(1000);
    await page.keyboard.press('Escape');
    await sleep(400);
  },

  // 8. KẾ TOÁN THU CHI THẬT: Lập Nháp -> Duyệt -> Ghi sổ (Cả Thu 15tr & Chi 5tr!)
  async '08_finance_real_income_expense'(page, scene) {
    await page.goto(`${BASE_URL}/finance`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await sleep(1000);

    // 1. Phiếu THU thật 15.000.000 ₫ qua TK 112
    await createApproveAndPostVoucher(page, {
      type: 'INCOME',
      amount: 15000000,
      paymentMethod: 'BANK_TRANSFER',
      partnerName: 'Siêu thị Nông sản Sạch Đà Lạt (Demo)',
      description: 'Thu tiền bán lô ớt chuông Sweet Palermo loại A theo hợp đồng bao tiêu',
    });

    await sleep(1200);

    // 2. Phiếu CHI thật 5.000.000 ₫ bằng tiền mặt TK 111
    await createApproveAndPostVoucher(page, {
      type: 'EXPENSE',
      amount: 5000000,
      paymentMethod: 'CASH',
      partnerName: 'Trung tâm Kiểm nghiệm Quatest (Demo)',
      description: 'Chi phí kiểm nghiệm dư lượng thuốc BVTV chuẩn ISO 17025 phục vụ hồ sơ OCOP',
    });

    await sleep(1600);
  },

  // 9. Công nợ, Sổ Nhật ký chung, BCTC (B01-B02-B03) & Phân phối thặng dư
  async '09_finance_debts_journal_bctc'(page, scene) {
    await page.goto(`${BASE_URL}/finance`);
    await waitForPageReady(page, 1400);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2500 });

    for (const tabRegex of [/Nhật ký chung|Sổ cái/i, /Công nợ/i, /Sổ kế toán|Sổ quỹ/i]) {
      await smoothClick(page, page.getByRole('button', { name: tabRegex }).first(), {
        pauseBeforeMs: 200,
        pauseAfterMs: 1400,
      });
      await smoothScroll(page, 260, 10, 40);
      await sleep(700);
      await smoothScrollTop(page);
    }

    await page.goto(`${BASE_URL}/profit-distribution`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 380, 14, 45);
    await sleep(1300);
  },

  // 10. Bộ tiêu chí OCOP động (QĐ 148 & QĐ 1489)
  async '10_ocop_dynamic_criteria'(page, scene) {
    await page.goto(`${BASE_URL}/ocop/criteria`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2500 });
    await smoothScroll(page, 460, 16, 45);
    await sleep(1500);
    await smoothScroll(page, 440, 16, 45);
    await sleep(1300);
  },

  // 11. OCOP DALAT-003: Tải lên PDF MC07 THẬT qua MODAL UI (KHÔNG gọi API ngầm!)
  async '11_ocop_real_upload_ui'(page, scene, ctx) {
    await page.goto(`${BASE_URL}/ocop/dossiers/new`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 300, 12, 45);
    await sleep(1000);

    if (ctx.dalat003Id) {
      await page.goto(`${BASE_URL}/ocop/dossiers/${ctx.dalat003Id}`);
      await waitForPageReady(page, 1700);
      await sleep(1000);

      // Tab 2: Kho Minh chứng Số hóa
      await smoothClick(page, page.getByRole('button', { name: /2\.\s*Kho Minh chứng|Kho Minh chứng Số/i }), {
        pauseAfterMs: 1400,
      });

      // Bấm Thêm minh chứng -> chọn chỉ tiêu TC-C.3.1 -> điền tên -> chọn file PDF -> BẤM LƯU MINH CHỨNG THẬT!
      const openedModal = await smoothClick(page, page.getByRole('button', { name: /Thêm minh chứng/i }), {
        pauseAfterMs: 1000,
      });
      if (openedModal && fs.existsSync(SAMPLE_PDF_PATH)) {
        const modal = page.locator('form').filter({ hasText: /Lưu minh chứng/i }).first();

        // Chọn chỉ tiêu TC-C.3.1
        const indSelect = modal.locator('select').first();
        const opts = await indSelect.locator('option').allTextContents();
        const c31Idx = opts.findIndex((t) => t.includes('TC-C.3.1'));
        if (c31Idx >= 0) {
          await indSelect.selectOption({ index: c31Idx });
          await sleep(400);
        }

        // Chọn loại minh chứng IP_CERTIFICATE
        const typeSelect = modal.locator('select').nth(1);
        await typeSelect.selectOption('IP_CERTIFICATE').catch(() => {});
        await sleep(300);

        // Nhập tên tài liệu
        const titleInput = modal.locator('input[type="text"]').first();
        await humanType(page, titleInput, 'MC07 QĐ 42819 SHTT Bảo hộ Nhãn hiệu Đà Lạt', { delayMs: 22 });

        // Đính kèm tệp PDF thật
        const fileInput = modal.locator('input[type="file"]').first();
        await fileInput.setInputFiles(SAMPLE_PDF_PATH);
        await sleep(1000);

        // Bấm nút LƯU MINH CHỨNG THẬT trên UI!
        await smoothClick(page, modal.getByRole('button', { name: /Lưu minh chứng/i }), {
          pauseAfterMs: 3200,
        });
      }

      // Cuộn lên đầu để thấy rõ thanh tiến độ nhảy THẬT từ 77% -> 82% (10/11 minh chứng)!
      await smoothScrollTop(page);
      await sleep(2200);
    }
  },

  // 12. Checklist 14 mục minh chứng & Xuất Bộ hồ sơ PDF/DOCX/ZIP
  async '12_ocop_checklist_and_export'(page, scene, ctx) {
    if (ctx.dalat003Id) {
      await page.goto(`${BASE_URL}/ocop/dossiers/${ctx.dalat003Id}`);
      await waitForPageReady(page, 1600);
      await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });

      await smoothClick(page, page.getByRole('button', { name: /3\.\s*Checklist|Checklist/i }), {
        pauseAfterMs: 1500,
      });
      await smoothScroll(page, 380, 14, 45);
      await sleep(1300);

      await smoothScrollTop(page);
      await smoothClick(page, page.getByRole('button', { name: /4\.\s*Bộ Hồ sơ|Bộ Hồ sơ/i }), {
        pauseAfterMs: 1600,
      });
      await smoothScroll(page, 340, 12, 45);
      await sleep(1600);
    }
  },

  // 13. Báo cáo sẵn sàng OCOP (Radar) & Trung tâm Báo cáo 6 Tab (lọc kênh TK 112 thật)
  async '13_reports_all_6_tabs'(page, scene) {
    await page.goto(`${BASE_URL}/ocop/reports`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });
    await smoothScroll(page, 420, 14, 45);
    await sleep(1200);

    await page.goto(`${BASE_URL}/reports`);
    await waitForPageReady(page, 1400);

    // Tab 2: Sổ quỹ & thử lọc kênh TK 112
    await smoothClick(page, page.getByRole('button', { name: /Sổ Quỹ Tiền Mặt/i }), {
      pauseAfterMs: 1200,
    });
    const channelSelect = page.locator('select[aria-label="Lọc kênh quỹ"]').first();
    if ((await channelSelect.count()) > 0) {
      await channelSelect.selectOption('BANK_112').catch(() => {});
      await sleep(1200);
      await channelSelect.selectOption('ALL').catch(() => {});
      await sleep(600);
    }

    for (const tabRegex of [/BCTC \(TT 71\/2024\)/i, /Mùa Vụ & An Toàn/i, /Tồn Kho Vật Tư/i, /Tiến Độ Đánh Giá & Xếp Hạng OCOP/i]) {
      await smoothClick(page, page.getByRole('button', { name: tabRegex }), {
        pauseBeforeMs: 180,
        pauseAfterMs: 1100,
      });
      await sleep(500);
    }
  },

  // 14. Xác minh toàn vẹn chuỗi băm Kiểm toán SHA-256 & Cài đặt hệ thống
  async '14_audit_verify_and_settings'(page, scene) {
    await page.goto(`${BASE_URL}/audit`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2500 });
    await smoothClick(page, page.getByRole('button', { name: /Kiểm tra toàn vẹn|Xác minh chuỗi/i }), {
      pauseAfterMs: 2200,
    });
    await smoothScroll(page, 360, 14, 45);
    await sleep(1400);

    await page.goto(`${BASE_URL}/system/settings`);
    await waitForPageReady(page, 1300);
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

  console.log(`\n🎬 HTX-OCOP Demo Video Recorder v3 — REAL EXECUTION (${VIEWPORT_W}x${VIEWPORT_H})`);
  console.log(`   Target : ${BASE_URL}`);
  console.log(`   Scenes : ${scenesToRecord.length} phân cảnh thao tác thật`);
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
    version: 'v3-real-execution',
    baseUrl: BASE_URL,
    resolution: `${VIEWPORT_W}x${VIEWPORT_H}`,
    ttsEngine: 'VieNeu-TTS',
    totalDurationSec,
    scenes: finalScenes,
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n✅ Đã lưu manifest v3 (14 phân cảnh thao tác thật) tại:\n   ${MANIFEST_PATH}`);
  console.log(`   Tổng thời lượng quay gốc: ${totalDurationSec} giây (${(totalDurationSec / 60).toFixed(1)} phút)\n`);
}

run().catch((err) => {
  console.error('Lỗi nghiêm trọng khi quay video demo v3:', err);
  process.exit(1);
});
