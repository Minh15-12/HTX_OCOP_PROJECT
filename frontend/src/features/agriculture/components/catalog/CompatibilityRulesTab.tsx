import React, { useMemo, useState } from 'react';
import { Lock, Plus, ShieldAlert, AlertTriangle, CheckCircle2, X, Loader2, Search, Edit3, LayoutGrid, List } from 'lucide-react';
import type { AgrochemicalIngredient, TankMixRule } from '@/types/agriculture';
import { createCompatibilityRule, toggleCompatibilityRule, updateCompatibilityRule } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import {
  COMPATIBILITY_TAG_OPTIONS,
  FORMULATION_OPTIONS,
} from '../../constants/agrochemicalTaxonomy';
import { TankMixMatrixGrid } from './TankMixMatrixGrid';

interface CompatibilityRulesTabProps {
  rules: TankMixRule[];
  ingredients?: AgrochemicalIngredient[];
  canManageRules: boolean;
  onRefresh: () => void;
}

export const CompatibilityRulesTab: React.FC<CompatibilityRulesTabProps> = ({
  rules,
  ingredients = [],
  canManageRules,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'LIST' | 'MATRIX'>('LIST');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<TankMixRule | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMatchType, setFilterMatchType] = useState<string>('ALL');
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [filterScope, setFilterScope] = useState<'ALL' | 'LOCKED' | 'COOP'>('ALL');

  const filteredRules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rules.filter((r) => {
      if (filterMatchType !== 'ALL' && r.match_type !== filterMatchType) return false;
      if (filterSeverity !== 'ALL' && r.severity !== filterSeverity) return false;
      if (filterScope === 'LOCKED' && !r.is_system_locked) return false;
      if (filterScope === 'COOP' && r.is_system_locked) return false;
      if (!q) return true;
      return (
        (r.rule_code || '').toLowerCase().includes(q) ||
        (r.left_key || '').toLowerCase().includes(q) ||
        (r.right_key || '').toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q)
      );
    });
  }, [rules, searchTerm, filterMatchType, filterSeverity, filterScope]);

  const [matchType, setMatchType] = useState<'TAG_PAIR' | 'FORMULATION_PAIR' | 'INGREDIENT_PAIR' | 'TEMPORAL_WINDOW'>('INGREDIENT_PAIR');
  const [leftKey, setLeftKey] = useState('');
  const [rightKey, setRightKey] = useState('');
  const [windowDays, setWindowDays] = useState('');
  const [severity, setSeverity] = useState<'CAUTION' | 'CRITICAL_CONFLICT'>('CAUTION');
  const [reason, setReason] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleToggle = async (rule: TankMixRule) => {
    if (rule.is_system_locked || !canManageRules) return;
    if (
      rule.is_active &&
      rule.severity === 'CRITICAL_CONFLICT' &&
      !confirm(
        `Bạn có chắc muốn tạm tắt quy tắc mức XUNG ĐỘT NGHIÊM TRỌNG [${rule.rule_code}] (${rule.left_key} ↔ ${rule.right_key})? Khi tắt, hệ thống sẽ không cảnh báo Đỏ cho cặp này.`
      )
    ) {
      return;
    }
    try {
      setTogglingId(rule.id);
      await toggleCompatibilityRule(rule.id, !rule.is_active);
      showToast(
        rule.is_active ? `Đã tạm tắt quy tắc ${rule.rule_code}` : `Đã kích hoạt quy tắc ${rule.rule_code}`,
        'success'
      );
      onRefresh();
    } catch (err: any) {
      showToast(err?.message || 'Không thể thay đổi trạng thái quy tắc tương kỵ.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const openCreateModal = () => {
    setEditingRule(null);
    setMatchType('INGREDIENT_PAIR');
    setLeftKey('');
    setRightKey('');
    setWindowDays('');
    setSeverity('CAUTION');
    setReason('');
    setRecommendation('');
    setIsAddOpen(true);
  };

  const openQuickCreatePair = (
    prefillType: 'TAG_PAIR' | 'FORMULATION_PAIR',
    prefillLeft: string,
    prefillRight: string
  ) => {
    setEditingRule(null);
    setMatchType(prefillType);
    setLeftKey(prefillLeft);
    setRightKey(prefillRight);
    setWindowDays('');
    setSeverity('CAUTION');
    setReason('');
    setRecommendation('');
    setIsAddOpen(true);
  };

  const openEditModal = (rule: TankMixRule) => {
    setEditingRule(rule);
    setMatchType(rule.match_type);
    setLeftKey(rule.left_key);
    setRightKey(rule.right_key);
    setWindowDays(rule.window_days ? String(rule.window_days) : '');
    setSeverity(rule.severity);
    setReason(rule.reason);
    setRecommendation(rule.recommendation || '');
    setIsAddOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leftKey.trim() || !rightKey.trim() || !reason.trim()) return;
    try {
      setIsCreating(true);
      const payload = {
        match_type: matchType,
        left_key: leftKey.trim().toUpperCase(),
        right_key: rightKey.trim().toUpperCase(),
        window_days: matchType === 'TEMPORAL_WINDOW' && windowDays ? Number(windowDays) : null,
        severity,
        reason: reason.trim(),
        recommendation: recommendation.trim() || undefined,
      };

      if (editingRule) {
        await updateCompatibilityRule(editingRule.id, payload);
        showToast(`Đã cập nhật quy tắc tương kỵ ${editingRule.rule_code}!`, 'success');
      } else {
        await createCompatibilityRule(payload);
        showToast('Đã bổ sung quy tắc tương kỵ Tank-Mix riêng cho HTX!', 'success');
      }
      setEditingRule(null);
      setIsAddOpen(false);
      onRefresh();
    } catch (err: any) {
      showToast(err?.message || 'Không thể lưu quy tắc tương kỵ.', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900">
            Ma trận quy tắc tương kỵ Tank-Mix ({rules.length} quy tắc)
          </h3>
          <p className="text-xs text-slate-500">
            Tách biệt <strong>Quy tắc chuẩn Hệ thống (🔒 Cứng)</strong> không thể tắt với <strong>Quy tắc Mở rộng HTX</strong> có thể bật/tắt hoặc bổ sung theo giống cây trồng địa phương.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                viewMode === 'LIST' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách thẻ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MATRIX')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                viewMode === 'MATRIX' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Ma trận 2 chiều</span>
            </button>
          </div>

          {canManageRules && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm quy tắc HTX</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'MATRIX' ? (
        <TankMixMatrixGrid
          rules={rules}
          canManageRules={canManageRules}
          onQuickCreatePair={openQuickCreatePair}
        />
      ) : (
      <>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã luật, thẻ tương kỵ, hoạt chất, lý do..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
          />
        </div>
        <select
          value={filterMatchType}
          onChange={(e) => setFilterMatchType(e.target.value)}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
        >
          <option value="ALL">Mọi kiểu luật</option>
          <option value="TAG_PAIR">Cặp nhóm (TAG_PAIR)</option>
          <option value="TEMPORAL_WINDOW">Cách ly thời gian (TEMPORAL)</option>
          <option value="FORMULATION_PAIR">Dạng thuốc (FORMULATION)</option>
          <option value="INGREDIENT_PAIR">Cặp hoạt chất (INGREDIENT)</option>
        </select>
        <select
          value={filterSeverity}
          onChange={(e) => setFilterSeverity(e.target.value)}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
        >
          <option value="ALL">Mọi mức độ</option>
          <option value="CRITICAL_CONFLICT">🔴 CRITICAL_CONFLICT</option>
          <option value="CAUTION">🟡 CAUTION</option>
        </select>
        <select
          value={filterScope}
          onChange={(e) => setFilterScope(e.target.value as any)}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
        >
          <option value="ALL">Mọi phạm vi</option>
          <option value="LOCKED">🔒 Khóa Hệ thống</option>
          <option value="COOP">Mở rộng / HTX</option>
        </select>
      </div>

      {filteredRules.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl">
          Không tìm thấy quy tắc tương kỵ nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredRules.map((rule) => {
          const isCritical = rule.severity === 'CRITICAL_CONFLICT';
          return (
            <div
              key={rule.id}
              className={`p-4 rounded-2xl border space-y-2 transition ${
                !rule.is_active
                  ? 'bg-slate-50 border-slate-200 opacity-65'
                  : isCritical
                  ? 'bg-rose-50/50 border-rose-200'
                  : 'bg-amber-50/50 border-amber-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800">
                    {rule.rule_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-black border ${
                      isCritical
                        ? 'bg-rose-100 text-rose-900 border-rose-300'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                  >
                    {isCritical ? <ShieldAlert className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                    {rule.severity}
                  </span>
                  {rule.is_system_locked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold bg-slate-800 text-white">
                      <Lock className="w-3 h-3" /> Khóa chuẩn Hệ thống
                    </span>
                  )}
                </div>

                {!rule.is_system_locked && canManageRules ? (
                  <div className="flex items-center gap-1.5">
                    {rule.cooperative_id && (
                      <button
                        type="button"
                        onClick={() => openEditModal(rule)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title="Sửa quy tắc HTX"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Sửa</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={togglingId === rule.id}
                      onClick={() => handleToggle(rule)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                        rule.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {togglingId === rule.id ? '...' : rule.is_active ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Bắt buộc
                  </span>
                )}
              </div>

              <div className="text-xs font-bold text-slate-900">
                <span className="text-slate-500 font-normal">[{rule.match_type}]</span> {rule.left_key} ↔ {rule.right_key}
                {rule.window_days ? ` (Khoảng cách an toàn ≥ ${rule.window_days} ngày)` : ''}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-normal break-words">{rule.reason}</p>
              {rule.recommendation && (
                <p className="text-[11px] text-emerald-900 bg-white/80 px-2.5 py-1.5 rounded-lg border border-black/5">
                  <strong>Khuyến nghị:</strong> {rule.recommendation}
                </p>
              )}
            </div>
          );
        })}
      </div>
      )}
      </>
      )}

      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm text-xs">
          <form
            onSubmit={handleSaveRule}
            className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-slate-900">
                {editingRule
                  ? `Chỉnh Sửa Quy Tắc Tương Kỵ (${editingRule.rule_code})`
                  : 'Thêm Quy Tắc Tương Kỵ Riêng Cho HTX'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingRule(null);
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kiểu đối chiếu (*)</label>
                <select
                  value={matchType}
                  onChange={(e) => {
                    setMatchType(e.target.value as any);
                    setLeftKey('');
                    setRightKey('');
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
                >
                  <option value="TAG_PAIR">Cặp Nhóm đặc tính chuẩn (TAG_PAIR)</option>
                  <option value="TEMPORAL_WINDOW">Cách ly thời gian theo nhóm (TEMPORAL_WINDOW)</option>
                  <option value="FORMULATION_PAIR">Cặp Dạng thuốc (FORMULATION_PAIR)</option>
                  <option value="INGREDIENT_PAIR">Cặp Hoạt chất cụ thể (INGREDIENT_PAIR)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mức độ cảnh báo (*)</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
                >
                  <option value="CAUTION">CAUTION (Cảnh báo &amp; Yêu cầu Jar-Test)</option>
                  <option value="CRITICAL_CONFLICT">CRITICAL_CONFLICT (Xung đột nghiêm trọng)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Khóa vế trái (*)</label>
                {matchType === 'TAG_PAIR' || matchType === 'TEMPORAL_WINDOW' ? (
                  <select
                    required
                    value={leftKey}
                    onChange={(e) => setLeftKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold bg-white"
                  >
                    <option value="">-- Chọn thẻ chuẩn --</option>
                    {COMPATIBILITY_TAG_OPTIONS.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label} ({t.code})
                      </option>
                    ))}
                  </select>
                ) : matchType === 'FORMULATION_PAIR' ? (
                  <select
                    required
                    value={leftKey}
                    onChange={(e) => setLeftKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono bg-white"
                  >
                    <option value="">-- Chọn dạng thuốc --</option>
                    {FORMULATION_OPTIONS.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      list="agrochem-ingredient-key-list"
                      value={leftKey}
                      onChange={(e) => setLeftKey(e.target.value)}
                      placeholder="Chọn hoặc nhập tên hoạt chất..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono uppercase"
                    />
                    <datalist id="agrochem-ingredient-key-list">
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.canonical_name.toUpperCase()} />
                      ))}
                    </datalist>
                  </>
                )}
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Khóa vế phải (*)</label>
                {matchType === 'TAG_PAIR' || matchType === 'TEMPORAL_WINDOW' ? (
                  <select
                    required
                    value={rightKey}
                    onChange={(e) => setRightKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold bg-white"
                  >
                    <option value="">-- Chọn thẻ chuẩn --</option>
                    {COMPATIBILITY_TAG_OPTIONS.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label} ({t.code})
                      </option>
                    ))}
                  </select>
                ) : matchType === 'FORMULATION_PAIR' ? (
                  <select
                    required
                    value={rightKey}
                    onChange={(e) => setRightKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono bg-white"
                  >
                    <option value="">-- Chọn dạng thuốc --</option>
                    {FORMULATION_OPTIONS.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    list="agrochem-ingredient-key-list"
                    value={rightKey}
                    onChange={(e) => setRightKey(e.target.value)}
                    placeholder="Chọn hoặc nhập tên hoạt chất..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono uppercase"
                  />
                )}
              </div>
              {matchType === 'TEMPORAL_WINDOW' && (
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Khoảng cách ngày tối thiểu giữa 2 lần phun (*)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={windowDays}
                    onChange={(e) => setWindowDays(e.target.value)}
                    placeholder="VD: 14"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                </div>
              )}
              <div className="col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Lý do hóa lý / khuyến cáo kỹ thuật (*)</label>
                <textarea
                  rows={2}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Khuyến nghị thao tác thay thế</label>
                <input
                  type="text"
                  value={recommendation}
                  onChange={(e) => setRecommendation(e.target.value)}
                  placeholder="VD: Phun cách nhau tối thiểu 7 ngày để tránh cháy lá..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isCreating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Lưu quy tắc</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
