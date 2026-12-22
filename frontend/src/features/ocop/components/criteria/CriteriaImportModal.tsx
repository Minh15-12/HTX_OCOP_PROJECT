import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, CheckCircle2, Download, FileText, Loader2, Pencil, Upload, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/utils/cn';
import {
  downloadCriteriaSource,
  importBatchCriteriaDocument,
  importCriteriaDocument,
  previewCriteriaDocument,
  saveNode,
  scoreState,
  type DetectedWordCriteriaSet,
  type ImportedIndicator,
  type ImportedVersion,
} from '../../api/criteriaApi';
import { buildImportView } from '../../utils/criteriaImportView';

interface CriteriaImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Mở bản nháp vừa nhập ở màn hình chính để chỉnh sửa tiếp. */
  onOpenDraft: (versionId: string) => void;
}

const MAX_BYTES = 10 * 1024 * 1024;

const errorText = (e: unknown): string => {
  const err = e as { message?: string; response?: { data?: { message?: string } } };
  return err?.response?.data?.message || err?.message || 'Không nhập được tệp, vui lòng thử lại.';
};

export const CriteriaImportModal: React.FC<CriteriaImportModalProps> = ({ isOpen, onClose, onOpenDraft }) => {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [versionCode, setVersionCode] = useState('');
  const [name, setName] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportedVersion | null>(null);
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
  const [previewLoading, setPreviewLoading] = useState(false);
  const [batchCreatedCount, setBatchCreatedCount] = useState<number | null>(null);

  const batchMutation = useMutation({
    mutationFn: () =>
      importBatchCriteriaDocument({
        file: file as File,
        version_code_prefix: versionCode,
        selected_indexes: selectedSetIndexes,
      }),
    onSuccess: (items) => {
      setBatchCreatedCount(items.length);
      if (items[0]?.version) {
        setResult(items[0].version);
      }
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
    },
  });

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
      setResult((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          groups: (prev.groups ?? []).map((g) => ({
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
        };
      });
      setEditingIndicatorId(null);
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
    } catch (err) {
      setInlineError(errorText(err));
    } finally {
      setInlineSaving(false);
    }
  };

  const mutation = useMutation({
    mutationFn: () => importCriteriaDocument({ file: file as File, version_code: versionCode, name }),
    onSuccess: (version) => {
      setResult(version);
      queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
      queryClient.invalidateQueries({ queryKey: ['criteria-version-detail'] });
    },
  });

  const reset = () => {
    setFile(null);
    setVersionCode('');
    setName('');
    setFileError(null);
    setResult(null);
    setEditingIndicatorId(null);
    setInlineError(null);
    setDetectedSets([]);
    setSelectedSetIndexes([]);
    setPreviewLoading(false);
    setBatchCreatedCount(null);
    mutation.reset();
    batchMutation.reset();
  };

  const close = () => {
    reset();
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
    setBatchCreatedCount(null);
    setPreviewLoading(true);
    previewCriteriaDocument(f)
      .then((preview) => {
        if (preview?.is_multi_set && Array.isArray(preview.detected_sets) && preview.detected_sets.length > 1) {
          setDetectedSets(preview.detected_sets);
          setSelectedSetIndexes(preview.detected_sets.map((s) => s.index));
        }
      })
      .catch(() => {
        // Fallback an toàn về chế độ nhập 1 bộ tiêu chí
      })
      .finally(() => setPreviewLoading(false));
  };

  const view = useMemo(() => buildImportView(result), [result]);
  const isMultiSet = detectedSets.length > 1;
  const canSubmit = isMultiSet
    ? !!file && versionCode.trim() !== '' && selectedSetIndexes.length > 0 && !batchMutation.isPending
    : !!file && versionCode.trim() !== '' && name.trim() !== '' && !mutation.isPending;
  const state = scoreState(view.total);
  const importMeta = result?.source_reference?.import;

  // ------------------------------------------------------------------ bước 1: chọn tệp
  if (!result) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={close}
        size="lg"
        title="Nhập bộ tiêu chí từ tệp Word"
        footer={
          <>
            <button type="button" onClick={close} className="px-4 py-2 rounded-xl border text-sm font-bold bg-white cursor-pointer">
              Hủy
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => (isMultiSet ? batchMutation.mutate() : mutation.mutate())}
              className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-700 text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {mutation.isPending || batchMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {isMultiSet ? `Tách & Nhập ${selectedSetIndexes.length} bản nháp` : 'Bóc tách tệp'}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <p className="text-slate-600">
            Hệ thống đọc bảng Mã / Tên / Mô tả minh chứng / Điểm tối đa trong tệp và tạo một <b>bản nháp</b>. Bản nháp chưa
            được dùng cho hồ sơ cho tới khi bạn đối chiếu, chỉnh sửa và phát hành.
          </p>

          <label className="block">
            <span className="block text-xs font-bold text-slate-700 mb-1">Tệp Word (.docx, tối đa 10 MB) *</span>
            <input
              type="file"
              accept=".docx"
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm border border-slate-200 rounded-xl p-2 bg-white"
            />
            <span className="block text-[11px] text-slate-500 mt-1">PDF: sắp có, chưa nhập được ở phiên bản này.</span>
            {fileError && <span role="alert" className="block text-xs text-rose-700 mt-1">{fileError}</span>}
          </label>

          {previewLoading && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              Đang kiểm tra số lượng bộ sản phẩm trong tệp Word...
            </div>
          )}

          {isMultiSet && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2 text-xs">
              <div className="font-black text-sky-900">
                Phát hiện tệp tổng chứa {detectedSets.length} bộ tiêu chí sản phẩm OCOP!
              </div>
              <p className="text-sky-800">
                Hệ thống sẽ tách thành các bản nháp <strong>DRAFT</strong> riêng biệt gắn mã theo tiền tố{' '}
                <code className="font-mono font-bold">{versionCode.trim() || 'PREFIX'}-SP01</code>,{' '}
                <code className="font-mono font-bold">{versionCode.trim() || 'PREFIX'}-SP02</code>...
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                {detectedSets.map((s) => {
                  const checked = selectedSetIndexes.includes(s.index);
                  return (
                    <label
                      key={s.index}
                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white border border-sky-100 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedSetIndexes((prev) =>
                              e.target.checked ? [...prev, s.index] : prev.filter((x) => x !== s.index)
                            )
                          }
                        />
                        <span className="font-mono font-bold text-sky-800">{s.suggested_product_group_code}</span>
                        <span className="truncate text-slate-700">{s.suggested_name}</span>
                      </span>
                      <span className="font-mono shrink-0 text-[11px] font-bold text-emerald-800">
                        {s.group_count} nhóm · {s.indicator_count} CT · {s.total_score.toFixed(1)}đ
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 mb-1">
                {isMultiSet ? 'Tiền tố mã phiên bản (Prefix) *' : 'Mã phiên bản *'}
              </span>
              <input
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                placeholder={isMultiSet ? 'Ví dụ: QD1489-2026' : 'Ví dụ: QD1489-2026'}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              />
            </label>
            {!isMultiSet && (
              <label className="block">
                <span className="block text-xs font-bold text-slate-700 mb-1">Tên phiên bản *</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Bộ tiêu chí 4 nhóm (nhập từ Word)"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </label>
            )}
          </div>

          {(mutation.isError || batchMutation.isError) && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {errorText(batchMutation.error || mutation.error)}
            </div>
          )}
        </div>
      </Modal>
    );
  }

  // ------------------------------------------------------------------ bước 2: Split-View đối chiếu
  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      size="xl"
      className="max-w-6xl"
      title={`Đối chiếu bản nháp ${result.version_code}`}
      footer={
        <>
          <button type="button" onClick={close} className="px-4 py-2 rounded-xl border text-sm font-bold bg-white cursor-pointer">
            Đóng
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenDraft(result.id);
              close();
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-700 text-white cursor-pointer"
          >
            Mở bản nháp để chỉnh sửa
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {batchCreatedCount !== null && batchCreatedCount > 1 && (
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold">
            Đã tách và tạo thành công {batchCreatedCount} bản nháp bộ sản phẩm riêng biệt từ tệp Word tổng! Dưới đây là bản nháp đầu tiên để đối chiếu nhanh.
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs">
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
          <span className="text-slate-500">
            Bản nháp chỉ phát hành được khi tổng đúng 100.0đ. Mọi chỉnh sửa làm ở màn hình chính sau khi bấm nút bên dưới.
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
            <ul className="list-disc pl-5 space-y-0.5 max-h-28 overflow-y-auto">
              {view.warnings.map((w, i) => (
                <li key={i}>
                  {w.row ? <b>Dòng {w.row}: </b> : null}
                  {w.message}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            Không có cảnh báo, nhưng vẫn nên đối chiếu hai bên trước khi phát hành.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <section className="border border-slate-200 rounded-xl overflow-hidden">
            <h4 className="px-3 py-2 bg-slate-50 border-b text-xs font-black flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Nội dung trong tệp gốc
            </h4>
            <div className="max-h-[48vh] overflow-auto">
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
            <div className="max-h-[48vh] overflow-auto p-2 space-y-2">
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
