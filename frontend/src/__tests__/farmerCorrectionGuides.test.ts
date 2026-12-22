import { describe, expect, it } from 'vitest';
import type { FarmingLog } from '@/types/agriculture';
import {
  buildFarmerIssueGuides,
  groupGuidesBySection,
} from '@/features/agriculture/components/field/farmerCorrectionGuides';

function makeLog(overrides: Partial<FarmingLog> = {}): FarmingLog {
  return {
    id: 'log-1',
    crop_season_id: 'season-1',
    plot_id: 'plot-1',
    plot_code: 'PLOT-01',
    activity_type: 'SPRAYING',
    activity_date: '2026-12-16',
    status: 'REJECTED',
    ...overrides,
  };
}

describe('farmerCorrectionGuides', () => {
  it('maps technical precheck flags to plain-language sections and skips policy gate', () => {
    const log = makeLog({
      precheck_results: {
        ics_risk_tier: 'RED',
        score: 30,
        summary_flags: [],
        evaluated_at: '2026-12-16T10:00:00Z',
        checks: [
          {
            code: 'policy_spraying_review',
            label: 'Quy chế hậu kiểm phun thuốc HTX',
            status: 'WARN',
            is_policy_gate: true,
            detail: 'Quy chế HTX',
          },
          {
            code: 'gps_boundary',
            label: 'GPS',
            status: 'FAIL',
            detail: 'Vị trí đứng cách mép thửa 190m.',
          },
          {
            code: 'photo_evidence',
            label: 'Ảnh',
            status: 'FAIL',
            detail: 'Phát hiện 1 ảnh trùng khít mã băm SHA-256.',
            metrics: { type: 'photo_duplicate' },
          },
          {
            code: 'stock_quota_reconciliation',
            label: 'Kho',
            status: 'WARN',
            detail: 'Vật tư thuộc kho HTX nhưng chưa ghi nhận phiếu xuất kho trong mùa vụ này.',
          },
        ],
      },
    });

    const guides = buildFarmerIssueGuides(log);
    expect(guides).toHaveLength(3);
    expect(guides.find((g) => g.code === 'policy_spraying_review')).toBeUndefined();

    expect(guides[0].severity).toBe('FAIL');
    expect(guides[1].severity).toBe('FAIL');
    expect(guides[2].code).toBe('stock_quota_reconciliation');
    expect(guides[2].farmerCanFix).toBe(false);

    const grouped = groupGuidesBySection(guides);
    expect(grouped.gps).toHaveLength(1);
    expect(grouped.photo).toHaveLength(1);
    expect(grouped.material).toHaveLength(1);
    expect(grouped.date).toHaveLength(0);
  });

  it('falls back to parsing rejection_reason when precheck_results is empty', () => {
    const log = makeLog({
      precheck_results: null,
      rejection_reason: 'Ảnh chụp bị mờ và sai liều lượng thuốc',
    });

    const guides = buildFarmerIssueGuides(log);
    const sections = guides.map((g) => g.section);
    expect(sections).toContain('photo');
    expect(sections).toContain('material');
  });

  it('returns empty array when no checks failed and rejection_reason is generic', () => {
    const log = makeLog({
      precheck_results: {
        ics_risk_tier: 'GREEN',
        score: 100,
        summary_flags: [],
        evaluated_at: '2026-12-16T10:00:00Z',
        checks: [
          {
            code: 'gps_boundary',
            label: 'GPS',
            status: 'PASS',
            detail: 'Đạt',
          },
        ],
      },
      rejection_reason: 'Vui lòng bổ sung giải trình thêm',
    });

    expect(buildFarmerIssueGuides(log)).toHaveLength(0);
  });
});
