import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getMock, postMock, patchMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  patchMock: vi.fn(),
}));

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    patch: patchMock,
  },
}));

import { fetchHarvests } from '@/services/harvestApi';
import { auditApi, mapApiAuditLogToFrontend } from '@/services/auditApi';
import { ocopServiceFull } from '@/services/ocopService';
import { productApi } from '@/services/productApi';
import { calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { buildCapitalCertificate } from '@/features/members/utils/certificateUtils';
import type { Member, CapitalTransaction } from '@/types/memberTypes';

function createLocalStorageStub() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}

describe('Batch 4 API contract & service regressions', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    patchMock.mockReset();
    const ls = createLocalStorageStub();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('window', { localStorage: ls });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('harvestApi.fetchHarvests maps season_id -> crop_season_id and defaults per_page to 100', async () => {
    getMock.mockResolvedValueOnce({ data: { data: [] } });

    await fetchHarvests({ season_id: 'season-2026-wx', plot_id: 'plot-1', search: 'PAL' });

    expect(getMock).toHaveBeenCalledWith('/harvests', {
      params: {
        search: 'PAL',
        plot_id: 'plot-1',
        crop_season_id: 'season-2026-wx',
        per_page: 100,
      },
    });
  });

  it('auditApi maps actor_id, before_reference, after_reference, current_hash and unwraps audit_timeline', async () => {
    const mapped = mapApiAuditLogToFrontend({
      id: 'log-1',
      action: 'SUBMIT',
      entity_type: 'OcopApplication',
      entity_id: 'app-1',
      actor_id: 'user-99',
      before_reference: { status: 'DRAFT' },
      after_reference: { status: 'SUBMITTED' },
      current_hash: 'abc123sha256',
      timestamp: '2026-12-13T08:00:00Z',
    });

    expect(mapped.userId).toBe('user-99');
    expect(mapped.beforePayload).toEqual({ status: 'DRAFT' });
    expect(mapped.afterPayload).toEqual({ status: 'SUBMITTED' });
    expect(mapped.hashSha256).toBe('abc123sha256');
    expect(mapped.createdAt).toBe('2026-12-13 08:00:00');

    getMock.mockResolvedValueOnce({
      data: {
        audit_timeline: [
          {
            id: 'ev-1',
            action: 'APPROVED',
            entity_type: 'OcopApplication',
            entity_id: 'app-1',
            actor_id: 'owner-1',
            current_hash: 'deadbeef',
            timestamp: '2026-12-13T09:00:00Z',
          },
        ],
      },
    });

    const timeline = await auditApi.traceOcopApplication('app-1');
    expect(timeline).toHaveLength(1);
    expect(timeline[0].userId).toBe('owner-1');
    expect(timeline[0].hashSha256).toBe('deadbeef');
  });

  it('ocopServiceFull uses authenticated /download route, avoids /file-stream, and propagates API errors', async () => {
    getMock.mockResolvedValueOnce({ data: { signed_url: 'https://api.example.test/signed/123' } });
    const url = await ocopServiceFull.getEvidenceDownloadUrl('evi-1');
    expect(url).toBe('https://api.example.test/signed/123');
    expect(url).not.toContain('file-stream');

    getMock.mockResolvedValueOnce({
      data: [
        {
          id: 'evi-2',
          title: 'Biên bản kiểm nghiệm',
          status: 'VERIFIED',
          current_version: {
            version_number: 2,
            file_name: 'lab.pdf',
            file_size: 2048,
            checksum: 'sha256-xyz',
            mime_type: 'application/pdf',
          },
        },
      ],
    });
    const items = await ocopServiceFull.getEvidences('app-1');
    expect(items).toHaveLength(1);
    expect(items[0].downloadUrl).toBe('/api/v1/ocop/evidences/evi-2/download');
    expect(items[0].downloadUrl).not.toContain('file-stream');

    getMock.mockRejectedValueOnce(new Error('Network 500'));
    await expect(ocopServiceFull.getEvidences('app-1')).rejects.toThrow('Network 500');

    getMock.mockRejectedValueOnce(new Error('Unauthorized 401'));
    await expect(ocopServiceFull.getSelfAssessments('app-1')).rejects.toThrow('Unauthorized 401');
  });

  it('productApi.createProduct forwards production_unit_ids without silent brand or 4-star fallback', async () => {
    postMock.mockResolvedValueOnce({
      data: {
        id: 'prod-1',
        product_code: 'SP-01',
        product_name: 'Cà chua cherry hữu cơ',
        category: 'Thực phẩm tươi sống (Rau củ quả)',
        brand: '',
        production_unit_id: 'unit-a',
        production_unit_ids: ['unit-a', 'unit-b'],
        quality_information: { price: 65000, unit: 'Kg' },
      },
    });

    await productApi.createProduct({
      product_code: 'SP-01',
      product_name: 'Cà chua cherry hữu cơ',
      category: 'Thực phẩm tươi sống (Rau củ quả)',
      production_unit_ids: ['unit-a', 'unit-b'],
      price: 65000,
    });

    expect(postMock).toHaveBeenCalledTimes(1);
    const sentPayload = postMock.mock.calls[0][1];
    expect(sentPayload.brand).toBe('');
    expect(sentPayload.production_unit_id).toBe('unit-a');
    expect(sentPayload.production_unit_ids).toEqual(['unit-a', 'unit-b']);
    expect(sentPayload.quality_information.star_rating).toBeUndefined();
  });

  it('farmingLogApi.calculateSafeHarvestDate adds PHI days in Vietnam calendar without UTC off-by-one', () => {
    expect(calculateSafeHarvestDate('2026-12-08', 14)).toBe('2026-12-22');
    expect(calculateSafeHarvestDate('2026-12-07T23:30:00Z', 10)).toBe('2026-12-18');
    expect(calculateSafeHarvestDate('2026-12-08', 0)).toBe('2026-12-08');
  });

  it('certificateUtils.buildCapitalCertificate recomputes capital_in_words when cumulative tranches differ from member.capital_in_words', () => {
    const member = {
      id: 'mem-1',
      member_code: 'TV-001',
      full_name: 'Trần Văn Bình',
      contributed_capital: 80_000_000,
      capital_in_words: 'Tám mươi triệu đồng',
      status: 'ACTIVE',
      member_type: 'CHINH_THUC',
    } as unknown as Member;

    const txs = [
      {
        id: 'tx-1',
        member_id: 'mem-1',
        member_code: 'TV-001',
        amount: 30_000_000,
        payment_method: 'CASH',
        contribution_date: '2026-01-15',
        status: 'APPROVED',
      },
      {
        id: 'tx-2',
        member_id: 'mem-1',
        member_code: 'TV-001',
        amount: 50_000_000,
        payment_method: 'LAND',
        contribution_date: '2026-06-20',
        status: 'APPROVED',
      },
    ] as unknown as CapitalTransaction[];

    const firstTrancheCert = buildCapitalCertificate(
      member,
      txs,
      { legal_name: 'HTX Nông nghiệp Mẫu' },
      1
    );
    expect(firstTrancheCert.total_capital_amount).toBe(30_000_000);
    expect(firstTrancheCert.capital_in_words).toBe('Ba mươi triệu đồng');

    const cumulativeCert = buildCapitalCertificate(
      member,
      txs,
      { legal_name: 'HTX Nông nghiệp Mẫu' },
      2
    );
    expect(cumulativeCert.total_capital_amount).toBe(80_000_000);
    expect(cumulativeCert.capital_in_words).toBe('Tám mươi triệu đồng');
  });
});
