import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Lock,
  FileText,
  Printer,
  FileSpreadsheet,
  Download,
  Loader2,
  Hash,
} from 'lucide-react';
import { AuditSummaryData, HashChainVerificationResult } from '@/services/auditApi';
import { formatDateTime } from '@/utils/formatters';
import { getEntityTypeLabel, getModuleMeta } from '../../utils/auditDictionaries';

interface AuditIntegrityAndExtractTabProps {
  summary: AuditSummaryData | null;
  verifyResult: HashChainVerificationResult | null;
  isVerifying: boolean;
  verifyError: string | null;
  onRunVerify: () => void;
  onOpenExtractModal: () => void;
  onQuickExportExcel: () => void;
  isExportingExcel: boolean;
  filteredTotal: number;
}

export const AuditIntegrityAndExtractTab: React.FC<AuditIntegrityAndExtractTabProps> = ({
  summary,
  verifyResult,
  isVerifying,
  verifyError,
  onRunVerify,
  onOpenExtractModal,
  onQuickExportExcel,
  isExportingExcel,
  filteredTotal,
}) => {
  const moduleEntries = Object.entries(summary?.module_breakdown || {}).sort((a, b) => b[1] - a[1]);
  const totalEvents = summary?.total_events || 0;

  return (
    <div className="p-6 space-y-6">
      {/* Section 1: Cryptographic Chain Verification Panel */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 bg-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">
                Kiểm định Toàn vẹn Chuỗi Mật mã SHA-256 (Tamper-Evident Chaining)
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Hệ thống tính lại mã băm SHA-256 trên từng bản ghi theo chuẩn canonical JSON + con trỏ{' '}
                <code className="text-emerald-300">prev_hash</code> để phát hiện mọi hành vi sửa đổi hoặc xóa dữ liệu trực tiếp trong cơ sở dữ liệu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRunVerify}
            disabled={isVerifying}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
            {isVerifying ? 'Đang quét toàn bộ chuỗi...' : 'Chạy đối soát SHA-256 ngay'}
          </button>
        </div>

        <div className="p-5 space-y-4">
          {verifyError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{verifyError}</span>
            </div>
          )}

          {!verifyResult && !isVerifying && (
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Hash className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <div className="font-bold text-slate-900 text-sm">
                    Chưa chạy quét đối soát chuỗi trong phiên làm việc này
                  </div>
                  <p className="text-slate-600">
                    Hiện có <strong>{totalEvents.toLocaleString('vi-VN')}</strong> bản ghi trong phạm vi Hợp tác xã. Nhấn "Chạy đối soát SHA-256 ngay" để xác thực toàn bộ chuỗi từ khối Genesis tới khối mới nhất.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                {summary?.db_immutability_protected
                  ? 'PostgreSQL Trigger Bất biến: Đang bật'
                  : 'Cơ chế Append-Only SHA-256'}
              </div>
            </div>
          )}

          {verifyResult && (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border flex items-start gap-3 ${
                  verifyResult.is_valid
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-950'
                }`}
              >
                {verifyResult.is_valid ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-xs">
                  <div className="font-extrabold text-sm">
                    {verifyResult.is_valid
                      ? `Chuỗi kiểm toán liền mạch & toàn vẹn 100% (${verifyResult.total_blocks_checked} khối)`
                      : `CẢNH BÁO: Phát hiện ${verifyResult.anomaly_count} điểm đứt gãy / sai lệch (Độ toàn vẹn: ${verifyResult.integrity_score}%)`}
                  </div>
                  <p className="text-slate-700">
                    Thời điểm đối soát: <strong>{formatDateTime(verifyResult.verified_at)}</strong> • Thuật toán:{' '}
                    <span className="font-mono">{verifyResult.algorithm}</span> • Tiêu chuẩn:{' '}
                    <strong>{verifyResult.compliance_standard}</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[11px] font-semibold text-slate-500">Tổng khối kiểm tra</div>
                  <div className="text-xl font-black font-mono text-slate-900 mt-0.5">
                    {verifyResult.total_blocks_checked}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70">
                  <div className="text-[11px] font-semibold text-emerald-800">Khối liên tục hợp lệ</div>
                  <div className="text-xl font-black font-mono text-emerald-800 mt-0.5">
                    {verifyResult.verified_continuous_blocks}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/70">
                  <div className="text-[11px] font-semibold text-blue-800">Tỷ lệ toàn vẹn</div>
                  <div className="text-xl font-black font-mono text-blue-800 mt-0.5">
                    {verifyResult.integrity_score}%
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[11px] font-semibold text-slate-500">Điểm bất thường</div>
                  <div
                    className={`text-xl font-black font-mono mt-0.5 ${
                      verifyResult.anomaly_count > 0 ? 'text-rose-700' : 'text-slate-800'
                    }`}
                  >
                    {verifyResult.anomaly_count}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900 text-slate-200 space-y-1">
                <div className="text-[11px] text-slate-400 font-semibold">
                  Mã băm khối kiểm toán mới nhất (Latest Block Hash):
                </div>
                <div className="font-mono text-xs text-emerald-300 break-all select-all">
                  {verifyResult.latest_block_hash}
                </div>
              </div>

              {verifyResult.anomalies.length > 0 && (
                <div className="border border-rose-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-xs font-extrabold text-rose-900">
                    Danh sách chi tiết điểm bất thường phát hiện ({verifyResult.anomalies.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 font-bold">
                          <th className="py-2 px-3">Khối</th>
                          <th className="py-2 px-3">Loại sai lệch</th>
                          <th className="py-2 px-3">Sự kiện & Mô tả</th>
                          <th className="py-2 px-3">Hash Kỳ vọng vs Thực tế</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {verifyResult.anomalies.map((a, idx) => (
                          <tr key={`${a.event_id}-${idx}`}>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                              #{a.index}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[10.5px] font-bold">
                                {a.anomaly_type}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-800">
                                {a.action} • {getEntityTypeLabel(a.entity_type)}
                              </div>
                              <div className="text-slate-600 mt-0.5 break-words">{a.description}</div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[10.5px] space-y-1">
                              <div className="text-emerald-700 break-all">
                                Kỳ vọng: {a.expected}
                              </div>
                              <div className="text-rose-700 break-all">
                                Thực tế: {a.actual || '(rỗng)'}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Distribution by Module + Audit Extract Export (R-SYS-011) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Module coverage breakdown */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5">
          <h4 className="text-sm font-extrabold text-slate-900">
            Phân bổ Lưu vết Kiểm toán theo Phân hệ Nghiệp vụ
          </h4>
          {moduleEntries.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có dữ liệu phân bổ phân hệ.</p>
          ) : (
            <div className="space-y-2.5">
              {moduleEntries.map(([mod, count]) => {
                const pct = totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0;
                const meta = getModuleMeta(mod);
                return (
                  <div key={mod} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">{meta.label}</span>
                      <span className="font-mono text-slate-600">
                        {count.toLocaleString('vi-VN')} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.max(pct, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Multi-channel Audit Extract Card (R-SYS-011 / R-SYS-012 / R-SYS-013) */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Biên bản Trích lục Nhật ký Kiểm toán (Chuẩn A4)
                </h4>
                <p className="text-xs text-slate-500">
                  Phục vụ Ban Kiểm soát, thanh tra OCOP & kiểm toán độc lập trên mọi thiết bị
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Xuất toàn bộ <strong>{filteredTotal.toLocaleString('vi-VN')}</strong> bản ghi theo bộ lọc hiện tại (tối đa 500 dòng/biên bản) kèm tên Hợp tác xã, người thực hiện, biến động trạng thái, mã băm SHA-256 đầy đủ không bị cắt cụt và khung chữ ký xác nhận.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onOpenExtractModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
            >
              <Printer className="w-4 h-4" />
              Xem trước / In A4
            </button>
            <button
              type="button"
              onClick={onOpenExtractModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold cursor-pointer transition"
            >
              <Download className="w-4 h-4" />
              Tải Biên bản PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={onQuickExportExcel}
              disabled={isExportingExcel}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer transition disabled:opacity-50"
            >
              {isExportingExcel ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Xuất Excel (.xlsx)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
