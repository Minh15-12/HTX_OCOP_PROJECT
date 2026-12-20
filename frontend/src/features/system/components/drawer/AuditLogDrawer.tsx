import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileDiff, ShieldCheck, GitBranch } from 'lucide-react';
import { auditApi, AuditLogItem } from '@/services/auditApi';
import { AuditLogDrawerHeader } from './AuditLogDrawerHeader';
import { AuditLogTabDiff } from './tabs/AuditLogTabDiff';
import { AuditLogTabSecurity } from './tabs/AuditLogTabSecurity';
import { AuditLogTabTimeline } from './tabs/AuditLogTabTimeline';

export type AuditLogDrawerTab = 'diff' | 'security' | 'timeline';

interface AuditLogDrawerProps {
  log: AuditLogItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectLog?: (log: AuditLogItem) => void;
  onTraceEntity?: (log: AuditLogItem) => void;
  onFilterByRequestId?: (requestId: string) => void;
}

export const AuditLogDrawer: React.FC<AuditLogDrawerProps> = ({
  log,
  isOpen,
  onClose,
  onSelectLog,
  onTraceEntity,
  onFilterByRequestId,
}) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AuditLogDrawerTab>('diff');
  const [activeEventId, setActiveEventId] = useState<string | null>(log?.id || null);

  useEffect(() => {
    setActiveEventId(log?.id || null);
    if (log) {
      setActiveTab('diff');
    }
  }, [log?.id]);

  // Fetch full detail (including chain_neighbors) from backend for the active event
  const detailQuery = useQuery({
    queryKey: ['auditLogDetail', activeEventId],
    queryFn: () => auditApi.getAuditLogDetail(activeEventId!),
    enabled: Boolean(isOpen && activeEventId),
    staleTime: 30_000,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !log) return null;

  const displayLog = detailQuery.data || log;

  const tabs: { id: AuditLogDrawerTab; label: string; icon: any }[] = [
    { id: 'diff', label: 'Biến động Before/After', icon: FileDiff },
    { id: 'security', label: 'Chuỗi SHA-256 & Phiên', icon: ShieldCheck },
    { id: 'timeline', label: 'Lịch sử đối tượng', icon: GitBranch },
  ];

  const handleNavigateDeepLink = (path: string) => {
    onClose();
    navigate(path);
  };

  const handleFilterRequest = (reqId: string) => {
    if (onFilterByRequestId) {
      onFilterByRequestId(reqId);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer slide-over */}
      <div className="fixed inset-y-0 right-0 flex max-w-full pl-6 sm:pl-10">
        <div className="w-screen max-w-2xl bg-white shadow-2xl flex flex-col border-l border-slate-200 animate-slide-left">
          {/* Header */}
          <AuditLogDrawerHeader
            log={displayLog}
            onClose={onClose}
            onTraceEntity={onTraceEntity}
            onNavigateDeepLink={handleNavigateDeepLink}
          />

          {/* Tab Navigation */}
          <div className="flex border-b border-slate-200 bg-slate-50/70 px-4 pt-1 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {activeTab === 'diff' && <AuditLogTabDiff log={displayLog} />}
            {activeTab === 'security' && (
              <AuditLogTabSecurity
                log={displayLog}
                onNavigateEventId={(nextId) => setActiveEventId(nextId)}
                onFilterByRequestId={onFilterByRequestId ? handleFilterRequest : undefined}
              />
            )}
            {activeTab === 'timeline' && (
              <AuditLogTabTimeline
                log={displayLog}
                onSelectLog={(item) => {
                  setActiveEventId(item.id);
                  if (onSelectLog) onSelectLog(item);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
