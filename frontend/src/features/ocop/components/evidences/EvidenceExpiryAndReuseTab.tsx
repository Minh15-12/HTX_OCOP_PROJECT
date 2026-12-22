import React from 'react';
import {
  AlertTriangle,
  Clock,
  RefreshCw,
  Archive,
  FolderPlus,
  Eye,
  CheckCircle2,
} from 'lucide-react';
import { formatDate } from '@/utils/formatters';
import { EvidenceRecord } from './evidenceTypes';

interface EvidenceExpiryAndReuseTabProps {
  allEvidences: EvidenceRecord[];
  canUpload: boolean;
  canReplace: boolean;
  onSelectRecord: (item: EvidenceRecord) => void;
  onOpenReplaceVersion: (item: EvidenceRecord) => void;
  onOpenAttachToDossier: (item: EvidenceRecord) => void;
}

export const EvidenceExpiryAndReuseTab: React.FC<EvidenceExpiryAndReuseTabProps> = ({
  allEvidences,
  canUpload,
  canReplace,
  onSelectRecord,
  onOpenReplaceVersion,
  onOpenAttachToDossier,
}) => {
  const trackedExpiry = allEvidences
    .filter((e) => Boolean(e.validTo))
    .sort((a, b) => (a.daysUntilExpiry ?? 99999) - (b.daysUntilExpiry ?? 99999));

  const sharedVaultItems = allEvidences.filter((e) => e.isSharedVault);

  return (
    <div className="p-5 space-y-6">
      {/* Section 1: Expiry & Renewal Schedule */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Lịch Kiểm soát Hiệu lực & Gia hạn Chứng nhận / Phiếu Lab ({trackedExpiry.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi hạn giấy ATTP, VietGAP, phiếu kiểm nghiệm ISO 17025 (≤12 tháng) và gia hạn bằng phiên bản mới không mất lịch sử.
            </p>
          </div>
        </div>

        {trackedExpiry.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Chưa có tài liệu nào khai báo ngày hết hiệu lực (<code className="font-mono">valid_to</code>). Hãy cập nhật hạn hiệu lực trong phần Chỉnh sửa thuộc tính để hệ thống tự cảnh báo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-[10.5px] font-bold text-slate-500 uppercase">
                  <th className="py-2.5 px-4">Tài liệu minh chứng</th>
                  <th className="py-2.5 px-3">Ngày cấp</th>
                  <th className="py-2.5 px-3">Ngày hết hạn</th>
                  <th className="py-2.5 px-3">Tình trạng hiệu lực</th>
                  <th className="py-2.5 px-4 text-right">Hành động gia hạn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trackedExpiry.map((item) => {
                  const days = item.daysUntilExpiry;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 break-words">{item.name}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {item.isSharedVault ? 'Kho dùng chung HTX' : `Hồ sơ ${item.dossierCode}`}
                          {item.legalReference ? ` • ${item.legalReference}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {item.validFrom ? formatDate(item.validFrom) : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-800">
                        {formatDate(item.validTo)}
                      </td>
                      <td className="py-3 px-3">
                        {item.expiryStatus === 'EXPIRED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-extrabold">
                            <AlertTriangle className="w-3 h-3" />
                            Quá hạn {typeof days === 'number' ? `${Math.abs(days)} ngày` : ''}
                          </span>
                        ) : item.expiryStatus === 'EXPIRING_SOON' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10.5px] font-extrabold">
                            <Clock className="w-3 h-3" />
                            Còn {days ?? '≤30'} ngày
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Còn {days} ngày
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectRecord(item)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Xem tài liệu"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canReplace && (
                            <button
                              type="button"
                              onClick={() => onOpenReplaceVersion(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Gia hạn (v{(item.versionsCount || 1) + 1})
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Shared Cooperative Vault & Multi-Dossier Reuse */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Archive className="w-4 h-4 text-indigo-600" />
            Kho Pháp lý Dùng chung HTX & Tái sử dụng Đa Hồ sơ ({sharedVaultItems.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Lưu trữ một lần các tài liệu pháp lý của HTX (ĐK HTX, ATTP, VietGAP, BCTC TT 71/2024...) và gắn nhanh vào nhiều Hồ sơ OCOP khác nhau (tự động ánh xạ chỉ tiêu theo <code className="font-mono">semantic_tag</code>).
          </p>
        </div>

        {sharedVaultItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Chưa có tài liệu nào trong Kho Pháp lý Dùng chung HTX. Khi tải lên tài liệu, chọn nơi lưu trữ là <strong>"Kho dùng chung HTX"</strong> để dùng chung cho mọi sản phẩm OCOP.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-[10.5px] font-bold text-slate-500 uppercase">
                  <th className="py-2.5 px-4">Tài liệu Kho dùng chung</th>
                  <th className="py-2.5 px-3">Tag ngữ nghĩa & Căn cứ</th>
                  <th className="py-2.5 px-3">Mức độ tái sử dụng</th>
                  <th className="py-2.5 px-4 text-right">Đính kèm vào Hồ sơ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sharedVaultItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 break-words">{item.name}</div>
                      <div className="text-[10.5px] text-slate-500 font-mono">
                        {item.format} • {item.size} • v{item.versionsCount || 1}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {item.semanticTag ? (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-bold">
                          #{item.semanticTag}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-[10.5px]">Chưa gắn tag</span>
                      )}
                      {item.legalReference && (
                        <div className="text-[10.5px] text-slate-600 mt-0.5">{item.legalReference}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-800">
                        {item.reusedCount || 0} hồ sơ OCOP
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectRecord(item)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Xem chi tiết"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canUpload && (
                          <button
                            type="button"
                            onClick={() => onOpenAttachToDossier(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            Gắn vào Hồ sơ OCOP
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
