import { describe, it, expect } from 'vitest';
import {
  buildCriteriaGroupsFromDossier,
  calculateDynamicOcopScores,
} from '@/features/ocop/utils/dynamicCriteriaHelper';
import {
  getEvidenceExpiryLabel,
  isEvidenceExpiringSoon,
  isEvidenceValidForMandatory,
  isSystemVerifiedEvidence,
  matchesIndicatorCode,
} from '@/features/ocop/utils/evidenceHelpers';
import { OCOP_QD148_CRITERIA_DATA } from '@/features/ocop/data/ocopQd148Data';
import type { EvidenceItem } from '@/services/ocopService';

function makeEvidence(overrides: Partial<EvidenceItem> = {}): EvidenceItem {
  return {
    id: 'ev-1',
    title: 'Giấy chứng nhận VietGAP',
    criterionCode: 'TC-C.2.1',
    category: 'QUALITY',
    categoryLabel: 'Chất lượng & ATTP',
    fileName: 'vietgap.pdf',
    fileSize: '120 KB',
    fileHashSha256: 'abc123',
    status: 'VALID',
    verificationStatus: 'VERIFIED',
    expiryStatus: 'VALID',
    uploadedAt: '2026-01-01',
    ...overrides,
  };
}

describe('dynamicCriteriaHelper', () => {
  it('falls back to static OCOP_QD148_CRITERIA_DATA when API groups are absent', () => {
    const groups = buildCriteriaGroupsFromDossier(null);
    expect(groups).toBe(OCOP_QD148_CRITERIA_DATA);
    expect(groups.length).toBe(3);
  });

  it('builds dynamic groups from API criteria_version and computes dynamic part/total scores', () => {
    const apiCriteriaVersion = {
      id: 'ver-2026',
      version_code: 'OCOP-2026-TEST',
      groups: [
        {
          id: 'g-a',
          code: 'GA',
          name: 'Phần A: Sản phẩm',
          criteria: [
            {
              id: 'c-a1',
              code: 'TC-A.1',
              name: 'Nguồn gốc',
              indicators: [
                {
                  id: 'i-1',
                  code: 'TC-A.1.1',
                  name: 'Vùng nguyên liệu',
                  max_score: 10,
                  is_mandatory: true,
                },
                {
                  id: 'i-2',
                  code: 'TC-A.NEW.1',
                  name: 'Chỉ tiêu mới hoàn toàn',
                  max_score: 35,
                  mandatory: false,
                  evidence_requirement: 'Hồ sơ mới',
                },
              ],
            },
          ],
        },
        {
          id: 'g-b',
          code: 'GB',
          name: 'Phần B: Tiếp thị',
          criteria: [
            {
              id: 'c-b1',
              code: 'TC-B.1',
              name: 'Kênh phân phối',
              indicators: [
                {
                  id: 'i-3',
                  code: 'TC-B.NEW.1',
                  name: 'Thương mại điện tử',
                  max_score: 20,
                },
              ],
            },
          ],
        },
        {
          id: 'g-c',
          code: 'GC',
          name: 'Phần C: Chất lượng',
          criteria: [
            {
              id: 'c-c1',
              code: 'TC-C.1',
              name: 'An toàn thực phẩm',
              indicators: [
                {
                  id: 'i-4',
                  code: 'TC-C.NEW.1',
                  name: 'Kiểm nghiệm chất lượng',
                  max_score: 35,
                  is_mandatory: true,
                },
              ],
            },
          ],
        },
      ],
    };

    const groups = buildCriteriaGroupsFromDossier(apiCriteriaVersion);
    expect(groups).toHaveLength(3);
    expect(groups[0].maxScore).toBe(45);
    expect(groups[1].maxScore).toBe(20);
    expect(groups[2].maxScore).toBe(35);

    const newIndicator = groups[0].indicators[1];
    expect(newIndicator.options.map((o) => o.score)).toEqual([35, 17.5, 0]);

    const calc = calculateDynamicOcopScores(
      groups,
      { 'TC-A.1.1': 10, 'TC-A.NEW.1': 30, 'TC-B.NEW.1': 15, 'TC-C.NEW.1': 35 },
      { 'TC-A.1.1': 1, 'TC-C.NEW.1': 1 }
    );

    expect(calc.partAScore).toBe(40);
    expect(calc.partAMax).toBe(45);
    expect(calc.partBScore).toBe(15);
    expect(calc.partBMax).toBe(20);
    expect(calc.partCScore).toBe(35);
    expect(calc.partCMax).toBe(35);
    expect(calc.totalScore).toBe(90);
    expect(calc.groupSummaries).toHaveLength(3);
  });
});

describe('evidenceHelpers validity & expiry rules', () => {
  it('identifies system-verified snapshots vs external uploads', () => {
    expect(isSystemVerifiedEvidence(makeEvidence({ sourceType: 'AUTO_EXTRACTED' }))).toBe(true);
    expect(isSystemVerifiedEvidence(makeEvidence({ sourceType: 'SYSTEM_VERIFIED_SNAPSHOT' }))).toBe(true);
    expect(isSystemVerifiedEvidence(makeEvidence({ sourceType: 'UPLOAD' }))).toBe(false);
  });

  it('rejects INVALID, REJECTED, EXPIRED, and past validTo evidences for mandatory criteria', () => {
    expect(isEvidenceValidForMandatory(makeEvidence())).toBe(true);
    expect(isEvidenceValidForMandatory(makeEvidence({ status: 'INVALID' }))).toBe(false);
    expect(isEvidenceValidForMandatory(makeEvidence({ verificationStatus: 'REJECTED' }))).toBe(false);
    expect(isEvidenceValidForMandatory(makeEvidence({ expiryStatus: 'EXPIRED' }))).toBe(false);
    expect(isEvidenceValidForMandatory(makeEvidence({ validTo: '2020-01-01', expiryStatus: 'VALID' }))).toBe(false);
  });

  it('detects expiring soon and generates accurate labels and indicator matches', () => {
    const soon = makeEvidence({ expiryStatus: 'EXPIRING_SOON', validTo: '2026-12-30' });
    expect(isEvidenceExpiringSoon(soon)).toBe(true);
    expect(getEvidenceExpiryLabel(soon)).toEqual({
      label: 'Sắp hết hạn (2026-12-30)',
      tone: 'amber',
    });

    const expired = makeEvidence({ expiryStatus: 'EXPIRED', validTo: '2026-10-01' });
    expect(getEvidenceExpiryLabel(expired)).toEqual({
      label: 'Hết hạn (2026-10-01)',
      tone: 'rose',
    });

    const multiCode = makeEvidence({ criterionCode: 'TC-A.1.1, TC-C.2.1' });
    expect(matchesIndicatorCode(multiCode, 'TC-C.2.1')).toBe(true);
    expect(matchesIndicatorCode(multiCode, 'TC-B.1.1')).toBe(false);
  });
});
