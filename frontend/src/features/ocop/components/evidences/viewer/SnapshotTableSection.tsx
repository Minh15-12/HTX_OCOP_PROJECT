import React from 'react';
import { BookOpen, QrCode } from 'lucide-react';

interface SnapshotTableSectionProps {
  snapType: 'MC_10_ACCOUNTING' | 'MC_06_BARCODE_QR';
  snapshot: any;
  cooperativeName?: string;
}

export const SnapshotTableSection: React.FC<SnapshotTableSectionProps> = ({
  snapType,
  snapshot,
  cooperativeName,
}) => {
  const summaryItems: Array<{ label: string; value: string }> = Array.isArray(snapshot?.summary_items)
    ? snapshot.summary_items
    : [];
  const rows: any[] = Array.isArray(snapshot?.rows) ? snapshot.rows : [];
  const isAccounting = snapType === 'MC_10_ACCOUNTING';
  const coopLabel = snapshot?.cooperative?.legal_name || cooperativeName || 'Hợp tác xã Nông nghiệp';
  const productLabel = snapshot?.product?.product_name || 'Sản phẩm OCOP';

  return (
    <div className="space-y-5 text-slate-800">
      {/* Header */}
      <div className="border-b-2 border-emerald-800 pb-4 text-center space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM — Độc lập - Tự do - Hạnh phúc
        </p>
        <div className="inline-flex items-center gap-2 text-emerald-900 font-black text-base uppercase pt-1">
          {isAccounting ? <BookOpen className="w-5 h-5" /> : <QrCode className="w-5 h-5" />}
          <span>{snapshot?.title || (isAccounting ? 'Hồ sơ Kế toán TT 71/2024/TT-BTC' : 'Hồ sơ Mã vạch GS1 & Tem QR')}</span>
        </div>
        <p className="text-xs text-slate-600 font-semibold">
          Chủ thể: <strong className="text-slate-900">{coopLabel}</strong> &bull; Sản phẩm:{' '}
          <strong className="text-slate-900">{productLabel}</strong>
        </p>
      </div>

      {/* KPI Summary Strip */}
      {summaryItems.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {summaryItems.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1"
            >
              <div className="text-[10.5px] font-bold uppercase text-slate-500 break-words">
                {item.label}
              </div>
              <div className="text-sm font-black text-emerald-900 break-words font-mono">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        {isAccounting ? (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-emerald-900 text-white text-[11px] uppercase">
                <th className="py-2.5 px-3 w-12 text-center">STT</th>
                <th className="py-2.5 px-3 min-w-[110px]">Số chứng từ</th>
                <th className="py-2.5 px-3 min-w-[95px] text-center">Ngày ghi sổ</th>
                <th className="py-2.5 px-3 min-w-[220px]">Diễn giải nghiệp vụ (TT 71/2024/TT-BTC)</th>
                <th className="py-2.5 px-3 min-w-[120px] text-right">Phát sinh Nợ</th>
                <th className="py-2.5 px-3 min-w-[120px] text-right">Phát sinh Có</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500 italic">
                    Chưa phát sinh bút toán kế toán đã ghi sổ (POSTED) trong niên độ được trích xuất.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900 break-words">
                      {r.entry_number || '—'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-700">
                      {r.entry_date || '—'}
                    </td>
                    <td className="py-2 px-3 text-slate-800 break-words whitespace-normal">
                      {r.description || '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                      {r.total_debit_formatted || '0 đ'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                      {r.total_credit_formatted || '0 đ'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-emerald-900 text-white text-[11px] uppercase">
                <th className="py-2.5 px-3 w-12 text-center">STT</th>
                <th className="py-2.5 px-3 min-w-[170px]">Mã Lô GS1 (Lot ID)</th>
                <th className="py-2.5 px-3 min-w-[95px] text-center">Ngày thu hoạch</th>
                <th className="py-2.5 px-3 min-w-[110px] text-right">Sản lượng (kg)</th>
                <th className="py-2.5 px-3 min-w-[125px] text-center">Mã GTIN GS1</th>
                <th className="py-2.5 px-3 min-w-[200px]">Đường dẫn QR Truy xuất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500 italic">
                    Chưa có lô hàng gắn tem QR được ghi nhận cho sản phẩm này.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-3 font-mono font-bold text-emerald-900 break-words">
                      {r.lot_code || '—'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-700">
                      {r.harvest_date || '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                      {r.quantity_kg || '0'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-800">
                      {r.gtin || '—'}
                    </td>
                    <td className="py-2 px-3 font-mono text-[10.5px] text-sky-700 break-all">
                      {r.trace_url || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
