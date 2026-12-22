import { describe, expect, it } from 'vitest';
import { evaluateHasPermission } from '@/stores/authStore';
import { extractEvidenceRequirementText } from '@/features/ocop/utils/dynamicCriteriaHelper';
import type { User } from '@/types/auth';

const makeUser = (roles: string[], permissions: string[] = []): User => ({
  id: 'u-1',
  username: 'test_user',
  full_name: 'Test User',
  email: 'test@htx.local',
  status: 'ACTIVE',
  roles: roles.map((code) => ({ id: code, code, name: code })),
  permissions,
});

describe('Post-merge RBAC & SoD: quyền quản trị Bộ tiêu chí OCOP', () => {
  it('SYSTEM_ADMIN được phép OCOP_CRITERIA.MANAGE nhưng vẫn bị chặn quyền nghiệp vụ SoD', () => {
    const sysAdmin = makeUser(['SYSTEM_ADMIN'], []);
    expect(evaluateHasPermission(sysAdmin, 'OCOP_CRITERIA.MANAGE')).toBe(true);
    expect(evaluateHasPermission(sysAdmin, 'OCOP_EVALUATION.SCORE')).toBe(false);
    expect(evaluateHasPermission(sysAdmin, 'OCOP_DECISION.APPROVE')).toBe(false);
  });

  it('CRITERIA_ADMIN có OCOP_CRITERIA.MANAGE thì được quản trị tiêu chí và không đọc crop-seasons nếu không có AGRICULTURE.READ', () => {
    const criteriaAdmin = makeUser(['CRITERIA_ADMIN'], ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);
    expect(evaluateHasPermission(criteriaAdmin, 'OCOP_CRITERIA.MANAGE')).toBe(true);
    expect(evaluateHasPermission(criteriaAdmin, 'AGRICULTURE.READ')).toBe(false);
  });

  it('HTX_OWNER sau khi chuẩn hóa SoD không có OCOP_CRITERIA.MANAGE sẽ bị ẩn nút quản trị bộ tiêu chí quốc gia', () => {
    const htxOwner = makeUser(['HTX_OWNER'], ['OCOP_CRITERIA.READ', 'OCOP_APPLICATION.CREATE', 'AGRICULTURE.READ']);
    expect(evaluateHasPermission(htxOwner, 'OCOP_CRITERIA.MANAGE')).toBe(false);
    expect(evaluateHasPermission(htxOwner, 'AGRICULTURE.READ')).toBe(true);
  });

  it('OCOP_PREPARER và HTX_MEMBER không có quyền OCOP_CRITERIA.MANAGE', () => {
    expect(evaluateHasPermission(makeUser(['OCOP_PREPARER'], ['OCOP_CRITERIA.READ']), 'OCOP_CRITERIA.MANAGE')).toBe(false);
    expect(evaluateHasPermission(makeUser(['HTX_MEMBER'], []), 'OCOP_CRITERIA.MANAGE')).toBe(false);
  });
});

describe('Post-merge Data Integrity: chuẩn hóa evidence_requirement an toàn', () => {
  it('không bao giờ trả về [object Object] với mọi kiểu payload JSON từ DB', () => {
    const payloads: unknown[] = [
      null,
      undefined,
      '',
      'Hợp đồng liên kết vùng trồng',
      { type: 'FARM_PLOT', description: 'Bản đồ vùng trồng WebGIS' },
      { type: 'STORY', summary: 'Văn bản câu chuyện sản phẩm' },
      { required: ['Giấy VietGAP', 'Nhật ký canh tác'] },
      { unknownKey: { nested: true } },
      ['Hồ sơ A', { description: 'Hồ sơ B' }],
    ];

    payloads.forEach((raw) => {
      const text = extractEvidenceRequirementText(raw);
      expect(text).not.toContain('[object Object]');
    });

    expect(extractEvidenceRequirementText({ required: ['Giấy VietGAP', 'Nhật ký canh tác'] })).toBe(
      'Giấy VietGAP; Nhật ký canh tác'
    );
    expect(extractEvidenceRequirementText({ unknownKey: { nested: true } })).toBe('');
  });
});
