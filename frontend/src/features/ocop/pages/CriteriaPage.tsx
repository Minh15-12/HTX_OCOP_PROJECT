import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Award,
  BookOpen,
  Copy,
  Edit3,
  Eye,
  FileUp,
  Landmark,
  Layers,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/layouts/PageHeader';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastNotification';
import type { FormattedError } from '@/services/errorAdapter';
import { apiClient } from '@/services/apiClient';
import { useAuthStore } from '@/stores/authStore';
import { ScoreProgress } from '../components/criteria/ScoreProgress';
import { CriteriaNodeModal } from '../components/criteria/CriteriaNodeModal';
import {
  CriteriaGroupItem,
  CriteriaVersionItem,
  CRITERIA_TREES_BY_CATEGORY,
} from '../data/criteriaCatalogData';
import {
  centralScoreRange,
  provinceScoreRange,
  starRangeSubtitle,
} from '../utils/starRuleLabels';
import { findSubProductSet, normalizeProductGroupCode } from '../utils/productGroupCode';
import { SubProductSetSelector } from '../components/criteria/SubProductSetSelector';
import { CriteriaImportModal } from '../components/criteria/CriteriaImportModal';
import { CriteriaGroupCard } from '../components/criteria/CriteriaGroupCard';
import { CriteriaVersionBuilderPanel } from '../components/criteria/CriteriaVersionBuilderPanel';
import {
  CriteriaFrameworkHeaderBar,
  UNASSIGNED_FRAMEWORK_KEY,
} from '../components/criteria/CriteriaFrameworkHeaderBar';
import { CriteriaFrameworkModal } from '../components/criteria/CriteriaFrameworkModal';
import {
  CriteriaVersionFormValues,
  CriteriaVersionManageModal,
} from '../components/criteria/CriteriaVersionManageModal';
import {
  archiveCriteriaFramework,
  archiveVersion,
  createCriteriaFramework,
  CriteriaFrameworkPayload,
  CriteriaFrameworkVersionSummary,
  deleteCriteriaFramework,
  deleteNode,
  deleteVersion,
  LEVEL_LABEL,
  listCriteriaFrameworks,
  NodePayload,
  NodeTarget,
  publishCriteriaFramework,
  saveNode,
  scoreState,
  totalScoreOf,
  updateCriteriaFramework,
} from '../api/criteriaApi';

type PendingAction =
  | { kind: 'publish' | 'archive' | 'deleteVersion' }
  | { kind: 'publishFramework' | 'archiveFramework' | 'deleteFramework' }
  | { kind: 'deleteNode'; target: NodeTarget };

interface CouncilLevelApiItem {
  id: string;
  code: string;
  name: string;
  description?: string;
}

const pickPreferredVersion = (
  versions: CriteriaFrameworkVersionSummary[]
): CriteriaFrameworkVersionSummary | undefined => {
  if (versions.length === 0) return undefined;
  return (
    versions.find((v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE') ||
    versions.find((v) => v.status === 'DRAFT') ||
    versions[0]
  );
};

export const CriteriaPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuthStore();
  const canManageCriteria = hasPermission('OCOP_CRITERIA.MANAGE');
  const { showToast } = useToast();

  const [nodeTarget, setNodeTarget] = useState<NodeTarget | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const [selectedFrameworkId, setSelectedFrameworkId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('FOOD');
  const [selectedProductGroupCode, setSelectedProductGroupCode] = useState<string>('SP01');
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [showReferenceFallback, setShowReferenceFallback] = useState<boolean>(false);

  const [modalMode, setModalMode] = useState<'CLONE' | 'EDIT' | null>(null);
  const [frameworkModalMode, setFrameworkModalMode] = useState<'CREATE' | 'EDIT' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importDefaultProductGroup, setImportDefaultProductGroup] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeProductGroupCode = normalizeProductGroupCode(selectedProductGroupCode) || 'SP01';
  const activeSubSet = findSubProductSet(activeProductGroupCode);

  const { data: councilRes } = useQuery({
    queryKey: ['ocop-council-levels'],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/council-levels');
      return (res?.data || []) as CouncilLevelApiItem[];
    },
  });

  const { data: frameworks = [], isError: frameworksError } = useQuery({
    queryKey: ['criteria-frameworks'],
    queryFn: () => listCriteriaFrameworks({ per_page: 50 }),
  });

  const { data: versionsData, isError: versionsError } = useQuery({
    queryKey: ['criteria-versions'],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/criteria-versions', { params: { per_page: 100 } });
      return res;
    },
  });

  const allVersions: CriteriaVersionItem[] = useMemo(() => {
    const raw = versionsData?.data?.data || versionsData?.data || [];
    return Array.isArray(raw) ? raw : [];
  }, [versionsData]);

  const unassignedVersions = useMemo(
    () => allVersions.filter((v) => !v.framework_id),
    [allVersions]
  );

  // Mặc định chọn Bộ tiêu chí tổng thể mới nhất đang phát hành (ưu tiên QĐ 1489)
  const effectiveFrameworkId = useMemo(() => {
    if (selectedFrameworkId === UNASSIGNED_FRAMEWORK_KEY && unassignedVersions.length > 0) {
      return UNASSIGNED_FRAMEWORK_KEY;
    }
    if (selectedFrameworkId && frameworks.some((fw) => fw.id === selectedFrameworkId)) {
      return selectedFrameworkId;
    }
    const qd1489 = frameworks.find((fw) => fw.code.includes('1489'));
    if (qd1489) return qd1489.id;
    if (frameworks.length > 0) return frameworks[0].id;
    return unassignedVersions.length > 0 ? UNASSIGNED_FRAMEWORK_KEY : '';
  }, [selectedFrameworkId, frameworks, unassignedVersions]);

  const activeFramework = useMemo(
    () =>
      effectiveFrameworkId && effectiveFrameworkId !== UNASSIGNED_FRAMEWORK_KEY
        ? frameworks.find((fw) => fw.id === effectiveFrameworkId) || null
        : null,
    [frameworks, effectiveFrameworkId]
  );

  // Gom các phiên bản thuộc Framework đang chọn theo mã Bộ sản phẩm (`SP01`..`SP26`)
  const versionsByProductGroup = useMemo(() => {
    if (!activeFramework) return undefined;
    const map: Record<string, CriteriaFrameworkVersionSummary[]> = {};
    for (const ver of activeFramework.versions) {
      const norm = normalizeProductGroupCode(ver.product_group_code);
      if (!norm) continue;
      if (!map[norm]) map[norm] = [];
      map[norm].push(ver);
    }
    return map;
  }, [activeFramework]);

  // Danh sách phiên bản hiển thị cho ngữ cảnh đang chọn
  const candidateVersions: CriteriaFrameworkVersionSummary[] = useMemo(() => {
    if (effectiveFrameworkId === UNASSIGNED_FRAMEWORK_KEY) {
      return unassignedVersions;
    }
    if (!activeFramework) return [];
    const matched = versionsByProductGroup?.[activeProductGroupCode] ?? [];
    if (matched.length > 0) return matched;
    // Nếu Framework có bản chưa gán product_group_code và người dùng đang chọn đúng nó, vẫn giữ khả năng chọn
    return activeFramework.versions.filter((v) => !normalizeProductGroupCode(v.product_group_code));
  }, [effectiveFrameworkId, unassignedVersions, activeFramework, versionsByProductGroup, activeProductGroupCode]);

  const hasDbVersionForSelectedSubSet = useMemo(() => {
    if (effectiveFrameworkId === UNASSIGNED_FRAMEWORK_KEY) {
      return unassignedVersions.length > 0;
    }
    if (!activeFramework) return false;
    return (versionsByProductGroup?.[activeProductGroupCode]?.length ?? 0) > 0;
  }, [effectiveFrameworkId, unassignedVersions, activeFramework, versionsByProductGroup, activeProductGroupCode]);

  const effectiveVersionId = useMemo(() => {
    if (selectedVersionId && candidateVersions.some((v) => v.id === selectedVersionId)) {
      return selectedVersionId;
    }
    if (effectiveFrameworkId === UNASSIGNED_FRAMEWORK_KEY) {
      return pickPreferredVersion(unassignedVersions)?.id || '';
    }
    const matched = versionsByProductGroup?.[activeProductGroupCode] ?? [];
    return pickPreferredVersion(matched)?.id || '';
  }, [
    selectedVersionId,
    candidateVersions,
    effectiveFrameworkId,
    unassignedVersions,
    versionsByProductGroup,
    activeProductGroupCode,
  ]);

  const activeVersionMeta = useMemo(
    () =>
      allVersions.find((v) => v.id === effectiveVersionId) ||
      (candidateVersions.find((v) => v.id === effectiveVersionId) as CriteriaVersionItem | undefined),
    [allVersions, candidateVersions, effectiveVersionId]
  );

  // Reset cờ xem tham chiếu khi đổi Bộ sản phẩm hoặc Bộ tổng thể
  useEffect(() => {
    setShowReferenceFallback(false);
  }, [activeProductGroupCode, effectiveFrameworkId]);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['criteria-frameworks'] }),
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] }),
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] }),
    ]);

  const frameworkMutation = useMutation({
    mutationFn: async (payload: CriteriaFrameworkPayload) => {
      if (frameworkModalMode === 'EDIT' && activeFramework) {
        return updateCriteriaFramework(activeFramework.id, payload);
      }
      return createCriteriaFramework(payload);
    },
    onSuccess: async (fw) => {
      await refresh();
      setSelectedFrameworkId(fw.id);
      setFrameworkModalMode(null);
      setActionFeedback({
        type: 'success',
        text:
          frameworkModalMode === 'EDIT'
            ? `Đã cập nhật Bộ tiêu chí tổng thể [${fw.code}]!`
            : `Đã tạo Bộ tiêu chí tổng thể [${fw.code}]! Bạn có thể nhập file Word tổng hoặc nhập lẻ từng bộ sản phẩm vào đây.`,
      });
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Thao tác Bộ tiêu chí tổng thể thất bại',
      });
    },
  });

  const versionMutation = useMutation({
    mutationFn: async (values: CriteriaVersionFormValues) => {
      if (!effectiveVersionId) throw new Error('Chưa chọn phiên bản nguồn');
      if (modalMode === 'CLONE') {
        const res: any = await apiClient.post(`/ocop/criteria-versions/${effectiveVersionId}/clone`, {
          ...values,
          framework_id: activeFramework?.id ?? null,
          product_group_code: values.product_group_code || activeProductGroupCode,
        });
        return res?.data || res;
      }
      const res: any = await apiClient.patch(`/ocop/criteria-versions/${effectiveVersionId}`, {
        name: values.name,
        effective_from: values.effective_from || null,
        effective_to: values.effective_to || null,
        product_group_code: values.product_group_code || null,
      });
      return res?.data || res;
    },
    onSuccess: async (data: any) => {
      await refresh();
      if (data?.product_group_code) {
        const norm = normalizeProductGroupCode(data.product_group_code);
        if (norm) {
          setSelectedProductGroupCode(norm);
          const found = findSubProductSet(norm);
          if (found) setSelectedCategory(found.categoryKey);
        }
      }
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
        text: err?.response?.data?.message || err?.message || 'Thao tác phiên bản tiêu chí thất bại',
      });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async (versionId: string) => {
      const res: any = await apiClient.post(`/ocop/criteria-versions/${versionId}/publish`);
      return res?.data || res;
    },
    onSuccess: async (data: any) => {
      await refresh();
      setActionFeedback({
        type: 'success',
        text: `Đã phát hành chính thức phiên bản [${data?.version_code || ''}]!`,
      });
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Không thể phát hành (kiểm tra tổng điểm phải bằng 100.0đ)',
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

  const currentCategoryKey =
    selectedCategory in CRITERIA_TREES_BY_CATEGORY ? selectedCategory : 'FOOD';
  const status = activeVersionMeta?.status;
  const isDraft = status === 'DRAFT';

  // Hiển thị cây DB thật cho MỌI bộ sản phẩm SP01..SP26 đã có phiên bản trong DB
  const showDbTree = Boolean(effectiveVersionId) && dbGroupsTree !== null;
  const canEdit = canManageCriteria && isDraft && Boolean(effectiveVersionId);
  const canEditTree = canEdit && showDbTree;
  const totalScore = totalScoreOf(dbGroupsTree ?? []);
  const publishable = dbGroupsTree !== null && scoreState(totalScore).valid;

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

  const actionMutation = useMutation<any, FormattedError, PendingAction>({
    mutationFn: async (action) => {
      if (action.kind === 'deleteNode') return deleteNode(action.target);
      if (action.kind === 'archive') return archiveVersion(effectiveVersionId);
      if (action.kind === 'deleteVersion') return deleteVersion(effectiveVersionId);
      if (action.kind === 'publishFramework' && activeFramework) {
        return publishCriteriaFramework(activeFramework.id, true);
      }
      if (action.kind === 'archiveFramework' && activeFramework) {
        return archiveCriteriaFramework(activeFramework.id);
      }
      if (action.kind === 'deleteFramework' && activeFramework) {
        return deleteCriteriaFramework(activeFramework.id);
      }
      return null;
    },
    onSuccess: async (data, action) => {
      setPending(null);
      if (action.kind === 'deleteVersion') {
        queryClient.removeQueries({ queryKey: ['criteria-version-detail', effectiveVersionId] });
        setSelectedVersionId('');
        await refresh();
        showToast('Đã xóa bản nháp', 'success');
      } else if (action.kind === 'deleteFramework') {
        if (effectiveVersionId) {
          queryClient.removeQueries({ queryKey: ['criteria-version-detail', effectiveVersionId] });
        }
        setSelectedFrameworkId('');
        setSelectedVersionId('');
        setSelectedProductGroupCode('SP01');
        setActionFeedback(null);
        await refresh();
        showToast('Đã xóa Bộ tiêu chí tổng thể nháp', 'success');
      } else if (action.kind === 'publishFramework') {
        await refresh();
        const skipped = data?.skipped_drafts?.length ?? 0;
        const pubCount = data?.published_version_codes?.length ?? 0;
        const msg =
          skipped > 0
            ? `Đã phát hành Bộ tổng thể (+${pubCount} bộ đủ 100đ). Còn ${skipped} bản nháp chưa đủ 100.0đ được giữ lại ở trạng thái nháp.`
            : `Đã phát hành Bộ tiêu chí tổng thể thành công!`;
        setActionFeedback({ type: 'success', text: msg });
        showToast(msg, 'success');
      } else if (action.kind === 'archiveFramework') {
        await refresh();
        showToast('Đã lưu trữ Bộ tiêu chí tổng thể và các bộ sản phẩm bên trong', 'success');
      } else {
        await refresh();
        showToast(action.kind === 'archive' ? 'Đã lưu trữ phiên bản' : 'Đã xóa', 'success');
      }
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

  const openImportForCurrentContext = (productGroupOverride?: string | null) => {
    setImportDefaultProductGroup(productGroupOverride ?? null);
    setImportOpen(true);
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
    if (pending.kind === 'publishFramework') {
      return `Phát hành Bộ tiêu chí tổng thể [${activeFramework?.code}]? Hệ thống sẽ tự động phát hành tất cả các bản nháp bộ sản phẩm đã đạt đủ 100.0đ bên trong.`;
    }
    if (pending.kind === 'archiveFramework') {
      return `Lưu trữ Bộ tiêu chí tổng thể [${activeFramework?.code}] và toàn bộ các bộ sản phẩm đang phát hành bên trong? Hồ sơ OCOP cũ vẫn được bảo toàn nguyên vẹn.`;
    }
    if (pending.kind === 'deleteFramework') {
      return `Xóa Bộ tiêu chí tổng thể nháp [${activeFramework?.code}] cùng toàn bộ các bản nháp bộ sản phẩm bên trong? Không thể hoàn tác.`;
    }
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
      actionMutation.mutate(pending);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bộ Tiêu Chí Quốc Gia OCOP"
        subtitle={`Quản trị theo Bộ tiêu chí tổng thể (Quyết định Nhà nước) & các Bộ sản phẩm chi tiết động (${starRangeSubtitle()})`}
      />

      {/* Tầng 1: Thanh quản trị Bộ tiêu chí tổng thể (Criteria Frameworks) */}
      <CriteriaFrameworkHeaderBar
        frameworks={frameworks}
        selectedFrameworkId={effectiveFrameworkId}
        onSelectFramework={(fwId) => {
          setSelectedFrameworkId(fwId);
          setSelectedVersionId('');
          setActionFeedback(null);
        }}
        unassignedCount={unassignedVersions.length}
        canManageCriteria={canManageCriteria}
        onCreateFramework={() => {
          setActionFeedback(null);
          setFrameworkModalMode('CREATE');
        }}
        onEditFramework={() => {
          setActionFeedback(null);
          setFrameworkModalMode('EDIT');
        }}
        onOpenImport={() => openImportForCurrentContext(null)}
        onPublishFramework={() => setPending({ kind: 'publishFramework' })}
        onArchiveFramework={() => setPending({ kind: 'archiveFramework' })}
        onDeleteFramework={() => setPending({ kind: 'deleteFramework' })}
        isBusy={actionMutation.isPending || frameworkMutation.isPending}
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

      {/* Tầng 2: 26 Bộ Sản Phẩm & Cây Tiêu Chí Chi Tiết */}
      <Card className="p-5">
        {(versionsError || frameworksError) && (
          <div role="alert" className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
            Không thể tải danh sách bộ tiêu chí từ máy chủ. Vui lòng kiểm tra kết nối backend và thử lại.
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

        {/* Bộ chọn Bộ Sản Phẩm động (gắn trạng thái thực tế của Framework đang xem, không giới hạn số bộ) */}
        {effectiveFrameworkId !== UNASSIGNED_FRAMEWORK_KEY && (
          <SubProductSetSelector
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            selectedProductGroupCode={activeProductGroupCode}
            onSelectProductGroupCode={(code) => {
              setSelectedProductGroupCode(code);
              setSelectedVersionId('');
            }}
            versionsByProductGroup={versionsByProductGroup}
            frameworkName={activeFramework?.code}
          />
        )}

        {/* Thanh phiên bản chi tiết cho Bộ sản phẩm đang chọn */}
        {effectiveVersionId && activeVersionMeta ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-y border-slate-200/80 py-3.5 mb-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    {activeVersionMeta.version_code}
                  </span>
                  {activeVersionMeta.product_group_code && (
                    <span className="font-mono text-[11px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                      {normalizeProductGroupCode(activeVersionMeta.product_group_code)}
                    </span>
                  )}
                  <StatusBadge
                    status={activeVersionMeta.status || 'PUBLISHED'}
                    label={
                      activeVersionMeta.status === 'DRAFT'
                        ? 'Bản nháp (Có thể chỉnh sửa)'
                        : activeVersionMeta.status === 'ARCHIVED' || activeVersionMeta.status === 'RETIRED'
                        ? 'Đã lưu trữ'
                        : 'Ban hành chính thức'
                    }
                  />
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1 break-words">
                  {activeVersionMeta.name}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {candidateVersions.length > 1 && (
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-500" />
                    <select
                      aria-label="Chọn phiên bản của bộ sản phẩm"
                      value={effectiveVersionId}
                      onChange={(e) => setSelectedVersionId(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
                    >
                      {candidateVersions.map((ver) => (
                        <option key={ver.id} value={ver.id}>
                          {ver.version_code} ({ver.status})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {canManageCriteria && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActionFeedback(null);
                        setModalMode('CLONE');
                      }}
                      className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-emerald-50 border-emerald-200 text-emerald-800"
                    >
                      <Copy className="w-3.5 h-3.5" /> Nhân bản (Clone)
                    </button>
                    {isDraft && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionFeedback(null);
                            setModalMode('EDIT');
                          }}
                          className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-amber-50 border-amber-200 text-amber-900"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Sửa bản nháp
                        </button>
                        <button
                          type="button"
                          disabled={!publishable || publishMutation.isPending}
                          title={publishable ? '' : 'Tổng điểm phải đúng 100.0đ'}
                          onClick={() => setPending({ kind: 'publish' })}
                          className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-emerald-700 border-emerald-700 text-white"
                        >
                          <Send className="w-3.5 h-3.5" /> Phát hành
                        </button>
                        <button
                          type="button"
                          onClick={() => setPending({ kind: 'deleteVersion' })}
                          className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-rose-50 border-rose-200 text-rose-800"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Xóa bản nháp
                        </button>
                      </>
                    )}
                    {status === 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() => setPending({ kind: 'archive' })}
                        className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-slate-50 border-slate-200 text-slate-800"
                      >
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
            {detailLoading && <p className="mb-4 text-xs text-slate-500">Đang tải cây tiêu chí từ CSDL...</p>}
            {detailError && (
              <p role="alert" className="mb-4 text-xs font-bold text-rose-700">
                Không tải được cây tiêu chí của phiên bản này từ máy chủ.
              </p>
            )}

            {showDbTree && (
              <div className="space-y-6">
                {canEditTree && (
                  <button
                    type="button"
                    onClick={() => openNode({ level: 'group', parentId: effectiveVersionId })}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm nhóm
                  </button>
                )}
                {canEditTree && dbGroupsTree.length === 0 && (
                  <p className="text-xs text-slate-500">Bản nháp chưa có nhóm tiêu chí nào.</p>
                )}
                {dbGroupsTree.map((group) => (
                  <CriteriaGroupCard
                    key={group.id}
                    group={group}
                    versionId={effectiveVersionId}
                    actions={
                      canEditTree
                        ? { onEdit: openNode, onDelete: (target) => setPending({ kind: 'deleteNode', target }) }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          /* Empty State trung thực khi Bộ sản phẩm chưa được nhập vào CSDL của Framework này */
          <div className="space-y-4">
            <div className="p-6 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <h4 className="text-sm font-black text-slate-800">
                  Bộ sản phẩm {activeProductGroupCode}
                  {activeSubSet ? ` (${activeSubSet.name.replace(/^Bộ sản phẩm:\s*/i, '')})` : ''} chưa được nhập
                  {activeFramework ? ` trong [${activeFramework.code}]` : ''}
                </h4>
                <p className="text-xs text-slate-600 max-w-xl mx-auto">
                  Bạn có thể tải lên tệp Word (<code>.docx</code>) riêng cho bộ sản phẩm này (nhập lẻ nhiều lần vào chung Bộ tổng thể) hoặc tải tệp Word tổng nhiều bộ sản phẩm để hệ thống tự tách.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {canManageCriteria && (!activeFramework || activeFramework.status !== 'ARCHIVED') && (
                  <button
                    type="button"
                    onClick={() => openImportForCurrentContext(activeProductGroupCode)}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileUp className="w-3.5 h-3.5" /> Nhập file Word cho {activeProductGroupCode}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowReferenceFallback((v) => !v)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showReferenceFallback ? 'Ẩn khung tham chiếu QĐ 148' : 'Xem khung tham chiếu mẫu (chỉ đọc)'}
                </button>
              </div>
            </div>

            {showReferenceFallback && !hasDbVersionForSelectedSubSet && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                  Khung tham chiếu tĩnh chỉ dùng để đối chiếu cấu trúc ngành hàng theo Phụ lục III QĐ 148/QĐ-TTg (không phải dữ liệu CSDL đang ban hành).
                </div>
                {CRITERIA_TREES_BY_CATEGORY[currentCategoryKey].map((group) => (
                  <CriteriaGroupCard key={group.id} group={group} versionId="" />
                ))}
              </div>
            )}
          </div>
        )}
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
        variant={pending?.kind === 'publish' || pending?.kind === 'publishFramework' ? 'primary' : 'danger'}
        isLoading={actionMutation.isPending || publishMutation.isPending}
        onClose={() => setPending(null)}
        onConfirm={runPending}
      />

      <CriteriaImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        frameworks={frameworks}
        defaultFrameworkId={activeFramework?.id ?? null}
        defaultProductGroupCode={importDefaultProductGroup}
        onOpenDraft={(id, fwId, groupCode) => {
          if (fwId) {
            setSelectedFrameworkId(fwId);
          } else {
            setSelectedFrameworkId(UNASSIGNED_FRAMEWORK_KEY);
          }
          const normGroup = normalizeProductGroupCode(groupCode);
          if (normGroup) {
            setSelectedProductGroupCode(normGroup);
            const found = findSubProductSet(normGroup);
            if (found) setSelectedCategory(found.categoryKey);
          }
          setSelectedVersionId(id);
        }}
      />

      <CriteriaFrameworkModal
        isOpen={frameworkModalMode !== null}
        mode={frameworkModalMode || 'CREATE'}
        initialFramework={frameworkModalMode === 'EDIT' ? activeFramework : null}
        isSubmitting={frameworkMutation.isPending}
        errorMessage={actionFeedback?.type === 'error' ? actionFeedback.text : null}
        onClose={() => setFrameworkModalMode(null)}
        onSubmit={(payload) => frameworkMutation.mutate(payload)}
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
