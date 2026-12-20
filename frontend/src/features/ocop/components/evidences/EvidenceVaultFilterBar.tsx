import React from 'react';
import { Search, RotateCcw, LayoutGrid, List, Filter } from 'lucide-react';
import { EvidenceFilterState } from '../../hooks/useEvidencesVaultData';

interface EvidenceVaultFilterBarProps {
  filters: EvidenceFilterState;
  hasActiveFilters: boolean;
  dossiers: Array<{ id: string; application_number?: string; dossier_code?: string; product_name?: string; status?: string }>;
  totalFiltered: number;
  totalAll: number;
  onUpdateFilter: <K extends keyof EvidenceFilterState>(key: K, value: EvidenceFilterState[K]) => void;
  onReset: () => void;
}

export const EvidenceVaultFilterBar: React.FC<EvidenceVaultFilterBarProps> = ({
  filters,
  hasActiveFilters,
  dossiers,
  totalFiltered,
  totalAll,
  onUpdateFilter,
  onReset,
}) => {
  return (
    <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
      {/* Row 1: Search + View Mode Switcher */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Tìm kiếm tài liệu minh chứng"
            placeholder="Tìm theo tên tài liệu, mã hồ sơ, chỉ tiêu, tag ngữ nghĩa, văn bản pháp lý, SHA-256..."
            value={filters.search}
            onChange={(e) => onUpdateFilter('search', e.target.value)}
            className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2">
          <span className="text-xs text-slate-500 font-medium">
            Hiển thị <strong className="text-slate-900">{totalFiltered}</strong> / {totalAll} tài liệu
          </span>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => onUpdateFilter('viewMode', 'table')}
              aria-label="Chế độ xem dạng bảng"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                filters.viewMode === 'table'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Bảng
            </button>
            <button
              type="button"
              onClick={() => onUpdateFilter('viewMode', 'grid')}
              aria-label="Chế độ xem dạng lưới thẻ"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                filters.viewMode === 'grid'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Lưới
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Multi-dimensional Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
        {/* Scope: Vault vs specific dossier */}
        <div className="lg:col-span-3">
          <select
            aria-label="Lọc theo phạm vi lưu trữ hoặc hồ sơ OCOP"
            value={filters.scope}
            onChange={(e) => onUpdateFilter('scope', e.target.value)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Tất cả phạm vi (Kho chung + Hồ sơ)</option>
            <option value="VAULT">Chỉ Kho Pháp lý Dùng chung HTX</option>
            {dossiers.map((d: any) => (
              <option key={d.id} value={d.id}>
                Hồ sơ: {d.application_number || d.dossier_code || d.id.slice(0, 8)}
                {d.product_name ? ` — ${d.product_name}` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Verification Status */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo trạng thái thẩm định"
            value={filters.status}
            onChange={(e) => onUpdateFilter('status', e.target.value as any)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="VALID">Đã thẩm định</option>
            <option value="PENDING">Chờ thẩm định</option>
            <option value="REJECTED">Bị từ chối</option>
          </select>
        </div>

        {/* Expiry Status */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo tình trạng hiệu lực"
            value={filters.expiry}
            onChange={(e) => onUpdateFilter('expiry', e.target.value as any)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Mọi hạn hiệu lực</option>
            <option value="NEEDS_RENEWAL">Cần gia hạn (Hết hạn / ≤30 ngày)</option>
            <option value="EXPIRED">Đã hết hạn</option>
            <option value="EXPIRING_SOON">Sắp hết hạn (≤ 30 ngày)</option>
            <option value="VALID">Còn hiệu lực dài</option>
          </select>
        </div>

        {/* Source Mode */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo nguồn tạo lập"
            value={filters.sourceMode}
            onChange={(e) => onUpdateFilter('sourceMode', e.target.value as any)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Mọi nguồn tạo lập</option>
            <option value="AUTO_EXTRACT">⚡ Trích xuất tự động từ HTX</option>
            <option value="MANUAL">Tải lên thủ công</option>
          </select>
        </div>

        {/* Category */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo nhóm lĩnh vực"
            value={filters.category}
            onChange={(e) => onUpdateFilter('category', e.target.value)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Tất cả nhóm</option>
            <option value="LEGAL">Pháp lý & SHTT</option>
            <option value="QUALITY">Chất lượng & ATTP</option>
            <option value="PROCESS">Quy trình & Chuỗi cung ứng</option>
          </select>
        </div>

        {/* Reset */}
        <div className="lg:col-span-1 flex justify-end">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onReset}
              className="w-full h-9 inline-flex items-center justify-center gap-1 px-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              title="Đặt lại toàn bộ bộ lọc"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-semibold">
              <Filter className="w-3.5 h-3.5" /> Bộ lọc
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
