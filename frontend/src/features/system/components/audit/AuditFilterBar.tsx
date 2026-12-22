import React from 'react';
import { Search, Filter, RotateCcw, Calendar, X, Link2 } from 'lucide-react';
import { AuditSummaryData } from '@/services/auditApi';
import { AuditFilterState, AuditQuickPreset } from '../../hooks/useAuditLogsData';
import { getEntityTypeLabel, getModuleMeta } from '../../utils/auditDictionaries';

interface AuditFilterBarProps {
  filters: AuditFilterState;
  activePreset: AuditQuickPreset;
  hasActiveFilters: boolean;
  summary: AuditSummaryData | null;
  onUpdateFilter: <K extends keyof AuditFilterState>(key: K, value: AuditFilterState[K]) => void;
  onApplyPreset: (preset: AuditQuickPreset) => void;
  onApplyDatePreset: (days: 0 | 7 | 30 | 'ALL') => void;
  onReset: () => void;
}

const QUICK_CHIPS: Array<{ id: AuditQuickPreset; label: string; activeClass: string }> = [
  { id: 'ALL', label: 'Tất cả sự kiện', activeClass: 'bg-slate-900 text-white border-slate-900' },
  {
    id: 'SECURITY',
    label: 'Cảnh báo An ninh',
    activeClass: 'bg-rose-700 text-white border-rose-700',
  },
  {
    id: 'CRITICAL',
    label: 'Trọng yếu Tài chính / Pháp lý',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    id: 'OCOP',
    label: 'Hồ sơ OCOP',
    activeClass: 'bg-indigo-700 text-white border-indigo-700',
  },
  {
    id: 'AGRICULTURE',
    label: 'Canh tác & ICS',
    activeClass: 'bg-emerald-700 text-white border-emerald-700',
  },
  {
    id: 'FINANCE_INVENTORY',
    label: 'Tài chính & Kế toán',
    activeClass: 'bg-blue-700 text-white border-blue-700',
  },
  {
    id: 'COOPERATIVE',
    label: 'Xã viên & Vốn góp',
    activeClass: 'bg-teal-700 text-white border-teal-700',
  },
];

export const AuditFilterBar: React.FC<AuditFilterBarProps> = ({
  filters,
  activePreset,
  hasActiveFilters,
  summary,
  onUpdateFilter,
  onApplyPreset,
  onApplyDatePreset,
  onReset,
}) => {
  const availableEntities = summary?.facets?.entity_types ?? [];
  const availableModules = summary?.facets?.modules ?? [
    'Agriculture',
    'Ocop',
    'Finance',
    'Inventory',
    'Cooperative',
    'Identity',
    'Product',
    'Report',
  ];
  const availableActors = summary?.facets?.actors ?? [];

  return (
    <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3.5">
      {/* Row 1: Quick Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_CHIPS.map((chip) => {
            const isActive = activePreset === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onApplyPreset(chip.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  isActive
                    ? chip.activeClass
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Date quick presets */}
        <div className="flex items-center gap-1 text-[11px]">
          <Calendar className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
          <button
            type="button"
            onClick={() => onApplyDatePreset(0)}
            className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => onApplyDatePreset(7)}
            className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
          >
            7 ngày
          </button>
          <button
            type="button"
            onClick={() => onApplyDatePreset(30)}
            className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
          >
            30 ngày
          </button>
          {(filters.dateFrom || filters.dateTo) && (
            <button
              type="button"
              onClick={() => onApplyDatePreset('ALL')}
              className="px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              Mọi thời điểm
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Search + Multi-dimensional Server Filters */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-2.5">
        {/* Search */}
        <div className="relative lg:col-span-4">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            aria-label="Tìm kiếm nhật ký kiểm toán"
            placeholder="Tìm người thao tác, mã hành động, UUID, IP, Request ID, SHA-256..."
            value={filters.search}
            onChange={(e) => onUpdateFilter('search', e.target.value)}
            className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>

        {/* Module */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo phân hệ"
            value={filters.module}
            onChange={(e) => onUpdateFilter('module', e.target.value)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">Tất cả phân hệ</option>
            {availableModules.map((mod) => (
              <option key={mod} value={mod}>
                {getModuleMeta(mod).label}
              </option>
            ))}
          </select>
        </div>

        {/* Severity */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo mức độ rủi ro"
            value={filters.severity}
            onChange={(e) => onUpdateFilter('severity', e.target.value)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">Mọi mức độ</option>
            <option value="SECURITY">An ninh & RBAC</option>
            <option value="CRITICAL">Trọng yếu (Tài chính/OCOP)</option>
            <option value="WARNING">Biến động / Cảnh báo</option>
            <option value="INFO">Nghiệp vụ chuẩn</option>
          </select>
        </div>

        {/* Dynamic Entity Type */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo loại thực thể"
            value={filters.entityType}
            onChange={(e) => onUpdateFilter('entityType', e.target.value)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">
              Tất cả thực thể ({availableEntities.length})
            </option>
            {availableEntities.map((et) => (
              <option key={et} value={et}>
                {getEntityTypeLabel(et)} ({et})
              </option>
            ))}
          </select>
        </div>

        {/* Dynamic Actor */}
        <div className="lg:col-span-2">
          <select
            aria-label="Lọc theo người thực hiện"
            value={filters.actorId}
            onChange={(e) => onUpdateFilter('actorId', e.target.value)}
            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">Mọi người thực hiện</option>
            {availableActors.map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.full_name} (@{actor.username})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 3: Date inputs + Active Request ID correlation chip + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
            <Filter className="w-3.5 h-3.5 text-emerald-600" />
            Thời gian:
          </span>
          <input
            type="date"
            aria-label="Từ ngày"
            value={filters.dateFrom}
            onChange={(e) => onUpdateFilter('dateFrom', e.target.value)}
            className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-mono"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            aria-label="Đến ngày"
            value={filters.dateTo}
            onChange={(e) => onUpdateFilter('dateTo', e.target.value)}
            className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-mono"
          />

          {filters.requestId && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-mono font-bold">
              <Link2 className="w-3 h-3" />
              Request ID: {filters.requestId}
              <button
                type="button"
                onClick={() => onUpdateFilter('requestId', '')}
                aria-label="Bỏ lọc Request ID"
                className="hover:text-indigo-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại bộ lọc
          </button>
        )}
      </div>
    </div>
  );
};
