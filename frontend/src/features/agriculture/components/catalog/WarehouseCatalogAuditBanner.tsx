import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Link2, Loader2, PackageCheck, ShieldAlert } from 'lucide-react';
import type { AgrochemicalIngredient } from '@/types/agriculture';
import type { WarehouseCatalogAuditData } from '@/services/agrochemicalApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';

interface WarehouseCatalogAuditBannerProps {
  audit?: WarehouseCatalogAuditData;
  ingredients: AgrochemicalIngredient[];
  canManageCoop: boolean;
  onLinked: () => void;
}

export const WarehouseCatalogAuditBanner: React.FC<WarehouseCatalogAuditBannerProps> = ({
  audit,
  ingredients,
  canManageCoop,
  onLinked,
}) => {
  const { showToast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [selectedByMat, setSelectedByMat] = useState<Record<string, string>>({});
  const [linkingId, setLinkingId] = useState<string | null>(null);

  if (!audit) return null;

  const allowedIngredients = ingredients.filter((i) => i.regulatory_status !== 'BANNED');

  const handleQuickLink = async (matId: string, matName: string, defaultSuggested?: string | null) => {
    const ingId = selectedByMat[matId] || defaultSuggested || '';
    if (!ingId) {
      showToast('Vui lòng chọn hoạt chất chuẩn để liên kết.', 'warning');
      return;
    }
    try {
      setLinkingId(matId);
      await inventoryApi.updateMaterial(matId, { activeIngredientId: ingId });
      showToast(`Đã liên kết vật tư "${matName}" với Kho Tri thức BVTV!`, 'success');
      onLinked();
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể liên kết vật tư.', 'error');
    } finally {
      setLinkingId(null);
    }
  };

  return (
    <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-2.5 text-xs print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
            <PackageCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>Đã liên kết Kho HTX: {audit.linked_materials_count} SKU</span>
          </span>

          {audit.unlinked_count > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-950 font-black">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
              <span>{audit.unlinked_count} thuốc BVTV trong kho chưa gắn hoạt chất chuẩn</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>100% thuốc BVTV Kho HTX đã chuẩn hóa hoạt chất</span>
            </span>
          )}

          {audit.restricted_materials_count > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-900 font-black">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-700" />
              <span>{audit.restricted_materials_count} SKU bị đình chỉ xuất kho</span>
            </span>
          )}

          {audit.expiring_or_expired_batches_count > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold">
              <span>{audit.expiring_or_expired_batches_count} lô sắp/đã hết hạn (&le;30 ngày)</span>
            </span>
          )}
        </div>

        {audit.unlinked_count > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
          >
            {expanded ? 'Thu gọn danh sách chưa gắn' : 'Liên kết nhanh ngay'}
          </button>
        )}
      </div>

      {expanded && audit.unlinked_pesticide_materials.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          {audit.unlinked_pesticide_materials.map((mat) => {
            const picked = selectedByMat[mat.id] ?? mat.suggested_ingredient_id ?? '';
            return (
              <div
                key={mat.id}
                className="p-2.5 rounded-xl bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10.5px] font-bold text-slate-600 mr-1.5">{mat.sku}</span>
                  <strong className="text-slate-900 break-words whitespace-normal">{mat.name}</strong>
                  {mat.active_ingredient_text && (
                    <span className="block text-[10.5px] text-slate-500">
                      Ghi chú cũ: {mat.active_ingredient_text}
                    </span>
                  )}
                </div>

                {canManageCoop && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={picked}
                      onChange={(e) => setSelectedByMat((prev) => ({ ...prev, [mat.id]: e.target.value }))}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold bg-white max-w-[240px]"
                    >
                      <option value="">-- Chọn hoạt chất chuẩn --</option>
                      {allowedIngredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.canonical_name} (PHI {ing.default_phi_days}d)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={linkingId === mat.id || !picked}
                      onClick={() => handleQuickLink(mat.id, mat.name, mat.suggested_ingredient_id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {linkingId === mat.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                      <span>Gắn chuẩn</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
