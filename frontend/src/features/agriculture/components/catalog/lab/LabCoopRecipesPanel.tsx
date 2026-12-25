import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Search,
  FlaskConical,
  Archive,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Ban,
  ShieldCheck,
  Loader2,
  User,
} from 'lucide-react';
import type { TankMixRecipe } from '@/types/agriculture';

interface LabCoopRecipesPanelProps {
  recipes: TankMixRecipe[];
  isLoading: boolean;
  error?: unknown;
  canManageCoop: boolean;
  busyRecipeId?: string | null;
  onLoadIntoBeaker: (recipe: TankMixRecipe) => void;
  onArchiveRecipe: (recipe: TankMixRecipe) => void;
  onRestoreRecipe: (recipe: TankMixRecipe) => void;
  onRetry?: () => void;
}

export const LabCoopRecipesPanel: React.FC<LabCoopRecipesPanelProps> = ({
  recipes,
  isLoading,
  error,
  canManageCoop,
  busyRecipeId,
  onLoadIntoBeaker,
  onArchiveRecipe,
  onRestoreRecipe,
  onRetry,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [search, setSearch] = useState('');

  const activeCount = useMemo(() => recipes.filter((r) => r.status === 'ACTIVE').length, [recipes]);
  const archivedCount = useMemo(() => recipes.filter((r) => r.status === 'ARCHIVED').length, [recipes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.recipe_code.toLowerCase().includes(q) ||
        (r.target_pest || '').toLowerCase().includes(q) ||
        r.items.some(
          (it) =>
            it.material_name.toLowerCase().includes(q) ||
            it.active_ingredient.toLowerCase().includes(q)
        )
      );
    });
  }, [recipes, statusFilter, search]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs print:hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-emerald-950 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h4 className="font-black text-xs flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Sổ tay Công thức Phối trộn Chuẩn của HTX (Lưu CSDL dùng chung)</span>
          </h4>
          <p className="text-[11px] text-emerald-100/80">
            Mọi bài pha chuẩn đều được tự động kiểm chứng lại theo Thông tư hiện hành — tự khóa ngay nếu có hoạt chất bị cấm mới.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('ACTIVE')}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
              statusFilter === 'ACTIVE'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-800'
            }`}
          >
            Đang áp dụng ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ARCHIVED')}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
              statusFilter === 'ARCHIVED'
                ? 'bg-slate-200 text-slate-950'
                : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-800'
            }`}
          >
            Đã thu hồi ({archivedCount})
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã CT-PHA, tên bài pha, dịch hại hoặc tên thuốc..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-[11.5px] font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
          />
        </div>
        {!canManageCoop && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 text-slate-700 text-[10.5px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
            <span>Chế độ Chỉ xem &amp; Nạp thử (Ban kiểm soát / Tham khảo)</span>
          </span>
        )}
      </div>

      {/* Body states: Loading / Error / Empty / Cards */}
      <div className="p-4">
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 animate-pulse">
            <div className="h-36 rounded-xl bg-slate-100" />
            <div className="h-36 rounded-xl bg-slate-100" />
            <div className="h-36 rounded-xl bg-slate-100" />
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold">
              Không thể tải Sổ tay Công thức Phối trộn chuẩn của HTX.
            </span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3 py-1 rounded-lg bg-rose-700 text-white font-bold cursor-pointer"
              >
                Thử tải lại
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-8 px-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center space-y-1.5">
            <div className="font-bold text-slate-700 text-xs">
              {statusFilter === 'ACTIVE'
                ? 'Chưa có Công thức Chuẩn nào khớp bộ lọc.'
                : 'Chưa có công thức nào bị thu hồi / lưu trữ.'}
            </div>
            <p className="text-[11px] text-slate-500">
              {statusFilter === 'ACTIVE'
                ? 'Kỹ sư có thể pha thử hỗn hợp an toàn ở buồng thí nghiệm phía trên rồi bấm "Lưu thành Công thức Chuẩn HTX".'
                : 'Các công thức cũ khi thu hồi sẽ được lưu vết tại đây để phục vụ kiểm toán.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {filtered.map((recipe) => {
              const isBlocked = recipe.live_compliance_status === 'BLOCKED_BY_CIRCULAR';
              const isNeedsReview = recipe.live_compliance_status === 'NEEDS_REVIEW';
              const isCaution = recipe.live_severity === 'CAUTION';
              const isBusy = busyRecipeId === recipe.id;

              return (
                <div
                  key={recipe.id}
                  className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-3 transition ${
                    isBlocked
                      ? 'bg-rose-50/70 border-rose-300'
                      : isNeedsReview
                      ? 'bg-amber-50/70 border-amber-300'
                      : recipe.status === 'ARCHIVED'
                      ? 'bg-slate-50 border-slate-200 opacity-85'
                      : 'bg-white border-slate-200 hover:border-emerald-400 hover:shadow-xs'
                  }`}
                >
                  <div className="space-y-2">
                    {/* Top row: Code + Live compliance pill */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-mono font-black text-[10.5px]">
                        {recipe.recipe_code}
                      </span>

                      {isBlocked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-700 text-white text-[10px] font-black">
                          <Ban className="w-3 h-3" />
                          BỊ CẤM THÔNG TƯ MỚI
                        </span>
                      ) : isNeedsReview ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black">
                          <AlertTriangle className="w-3 h-3" />
                          CẦN RÀ SOÁT LẠI
                        </span>
                      ) : isCaution ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
                          <AlertTriangle className="w-3 h-3" />
                          Hợp chuẩn (Jar-Test)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black">
                          <CheckCircle2 className="w-3 h-3" />
                          Hợp chuẩn {recipe.live_catalog_version_code || recipe.catalog_version_code || ''}
                        </span>
                      )}
                    </div>

                    {/* Title & Pest/Crop tags */}
                    <div>
                      <h5 className="font-black text-slate-900 text-xs leading-snug break-words whitespace-normal">
                        {recipe.name}
                      </h5>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10.5px]">
                        {recipe.target_pest && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                            Trị: {recipe.target_pest}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold">
                          Bình {recipe.tank_capacity_liters}L • PHI {recipe.live_max_phi_days}d
                        </span>
                      </div>
                    </div>

                    {/* Ingredients list */}
                    <div className="space-y-1 pt-0.5">
                      {recipe.items.map((it, i) => (
                        <div
                          key={`${recipe.id}-it-${i}`}
                          className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] flex items-center justify-between gap-2 break-words whitespace-normal"
                        >
                          <span className="font-semibold text-slate-800">{it.material_name}</span>
                          <span className="font-mono font-black text-emerald-900 shrink-0">
                            {it.quantity_applied} {it.unit}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Live block reason OR technical notes */}
                    {isBlocked && recipe.live_block_reason ? (
                      <div className="p-2 rounded-lg bg-rose-100 border border-rose-300 text-rose-950 text-[10.5px] font-bold leading-relaxed break-words whitespace-normal">
                        {recipe.live_block_reason}
                      </div>
                    ) : (
                      recipe.notes && (
                        <p className="text-[11px] text-slate-600 leading-relaxed break-words whitespace-normal">
                          {recipe.notes}
                        </p>
                      )
                    )}
                  </div>

                  {/* Footer meta + actions */}
                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                      <User className="w-3 h-3" />
                      <span>{recipe.created_by_name || 'Kỹ sư HTX'}</span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBlocked}
                        onClick={() => onLoadIntoBeaker(recipe)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <FlaskConical className="w-3 h-3" />
                        <span>Nạp vào cốc</span>
                      </button>

                      {canManageCoop && (
                        recipe.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onArchiveRecipe(recipe)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-600 font-bold text-[11px] cursor-pointer disabled:opacity-50 transition"
                            title="Thu hồi / Lưu trữ công thức này"
                          >
                            {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Archive className="w-3 h-3" />}
                            <span>Thu hồi</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || isBlocked}
                            onClick={() => onRestoreRecipe(recipe)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] cursor-pointer disabled:opacity-40 transition"
                            title="Khôi phục công thức đang áp dụng"
                          >
                            {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                            <span>Khôi phục</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
