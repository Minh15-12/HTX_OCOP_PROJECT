import React, { useMemo, useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ShieldCheck, Landmark, Layers, Copy, Edit3, Send, Trash2, Archive, Plus, FileUp } from 'lucide-react';
import { PageHeader } from '@/layouts/PageHeader';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastNotification';
import type { FormattedError } from '@/services/errorAdapter';
import { ScoreProgress } from '../components/criteria/ScoreProgress';
import { CriteriaNodeModal } from '../components/criteria/CriteriaNodeModal';
import { apiClient } from '@/services/apiClient';
import { useAuthStore } from '@/stores/authStore';
import {
  CriteriaGroupItem,
  CriteriaVersionItem,
  OCOP_26_SUB_PRODUCT_SETS,
  CRITERIA_TREES_BY_CATEGORY,
} from '../data/criteriaCatalogData';
import {
  centralScoreRange,
  provinceScoreRange,
  starRangeSubtitle,
} from '../utils/starRuleLabels';
import { SubProductSetSelector } from '../components/criteria/SubProductSetSelector';
import { CriteriaImportModal } from '../components/criteria/CriteriaImportModal';
import { CriteriaGroupCard } from '../components/criteria/CriteriaGroupCard';
import { CriteriaVersionBuilderPanel } from '../components/criteria/CriteriaVersionBuilderPanel';
import {
  CriteriaVersionFormValues,
  CriteriaVersionManageModal,
} from '../components/criteria/CriteriaVersionManageModal';
import {
  LEVEL_LABEL,
  NodePayload,
  NodeTarget,
  archiveVersion,
  deleteNode,
  deleteVersion,
  saveNode,
  scoreState,
  totalScoreOf,
} from '../api/criteriaApi';

type PendingAction =
  | { kind: 'publish' | 'archive' | 'deleteVersion' }
  | { kind: 'deleteNode'; target: NodeTarget };

interface CouncilLevelApiItem {
  id: string;
  code: string;
  name: string;
  description?: string;
}

export const CriteriaPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuthStore();
  const canManageCriteria = hasPermission('OCOP_CRITERIA.MANAGE');
  const { showToast } = useToast();
  const [nodeTarget, setNodeTarget] = useState<NodeTarget | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('FOOD');
  const [selectedSubSetId, setSelectedSubSetId] = useState<string>('sp-01');
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [modalMode, setModalMode] = useState<'CLONE' | 'EDIT' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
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

  const { data: versionDetailData, isLoading: detailLoading, isError: detailError } = useQuery({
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
            ? `5 Sao OCOP Quốc gia (${centralScoreRange()})`
            : `3 - 4 Sao OCOP cấp Tỉnh (${provinceScoreRange()})`,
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
        starTarget: `3 - 4 Sao OCOP (${provinceScoreRange()})`,
        authorityRole:
          'UBND cấp Tỉnh đánh giá, phê duyệt 3-4 sao & đề xuất 5 sao (QĐ 1489/QĐ-TTg bãi bỏ cấp Huyện)',
        badgeColor: 'border-l-emerald-600 bg-emerald-50/30',
        icon: <Award className="w-5 h-5 text-emerald-700" />,
      },
      {
        id: 'central',
        code: 'CENTRAL',
        name: 'Hội đồng Đánh giá OCOP cấp Trung ương',
        starTarget: `5 Sao OCOP Quốc gia (${centralScoreRange()})`,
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
    if (!Array.isArray(groups)) return null;

    return groups.map((g: any) => ({
      id: String(g.id),
      code: String(g.code),
      name: String(g.name),
      description: g.description,
      criteria: (g.criteria || []).map((c: any) => {
        const indicators = (c.indicators || []).map((ind: any) => ({
          id: String(ind.id),
          code: String(ind.code),
          name: String(ind.name),
          description: ind.description,
          max_score: Number(ind.max_score ?? 0),
          is_mandatory: Boolean(ind.is_mandatory ?? ind.mandatory),
        }));
        const computedCritMax =
          indicators.length > 0
            ? indicators.reduce((s: number, i: any) => s + i.max_score, 0)
            : Number(c.max_score ?? 0);
        return {
          id: String(c.id),
          code: String(c.code),
          name: String(c.name),
          description: c.description,
          mandatory: Boolean(c.mandatory),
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
  const status = activeVersionMeta?.status;
  const isDraft = status === 'DRAFT';
  // Cây từ CSDL chỉ áp dụng cho sp-01. Bản nháp rỗng vẫn hiện cây rỗng để thêm nhóm.
  const showDbTree =
    selectedSubSetId === 'sp-01' && dbGroupsTree !== null && (isDraft || dbGroupsTree.length > 0);
  const activeTree: CriteriaGroupItem[] = showDbTree
    ? dbGroupsTree
    : CRITERIA_TREES_BY_CATEGORY[currentCategoryKey];
  const canEdit = canManageCriteria && isDraft;
  const canEditTree = canEdit && showDbTree;
  const totalScore = totalScoreOf(dbGroupsTree ?? []);
  const publishable = dbGroupsTree !== null && scoreState(totalScore).valid;

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] }),
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] }),
    ]);

  const handleTreeError = (err: FormattedError) => {
    showToast(err.message, 'error');
    if (err.code === 'CRITERIA_VERSION_IMMUTABLE') {
      setNodeTarget(null);
      refresh();
    }
  };

  const nodeMutation = useMutation<unknown, FormattedError, NodePayload>({
    mutationFn: (payload) => saveNode(nodeTarget as NodeTarget, payload),
    onSuccess: async () => {
      setNodeTarget(null);
      showToast('Đã lưu thay đổi', 'success');
      await refresh();
    },
    onError: handleTreeError,
  });

  const removeMutation = useMutation<unknown, FormattedError, PendingAction>({
    mutationFn: (action) => {
      if (action.kind === 'deleteNode') return deleteNode(action.target);
      if (action.kind === 'archive') return archiveVersion(effectiveVersionId);
      return deleteVersion(effectiveVersionId);
    },
    onSuccess: async (_data, action) => {
      setPending(null);
      if (action.kind === 'deleteVersion') {
        queryClient.removeQueries({ queryKey: ['criteria-version-detail', effectiveVersionId] });
        setSelectedVersionId('');
        await queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      } else {
        await refresh();
      }
      showToast(action.kind === 'archive' ? 'Đã lưu trữ phiên bản' : 'Đã xóa', 'success');
    },
    onError: (err) => {
      setPending(null);
      handleTreeError(err);
    },
  });

  const openNode = (target: NodeTarget) => {
    nodeMutation.reset();
    setNodeTarget(target);
  };

  const deleteMessage = (target: NodeTarget) => {
    const label = `${LEVEL_LABEL[target.level]} [${target.node?.code}] ${target.node?.name}`;
    const groups = dbGroupsTree ?? [];
    if (target.level === 'group') {
      const criteria = groups.find((g) => g.id === target.node?.id)?.criteria ?? [];
      const indicators = criteria.reduce((n, c) => n + c.indicators.length, 0);
      return `Xóa ${label}? ${criteria.length} tiêu chí và ${indicators} chỉ tiêu bên trong cũng bị xóa.`;
    }
    if (target.level === 'criterion') {
      const criterion = groups.flatMap((g) => g.criteria).find((c) => c.id === target.node?.id);
      return `Xóa ${label}? ${criterion?.indicators.length ?? 0} chỉ tiêu bên trong cũng bị xóa.`;
    }
    return `Xóa ${label}?`;
  };

  const confirmMessage = () => {
    if (!pending) return '';
    if (pending.kind === 'deleteNode') return deleteMessage(pending.target);
    const code = activeVersionMeta?.version_code;
    if (pending.kind === 'publish') return `Phát hành phiên bản [${code}]? Sau khi phát hành sẽ không sửa được.`;
    if (pending.kind === 'archive') return `Lưu trữ phiên bản [${code}]? Hồ sơ mới sẽ không dùng được phiên bản này.`;
    return `Xóa bản nháp [${code}] cùng toàn bộ nội dung? Không thể hoàn tác.`;
  };

  const runPending = () => {
    if (!pending) return;
    if (pending.kind === 'publish') {
      publishMutation.mutate(effectiveVersionId, { onSettled: () => setPending(null) });
    } else {
      removeMutation.mutate(pending);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bộ Tiêu Chí Quốc Gia OCOP"
        subtitle={`Cấu trúc cây chỉ tiêu, thang điểm (${starRangeSubtitle()}) và phân cấp 2 cấp Hội đồng theo QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg`}
      />

      {canManageCriteria && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-sky-50 border-sky-200 text-sky-900"
          >
            <FileUp className="w-3.5 h-3.5" /> Nhập từ PDF / Word
          </button>
        </div>
      )}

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
                  ? 'Đã lưu trữ'
                  : 'Ban hành chính thức'
              }
            />
            {canManageCriteria && effectiveVersionId && (
              <>
                <button type="button" onClick={() => { setActionFeedback(null); setModalMode('CLONE'); }} className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-emerald-50 border-emerald-200 text-emerald-800">
                  <Copy className="w-3.5 h-3.5" /> Nhân bản (Clone)
                </button>
                {isDraft && (
                  <>
                    <button type="button" onClick={() => { setActionFeedback(null); setModalMode('EDIT'); }} className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-amber-50 border-amber-200 text-amber-900">
                      <Edit3 className="w-3.5 h-3.5" /> Sửa bản nháp
                    </button>
                    <button type="button" disabled={!publishable || publishMutation.isPending} title={publishable ? '' : 'Tổng điểm phải đúng 100.0đ'} onClick={() => setPending({ kind: 'publish' })} className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-emerald-700 border-emerald-700 text-white">
                      <Send className="w-3.5 h-3.5" /> Phát hành
                    </button>
                    <button type="button" onClick={() => setPending({ kind: 'deleteVersion' })} className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-rose-50 border-rose-200 text-rose-800">
                      <Trash2 className="w-3.5 h-3.5" /> Xóa bản nháp
                    </button>
                  </>
                )}
                {status === 'PUBLISHED' && (
                  <button type="button" onClick={() => setPending({ kind: 'archive' })} className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-slate-50 border-slate-200 text-slate-800">
                  <Archive className="w-3.5 h-3.5" /> Lưu trữ
                </button>
                )}
              </>
            )}
          </div>
        </div>

        {canEdit && dbGroupsTree && <ScoreProgress total={totalScore} />}
        {canEdit && !publishable && dbGroupsTree && (
          <p className="mb-4 text-xs text-slate-500">Nút Phát hành mở khi tổng điểm đúng 100.0đ.</p>
        )}
        {detailLoading && <p className="mb-4 text-xs text-slate-500">Đang tải cây tiêu chí...</p>}
        {detailError && (
          <p role="alert" className="mb-4 text-xs font-bold text-rose-700">Không tải được cây tiêu chí của phiên bản này. Cây bên dưới chỉ là cấu trúc tham chiếu.</p>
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
          {canEditTree && (
            <button type="button" onClick={() => openNode({ level: 'group', parentId: effectiveVersionId })} className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Thêm nhóm
            </button>
          )}
          {canEditTree && activeTree.length === 0 && (
            <p className="text-xs text-slate-500">Bản nháp chưa có nhóm tiêu chí nào.</p>
          )}
          {activeTree.map((group) => (
            <CriteriaGroupCard
              key={group.id}
              group={group}
              versionId={effectiveVersionId}
              actions={canEditTree ? { onEdit: openNode, onDelete: (target) => setPending({ kind: 'deleteNode', target }) } : undefined}
            />
          ))}
        </div>
      </Card>

      {nodeTarget && (
        <CriteriaNodeModal
          target={nodeTarget}
          isSubmitting={nodeMutation.isPending}
          error={nodeMutation.error}
          onClose={() => setNodeTarget(null)}
          onSubmit={(payload) => nodeMutation.mutate(payload)}
        />
      )}

      <ConfirmDialog
        isOpen={pending !== null}
        message={confirmMessage()}
        variant={pending?.kind === 'publish' ? 'primary' : 'danger'}
        isLoading={removeMutation.isPending || publishMutation.isPending}
        onClose={() => setPending(null)}
        onConfirm={runPending}
      />

      <CriteriaImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onOpenDraft={(id) => {
          setSelectedVersionId(id);
          setSelectedSubSetId('sp-01');
        }}
      />

      {/* Version Builder: cấu hình quy tắc chấm điểm & điều kiện bắt buộc cho phiên bản nháp */}
      {canManageCriteria && isDraft && effectiveVersionId && (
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
