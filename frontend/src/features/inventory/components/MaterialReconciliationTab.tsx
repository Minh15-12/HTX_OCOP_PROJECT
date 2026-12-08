import React, { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  AlertTriangle,
  Scale,
  FileSpreadsheet,
  ShieldCheck,
  DollarSign,
  RefreshCw,
  Layers,
  Printer,
  FileDown,
  Eye,
  X,
} from 'lucide-react';
import { inventoryApi } from '../../../services/inventoryApi';
import { fetchCropSeasons } from '../../../services/cropSeasonApi';
import { getMembersFromApi } from '../../../services/memberService';
import { MaterialReconciliationReport } from '../../../types/inventory';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

export const MaterialReconciliationTab: React.FC = () => {
  const { activeCooperative } = useTenantContextStore();
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [report, setReport] = useState<MaterialReconciliationReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Drill-down evidence modal state
  const [evidenceModalMat, setEvidenceModalMat] = useState<{
    materialId: string;
    materialName: string;
    unit: string;
  } | null>(null);
  const [evidenceData, setEvidenceData] = useState<any | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState<boolean>(false);

  const reportPrintRef = useRef<HTMLDivElement>(null);

  const { data: seasons = [], isLoading: loadingSeasons } = useQuery({
    queryKey: ['cropSeasonsList'],
    queryFn: () => fetchCropSeasons(),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['membersListForReconcile'],
    queryFn: () => getMembersFromApi(),
  });

  useEffect(() => {
    if (seasons.length > 0 && !selectedSeasonId) {
      setSelectedSeasonId(seasons[0].id);
    }
  }, [seasons, selectedSeasonId]);

  const handleRunReconciliation = async (seasonId?: string, memberId?: string) => {
    const sId = seasonId || selectedSeasonId;
    if (!sId) {
      setError('Vui lòng chọn mùa vụ canh tác cần đối soát');
      return;
    }

    try {
      setIsReconciling(true);
      setError(null);
      const res = await inventoryApi.getMaterialReconciliation(sId, memberId ?? selectedMemberId);
      setReport(res);
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.message || 'Không thể thực hiện đối soát vật tư mùa vụ');
    } finally {
      setIsReconciling(false);
    }
  };

  useEffect(() => {
    if (selectedSeasonId) {
      handleRunReconciliation(selectedSeasonId, selectedMemberId);
    }
  }, [selectedSeasonId, selectedMemberId]);

  const handleOpenEvidence = async (materialId: string, materialName: string, unit: string) => {
    if (!selectedSeasonId) return;
    setEvidenceModalMat({ materialId, materialName, unit });
    setEvidenceData(null);
    setLoadingEvidence(true);
    try {
      const res = await inventoryApi.getMaterialReconciliationEvidence(
        selectedSeasonId,
        materialId,
        selectedMemberId || undefined
      );
      const item = Array.isArray(res?.items) ? res.items[0] : null;
      setEvidenceData(item);
    } catch {
      setEvidenceData(null);
    } finally {
      setLoadingEvidence(false);
    }
  };

  const rawData: any = report;
  const seasonInfo = rawData?.season || rawData?.crop_season || {};
  const summaryInfo = rawData?.summary || {};
  const rawItems: any[] = rawData?.items || rawData?.materials || [];

  const normalizedItems = rawItems.map((m: any) => {
    const issuedQty = Number(m.total_issued_qty ?? m.issued_qty ?? m.quantity_issued ?? 0);
    const usedQty = Number(m.total_used_qty ?? m.logged_qty ?? m.quantity_used ?? 0);
    const verifiedUsedQty = Number(m.verified_used_qty ?? usedQty);
    const unverifiedUsedQty = Number(m.unverified_used_qty ?? 0);
    const externalPurchaseQty = Number(m.external_purchase_qty ?? 0);
    const varianceQty = Number(m.variance_qty ?? m.discrepancy ?? m.variance ?? issuedQty - usedQty);
    const variancePercent =
      m.variance_percent !== undefined
        ? Number(m.variance_percent)
        : issuedQty > 0
        ? Number(((Math.abs(varianceQty) / issuedQty) * 100).toFixed(1))
        : 0;
    const unitPrice = Number(m.unit_price ?? 0);
    return {
      material_id: m.material_id || m.id,
      material_name: m.material_name || m.name || 'Vật tư',
      category: m.category || 'GENERAL',
      account_code: m.account_code || '1521',
      unit: m.unit || 'kg',
      total_issued_qty: issuedQty,
      total_used_qty: usedQty,
      verified_used_qty: verifiedUsedQty,
      unverified_used_qty: unverifiedUsedQty,
      external_purchase_qty: externalPurchaseQty,
      unit_mismatch: Boolean(m.unit_mismatch),
      unit_mismatch_details: Array.isArray(m.unit_mismatch_details) ? m.unit_mismatch_details : [],
      variance_qty: varianceQty,
      variance_percent: variancePercent,
      unit_price: unitPrice,
      total_issued_cost: Number(m.total_issued_cost ?? m.issued_cost ?? issuedQty * unitPrice),
      actual_cost: Number(m.actual_cost ?? m.used_cost ?? usedQty * unitPrice),
      issues_count: Number(m.issues_count ?? 0),
      logs_count: Number(m.logs_count ?? 0),
      status:
        m.status === 'BALANCED'
          ? 'BALANCED'
          : m.status === 'OVER_LOGGED' || m.status === 'OVER_USED'
          ? 'OVER_USED'
          : 'UNDER_USED',
      recommendation:
        m.recommendation ||
        (m.status === 'BALANCED'
          ? 'Định mức chuẩn xác'
          : m.status === 'OVER_LOGGED'
          ? 'Ghi vượt lượng xuất kho - Cần kiểm tra nguồn vật tư'
          : 'Lượng dùng thấp hơn lượng xuất - Cần đối soát tồn tại ruộng'),
    };
  });

  const expectedBottles = Number(
    summaryInfo.pesticide_bottles_expected ?? rawData?.pesticide_packaging?.total_expected_bottles ?? 0
  );
  const returnedBottles = Number(
    summaryInfo.pesticide_bottles_returned ?? rawData?.pesticide_packaging?.total_returned_bottles ?? 0
  );
  const bottleRate = Number(
    summaryInfo.bottle_return_rate_percent ??
      rawData?.pesticide_packaging?.return_rate_percent ??
      (expectedBottles > 0 ? Math.round((returnedBottles / expectedBottles) * 100) : 100)
  );
  const isCompliant = bottleRate >= 90;

  const totalAdvanceCost = Number(
    rawData?.financials?.total_advance_cost ?? normalizedItems.reduce((s, it) => s + it.total_issued_cost, 0)
  );
  const settledRevenue = Number(rawData?.financials?.settled_revenue ?? 0);
  const margin = Number(rawData?.financials?.margin_after_material ?? settledRevenue - totalAdvanceCost);
  const advanceDebtOutstanding = Number(rawData?.financials?.advance_debt_outstanding ?? 0);
  const unverifiedLogsCount = Number(summaryInfo.unverified_logs_count ?? 0);
  const unitMismatchCount = Number(summaryInfo.unit_mismatch_count ?? 0);

  const handleExportExcel = () => {
    if (!report) return;
    const rows = normalizedItems.map((m, idx) => ({
      'STT': idx + 1,
      'Tên vật tư': m.material_name,
      'TK Kế toán': m.account_code,
      'ĐVT Kho': m.unit,
      'Lượng Xuất Kho (02-VT)': m.total_issued_qty,
      'Tổng Dùng Nhật Ký': m.total_used_qty,
      'Đã Duyệt ICS (VERIFIED)': m.verified_used_qty,
      'Chờ Duyệt (SUBMITTED)': m.unverified_used_qty,
      'Hộ Tự Mua Ngoài': m.external_purchase_qty,
      'Chênh Lệch': m.variance_qty,
      'Chi Phí Xuất Kho (VNĐ)': m.total_issued_cost,
      'Trạng Thái':
        m.status === 'BALANCED' ? 'Cân bằng' : m.status === 'OVER_USED' ? 'Ghi vượt lượng xuất' : 'Còn tồn kho hộ',
      'Khuyến Nghị Kiểm Toán': m.recommendation,
    }));
    exportToExcel(
      rows,
      `Doi_soat_3_chieu_${(seasonInfo.name || 'Vu_mua').replace(/\s+/g, '_')}`,
      'Doi_Soat_Vat_Tu'
    );
  };

  const handleExportPdf = async () => {
    if (!reportPrintRef.current || !report) return;
    await exportPdfFromElement(
      reportPrintRef.current,
      `Doi_soat_3_chieu_${(seasonInfo.name || 'Vu_mua').replace(/\s+/g, '_')}.pdf`,
      { orientation: 'landscape' }
    );
  };

  return (
    <div className="space-y-4">
      {/* Banner Đối Soát Cân Bằng */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4.5 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-sm tracking-wide uppercase">
                Phép Thử Cộng Sổ 3 Chiều — Đối Soát Vật Tư Vụ Mùa
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-400 text-indigo-950">
                Single Source of Truth
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Cân bằng: <strong>Phiếu xuất kho (Mẫu 02-VT)</strong> ↔ <strong>Nhật ký canh tác (đã quy đổi ĐVT &amp; lọc REJECTED)</strong> ↔ <strong>Thu hồi vỏ bao bì BVTV</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition-all cursor-pointer border border-white/20"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In trực tiếp</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-500/80 hover:bg-rose-500 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Tải PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-500/80 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Xuất Excel</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleRunReconciliation()}
            disabled={isReconciling || !selectedSeasonId}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-500 hover:bg-indigo-400 text-indigo-950 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs active:scale-98 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isReconciling ? 'animate-spin' : ''}`} />
            <span>{isReconciling ? 'Đang đối soát...' : 'Chạy lại đối soát'}</span>
          </button>
        </div>
      </div>

      {/* Bộ chọn Vụ Mùa & Xã viên */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <span className="font-bold text-slate-700 shrink-0">Mùa vụ:</span>
            <select
              value={selectedSeasonId}
              onChange={(e) => setSelectedSeasonId(e.target.value)}
              disabled={loadingSeasons}
              className="flex-1 max-w-sm px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-hidden"
            >
              {loadingSeasons && <option value="">Đang tải danh sách mùa vụ...</option>}
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.crop}) — {s.status === 'COMPLETED' ? 'Đã thu hoạch' : 'Đang canh tác'}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <span className="font-bold text-slate-700 shrink-0">Lọc theo xã viên:</span>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="flex-1 max-w-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-hidden"
            >
              <option value="">Toàn bộ xã viên trong mùa vụ</option>
              {members.map((mem) => (
                <option key={mem.id} value={mem.id}>
                  {mem.member_code} — {mem.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-4 text-slate-600">
            <div>
              Mã PUC: <strong className="text-slate-900">{seasonInfo.puc_code || '—'}</strong>
            </div>
            <div>
              Cây trồng: <strong className="text-slate-900">{seasonInfo.crop || seasonInfo.crop_name || '—'}</strong>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {report && (unitMismatchCount > 0 || unverifiedLogsCount > 0) && (
        <div className="space-y-2 print:hidden">
          {unitMismatchCount > 0 && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>
                Phát hiện {unitMismatchCount} vật tư có đơn vị trong nhật ký khác đơn vị kho mà chưa khai báo hệ số quy đổi. Vui lòng cập nhật “ĐVT Dùng” &amp; “Hệ số quy đổi” ở Danh mục Vật tư.
              </span>
            </div>
          )}
          {unverifiedLogsCount > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl flex items-center gap-2 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Hiện có {unverifiedLogsCount} lượt nhật ký canh tác ở trạng thái Chờ duyệt ICS (SUBMITTED). Số liệu đã hiển thị tách biệt giữa Đã duyệt và Chờ duyệt.
              </span>
            </div>
          )}
        </div>
      )}

      {report && (
        <div ref={reportPrintRef} className="space-y-4">
          <div className="hidden print:block border-b border-slate-300 pb-3 mb-2">
            <div className="text-sm font-black uppercase text-slate-900">
              {activeCooperative?.legal_name || activeCooperative?.short_name || 'HỢP TÁC XÃ'}
            </div>
            <div className="text-xs text-slate-600">
              Biên bản đối soát vật tư vụ mùa: <strong>{seasonInfo.name}</strong> ({seasonInfo.crop || '—'})
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Vật tư xuất kho vs Nhật ký</span>
                <Scale className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {normalizedItems.filter((m) => m.status === 'BALANCED').length} / {normalizedItems.length} mặt hàng
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                Khớp giữa Mẫu 02-VT và Nhật ký canh tác (đã loại bản ghi REJECTED)
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Thu hồi vỏ BVTV (TTLT 05/2016)</span>
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-xl font-extrabold text-indigo-950 mt-1">
                {returnedBottles} / {expectedBottles} vỏ ({bottleRate}%)
              </div>
              <div className="text-[11px] font-semibold mt-1">
                {isCompliant ? (
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Đạt tiêu chuẩn thu gom bao bì
                  </span>
                ) : (
                  <span className="text-amber-700 font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Còn thiếu vỏ thuốc cần thu hồi
                  </span>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Giá trị vật tư xuất &amp; Công nợ thực</span>
                <DollarSign className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xl font-extrabold text-amber-900 mt-1">{money(totalAdvanceCost)}</div>
              <div className="text-[11px] text-slate-600 mt-1 space-y-0.5">
                <div>
                  Doanh thu đã quyết toán: <strong className="text-slate-900">{money(settledRevenue)}</strong>
                </div>
                <div>
                  Chênh lệch thu - vật tư:{' '}
                  <strong className={margin >= 0 ? 'text-emerald-800' : 'text-rose-700'}>{money(margin)}</strong>
                  {advanceDebtOutstanding > 0 && ` • Nợ VT chưa tất toán: ${money(advanceDebtOutstanding)}`}
                </div>
              </div>
            </div>
          </div>

          {/* Bảng Chi Tiết */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-700" />
                <h4 className="font-extrabold text-xs text-slate-900 uppercase">
                  Bảng Đối Soát Chi Tiết Theo Tài Khoản 152 (TT 71/2024/TT-BTC)
                </h4>
              </div>
              <span className="text-[11px] text-slate-500">
                Bấm “Chứng từ” để đối chiếu phiếu xuất &amp; từng lượt nhật ký gốc
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4 min-w-[170px]">Tên Vật Tư</th>
                    <th className="py-3 px-3 text-center">TK</th>
                    <th className="py-3 px-3 text-center">ĐVT Kho</th>
                    <th className="py-3 px-3 text-right">Xuất Kho (02-VT)</th>
                    <th className="py-3 px-3 text-right">Đã Duyệt ICS</th>
                    <th className="py-3 px-3 text-right">Chờ Duyệt</th>
                    <th className="py-3 px-3 text-right">Chênh Lệch (Δ)</th>
                    <th className="py-3 px-3 text-center">Trạng Thái</th>
                    <th className="py-3 px-4 min-w-[200px]">Khuyến Nghị Kiểm Toán</th>
                    <th className="py-3 px-3 text-center print:hidden">Chứng Từ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {normalizedItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400">
                        Chưa phát sinh phiếu xuất kho hoặc nhật ký canh tác gắn vật tư cho lựa chọn này.
                      </td>
                    </tr>
                  ) : (
                    normalizedItems.map((mat) => (
                      <tr key={mat.material_id} className="hover:bg-slate-50/80 transition-colors break-inside-avoid">
                        <td className="py-3 px-4 font-semibold text-slate-900 break-words whitespace-normal">
                          <div>{mat.material_name}</div>
                          <div className="text-[10.5px] text-slate-400 font-normal">
                            {mat.category}
                            {mat.external_purchase_qty > 0 && (
                              <span className="ml-1.5 text-amber-700 font-semibold">
                                • Mua ngoài: {mat.external_purchase_qty} {mat.unit}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-emerald-800">{mat.account_code}</td>
                        <td className="py-3 px-3 text-center">{mat.unit}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                          {mat.total_issued_qty.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-800">
                          {mat.verified_used_qty.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-amber-700">
                          {mat.unverified_used_qty > 0 ? mat.unverified_used_qty.toLocaleString('vi-VN') : '0'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold">
                          {Math.abs(mat.variance_qty) <= 0.001 ? (
                            <span className="text-slate-400">0</span>
                          ) : mat.variance_qty > 0 ? (
                            <span className="text-amber-700">+{mat.variance_qty.toLocaleString('vi-VN')}</span>
                          ) : (
                            <span className="text-rose-700">{mat.variance_qty.toLocaleString('vi-VN')}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {mat.unit_mismatch ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                              <AlertTriangle className="w-3 h-3" /> Lệch ĐVT
                            </span>
                          ) : mat.status === 'BALANCED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" /> Cân bằng
                            </span>
                          ) : mat.status === 'OVER_USED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                              <AlertTriangle className="w-3 h-3" /> Vượt mức
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              Còn tồn kho hộ
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 leading-snug break-words whitespace-normal">
                          {mat.recommendation}
                        </td>
                        <td className="py-3 px-3 text-center print:hidden">
                          <button
                            type="button"
                            onClick={() => handleOpenEvidence(mat.material_id, mat.material_name, mat.unit)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold cursor-pointer"
                            title="Xem danh sách phiếu xuất và nhật ký gốc"
                          >
                            <Eye className="w-3 h-3" />
                            <span>
                              ({mat.issues_count}/{mat.logs_count})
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
        </div>
      )}

      {/* Modal Drill-Down Chứng Từ Gốc */}
      {evidenceModalMat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 text-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEvidenceModalMat(null);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Chứng từ đối soát 3 chiều — {evidenceModalMat.materialName} ({evidenceModalMat.unit})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Đối chiếu từng Phiếu xuất kho (Mẫu 02-VT) và các lượt Nhật ký canh tác đã quy đổi đơn vị chuẩn
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEvidenceModalMat(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {loadingEvidence ? (
                <div className="py-12 text-center text-slate-400">Đang nạp chứng từ gốc từ hệ thống...</div>
              ) : !evidenceData ? (
                <div className="py-12 text-center text-slate-400">Không có chứng từ phát sinh.</div>
              ) : (
                <>
                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">
                      1. Phiếu xuất kho đã duyệt ({(evidenceData.issue_evidence || []).length} chứng từ)
                    </h4>
                    <table className="w-full text-left border border-slate-200 border-collapse text-xs">
                      <thead className="bg-slate-50 font-bold text-slate-600">
                        <tr>
                          <th className="py-2 px-3 border border-slate-200">Số Phiếu</th>
                          <th className="py-2 px-3 border border-slate-200">Ngày Xuất</th>
                          <th className="py-2 px-3 border border-slate-200">Người Nhận / Hộ</th>
                          <th className="py-2 px-3 border border-slate-200">Kho Xuất</th>
                          <th className="py-2 px-3 border border-slate-200 text-right">Số Lượng</th>
                          <th className="py-2 px-3 border border-slate-200 text-right">Thành Tiền</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(evidenceData.issue_evidence || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-4 text-center text-slate-400">
                              Không có phiếu xuất kho HTX cho vật tư này.
                            </td>
                          </tr>
                        ) : (
                          (evidenceData.issue_evidence || []).map((ev: any, i: number) => (
                            <tr key={i}>
                              <td className="py-2 px-3 border border-slate-200 font-mono font-bold">
                                {ev.issue_number}
                              </td>
                              <td className="py-2 px-3 border border-slate-200">{ev.issue_date}</td>
                              <td className="py-2 px-3 border border-slate-200 break-words whitespace-normal">
                                {ev.member_name || ev.issue_type}
                              </td>
                              <td className="py-2 px-3 border border-slate-200">{ev.warehouse_name || 'Kho HTX'}</td>
                              <td className="py-2 px-3 border border-slate-200 text-right font-mono font-bold">
                                {ev.quantity} {ev.unit}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-right font-mono">
                                {money(ev.total_price)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">
                      2. Nhật ký canh tác ghi nhận sử dụng ({(evidenceData.log_evidence || []).length} lượt)
                    </h4>
                    <table className="w-full text-left border border-slate-200 border-collapse text-xs">
                      <thead className="bg-slate-50 font-bold text-slate-600">
                        <tr>
                          <th className="py-2 px-3 border border-slate-200">Ngày</th>
                          <th className="py-2 px-3 border border-slate-200">Hoạt Động / Thửa</th>
                          <th className="py-2 px-3 border border-slate-200">Nguồn Dữ Liệu</th>
                          <th className="py-2 px-3 border border-slate-200 text-right">Ghi Gốc</th>
                          <th className="py-2 px-3 border border-slate-200 text-right">Quy Đổi Chuẩn</th>
                          <th className="py-2 px-3 border border-slate-200 text-center">Trạng Thái ICS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(evidenceData.log_evidence || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-4 text-center text-slate-400">
                              Chưa có nhật ký canh tác ghi nhận sử dụng vật tư này.
                            </td>
                          </tr>
                        ) : (
                          (evidenceData.log_evidence || []).map((lg: any, i: number) => (
                            <tr key={i}>
                              <td className="py-2 px-3 border border-slate-200">{lg.activity_date}</td>
                              <td className="py-2 px-3 border border-slate-200">
                                {lg.activity_type} • {lg.plot_code || '—'}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 font-mono text-[11px]">
                                {lg.source_table}
                                {lg.is_external_purchase && (
                                  <span className="ml-1.5 text-amber-700 font-bold">(Mua ngoài)</span>
                                )}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-right font-mono">
                                {lg.raw_quantity} {lg.raw_unit}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-right font-mono font-bold text-emerald-800">
                                {lg.converted_quantity} {lg.base_unit}
                                {lg.unit_mismatch && (
                                  <span className="ml-1 text-rose-600 text-[10px]">(Chưa quy đổi!)</span>
                                )}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-center">
                                {lg.status === 'VERIFIED' ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                    VERIFIED
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                    {lg.status}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
