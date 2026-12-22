import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Edit3,
  Loader2,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { AgrochemicalIngredient, CatalogVersion } from '@/types/agriculture';
import {
  deleteDraftVersionIngredient,
  fetchCatalogIngredientsWithMeta,
  updateCatalogVersion,
  upsertDraftVersionIngredient,
} from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FORMULATION_OPTIONS } from '../../constants/agrochemicalTaxonomy';

interface DraftVersionEditorModalProps {
  version: CatalogVersion | null;
  onClose: () => void;
  onUpdated: () => void;
}

export const DraftVersionEditorModal: React.FC<DraftVersionEditorModalProps> = ({
  version,
  onClose,
  onUpdated,
}) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // Metadata form
  const [name, setName] = useState('');
  const [legalDocNo, setLegalDocNo] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'SCHEDULED'>('DRAFT');
  const [savingMeta, setSavingMeta] = useState(false);

  // Ingredient inline editor form
  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [canonicalName, setCanonicalName] = useState('');
  const [regStatus, setRegStatus] = useState<'ALLOWED' | 'RESTRICTED' | 'BANNED'>('ALLOWED');
  const [category, setCategory] = useState<'CHEMICAL' | 'BIO' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT'>('CHEMICAL');
  const [resistanceGroup, setResistanceGroup] = useState('');
  const [formulation, setFormulation] = useState('');
  const [defaultPhi, setDefaultPhi] = useState('7');
  const [safetyNotes, setSafetyNotes] = useState('');
  const [savingIng, setSavingIng] = useState(false);
  const [deletingIngId, setDeletingIngId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ALLOWED' | 'RESTRICTED' | 'BANNED'>('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!version) return;
    setName(version.name || '');
    setLegalDocNo(version.legal_document_no || '');
    setEffectiveFrom(version.effective_from || '');
    setSourceUrl(version.source_url || '');
    setStatus(version.status === 'SCHEDULED' ? 'SCHEDULED' : 'DRAFT');
    setErrorMsg(null);
    resetIngredientForm();
  }, [version]);

  const { data: draftBundle, isLoading: loadingList } = useQuery({
    queryKey: ['agrochemical-draft-ingredients', version?.id],
    queryFn: () =>
      fetchCatalogIngredientsWithMeta({
        version_id: version!.id,
        national_only: true,
      }),
    enabled: Boolean(version?.id),
  });

  const draftIngredients = draftBundle?.ingredients ?? [];

  const filteredDraftIngredients = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return draftIngredients.filter((ing) => {
      if (statusFilter !== 'ALL' && ing.regulatory_status !== statusFilter) return false;
      if (!q) return true;
      return (
        ing.canonical_name.toLowerCase().includes(q) ||
        (ing.resistance_group || '').toLowerCase().includes(q) ||
        (ing.aliases || []).some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [draftIngredients, searchTerm, statusFilter]);

  if (!version) return null;

  const resetIngredientForm = () => {
    setEditingIngId(null);
    setCanonicalName('');
    setRegStatus('ALLOWED');
    setCategory('CHEMICAL');
    setResistanceGroup('');
    setFormulation('');
    setDefaultPhi('7');
    setSafetyNotes('');
  };

  const handleLoadForEdit = (ing: AgrochemicalIngredient) => {
    setEditingIngId(ing.id);
    setCanonicalName(ing.canonical_name);
    setRegStatus(ing.regulatory_status);
    setCategory(ing.category || 'CHEMICAL');
    setResistanceGroup(ing.resistance_group || '');
    setFormulation(ing.formulation || '');
    setDefaultPhi(String(ing.default_phi_days ?? 0));
    setSafetyNotes(ing.safety_notes || '');
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setSavingMeta(true);
      await updateCatalogVersion(version.id, {
        name: name.trim(),
        legal_document_no: legalDocNo.trim() || null,
        effective_from: effectiveFrom,
        source_url: sourceUrl.trim() || null,
        status,
      });
      showToast(`Đã cập nhật thông tin phiên bản ${version.version_code}!`, 'success');
      onUpdated();
      if (status === 'SCHEDULED') {
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể lưu thông tin phiên bản nháp.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canonicalName.trim()) return;
    setErrorMsg(null);
    try {
      setSavingIng(true);
      await upsertDraftVersionIngredient(version.id, {
        ingredient_id: editingIngId || undefined,
        canonical_name: canonicalName.trim(),
        regulatory_status: regStatus,
        category,
        resistance_group: resistanceGroup.trim() || null,
        formulation: formulation || null,
        default_phi_days: regStatus === 'BANNED' ? 999 : Math.max(0, Number(defaultPhi) || 0),
        safety_notes: safetyNotes.trim() || null,
      });
      showToast(
        editingIngId
          ? `Đã cập nhật hoạt chất "${canonicalName.trim()}" trong bản nháp!`
          : `Đã thêm hoạt chất "${canonicalName.trim()}" vào bản nháp!`,
        'success'
      );
      resetIngredientForm();
      queryClient.invalidateQueries({ queryKey: ['agrochemical-draft-ingredients', version.id] });
      onUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể lưu hoạt chất vào bản nháp.');
    } finally {
      setSavingIng(false);
    }
  };

  const handleDeleteIngredient = async (ing: AgrochemicalIngredient) => {
    if (!confirm(`Gỡ hoạt chất "${ing.canonical_name}" khỏi bản nháp ${version.version_code}?`)) return;
    setErrorMsg(null);
    try {
      setDeletingIngId(ing.id);
      await deleteDraftVersionIngredient(version.id, ing.id);
      showToast(`Đã gỡ "${ing.canonical_name}" khỏi bản nháp.`, 'info');
      if (editingIngId === ing.id) {
        resetIngredientForm();
      }
      queryClient.invalidateQueries({ queryKey: ['agrochemical-draft-ingredients', version.id] });
      onUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể gỡ hoạt chất khỏi bản nháp.');
    } finally {
      setDeletingIngId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900">
              Biên Tập Bản Nháp Thông Tư: <span className="font-mono text-emerald-800">{version.version_code}</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Chỉnh sửa thông tin văn bản, hẹn lịch phát hành và thêm/sửa/gỡ trực tiếp từng hoạt chất trước khi Ban hành.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="break-words whitespace-normal">{errorMsg}</span>
            </div>
          )}

          {/* Phần 1: Sửa Metadata Phiên bản */}
          <form onSubmit={handleSaveMetadata} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-black text-slate-900">1. Thông tin văn bản &amp; Lịch hiệu lực</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Số văn bản pháp lý</label>
                <input
                  type="text"
                  value={legalDocNo}
                  onChange={(e) => setLegalDocNo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ngày bắt đầu hiệu lực (*)</label>
                <input
                  type="date"
                  required
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono font-bold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Tên phiên bản (*)</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Đường dẫn công báo gốc</label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://vbpl.vn/..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Trạng thái bản nháp</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'SCHEDULED')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                >
                  <option value="DRAFT">Bản nháp (DRAFT — tiếp tục chỉnh sửa)</option>
                  <option value="SCHEDULED">Hẹn lịch tự kích hoạt (SCHEDULED — khóa sửa)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {savingMeta ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Lưu thông tin văn bản</span>
              </button>
            </div>
          </form>

          {/* Phần 2: Thêm / Sửa hoạt chất trong Bản nháp */}
          <form onSubmit={handleSaveIngredient} className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-emerald-950">
                2. {editingIngId ? 'Chỉnh sửa hoạt chất trong bản nháp' : 'Thêm / Cập nhật nhanh hoạt chất vào bản nháp'}
              </span>
              {editingIngId && (
                <button
                  type="button"
                  onClick={resetIngredientForm}
                  className="text-[11px] font-bold text-slate-600 hover:underline cursor-pointer"
                >
                  Hủy chọn sửa
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Tên hoạt chất (*)</label>
                <input
                  type="text"
                  required
                  value={canonicalName}
                  onChange={(e) => setCanonicalName(e.target.value)}
                  placeholder="VD: Flonicamid"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Pháp quy (*)</label>
                <select
                  value={regStatus}
                  onChange={(e) => setRegStatus(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                >
                  <option value="ALLOWED">ALLOWED</option>
                  <option value="RESTRICTED">RESTRICTED</option>
                  <option value="BANNED">BANNED</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nhóm</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 font-semibold"
                >
                  <option value="CHEMICAL">CHEMICAL</option>
                  <option value="BIO">BIO</option>
                  <option value="MINERAL">MINERAL</option>
                  <option value="FERTILIZER">FERTILIZER</option>
                  <option value="ADJUVANT">ADJUVANT</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Dạng thuốc</label>
                <select
                  value={formulation}
                  onChange={(e) => setFormulation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 font-mono"
                >
                  <option value="">--</option>
                  {FORMULATION_OPTIONS.map((f) => (
                    <option key={f.code} value={f.code}>
                      {f.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">PHI (ngày)</label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  disabled={regStatus === 'BANNED'}
                  value={regStatus === 'BANNED' ? '999' : defaultPhi}
                  onChange={(e) => setDefaultPhi(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold disabled:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Nhóm kháng (IRAC/FRAC)</label>
                <input
                  type="text"
                  value={resistanceGroup}
                  onChange={(e) => setResistanceGroup(e.target.value)}
                  placeholder="VD: IRAC 29"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block font-bold text-slate-700 mb-1">Ghi chú an toàn / Căn cứ</label>
                <input
                  type="text"
                  value={safetyNotes}
                  onChange={(e) => setSafetyNotes(e.target.value)}
                  placeholder="Mô tả quy định áp dụng hoặc lý do cấm..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingIng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {savingIng ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{editingIngId ? 'Cập nhật dòng hoạt chất' : 'Thêm vào bản nháp'}</span>
              </button>
            </div>
          </form>

          {/* Phần 3: Danh sách hoạt chất hiện có trong Bản nháp */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-900">
                3. Danh sách hoạt chất trong bản nháp ({draftIngredients.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Lọc hoạt chất..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                >
                  <option value="ALL">Mọi trạng thái</option>
                  <option value="ALLOWED">ALLOWED</option>
                  <option value="RESTRICTED">RESTRICTED</option>
                  <option value="BANNED">BANNED</option>
                </select>
              </div>
            </div>

            {loadingList ? (
              <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
            ) : filteredDraftIngredients.length === 0 ? (
              <div className="p-6 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Chưa có hoạt chất nào khớp bộ lọc trong bản nháp này.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 sticky top-0">
                    <tr>
                      <th className="p-2 border-b border-slate-200 font-black">Hoạt chất</th>
                      <th className="p-2 border-b border-slate-200 font-black">Pháp quy</th>
                      <th className="p-2 border-b border-slate-200 font-black">Nhóm / Dạng</th>
                      <th className="p-2 border-b border-slate-200 font-black">PHI</th>
                      <th className="p-2 border-b border-slate-200 font-black text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDraftIngredients.map((ing) => (
                      <tr key={ing.id} className="hover:bg-slate-50">
                        <td className="p-2 font-bold text-slate-900 break-words whitespace-normal">
                          {ing.canonical_name}
                        </td>
                        <td className="p-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-black border ${
                              ing.regulatory_status === 'BANNED'
                                ? 'bg-rose-100 text-rose-900 border-rose-300'
                                : ing.regulatory_status === 'RESTRICTED'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {ing.regulatory_status === 'BANNED' && <ShieldAlert className="w-3 h-3" />}
                            {ing.regulatory_status}
                          </span>
                        </td>
                        <td className="p-2 font-mono text-[11px] text-slate-600">
                          {ing.category} {ing.formulation ? `• ${ing.formulation}` : ''}
                        </td>
                        <td className="p-2 font-bold">{ing.default_phi_days}d</td>
                        <td className="p-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleLoadForEdit(ing)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-slate-700 font-bold mr-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingIngId === ing.id}
                            onClick={() => handleDeleteIngredient(ing)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
