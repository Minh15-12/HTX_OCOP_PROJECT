import React, { useState, useRef } from 'react';
import {
  Scale,
  AlertTriangle,
  Lock,
  Save,
  FileCheck,
  RefreshCw,
  Printer,
  FileDown,
  FileSpreadsheet,
  Eye,
  X,
} from 'lucide-react';
import type { SeasonMaterialReconciliation } from '@/types/agriculture';
import type { CropSeason } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface SeasonReconciliationTabProps {
  season?: CropSeason;
  reconciliations: SeasonMaterialReconciliation[];
  onSaveReconciliation: (items: any[]) => Promise<void>;
  onRefreshReconciliation?: () => Promise<void>;
  onFreezeLogbook: () => Promise<void>;
  isSaving?: boolean;
  isRefreshing?: boolean;
  isFreezing?: boolean;
}

export const SeasonReconciliationTab: React.FC<SeasonReconciliationTabProps> = ({
  season,
  reconciliations,
  onSaveReconciliation,
  onRefreshReconciliation,
  onFreezeLogbook,
  isSaving = false,
  isRefreshing = false,
  isFreezing = false,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const isFrozen = season?.logbook_status === 'FROZEN_ARCHIVED';
  const [items, setItems] = useState<SeasonMaterialReconciliation[]>(reconciliations);
  const [showFreezeModal, setShowFreezeModal] = useState(false);
  const [evidenceTarget, setEvidenceTarget] = useState<SeasonMaterialReconciliation | null>(null);
  const [evidenceData, setEvidenceData] = useState<any | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setItems(reconciliations);
  }, [reconciliations]);

  const handleItemChange = (index: number, field: keyof SeasonMaterialReconciliation, value: any) => {
    if (isFrozen) return;
    const updated = [...items];
    const current = { ...updated[index], [field]: value };

    const opening = Number(current.opening_balance) || 0;
    const received = Number(current.received_from_coop) || 0;
    const used = Number(current.used_in_logbook) || 0;
    const actual = Number(current.actual_closing_balance) || 0;
    const calculated = opening + received - used;

    current.calculated_balance = calculated;
    current.variance = Number((actual - calculated).toFixed(4));
    updated[index] = current;
    setItems(updated);
  };

  const handleOpenEvidence = async (item: SeasonMaterialReconciliation) => {
    if (!season?.id) return;
    setEvidenceTarget(item);
    setEvidenceData(null);
    setLoadingEvidence(true);
    try {
      const res = await inventoryApi.getMaterialReconciliationEvidence(season.id, item.material_id);
      const found = Array.isArray(res?.items) ? res.items[0] : null;
      setEvidenceData(found);
    } catch {
      setEvidenceData(null);
    } finally {
      setLoadingEvidence(false);
    }
  };

  const handleExportExcel = () => {
    const rows = items.map((it, idx) => ({
      'STT': idx + 1,
      'Tên Vật Tư': it.material_name,
      'ĐVT': it.unit,
      'Tồn Đầu Vụ': it.opening_balance,
      'Nhận Từ Kho HTX (02-VT)': it.received_from_coop,
      'Đã Dùng (Nhật Ký)': it.used_in_logbook,
      'Đã Duyệt ICS': it.verified_used_qty ?? it.used_in_logbook,
      'Chờ Duyệt ICS': it.unverified_used_qty ?? 0,
      'Tồn Sổ Sách': it.calculated_balance,
      'Thực Tế Cuối Vụ': it.actual_closing_balance,
      'Chênh Lệch': it.variance,
      'Vỏ Bao Bì Thu Hồi': it.empty_packaging_returned,
      'Giải Trình Chênh Lệch': it.reconciliation_notes || '',
    }));
    exportToExcel(
      rows,
      `Bien_ban_doi_soat_vu_${(season?.name || 'mua_vu').replace(/\s+/g, '_')}`,
      'Doi_soat_vu_mua'
    );
  };

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    await exportPdfFromElement(
      printRef.current,
      `Bien_ban_doi_soat_vu_${(season?.name || 'mua_vu').replace(/\s+/g, '_')}.pdf`,
      { orientation: 'landscape' }
    );
  };

  const hasVariance = items.some((i) => Math.abs(i.variance) > 0.001);
  const hasUnitMismatch = items.some((i) => i.unit_mismatch);

  return (
    <div className="space-y-6">
      {/* Banner Khóa Sổ & Chuỗi Băm SHA-256 */}
      {isFrozen ? (
        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-600 text-white flex items-center justify-center font-bold shadow-md shadow-amber-200 shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg text-amber-900">
                  Sổ Nhật Ký Canh Tác Đã Khóa Đóng Băng
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-200 text-amber-800">
                  SHA-256 TAMPER-EVIDENT
                </span>
              </div>
              <p className="text-xs text-amber-800 mt-1 font-mono break-all">
                Mã băm Merkle Root: {season?.logbook_final_hash || 'Chưa ghi nhận mã băm'}
              </p>
            </div>
          </div>

          <div className="text-xs text-amber-700 bg-amber-100/70 px-3 py-2 rounded-xl border border-amber-200 self-stretch md:self-auto text-right">
            <span>Thời điểm khóa: {season?.logbook_frozen_at || 'Đã hoàn tất'}</span>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-slate-900 text-white shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-900 shrink-0">
              <Scale className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-white">
                Biên Bản Cộng Sổ Cân Bằng Kho &amp; Khóa Sổ Cuối Vụ
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Công thức: <code className="bg-slate-800 px-1.5 py-0.5 rounded text-emerald-400">Tồn Cuối Vụ = Tồn Đầu Vụ + Nhận từ Kho HTX - Lượng Đã Ghi Trong Sổ</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            {onRefreshReconciliation && (
              <button
                type="button"
                onClick={onRefreshReconciliation}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition border border-slate-700 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Đang đồng bộ...' : 'Đồng bộ lại từ Kho & Nhật ký'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSaveReconciliation(items)}
              disabled={isSaving}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition border border-slate-700 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4 text-slate-300" />
              <span>{isSaving ? 'Đang lưu...' : 'Lưu Biên Bản Đối Soát'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFreezeModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-md shadow-emerald-900 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Khóa Sổ Mùa Vụ</span>
            </button>
          </div>
        </div>
      )}

      {hasUnitMismatch && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2.5 print:hidden">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>
            <strong>Cảnh báo lệch đơn vị tính:</strong> Có nhật ký dùng đơn vị khác đơn vị kho nhưng chưa khai báo hệ số quy đổi. Vui lòng kiểm tra ở Danh mục Vật tư.
          </span>
        </div>
      )}

      {hasVariance && !isFrozen && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5 print:hidden">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            <strong>Cảnh báo chênh lệch vật tư:</strong> Phát hiện chênh lệch giữa tồn sổ sách và kiểm đếm thực tế. Vui lòng nhập ghi chú giải trình trong bảng trước khi lưu &amp; khóa sổ mùa vụ.
          </span>
        </div>
      )}

      {/* Bảng Đối Soát Cân Bằng Vật Tư */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:overflow-visible" ref={printRef}>
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-emerald-600" />
            <div>
              <h4 className="font-bold text-slate-800 text-sm">
                Bảng Đối Soát Chi Tiết Từng Loại Phân Bón &amp; Thuốc BVTV
              </h4>
              <p className="text-[11px] text-slate-500">
                {activeCooperative?.legal_name || activeCooperative?.short_name || 'HTX'} — Mùa vụ: {season?.name || '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> In
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-lg cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Tải PDF
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Xuất Excel
            </button>
          </div>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider print:[display:table-header-group]">
              <tr>
                <th className="py-3 px-4 min-w-[160px]">Tên vật tư</th>
                <th className="py-3 px-3 text-center">ĐVT</th>
                <th className="py-3 px-3 text-right">Tồn đầu vụ (1)</th>
                <th className="py-3 px-3 text-right">Nhận kho (2)</th>
                <th className="py-3 px-3 text-right">Đã dùng (3)</th>
                <th className="py-3 px-3 text-right">Tồn sổ sách</th>
                <th className="py-3 px-3 text-right">Thực tế cuối vụ</th>
                <th className="py-3 px-3 text-center">Chênh lệch</th>
                <th className="py-3 px-3 text-center">Vỏ thu hồi</th>
                <th className="py-3 px-3 min-w-[170px]">Giải trình chênh lệch</th>
                <th className="py-3 px-3 text-center print:hidden">Chứng từ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <Scale className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-medium text-slate-500">Chưa có dữ liệu vật tư để đối soát</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Hệ thống sẽ tự động tổng hợp khi có phiếu xuất kho hoặc lượt nhật ký canh tác gắn vật tư
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50/80 transition break-inside-avoid">
                    <td className="py-3 px-4 font-semibold text-slate-800 break-words whitespace-normal">
                      <div>{item.material_name}</div>
                      {item.unit_mismatch && (
                        <span className="inline-block mt-0.5 text-[10px] font-bold text-rose-600">
                          Lệch đơn vị chưa có hệ số!
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-500 font-mono">{item.unit}</td>
                    <td className="py-3 px-3 text-right">
                      {isFrozen ? (
                        <span>{item.opening_balance}</span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.opening_balance}
                          onChange={(e) => handleItemChange(idx, 'opening_balance', Number(e.target.value))}
                          className="w-16 px-1.5 py-1 text-right border border-slate-200 rounded text-xs focus:ring-1 focus:ring-emerald-500"
                        />
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-slate-700 font-mono">
                      {item.received_from_coop}
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-emerald-700">
                      <div className="font-mono font-bold">{item.used_in_logbook}</div>
                      {(item.unverified_used_qty ?? 0) > 0 && (
                        <div className="text-[10px] text-amber-700 font-semibold">
                          Duyệt: {item.verified_used_qty ?? 0} | Chờ: {item.unverified_used_qty}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                      {item.calculated_balance}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {isFrozen ? (
                        <span className="font-bold">{item.actual_closing_balance}</span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.actual_closing_balance}
                          onChange={(e) => handleItemChange(idx, 'actual_closing_balance', Number(e.target.value))}
                          className="w-16 px-1.5 py-1 text-right border border-slate-200 rounded text-xs font-bold focus:ring-1 focus:ring-emerald-500"
                        />
                      )}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {Math.abs(item.variance) > 0.001 ? (
                        <span className="font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          {item.variance > 0 ? `+${item.variance}` : item.variance}
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          0 (Khớp)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {isFrozen ? (
                        <span>{item.empty_packaging_returned} vỏ</span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          value={item.empty_packaging_returned}
                          onChange={(e) => handleItemChange(idx, 'empty_packaging_returned', Number(e.target.value))}
                          className="w-14 px-1.5 py-1 text-center border border-slate-200 rounded text-xs focus:ring-1 focus:ring-emerald-500"
                        />
                      )}
                    </td>
                    <td className="py-3 px-3 break-words whitespace-normal">
                      {isFrozen ? (
                        <span className="text-slate-600">{item.reconciliation_notes || '—'}</span>
                      ) : (
                        <input
                          type="text"
                          value={item.reconciliation_notes || ''}
                          onChange={(e) => handleItemChange(idx, 'reconciliation_notes', e.target.value)}
                          placeholder="Nhập lý do chênh lệch..."
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-emerald-500"
                        />
                      )}
                    </td>
                    <td className="py-3 px-3 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => handleOpenEvidence(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-bold cursor-pointer"
                        title="Xem chứng từ phiếu xuất & nhật ký"
                      >
                        <Eye className="w-3 h-3" />
                        <span>
                          ({item.issues_count ?? 0}/{item.logs_count ?? 0})
                        </span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal chứng từ chi tiết */}
      {evidenceTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 text-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEvidenceTarget(null);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200">
              <h3 className="text-sm font-black text-slate-900">
                Chứng từ gốc — {evidenceTarget.material_name} ({evidenceTarget.unit})
              </h3>
              <button
                type="button"
                onClick={() => setEvidenceTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {loadingEvidence ? (
                <div className="py-10 text-center text-slate-400">Đang nạp chứng từ...</div>
              ) : !evidenceData ? (
                <div className="py-10 text-center text-slate-400">Không có chứng từ chi tiết.</div>
              ) : (
                <>
                  <div>
                    <h4 className="font-bold text-slate-800 mb-1.5">Phiếu xuất kho (Mẫu 02-VT)</h4>
                    {(evidenceData.issue_evidence || []).length === 0 ? (
                      <p className="text-slate-400 italic">Không có phiếu xuất.</p>
                    ) : (
                      <ul className="space-y-1">
                        {(evidenceData.issue_evidence || []).map((ev: any, idx: number) => (
                          <li key={idx} className="p-2 bg-slate-50 rounded-lg border border-slate-200 flex justify-between">
                            <span>
                              <strong className="font-mono">{ev.issue_number}</strong> ({ev.issue_date}) —{' '}
                              {ev.member_name || ev.issue_type}
                            </span>
                            <span className="font-mono font-bold">
                              {ev.quantity} {ev.unit}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800 mb-1.5">Nhật ký canh tác sử dụng</h4>
                    {(evidenceData.log_evidence || []).length === 0 ? (
                      <p className="text-slate-400 italic">Không có nhật ký ghi nhận.</p>
                    ) : (
                      <ul className="space-y-1">
                        {(evidenceData.log_evidence || []).map((lg: any, idx: number) => (
                          <li key={idx} className="p-2 bg-slate-50 rounded-lg border border-slate-200 flex justify-between">
                            <span>
                              {lg.activity_date} • {lg.activity_type} ({lg.plot_code || '—'}) • [{lg.status}]
                            </span>
                            <span className="font-mono font-bold text-emerald-800">
                              {lg.raw_quantity} {lg.raw_unit} → {lg.converted_quantity} {lg.base_unit}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Xác nhận Khóa Sổ Mùa Vụ */}
      {showFreezeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-slate-800">Xác Nhận Khóa Sổ Mùa Vụ</h3>
              <p className="text-xs text-slate-500">
                Sau khi khóa sổ, toàn bộ dữ liệu nhật ký canh tác, phiếu cân thu hoạch và biên bản đối soát sẽ chuyển sang trạng thái{' '}
                <strong>Chỉ đọc (Read-only)</strong> và được ký chuỗi băm Merkle Root SHA-256 phục vụ thanh tra VietGAP.
              </p>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Lưu ý pháp lý:</p>
              <ul className="list-disc list-inside space-y-0.5 opacity-90">
                <li>Không thể chỉnh sửa hoặc xóa bất kỳ dòng nhật ký nào sau khi khóa.</li>
                <li>Hệ thống tự động lưu vết kiểm toán (Audit Trail) tamper-evident.</li>
                <li>Chỉ Trưởng Ban Kiểm Soát hoặc Giám Đốc HTX mới có thẩm quyền xử lý đặc biệt.</li>
              </ul>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowFreezeModal(false)}
                className="flex-1 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onFreezeLogbook();
                  setShowFreezeModal(false);
                }}
                disabled={isFreezing}
                className="flex-1 py-2.5 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md transition cursor-pointer disabled:opacity-50"
              >
                {isFreezing ? 'Đang khóa...' : 'Xác Nhận Khóa Sổ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
