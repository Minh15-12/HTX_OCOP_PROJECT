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

test.describe('Kiểm thử Trích xuất Minh chứng OCOP từ HTX & Toàn vẹn Snapshot', () => {
  let createdDraftId: string | null = null;

  test.afterAll(async ({ request }) => {
    if (createdDraftId && cachedAuth) {
      await request.delete(`${API_BASE}/ocop/applications/${createdDraftId}`, {
        headers: { Authorization: `Bearer ${cachedAuth.token}` },
      });
      createdDraftId = null;
    }
  });

  test('1. Trích xuất theo phạm vi mùa vụ/ngày, đóng băng Snapshot Banner & tải PDF ký bảo mật', async ({
    page,
    request,
  }) => {
    const auth = await getAuth(request);
    const headers = { Authorization: `Bearer ${auth.token}` };

    // 1. Lấy danh sách sản phẩm & bộ tiêu chí để tạo 1 hồ sơ DRAFT thử nghiệm
    const [prodRes, verRes] = await Promise.all([
      request.get(`${API_BASE}/products`, { headers }),
      request.get(`${API_BASE}/ocop/criteria-versions`, { headers }),
    ]);
    expect(prodRes.ok()).toBeTruthy();
    expect(verRes.ok()).toBeTruthy();

    const prodBody = await prodRes.json();
    const verBody = await verRes.json();
    const products = prodBody?.data || prodBody || [];
    const versions = verBody?.data || verBody || [];
    expect(products.length).toBeGreaterThan(0);
    expect(versions.length).toBeGreaterThan(0);

    const createRes = await request.post(`${API_BASE}/ocop/applications`, {
      headers,
      data: {
        product_id: products[0].id,
        criteria_version_id: versions[0].id,
        application_type: 'NEW',
      },
    });
    expect(createRes.status()).toBe(201);
    const createdBody = await createRes.json();
    createdDraftId = createdBody?.data?.id || createdBody?.id;
    expect(createdDraftId).toBeTruthy();

    // 2. Mở chi tiết hồ sơ DRAFT trên trình duyệt
    await injectAuthSession(page, auth);
    await page.goto(`/ocop/dossiers/${createdDraftId}`);
    await page.waitForLoadState('networkidle');

    // Chuyển sang Tab 2: Kho Minh chứng Số hóa
    const evidencesTabBtn = page.locator('button', { hasText: /Kho Minh chứng Số hóa/i });
    await expect(evidencesTabBtn).toBeVisible();
    await evidencesTabBtn.click();

    // Verify Draft dossier exposes Add Evidence & Auto Extract buttons
    const addEvidenceBtn = page.locator('button', { hasText: 'Thêm minh chứng' });
    await expect(addEvidenceBtn).toBeVisible();
    await expect(page.locator('button', { hasText: 'Trích xuất tự động từ HTX' })).toBeVisible();

    // 3. Mở Modal Thêm minh chứng -> Tab Trích xuất tự động từ HTX
    await addEvidenceBtn.click();
    const autoTabBtn = page.locator('button', { hasText: /Trích xuất từ HTX \(Auto Cross-Ref\)/i });
    await expect(autoTabBtn).toBeVisible();
    await autoTabBtn.click();

    // Kiểm tra CAPITAL_EQUITY dùng đúng mã chỉ tiêu TC-A.2.1 (không còn TC-A.2.2)
    await expect(page.locator('text=(TC-A.2.2)')).toHaveCount(0);
    const capitalCard = page.locator('div.cursor-pointer', { hasText: 'Vốn góp & Cổ phần HTX' }).first();
    await expect(capitalCard).toBeVisible();
    await expect(capitalCard).toContainText('TC-A.2.1');
    await capitalCard.click();

    // Đợi select chỉ tiêu đích tự động cập nhật về TC-A.2.1
    const indicatorSelect = page.locator('select:has(option[value="TC-A.2.1"])');
    await expect(indicatorSelect).toHaveValue('TC-A.2.1');

    // Chuyển sang nguồn Sổ nhật ký canh tác (PHI_JOURNAL) + nhập phạm vi ngày
    const phiCard = page.locator('div.cursor-pointer', { hasText: 'Nhật ký VietGAP & PHI (TCVN 11892)' }).first();
    await expect(phiCard).toBeVisible();
    await phiCard.click();
    await expect(indicatorSelect).toHaveValue('TC-C.2.2');

    const dateFromInput = page.locator('input[aria-label="Từ ngày"]');
    const dateToInput = page.locator('input[aria-label="Đến ngày"]');
    await expect(dateFromInput).toBeVisible();
    await expect(dateToInput).toBeVisible();
    await dateFromInput.fill('2026-01-01');
    await dateToInput.fill('2026-12-31');

    // Submit trích xuất & đợi API phản hồi
    const extractPromise = page.waitForResponse(
      (resp) =>
        resp.url().includes(`/ocop/applications/${createdDraftId}/extract-evidence`) &&
        resp.request().method() === 'POST'
    );
    await page.locator('button[type="submit"]', { hasText: /Trích xuất & Đính kèm/i }).click();
    const extractResp = await extractPromise;
    expect([200, 201]).toContain(extractResp.status());

    // 4. Mở xem minh chứng vừa trích xuất trong LiveEvidenceDocumentViewer
    const phiRow = page.locator('tbody tr', { hasText: /PHI|nhật ký/i }).first();
    await expect(phiRow).toBeVisible({ timeout: 10000 });
    await phiRow.click();

    const scopeBanner = page.getByTestId('evidence-snapshot-scope-banner');
    await expect(scopeBanner).toBeVisible({ timeout: 8000 });
    await expect(scopeBanner).toContainText('Phạm vi trích xuất đóng băng');
    await expect(scopeBanner).toContainText('2026-01-01');
    await expect(scopeBanner).toContainText('2026-12-31');

    // Đóng viewer
    await page.locator('button', { hasText: 'Đóng xem tài liệu' }).click();

    // 5. Trích xuất thêm LOCAL_LABOR và kiểm tra viewer + tải PDF qua Signed URL
    const laborExtractRes = await request.post(
      `${API_BASE}/ocop/applications/${createdDraftId}/extract-evidence`,
      {
        headers,
        data: { extraction_type: 'MEMBER_LIST' },
      }
    );
    expect(laborExtractRes.ok()).toBeTruthy();
    const laborPayload = await laborExtractRes.json();
    const extractedEvidence = laborPayload?.data?.[0] || laborPayload?.data?.evidences?.[0] || laborPayload?.data;
    const evId = extractedEvidence?.id;
    expect(evId).toBeTruthy();

    // Kiểm tra endpoint signed URL trả về PDF hợp lệ (%PDF-)
    const dlUrlRes = await request.get(`${API_BASE}/ocop/evidences/${evId}/download`, { headers });
    expect(dlUrlRes.ok()).toBeTruthy();
    const dlUrlBody = await dlUrlRes.json();
    const signedUrl = dlUrlBody?.data?.signed_url || dlUrlBody?.signed_url;
    expect(signedUrl).toBeTruthy();

    const pdfRes = await request.get(signedUrl);
    expect(pdfRes.status()).toBe(200);
    const contentType = pdfRes.headers()['content-type'] || '';
    expect(contentType.toLowerCase()).toContain('pdf');
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  test('2. Hồ sơ đã nộp (SUBMITTED/APPROVED/CERTIFIED) khóa nút trích xuất UI & trả 409 khi gọi API', async ({
    page,
    request,
  }) => {
    const auth = await getAuth(request);
    const headers = { Authorization: `Bearer ${auth.token}` };

    const appsRes = await request.get(`${API_BASE}/ocop/applications`, { headers });
    expect(appsRes.ok()).toBeTruthy();
    const appsBody = await appsRes.json();
    const apps: any[] = appsBody?.data || appsBody || [];

    const lockedApp = apps.find((a) =>
      ['SUBMITTED', 'IN_EVALUATION', 'APPROVED', 'CERTIFIED'].includes(a.status)
    );

    if (!lockedApp) {
      test.skip(true, 'Không có hồ sơ SUBMITTED/APPROVED/CERTIFIED sẵn trong CSDL để kiểm tra khóa UI');
      return;
    }

    // 1. API phải chặn trích xuất bằng HTTP 409 DOSSIER_READ_ONLY_LOCKED
    const lockedExtractRes = await request.post(
      `${API_BASE}/ocop/applications/${lockedApp.id}/extract-evidence`,
      {
        headers,
        data: { extraction_type: 'FARM_PLOT' },
      }
    );
    expect(lockedExtractRes.status()).toBe(409);
    const errJson = await lockedExtractRes.json();
    expect(JSON.stringify(errJson)).toContain('DOSSIER_READ_ONLY_LOCKED');

    // 2. UI phải hiển thị Khóa chỉ đọc và ẩn các nút trích xuất / thêm minh chứng
    await injectAuthSession(page, auth);
    await page.goto(`/ocop/dossiers/${lockedApp.id}`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Khóa chỉ đọc', { exact: true })).toBeVisible();
    await page.locator('button', { hasText: /Kho Minh chứng Số hóa/i }).click();

    await expect(page.locator('text=Hồ sơ đã nộp — Khóa chỉnh sửa minh chứng')).toBeVisible();
    await expect(page.locator('button', { hasText: 'Trích xuất tự động từ HTX' })).toHaveCount(0);
    await expect(page.locator('button', { hasText: 'Thêm minh chứng' })).toHaveCount(0);
  });
});
