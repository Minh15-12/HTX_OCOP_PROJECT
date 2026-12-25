import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Gauge, Lock, Plus, Save, Sliders, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { ocopServiceFull } from '@/services/ocopService';
import { useToast } from '@/components/ui/ToastNotification';

interface Props {
  versionId: string;
  starThresholds?: Record<string, number> | null;
  indicatorCodeOptions: Array<{ value: string; label: string }>;
  onVersionMutated: () => void;
}

export const CriteriaRulesAndThresholdsSection: React.FC<Props> = ({
  versionId,
  starThresholds,
  indicatorCodeOptions,
  onVersionMutated,
}) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const buildInitialThresholds = (src?: Record<string, number> | null): Record<string, string> => {
    if (src && typeof src === 'object' && Object.keys(src).length > 0) {
      const next: Record<string, string> = {};
      Object.keys(src)
        .filter((k) => /^\d+$/.test(k) && Number(k) >= 1 && Number(k) <= 10)
        .sort((a, b) => Number(a) - Number(b))
        .forEach((k) => {
          next[k] = String(src[k]);
        });
      if (Object.keys(next).length > 0) {
        return next;
      }
    }
    return { '2': '30', '3': '50', '4': '70', '5': '90' };
  };

  // Dynamic Star thresholds state (hỗ trợ 1–3 sao, 1–5 sao, 1–6..10 sao)
  const [thresholds, setThresholds] = useState<Record<string, string>>(() =>
    buildInitialThresholds(starThresholds)
  );
  const [newStarLevel, setNewStarLevel] = useState('');

  useEffect(() => {
    setThresholds(buildInitialThresholds(starThresholds));
  }, [starThresholds, versionId]);

  // Scoring rule form
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleForm, setRuleForm] = useState({
    rule_code: '',
    rule_type: 'STEP_RATING',
    indicator_code: '',
    steps_text: '',
  });

  // Mandatory condition form
  const [editingCondId, setEditingCondId] = useState<string | null>(null);
  const [conditionForm, setConditionForm] = useState({
    condition_code: '',
    name: '',
    indicator_code: '',
    min_score: '0',
  });

  const { data: rules = [] } = useQuery({
    queryKey: ['version-rules', versionId],
    queryFn: () => ocopServiceFull.getVersionScoringRules(versionId),
    enabled: !!versionId,
  });

  const { data: conditions = [] } = useQuery({
    queryKey: ['version-conditions', versionId],
    queryFn: () => ocopServiceFull.getVersionMandatoryConditions(versionId),
    enabled: !!versionId,
  });

  const saveThresholdsMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, number> = {};
      Object.entries(thresholds)
        .sort(([a], [b]) => Number(a) - Number(b))
        .forEach(([k, v]) => {
          const num = Number(v);
          if (/^\d+$/.test(k) && Number(k) >= 1 && Number(k) <= 10 && Number.isFinite(num) && num >= 0) {
            payload[k] = num;
          }
        });
      await ocopServiceFull.updateCriteriaVersion(versionId, {
        star_thresholds: payload,
      });
    },
    onSuccess: () => {
      showToast('Đã lưu ngưỡng điểm phân sao của phiên bản.', 'success');
      onVersionMutated();
    },
    onError: (e: any) =>
      showToast(e?.response?.data?.message || 'Lưu ngưỡng phân sao thất bại', 'error'),
  });

  const ruleMutation = useMutation({
    mutationFn: async () => {
      let steps: any[] = [];
      if (ruleForm.steps_text.trim()) {
        steps = JSON.parse(ruleForm.steps_text);
      }
      await ocopServiceFull.saveVersionScoringRule(
        versionId,
        {
          ...(editingRuleId ? {} : { rule_code: ruleForm.rule_code }),
          rule_type: ruleForm.rule_type,
          configuration: { indicator_code: ruleForm.indicator_code || undefined, steps },
        },
        editingRuleId || undefined
      );
    },
    onSuccess: () => {
      showToast(editingRuleId ? 'Đã cập nhật quy tắc bậc điểm.' : 'Đã thêm quy tắc bậc điểm.', 'success');
      setEditingRuleId(null);
      setRuleForm({ rule_code: '', rule_type: 'STEP_RATING', indicator_code: '', steps_text: '' });
      queryClient.invalidateQueries({ queryKey: ['version-rules', versionId] });
      onVersionMutated();
    },
    onError: (e: any) =>
      showToast(e?.response?.data?.message || 'Lưu quy tắc thất bại (kiểm tra cú pháp JSON steps)', 'error'),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (ruleId: string) => ocopServiceFull.deleteVersionScoringRule(ruleId),
    onSuccess: () => {
      showToast('Đã xóa quy tắc chấm điểm.', 'success');
      queryClient.invalidateQueries({ queryKey: ['version-rules', versionId] });
      onVersionMutated();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Xóa quy tắc thất bại', 'error'),
  });

  const conditionMutation = useMutation({
    mutationFn: async () => {
      await ocopServiceFull.saveVersionMandatoryCondition(
        versionId,
        {
          ...(editingCondId ? {} : { condition_code: conditionForm.condition_code }),
          name: conditionForm.name,
          configuration: {
            indicator_code: conditionForm.indicator_code || undefined,
            required_indicator: conditionForm.indicator_code || undefined,
            min_score: Number(conditionForm.min_score || 0),
          },
          blocking: true,
        },
        editingCondId || undefined
      );
    },
    onSuccess: () => {
      showToast(
        editingCondId ? 'Đã cập nhật điều kiện bắt buộc.' : 'Đã thêm điều kiện bắt buộc.',
        'success'
      );
      setEditingCondId(null);
      setConditionForm({ condition_code: '', name: '', indicator_code: '', min_score: '0' });
      queryClient.invalidateQueries({ queryKey: ['version-conditions', versionId] });
      onVersionMutated();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu điều kiện thất bại', 'error'),
  });

  const deleteConditionMutation = useMutation({
    mutationFn: (condId: string) => ocopServiceFull.deleteVersionMandatoryCondition(condId),
    onSuccess: () => {
      showToast('Đã xóa điều kiện bắt buộc.', 'success');
      queryClient.invalidateQueries({ queryKey: ['version-conditions', versionId] });
      onVersionMutated();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Xóa điều kiện thất bại', 'error'),
  });

  return (
    <div className="space-y-4">
      {/* Star Thresholds (Dynamic 1..10 stars) */}
      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-emerald-700" /> Ngưỡng điểm phân sao động (1–10 sao)
          </h4>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={10}
              placeholder="Bậc sao (vd: 6)"
              value={newStarLevel}
              onChange={(e) => setNewStarLevel(e.target.value)}
              className="w-28 px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
            />
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => {
                const lvl = Math.trunc(Number(newStarLevel));
                if (!Number.isInteger(lvl) || lvl < 1 || lvl > 10) {
                  showToast('Vui lòng nhập bậc sao nguyên từ 1 đến 10.', 'error');
                  return;
                }
                const key = String(lvl);
                if (key in thresholds) {
                  showToast(`Bậc ${lvl} sao đã tồn tại trong thang hiện tại.`, 'error');
                  return;
                }
                setThresholds((prev) => ({ ...prev, [key]: String(Math.min(100, lvl * 15)) }));
                setNewStarLevel('');
              }}
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Thêm bậc
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {Object.keys(thresholds)
            .sort((a, b) => Number(a) - Number(b))
            .map((star) => (
              <div key={star} className="relative">
                <Input
                  label={`${star} sao`}
                  type="number"
                  min={0}
                  max={1000}
                  value={thresholds[star]}
                  onChange={(e) => setThresholds((prev) => ({ ...prev, [star]: e.target.value }))}
                />
                {Object.keys(thresholds).length > 1 && (
                  <button
                    type="button"
                    title={`Bỏ bậc ${star} sao`}
                    onClick={() =>
                      setThresholds((prev) => {
                        const copy = { ...prev };
                        delete copy[star];
                        return copy;
                      })
                    }
                    className="absolute top-0 right-0 p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={saveThresholdsMutation.isPending || Object.keys(thresholds).length === 0}
          onClick={() => saveThresholdsMutation.mutate()}
        >
          <Save className="w-3.5 h-3.5 mr-1" /> Lưu ngưỡng sao
        </Button>
      </div>

      {/* Scoring Rules */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Gauge className="w-3.5 h-3.5" /> Bậc thang điểm (scoring_rules)
        </h4>
        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
          {(rules as any[]).map((r) => (
            <div
              key={r.id}
              className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <strong className="break-words">{r.rule_code}</strong> · {r.rule_type}
                <div className="text-[11px] text-slate-500">
                  {r.configuration?.indicator_code || 'Chung'} · {r.configuration?.steps?.length || 0} bậc
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Sửa quy tắc"
                  onClick={() => {
                    setEditingRuleId(r.id);
                    setRuleForm({
                      rule_code: r.rule_code || '',
                      rule_type: r.rule_type || 'STEP_RATING',
                      indicator_code: r.configuration?.indicator_code || '',
                      steps_text: r.configuration?.steps ? JSON.stringify(r.configuration.steps) : '',
                    });
                  }}
                  className="p-1 rounded hover:bg-amber-100 text-amber-700 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Xóa quy tắc"
                  disabled={deleteRuleMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Xóa quy tắc [${r.rule_code}]?`)) {
                      deleteRuleMutation.mutate(r.id);
                    }
                  }}
                  className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <Input
          placeholder="Mã quy tắc, vd: RULE-TC-A.1.1"
          disabled={Boolean(editingRuleId)}
          value={ruleForm.rule_code}
          onChange={(e) => setRuleForm({ ...ruleForm, rule_code: e.target.value })}
        />
        <Select
          label="Chỉ tiêu áp dụng"
          options={indicatorCodeOptions}
          value={ruleForm.indicator_code}
          onChange={(e) => setRuleForm({ ...ruleForm, indicator_code: e.target.value })}
        />
        <Textarea
          rows={2}
          placeholder='JSON bậc điểm: [{"score":10,"label":"Đạt chuẩn"}]'
          value={ruleForm.steps_text}
          onChange={(e) => setRuleForm({ ...ruleForm, steps_text: e.target.value })}
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={ruleMutation.isPending || !ruleForm.rule_code}
            onClick={() => ruleMutation.mutate()}
          >
            <Save className="w-3.5 h-3.5 mr-1" />
            {editingRuleId ? 'Cập nhật quy tắc' : 'Thêm quy tắc bậc điểm'}
          </Button>
          {editingRuleId && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditingRuleId(null);
                setRuleForm({ rule_code: '', rule_type: 'STEP_RATING', indicator_code: '', steps_text: '' });
              }}
            >
              <X className="w-3.5 h-3.5 mr-1" /> Hủy
            </Button>
          )}
        </div>
      </div>

      {/* Mandatory Conditions */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" /> Điều kiện bắt buộc (mandatory_conditions)
        </h4>
        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
          {(conditions as any[]).map((c) => (
            <div
              key={c.id}
              className="text-xs rounded-lg border border-amber-200 px-2.5 py-1.5 bg-amber-50/60 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <strong className="break-words">{c.condition_code}</strong> — {c.name}
                <div className="text-[11px] text-amber-800">
                  {c.configuration?.indicator_code || c.configuration?.required_indicator || '—'} · tối thiểu{' '}
                  {c.configuration?.min_score ?? c.configuration?.min_score_3_star ?? 0}đ
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Sửa điều kiện"
                  onClick={() => {
                    setEditingCondId(c.id);
                    setConditionForm({
                      condition_code: c.condition_code || '',
                      name: c.name || '',
                      indicator_code:
                        c.configuration?.indicator_code || c.configuration?.required_indicator || '',
                      min_score: String(
                        c.configuration?.min_score ?? c.configuration?.min_score_3_star ?? 0
                      ),
                    });
                  }}
                  className="p-1 rounded hover:bg-amber-200/70 text-amber-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Xóa điều kiện"
                  disabled={deleteConditionMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Xóa điều kiện [${c.condition_code}]?`)) {
                      deleteConditionMutation.mutate(c.id);
                    }
                  }}
                  className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input
            placeholder="Mã điều kiện"
            disabled={Boolean(editingCondId)}
            value={conditionForm.condition_code}
            onChange={(e) => setConditionForm({ ...conditionForm, condition_code: e.target.value })}
          />
          <Input
            placeholder="Tên điều kiện"
            value={conditionForm.name}
            onChange={(e) => setConditionForm({ ...conditionForm, name: e.target.value })}
          />
        </div>
        <Select
          label="Chỉ tiêu kiểm tra"
          options={indicatorCodeOptions}
          value={conditionForm.indicator_code}
          onChange={(e) => setConditionForm({ ...conditionForm, indicator_code: e.target.value })}
        />
        <Input
          label="Điểm tối thiểu (min_score)"
          type="number"
          min={0}
          step={0.5}
          value={conditionForm.min_score}
          onChange={(e) => setConditionForm({ ...conditionForm, min_score: e.target.value })}
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={conditionMutation.isPending || !conditionForm.condition_code || !conditionForm.name}
            onClick={() => conditionMutation.mutate()}
          >
            <Save className="w-3.5 h-3.5 mr-1" />
            {editingCondId ? 'Cập nhật điều kiện' : 'Thêm điều kiện bắt buộc'}
          </Button>
          {editingCondId && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditingCondId(null);
                setConditionForm({ condition_code: '', name: '', indicator_code: '', min_score: '0' });
              }}
            >
              <X className="w-3.5 h-3.5 mr-1" /> Hủy
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
