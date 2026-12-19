import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2, ListTree, Gauge, Lock } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { apiClient } from '@/services/apiClient';
import { ocopServiceFull } from '@/services/ocopService';
import { useToast } from '@/components/ui/ToastNotification';

const METRIC_KEY_OPTIONS = [
  'FARM_PLOT_OR_LAND_USE',
  'MEMBER_LIST_OR_LABOR_CONTRACT',
  'SUPPLY_CONTRACT',
  'ENVIRONMENTAL_COMMITMENT',
  'DISTRIBUTION_CHANNEL',
  'PACKAGING_AND_QR_LABEL',
  'PRODUCT_STORY',
  'TEST_RESULT_CERTIFICATE',
  'VIETGAP_CERTIFICATE',
  'PHI_LOG',
  'IP_TRADEMARK_CERTIFICATE',
  'ACCOUNTING_LEDGER',
];

interface Props {
  versionId: string;
  detail: any;
  canManage: boolean;
}

/**
 * Version Builder UI: cấu hình trực tiếp cây nhóm → tiêu chí → chỉ tiêu,
 * bậc thang điểm (scoring_rules) và điều kiện bắt buộc (mandatory_conditions)
 * cho phiên bản DRAFT; dữ liệu lưu thẳng xuống DB thay cho dữ liệu tĩnh.
 */
export const CriteriaVersionBuilderPanel: React.FC<Props> = ({ versionId, detail, canManage }) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['criteria-version-detail', versionId] });
    queryClient.invalidateQueries({ queryKey: ['criteria-versions'] });
  };

  const groups: any[] = detail?.groups || [];
  const criteriaFlat = useMemo(
    () =>
      groups.flatMap((g) =>
        (g.criteria || []).map((c: any) => ({ ...c, group_code: g.code, group_name: g.name }))
      ),
    [groups]
  );
  const indicatorsFlat = useMemo(
    () =>
      criteriaFlat.flatMap((c) =>
        (c.indicators || []).map((ind: any) => ({ ...ind, criterion_code: c.code, criterion_name: c.name }))
      ),
    [criteriaFlat]
  );

  // Forms state
  const [groupForm, setGroupForm] = useState({ code: '', name: '' });
  const [criterionForm, setCriterionForm] = useState({ group_id: '', code: '', name: '' });
  const [indicatorForm, setIndicatorForm] = useState({
    criterion_id: '',
    code: '',
    name: '',
    max_score: '5',
    mandatory: false,
    metric_key: '',
  });
  const [ruleForm, setRuleForm] = useState({ rule_code: '', rule_type: 'STEP_RATING', indicator_code: '', steps_text: '' });
  const [conditionForm, setConditionForm] = useState({ condition_code: '', name: '', indicator_code: '', min_score: '0' });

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

  const groupMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post(`/ocop/criteria-versions/${versionId}/groups`, groupForm);
    },
    onSuccess: () => {
      showToast('Đã thêm nhóm tiêu chí.', 'success');
      setGroupForm({ code: '', name: '' });
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Thêm nhóm thất bại', 'error'),
  });

  const criterionMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post(`/ocop/criteria-groups/${criterionForm.group_id}/criteria`, {
        code: criterionForm.code,
        name: criterionForm.name,
      });
    },
    onSuccess: () => {
      showToast('Đã thêm tiêu chí.', 'success');
      setCriterionForm({ group_id: '', code: '', name: '' });
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Thêm tiêu chí thất bại', 'error'),
  });

  const indicatorMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post(`/ocop/criteria/${indicatorForm.criterion_id}/indicators`, {
        code: indicatorForm.code,
        name: indicatorForm.name,
        max_score: Number(indicatorForm.max_score || 0),
        mandatory: indicatorForm.mandatory,
        metric_key: indicatorForm.metric_key || null,
        evidence_requirement: indicatorForm.metric_key ? { type: indicatorForm.metric_key } : null,
      });
    },
    onSuccess: () => {
      showToast('Đã thêm chỉ tiêu.', 'success');
      setIndicatorForm({ criterion_id: '', code: '', name: '', max_score: '5', mandatory: false, metric_key: '' });
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Thêm chỉ tiêu thất bại', 'error'),
  });

  const ruleMutation = useMutation({
    mutationFn: async () => {
      let steps: any[] = [];
      if (ruleForm.steps_text.trim()) {
        steps = JSON.parse(ruleForm.steps_text);
      }
      await ocopServiceFull.saveVersionScoringRule(versionId, {
        rule_code: ruleForm.rule_code,
        rule_type: ruleForm.rule_type,
        configuration: { indicator_code: ruleForm.indicator_code || undefined, steps },
      });
    },
    onSuccess: () => {
      showToast('Đã lưu quy tắc bậc điểm.', 'success');
      setRuleForm({ rule_code: '', rule_type: 'STEP_RATING', indicator_code: '', steps_text: '' });
      queryClient.invalidateQueries({ queryKey: ['version-rules', versionId] });
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu quy tắc thất bại (kiểm tra JSON steps)', 'error'),
  });

  const conditionMutation = useMutation({
    mutationFn: async () => {
      await ocopServiceFull.saveVersionMandatoryCondition(versionId, {
        condition_code: conditionForm.condition_code,
        name: conditionForm.name,
        configuration: {
          indicator_code: conditionForm.indicator_code || undefined,
          min_score: Number(conditionForm.min_score || 0),
        },
        blocking: true,
      });
    },
    onSuccess: () => {
      showToast('Đã lưu điều kiện bắt buộc.', 'success');
      setConditionForm({ condition_code: '', name: '', indicator_code: '', min_score: '0' });
      queryClient.invalidateQueries({ queryKey: ['version-conditions', versionId] });
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu điều kiện thất bại', 'error'),
  });

  if (!canManage || !versionId) return null;

  const criterionOptions = criteriaFlat.map((c) => ({ value: c.id, label: `${c.group_code} / ${c.code} — ${c.name}` }));
  const indicatorCodeOptions = indicatorsFlat.map((i) => ({ value: i.code, label: `${i.code} — ${i.name}` }));

  return (
    <Card className="p-5 mt-6 border-amber-200">
      <div className="flex items-center gap-2 mb-1">
        <ListTree className="w-4 h-4 text-amber-700" />
        <h3 className="text-sm font-black text-slate-900">Version Builder — Cấu hình trực tiếp bộ tiêu chí (DB)</h3>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        Chỉ áp dụng cho phiên bản <strong>DRAFT</strong>. Thêm/sửa nhóm, tiêu chí, chỉ tiêu, bậc thang điểm và điều kiện bắt buộc;
        dữ liệu được lưu vào cơ sở dữ liệu và dùng cho mọi hồ sơ gắn phiên bản này.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Nhóm */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <ListTree className="w-3.5 h-3.5" /> Nhóm tiêu chí (A / B / C)
          </h4>
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {groups.map((g) => (
              <div key={g.id} className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50">
                <strong>{g.code}</strong> — {g.name}
                <span className="text-slate-500 ml-1">({(g.criteria || []).length} tiêu chí)</span>
              </div>
            ))}
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <Input placeholder="Mã nhóm, ví dụ: GD" value={groupForm.code} onChange={(e) => setGroupForm({ ...groupForm, code: e.target.value })} />
            <Input placeholder="Tên nhóm" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} />
            <Button size="sm" variant="outline" disabled={groupMutation.isPending || !groupForm.code || !groupForm.name} onClick={() => groupMutation.mutate()}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Thêm nhóm
            </Button>
          </div>
        </div>

        {/* Tiêu chí + Chỉ tiêu */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-700">Tiêu chí &amp; Chỉ tiêu</h4>
          <Select
            label="Nhóm áp dụng"
            options={groups.map((g) => ({ value: g.id, label: `${g.code} — ${g.name}` }))}
            value={criterionForm.group_id}
            onChange={(e) => setCriterionForm({ ...criterionForm, group_id: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Mã tiêu chí" value={criterionForm.code} onChange={(e) => setCriterionForm({ ...criterionForm, code: e.target.value })} />
            <Input placeholder="Tên tiêu chí" value={criterionForm.name} onChange={(e) => setCriterionForm({ ...criterionForm, name: e.target.value })} />
          </div>
          <Button size="sm" variant="outline" disabled={criterionMutation.isPending || !criterionForm.group_id || !criterionForm.code} onClick={() => criterionMutation.mutate()}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Thêm tiêu chí
          </Button>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <Select
              label="Tiêu chí áp dụng"
              options={criterionOptions}
              value={indicatorForm.criterion_id}
              onChange={(e) => setIndicatorForm({ ...indicatorForm, criterion_id: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Mã chỉ tiêu" value={indicatorForm.code} onChange={(e) => setIndicatorForm({ ...indicatorForm, code: e.target.value })} />
              <Input placeholder="Tên chỉ tiêu" value={indicatorForm.name} onChange={(e) => setIndicatorForm({ ...indicatorForm, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Điểm tối đa"
                type="number"
                min={0}
                max={100}
                value={indicatorForm.max_score}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, max_score: e.target.value })}
              />
              <Select
                label="Metric key (chỉ số gợi ý điểm)"
                options={METRIC_KEY_OPTIONS.map((k) => ({ value: k, label: k }))}
                value={indicatorForm.metric_key}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, metric_key: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={indicatorForm.mandatory}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, mandatory: e.target.checked })}
              />
              Chỉ tiêu bắt buộc (*) — khống chế hạ sao khi không đạt ngưỡng
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={indicatorMutation.isPending || !indicatorForm.criterion_id || !indicatorForm.code || !indicatorForm.name}
              onClick={() => indicatorMutation.mutate()}
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Thêm chỉ tiêu
            </Button>
          </div>
        </div>

        {/* Rules + Conditions */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5" /> Bậc thang điểm (scoring_rules)
          </h4>
          <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
            {(rules as any[]).map((r) => (
              <div key={r.id} className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50">
                <strong>{r.rule_code}</strong> · {r.rule_type}
                <div className="text-[11px] text-slate-500">
                  {r.configuration?.indicator_code || 'Chung'} · {r.configuration?.steps?.length || 0} bậc
                </div>
              </div>
            ))}
          </div>
          <Input placeholder="Mã quy tắc, vd: RULE-TC-A.1.1" value={ruleForm.rule_code} onChange={(e) => setRuleForm({ ...ruleForm, rule_code: e.target.value })} />
          <Select
            label="Chỉ tiêu áp dụng"
            options={indicatorCodeOptions}
            value={ruleForm.indicator_code}
            onChange={(e) => setRuleForm({ ...ruleForm, indicator_code: e.target.value })}
          />
          <Textarea
            rows={2}
            placeholder='JSON bậc điểm: [{"score":10,"description":"..."}]'
            value={ruleForm.steps_text}
            onChange={(e) => setRuleForm({ ...ruleForm, steps_text: e.target.value })}
          />
          <Button size="sm" variant="outline" disabled={ruleMutation.isPending || !ruleForm.rule_code} onClick={() => ruleMutation.mutate()}>
            <Save className="w-3.5 h-3.5 mr-1" /> Lưu quy tắc bậc điểm
          </Button>

          <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 pt-2">
            <Lock className="w-3.5 h-3.5" /> Điều kiện bắt buộc (mandatory_conditions)
          </h4>
          <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
            {(conditions as any[]).map((c) => (
              <div key={c.id} className="text-xs rounded-lg border border-amber-200 px-2.5 py-1.5 bg-amber-50/60">
                <strong>{c.condition_code}</strong> — {c.name}
                <div className="text-[11px] text-amber-800">
                  {c.configuration?.indicator_code || '—'} · tối thiểu {c.configuration?.min_score ?? 0}đ
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Mã điều kiện" value={conditionForm.condition_code} onChange={(e) => setConditionForm({ ...conditionForm, condition_code: e.target.value })} />
            <Input placeholder="Tên điều kiện" value={conditionForm.name} onChange={(e) => setConditionForm({ ...conditionForm, name: e.target.value })} />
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
          <Button size="sm" variant="outline" disabled={conditionMutation.isPending || !conditionForm.condition_code || !conditionForm.name} onClick={() => conditionMutation.mutate()}>
            <Save className="w-3.5 h-3.5 mr-1" /> Lưu điều kiện bắt buộc
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default CriteriaVersionBuilderPanel;
