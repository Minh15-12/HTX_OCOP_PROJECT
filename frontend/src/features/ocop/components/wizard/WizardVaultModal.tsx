import React from 'react';
import { FolderOpen, X, Search, Loader2 } from 'lucide-react';
import type { UploadedEvidence } from './wizardTypes';

interface WizardVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  vaultSearch: string;
  onSearchChange: (val: string) => void;
  isLoadingVault: boolean;
  vaultEvidences: any[];
  evidences: UploadedEvidence[];
  selectedVaultIds: string[];
  onToggleSelectId: (id: string) => void;
  onAttach: () => void;
}

export const WizardVaultModal: React.FC<WizardVaultModalProps> = ({
  isOpen,
  onClose,
  vaultSearch,
  onSearchChange,
  isLoadingVault,
  vaultEvidences,
  evidences,
  selectedVaultIds,
  onToggleSelectId,
  onAttach,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-slide-in-up flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-black">
              <FolderOpen className="w-4.5 h-4.5" />
            </div>
            <div>
              <h4 className="font-black text-sm text-slate-900">Kho Minh chứng Số hóa của Hợp tác xã</h4>
              <p className="text-[11px] text-slate-500">
                Tích chọn các tài liệu, hồ sơ kiểm định hoặc chứng nhận để đính kèm vào hồ sơ OCOP hiện tại.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Tìm kiếm tài liệu trong kho theo tên hoặc tiêu chí..."
            value={vaultSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
          {isLoadingVault ? (
            <div className="py-8 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span className="text-xs">Đang tải danh sách kho minh chứng số...</span>
            </div>
          ) : vaultEvidences.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Kho minh chứng số chưa có tài liệu nào phù hợp.
            </div>
          ) : (
            vaultEvidences
              .filter((item) => (item.title || item.name || '').toLowerCase().includes(vaultSearch.toLowerCase()))
              .map((item) => {
                const isSelected = selectedVaultIds.includes(item.id);
                const isAlreadyInDossier = evidences.some((e) => e.id === item.id);

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (!isAlreadyInDossier) onToggleSelectId(item.id);
                    }}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isAlreadyInDossier
                        ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                        : isSelected
                          ? 'bg-emerald-50 border-emerald-500 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected || isAlreadyInDossier}
                        disabled={isAlreadyInDossier}
                        onChange={() => {}}
                        className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <div>
                        <div className="font-bold text-xs text-slate-900 leading-snug">
                          {item.title || item.name}
                        </div>
                        <div className="text-[10.5px] text-slate-500 flex items-center gap-2 font-mono">
                          <span>Mã: {item.id}</span>
                          <span>&bull;</span>
                          <span>
                            SHA-256: {(item.current_version?.checksum || item.checksum || 'SHA256').slice(0, 16)}...
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {isAlreadyInDossier ? (
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-200 px-2 py-0.5 rounded">
                          Đã có trong hồ sơ
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                          Khả dụng
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t">
          <span className="text-xs text-slate-600">
            Đã chọn <strong>{selectedVaultIds.length}</strong> tài liệu
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={selectedVaultIds.length === 0}
              onClick={onAttach}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              Đính kèm vào hồ sơ ({selectedVaultIds.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
