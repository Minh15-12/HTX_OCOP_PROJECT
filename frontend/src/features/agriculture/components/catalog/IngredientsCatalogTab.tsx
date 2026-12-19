import React from 'react';
import {
  BookOpen,
  Eye,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { AgrochemicalIngredient, CatalogVersion } from '@/types/agriculture';
import type { WarehouseCatalogAuditData } from '@/services/agrochemicalApi';
import { WarehouseCatalogAuditBanner } from './WarehouseCatalogAuditBanner';

interface IngredientsCatalogTabProps {
  ingredients: AgrochemicalIngredient[];
  filteredIngredients: AgrochemicalIngredient[];
  isLoading: boolean;
  error: unknown;
  resolvedVersion: CatalogVersion | null;
  pinnedVersionId: string | null;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  onClearPinnedVersion: () => void;
  search: string;
  onChangeSearch: (val: string) => void;
  statusFilter: 'ALL' | 'ALLOWED' | 'BANNED' | 'RESTRICTED';
  onChangeStatusFilter: (val: 'ALL' | 'ALLOWED' | 'BANNED' | 'RESTRICTED') => void;
  categoryFilter: string;
  onChangeCategoryFilter: (val: string) => void;
  scopeFilter: 'ALL' | 'NATIONAL' | 'COOP';
  onChangeScopeFilter: (val: 'ALL' | 'NATIONAL' | 'COOP') => void;
  warehouseAudit?: WarehouseCatalogAuditData;
  canManageCoop: boolean;
  onOpenPromoteModal: () => void;
  onSelectIngredient: (ing: AgrochemicalIngredient) => void;
  onRefresh: () => void;
}

export const IngredientsCatalogTab: React.FC<IngredientsCatalogTabProps> = ({
  ingredients,
  filteredIngredients,
  isLoading,
  error,
  resolvedVersion,
  pinnedVersionId,
  selectedDate,
  onChangeDate,
  onClearPinnedVersion,
  search,
  onChangeSearch,
  statusFilter,
  onChangeStatusFilter,
  categoryFilter,
  onChangeCategoryFilter,
  scopeFilter,
  onChangeScopeFilter,
  warehouseAudit,
  canManageCoop,
  onOpenPromoteModal,
  onSelectIngredient,
  onRefresh,
}) => {
  return (
    <div className="space-y-4">
      <WarehouseCatalogAuditBanner
        audit={warehouseAudit}
        ingredients={ingredients}
        canManageCoop={canManageCoop}
        onLinked={onRefresh}
      />

      {/* Thanh hiển thị phiên bản Thông tư đang đối chiếu + nút thêm Từ điển HTX */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200 text-xs print:border-slate-300">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-slate-600 font-semibold">Đang tra cứu theo phiên bản:</span>
          {resolvedVersion ? (
            <>
              <span className="font-mono font-black px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-900">
                {resolvedVersion.version_code}
              </span>
              <span className="font-bold text-slate-800 break-words whitespace-normal">
                {resolvedVersion.legal_document_no || resolvedVersion.name}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-white border border-slate-200 text-slate-700">
                {resolvedVersion.status}
              </span>
            </>
          ) : (
            <span className="text-slate-500 italic">Chưa xác định phiên bản hiệu lực</span>
          )}
          {pinnedVersionId && (
            <button
              type="button"
              onClick={onClearPinnedVersion}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-bold hover:bg-emerald-100 cursor-pointer print:hidden"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Quay về tra cứu theo ngày</span>
            </button>
          )}
        </div>

        {canManageCoop && (
          <button
            type="button"
            onClick={onOpenPromoteModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer print:hidden"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm / Chuẩn hóa Thuốc HTX</span>
          </button>
        )}
      </div>

      {/* Bộ lọc tìm kiếm */}
      <div className="flex flex-wrap items-center gap-2.5 print:hidden">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm hoạt chất, biệt dược, cây trồng, mã IRAC/FRAC..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
          />
        </div>
        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
          <span className="font-bold text-slate-500">Hiệu lực:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => onChangeDate(e.target.value)}
            className="bg-transparent font-bold text-slate-800 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => onChangeStatusFilter(e.target.value as any)}
          className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
        >
          <option value="ALL">Mọi pháp quy</option>
          <option value="ALLOWED">✅ ALLOWED</option>
          <option value="RESTRICTED">⚠ RESTRICTED</option>
          <option value="BANNED">🚫 BANNED</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => onChangeCategoryFilter(e.target.value)}
          className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
        >
          <option value="ALL">Mọi nhóm chế phẩm</option>
          <option value="BIO">Sinh học (BIO)</option>
          <option value="CHEMICAL">Hóa học (CHEMICAL)</option>
          <option value="MINERAL">Khoáng (MINERAL)</option>
          <option value="FERTILIZER">Phân lá (FERTILIZER)</option>
          <option value="ADJUVANT">Bám dính (ADJUVANT)</option>
        </select>
        <select
          value={scopeFilter}
          onChange={(e) => onChangeScopeFilter(e.target.value as any)}
          className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
        >
          <option value="ALL">Mọi phạm vi</option>
          <option value="NATIONAL">Danh mục Quốc gia</option>
          <option value="COOP">Từ điển riêng HTX</option>
        </select>
      </div>

      {isLoading ? (
        <div className="h-48 bg-slate-100 rounded-xl animate-pulse" />
      ) : error ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {(error as any)?.message || 'Không thể tải danh sách hoạt chất.'}
        </div>
      ) : filteredIngredients.length === 0 ? (
        <div className="p-8 text-center text-slate-500 text-xs border border-dashed border-slate-200 rounded-2xl">
          Không tìm thấy hoạt chất nào phù hợp với điều kiện lọc.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse border border-slate-200 text-xs">
            <thead className="bg-slate-100 [display:table-header-group]">
              <tr>
                <th className="p-2.5 border border-slate-200 font-black min-w-[160px]">Tên hoạt chất / Biệt dược</th>
                <th className="p-2.5 border border-slate-200 font-black min-w-[110px]">Pháp quy</th>
                <th className="p-2.5 border border-slate-200 font-black min-w-[100px]">IRAC / Dạng</th>
                <th className="p-2.5 border border-slate-200 font-black min-w-[80px]">PHI mặc định</th>
                <th className="p-2.5 border border-slate-200 font-black min-w-[130px]">Liều khuyến cáo</th>
                <th className="p-2.5 border border-slate-200 font-black min-w-[180px]">Đặc tính, MRL &amp; An toàn</th>
                <th className="p-2.5 border border-slate-200 font-black text-center min-w-[90px] print:hidden">Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {filteredIngredients.map((ing) => {
                const linkedMats = warehouseAudit?.linked_materials_by_ingredient?.[ing.id] || [];
                const hasMrl = Boolean(ing.mrl_limits && Object.keys(ing.mrl_limits).length > 0);
                return (
                  <tr key={ing.id} className="hover:bg-slate-50 print:break-inside-avoid">
                    <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
                      <strong className="text-slate-900 block">{ing.canonical_name}</strong>
                      {ing.aliases && ing.aliases.length > 0 && (
                        <span className="text-[11px] text-slate-500 block">Biệt dược: {ing.aliases.join(', ')}</span>
                      )}
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {ing.cooperative_id && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            Từ điển riêng HTX
                          </span>
                        )}
                        {linkedMats.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Package className="w-2.5 h-2.5" />
                            {linkedMats.length} SKU kho
                          </span>
                        )}
                        {hasMrl && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            Có MRL
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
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
                      <span className="block text-[10.5px] text-slate-500 mt-0.5">{ing.category}</span>
                    </td>
                    <td className="p-2.5 border border-slate-200 font-mono text-[11px] whitespace-normal break-words">
                      <div>{ing.resistance_group || '—'}</div>
                      <div className="text-slate-500">{ing.formulation || '—'}</div>
                    </td>
                    <td className="p-2.5 border border-slate-200 font-bold whitespace-normal break-words">
                      {ing.default_phi_days} ngày
                    </td>
                    <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
                      {ing.recommended_dose_min != null || ing.recommended_dose_max != null
                        ? `${ing.recommended_dose_min ?? ''}-${ing.recommended_dose_max ?? ''} ${ing.dose_unit || ''}`.trim()
                        : 'Theo nhãn NSX'}
                    </td>
                    <td className="p-2.5 border border-slate-200 whitespace-normal break-words text-[11px] text-slate-600">
                      {ing.compatibility_tags && ing.compatibility_tags.length > 0 && (
                        <div className="font-mono text-[10px] text-slate-700 mb-0.5">
                          [{ing.compatibility_tags.join(', ')}]
                        </div>
                      )}
                      {Array.isArray(ing.crop_scopes) && ing.crop_scopes.length > 0 && (
                        <div className="text-[10px] text-emerald-800 font-semibold mb-0.5">
                          Cây trồng: {ing.crop_scopes.join(', ')}
                        </div>
                      )}
                      {ing.safety_notes || '—'}
                    </td>
                    <td className="p-2.5 border border-slate-200 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => onSelectIngredient(ing)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 font-bold text-[11px] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{ing.cooperative_id && canManageCoop ? 'Xem / Sửa' : 'Chi tiết'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
