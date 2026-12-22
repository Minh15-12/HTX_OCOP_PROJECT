import { useMutation, useQueryClient } from '@tanstack/react-query';
import { rejectFarmingLog, verifyFarmingLog } from '@/services/farmingLogApi';
import { useToast } from '@/components/ui/ToastNotification';
import { useAuthStore } from '@/stores/authStore';
import type { FarmingLog } from '@/types/agriculture';

interface VerifyVariables {
  log: FarmingLog;
  notes?: string;
  dismissedChecks?: string[];
}

interface RejectVariables {
  log: FarmingLog;
  rejectionReason: string;
}

export function useIcsTriageMutations(onAfterAction?: (actedLogId: string) => void) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { user } = useAuthStore();

  const patchCachedLogs = (logId: string, updater: (log: FarmingLog) => FarmingLog) => {
    const previous = queryClient.getQueriesData<FarmingLog[]>({ queryKey: ['farming-logs'] });
    for (const [key, list] of previous) {
      if (!Array.isArray(list)) continue;
      queryClient.setQueryData<FarmingLog[]>(
        key,
        list.map((item) => (item.id === logId ? updater(item) : item))
      );
    }
    return previous;
  };

  const restoreCachedLogs = (snapshots: Array<[readonly unknown[], FarmingLog[] | undefined]>) => {
    for (const [key, list] of snapshots) {
      queryClient.setQueryData(key, list);
    }
  };

  const backgroundRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['farmingLogsPendingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['pendingFarmingLogsDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['season-reconciliations'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['ics-policy'] });
  };

  const verifyMutation = useMutation({
    mutationFn: ({ log, notes, dismissedChecks }: VerifyVariables) =>
      verifyFarmingLog(log.id, {
        is_compliant: true,
        notes: notes?.trim() || 'Thẩm định hợp chuẩn VietGAP TCVN 11892-1:2017',
        dismissed_checks: dismissedChecks && dismissedChecks.length > 0 ? dismissedChecks : undefined,
      }),
    onMutate: async ({ log, notes, dismissedChecks }) => {
      await queryClient.cancelQueries({ queryKey: ['farming-logs'] });
      const nowIso = new Date().toISOString();
      const snapshots = patchCachedLogs(log.id, (item) => ({
        ...item,
        status: 'VERIFIED',
        verified_by: user?.id,
        verifier_name: user?.full_name || 'Kỹ sư ICS',
        verified_at: nowIso,
        rejection_reason: undefined,
        ics_review_metadata:
          dismissedChecks && dismissedChecks.length > 0
            ? {
                ...(item.ics_review_metadata || {}),
                dismissed_checks: dismissedChecks,
                review_notes: notes || null,
                reviewed_at: nowIso,
              }
            : item.ics_review_metadata,
      }));
      // Advance immediately (<16ms) before network finishes
      onAfterAction?.(log.id);
      return { snapshots, log };
    },
    onSuccess: (updated, { log }) => {
      patchCachedLogs(log.id, (item) => ({ ...item, ...updated }));
      showToast(`Đã thẩm định hợp chuẩn phiếu ${log.plot_code || log.log_code || ''}`, 'success');
      backgroundRefresh();
    },
    onError: (err: any, _vars, context) => {
      if (context?.snapshots) {
        restoreCachedLogs(context.snapshots);
      }
      const msg = err?.response?.data?.message || err?.message || 'Không thể phê chuẩn phiếu nhật ký.';
      showToast(msg, 'error');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ log, rejectionReason }: RejectVariables) =>
      rejectFarmingLog(log.id, { rejection_reason: rejectionReason.trim() }),
    onMutate: async ({ log, rejectionReason }) => {
      await queryClient.cancelQueries({ queryKey: ['farming-logs'] });
      const nowIso = new Date().toISOString();
      const snapshots = patchCachedLogs(log.id, (item) => ({
        ...item,
        status: 'REJECTED',
        verified_by: user?.id,
        verifier_name: user?.full_name || 'Kỹ sư ICS',
        verified_at: nowIso,
        rejection_reason: rejectionReason.trim(),
      }));
      onAfterAction?.(log.id);
      return { snapshots, log };
    },
    onSuccess: (updated, { log }) => {
      patchCachedLogs(log.id, (item) => ({ ...item, ...updated }));
      showToast(`Đã từ chối phiếu ${log.plot_code || ''} và gửi thông báo về máy xã viên.`, 'success');
      backgroundRefresh();
    },
    onError: (err: any, _vars, context) => {
      if (context?.snapshots) {
        restoreCachedLogs(context.snapshots);
      }
      const msg = err?.response?.data?.message || err?.message || 'Không thể từ chối phiếu nhật ký.';
      showToast(msg, 'error');
    },
  });

  return {
    verifyLogOptimistic: verifyMutation.mutateAsync,
    rejectLogOptimistic: rejectMutation.mutateAsync,
    isMutating: verifyMutation.isPending || rejectMutation.isPending,
  };
}
