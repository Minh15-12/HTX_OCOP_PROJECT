import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, ShieldCheck, Scale, Landmark } from 'lucide-react';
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

export const CriteriaPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('FOOD');
  const [selectedSubSetId, setSelectedSubSetId] = useState<string>('sp-01');

  const activeSubSet =
    OCOP_26_SUB_PRODUCT_SETS.find((s) => s.id === selectedSubSetId) ||
    OCOP_26_SUB_PRODUCT_SETS[0];

  // Query Criteria Versions
  const { data: versionsData } = useQuery({
    queryKey: ['criteria-versions'],
    queryFn: async () => {
      try {
        const res: any = await apiClient.get('/ocop/criteria-versions');
        return res.data || res;
      } catch {
        return {
          data: [
            {
              id: 'ver-2026',
              version_code: 'OCOP-VER-2026',
              name: 'Bộ Tiêu Chí Quốc Gia Đánh Giá & Phân Hạng OCOP (QĐ 148 & QĐ 1489/QĐ-TTg)',
              status: 'PUBLISHED',
              effective_date: '2025-07-06',
            },
          ],
        };
      }
    },
  });

  // 3 Cấp Hội đồng thẩm định phân cấp theo Quyết định 1489/QĐ-TTg ngày 06/07/2025
  const councilLevelStandards = [
    {
      id: 'cl-01',
      code: 'DISTRICT',
      name: 'Hội đồng Thẩm định Cấp Huyện / Thị xã',
      starTarget: '🌟🌟🌟 3 Sao OCOP (50 - 69 điểm)',
      authorityRole: 'UBND Cấp Huyện đánh giá, phê duyệt và cấp Giấy chứng nhận',
      badgeColor: 'border-l-amber-600 bg-amber-50/30',
      icon: <Scale className="w-5 h-5 text-amber-700" />,
    },
    {
      id: 'cl-02',
      code: 'PROVINCIAL',
      name: 'Hội đồng Thẩm định Cấp Tỉnh / TP',
      starTarget: '🌟🌟🌟🌟 4 Sao OCOP (70 - 89 điểm)',
      authorityRole: 'UBND Cấp Tỉnh công nhận 4 sao; thẩm định sơ tuyển đề xuất 5 sao',
      badgeColor: 'border-l-emerald-600 bg-emerald-50/30',
      icon: <Award className="w-5 h-5 text-emerald-700" />,
    },
    {
      id: 'cl-03',
      code: 'NATIONAL',
      name: 'Hội đồng Đánh giá Cấp Trung Ương',
      starTarget: '🌟🌟🌟🌟🌟 5 Sao OCOP Quốc Gia (≥ 90 điểm)',
      authorityRole: 'Bộ Nông nghiệp & PTNT chủ trì đánh giá và ban hành quyết định',
      badgeColor: 'border-l-blue-600 bg-blue-50/30',
      icon: <Landmark className="w-5 h-5 text-blue-700" />,
    },
  ];

  // Get active tree based on tab selection
  const currentCategoryKey =
    selectedCategory in CRITERIA_TREES_BY_CATEGORY ? selectedCategory : 'FOOD';
  const activeTree: CriteriaGroupItem[] = CRITERIA_TREES_BY_CATEGORY[currentCategoryKey];
  const versionList: CriteriaVersionItem[] = versionsData?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bộ Tiêu Chí Quốc Gia OCOP"
        subtitle="Tra cứu cấu trúc cây phân cấp chỉ tiêu đánh giá, khung điểm tối đa và tiêu chuẩn bắt buộc dấu sao (*) theo phân cấp QĐ 1489/QĐ-TTg"
      />

      {/* Council Levels Header Cards phân cấp theo QĐ 1489/QĐ-TTg */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {councilLevelStandards.map((cl) => (
          <Card key={cl.id} className={`p-4 border-l-4 ${cl.badgeColor} transition-all shadow-xs`}>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-xs shrink-0 mt-0.5">
                {cl.icon}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="text-xs font-black text-slate-900 leading-snug">{cl.name}</h4>
                </div>
                <div className="text-[11px] font-bold text-emerald-900">{cl.starTarget}</div>
                <p className="text-[11px] text-slate-500 leading-snug">{cl.authorityRole}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Version & Product Category Selector Card */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-[#15803d] tracking-wider uppercase flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg (Sửa đổi 2025)
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900 mt-0.5">
              {versionList[0]?.name || 'Bộ Tiêu Chí Quốc Gia Đánh Giá & Phân Hạng OCOP 2026'}
            </h3>
          </div>
          <StatusBadge status="PUBLISHED" label="Ban hành chính thức" />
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
