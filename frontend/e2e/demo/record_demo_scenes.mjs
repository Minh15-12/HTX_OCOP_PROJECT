/**
 * Kịch bản Playwright tự động quay video demo Full HD 1080p toàn bộ hệ thống HTX-OCOP.
 *
 * Cách chạy (từ thư mục frontend/):
 *   npm run demo:record
 *   node e2e/demo/record_demo_scenes.mjs --scene=07_ocop_dossier_and_evidence_demo
 *   node e2e/demo/record_demo_scenes.mjs --headed --resolution=1280x720
 *   node e2e/demo/record_demo_scenes.mjs --no-banner --interactive-upload
 *
 * Đầu ra:
 *   - frontend/e2e/demo/output/clips/<scene_id>.webm
 *   - frontend/e2e/demo/output/timeline_manifest.json (dùng trực tiếp cho VieNeu-TTS & FFmpeg/HyperFrames)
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
const INTERACTIVE_UPLOAD = hasFlag('--interactive-upload');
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
 * Định nghĩa hành động cho từng phân cảnh (9 phân cảnh phủ trọn toàn bộ phân hệ trong phạm vi).
 */
const SCENE_HANDLERS = {
  async '01_auth_and_dashboard'(page, scene) {
    await page.goto(`${BASE_URL}/auth/login`);
    await waitForPageReady(page, 1000);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2400 });

    const userInput = page.locator('input[placeholder*="admin_htx"], input[type="text"]').first();
    const passInput = page.locator('input[type="password"]').first();
    await humanType(page, userInput, USERNAME, { delayMs: 65 });
    await sleep(300);
    await humanType(page, passInput, PASSWORD, { delayMs: 55 });
    await sleep(450);

    await smoothClick(page, page.getByRole('button', { name: /Đăng nhập/i }), {
      pauseBeforeMs: 300,
      pauseAfterMs: 1800,
    });
    await waitForPageReady(page, 1500);

    await smoothScroll(page, 520, 18, 55);
    await sleep(1600);
    await smoothScrollTop(page);

    await smoothClick(page, page.getByRole('button', { name: /Trung tâm Tác nghiệp/i }), {
      pauseAfterMs: 1800,
    });
    await smoothScroll(page, 380, 14, 55);
    await sleep(1400);
  },

  async '02_cooperative_members_capital'(page, scene) {
    await page.goto(`${BASE_URL}/cooperative`);
    await waitForPageReady(page, 1200);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 420, 16, 50);
    await sleep(1200);

    await page.goto(`${BASE_URL}/members`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 340, 14, 50);
    await sleep(900);
    await smoothScrollTop(page);
    // Mở xem chi tiết 1 xã viên đầu tiên nếu có nút mắt/chi tiết
    await smoothClick(page, page.locator('tbody tr').first().locator('button').first(), {
      pauseAfterMs: 1600,
    });
    await page.keyboard.press('Escape');
    await sleep(500);

    await page.goto(`${BASE_URL}/capital`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 360, 14, 50);
    await sleep(1200);

    await page.goto(`${BASE_URL}/profit-distribution`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 360, 14, 50);
    await sleep(1200);
  },

  async '03_agriculture_webgis_seasons'(page, scene) {
    await page.goto(`${BASE_URL}/agriculture/plots`);
    await waitForPageReady(page, 2200);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });
    await smoothScroll(page, 380, 16, 55);
    await sleep(1600);

    await page.goto(`${BASE_URL}/agriculture/seasons`);
    await waitForPageReady(page, 1500);
    await smoothScroll(page, 420, 16, 50);
    await sleep(1400);

    await page.goto(`${BASE_URL}/agriculture/agrochemical-catalog`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 360, 14, 50);
    await sleep(1300);
  },

  async '04_vietgap_logs_and_harvest_qr'(page, scene, ctx) {
    await page.goto(`${BASE_URL}/agriculture/field-entry`);
    await waitForPageReady(page, 1300);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 320, 12, 50);
    await sleep(1100);

    await page.goto(`${BASE_URL}/agriculture/logs`);
    await waitForPageReady(page, 1500);
    await smoothScroll(page, 420, 16, 50);
    await sleep(1500);

    await page.goto(`${BASE_URL}/agriculture/harvests`);
    await waitForPageReady(page, 1500);
    await smoothScroll(page, 380, 14, 50);
    await sleep(1400);

    if (ctx.sampleLotCode) {
      await page.goto(`${BASE_URL}/trace/${encodeURIComponent(ctx.sampleLotCode)}`);
      await waitForPageReady(page, 1800);
      await smoothScroll(page, 560, 20, 55);
      await sleep(1800);
    }
  },

  async '05_inventory_fefo_and_products'(page, scene) {
    await page.goto(`${BASE_URL}/inventory/materials`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 420, 16, 50);
    await sleep(1500);

    await page.goto(`${BASE_URL}/inventory/products`);
    await waitForPageReady(page, 1500);
    await smoothScroll(page, 320, 12, 50);
    await sleep(1000);
    await smoothScrollTop(page);
    await smoothClick(page, page.getByText(/Sweet Palermo/i).first(), {
      pauseAfterMs: 1800,
    });
    await sleep(1200);
    await page.keyboard.press('Escape');
    await sleep(400);
  },

  async '06_ocop_dynamic_criteria'(page, scene) {
    await page.goto(`${BASE_URL}/ocop/criteria`);
    await waitForPageReady(page, 1600);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });
    await smoothScroll(page, 520, 20, 55);
    await sleep(1800);
    await smoothScroll(page, 480, 18, 55);
    await sleep(1600);
    await smoothScrollTop(page);
    await sleep(800);
  },

  async '07_ocop_dossier_and_evidence_demo'(page, scene, ctx) {
    await page.goto(`${BASE_URL}/ocop/dossiers`);
    await waitForPageReady(page, 1600);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2800 });
    await smoothScroll(page, 340, 14, 50);
    await sleep(1400);

    if (ctx.dalat003Id) {
      await page.goto(`${BASE_URL}/ocop/dossiers/${ctx.dalat003Id}`);
      await waitForPageReady(page, 1800);
      await smoothScroll(page, 480, 18, 55);
      await sleep(1500);
      await smoothScrollTop(page);

      // Tab 2: Kho Minh chứng số
      await smoothClick(page, page.getByRole('button', { name: /Kho Minh chứng|Minh chứng/i }), {
        pauseAfterMs: 1500,
      });
      await smoothScroll(page, 320, 14, 50);
      await sleep(1200);

      // Tùy chọn diễn tập upload thật 1 PDF mẫu rồi tự xóa khôi phục lại 77.5%
      let uploadedEvidenceId = null;
      if (INTERACTIVE_UPLOAD && fs.existsSync(SAMPLE_PDF_PATH)) {
        const opened = await smoothClick(
          page,
          page.getByRole('button', { name: /Thêm minh chứng|Tải lên minh chứng/i }),
          { pauseAfterMs: 1000 }
        );
        if (opened) {
          const titleInput = page.locator('input[placeholder*="Tên"], input[name="title"]').first();
          if ((await titleInput.count()) > 0) {
            await humanType(page, titleInput, 'Demo QĐ 42819 SHTT Bảo hộ Nhãn hiệu Đà Lạt', { delayMs: 40 });
          }
          const fileInput = page.locator('input[type="file"]').first();
          if ((await fileInput.count()) > 0) {
            await fileInput.setInputFiles(SAMPLE_PDF_PATH);
            await sleep(900);
          }
          const respPromise = page
            .waitForResponse(
              (r) => r.url().includes('/evidences') && r.request().method() === 'POST' && r.status() < 300,
              { timeout: 10000 }
            )
            .catch(() => null);
          await smoothClick(page, page.getByRole('button', { name: /Lưu|Tải lên|Xác nhận/i }).last(), {
            pauseAfterMs: 1800,
          });
          const resp = await respPromise;
          if (resp) {
            try {
              const json = await resp.json();
              uploadedEvidenceId = json?.data?.id || null;
            } catch {
              // ignore
            }
          }
        }
      }

      // Tab 3: Checklist hồ sơ
      await smoothClick(page, page.getByRole('button', { name: /Checklist/i }), {
        pauseAfterMs: 1500,
      });
      await smoothScroll(page, 380, 14, 50);
      await sleep(1400);

      // Khôi phục minh chứng diễn tập tạm để giữ nguyên mốc 77.5% cho demo trực tiếp
      if (uploadedEvidenceId) {
        await fetch(`${API_URL}/ocop/evidences/${uploadedEvidenceId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${ctx.token}`, Accept: 'application/json' },
        }).catch(() => {});
      }
    }

    await page.goto(`${BASE_URL}/ocop/evidences`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 360, 14, 50);
    await sleep(1300);
  },

  async '08_finance_and_reports'(page, scene) {
    await page.goto(`${BASE_URL}/finance`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothScroll(page, 400, 16, 50);
    await sleep(1300);

    await page.goto(`${BASE_URL}/ocop/reports`);
    await waitForPageReady(page, 1700);
    await smoothScroll(page, 480, 18, 55);
    await sleep(1600);

    await page.goto(`${BASE_URL}/reports`);
    await waitForPageReady(page, 1500);

    const reportTabs = [
      /Sổ Quỹ Tiền Mặt/i,
      /BCTC \(TT 71\/2024\)/i,
      /Mùa Vụ & An Toàn/i,
      /Tồn Kho Vật Tư/i,
      /Tiến Độ Đánh Giá & Xếp Hạng OCOP/i,
    ];
    for (const tabRegex of reportTabs) {
      await smoothClick(page, page.getByRole('button', { name: tabRegex }), {
        pauseBeforeMs: 250,
        pauseAfterMs: 1400,
      });
      await smoothScroll(page, 260, 10, 40);
      await sleep(700);
      await smoothScrollTop(page);
    }
  },

  async '09_audit_and_settings'(page, scene) {
    await page.goto(`${BASE_URL}/audit`);
    await waitForPageReady(page, 1500);
    await showChapterBanner(page, scene.chapter, scene.title, { enabled: SHOW_BANNER, durationMs: 2600 });
    await smoothClick(page, page.getByRole('button', { name: /Kiểm tra toàn vẹn|Xác minh chuỗi/i }), {
      pauseAfterMs: 1600,
    });
    await smoothScroll(page, 380, 14, 50);
    await sleep(1400);

    await page.goto(`${BASE_URL}/system/settings`);
    await waitForPageReady(page, 1400);
    await smoothScroll(page, 360, 14, 50);
    await sleep(1400);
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

  console.log(`\n🎬 HTX-OCOP Demo Video Recorder (Playwright ${VIEWPORT_W}x${VIEWPORT_H})`);
  console.log(`   Target : ${BASE_URL}`);
  console.log(`   Scenes : ${scenesToRecord.length} phân cảnh`);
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

      // Các scene 02..09 inject sẵn phiên đăng nhập để vào thẳng phân hệ không mất thời gian gõ lại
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

  // Merge manifest nếu chỉ quay lại 1 scene lẻ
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
    baseUrl: BASE_URL,
    resolution: `${VIEWPORT_W}x${VIEWPORT_H}`,
    ttsEngine: 'VieNeu-TTS',
    totalDurationSec,
    scenes: finalScenes,
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n✅ Đã lưu manifest kịch bản + lời bình VieNeu-TTS tại:\n   ${MANIFEST_PATH}`);
  console.log(`   Tổng thời lượng đã quay: ${totalDurationSec} giây (${(totalDurationSec / 60).toFixed(1)} phút)\n`);
}

run().catch((err) => {
  console.error('Lỗi nghiêm trọng khi quay video demo:', err);
  process.exit(1);
});
