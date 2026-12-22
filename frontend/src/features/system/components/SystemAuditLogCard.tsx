import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, ExternalLink, Loader2, AlertTriangle, ShieldAlert } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { auditApi, AuditLogItem } from '@/services/auditApi';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { formatDateTime } from '@/utils/formatters';
import {
  formatShortHash,
  getActionLabel,
  getEntityTypeLabel,
  SEVERITY_META,
} from '../utils/auditDictionaries';
import { AuditLogDrawer } from './drawer/AuditLogDrawer';

export const SystemAuditLogCard: React.FC = () => {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['systemAuditLogsCard', currentPage, pageSize, severityFilter],
    queryFn: () =>
      auditApi.getAuditLogsPage({
        page: currentPage,
        per_page: pageSize,
        severity: severityFilter !== 'ALL' ? severityFilter : undefined,
      }),
  });

  const logs = data?.items ?? [];
  const totalItems = data?.pagination?.total ?? 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Nhật ký Kiểm toán Hệ thống (SHA-256)
            </h3>
            <p className="text-xs text-slate-500">
              Theo dõi biến động dữ liệu bất biến, cảnh báo an ninh và thao tác trọng yếu
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate('/audit')}
          className="cursor-pointer"
        >
          <span>Mở Trung tâm Kiểm toán</span>
          <ExternalLink className="w-3.5 h-3.5 ml-1" />
        </Button>
      </div>

      <div className="p-4 border-b border-slate-100 flex flex-wrap items-end justify-between gap-3">
        <div className="w-64">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Mức độ sự kiện
          </label>
          <select
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-8 px-2.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="ALL">Tất cả mức độ</option>
            <option value="SECURITY">Cảnh báo An ninh & RBAC</option>
            <option value="CRITICAL">Thao tác Trọng yếu</option>
            <option value="WARNING">Biến động / Điều chỉnh</option>
            <option value="INFO">Nghiệp vụ chuẩn</option>
          </select>
        </div>
        <div className="text-xs text-slate-500 pb-1 font-medium">
          Tổng cộng <strong>{totalItems.toLocaleString('vi-VN')}</strong> bản ghi kiểm toán
        </div>
      </div>

      {error ? (
        <div className="p-6 text-center text-xs text-rose-700 bg-rose-50/50 space-y-2">
          <AlertTriangle className="w-5 h-5 mx-auto text-rose-600" />
          <p>Không thể tải nhật ký kiểm toán từ máy chủ.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1 rounded-lg bg-rose-700 text-white font-bold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-4">Thời gian</th>
                <th className="py-2.5 px-4">Mức độ</th>
                <th className="py-2.5 px-4">Người thực hiện</th>
                <th className="py-2.5 px-4">Hành động</th>
                <th className="py-2.5 px-4">Đối tượng</th>
                <th className="py-2.5 px-4">Mã băm SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-emerald-600" />
                    <span>Đang tải nhật ký kiểm toán từ máy chủ...</span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Chưa ghi nhận sự kiện kiểm toán nào phù hợp.
                  </td>
                </tr>
              ) : (
                logs.map((log: AuditLogItem) => {
                  const sevMeta = SEVERITY_META[log.severity] || SEVERITY_META.INFO;
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-600 text-[11px] whitespace-nowrap">
                        {formatDateTime(log.rawCreatedAt || log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${sevMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${sevMeta.dotClass}`} />
                          {sevMeta.shortLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800">
                        <div>{log.userName}</div>
                        {log.actorUsername && (
                          <div className="font-mono text-[10px] text-slate-400">
                            @{log.actorUsername}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-800">
                          {getActionLabel(log.action, log.entityType)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">{log.action}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 font-medium">
                        {getEntityTypeLabel(log.entityType)}
                        {log.entityId && (
                          <span className="font-mono text-slate-400 text-[10.5px] ml-1">
                            #{log.entityId.slice(0, 8)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[10.5px] text-slate-600">
                        {log.hashSha256 ? (
                          <span title={log.hashSha256}>{formatShortHash(log.hashSha256)}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                            <ShieldAlert className="w-3 h-3" /> Thiếu hash
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {totalItems > 0 && (
        <div className="p-3 border-t border-slate-100 bg-white">
          <Pagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[5, 10, 20]}
          />
        </div>
      )}

      <AuditLogDrawer
        log={selectedLog}
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        onSelectLog={setSelectedLog}
      />
    </div>
  );
};
