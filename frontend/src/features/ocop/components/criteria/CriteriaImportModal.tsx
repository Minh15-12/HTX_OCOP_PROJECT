import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Pencil,
  Upload,
  X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/utils/cn';
import {
  downloadCriteriaSource,
  importBatchCriteriaDocument,
  importCriteriaDocument,
  previewCriteriaDocument,
  saveNode,
  scoreState,
  type CriteriaFrameworkItem,
  type DetectedWordCriteriaSet,
  type ImportedIndicator,
  type ImportedVersion,
  type NewFrameworkInlinePayload,
} from '../../api/criteriaApi';
import { OCOP_26_SUB_PRODUCT_SETS } from '../../data/criteriaCatalogData';
import { buildImportView } from '../../utils/criteriaImportView';
import { findSubProductSet, normalizeProductGroupCode } from '../../utils/productGroupCode';

interface CriteriaImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Mở bản nháp vừa nhập ở màn hình chính để chỉnh sửa tiếp. */
  onOpenDraft: (versionId: string, frameworkId?: string | null, productGroupCode?: string | null) => void;
  frameworks?: CriteriaFrameworkItem[];
  defaultFrameworkId?: string | null;
  defaultProductGroupCode?: string | null;
}

const MAX_BYTES = 10 * 1024 * 1024;

const errorText = (e: unknown): string => {
  const err = e as { message?: string; response?: { data?: { message?: string } } };
  return err?.response?.data?.message || err?.message || 'Không nhập được tệp, vui lòng thử lại.';
};

export const CriteriaImportModal: React.FC<CriteriaImportModalProps> = ({
  isOpen,
  onClose,
  onOpenDraft,
  frameworks = [],
  defaultFrameworkId = null,
  defaultProductGroupCode = null,
}) => {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [frameworkMode, setFrameworkMode] = useState<'EXISTING' | 'NEW' | 'NONE'>('EXISTING');
  const [selectedFrameworkId, setSelectedFrameworkId] = useState<string>('');
  const [newFwCode, setNewFwCode] = useState('');
  const [newFwName, setNewFwName] = useState('');
  const [newFwLegalDoc, setNewFwLegalDoc] = useState('');

  const [productGroupCode, setProductGroupCode] = useState<string>('');
  const [productGroupTouched, setProductGroupTouched] = useState(false);
  const [versionCode, setVersionCode] = useState('');
  const [name, setName] = useState('');
  const [versionCodeTouched, setVersionCodeTouched] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [replaceExistingDraft, setReplaceExistingDraft] = useState(false);

  const [fileError, setFileError] = useState<string | null>(null);
  const [importedList, setImportedList] = useState<ImportedVersion[]>([]);
  const [activeImportIdx, setActiveImportIdx] = useState(0);

  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [inlineForm, setInlineForm] = useState<{ name: string; max_score: string; mandatory: boolean }>({
    name: '',
    max_score: '0',
    mandatory: false,
  });
  const [inlineSaving, setInlineSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const [detectedSets, setDetectedSets] = useState<DetectedWordCriteriaSet[]>([]);
  const [selectedSetIndexes, setSelectedSetIndexes] = useState<number[]>([]);
  const [groupOverrides, setGroupOverrides] = useState<Record<number, string>>({});
  const [previewLoading, setPreviewLoading] = useState(false);

  const editableFrameworks = useMemo(
    () => frameworks.filter((fw) => fw.status !== 'ARCHIVED'),
    [frameworks]
  );

  // Đồng bộ giá trị mặc định mỗi lần mở modal
  useEffect(() => {
    if (!isOpen) return;
    const validDefaultFw =
      defaultFrameworkId && editableFrameworks.some((fw) => fw.id === defaultFrameworkId)
        ? defaultFrameworkId
        : editableFrameworks[0]?.id || '';

    if (validDefaultFw) {
      setFrameworkMode('EXISTING');
      setSelectedFrameworkId(validDefaultFw);
    } else {
      setFrameworkMode('NEW');
      setSelectedFrameworkId('');
    }
    const normGroup = normalizeProductGroupCode(defaultProductGroupCode) || '';
    setProductGroupCode(normGroup);
    setProductGroupTouched(Boolean(normGroup));
    setVersionCodeTouched(false);
    setNameTouched(false);
    setReplaceExistingDraft(false);
  }, [isOpen, defaultFrameworkId, defaultProductGroupCode, editableFrameworks]);

  const activeFramework = useMemo(
    () => editableFrameworks.find((fw) => fw.id === selectedFrameworkId) ?? null,
    [editableFrameworks, selectedFrameworkId]
  );

  const isMultiSet = detectedSets.length > 1;

  // Tự động gợi ý Mã phiên bản / Prefix & Tên theo Framework + Bộ sản phẩm (nếu người dùng chưa sửa tay)
  useEffect(() => {
    if (!isOpen) return;
    const fwPrefix =
      frameworkMode === 'EXISTING'
        ? activeFramework?.code || ''
        : frameworkMode === 'NEW'
        ? newFwCode.trim()
        : '';

    if (isMultiSet) {
      if (!versionCodeTouched && fwPrefix) {
        setVersionCode(fwPrefix);
      }
      return;
    }

    if (!versionCodeTouched) {
      if (fwPrefix && productGroupCode) {
        setVersionCode(`${fwPrefix}-${productGroupCode}`);
      } else if (fwPrefix) {
        setVersionCode(`${fwPrefix}-DRAFT`);
      }
    }

    if (!nameTouched && productGroupCode) {
      const sub = findSubProductSet(productGroupCode);
      if (sub) {
        const cleanSubName = sub.name.replace(/^Bộ sản phẩm:\s*/i, '');
        const docLabel =
          frameworkMode === 'EXISTING'
            ? activeFramework?.legal_document_number || activeFramework?.code
            : frameworkMode === 'NEW'
            ? newFwLegalDoc.trim() || newFwCode.trim()
            : '';
        setName(docLabel ? `${cleanSubName} (${docLabel})` : cleanSubName);
      }
    }
  }, [
    isOpen,
    frameworkMode,
    activeFramework,
    newFwCode,
    newFwLegalDoc,
    productGroupCode,
    isMultiSet,
    versionCodeTouched,
    nameTouched,
  ]);

  // Kiểm tra cảnh báo trùng bản nháp trong Framework đang chọn
  const existingDraftForSingle = useMemo(() => {
    if (frameworkMode !== 'EXISTING' || !activeFramework || !productGroupCode) return null;
    return (
      activeFramework.versions.find(
        (v) => normalizeProductGroupCode(v.product_group_code) === productGroupCode && v.status === 'DRAFT'
      ) ?? null
    );
  }, [frameworkMode, activeFramework, productGroupCode]);

  const conflictingDraftGroupsInBatch = useMemo(() => {
    if (!isMultiSet || frameworkMode !== 'EXISTING' || !activeFramework) return [];
    const draftGroups = new Set(
      activeFramework.versions
        .filter((v) => v.status === 'DRAFT')
        .map((v) => normalizeProductGroupCode(v.product_group_code))
        .filter(Boolean)
    );
    return detectedSets
      .filter((s) => selectedSetIndexes.includes(s.index))
      .map((s) => normalizeProductGroupCode(groupOverrides[s.index] || s.suggested_product_group_code) || '')
      .filter((code) => code && draftGroups.has(code));
  }, [isMultiSet, frameworkMode, activeFramework, detectedSets, selectedSetIndexes, groupOverrides]);

  const buildNewFrameworkPayload = (): NewFrameworkInlinePayload | null => {
    if (frameworkMode !== 'NEW') return null;
    return {
      code: newFwCode.trim(),
      name: newFwName.trim(),
      legal_document_number: newFwLegalDoc.trim() || undefined,
    };
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['criteria-frameworks'] });
    queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
    queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
  };

  const batchMutation = useMutation({
    mutationFn: () =>
      importBatchCriteriaDocument({
        file: file as File,
        version_code_prefix: versionCode,
        selected_indexes: selectedSetIndexes,
        framework_id: frameworkMode === 'EXISTING' ? selectedFrameworkId || null : null,
        replace_existing_draft: replaceExistingDraft,
        product_group_overrides: groupOverrides,
        new_framework: buildNewFrameworkPayload(),
      }),
    onSuccess: (items) => {
      setImportedList(items.map((i) => i.version));
      setActiveImportIdx(0);
      invalidateAll();
    },
  });

  const singleMutation = useMutation({
    mutationFn: () =>
      importCriteriaDocument({
        file: file as File,
        version_code: versionCode,
        name,
        framework_id: frameworkMode === 'EXISTING' ? selectedFrameworkId || null : null,
        product_group_code: productGroupCode || null,
        replace_existing_draft: replaceExistingDraft,
        new_framework: buildNewFrameworkPayload(),
      }),
    onSuccess: (version) => {
      setImportedList([version]);
      setActiveImportIdx(0);
      invalidateAll();
    },
  });

  const result = importedList[activeImportIdx] ?? null;
  const view = useMemo(() => buildImportView(result), [result]);
  const state = scoreState(view.total);
  const importMeta = result?.source_reference?.import;

  const startInlineEdit = (ind: ImportedIndicator) => {
    setEditingIndicatorId(ind.id);
    setInlineError(null);
    setInlineForm({
      name: ind.name,
      max_score: String(ind.max_score ?? 0),
      mandatory: Boolean(ind.mandatory),
    });
  };

  const handleSaveInline = async (criterionId: string, ind: ImportedIndicator) => {
    const scoreNum = Number(inlineForm.max_score);
    if (!inlineForm.name.trim()) {
      setInlineError('Tên chỉ tiêu không được để trống.');
      return;
    }
    if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      setInlineError('Điểm tối đa phải từ 0 đến 100.');
      return;
    }
    setInlineSaving(true);
    setInlineError(null);
    try {
      await saveNode(
        { level: 'indicator', parentId: criterionId, node: ind },
        {
          name: inlineForm.name.trim(),
          max_score: scoreNum,
          mandatory: inlineForm.mandatory,
        }
      );
      setImportedList((prevList) =>
        prevList.map((ver, idx) =>
          idx !== activeImportIdx
            ? ver
            : {
                ...ver,
                groups: (ver.groups ?? []).map((g) => ({
                  ...g,
                  criteria: (g.criteria ?? []).map((c) => ({
                    ...c,
                    indicators: (c.indicators ?? []).map((item) =>
                      item.id === ind.id
                        ? { ...item, name: inlineForm.name.trim(), max_score: scoreNum, mandatory: inlineForm.mandatory }
                        : item
                    ),
                  })),
                })),
              }
        )
      );
      setEditingIndicatorId(null);
      invalidateAll();
    } catch (err) {
      setInlineError(errorText(err));
    } finally {
      setInlineSaving(false);
    }
  };

  const resetForNextProductInSameFramework = (keepFrameworkId?: string | null) => {
    setFile(null);
    setFileError(null);
    setImportedList([]);
    setActiveImportIdx(0);
    setEditingIndicatorId(null);
    setInlineError(null);
    setDetectedSets([]);
    setSelectedSetIndexes([]);
    setGroupOverrides({});
    setPreviewLoading(false);
    setVersionCode('');
    setName('');
    setProductGroupCode('');
    setProductGroupTouched(false);
    setVersionCodeTouched(false);
    setNameTouched(false);
    setReplaceExistingDraft(false);
    singleMutation.reset();
    batchMutation.reset();
    if (keepFrameworkId) {
      setFrameworkMode('EXISTING');
      setSelectedFrameworkId(keepFrameworkId);
    }
  };

  const resetAll = () => {
    resetForNextProductInSameFramework();
    setNewFwCode('');
    setNewFwName('');
    setNewFwLegalDoc('');
  };

  const close = () => {
    resetAll();
    onClose();
  };

  const onPickFile = (f: File | null) => {
    setFileError(null);
    if (!f) return setFile(null);
    if (!f.name.toLowerCase().endsWith('.docx')) {
      setFile(null);
      return setFileError('Hiện chỉ nhận tệp Word (.docx). Tệp PDF sẽ được hỗ trợ ở bản sau.');
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      return setFileError('Tệp vượt quá 10 MB.');
    }
    setFile(f);
    setDetectedSets([]);
    setSelectedSetIndexes([]);
    setGroupOverrides({});
    setPreviewLoading(true);
    previewCriteriaDocument(f)
      .then((preview) => {
        if (preview?.is_multi_set && Array.isArray(preview.detected_sets) && preview.detected_sets.length > 1) {
          setDetectedSets(preview.detected_sets);
          setSelectedSetIndexes(preview.detected_sets.map((s) => s.index));
          const initialOverrides: Record<number, string> = {};
          preview.detected_sets.forEach((s) => {
            initialOverrides[s.index] = normalizeProductGroupCode(s.suggested_product_group_code) || s.suggested_product_group_code;
          });
          setGroupOverrides(initialOverrides);
        } else if (preview?.detected_sets?.[0]) {
          // Trường hợp 2: tệp 1 bộ sản phẩm -> tự gợi ý mã & tên theo tiêu đề file Word (nếu user chưa khóa/sửa mã)
          const firstDetected = preview.detected_sets[0];
          const detectedCode = normalizeProductGroupCode(firstDetected.suggested_product_group_code);
          if (!productGroupTouched && detectedCode) {
            setProductGroupCode(detectedCode);
          }
          if (!nameTouched && firstDetected.suggested_name) {
            setName(firstDetected.suggested_name);
          }
        }
      })
      .catch(() => {
        // Fallback an toàn về chế độ nhập 1 bộ tiêu chí
      })
      .finally(() => setPreviewLoading(false));
  };

  const frameworkReady =
    frameworkMode === 'NONE' ||
    (frameworkMode === 'EXISTING' && selectedFrameworkId !== '') ||
    (frameworkMode === 'NEW' && newFwCode.trim() !== '' && newFwName.trim() !== '');

  const canSubmit = isMultiSet
    ? !!file && frameworkReady && versionCode.trim() !== '' && selectedSetIndexes.length > 0 && !batchMutation.isPending
    : !!file && frameworkReady && versionCode.trim() !== '' && name.trim() !== '' && !singleMutation.isPending;

  // ------------------------------------------------------------------ bước 1: chọn tệp & gắn Bộ tiêu chí tổng thể
  if (!result) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={close}
        size="lg"
        className="max-w-3xl"
        title="Nhập bộ tiêu chí từ tệp Word (.docx)"
        footer={
          <>
            <button type="button" onClick={close} className="px-4 py-2 rounded-xl border text-sm font-bold bg-white cursor-pointer">
              Hủy
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => (isMultiSet ? batchMutation.mutate() : singleMutation.mutate())}
              className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-700 text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {singleMutation.isPending || batchMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {isMultiSet ? `Tách & Nhập ${selectedSetIndexes.length} bộ sản phẩm` : 'Bóc tách tệp thành bản nháp'}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
            Hỗ trợ cả 2 trường hợp: <b>(1) Nhập 1 file Word tổng chứa nhiều bộ sản phẩm</b> (hệ thống tự tách hàng loạt) hoặc{' '}
            <b>(2) Nhập nhiều lần từng file Word của mỗi bộ sản phẩm</b> vào chung một <b>Bộ tiêu chí tổng thể</b> (Quyết định Nhà nước).
          </div>

          {/* Tầng 1: Chọn Bộ tiêu chí tổng thể đích */}
          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3 text-xs">
            <div className="font-black text-emerald-950 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-700" />
              1. Thuộc Bộ tiêu chí tổng thể nào (Quyết định Nhà nước)?
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={editableFrameworks.length === 0}
                onClick={() => setFrameworkMode('EXISTING')}
                className={cn(
                  'px-3 py-1.5 rounded-lg border font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                  frameworkMode === 'EXISTING'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-300'
                )}
              >
                Gắn vào Bộ tổng thể đã có ({editableFrameworks.length})
              </button>
              <button
                type="button"
                onClick={() => setFrameworkMode('NEW')}
                className={cn(
                  'px-3 py-1.5 rounded-lg border font-bold cursor-pointer',
                  frameworkMode === 'NEW'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-300'
                )}
              >
                + Tạo Bộ tổng thể mới
              </button>
              <button
                type="button"
                onClick={() => setFrameworkMode('NONE')}
                className={cn(
                  'px-3 py-1.5 rounded-lg border font-bold cursor-pointer',
                  frameworkMode === 'NONE'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-300'
                )}
              >
                Nhập độc lập (không gom nhóm)
              </button>
            </div>

            {frameworkMode === 'EXISTING' && (
              <div className="space-y-1">
                <select
                  aria-label="Chọn Bộ tiêu chí tổng thể"
                  value={selectedFrameworkId}
                  onChange={(e) => {
                    setSelectedFrameworkId(e.target.value);
                    setVersionCodeTouched(false);
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
                >
                  {editableFrameworks.map((fw) => (
                    <option key={fw.id} value={fw.id}>
                      [{fw.code}] {fw.name} — Đã có {fw.version_count} bộ SP
                    </option>
                  ))}
                </select>
                {activeFramework && (
                  <p className="text-[11px] text-emerald-800">
                    Đang có <b>{activeFramework.published_count}</b> bộ đã phát hành, <b>{activeFramework.draft_count}</b> bản nháp.
                  </p>
                )}
              </div>
            )}

            {frameworkMode === 'NEW' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="block font-bold text-slate-700 mb-1">Mã bộ tổng thể *</span>
                  <input
                    value={newFwCode}
                    onChange={(e) => setNewFwCode(e.target.value)}
                    placeholder="VD: OCOP-QD2026"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-xs bg-white"
                  />
                </label>
                <label className="block">
                  <span className="block font-bold text-slate-700 mb-1">Số hiệu Quyết định</span>
                  <input
                    value={newFwLegalDoc}
                    onChange={(e) => setNewFwLegalDoc(e.target.value)}
                    placeholder="VD: 1489/QĐ-TTg"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </label>
                <label className="block sm:col-span-3">
                  <span className="block font-bold text-slate-700 mb-1">Tên Bộ tiêu chí tổng thể *</span>
                  <input
                    value={newFwName}
                    onChange={(e) => setNewFwName(e.target.value)}
                    placeholder="VD: Bộ tiêu chí Quốc gia OCOP sửa đổi năm 2026"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Tầng 2: Chọn tệp Word */}
          <label className="block">
            <span className="block text-xs font-bold text-slate-700 mb-1">2. Chọn tệp Word (.docx, tối đa 10 MB) *</span>
            <input
              type="file"
              accept=".docx"
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm border border-slate-200 rounded-xl p-2 bg-white"
            />
            {fileError && (
              <span role="alert" className="block text-xs text-rose-700 mt-1">
                {fileError}
              </span>
            )}
          </label>

          {previewLoading && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              Đang quét cấu trúc tệp Word (1 bộ hay nhiều bộ sản phẩm)...
            </div>
          )}

          {/* Trường hợp 1: File Word tổng chứa nhiều bộ sản phẩm */}
          {isMultiSet && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-black text-sky-950">
                  Trường hợp 1 (Nhập hàng loạt): Phát hiện {detectedSets.length} bộ tiêu chí sản phẩm trong cùng tệp Word!
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSetIndexes(detectedSets.map((s) => s.index))}
                    className="text-[11px] font-bold text-sky-800 hover:underline cursor-pointer"
                  >
                    Chọn hết
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSetIndexes([])}
                    className="text-[11px] font-bold text-slate-600 hover:underline cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>
              <p className="text-sky-900">
                Hệ thống tự tách theo đúng số lượng bộ có trong tệp Word (không giới hạn số bộ). Bạn có thể giữ nguyên hoặc chỉnh mã Bộ sản phẩm từng dòng; các bản nháp sẽ tạo với mã{' '}
                <code className="font-mono font-bold">{versionCode.trim() || 'PREFIX'}-MÃ_SP</code>.
              </p>
              <datalist id="ocop-product-group-suggestions">
                {OCOP_26_SUB_PRODUCT_SETS.map((sub) => {
                  const code = normalizeProductGroupCode(sub.id) || sub.id;
                  return (
                    <option key={sub.id} value={code}>
                      {sub.name.replace(/^Bộ sản phẩm:\s*/i, '')}
                    </option>
                  );
                })}
              </datalist>
              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {detectedSets.map((s) => {
                  const checked = selectedSetIndexes.includes(s.index);
                  const currentCode = groupOverrides[s.index] ?? s.suggested_product_group_code;
                  return (
                    <div
                      key={s.index}
                      className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-white border border-sky-100"
                    >
                      <label className="inline-flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedSetIndexes((prev) =>
                              e.target.checked ? [...prev, s.index] : prev.filter((x) => x !== s.index)
                            )
                          }
                        />
                        <span className="truncate font-semibold text-slate-800" title={s.suggested_name}>
                          {s.suggested_name}
                        </span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="text"
                          list="ocop-product-group-suggestions"
                          aria-label={`Mã bộ sản phẩm cho mục ${s.index}`}
                          value={currentCode}
                          onChange={(e) =>
                            setGroupOverrides((prev) => ({
                              ...prev,
                              [s.index]: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="VD: SP01, SP27..."
                          className="border border-slate-300 rounded-md px-2 py-1 text-[11px] font-mono font-bold bg-slate-50 w-28"
                        />
                        <span
                          className={cn(
                            'font-mono text-[11px] font-bold px-1.5 py-0.5 rounded',
                            Math.abs(s.total_score - 100) <= 0.01
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800'
                          )}
                        >
                          {s.total_score.toFixed(1)}đ
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {conflictingDraftGroupsInBatch.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Các bộ sản phẩm đã có bản nháp trong Bộ tổng thể này: {conflictingDraftGroupsInBatch.join(', ')}
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={replaceExistingDraft}
                      onChange={(e) => setReplaceExistingDraft(e.target.checked)}
                    />
                    <span>Ghi đè (thay thế) các bản nháp cũ nếu trùng bộ sản phẩm</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Trường hợp 2: Nhập lẻ từng bộ sản phẩm (không giới hạn số bộ) */}
          {!isMultiSet && (
            <div className="space-y-3">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-700">
                  3. Mã Bộ sản phẩm áp dụng cho tệp Word này (chọn từ gợi ý hoặc gõ mã mới bất kỳ)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="Mã Bộ sản phẩm áp dụng"
                    value={productGroupCode}
                    onChange={(e) => {
                      setProductGroupCode(e.target.value.toUpperCase());
                      setProductGroupTouched(true);
                      setVersionCodeTouched(false);
                      setNameTouched(false);
                    }}
                    placeholder="VD: SP01, SP11, SP27 hoặc mã nhóm mới..."
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold bg-white"
                  />
                  <select
                    aria-label="Chọn nhanh từ danh mục gợi ý QĐ 148"
                    value={findSubProductSet(productGroupCode) ? normalizeProductGroupCode(productGroupCode) || '' : ''}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setProductGroupCode(e.target.value);
                      setProductGroupTouched(true);
                      setVersionCodeTouched(false);
                      setNameTouched(false);
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-700"
                  >
                    <option value="">-- Chọn nhanh từ gợi ý tham chiếu (tùy chọn) --</option>
                    {OCOP_26_SUB_PRODUCT_SETS.map((sub) => {
                      const code = normalizeProductGroupCode(sub.id) || sub.id;
                      const existingVer =
                        frameworkMode === 'EXISTING' && activeFramework
                          ? activeFramework.versions.find(
                              (v) => normalizeProductGroupCode(v.product_group_code) === code
                            )
                          : null;
                      return (
                        <option key={sub.id} value={code}>
                          {code} — {sub.name.replace(/^Bộ sản phẩm:\s*/i, '')}
                          {existingVer ? ` [Đã có: ${existingVer.status}]` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {existingDraftForSingle && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Bộ sản phẩm {productGroupCode} đã có bản nháp [{existingDraftForSingle.version_code}] trong Bộ tổng thể này.
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={replaceExistingDraft}
                      onChange={(e) => setReplaceExistingDraft(e.target.checked)}
                    />
                    <span>Thay thế bản nháp cũ bằng tệp Word mới này</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Thông tin mã & tên phiên bản */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 mb-1">
                {isMultiSet ? 'Tiền tố mã phiên bản (Prefix) *' : 'Mã phiên bản *'}
              </span>
              <input
                value={versionCode}
                onChange={(e) => {
                  setVersionCode(e.target.value);
                  setVersionCodeTouched(true);
                }}
                placeholder={isMultiSet ? 'Ví dụ: OCOP-QD1489-2025' : 'Ví dụ: OCOP-QD1489-2025-SP02'}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono"
              />
            </label>
            {!isMultiSet && (
              <label className="block">
                <span className="block text-xs font-bold text-slate-700 mb-1">Tên phiên bản *</span>
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameTouched(true);
                  }}
                  placeholder="Ví dụ: Thịt, thủy sản, trứng, sữa tươi (QĐ 1489)"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </label>
            )}
          </div>

          {(singleMutation.isError || batchMutation.isError) && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {errorText(batchMutation.error || singleMutation.error)}
            </div>
          )}
        </div>
      </Modal>
    );
  }

  // ------------------------------------------------------------------ bước 2: Split-View đối chiếu
  const currentFrameworkId = result.framework_id ?? result.framework?.id ?? null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      size="xl"
      className="max-w-6xl"
      title={`Đối chiếu bản nháp ${result.version_code}${result.product_group_code ? ` (${result.product_group_code})` : ''}`}
      footer={
        <>
          <button type="button" onClick={close} className="px-4 py-2 rounded-xl border text-sm font-bold bg-white cursor-pointer">
            Đóng
          </button>
          <button
            type="button"
            onClick={() => resetForNextProductInSameFramework(currentFrameworkId)}
            className="px-4 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" /> Nhập tiếp bộ SP khác vào cùng Bộ tiêu chí
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenDraft(result.id, currentFrameworkId, result.product_group_code ?? null);
              close();
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-700 text-white cursor-pointer"
          >
            Mở bản nháp đang xem để chỉnh sửa
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {/* Thanh chuyển nhanh giữa các bộ vừa tách trong TH1 (Batch) */}
        {importedList.length > 1 && (
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2 text-xs">
            <div className="font-black text-sky-950">
              Đã tách và tạo thành công {importedList.length} bản nháp bộ sản phẩm! Chọn từng bộ bên dưới để đối chiếu & sửa nhanh:
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {importedList.map((ver, idx) => {
                const vView = buildImportView(ver);
                const vState = scoreState(vView.total);
                const active = idx === activeImportIdx;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      setActiveImportIdx(idx);
                      setEditingIndicatorId(null);
                      setInlineError(null);
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all',
                      active
                        ? 'bg-sky-800 text-white border-sky-900 shadow-xs'
                        : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-100'
                    )}
                  >
                    <span className="font-mono">{ver.product_group_code || ver.version_code}</span>
                    <span
                      className={cn(
                        'text-[10px] px-1.5 py-0.5 rounded font-mono',
                        active
                          ? 'bg-sky-950/60 text-sky-100'
                          : vState.valid
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      )}
                    >
                      {vView.total.toFixed(1)}đ
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {result.framework && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
              <Layers className="w-3.5 h-3.5" /> {result.framework.code}
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 font-bold">
            {view.groupCount} nhóm, {view.indicatorCount} chỉ tiêu
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold border',
              state.valid ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-900'
            )}
          >
            {state.valid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            Tổng {view.total.toFixed(1)}đ ({state.message})
          </span>
          {importMeta?.original_name && (
            <button
              type="button"
              onClick={() => downloadCriteriaSource(result.id, importMeta.original_name || '').catch(() => undefined)}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border bg-white font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Tải tệp gốc
            </button>
          )}
        </div>

        {view.warnings.length > 0 ? (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
            <div className="font-bold mb-1">{view.warnings.length} điểm cần kiểm tra lại</div>
            <ul className="list-disc pl-5 space-y-0.5 max-h-24 overflow-y-auto">
              {view.warnings.map((w, i) => (
                <li key={i}>
                  {w.row ? <b>Dòng {w.row}: </b> : null}
                  {w.message}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            Không có cảnh báo, nhưng vẫn nên đối chiếu hai bên trước khi phát hành.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <section className="border border-slate-200 rounded-xl overflow-hidden">
            <h4 className="px-3 py-2 bg-slate-50 border-b text-xs font-black flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Nội dung trong tệp gốc
            </h4>
            <div className="max-h-[46vh] overflow-auto">
              <table className="w-full text-[11px]">
                <tbody>
                  {(importMeta?.raw_rows ?? []).map((r) => (
                    <tr key={r.row} className={cn('border-b align-top', view.warnedRows.has(r.row) && 'bg-amber-50')}>
                      <td className="px-2 py-1 text-slate-400 w-8">{r.row}</td>
                      {r.cells.map((c, i) => {
                        const isLastCol = i === r.cells.length - 1;
                        return (
                          <td
                            key={i}
                            className={cn(
                              'px-2 py-1',
                              isLastCol
                                ? 'whitespace-nowrap text-right font-mono font-bold text-slate-700 w-14'
                                : i === 0
                                ? 'whitespace-nowrap font-mono font-bold text-slate-700'
                                : 'break-words whitespace-normal'
                            )}
                          >
                            {c}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {(importMeta?.raw_rows ?? []).length === 0 && (
                    <tr>
                      <td className="px-3 py-4 text-slate-500">Không có dòng nào để hiển thị.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="border border-slate-200 rounded-xl overflow-hidden">
            <h4 className="px-3 py-2 bg-slate-50 border-b text-xs font-black flex items-center justify-between gap-2">
              <span>Bản nháp đã bóc tách</span>
              <span className="text-[10.5px] font-semibold text-emerald-700">
                Bấm biểu tượng bút để sửa nhanh điểm ngay tại đây
              </span>
            </h4>
            {inlineError && (
              <div role="alert" className="mx-2 mt-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                {inlineError}
              </div>
            )}
            <div className="max-h-[46vh] overflow-auto p-2 space-y-2">
              {(result.groups ?? []).map((g) => (
                <div key={g.id} className={cn('rounded-lg border p-2', view.warnedCodes.has(g.code) && 'bg-amber-50 border-amber-300')}>
                  <div className="text-xs font-black">
                    {g.code}. {g.name}
                  </div>
                  {(g.criteria ?? []).map((c) => (
                    <div key={c.id} className={cn('ml-3 mt-1', view.warnedCodes.has(c.code) && 'bg-amber-50 rounded')}>
                      <div className="text-[11px] font-bold text-slate-700">
                        {c.code} {c.name}
                      </div>
                      {(c.indicators ?? []).map((i) => {
                        const isEditing = editingIndicatorId === i.id;
                        if (isEditing) {
                          return (
                            <div
                              key={i.id}
                              className="ml-3 my-1 p-2 rounded-lg border border-emerald-300 bg-emerald-50/70 space-y-1.5 text-[11px]"
                            >
                              <div className="font-mono font-bold text-emerald-900">{i.code}</div>
                              <input
                                type="text"
                                aria-label={`Tên chỉ tiêu ${i.code}`}
                                value={inlineForm.name}
                                onChange={(e) => setInlineForm((f) => ({ ...f, name: e.target.value }))}
                                className="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-slate-600 font-semibold">Điểm:</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max="100"
                                    aria-label={`Điểm tối đa ${i.code}`}
                                    value={inlineForm.max_score}
                                    onChange={(e) => setInlineForm((f) => ({ ...f, max_score: e.target.value }))}
                                    className="w-20 border border-slate-300 rounded-md px-2 py-1 text-[11px] font-mono bg-white"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={inlineForm.mandatory}
                                    onChange={(e) => setInlineForm((f) => ({ ...f, mandatory: e.target.checked }))}
                                  />
                                  <span>Bắt buộc (*)</span>
                                </label>
                                <div className="ml-auto flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={inlineSaving}
                                    onClick={() => handleSaveInline(c.id, i)}
                                    className="px-2 py-1 rounded-md bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    {inlineSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                    Lưu
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inlineSaving}
                                    onClick={() => setEditingIndicatorId(null)}
                                    className="px-2 py-1 rounded-md border bg-white text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" /> Hủy
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={i.id}
                            className={cn(
                              'ml-3 flex items-start justify-between gap-2 text-[11px] py-0.5 group',
                              view.warnedCodes.has(i.code) && 'bg-amber-100 rounded px-1'
                            )}
                          >
                            <span className="break-words whitespace-normal">
                              {i.code} {i.name}
                              {i.mandatory ? ' (*)' : ''}
                            </span>
                            <span className="inline-flex items-center gap-1.5 shrink-0">
                              <span className="font-mono font-bold">{Number(i.max_score).toFixed(1)}đ</span>
                              <button
                                type="button"
                                title={`Sửa nhanh chỉ tiêu ${i.code}`}
                                aria-label={`Sửa nhanh chỉ tiêu ${i.code}`}
                                onClick={() => startInlineEdit(i)}
                                className="p-0.5 rounded hover:bg-emerald-100 text-slate-500 hover:text-emerald-800 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </Modal>
  );
};
