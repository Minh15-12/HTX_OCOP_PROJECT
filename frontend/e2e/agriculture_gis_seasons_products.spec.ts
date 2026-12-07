import { test, expect } from '@playwright/test';
import { getE2EAuth, injectE2EAuth, E2E_API_BASE } from './helpers/e2eAuthHelper';

test.describe('Agriculture GIS, Crop Seasons, Lot Traceability & Inventory Products/Materials E2E Coverage', () => {
  test.beforeEach(async ({ page, request }) => {
    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    await injectE2EAuth(page, auth);
  });

  test('TC1: Farm Plots, PUC Areas & Interactive GIS Map toggle work cleanly', async ({ page }) => {
    await page.goto('/agriculture/plots');
    await expect(
      page.getByRole('heading', { name: /Quản trị Vùng sản xuất & Mã số vùng trồng \(PUC\)/i })
    ).toBeVisible({ timeout: 15000 });

    // Tab 1: PUC list -> Tab 2: Plots
    const tab1 = page.getByRole('button', { name: /Tab 1: Danh Sách Vùng Trồng & Mã PUC/i });
    const tab2 = page.getByRole('button', { name: /Tab 2: Phân Lô Thửa Đất Canh Tác/i });
    await expect(tab1).toBeVisible();
    await tab2.click();
    await expect(tab2).toHaveClass(/bg-emerald-700/);

    // Switch to GIS Map view & back
    await page.getByRole('button', { name: /Bản Đồ Số GIS/i }).first().click();
    await expect(page.getByRole('button', { name: /Xem Bảng Dữ Liệu/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Xem Bảng Dữ Liệu/i }).first().click();

    await tab1.click();
  });

  test('TC2: Crop Seasons list, Gantt chart view & Crop Varieties tab render accurately', async ({ page }) => {
    await page.goto('/agriculture/seasons');
    await expect(
      page.getByRole('heading', { name: /Quản trị Mùa vụ & Giống Cây Trồng/i })
    ).toBeVisible({ timeout: 15000 });

    // Toggle Gantt timeline view
    await page.getByRole('button', { name: /Tiến độ Gantt/i }).click();
    await page.getByRole('button', { name: /Bảng danh sách/i }).click();

    // Open first crop season drawer -> BOM tab -> BOM Preset modal
    const firstSeasonRow = page.locator('tbody tr').first();
    await expect(firstSeasonRow).toBeVisible({ timeout: 10000 });
    await firstSeasonRow.click();

    await page.getByRole('button', { name: /Dự toán Vật tư \(BOM\)/i }).click();
    await page.getByRole('button', { name: /Nạp định mức mẫu/i }).click();

    await expect(
      page.getByRole('heading', { name: /Nạp Định mức Vật tư Mẫu theo Cây trồng/i })
    ).toBeVisible();
    await expect(
      page.getByText('Quy trình VietGAP Ớt chuông Sweet Palermo (Công nghệ cao)', { exact: true })
    ).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText('Quy trình VietGAP Cà chua bi / Cherry hữu cơ')).toBeVisible();
    await expect(page.getByText('Quy trình VietGAP Sầu riêng Chuyên canh (Mã số PUC)')).toBeVisible();
    await expect(page.getByRole('button', { name: /Nạp định mức vào Kế hoạch mùa vụ/i })).toBeEnabled();

    await page.getByRole('button', { name: 'Hủy' }).click();
    await page.keyboard.press('Escape');

    // Switch to Crop Varieties tab
    await page.getByRole('button', { name: /Danh Mục Giống Cây Trồng/i }).click();
    await expect(page.getByRole('button', { name: /Thêm giống cây trồng/i })).toBeVisible();

    await page.getByRole('button', { name: /Thêm giống cây trồng/i }).click();
    const cancelBtn = page.getByRole('button', { name: /Hủy|Đóng/i }).first();
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
  });

  test('TC3: Lot Traceability Data Lineage Tree renders real lot data end-to-end', async ({ page, request }) => {
    const auth = await getE2EAuth(request, 'admin_htx', 'password123');
    const lotsRes = await request.get(`${E2E_API_BASE}/lots`, {
      headers: { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' },
    });
    expect(lotsRes.ok()).toBeTruthy();
    const lotsJson = await lotsRes.json();
    const list = lotsJson?.data?.data || lotsJson?.data || [];
    expect(list.length).toBeGreaterThan(0);

    const firstLotId = list[0].id;
    await page.goto(`/agriculture/lots/${firstLotId}/traceability`);
    await expect(
      page.getByRole('heading', { name: /Truy Xuất Nguồn Gốc Lô Hàng \(Data Lineage Tree\)/i })
    ).toBeVisible({ timeout: 15000 });

    await expect(page.getByRole('button', { name: /Quay Lại Thu Hoạch/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Cổng Tra Cứu Công Khai/i })).toBeVisible();
  });

  test('TC4: OCOP Products catalog, Warehouses tab & Inventory Materials 8 tabs render completely', async ({ page }) => {
    await page.goto('/inventory/products');
    await expect(
      page.getByRole('heading', { name: /Danh Mục Sản Phẩm OCOP & Liên Kết Lô GS1/i })
    ).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /Tab 2: Kho Thành Phẩm & Bảo Quản/i }).click();
    await page.getByRole('button', { name: /Tab 1: Thành Phẩm OCOP & Liên Kết Lô GS1/i }).click();

    await page.goto('/inventory/materials');
    await expect(page.getByRole('button', { name: /Lô Hạn dùng FEFO/i })).toBeVisible({ timeout: 15000 });

    const tabLabels = [
      /Lô Hạn dùng FEFO/i,
      /Phiếu Nhập kho/i,
      /Phiếu Xuất & Cấp nợ/i,
      /Nông cụ \(TK 005\)/i,
      /Đối soát cuối vụ \(Phép thử 3 chiều\)/i,
      /Kiểm kê kho/i,
      /Cấp phát Xã viên/i,
      /Danh mục Tồn kho/i,
    ];
    for (const label of tabLabels) {
      await page.getByRole('button', { name: label }).click();
    }
  });
});
