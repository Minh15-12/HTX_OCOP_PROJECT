import React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { IcsPolicyConfigForm } from '../../catalog/IcsPolicyConfigForm';

interface IcsPolicySettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  canEdit: boolean;
  onPolicyApplied?: () => void;
}

export const IcsPolicySettingsDrawer: React.FC<IcsPolicySettingsDrawerProps> = ({
  isOpen,
  onClose,
  canEdit,
  onPolicyApplied,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-2xl bg-slate-50 h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Quy Chế &amp; Ngưỡng Phân Luồng ICS (Xanh – Vàng – Đỏ)
              </h3>
              <p className="text-[11px] text-slate-500">
                Điều chỉnh động theo đặc thù địa hình, nhà màng và quy chế của HTX
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt ngưỡng ICS"
            className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <IcsPolicyConfigForm
            canEdit={canEdit}
            compact
            onSavedAndRecalculated={() => {
              onPolicyApplied?.();
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};
