import React, { useRef, useState, useEffect } from 'react';
import { QrCode, X, ExternalLink, Printer, Download, FileSpreadsheet } from 'lucide-react';
import type { Gs1LotItem } from '@/types/agriculture';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { QrCodeSvg } from '../QrCodeSvg';

interface LotQrModalProps {
  lot: Gs1LotItem | null;
  onClose: () => void;
}

export const LotQrModal: React.FC<LotQrModalProps> = ({ lot, onClose }) => {
  const qrCardRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!lot) return null;

  const publicUrl = `${window.location.origin}/trace/${lot.lot_code}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
            <QrCode className="w-5 h-5 text-emerald-700" />
            Tem Nhãn QR Truy Xuất GS1 Digital Link
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          ref={qrCardRef}
          data-pdf-container="true"
          className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center space-y-3"
        >
          <div className="inline-block p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
            <QrCodeSvg value={publicUrl} size={160} />
          </div>

          <div>
            <p className="font-mono font-black text-slate-900 text-sm break-words">{lot.lot_code}</p>
            <p className="text-xs text-slate-500 mt-0.5 break-words">{lot.season_name} • {lot.plot_code}</p>
            <p className="text-xs text-emerald-700 font-bold mt-1">
              Khối lượng: {(lot.remaining_quantity ?? lot.quantity).toLocaleString('vi-VN')} kg
            </p>
          </div>

          <div className="text-[11px] text-slate-500 font-mono break-all bg-white p-2 rounded-lg border border-slate-200">
            {publicUrl}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-center pt-2 border-t border-slate-100 gap-2">
          <a
            href={`/trace/${encodeURIComponent(lot.lot_code)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-800 font-bold"
          >
            Xem trang công khai <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              title="In tem nhãn QR trực tiếp"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In tem</span>
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={async () => {
                if (!qrCardRef.current) return;
                try {
                  setIsExportingPdf(true);
                  await exportPdfFromElement(
                    qrCardRef.current,
                    `Tem_QR_${lot.lot_code}.pdf`,
                    { format: 'a4', orientation: 'portrait' }
                  );
                } finally {
                  setIsExportingPdf(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
              title="Tải tem nhãn QR dạng PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void exportSheetsToExcel(
                  [
                    {
                      name: 'Lot_QR',
                      rows: [
                        ['MÃ LÔ GS1', 'MÙA VỤ', 'THỬA ĐẤT', 'KHỐI LƯỢNG (KG)', 'TRẠNG THÁI', 'LINK TRUY XUẤT'],
                        [
                          lot.lot_code,
                          lot.season_name || '',
                          lot.plot_code || '',
                          lot.remaining_quantity ?? lot.quantity,
                          lot.status,
                          publicUrl,
                        ],
                      ],
                    },
                  ],
                  `Lot_${lot.lot_code}.xlsx`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              title="Tải bảng kê thông tin lô ra Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Tải Excel</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
