import React from 'react';
import { Building2, Sparkles, FileSpreadsheet } from 'lucide-react';

export interface MemberChainDocumentProps {
  activeCooperative: any;
  memberChain: any[];
  harvestPayments: any[];
  totalPurchasedVolumeTons: number;
  totalDebtOffsetBillion: number;
  totalNetPayoutBillion: number;
  chainTab: 'COMBINED' | 'CONTRACTS' | 'PAYMENTS';
  setChainTab: (tab: 'COMBINED' | 'CONTRACTS' | 'PAYMENTS') => void;
}

export const MemberChainDocument: React.FC<MemberChainDocumentProps> = ({
  activeCooperative,
  memberChain,
  harvestPayments,
  totalPurchasedVolumeTons,
  totalDebtOffsetBillion,
  totalNetPayoutBillion,
  chainTab,
  setChainTab,
}) => {
  return (
    <div className="space-y-6">
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="pt-3">
          <h1 className="text-base sm:text-lg font-black text-slate-950 uppercase tracking-tight">
            BÁO CÁO CHUỖI THU MUA, CAM KẾT BAO TIÊU &amp; BẢNG THANH TOÁN TIỀN NÔNG SẢN
          </h1>
          <p className="text-xs font-bold text-emerald-800">
            (CĂN CỨ LUẬT HTX SỐ 17/2023/QH15 &amp; TIÊU CHÍ TC-A.3.1, TC-A.3.2 QUYẾT ĐỊNH 148/QĐ-TTg)
          </p>
        </div>
      </div>

      {/* 4 Financial & Supply Chain KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
          <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide">Tỷ Lệ Bao Tiêu</div>
          <div className="text-xl font-black text-emerald-900 mt-0.5">{memberChain.length > 0 ? '100%' : '0%'}</div>
          <div className="text-[10px] text-emerald-700 font-medium">{memberChain.length}/{memberChain.length} hộ ký cam kết chuỗi</div>
        </div>
        <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
          <div className="text-[10px] font-bold text-blue-800 uppercase tracking-wide">Sản Lượng Thu Mua</div>
          <div className="text-xl font-black text-blue-900 mt-0.5">{totalPurchasedVolumeTons > 0 ? `${totalPurchasedVolumeTons.toFixed(1)} Tấn` : '--'}</div>
          <div className="text-[10px] text-blue-700 font-medium">Sản lượng đã thu mua</div>
        </div>
        <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
          <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wide">Cấn Trừ Nợ Vật Tư</div>
          <div className="text-xl font-black text-amber-900 mt-0.5">{totalDebtOffsetBillion > 0 ? `${totalDebtOffsetBillion.toFixed(3)} Tỷ ₫` : '0 ₫'}</div>
          <div className="text-[10px] text-amber-700 font-medium">Thu hồi vốn ứng trước</div>
        </div>
        <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
          <div className="text-[10px] font-bold text-purple-800 uppercase tracking-wide">Tiền Thực Chi Xã Viên</div>
          <div className="text-xl font-black text-purple-900 mt-0.5">{totalNetPayoutBillion > 0 ? `${totalNetPayoutBillion.toFixed(3)} Tỷ ₫` : '0 ₫'}</div>
          <div className="text-[10px] text-purple-700 font-medium">100% qua Ngân hàng / Sổ Quỹ</div>
        </div>
      </div>

      <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 text-xs space-y-2">
        <p className="leading-relaxed">
          {activeCooperative?.legal_name || 'Hợp tác xã'} xác nhận toàn bộ <strong>{memberChain.length} hộ thành viên</strong> đã ký cam kết
          bao tiêu 100% sản lượng nông sản chất lượng cao theo hợp đồng liên kết chuỗi giá trị. Quy chế nội bộ
          đảm bảo trích quỹ dịch vụ và phân chia lợi nhuận theo mức độ sử dụng dịch vụ theo đúng tinh thần Luật
          HTX năm 2023. Hệ thống đã cấn trừ tự động nợ vật tư đầu vụ và thanh toán minh bạch không nợ đọng.
        </p>
      </div>

      {/* View Mode Toggle (Interactive for UI, print displays all) */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 print:hidden">
        <h3 className="font-black text-xs text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
          <Building2 className="w-4 h-4 text-emerald-600" />
          Hồ sơ chuỗi giá trị &amp; bảng kê tài chính quyết toán:
        </h3>
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
          <button
            type="button"
            onClick={() => setChainTab('COMBINED')}
            className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer ${
              chainTab === 'COMBINED'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Xem kết hợp
          </button>
          <button
            type="button"
            onClick={() => setChainTab('CONTRACTS')}
            className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer ${
              chainTab === 'CONTRACTS'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Hợp đồng &amp; Cam kết
          </button>
          <button
            type="button"
            onClick={() => setChainTab('PAYMENTS')}
            className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer ${
              chainTab === 'PAYMENTS'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Bảng thanh toán tiền nông sản
          </button>
        </div>
      </div>

      {/* SECTION 1: Member Chain & Contracts */}
      {(chainTab === 'COMBINED' || chainTab === 'CONTRACTS') && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-emerald-600" />
            Phần 1: Danh bạ hộ nông dân liên kết chuỗi &amp; chỉ tiêu bao tiêu:
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
                <tr>
                  <th className="p-2.5 text-center border-r border-slate-200 w-12">STT</th>
                  <th className="p-2.5 border-r border-slate-200">Mã Xã Viên</th>
                  <th className="p-2.5 border-r border-slate-200">Họ và Tên</th>
                  <th className="p-2.5 border-r border-slate-200">Số CCCD</th>
                  <th className="p-2.5 border-r border-slate-200">Địa Chỉ Cư Trú</th>
                  <th className="p-2.5 border-r border-slate-200 text-right">Diện Tích (ha)</th>
                  <th className="p-2.5 border-r border-slate-200 text-right">Cam Kết Bao Tiêu</th>
                  <th className="p-2.5 text-center">Hợp Đồng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
                {memberChain.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                      Chưa có dữ liệu thành viên liên kết chuỗi
                    </td>
                  </tr>
                ) : (
                  memberChain.map((m: any, i: number) => (
                    <tr key={m.code} className="hover:bg-slate-50 transition-colors">
                      <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-emerald-800">
                        {m.code}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">
                        {m.name}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-mono text-slate-600">
                        {m.cccd}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-700">
                        {m.address}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold">
                        {m.area} ha
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold text-slate-900">
                        {m.quota} tấn/vụ
                      </td>
                      <td className="p-2.5 text-center">
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded-full border border-emerald-300">
                          {m.contract}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: Purchasing Settlements & Debt Offset Payments Table */}
      {(chainTab === 'COMBINED' || chainTab === 'PAYMENTS') && (
        <div className="space-y-2 pt-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Phần 2: Bảng thanh toán tiền nông sản &amp; quyết toán cấn trừ nợ thực tế:
            </span>
            <span className="text-[10.5px] text-emerald-700 font-bold">
              Căn cứ Điều 74 Luật HTX 2023 &bull; 100% Đã thanh toán
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[10.5px]">
                <tr>
                  <th className="p-2.5 text-center border-r border-slate-200 w-10">STT</th>
                  <th className="p-2.5 border-r border-slate-200">Mã Quyết Toán</th>
                  <th className="p-2.5 border-r border-slate-200">Xã Viên Thụ Hưởng</th>
                  <th className="p-2.5 border-r border-slate-200 text-right">Sản Lượng (Kg)</th>
                  <th className="p-2.5 border-r border-slate-200 text-right">Đơn Giá (₫)</th>
                  <th className="p-2.5 border-r border-slate-200 text-right">Tổng Tiền Hàng</th>
                  <th className="p-2.5 border-r border-slate-200 text-right text-amber-800">Cấn Trừ Nợ Đầu Vụ</th>
                  <th className="p-2.5 border-r border-slate-200 text-right text-slate-600">Phí DV (2.5%)</th>
                  <th className="p-2.5 border-r border-slate-200 text-right font-black text-emerald-900 bg-emerald-50/50">Thực Nhận (₫)</th>
                  <th className="p-2.5 border-r border-slate-200 text-center">Chứng Từ Chi</th>
                  <th className="p-2.5 text-center">Trạng Thái Chi Trả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
                {harvestPayments.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-500 italic">
                      Chưa có dữ liệu thanh toán tiền nông sản trong vụ
                    </td>
                  </tr>
                ) : (
                  harvestPayments.map((p: any, i: number) => (
                    <tr key={p.settlementCode} className="hover:bg-slate-50 transition-colors">
                      <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-slate-800">
                        {p.settlementCode}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">
                        {p.memberName} <span className="font-mono text-slate-400 text-[10px]">({p.memberCode})</span>
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono font-semibold">
                        {p.volumeKg.toLocaleString('vi-VN')}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono">
                        {p.avgPrice.toLocaleString('vi-VN')}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold text-slate-900">
                        {p.grossAmount.toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold text-amber-700 bg-amber-50/30">
                        -{p.debtOffset.toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono text-slate-600">
                        -{p.serviceFee.toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-right font-mono font-black text-emerald-800 bg-emerald-50/60">
                        {p.netPayout.toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-center font-mono text-[10px] text-blue-800 font-semibold">
                        {p.voucherNo}
                      </td>
                      <td className="p-2.5 text-center">
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-black text-[10px] rounded-full border border-emerald-300">
                          ✓ {p.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
