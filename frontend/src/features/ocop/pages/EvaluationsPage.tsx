import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, Award, Calculator } from 'lucide-react';
import { PageHeader } from '@/layouts/PageHeader';
import { Button } from '@/components/ui/Button';
import { apiClient } from '@/services/apiClient';
import { ocopServiceFull } from '@/services/ocopService';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/components/ui/ToastNotification';
import { EvaluationSessionsTab, EvaluationSession } from '../components/evaluations/EvaluationSessionsTab';
import { IndependentScoringTab, ScoringRowIndicator } from '../components/evaluations/IndependentScoringTab';
import { EvaluationConsolidationTab } from '../components/evaluations/EvaluationConsolidationTab';
import { CreateEvaluationSessionModal } from '../components/CreateEvaluationSessionModal';
import { AssignEvaluatorsModal } from '../components/AssignEvaluatorsModal';

interface ScoringState {
  scores: Record<string, number>;
  comments: Record<string, string>;
}

const flattenIndicators = (rawApp: any): ScoringRowIndicator[] => {
  const groups = rawApp?.criteria_version?.groups || rawApp?.criteriaVersion?.groups || [];
  const rows: ScoringRowIndicator[] = [];
  (Array.isArray(groups) ? groups : []).forEach((group: any) => {
    (group.criteria || []).forEach((criterion: any) => {
      (criterion.indicators || []).forEach((ind: any) => {
        rows.push({
          id: ind.id,
          code: ind.code,
          name: ind.name,
          max_score: Number(ind.max_score ?? 0),
          mandatory: Boolean(ind.mandatory),
        });
      });
    });
  });
  return rows;
};

export const EvaluationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'SESSIONS' | 'INDEPENDENT_SCORING' | 'CONSOLIDATION'>('SESSIONS');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedApplicationId, setSelectedApplicationId] = useState<string>('');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [sessionForAssign, setSessionForAssign] = useState<EvaluationSession | null>(null);

  const [scoring, setScoring] = useState<ScoringState>({ scores: {}, comments: {} });
  const [assignmentId, setAssignmentId] = useState<string>('');
  const [isScoreSheetLocked, setIsScoreSheetLocked] = useState(false);

  // Danh sách phiên đánh giá
  const { data: sessionsData, isLoading: isLoadingSessions } = useQuery({
    queryKey: ['ocop-evaluation-sessions'],
    queryFn: () => ocopServiceFull.getEvaluationSessions(),
  });

  const sessionsList: any[] = useMemo(() => {
    const list = Array.isArray(sessionsData?.data) ? sessionsData.data : Array.isArray(sessionsData) ? sessionsData : [];
    return list;
  }, [sessionsData]);

  React.useEffect(() => {
    if (sessionsList.length > 0 && !selectedSessionId) {
      const first = sessionsList[0];
      setSelectedSessionId(first.id);
      if (first.application_id) setSelectedApplicationId(first.application_id);
    }
  }, [sessionsList, selectedSessionId]);

  // Phân công giám khảo của phiên
  const { data: assignmentsData } = useQuery({
    queryKey: ['ocop-assignments', selectedSessionId],
    queryFn: () => ocopServiceFull.getSessionAssignments(selectedSessionId),
    enabled: !!selectedSessionId,
  });

  const assignments: any[] = useMemo(() => {
    const data: any = assignmentsData;
    return Array.isArray(data) ? data : data?.data || [];
  }, [assignmentsData]);

  const currentAssignment = useMemo(() => {
    if (!assignments.length) return null;
    if (user?.id) {
      const own = assignments.find((a) => a.evaluator_id === user.id || a.evaluator?.id === user.id);
      if (own) return own;
    }
    return assignments.find((a) => a.role === 'REVIEWER') || assignments[0];
  }, [assignments, user?.id]);

  React.useEffect(() => {
    setAssignmentId(currentAssignment?.id || '');
    const locked = Boolean(
      currentAssignment &&
        (currentAssignment.status === 'LOCKED' ||
          currentAssignment.scores?.some((s: any) => Boolean(s.locked_at)))
    );
    setIsScoreSheetLocked(locked);
  }, [currentAssignment]);

  // Hồ sơ + cây chỉ tiêu của phiên
  const { data: rawApplication, isLoading: isLoadingApplication } = useQuery({
    queryKey: ['ocop-evaluation-application', selectedApplicationId],
    queryFn: async () => {
      if (!selectedApplicationId) return null;
      const res: any = await apiClient.get(`/ocop/applications/${selectedApplicationId}`);
      return res.data?.data || res.data || res;
    },
    enabled: !!selectedApplicationId,
  });

  const indicators: ScoringRowIndicator[] = useMemo(() => flattenIndicators(rawApplication), [rawApplication]);
  const maxTotalScore = useMemo(() => indicators.reduce((sum, i) => sum + (i.max_score || 0), 0), [indicators]);

  // Minh chứng của hồ sơ (để đếm theo chỉ tiêu)
  const { data: evidences = [] } = useQuery({
    queryKey: ['ocop-evaluation-evidences', selectedApplicationId],
    queryFn: () => ocopServiceFull.getEvidences(selectedApplicationId),
    enabled: !!selectedApplicationId,
  });

  const evidenceCountByCode = useMemo(() => {
    const map: Record<string, number> = {};
    evidences.forEach((ev: any) => {
      const code = ev.criterionCode || ev.rawModel?.criterion_code;
      if (code) map[code] = (map[code] || 0) + 1;
    });
    return map;
  }, [evidences]);

  const indicatorsWithEvidence = useMemo(
    () =>
      indicators.map((ind) => ({
        ...ind,
        evidenceCount: evidenceCountByCode[ind.code] || 0,
      })),
    [indicators, evidenceCountByCode]
  );

  // Điểm đã có của giám khảo hiện tại
  React.useEffect(() => {
    const scores: Record<string, number> = {};
    const comments: Record<string, string> = {};
    const source = currentAssignment?.scores || [];
    (source || []).forEach((s: any) => {
      scores[s.indicator_id] = Number(s.score ?? 0);
      if (s.comment) comments[s.indicator_id] = s.comment;
    });
    setScoring({ scores, comments });
  }, [currentAssignment]);

  const totalEvaluatorScore = useMemo(
    () =>
      Object.values(scoring.scores).reduce(
        (sum, s) => sum + (Number.isFinite(Number(s)) ? Number(s) : 0),
        0
      ),
    [scoring.scores]
  );

  const { data: consolidationData } = useQuery({
    queryKey: ['ocop-consolidation', selectedSessionId, selectedApplicationId],
    queryFn: () => ocopServiceFull.getConsolidation(selectedSessionId, selectedApplicationId || undefined),
    enabled: !!selectedSessionId,
  });

  // Mutations
  const createSessionMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await apiClient.post('/ocop/evaluation-sessions', payload);
      return res.data || res;
    },
    onSuccess: (data: any) => {
      showToast(`Đã khởi tạo phiên đánh giá [${data.session_code || 'Mới'}] thành công!`, 'success');
      setIsCreateModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['ocop-evaluation-sessions'] });
    },
    onError: (err: any) => showToast(err.message || 'Khởi tạo phiên đánh giá thất bại', 'error'),
  });

  const assignEvaluatorsMutation = useMutation({
    mutationFn: async ({
      sessionId,
      selectedEvaluatorIds,
    }: {
      sessionId: string;
      selectedEvaluatorIds: string[];
    }) => {
      const evaluators: { evaluator_id: string; role: 'CHAIRMAN' | 'SECRETARY' | 'REVIEWER' | 'MEMBER' }[] =
        selectedEvaluatorIds.map((id, idx) => ({
          evaluator_id: id,
          role: idx === 0 ? 'CHAIRMAN' : idx === 1 ? 'SECRETARY' : 'REVIEWER',
        }));
      return ocopServiceFull.assignEvaluators(sessionId, evaluators);
    },
    onSuccess: () => {
      showToast('Đã phân công ban giám khảo cho Hội đồng OCOP thành công!', 'success');
      setIsAssignModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['ocop-assignments', selectedSessionId] });
      queryClient.invalidateQueries({ queryKey: ['ocop-evaluation-sessions'] });
    },
    onError: (err: any) => showToast(err.message || 'Phân công giám khảo thất bại', 'error'),
  });

  const saveDraftMutation = useMutation({
    mutationFn: async () => {
      const payload = Object.entries(scoring.scores)
        .filter(([, value]) => Number.isFinite(value))
        .map(([indicator_id, score]) => ({
          indicator_id,
          score,
          comment: scoring.comments[indicator_id] || undefined,
        }));
      if (payload.length === 0) throw new Error('Chưa có điểm để lưu nháp');
      return ocopServiceFull.saveEvaluatorScores(selectedSessionId, payload);
    },
    onSuccess: () => {
      showToast('Đã lưu nháp phiếu chấm điểm.', 'success');
      queryClient.invalidateQueries({ queryKey: ['ocop-assignments', selectedSessionId] });
    },
    onError: (err: any) => showToast(err.message || 'Lưu nháp phiếu chấm thất bại.', 'error'),
  });

  const lockScoreSheetMutation = useMutation({
    mutationFn: async () => {
      if (!assignmentId) throw new Error('Không tìm thấy phiếu phân công của giám khảo');
      const payload = Object.entries(scoring.scores)
        .filter(([, value]) => Number.isFinite(value))
        .map(([indicator_id, score]) => ({
          indicator_id,
          score,
          comment: scoring.comments[indicator_id] || undefined,
        }));
      await ocopServiceFull.saveEvaluatorScores(selectedSessionId, payload);
      return ocopServiceFull.lockEvaluatorScore(assignmentId);
    },
    onSuccess: () => {
      showToast('Đã khóa phiếu chấm điểm thành công! Kết quả không thể chỉnh sửa.', 'success');
      setIsScoreSheetLocked(true);
      queryClient.invalidateQueries({ queryKey: ['ocop-assignments', selectedSessionId] });
      queryClient.invalidateQueries({ queryKey: ['ocop-consolidation'] });
    },
    onError: (err: any) => showToast(err.message || 'Khóa phiếu chấm điểm thất bại.', 'error'),
  });

  const consolidateMutation = useMutation({
    mutationFn: async () => ocopServiceFull.consolidateSession(selectedSessionId, selectedApplicationId || undefined),
    onSuccess: () => {
      showToast('Tính tổng hợp điểm trung bình & khống chế sao thành công!', 'success');
      queryClient.invalidateQueries({ queryKey: ['ocop-consolidation'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-evaluation-sessions'] });
    },
    onError: (err: any) => showToast(err.message || 'Tổng hợp điểm thất bại.', 'error'),
  });

  const openEvidence = async (indicatorOrEvidenceId: string) => {
    try {
      if (indicatorOrEvidenceId.startsWith('__INDICATOR__')) {
        const code = indicators.find((i) => i.id === indicatorOrEvidenceId.replace('__INDICATOR__', ''))?.code;
        const match = evidences.find((ev: any) => (ev.criterionCode || ev.rawModel?.criterion_code) === code);
        if (!match) {
          showToast('Chưa có minh chứng đính kèm cho chỉ tiêu này.', 'error');
          return;
        }
        const url = await ocopServiceFull.getEvidenceDownloadUrl(match.id);
        if (url) window.open(url, '_blank');
        return;
      }
      const url = await ocopServiceFull.getEvidenceDownloadUrl(indicatorOrEvidenceId);
      if (url) window.open(url, '_blank');
    } catch {
      showToast('Không mở được tệp minh chứng.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hội Đồng Đánh Giá & Phân Hạng OCOP"
        subtitle="Giao diện dành cho Giám khảo chấm điểm độc lập & Chủ tịch/Thư ký Hội đồng tổng hợp điểm khống chế sao."
        action={
          <div className="flex space-x-2">
            <Button variant={activeTab === 'SESSIONS' ? 'primary' : 'outline'} onClick={() => setActiveTab('SESSIONS')}>
              <Users className="w-4 h-4 mr-2" />
              Phiên Đánh Giá
            </Button>
            <Button variant={activeTab === 'INDEPENDENT_SCORING' ? 'primary' : 'outline'} onClick={() => setActiveTab('INDEPENDENT_SCORING')}>
              <Award className="w-4 h-4 mr-2" />
              Chấm Điểm Độc Lập
            </Button>
            <Button variant={activeTab === 'CONSOLIDATION' ? 'primary' : 'outline'} onClick={() => setActiveTab('CONSOLIDATION')}>
              <Calculator className="w-4 h-4 mr-2" />
              Tổng Hợp & Hạ Sao
            </Button>
          </div>
        }
      />

      {activeTab === 'SESSIONS' && (
        <EvaluationSessionsTab
          sessionsData={sessionsData}
          isLoadingSessions={isLoadingSessions}
          onSelectScoring={(sessionId) => {
            const session = sessionsList.find((s) => s.id === sessionId);
            setSelectedSessionId(sessionId);
            if (session?.application_id) setSelectedApplicationId(session.application_id);
            setActiveTab('INDEPENDENT_SCORING');
          }}
          onSelectConsolidation={(sessionId) => {
            const session = sessionsList.find((s) => s.id === sessionId);
            setSelectedSessionId(sessionId);
            if (session?.application_id) setSelectedApplicationId(session.application_id);
            setActiveTab('CONSOLIDATION');
          }}
          onCreateSession={() => setIsCreateModalOpen(true)}
          onAssignEvaluators={(session) => {
            setSessionForAssign(session);
            setIsAssignModalOpen(true);
          }}
        />
      )}

      {activeTab === 'INDEPENDENT_SCORING' && (
        <IndependentScoringTab
          loading={isLoadingApplication || isLoadingSessions}
          locked={isScoreSheetLocked}
          sessionCode={currentAssignment?.evaluation_session_id || selectedSessionId}
          productName={rawApplication?.product_name || rawApplication?.product?.product_name}
          evaluatorName={currentAssignment?.evaluator?.name}
          indicators={indicatorsWithEvidence}
          scores={scoring.scores}
          comments={scoring.comments}
          onChangeScore={(indicatorId, value) =>
            setScoring((prev) => {
              const nextScores = { ...prev.scores };
              if (value === undefined || !Number.isFinite(value)) {
                delete nextScores[indicatorId];
              } else {
                nextScores[indicatorId] = value;
              }
              return { ...prev, scores: nextScores };
            })
          }
          onChangeComment={(indicatorId, comment) =>
            setScoring((prev) => ({ ...prev, comments: { ...prev.comments, [indicatorId]: comment } }))
          }
          onSaveDraft={() => saveDraftMutation.mutate()}
          onLock={() => lockScoreSheetMutation.mutate()}
          savingDraft={saveDraftMutation.isPending}
          locking={lockScoreSheetMutation.isPending}
          totalScore={totalEvaluatorScore}
          maxTotalScore={maxTotalScore}
          onOpenEvidence={openEvidence}
        />
      )}

      {activeTab === 'CONSOLIDATION' && (
        <EvaluationConsolidationTab
          consolidationData={consolidationData}
          isConsolidatePending={consolidateMutation.isPending}
          onConsolidate={() => consolidateMutation.mutate()}
        />
      )}

      <CreateEvaluationSessionModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={(data) => createSessionMutation.mutate(data)}
        isSubmitting={createSessionMutation.isPending}
      />

      <AssignEvaluatorsModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        sessionId={sessionForAssign?.id || ''}
        sessionName={sessionForAssign?.session_name || 'Phiên Đánh Giá Hội Đồng'}
        onSubmit={(data) => assignEvaluatorsMutation.mutate(data)}
      />
    </div>
  );
};

export default EvaluationsPage;
