import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  GitBranch,
  FileBadge2,
  Users,
  Layers,
  Search,
  ExternalLink,
  Loader2,
  AlertTriangle,
  ArrowRight,
  Clock,
  Eye,
} from 'lucide-react';
import { auditApi, AuditLogItem } from '@/services/auditApi';
import { ocopServiceFull } from '@/services/ocopService';
import { getMembersFromApi } from '@/services/memberService';
import { formatCurrency, formatDate, formatDateTime } from '@/utils/formatters';
import {
  extractStateTransitionSummary,
  formatShortHash,
  getActionLabel,
  getEntityDeepLink,
  getEntityTypeLabel,
  SEVERITY_META,
} from '../../utils/auditDictionaries';

export type TracerMode = 'ocop' | 'member' | 'entity';

export interface EntityTraceTarget {
  mode: TracerMode;
  entityType?: string;
  entityId?: string;
}

interface AuditEntityTracerTabProps {
  initialTarget: EntityTraceTarget | null;
  availableEntityTypes: string[];
  onSelectLog: (log: AuditLogItem) => void;
}

export const AuditEntityTracerTab: React.FC<AuditEntityTracerTabProps> = ({
  initialTarget,
  availableEntityTypes,
  onSelectLog,
}) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<TracerMode>(initialTarget?.mode || 'ocop');
  const [selectedOcopId, setSelectedOcopId] = useState<string>(
    initialTarget?.mode === 'ocop' ? initialTarget.entityId || '' : ''
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    initialTarget?.mode === 'member' ? initialTarget.entityId || '' : ''
  );
  const [customEntityType, setCustomEntityType] = useState<string>(
    initialTarget?.entityType || availableEntityTypes[0] || 'CashTransaction'
  );
  const [customEntityId, setCustomEntityId] = useState<string>(
    initialTarget?.mode === 'entity' ? initialTarget.entityId || '' : ''
  );
  const [submittedEntity, setSubmittedEntity] = useState<{ type: string; id: string } | null>(
    initialTarget?.mode === 'entity' && initialTarget.entityType && initialTarget.entityId
      ? { type: initialTarget.entityType, id: initialTarget.entityId }
      : null
  );

  useEffect(() => {
    if (!initialTarget) return;
    setMode(initialTarget.mode);
    if (initialTarget.mode === 'ocop' && initialTarget.entityId) {
      setSelectedOcopId(initialTarget.entityId);
    } else if (initialTarget.mode === 'member' && initialTarget.entityId) {
      setSelectedMemberId(initialTarget.entityId);
    } else if (initialTarget.mode === 'entity' && initialTarget.entityType && initialTarget.entityId) {
      setCustomEntityType(initialTarget.entityType);
      setCustomEntityId(initialTarget.entityId);
      setSubmittedEntity({ type: initialTarget.entityType, id: initialTarget.entityId });
    }
  }, [initialTarget]);

  const dossiersQuery = useQuery({
    queryKey: ['auditTracerDossiers'],
    queryFn: () => ocopServiceFull.getDossiersList(),
    enabled: mode === 'ocop',
    staleTime: 60_000,
  });

  const membersQuery = useQuery({
    queryKey: ['auditTracerMembers'],
    queryFn: () => getMembersFromApi({ per_page: 200 }),
    enabled: mode === 'member',
    staleTime: 60_000,
  });

  const ocopTraceQuery = useQuery({
    queryKey: ['auditTraceOcop', selectedOcopId],
    queryFn: () => auditApi.traceOcopApplicationDetail(selectedOcopId),
    enabled: mode === 'ocop' && Boolean(selectedOcopId),
  });

  const memberTraceQuery = useQuery({
    queryKey: ['auditTraceMember', selectedMemberId],
    queryFn: () => auditApi.traceMemberDetail(selectedMemberId),
    enabled: mode === 'member' && Boolean(selectedMemberId),
  });

  const entityTraceQuery = useQuery({
    queryKey: ['auditTraceEntity', submittedEntity?.type, submittedEntity?.id],
    queryFn: () => auditApi.traceEntity(submittedEntity!.type, submittedEntity!.id),
    enabled: mode === 'entity' && Boolean(submittedEntity?.type && submittedEntity?.id),
  });

  const activeTimeline: AuditLogItem[] =
    mode === 'ocop'
      ? ocopTraceQuery.data?.audit_timeline || []
      : mode === 'member'
        ? memberTraceQuery.data?.audit_timeline || []
        : entityTraceQuery.data?.audit_timeline || [];

  const activeLoading =
    mode === 'ocop'
      ? ocopTraceQuery.isLoading
      : mode === 'member'
        ? memberTraceQuery.isLoading
        : entityTraceQuery.isLoading;

  const activeError =
    mode === 'ocop'
      ? ocopTraceQuery.error
      : mode === 'member'
        ? memberTraceQuery.error
        : entityTraceQuery.error;

  const hasSelection =
    (mode === 'ocop' && Boolean(selectedOcopId)) ||
    (mode === 'member' && Boolean(selectedMemberId)) ||
    (mode === 'entity' && Boolean(submittedEntity?.id));

  const handleEntityTraceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customEntityType.trim() || !customEntityId.trim()) return;
    setSubmittedEntity({ type: customEntityType.trim(), id: customEntityId.trim() });
  };

  return (
    <div className="p-6 space-y-6">
      {/* Mode selector + Picker */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-emerald-600" />
              Truy vết Chuỗi Vòng đời Đối tượng (End-to-End Forensic Trace)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Dựng lại toàn bộ lịch sử tạo lập, chỉnh sửa, phê duyệt và liên kết minh chứng theo đúng trình tự thời gian.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setMode('ocop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'ocop'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileBadge2 className="w-3.5 h-3.5" />
              Hồ sơ OCOP
            </button>
            <button
              type="button"
              onClick={() => setMode('member')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'member'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Xã viên & Vốn góp
            </button>
            <button
              type="button"
              onClick={() => setMode('entity')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'entity'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Đối tượng bất kỳ
            </button>
          </div>
        </div>

        {/* Picker Bar */}
        {mode === 'ocop' && (
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <select
              aria-label="Chọn hồ sơ OCOP để truy vết"
              value={selectedOcopId}
              onChange={(e) => setSelectedOcopId(e.target.value)}
              className="flex-1 h-10 px-3 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="">
                {dossiersQuery.isLoading
                  ? 'Đang tải danh sách hồ sơ OCOP...'
                  : '— Chọn một Hồ sơ đăng ký OCOP để truy vết vòng đời —'}
              </option>
              {(dossiersQuery.data || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.application_number || d.code || d.id.slice(0, 8)} — {d.product_name || d.product?.product_name || 'Sản phẩm OCOP'} ({d.status})
                </option>
              ))}
            </select>
            {selectedOcopId && (
              <button
                type="button"
                onClick={() => navigate(`/ocop/dossiers/${selectedOcopId}`)}
                className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Mở hồ sơ gốc
              </button>
            )}
          </div>
        )}

        {mode === 'member' && (
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <select
              aria-label="Chọn xã viên để truy vết"
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="flex-1 h-10 px-3 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="">
                {membersQuery.isLoading
                  ? 'Đang tải danh sách xã viên...'
                  : '— Chọn một Xã viên để truy vết lịch sử & vốn góp —'}
              </option>
              {(membersQuery.data || []).map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.member_code} — {m.full_name} ({m.status})
                </option>
              ))}
            </select>
            {selectedMemberId && (
              <button
                type="button"
                onClick={() => navigate('/members')}
                className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Mở danh sách xã viên
              </button>
            )}
          </div>
        )}

        {mode === 'entity' && (
          <form onSubmit={handleEntityTraceSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <select
              aria-label="Loại đối tượng"
              value={customEntityType}
              onChange={(e) => setCustomEntityType(e.target.value)}
              className="md:col-span-4 h-10 px-3 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800"
            >
              {(availableEntityTypes.length > 0
                ? availableEntityTypes
                : ['CashTransaction', 'FarmingLog', 'Harvest', 'Lot', 'StockReceipt', 'StockIssue', 'OcopApplication', 'Member']
              ).map((et) => (
                <option key={et} value={et}>
                  {getEntityTypeLabel(et)} ({et})
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="Mã định danh UUID của đối tượng"
              value={customEntityId}
              onChange={(e) => setCustomEntityId(e.target.value)}
              placeholder="Nhập UUID đối tượng (entity_id) cần truy vết..."
              className="md:col-span-6 h-10 px-3 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800"
            />
            <button
              type="submit"
              className="md:col-span-2 h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Truy vết
            </button>
          </form>
        )}
      </div>

      {/* Entity Context Card */}
      {mode === 'ocop' && ocopTraceQuery.data?.application && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Hồ sơ OCOP</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 break-words">
              {ocopTraceQuery.data.application.application_number || ocopTraceQuery.data.application.id.slice(0, 8)}
            </div>
            <div className="text-xs text-slate-600 mt-0.5 break-words">
              {ocopTraceQuery.data.application.product?.name || '—'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Trạng thái hiện tại</div>
            <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
              {ocopTraceQuery.data.application.status}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {ocopTraceQuery.data.application.self_assessments_count} tiêu chí tự đánh giá
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Minh chứng số gắn kèm</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">
              {ocopTraceQuery.data.evidences.length} bộ minh chứng
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Bao gồm toàn bộ phiên bản & liên kết
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Chuỗi dấu vết ghi nhận</div>
            <div className="text-sm font-extrabold text-indigo-700 mt-0.5">
              {activeTimeline.length} sự kiện kiểm toán
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {ocopTraceQuery.data.final_decision
                ? `QĐ: ${ocopTraceQuery.data.final_decision.decision_number || 'Đã ban hành'}`
                : 'Chưa có quyết định cuối'}
            </div>
          </div>
        </div>
      )}

      {mode === 'member' && memberTraceQuery.data?.member && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Xã viên</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 break-words">
              {memberTraceQuery.data.member.full_name || '—'}
            </div>
            <div className="text-xs font-mono text-slate-500 mt-0.5">
              {memberTraceQuery.data.member.member_code}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Trạng thái FSM</div>
            <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
              {memberTraceQuery.data.member.status}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Gia nhập: {formatDate(memberTraceQuery.data.member.admission_date)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Vốn góp cam kết</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">
              {formatCurrency(memberTraceQuery.data.member.committed_capital)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Theo Luật HTX 2023</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[11px] font-semibold text-slate-500">Số sự kiện truy vết</div>
            <div className="text-sm font-extrabold text-indigo-700 mt-0.5">
              {activeTimeline.length} mốc sự kiện
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Hồ sơ & biến động vốn góp</div>
          </div>
        </div>
      )}

      {/* Timeline Content */}
      {!hasSelection ? (
        <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60">
          <GitBranch className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
          <p className="text-sm font-bold text-slate-700">
            Chọn một đối tượng ở trên để dựng dòng thời gian kiểm toán
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Bạn cũng có thể nhấn nút biểu tượng nhánh cây trên bất kỳ dòng nhật ký nào ở Tab "Sổ cái Kiểm toán" để truy vết tức thì.
          </p>
        </div>
      ) : activeLoading ? (
        <div className="py-12 text-center text-slate-500 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
          Đang tổng hợp dòng thời gian kiểm toán từ máy chủ...
        </div>
      ) : activeError ? (
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <div className="font-bold">Không thể truy vết đối tượng</div>
            <div className="mt-0.5">
              {(activeError as any)?.response?.data?.message ||
                (activeError as any)?.message ||
                'Đối tượng không tồn tại hoặc không thuộc Hợp tác xã hiện tại.'}
            </div>
          </div>
        </div>
      ) : activeTimeline.length === 0 ? (
        <div className="py-10 text-center rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
          Chưa ghi nhận bản ghi kiểm toán nào cho đối tượng này.
        </div>
      ) : (
        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {activeTimeline.map((item, idx) => {
            const sevMeta = SEVERITY_META[item.severity] || SEVERITY_META.INFO;
            const transition = extractStateTransitionSummary(item.beforePayload, item.afterPayload);
            const deepLink = getEntityDeepLink(item.entityType, item.entityId);

            return (
              <div
                key={item.id || idx}
                className="relative rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-300 transition shadow-2xs"
              >
                <span
                  className={`absolute -left-[22px] top-5 w-3.5 h-3.5 rounded-full border-2 border-white ring-2 ring-slate-200 ${sevMeta.dotClass}`}
                />
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${sevMeta.badgeClass}`}
                      >
                        {sevMeta.shortLabel}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {getActionLabel(item.action, item.entityType)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">({item.action})</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {formatDateTime(item.rawCreatedAt || item.createdAt)}
                      </span>
                      <span>
                        Người thực hiện: <strong className="text-slate-900">{item.userName}</strong>
                        {item.actorUsername ? ` (@${item.actorUsername})` : ''}
                      </span>
                      <span>
                        Thực thể: <strong>{getEntityTypeLabel(item.entityType)}</strong>
                      </span>
                    </div>

                    {transition && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono">
                        {transition.from && (
                          <>
                            <span className="text-rose-700 line-through">{transition.from}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          </>
                        )}
                        {transition.to && (
                          <span className="text-emerald-700 font-bold">{transition.to}</span>
                        )}
                        {transition.detail && (
                          <span className="text-slate-700 font-semibold">{transition.detail}</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.hashSha256 && (
                      <span
                        className="font-mono text-[10.5px] text-slate-500 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200"
                        title={item.hashSha256}
                      >
                        SHA: {formatShortHash(item.hashSha256)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectLog(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Soi Diff
                    </button>
                    {deepLink && (
                      <button
                        type="button"
                        onClick={() => navigate(deepLink)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Mở màn hình nghiệp vụ liên quan"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
