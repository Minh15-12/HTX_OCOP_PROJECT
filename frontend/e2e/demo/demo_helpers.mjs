/**
 * Các hàm tiện ích điều khiển trình duyệt mượt như người thật khi quay video demo bằng Playwright.
 */

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Gắn con trỏ ảo mượt + hiệu ứng sóng khi click (tùy chọn) và banner tiêu đề chương nhỏ gọn.
 */
export async function installDemoOverlay(page, { showCursor = true } = {}) {
  await page.addInitScript(({ enableCursor }) => {
    const inject = () => {
      if (document.getElementById('htx-demo-overlay-style')) return;
      const style = document.createElement('style');
      style.id = 'htx-demo-overlay-style';
      style.textContent = `
        #htx-demo-cursor {
          position: fixed;
          top: -40px;
          left: -40px;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: rgba(5, 150, 105, 0.25);
          border: 2.5px solid #059669;
          box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.85), 0 4px 12px rgba(0, 0, 0, 0.25);
          pointer-events: none;
          z-index: 2147483647;
          transform: translate(-50%, -50%);
          transition: width 0.15s ease, height 0.15s ease, background 0.15s ease;
        }
        #htx-demo-cursor.clicking {
          width: 34px;
          height: 34px;
          background: rgba(5, 150, 105, 0.45);
        }
        #htx-demo-banner {
          position: fixed;
          left: 28px;
          bottom: 24px;
          max-width: 760px;
          background: rgba(15, 23, 42, 0.9);
          backdrop-filter: blur(8px);
          color: #f8fafc;
          padding: 12px 18px;
          border-radius: 14px;
          border-left: 4px solid #10b981;
          box-shadow: 0 12px 28px rgba(15, 23, 42, 0.35);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          pointer-events: none;
          z-index: 2147483646;
          opacity: 0;
          transform: translateY(10px);
          transition: opacity 0.35s ease, transform 0.35s ease;
        }
        #htx-demo-banner.visible {
          opacity: 1;
          transform: translateY(0);
        }
        #htx-demo-banner .chapter {
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #34d399;
          margin-bottom: 2px;
        }
        #htx-demo-banner .title {
          font-size: 15px;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.35;
        }
      `;
      document.head.appendChild(style);

      if (enableCursor && !document.getElementById('htx-demo-cursor')) {
        const cursor = document.createElement('div');
        cursor.id = 'htx-demo-cursor';
        document.body.appendChild(cursor);
        document.addEventListener(
          'mousemove',
          (e) => {
            cursor.style.left = `${e.clientX}px`;
            cursor.style.top = `${e.clientY}px`;
          },
          { passive: true }
        );
        document.addEventListener(
          'mousedown',
          () => {
            cursor.classList.add('clicking');
            setTimeout(() => cursor.classList.remove('clicking'), 240);
          },
          { passive: true }
        );
      }

      if (!document.getElementById('htx-demo-banner')) {
        const banner = document.createElement('div');
        banner.id = 'htx-demo-banner';
        banner.innerHTML = '<div class="chapter"></div><div class="title"></div>';
        document.body.appendChild(banner);
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', inject, { once: true });
    } else {
      inject();
    }
  }, { enableCursor: showCursor });
}

export async function showChapterBanner(page, chapter, title, { enabled = true, durationMs = 3600 } = {}) {
  if (!enabled) return;
  await page.evaluate(
    ({ ch, ti }) => {
      const el = document.getElementById('htx-demo-banner');
      if (!el) return;
      const c = el.querySelector('.chapter');
      const t = el.querySelector('.title');
      if (c) c.textContent = ch;
      if (t) t.textContent = ti;
      el.classList.add('visible');
    },
    { ch: chapter, ti: title }
  );
  await sleep(durationMs);
  await page.evaluate(() => {
    const el = document.getElementById('htx-demo-banner');
    if (el) el.classList.remove('visible');
  });
}

export async function waitForPageReady(page, extraMs = 900) {
  await page.waitForLoadState('domcontentloaded');
  try {
    await page.waitForLoadState('networkidle', { timeout: 10000 });
  } catch {
    // Một số màn hình có bản đồ/polling nên không bắt buộc networkidle tuyệt đối
  }
  await sleep(extraMs);
}

export async function smoothScroll(page, totalDeltaY, steps = 20, stepDelayMs = 45) {
  const perStep = totalDeltaY / steps;
  for (let i = 0; i < steps; i += 1) {
    await page.mouse.wheel(0, perStep);
    await sleep(stepDelayMs);
  }
}

export async function smoothScrollTop(page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(700);
}

/**
 * Di chuyển chuột mượt đến phần tử và click tự nhiên (bỏ qua an toàn nếu không thấy).
 */
export async function smoothClick(page, locator, { pauseBeforeMs = 350, pauseAfterMs = 900 } = {}) {
  try {
    const count = await locator.count();
    if (count === 0) return false;
    const target = locator.first();
    await target.scrollIntoViewIfNeeded({ timeout: 5000 });
    const box = await target.boundingBox();
    if (!box) return false;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
    await sleep(pauseBeforeMs);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await sleep(pauseAfterMs);
    return true;
  } catch {
    return false;
  }
}

export async function humanType(page, locator, text, { delayMs = 65 } = {}) {
  const target = locator.first();
  await target.click();
  await target.fill('');
  await target.type(text, { delay: delayMs });
}
