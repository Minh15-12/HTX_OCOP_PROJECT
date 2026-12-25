import { describe, expect, it } from 'vitest';
import type { AgrochemicalIngredient, TankMixCheckResult } from '@/types/agriculture';
import {
  buildDynamicLabPresets,
  createRowFromIngredient,
  getTagVietnameseLabel,
  inferWalesCode,
  resolveBeakerPhenomenon,
  suggestSplitTanks,
} from '@/features/agriculture/components/catalog/lab/labPresets';
import { buildMixingGuideHtml } from '@/features/agriculture/components/catalog/lab/labMixingGuideExport';
import { buildSimulationSignature } from '@/features/agriculture/components/catalog/lab/labHistoryStorage';
import { evaluateTankMixOffline } from '@/features/agriculture/utils/offlineCompatibilityChecker';

const makeIngredient = (
  overrides: Partial<AgrochemicalIngredient> & { id: string; canonical_name: string }
): AgrochemicalIngredient => ({
  catalog_version_id: 'ver-1',
  normalized_name: overrides.canonical_name.toLowerCase(),
  regulatory_status: 'ALLOWED',
  category: 'CHEMICAL',
  default_phi_days: 7,
  is_active: true,
  ...overrides,
});

describe('Tank-Mix Virtual Lab Helpers (labPresets)', () => {
  it('infers W-A-L-E-S code accurately from formulation and tags', () => {
    expect(inferWalesCode('WP', [])).toBe('W');
    expect(inferWalesCode('WG', [])).toBe('W');
    expect(inferWalesCode('SC', [])).toBe('A');
    expect(inferWalesCode('', ['BIO_FUNGUS'])).toBe('A');
    expect(inferWalesCode('SL', [])).toBe('L');
    expect(inferWalesCode('EC', [])).toBe('E');
    expect(inferWalesCode('', ['OIL_NEEM'])).toBe('E');
    expect(inferWalesCode('', [])).toBe('S');
  });

  it('resolves exact visual beaker phenomenon from backend severity & rule warnings', () => {
    expect(resolveBeakerPhenomenon(null, true, 2)).toBe('mixing');
    expect(resolveBeakerPhenomenon(null, false, 0)).toBe('idle');

    const baseResult: TankMixCheckResult = {
      overall_severity: 'SAFE',
      max_phi_days: 3,
      requires_kcs_lab: false,
      has_unknown_material: false,
      requires_jar_test: false,
      warnings: [],
      wales_order: [],
      resolved_items: [],
    };

    expect(resolveBeakerPhenomenon(baseResult, false, 2)).toBe('safe');
    expect(
      resolveBeakerPhenomenon({ ...baseResult, overall_severity: 'PROHIBITED' }, false, 1)
    ).toBe('prohibited');
    expect(
      resolveBeakerPhenomenon({ ...baseResult, overall_severity: 'CAUTION' }, false, 2)
    ).toBe('caution');
    expect(
      resolveBeakerPhenomenon(
        {
          ...baseResult,
          overall_severity: 'CRITICAL_CONFLICT',
          warnings: [
            {
              rule_code: 'SYS_CALCIUM_PHOSPHATE_SULFATE',
              severity: 'CRITICAL_CONFLICT',
              pair: ['Canxi', 'Lân'],
              reason: 'Tạo kết tủa trắng không tan',
            },
          ],
        },
        false,
        2
      )
    ).toBe('precipitate');

    expect(
      resolveBeakerPhenomenon(
        {
          ...baseResult,
          overall_severity: 'CRITICAL_CONFLICT',
          warnings: [
            {
              rule_code: 'SYS_OIL_NEEM_SULFUR',
              severity: 'CRITICAL_CONFLICT',
              pair: ['Lưu huỳnh', 'Dầu khoáng'],
              reason: 'Gây cháy lá nặng',
            },
          ],
        },
        false,
        2
      )
    ).toBe('burn');

    expect(
      resolveBeakerPhenomenon(
        {
          ...baseResult,
          overall_severity: 'CRITICAL_CONFLICT',
          warnings: [
            {
              rule_code: 'SYS_BIO_FUNGUS_CHEM_FUNGICIDE',
              severity: 'CRITICAL_CONFLICT',
              pair: ['Trichoderma', 'Azoxystrobin'],
              reason: 'Tiêu diệt bào tử nấm',
            },
          ],
        },
        false,
        2
      )
    ).toBe('biocide');
  });

  it('builds dynamic real presets strictly from loaded DB ingredients without silent mocking', () => {
    expect(buildDynamicLabPresets([])).toEqual([]);

    const sampleCatalog: AgrochemicalIngredient[] = [
      makeIngredient({
        id: '1',
        canonical_name: 'Matrine',
        category: 'BIO',
        formulation: 'SL',
        compatibility_tags: ['BIO_BOTANICAL'],
      }),
      makeIngredient({
        id: '2',
        canonical_name: 'Chitosan',
        category: 'BIO',
        formulation: 'SL',
        compatibility_tags: ['BIO_ELICITOR'],
      }),
      makeIngredient({
        id: '3',
        canonical_name: 'Calcium Nitrate',
        category: 'MINERAL',
        formulation: 'WG',
        compatibility_tags: ['CALCIUM'],
      }),
      makeIngredient({
        id: '4',
        canonical_name: 'MKP Sulfate',
        category: 'MINERAL',
        formulation: 'SL',
        compatibility_tags: ['PHOSPHATE_SULFATE'],
      }),
      makeIngredient({
        id: '5',
        canonical_name: 'Chlorpyrifos',
        regulatory_status: 'BANNED',
        default_phi_days: 999,
      }),
    ];

    const presets = buildDynamicLabPresets(sampleCatalog);
    expect(presets.map((p) => p.id)).toContain('preset-safe');
    expect(presets.map((p) => p.id)).toContain('preset-precipitate');
    expect(presets.map((p) => p.id)).toContain('preset-banned');
    // Should NOT invent Sulfur+Oil preset since Sulfur & Oil are not in sampleCatalog
    expect(presets.map((p) => p.id)).not.toContain('preset-burn');
  });

  it('suggests valid 2-tank split for CRITICAL_CONFLICT pairs', () => {
    const ingA = makeIngredient({ id: 'a', canonical_name: 'Calcium Nitrate' });
    const ingB = makeIngredient({ id: 'b', canonical_name: 'MKP Sulfate' });
    const rows = [createRowFromIngredient(ingA), createRowFromIngredient(ingB)];

    const conflictResult: TankMixCheckResult = {
      overall_severity: 'CRITICAL_CONFLICT',
      max_phi_days: 0,
      requires_kcs_lab: true,
      has_unknown_material: false,
      requires_jar_test: true,
      warnings: [
        {
          rule_code: 'SYS_CALCIUM_PHOSPHATE_SULFATE',
          severity: 'CRITICAL_CONFLICT',
          pair: ['Calcium Nitrate', 'MKP Sulfate'],
          reason: 'Kết tủa',
        },
      ],
      wales_order: [],
      resolved_items: [],
    };

    const split = suggestSplitTanks(conflictResult, rows);
    expect(split).toEqual({
      tankA: ['Calcium Nitrate'],
      tankB: ['MKP Sulfate'],
    });
  });

  it('translates taxonomy tags to plain Vietnamese', () => {
    expect(getTagVietnameseLabel('BIO_FUNGUS')).toBe('Nấm đối kháng sống');
    expect(getTagVietnameseLabel('PROHIBITED_SUBSTANCE')).toBe('Chất cấm lưu hành');
  });

  it('builds escaped A4 Mixing Guide HTML with dynamic cooperative name and W-A-L-E-S order', () => {
    const ing = makeIngredient({ id: 'i1', canonical_name: 'Matrine', form: 'SL' } as any);
    const row = createRowFromIngredient({ ...ing, formulation: 'SL' }, 25);
    const html = buildMixingGuideHtml({
      cooperativeName: 'HTX Động <Test>',
      preparedBy: 'Kỹ sư A',
      activityDate: '2026-12-25',
      plotLabel: 'NM-01',
      tankCapacityLiters: 20,
      tankCount: 2,
      effectiveMaxPhi: 3,
      safeHarvestDate: '2026-12-28',
      rows: [row],
      result: {
        overall_severity: 'SAFE',
        max_phi_days: 3,
        requires_kcs_lab: false,
        has_unknown_material: false,
        requires_jar_test: false,
        warnings: [],
        wales_order: [
          {
            rank: 3,
            code: 'L',
            label: 'Dung dịch lỏng',
            material_name: 'Matrine',
            active_ingredient: 'Matrine',
            formulation: 'SL',
          },
        ],
        resolved_items: [
          {
            index: 0,
            material_name: 'Matrine',
            active_ingredient: 'Matrine',
            formulation: 'SL',
            compatibility_tags: ['BIO_BOTANICAL'],
            server_phi_days: 3,
            is_unknown_material: false,
          },
        ],
      },
    });

    expect(html).toContain('HTX Động &lt;Test&gt;');
    expect(html).toContain('PHIẾU HƯỚNG DẪN PHA BÌNH PHUN');
    expect(html).toContain('40 Lít');
    expect(html).toContain('word-break: break-word');
    expect(html).not.toContain('text-overflow: ellipsis');
  });

  it('builds stable deduplication signature regardless of reagent order', () => {
    const rowA = createRowFromIngredient(makeIngredient({ id: 'a', canonical_name: 'Matrine' }), 20);
    const rowB = createRowFromIngredient(makeIngredient({ id: 'b', canonical_name: 'Chitosan' }), 30);

    const sig1 = buildSimulationSignature({
      plotId: 'p1',
      activityDate: '2026-12-25',
      tankCapacityLiters: 20,
      tankCount: 1,
      rows: [rowA, rowB],
    });
    const sig2 = buildSimulationSignature({
      plotId: 'p1',
      activityDate: '2026-12-25',
      tankCapacityLiters: 20,
      tankCount: 1,
      rows: [rowB, rowA],
    });
    expect(sig1).toBe(sig2);
  });

  it('detects same-tank IRAC resistance group duplicate in offline checker', () => {
    const ing1 = makeIngredient({
      id: 'aba',
      canonical_name: 'Abamectin',
      resistance_group: 'IRAC 6',
      formulation: 'EC',
    });
    const ing2 = makeIngredient({
      id: 'ema',
      canonical_name: 'Emamectin benzoate',
      resistance_group: 'IRAC 6',
      formulation: 'WG',
    });
    const offline = evaluateTankMixOffline(
      [
        { material_name: 'Abamectin 3.6EC', active_ingredient: 'Abamectin', quantity_applied: 50, unit: 'ml' },
        { material_name: 'Proclaim 5WG', active_ingredient: 'Emamectin benzoate', quantity_applied: 30, unit: 'g' },
      ],
      [ing1, ing2],
      []
    );
    expect(offline.overall_severity).toBe('CAUTION');
    expect(offline.warnings.map((w) => w.rule_code)).toContain('SYS_DUPLICATE_RESISTANCE_GROUP');
  });
});
