import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit3, ListTree, Plus, Save, Trash2, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ocopServiceFull } from '@/services/ocopService';
import { useToast } from '@/components/ui/ToastNotification';
import { CriteriaRulesAndThresholdsSection } from './CriteriaRulesAndThresholdsSection';
import { CriteriaEvidenceChecklistEditor } from './CriteriaEvidenceChecklistEditor';
import { CriteriaDocumentTemplatePanel } from './CriteriaDocumentTemplatePanel';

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
 * Version Builder UI (Full CRUD cho bản nháp DRAFT):
 * Thêm / Sửa / Xóa Nhóm tiêu chí, Tiêu chí, Chỉ tiêu, bậc thang điểm, điều kiện bắt buộc và ngưỡng phân sao.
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
        (c.indicators || []).map((ind: any) => ({
          ...ind,
          criterion_code: c.code,
          criterion_name: c.name,
        }))
      ),
    [criteriaFlat]
  );

  // Group state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState({ code: '', name: '' });

  // Criterion state
  const [editingCriterionId, setEditingCriterionId] = useState<string | null>(null);
  const [criterionForm, setCriterionForm] = useState({
    group_id: '',
    code: '',
    name: '',
    max_score: '10',
  });

  // Indicator state
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [indicatorForm, setIndicatorForm] = useState({
    criterion_id: '',
    code: '',
    name: '',
    max_score: '5',
    mandatory: false,
    metric_key: '',
  });

  const groupMutation = useMutation({
    mutationFn: async () => {
      if (editingGroupId) {
        await ocopServiceFull.updateCriteriaGroup(editingGroupId, groupForm);
      } else {
        await ocopServiceFull.createCriteriaGroup(versionId, groupForm);
      }
    },
    onSuccess: () => {
      showToast(editingGroupId ? 'Đã cập nhật nhóm tiêu chí.' : 'Đã thêm nhóm tiêu chí.', 'success');
      setEditingGroupId(null);
      setGroupForm({ code: '', name: '' });
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu nhóm tiêu chí thất bại', 'error'),
  });

  const deleteGroupMutation = useMutation({
    mutationFn: (id: string) => ocopServiceFull.deleteCriteriaGroup(id),
    onSuccess: () => {
      showToast('Đã xóa nhóm tiêu chí.', 'success');
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Xóa nhóm tiêu chí thất bại', 'error'),
  });

  const criterionMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: criterionForm.code,
        name: criterionForm.name,
        max_score: Number(criterionForm.max_score || 0),
      };
      if (editingCriterionId) {
        await ocopServiceFull.updateCriterion(editingCriterionId, payload);
      } else {
        await ocopServiceFull.createCriterion(criterionForm.group_id, payload);
      }
    },
    onSuccess: () => {
      showToast(editingCriterionId ? 'Đã cập nhật tiêu chí.' : 'Đã thêm tiêu chí.', 'success');
      setEditingCriterionId(null);
      setCriterionForm({ group_id: '', code: '', name: '', max_score: '10' });
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu tiêu chí thất bại', 'error'),
  });

  const deleteCriterionMutation = useMutation({
    mutationFn: (id: string) => ocopServiceFull.deleteCriterion(id),
    onSuccess: () => {
      showToast('Đã xóa tiêu chí.', 'success');
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Xóa tiêu chí thất bại', 'error'),
  });

  const indicatorMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...(editingIndicatorId ? {} : { code: indicatorForm.code }),
        name: indicatorForm.name,
        max_score: Number(indicatorForm.max_score || 0),
        mandatory: indicatorForm.mandatory,
        metric_key: indicatorForm.metric_key || null,
        evidence_requirement: indicatorForm.metric_key ? { type: indicatorForm.metric_key } : null,
      };
      if (editingIndicatorId) {
        await ocopServiceFull.updateIndicator(editingIndicatorId, payload);
      } else {
        await ocopServiceFull.createIndicator(indicatorForm.criterion_id, payload);
      }
    },
    onSuccess: () => {
      showToast(editingIndicatorId ? 'Đã cập nhật chỉ tiêu.' : 'Đã thêm chỉ tiêu.', 'success');
      setEditingIndicatorId(null);
      setIndicatorForm({
        criterion_id: '',
        code: '',
        name: '',
        max_score: '5',
        mandatory: false,
        metric_key: '',
      });
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu chỉ tiêu thất bại', 'error'),
  });

  const deleteIndicatorMutation = useMutation({
    mutationFn: (id: string) => ocopServiceFull.deleteIndicator(id),
    onSuccess: () => {
      showToast('Đã xóa chỉ tiêu.', 'success');
      invalidate();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Xóa chỉ tiêu thất bại', 'error'),
  });

  if (!canManage || !versionId) return null;

  const criterionOptions = criteriaFlat.map((c) => ({
    value: c.id,
    label: `${c.group_code} / ${c.code} — ${c.name}`,
  }));
  const indicatorCodeOptions = indicatorsFlat.map((i) => ({
    value: i.code,
    label: `${i.code} — ${i.name}`,
  }));

  return (
    <Card className="p-5 mt-6 border-amber-200">
      <div className="flex items-center gap-2 mb-1">
        <ListTree className="w-4 h-4 text-amber-700" />
        <h3 className="text-sm font-black text-slate-900">
          Version Builder — Biên tập toàn diện bản nháp bộ tiêu chí (DB)
        </h3>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        Chỉ áp dụng cho phiên bản <strong>DRAFT</strong>. Thêm, sửa, xóa nhóm, tiêu chí, chỉ tiêu, ngưỡng phân sao,
        bậc thang điểm và điều kiện bắt buộc trực tiếp vào cơ sở dữ liệu.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Cột 1: Nhóm tiêu chí & Tiêu chí */}
        <div className="space-y-4">
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <ListTree className="w-3.5 h-3.5" /> Nhóm tiêu chí ({groups.length})
            </h4>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <strong>{g.code}</strong> — {g.name}
                    <span className="text-slate-500 ml-1">({(g.criteria || []).length} tiêu chí)</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Sửa nhóm"
                      onClick={() => {
                        setEditingGroupId(g.id);
                        setGroupForm({ code: g.code || '', name: g.name || '' });
                      }}
                      className="p-1 rounded hover:bg-amber-100 text-amber-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Xóa nhóm"
                      disabled={deleteGroupMutation.isPending}
                      onClick={() => {
                        if (window.confirm(`Xóa nhóm [${g.code}] và toàn bộ tiêu chí/chỉ tiêu bên trong?`)) {
                          deleteGroupMutation.mutate(g.id);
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
            <div className="space-y-2 border-t border-slate-100 pt-2.5">
              <Input
                placeholder="Mã nhóm, ví dụ: GD"
                value={groupForm.code}
                onChange={(e) => setGroupForm({ ...groupForm, code: e.target.value })}
              />
              <Input
                placeholder="Tên nhóm"
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={groupMutation.isPending || !groupForm.code || !groupForm.name}
                  onClick={() => groupMutation.mutate()}
                >
                  {editingGroupId ? <Save className="w-3.5 h-3.5 mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
                  {editingGroupId ? 'Cập nhật nhóm' : 'Thêm nhóm'}
                </Button>
                {editingGroupId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingGroupId(null);
                      setGroupForm({ code: '', name: '' });
                    }}
                  >
                    <X className="w-3.5 h-3.5 mr-1" /> Hủy
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-slate-200">
            <h4 className="text-xs font-bold text-slate-700">Tiêu chí ({criteriaFlat.length})</h4>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {criteriaFlat.map((c) => (
                <div
                  key={c.id}
                  className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <strong>{c.code}</strong> — {c.name}{' '}
                    <span className="text-slate-500">({Number(c.max_score ?? 0)}đ)</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Sửa tiêu chí"
                      onClick={() => {
                        setEditingCriterionId(c.id);
                        setCriterionForm({
                          group_id: c.criteria_group_id || '',
                          code: c.code || '',
                          name: c.name || '',
                          max_score: String(c.max_score ?? 0),
                        });
                      }}
                      className="p-1 rounded hover:bg-amber-100 text-amber-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Xóa tiêu chí"
                      disabled={deleteCriterionMutation.isPending}
                      onClick={() => {
                        if (window.confirm(`Xóa tiêu chí [${c.code}] và các chỉ tiêu con?`)) {
                          deleteCriterionMutation.mutate(c.id);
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
            {!editingCriterionId && (
              <Select
                label="Nhóm áp dụng"
                options={groups.map((g) => ({ value: g.id, label: `${g.code} — ${g.name}` }))}
                value={criterionForm.group_id}
                onChange={(e) => setCriterionForm({ ...criterionForm, group_id: e.target.value })}
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="Mã tiêu chí"
                value={criterionForm.code}
                onChange={(e) => setCriterionForm({ ...criterionForm, code: e.target.value })}
              />
              <Input
                type="number"
                min={0}
                max={100}
                step={0.5}
                placeholder="Điểm tối đa"
                value={criterionForm.max_score}
                onChange={(e) => setCriterionForm({ ...criterionForm, max_score: e.target.value })}
              />
            </div>
            <Input
              placeholder="Tên tiêu chí"
              value={criterionForm.name}
              onChange={(e) => setCriterionForm({ ...criterionForm, name: e.target.value })}
            />
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={
                  criterionMutation.isPending ||
                  (!editingCriterionId && !criterionForm.group_id) ||
                  !criterionForm.code ||
                  !criterionForm.name
                }
                onClick={() => criterionMutation.mutate()}
              >
                {editingCriterionId ? <Save className="w-3.5 h-3.5 mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
                {editingCriterionId ? 'Cập nhật tiêu chí' : 'Thêm tiêu chí'}
              </Button>
              {editingCriterionId && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingCriterionId(null);
                    setCriterionForm({ group_id: '', code: '', name: '', max_score: '10' });
                  }}
                >
                  <X className="w-3.5 h-3.5 mr-1" /> Hủy
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Cột 2: Chỉ tiêu (Indicators) */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-700">Chỉ tiêu chi tiết ({indicatorsFlat.length})</h4>
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {indicatorsFlat.map((ind) => (
              <div
                key={ind.id}
                className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <strong>{ind.code}</strong>
                  {ind.mandatory && <span className="text-rose-600 font-bold ml-1">(*)</span>} — {ind.name}
                  <div className="text-[11px] text-slate-500">
                    {Number(ind.max_score ?? 0)}đ{ind.metric_key ? ` · ${ind.metric_key}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Sửa chỉ tiêu"
                    onClick={() => {
                      setEditingIndicatorId(ind.id);
                      setIndicatorForm({
                        criterion_id: ind.criterion_id || '',
                        code: ind.code || '',
                        name: ind.name || '',
                        max_score: String(ind.max_score ?? 0),
                        mandatory: Boolean(ind.mandatory),
                        metric_key: ind.metric_key || ind.evidence_requirement?.type || '',
                      });
                    }}
                    className="p-1 rounded hover:bg-amber-100 text-amber-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Xóa chỉ tiêu"
                    disabled={deleteIndicatorMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Xóa chỉ tiêu [${ind.code}]?`)) {
                        deleteIndicatorMutation.mutate(ind.id);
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

          <div className="border-t border-slate-100 pt-3 space-y-2">
            {!editingIndicatorId && (
              <Select
                label="Tiêu chí áp dụng"
                options={criterionOptions}
                value={indicatorForm.criterion_id}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, criterion_id: e.target.value })}
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="Mã chỉ tiêu"
                disabled={Boolean(editingIndicatorId)}
                value={indicatorForm.code}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, code: e.target.value })}
              />
              <Input
                placeholder="Tên chỉ tiêu"
                value={indicatorForm.name}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Điểm tối đa"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={indicatorForm.max_score}
                onChange={(e) => setIndicatorForm({ ...indicatorForm, max_score: e.target.value })}
              />
              <Select
                label="Metric key (gợi ý điểm)"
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
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={
                  indicatorMutation.isPending ||
                  (!editingIndicatorId && !indicatorForm.criterion_id) ||
                  !indicatorForm.code ||
                  !indicatorForm.name
                }
                onClick={() => indicatorMutation.mutate()}
              >
                {editingIndicatorId ? <Save className="w-3.5 h-3.5 mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
                {editingIndicatorId ? 'Cập nhật chỉ tiêu' : 'Thêm chỉ tiêu'}
              </Button>
              {editingIndicatorId && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingIndicatorId(null);
                    setIndicatorForm({
                      criterion_id: '',
                      code: '',
                      name: '',
                      max_score: '5',
                      mandatory: false,
                      metric_key: '',
                    });
                  }}
                >
                  <X className="w-3.5 h-3.5 mr-1" /> Hủy
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Cột 3: Ngưỡng sao + Scoring Rules + Mandatory Conditions */}
        <CriteriaRulesAndThresholdsSection
          versionId={versionId}
          starThresholds={detail?.star_thresholds}
          indicatorCodeOptions={indicatorCodeOptions}
          onVersionMutated={invalidate}
        />
      </div>

      {/* Danh mục minh chứng động của phiên bản (evidence_checklist_schema) */}
      <CriteriaEvidenceChecklistEditor
        versionId={versionId}
        initialSchema={detail?.evidence_checklist_schema}
        onVersionMutated={invalidate}
      />

      {/* Động cơ Biểu mẫu Kết xuất Có Phiên bản (DOCX Template Engine) */}
      <CriteriaDocumentTemplatePanel versionId={versionId} />
    </Card>
  );
};

export default CriteriaVersionBuilderPanel;
