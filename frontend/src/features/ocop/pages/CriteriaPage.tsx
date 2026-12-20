import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ShieldCheck, Landmark, Layers, Copy, Edit3, Send, Loader2, Archive, Trash2 } from 'lucide-react';
import { PageHeader } from '@/layouts/PageHeader';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiClient } from '@/services/apiClient';
import { ocopServiceFull } from '@/services/ocopService';
import { useAuthStore } from '@/stores/authStore';
import {
  CriteriaGroupItem,
  CriteriaVersionItem,
  OCOP_26_SUB_PRODUCT_SETS,
  CRITERIA_TREES_BY_CATEGORY,
} from '../data/criteriaCatalogData';
import { SubProductSetSelector } from '../components/criteria/SubProductSetSelector';
import { CriteriaGroupCard } from '../components/criteria/CriteriaGroupCard';
import { CriteriaVersionBuilderPanel } from '../components/criteria/CriteriaVersionBuilderPanel';
import {
  CriteriaVersionFormValues,
  CriteriaVersionManageModal,
} from '../components/criteria/CriteriaVersionManageModal';

interface CouncilLevelApiItem {
  id: string;
  code: string;
  name: string;
  description?: string;
}

export const CriteriaPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasRole } = useAuthStore();
  const canManageCriteria = hasRole(['SYSTEM_ADMIN', 'HTX_OWNER', 'ADMIN']);

  const [selectedCategory, setSelectedCategory] = useState<string>('FOOD');
  const [selectedSubSetId, setSelectedSubSetId] = useState<string>('sp-01');
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [modalMode, setModalMode] = useState<'CLONE' | 'EDIT' | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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

  const versionMutation = useMutation({
    mutationFn: async (values: CriteriaVersionFormValues) => {
      if (!effectiveVersionId) throw new Error('Chưa chọn phiên bản nguồn');
      if (modalMode === 'CLONE') {
        const res: any = await apiClient.post(`/ocop/criteria-versions/${effectiveVersionId}/clone`, values);
        return res?.data || res;
      }
      const res: any = await apiClient.patch(`/ocop/criteria-versions/${effectiveVersionId}`, {
        name: values.name,
        effective_from: values.effective_from || null,
        effective_to: values.effective_to || null,
      });
      return res?.data || res;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
      if (modalMode === 'CLONE' && data?.id) {
        setSelectedVersionId(String(data.id));
      }
      setActionFeedback({
        type: 'success',
        text:
          modalMode === 'CLONE'
            ? `Đã nhân bản phiên bản [${data?.version_code || ''}] thành bản nháp mới!`
            : 'Đã cập nhật thông tin bản nháp bộ tiêu chí!',
      });
      setModalMode(null);
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        text: err?.message || err?.response?.data?.message || 'Thao tác phiên bản tiêu chí thất bại',
      });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async (versionId: string) => {
      const res: any = await apiClient.post(`/ocop/criteria-versions/${versionId}/publish`);
      return res?.data || res;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
      setActionFeedback({
        type: 'success',
        text: `Đã phát hành chính thức phiên bản [${data?.version_code || ''}]!`,
      });
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        text: err?.message || err?.response?.data?.message || 'Không thể phát hành (kiểm tra tổng điểm phải bằng 100.0đ)',
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (versionId: string) => ocopServiceFull.archiveCriteriaVersion(versionId),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
      setActionFeedback({
        type: 'success',
        text: `Đã chuyển phiên bản [${data?.version_code || activeVersionMeta?.version_code || ''}] sang trạng thái Lưu trữ (ARCHIVED). Các hồ sơ cũ vẫn được bảo toàn nguyên vẹn.`,
      });
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Lưu trữ phiên bản thất bại',
      });
    },
  });

  const deleteDraftMutation = useMutation({
    mutationFn: (versionId: string) => ocopServiceFull.deleteCriteriaVersion(versionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
      setSelectedVersionId('');
      setActionFeedback({
        type: 'success',
        text: `Đã xóa bản nháp phiên bản [${activeVersionMeta?.version_code || ''}].`,
      });
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Không thể xóa bản nháp',
      });
    },
  });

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
      id: String(g.id),
      code: String(g.code),
      name: String(g.name),
      criteria: (g.criteria || []).map((c: any) => {
        const indicators = (c.indicators || []).map((ind: any) => ({
          id: String(ind.id),
          code: String(ind.code),
          name: String(ind.name),
          max_score: Number(ind.max_score ?? 0),
          is_mandatory: Boolean(ind.is_mandatory ?? ind.mandatory),
        }));
        const computedCritMax =
          c.max_score !== undefined && c.max_score !== null
            ? Number(c.max_score)
            : indicators.reduce((s: number, i: any) => s + i.max_score, 0);
        return {
          id: String(c.id),
          code: String(c.code),
          name: String(c.name),
          max_score: computedCritMax,
          indicators,
        };
      }),
    }));
  }, [versionDetailData]);

  const draftTotalScore = useMemo(() => {
    if (typeof versionDetailData?.total_score === 'number') {
      return Math.round(versionDetailData.total_score * 100) / 100;
    }
    const groups = versionDetailData?.groups;
    if (!Array.isArray(groups)) return 0;
    const sum = groups.reduce(
      (gSum: number, g: any) =>
        gSum +
        (g.criteria || []).reduce(
          (cSum: number, c: any) =>
            cSum +
            (c.indicators || []).reduce((iSum: number, i: any) => iSum + Number(i.max_score ?? 0), 0),
          0
        ),
      0
    );
    return Math.round(sum * 100) / 100;
  }, [versionDetailData]);

  const isDraftScoreReady = Math.abs(draftTotalScore - 100.0) <= 0.001;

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
              label={
                activeVersionMeta?.status === 'DRAFT'
                  ? 'Bản nháp (Có thể chỉnh sửa)'
                  : activeVersionMeta?.status === 'ARCHIVED' || activeVersionMeta?.status === 'RETIRED'
                  ? 'Đã lưu trữ (Ngừng áp dụng mới)'
                  : 'Ban hành chính thức'
              }
            />
            {canManageCriteria && effectiveVersionId && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActionFeedback(null);
                    setModalMode('CLONE');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Nhân bản (Clone)
                </button>
                {(activeVersionMeta?.status === 'PUBLISHED' || activeVersionMeta?.status === 'ACTIVE') && (
                  <button
                    type="button"
                    disabled={archiveMutation.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Chuyển phiên bản [${activeVersionMeta.version_code}] sang trạng thái Lưu trữ (ARCHIVED)? Hồ sơ cũ vẫn đọc bình thường nhưng không thể chọn cho hồ sơ mới.`
                        )
                      ) {
                        archiveMutation.mutate(effectiveVersionId);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {archiveMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )}
                    Lưu trữ
                  </button>
                )}
                {activeVersionMeta?.status === 'DRAFT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActionFeedback(null);
                        setModalMode('EDIT');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Sửa bản nháp
                    </button>
                    <button
                      type="button"
                      disabled={publishMutation.isPending || !isDraftScoreReady}
                      title={
                        isDraftScoreReady
                          ? 'Phát hành phiên bản đủ 100.0đ'
                          : `Tổng điểm hiện tại là ${draftTotalScore.toFixed(1)}đ — cần đạt đúng 100.0đ để phát hành`
                      }
                      onClick={() => {
                        if (window.confirm(`Phát hành chính thức phiên bản [${activeVersionMeta.version_code}]? Sau khi phát hành sẽ khóa chỉnh sửa.`)) {
                          publishMutation.mutate(effectiveVersionId);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {publishMutation.isPending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Phát hành
                    </button>
                    <button
                      type="button"
                      disabled={deleteDraftMutation.isPending}
                      onClick={() => {
                        if (window.confirm(`Xóa vĩnh viễn bản nháp [${activeVersionMeta.version_code}]?`)) {
                          deleteDraftMutation.mutate(effectiveVersionId);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {deleteDraftMutation.isPending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Xóa nháp
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {activeVersionMeta?.status === 'DRAFT' && (
          <div
            className={`mb-4 p-3 rounded-xl border text-xs space-y-1.5 ${
              isDraftScoreReady
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : draftTotalScore > 100
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span>
                Tiến độ tổng điểm bản nháp:{' '}
                <span className="font-mono text-sm">{draftTotalScore.toFixed(1)} / 100.0đ</span>
              </span>
              <span>
                {isDraftScoreReady
                  ? 'Đủ điều kiện phát hành (100.0đ)'
                  : draftTotalScore > 100
                  ? `Vượt quá ${(draftTotalScore - 100).toFixed(1)}đ — cần giảm điểm chỉ tiêu`
                  : `Còn thiếu ${(100 - draftTotalScore).toFixed(1)}đ để đủ 100.0đ`}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden border border-black/5">
              <div
                className={`h-full transition-all ${
                  isDraftScoreReady ? 'bg-emerald-600' : draftTotalScore > 100 ? 'bg-rose-600' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(Math.max(draftTotalScore, 0), 100)}%` }}
              />
            </div>
          </div>
        )}

        {actionFeedback && (
          <div
            className={`mb-4 p-3 rounded-xl border text-xs font-bold ${
              actionFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {actionFeedback.text}
          </div>
        )}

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

      {/* Version Builder: cấu hình DB cho phiên bản nháp */}
      {canManageCriteria && activeVersionMeta?.status === 'DRAFT' && (
        <CriteriaVersionBuilderPanel
          versionId={effectiveVersionId}
          detail={versionDetailData}
          canManage={canManageCriteria}
        />
      )}

      <CriteriaVersionManageModal
        isOpen={modalMode !== null}
        mode={modalMode || 'CLONE'}
        sourceVersion={activeVersionMeta}
        isSubmitting={versionMutation.isPending}
        errorMessage={actionFeedback?.type === 'error' ? actionFeedback.text : null}
        onClose={() => setModalMode(null)}
        onSubmit={(values) => versionMutation.mutate(values)}
      />
    </div>
  );
};

export default CriteriaPage;
