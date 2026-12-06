import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, ShieldCheck, Landmark, Layers } from 'lucide-react';
import { PageHeader } from '@/layouts/PageHeader';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiClient } from '@/services/apiClient';
import {
  CriteriaGroupItem,
  CriteriaVersionItem,
  OCOP_26_SUB_PRODUCT_SETS,
  CRITERIA_TREES_BY_CATEGORY,
} from '../data/criteriaCatalogData';
import { SubProductSetSelector } from '../components/criteria/SubProductSetSelector';
import { CriteriaGroupCard } from '../components/criteria/CriteriaGroupCard';

interface CouncilLevelApiItem {
  id: string;
  code: string;
  name: string;
  description?: string;
}

export const CriteriaPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('FOOD');
  const [selectedSubSetId, setSelectedSubSetId] = useState<string>('sp-01');
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');

  const activeSubSet =
    OCOP_26_SUB_PRODUCT_SETS.find((s) => s.id === selectedSubSetId) ||
    OCOP_26_SUB_PRODUCT_SETS[0];

  const { data: councilRes } = useQuery({
    queryKey: ['ocop-council-levels'],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/council-levels');
      return (res?.data || []) as CouncilLevelApiItem[];
    },
  });

  const { data: versionsData, isError: versionsError } = useQuery({
    queryKey: ['criteria-versions'],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/criteria-versions', { params: { per_page: 20 } });
      return res;
    },
  });

  const versionList: CriteriaVersionItem[] = useMemo(() => {
    const raw = versionsData?.data?.data || versionsData?.data || [];
    return Array.isArray(raw) ? raw : [];
  }, [versionsData]);

  const effectiveVersionId = useMemo(() => {
    if (selectedVersionId) return selectedVersionId;
    const qd1489 = versionList.find((v) => v.version_code?.includes('1489'));
    return qd1489?.id || versionList[0]?.id || '';
  }, [selectedVersionId, versionList]);

  const activeVersionMeta = useMemo(
    () => versionList.find((v) => v.id === effectiveVersionId) || versionList[0],
    [versionList, effectiveVersionId]
  );

  const { data: versionDetailData } = useQuery({
    queryKey: ['criteria-version-detail', effectiveVersionId],
    enabled: Boolean(effectiveVersionId),
    queryFn: async () => {
      const res: any = await apiClient.get(`/ocop/criteria-versions/${effectiveVersionId}`);
      return res?.data || res;
    },
  });

  // QĐ 1489/QĐ-TTg (06/07/2025): Bãi bỏ cấp Huyện; chỉ còn cấp Tỉnh (3-4 sao) & cấp Trung ương (5 sao)
  const councilLevelCards = useMemo(() => {
    const serverLevels = Array.isArray(councilRes)
      ? councilRes.filter((l) => l.code !== 'DISTRICT')
      : [];

    if (serverLevels.length > 0) {
      return serverLevels.map((lvl) => {
        const isCentral = lvl.code === 'CENTRAL' || lvl.code === 'NATIONAL';
        return {
          id: lvl.id,
          code: lvl.code,
          name: lvl.name,
          starTarget: isCentral
            ? '5 Sao OCOP Quốc gia (90 - 100 điểm)'
            : '3 - 4 Sao OCOP cấp Tỉnh (50 - 89 điểm)',
          authorityRole:
            lvl.description ||
            (isCentral
              ? 'Bộ Nông nghiệp & Môi trường chủ trì đánh giá và công nhận 5 sao'
              : 'UBND cấp Tỉnh trực tiếp tiếp nhận, đánh giá và phân hạng đến 4 sao'),
          badgeColor: isCentral
            ? 'border-l-blue-600 bg-blue-50/30'
            : 'border-l-emerald-600 bg-emerald-50/30',
          icon: isCentral ? (
            <Landmark className="w-5 h-5 text-blue-700" />
          ) : (
            <Award className="w-5 h-5 text-emerald-700" />
          ),
        };
      });
    }

    return [
      {
        id: 'province',
        code: 'PROVINCE',
        name: 'Hội đồng Đánh giá OCOP cấp Tỉnh / Thành phố',
        starTarget: '3 - 4 Sao OCOP (50 - 89 điểm)',
        authorityRole:
          'UBND cấp Tỉnh đánh giá, phê duyệt 3-4 sao & đề xuất 5 sao (QĐ 1489/QĐ-TTg bãi bỏ cấp Huyện)',
        badgeColor: 'border-l-emerald-600 bg-emerald-50/30',
        icon: <Award className="w-5 h-5 text-emerald-700" />,
      },
      {
        id: 'central',
        code: 'CENTRAL',
        name: 'Hội đồng Đánh giá OCOP cấp Trung ương',
        starTarget: '5 Sao OCOP Quốc gia (90 - 100 điểm)',
        authorityRole:
          'Bộ Nông nghiệp & Môi trường chủ trì đánh giá và ban hành quyết định công nhận Quốc gia',
        badgeColor: 'border-l-blue-600 bg-blue-50/30',
        icon: <Landmark className="w-5 h-5 text-blue-700" />,
      },
    ];
  }, [councilRes]);

  // Map live DB tree when viewing Fresh Agro (sp-01) and DB groups exist; fallback gracefully
  const dbGroupsTree: CriteriaGroupItem[] | null = useMemo(() => {
    const groups = versionDetailData?.groups;
    if (!Array.isArray(groups) || groups.length === 0) return null;

    return groups.map((g: any) => ({
      id: g.id,
      code: g.code,
      name: g.name,
      maxScore: (g.criteria || []).reduce(
        (sum: number, c: any) => sum + Number(c.max_score || 0),
        0
      ),
      criteria: (g.criteria || []).map((c: any) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        maxScore: Number(c.max_score || 0),
        mandatory: Boolean(c.mandatory),
        description: c.description || '',
        indicators: (c.indicators || []).map((ind: any) => ({
          id: ind.id,
          code: ind.code,
          name: ind.name,
          maxScore: Number(ind.max_score || 0),
          mandatory: Boolean(ind.mandatory),
          evidenceHint: ind.evidence_requirement?.description || ind.description || '',
          ratingLevels: Array.isArray(ind.scoring_rules)
            ? ind.scoring_rules.map((r: any) => ({
                score: Number(r.score),
                label: r.label,
              }))
            : [],
        })),
      })),
    }));
  }, [versionDetailData]);

  const currentCategoryKey =
    selectedCategory in CRITERIA_TREES_BY_CATEGORY ? selectedCategory : 'FOOD';
  const activeTree: CriteriaGroupItem[] =
    selectedSubSetId === 'sp-01' && dbGroupsTree
      ? dbGroupsTree
      : CRITERIA_TREES_BY_CATEGORY[currentCategoryKey];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bộ Tiêu Chí Quốc Gia OCOP"
        subtitle="Cấu trúc cây chỉ tiêu, thang điểm (3 sao: 50-69đ, 4 sao: 70-89đ, 5 sao: ≥90đ) và phân cấp 2 cấp Hội đồng theo QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg"
      />

      {/* Council Levels Header Cards phân cấp theo QĐ 1489/QĐ-TTg (bãi bỏ cấp Huyện) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {councilLevelCards.map((cl) => (
          <Card key={cl.id} className={`p-4 border-l-4 ${cl.badgeColor} transition-all shadow-xs`}>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-xs shrink-0 mt-0.5">
                {cl.icon}
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-black text-slate-900 leading-snug">{cl.name}</h4>
                <div className="text-[11px] font-bold text-emerald-900">{cl.starTarget}</div>
                <p className="text-[11px] text-slate-500 leading-snug">{cl.authorityRole}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Version & Product Category Selector Card */}
      <Card className="p-5">
        {versionsError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
            Không thể tải phiên bản bộ tiêu chí từ máy chủ. Đang hiển thị cấu trúc tham chiếu ngoại tuyến QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg.
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-[#15803d] tracking-wider uppercase flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> QĐ 148/QĐ-TTg (2023) &amp; QĐ 1489/QĐ-TTg (06/07/2025)
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900 mt-0.5">
              {activeVersionMeta?.name || 'Bộ Tiêu Chí Quốc Gia Đánh Giá & Phân Hạng OCOP'}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {versionList.length > 0 && (
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <select
                  aria-label="Chọn phiên bản bộ tiêu chí"
                  value={effectiveVersionId}
                  onChange={(e) => setSelectedVersionId(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
                >
                  {versionList.map((ver) => (
                    <option key={ver.id} value={ver.id}>
                      {ver.version_code} ({ver.effective_from || 'Mặc định'})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <StatusBadge
              status={activeVersionMeta?.status || 'PUBLISHED'}
              label="Ban hành chính thức"
            />
          </div>
        </div>

        {/* 26 Sub-Product Sets Selector */}
        <SubProductSetSelector
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          selectedSubSetId={selectedSubSetId}
          setSelectedSubSetId={setSelectedSubSetId}
          activeSubSet={activeSubSet}
        />

        {/* Criteria Tree Hierarchy */}
        <div className="space-y-6">
          {activeTree.map((group) => (
            <CriteriaGroupCard key={group.id} group={group} />
          ))}
        </div>
      </Card>
    </div>
  );
};

export default CriteriaPage;
