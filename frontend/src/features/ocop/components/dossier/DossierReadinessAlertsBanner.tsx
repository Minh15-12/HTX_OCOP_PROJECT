import React from 'react';
import { AlertTriangle, CheckCircle2, Info, RefreshCw, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export interface ReadinessAlert {
  code: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  message: string;
  action_url?: string;
}

interface DossierReadinessAlertsBannerProps {
  alerts: ReadinessAlert[];
  submissionBlockers?: string[];
  isSnapshotStale?: boolean;
  onSyncSnapshots?: () => void;
  isSyncing?: boolean;
  onSwitchTab?: (tab: string) => void;
}

export const DossierReadinessAlertsBanner: React.FC<DossierReadinessAlertsBannerProps> = ({
  alerts,
  submissionBlockers = [],
  isSnapshotStale = false,
  onSyncSnapshots,
  isSyncing = false,
  onSwitchTab,
}) => {
  const navigate = useNavigate();

  if (alerts.length === 0 && submissionBlockers.length === 0 && !isSnapshotStale) {
    return (
      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-800">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span className="font-semibold">Hồ sơ đang đạt trạng thái chuẩn bị tốt, chưa ghi nhận cảnh báo rủi ro nào.</span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {isSnapshotStale && onSyncSnapshots && (
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-3 text-xs text-sky-900">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-sky-600 shrink-0" />
            <span className="font-semibold">
              Thông tin Chủ thể HTX hoặc Sản phẩm vừa thay đổi sau khi lập hồ sơ. Nên đồng bộ lại Snapshot.
            </span>
          </div>
          <button
            type="button"
            onClick={onSyncSnapshots}
            disabled={isSyncing}
            className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ Snapshot'}</span>
          </button>
        </div>
      )}

      {alerts.map((alert, idx) => {
        const isCritical = alert.severity === 'CRITICAL';
        const isWarning = alert.severity === 'WARNING';
        const wrapperClass = isCritical
          ? 'bg-rose-50 border-rose-200 text-rose-900'
          : isWarning
          ? 'bg-amber-50 border-amber-200 text-amber-900'
          : 'bg-slate-50 border-slate-200 text-slate-800';
        const Icon = isCritical ? ShieldAlert : isWarning ? AlertTriangle : Info;

        return (
          <div
            key={`${alert.code}-${idx}`}
            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${wrapperClass}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="font-semibold break-words">{alert.message}</span>
            </div>
            {alert.action_url && (
              <button
                type="button"
                onClick={() => {
                  if (alert.action_url?.includes('tab=evidences') && onSwitchTab) {
                    onSwitchTab('evidences');
                  } else if (alert.action_url?.includes('tab=self-eval') && onSwitchTab) {
                    onSwitchTab('self-eval');
                  } else {
                    navigate(alert.action_url!);
                  }
                }}
                className="px-2.5 py-1 bg-white/80 hover:bg-white border border-current/20 rounded-lg font-bold shrink-0 cursor-pointer"
              >
                Giải quyết ngay
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
