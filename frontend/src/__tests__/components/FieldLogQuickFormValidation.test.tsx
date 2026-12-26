// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FieldLogQuickForm } from '@/features/agriculture/components/field/FieldLogQuickForm';

const { showToastMock } = vi.hoisted(() => ({
  showToastMock: vi.fn(),
}));

vi.mock('@/components/ui/ToastNotification', () => ({
  useToast: () => ({ showToast: showToastMock }),
}));

vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({
    user: {
      id: 'user-1',
      cooperative_id: 'coop-1',
      full_name: 'Nông dân Test',
      roles: ['HTX_MEMBER'],
    },
  }),
}));

vi.mock('@/services/inventoryApi', () => ({
  inventoryApi: {
    getMaterials: vi.fn().mockResolvedValue([
      {
        id: 'mat-1',
        name: 'Radiant 60SC',
        category: 'PESTICIDE',
        rawCategory: 'PESTICIDE',
        unit: 'ml',
        usageUnit: 'ml',
        phiDays: 3,
        activeIngredient: 'Spinetoram',
        resistanceGroup: 'IRAC 5',
        stockQty: 10,
      },
      {
        id: 'mat-2',
        name: 'Amistar Top 325SC',
        category: 'PESTICIDE',
        rawCategory: 'PESTICIDE',
        unit: 'ml',
        usageUnit: 'ml',
        phiDays: 7,
        activeIngredient: 'Azoxystrobin',
        resistanceGroup: 'FRAC 11',
        stockQty: 8,
      },
    ]),
  },
}));

vi.mock('@/services/farmingLogApi', () => ({
  calculateSafeHarvestDate: (date: string, phi: number) => `${date}+${phi}d`,
  fetchMemberIssuedMaterials: vi.fn().mockResolvedValue([]),
  checkTankMixCompatibility: vi.fn().mockResolvedValue({
    overall_severity: 'SAFE',
    max_phi_days: 3,
    requires_kcs_lab: false,
    has_unknown_material: false,
    requires_jar_test: false,
    warnings: [],
    wales_order: [],
    resolved_items: [],
  }),
}));

vi.mock('@/services/agrochemicalApi', () => ({
  fetchIcsPolicy: vi.fn().mockResolvedValue({ gps_tolerance_meters: 50 }),
  fetchCatalogIngredients: vi.fn().mockResolvedValue([]),
  fetchCompatibilityRules: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/features/agriculture/utils/offlineLogStorage', () => ({
  getIcsPolicyCache: vi.fn().mockResolvedValue(null),
  saveIcsPolicyCache: vi.fn().mockResolvedValue(undefined),
  saveOfflineLogAsync: vi.fn().mockResolvedValue(undefined),
  getAgrochemCatalogCache: vi.fn().mockResolvedValue(null),
  saveAgrochemCatalogCache: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/features/agriculture/utils/imageCompressor', () => ({
  compressImage: vi.fn().mockResolvedValue('data:image/jpeg;base64,FAKE_COMPRESSED_PHOTO'),
}));

function renderForm(props?: Partial<React.ComponentProps<typeof FieldLogQuickForm>>) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <FieldLogQuickForm
        selectedPlotId="plot-1"
        selectedPlotCode="LOT-A1"
        selectedSeasonId="season-1"
        plotAreaM2={1000}
        plotGpsLat={11.94}
        plotGpsLng={108.45}
        onSuccess={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(undefined)}
        isSubmitting={false}
        {...props}
      />
    </QueryClientProvider>
  );
}

describe('FieldLogQuickForm validation & readiness checklist regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows immediate toast + inline alert near submit button when spraying fields are missing, and updates pest checklist immediately', async () => {
    renderForm();

    // Switch to SPRAYING
    const sprayingBtn = document.querySelector('button[data-activity-key="SPRAYING"]') as HTMLButtonElement;
    expect(sprayingBtn).toBeTruthy();
    fireEvent.click(sprayingBtn);

    // Checklist initially shows missing pest target
    expect(screen.getByText('Chưa chọn sâu/bệnh')).toBeInTheDocument();

    // Click submit without filling anything -> must show toast AND inline alert near submit button
    const submitBtn = screen.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i });
    fireEvent.click(submitBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/đối tượng sâu\/bệnh mục tiêu/i);
    expect(showToastMock).toHaveBeenCalledWith(expect.stringMatching(/đối tượng sâu\/bệnh mục tiêu/i), 'error');

    // Select a pest chip -> checklist must immediately update (regression for missing pestTarget dep)
    const pestChip = screen.getByRole('button', { name: /Bọ trĩ/i });
    fireEvent.click(pestChip);

    await waitFor(() => {
      expect(screen.queryByText('Chưa chọn sâu/bệnh')).not.toBeInTheDocument();
      expect(screen.getByText(/Dịch hại: Bọ trĩ/i)).toBeInTheDocument();
    });
  });

  it('flags incomplete 2nd tank-mix drug in checklist and opens review modal once all spraying fields are complete', async () => {
    const onSubmitMock = vi.fn().mockResolvedValue(undefined);
    renderForm({ onSubmit: onSubmitMock });

    fireEvent.click(document.querySelector('button[data-activity-key="SPRAYING"]') as HTMLButtonElement);
    fireEvent.click(screen.getByRole('button', { name: /Bọ trĩ/i }));

    // Wait for warehouse materials to load and select Drug #1
    const drugSelect = (await waitFor(() => {
      const sel = document.querySelector('select') as HTMLSelectElement;
      expect(sel).toBeTruthy();
      expect(sel.options.length).toBeGreaterThan(1);
      return sel;
    })) as HTMLSelectElement;

    fireEvent.change(drugSelect, { target: { value: 'MAT::mat-1' } });

    const qtyInput = screen.getByPlaceholderText(/Nhập lượng/i);
    fireEvent.change(qtyInput, { target: { value: '50' } });

    await waitFor(() => {
      expect(screen.getByText('Đã chọn 1 thuốc')).toBeInTheDocument();
    });

    // Add Drug #2 and leave it blank -> checklist must NOT falsely say "Đã chọn 2 thuốc"
    fireEvent.click(screen.getByRole('button', { name: /Pha thêm thuốc khác/i }));
    await waitFor(() => {
      expect(screen.getByText('Thuốc #2 chưa chọn tên')).toBeInTheDocument();
    });

    // Remove Drug #2, attach GPS & photo, then submit -> Review Modal must open cleanly
    fireEvent.click(screen.getByRole('button', { name: /Xóa thuốc thứ 2/i }));
    fireEvent.click(screen.getByRole('button', { name: /Dùng GPS thửa LOT-A1/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const fakeFile = new File(['abc'], 'label.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [fakeFile] } });

    await waitFor(() => {
      expect(screen.getByText('Đã chụp 1 ảnh')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra & Nộp Nhật Ký/i }));

    await waitFor(() => {
      expect(screen.getByText(/Kiểm tra lại trước khi gửi sổ Nhật ký/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Gửi Nhật Ký/i }));
    await waitFor(() => {
      expect(onSubmitMock).toHaveBeenCalledTimes(1);
    });
  });
});
