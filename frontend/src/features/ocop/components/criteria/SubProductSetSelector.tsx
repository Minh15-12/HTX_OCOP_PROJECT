import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileEdit, FileUp, Layers, Plus, Search } from 'lucide-react';
import type { CriteriaFrameworkVersionSummary } from '../../api/criteriaApi';
import { normalizeProductGroupCode } from '../../utils/productGroupCode';

interface SubProductSetSelectorProps {
  versions: CriteriaFrameworkVersionSummary[];
  selectedVersionId: string;
  onSelectVersion: (versionId: string) => void;
  frameworkCode?: string;
  canManageCriteria?: boolean;
  canAddToFramework?: boolean;
  onImportMore?: () => void;
  onCreateManual?: () => void;
}

const statusMeta = (status: string) => {
  if (status === 'PUBLISHED' || status === 'ACTIVE') {
    return {
      label: 'Đã phát hành',
      pill: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      activePill: 'bg-emerald-950/60 text-emerald-100',
    };
  }
  if (status === 'DRAFT') {
    return {
      label: 'Bản nháp',
      pill: 'bg-amber-100 text-amber-900 border-amber-300',
      activePill: 'bg-amber-950/60 text-amber-100',
    };
  }
  return {
    label: 'Đã lưu trữ',
    pill: 'bg-slate-200 text-slate-700 border-slate-300',
    activePill: 'bg-slate-900/60 text-slate-200',
  };
};

/**
 * Hiển thị danh mục Bộ sản phẩm 100% ĐỘNG theo dữ liệu thực tế trong CSDL của Bộ tiêu chí tổng thể đang chọn.
 * Tuyệt đối không áp đặt cứng 6 ngành hàng hay 26 bộ sản phẩm của QĐ 148/2023 lên các Bộ tiêu chí mới.
 */
export const SubProductSetSelector: React.FC<SubProductSetSelectorProps> = ({
  versions,
  selectedVersionId,
  onSelectVersion,
  frameworkCode,
  canManageCriteria = false,
  canAddToFramework = false,
  onImportMore,
  onCreateManual,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredVersions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return versions;
    return versions.filter((v) => {
      const code = (v.product_group_code || '').toLowerCase();
      const vCode = (v.version_code || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      return code.includes(q) || vCode.includes(q) || name.includes(q);
    });
  }, [versions, searchTerm]);

  if (versions.length === 0) {
    return null;
  }

  const publishedCount = versions.filter((v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE').length;
  const draftCount = versions.filter((v) => v.status === 'DRAFT').length;

  return (
    <div className="space-y-3 mb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-600" />
          Danh sách Bộ sản phẩm đã có {frameworkCode ? `trong ${frameworkCode}` : ''}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="pill-badge pill-green text-[10.5px]">
            Thực tế trong DB: {versions.length} bộ ({publishedCount} phát hành · {draftCount} nháp)
          </span>
          {canManageCriteria && canAddToFramework && (
            <>
              {onImportMore && (
                <button
                  type="button"
                  onClick={onImportMore}
                  className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileUp className="w-3 h-3" /> Nhập thêm từ Word
                </button>
              )}
              {onCreateManual && (
                <button
                  type="button"
                  onClick={onCreateManual}
                  className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Tạo bộ SP thủ công
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Ô tìm kiếm & dropdown chọn nhanh khi có nhiều bộ sản phẩm */}
      {versions.length >= 4 && (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Lọc nhanh theo mã hoặc tên bộ sản phẩm..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            aria-label="Chọn Bộ Sản Phẩm Chi Tiết"
            value={selectedVersionId}
            onChange={(e) => onSelectVersion(e.target.value)}
            className="sm:w-80 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
          >
            {versions.map((v) => {
              const groupTag = normalizeProductGroupCode(v.product_group_code);
              const meta = statusMeta(v.status);
              return (
                <option key={v.id} value={v.id}>
                  {groupTag ? `[${groupTag}] ` : ''}
                  {v.name || v.version_code} ({meta.label})
                </option>
              );
            })}
          </select>
        </div>
      )}

      {/* Danh sách thẻ bộ sản phẩm thực tế từ DB */}
      <div className="flex flex-wrap gap-2">
        {filteredVersions.map((ver) => {
          const isSelected = ver.id === selectedVersionId;
          const groupTag = normalizeProductGroupCode(ver.product_group_code);
          const meta = statusMeta(ver.status);
          return (
            <button
              key={ver.id}
              type="button"
              onClick={() => onSelectVersion(ver.id)}
              className={`px-3 py-2 rounded-xl border text-left text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all ${
                isSelected
                  ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
              }`}
            >
              {groupTag && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                    isSelected ? 'bg-emerald-950/70 text-emerald-100' : 'bg-white border border-slate-200 text-emerald-900'
                  }`}
                >
                  {groupTag}
                </span>
              )}
              <span className="max-w-[260px] truncate font-semibold" title={ver.name || ver.version_code}>
                {ver.name || ver.version_code}
              </span>
              {typeof ver.total_score === 'number' && (
                <span
                  className={`font-mono text-[10.5px] ${
                    isSelected ? 'text-emerald-200' : 'text-slate-500'
                  }`}
                >
                  {ver.total_score.toFixed(1)}đ
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md border ${
                  isSelected ? `${meta.activePill} border-transparent` : meta.pill
                }`}
              >
                {(ver.status === 'PUBLISHED' || ver.status === 'ACTIVE') && <CheckCircle2 className="w-2.5 h-2.5" />}
                {ver.status === 'DRAFT' && <FileEdit className="w-2.5 h-2.5" />}
                {meta.label}
              </span>
            </button>
          );
        })}
        {filteredVersions.length === 0 && (
          <p className="text-xs text-slate-500 py-2">Không tìm thấy bộ sản phẩm nào khớp từ khóa "{searchTerm}".</p>
        )}
      </div>
    </div>
  );
};
