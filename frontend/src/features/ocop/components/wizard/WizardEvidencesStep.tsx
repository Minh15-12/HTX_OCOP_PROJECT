import React from 'react';
import {
  FileCheck,
  Camera,
  Plus,
  Upload,
  Eye,
  Trash2,
  ChevronRight,
  Sparkles,
  FolderOpen,
  CheckCircle2,
  X,
} from 'lucide-react';
import { UploadedEvidence, WizardFormData } from './wizardTypes';
import { ALL_INDICATORS, CriteriaGroup } from '../../data/ocopQd148Data';
import { LiveEvidenceDocumentViewer } from '../evidences/LiveEvidenceDocumentViewer';
import { useWizardEvidences } from './useWizardEvidences';
import { WizardExtractModal } from './WizardExtractModal';
import { WizardVaultModal } from './WizardVaultModal';

interface WizardEvidencesStepProps {
  evidences: UploadedEvidence[];
  criteriaGroups?: CriteriaGroup[];
  onAddEvidence: (newEv: UploadedEvidence | UploadedEvidence[]) => void;
  onDeleteEvidence: (id: string) => void;
  formData?: WizardFormData;
  onNext: () => void;
  onBack: () => void;
}

export const WizardEvidencesStep: React.FC<WizardEvidencesStepProps> = ({
  evidences,
  criteriaGroups,
  onAddEvidence,
  onDeleteEvidence,
  formData,
  onNext,
  onBack,
}) => {
  const activeIndicators = React.useMemo(() => {
    const flat = criteriaGroups?.flatMap((g) => g.indicators) ?? [];
    return flat.length > 0 ? flat : ALL_INDICATORS;
  }, [criteriaGroups]);

  const vm = useWizardEvidences({
    evidences,
    onAddEvidence,
    formData,
    defaultIndicatorCode: activeIndicators[0]?.code,
    criteriaGroups,
  });

  React.useEffect(() => {
    if (
      activeIndicators.length > 0 &&
      !activeIndicators.some((ind) => ind.code === vm.uploadCriterion)
    ) {
      vm.setUploadCriterion(activeIndicators[0].code);
    }
  }, [activeIndicators, vm.uploadCriterion, vm.setUploadCriterion]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in relative">
      {vm.notification && (
        <div className="p-3 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{vm.notification.message}</span>
          </div>
          <button type="button" onClick={() => vm.setNotification(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b pb-4">
        <div>
          <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-emerald-600" /> 3. Quản lý Kho Minh chứng Số hóa &amp; Mã băm SHA-256
          </h3>
          <p className="text-[11.5px] text-slate-500 mt-0.5">
            Trích xuất trực tiếp dữ liệu từ HTX (Vùng trồng PUC, Xã viên, Lao động, PHI VietGAP), chọn từ Kho số hoặc tải lên tệp mới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => vm.setIsExtractModalOpen(true)}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer ring-2 ring-emerald-500/20"
            title="Trích xuất tự động dữ liệu nội bộ HTX thành văn bản hành chính số"
          >
            <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
            <span>Trích xuất từ HTX</span>
          </button>

          <button
            type="button"
            onClick={() => vm.setIsVaultModalOpen(true)}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl border border-slate-300 flex items-center gap-1.5 transition-all cursor-pointer"
            title="Chọn các tài liệu đã lưu trữ trong Kho minh chứng số"
          >
            <FolderOpen className="w-4 h-4 text-emerald-700" />
            <span>Chọn từ Kho số</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vm.setSimulatedCameraActive(true);
              vm.setIsUploading(true);
            }}
            className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-300 flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <Camera className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Chụp Camera</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vm.setSimulatedCameraActive(false);
              vm.setIsUploading(!vm.isUploading);
            }}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tải lên tệp</span>
          </button>
        </div>
      </div>

      {vm.isUploading && (
        <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-3 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
              {vm.simulatedCameraActive ? (
                <Camera className="w-4 h-4 text-emerald-700" />
              ) : (
                <Upload className="w-4 h-4 text-emerald-700" />
              )}
              {vm.simulatedCameraActive ? 'Chụp ảnh thực địa từ thiết bị' : 'Tải lên tệp minh chứng mới'}
            </span>
            <button
              type="button"
              onClick={() => vm.setIsUploading(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Hủy
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tên tài liệu minh chứng:</label>
              <input
                type="text"
                placeholder="VD: Phiếu kiểm tra dư lượng thuốc BVTV trước thu hoạch"
                value={vm.uploadTitle}
                onChange={(e) => vm.setUploadTitle(e.target.value)}
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Gắn với chỉ tiêu OCOP:</label>
              <select
                value={vm.uploadCriterion}
                onChange={(e) => vm.setUploadCriterion(e.target.value)}
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                {activeIndicators.map((ind) => (
                  <option key={ind.code} value={ind.code}>
                    {ind.code} - {ind.criterionName}
                    {ind.isMandatory ? ' (*)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {vm.simulatedCameraActive ? (
            <div className="p-3 bg-white border border-emerald-300 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-emerald-600 animate-pulse" />
                <span className="text-xs font-bold text-slate-800">
                  Chọn hoặc chụp ảnh hiện trường thật từ thiết bị (.jpg, .png)
                </span>
              </div>
              <input
                ref={vm.cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => vm.handleRealFileSelect(e, true)}
              />
              <button
                type="button"
                onClick={() => vm.cameraInputRef.current?.click()}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Chụp / Chọn ảnh
              </button>
            </div>
          ) : (
            <div className="p-4 border-2 border-dashed border-emerald-300 rounded-xl bg-white text-center space-y-2">
              <Upload className="w-6 h-6 text-emerald-600 mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                Chọn tệp PDF, JPG, PNG từ thiết bị để đính kèm vào hồ sơ OCOP
              </p>
              <input
                ref={vm.fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(e) => vm.handleRealFileSelect(e, false)}
              />
              <button
                type="button"
                onClick={() => vm.fileInputRef.current?.click()}
                className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Chọn tệp &amp; Đính kèm
              </button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10.5px]">
            <tr>
              <th className="px-3 py-2.5">STT</th>
              <th className="px-3 py-2.5">Tên minh chứng</th>
              <th className="px-3 py-2.5">Nguồn tài liệu</th>
              <th className="px-3 py-2.5">Chỉ tiêu OCOP</th>
              <th className="px-3 py-2.5">Mã băm SHA-256</th>
              <th className="px-3 py-2.5 text-center">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Xem &amp; Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
            {evidences.map((ev, idx) => (
              <tr key={ev.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="px-3 py-2.5 font-mono text-slate-400">{String(idx + 1).padStart(2, '0')}</td>
                <td className="px-3 py-2.5">
                  <div className="font-bold text-slate-900 leading-snug">{ev.title}</div>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {ev.fileName} ({ev.fileSize})
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {ev.sourceType === 'AUTO_EXTRACTED' ? (
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold rounded-md border border-emerald-300 inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-600" /> Trích xuất HTX
                    </span>
                  ) : ev.sourceType === 'VAULT_PICK' ? (
                    <span className="px-2 py-0.5 bg-sky-100 text-sky-800 text-[10px] font-extrabold rounded-md border border-sky-300 inline-flex items-center gap-1">
                      <FolderOpen className="w-3 h-3 text-sky-600" /> Kho minh chứng
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded-md border border-slate-200">
                      Tải lên trực tiếp
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {ev.criterionCode}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-mono text-[10px] text-slate-500" title={ev.sha256}>
                  <span className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                    {ev.sha256.slice(0, 14)}...{ev.sha256.slice(-8)}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center">
                  <span className="pill-badge pill-green text-[10px] font-black">{ev.status}</span>
                </td>
                <td className="px-3 py-2.5 text-right space-x-1.5">
                  <button
                    type="button"
                    onClick={() => vm.setPreviewingEvidence(ev)}
                    className="p-1.5 text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer border border-emerald-200"
                    title="Xem chi tiết tài liệu (Bảng biểu, In, Xuất Excel)"
                  >
                    <Eye className="w-4 h-4 inline" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvidence(ev.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Xóa minh chứng khỏi hồ sơ"
                  >
                    <Trash2 className="w-4 h-4 inline" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <WizardExtractModal
        isOpen={vm.isExtractModalOpen}
        onClose={() => vm.setIsExtractModalOpen(false)}
        extractionSources={vm.extractionSources}
        evidences={evidences}
        onExtract={vm.handleExtractFromHTX}
      />

      <WizardVaultModal
        isOpen={vm.isVaultModalOpen}
        onClose={() => vm.setIsVaultModalOpen(false)}
        vaultSearch={vm.vaultSearch}
        onSearchChange={vm.setVaultSearch}
        isLoadingVault={vm.isLoadingVault}
        vaultEvidences={vm.vaultEvidences}
        evidences={evidences}
        selectedVaultIds={vm.selectedVaultIds}
        onToggleSelectId={(id) =>
          vm.setSelectedVaultIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
        }
        onAttach={vm.handleAttachFromVault}
      />

      {vm.previewingEvidence && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 animate-fade-in">
          <div className="max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col animate-slide-in-up">
            <LiveEvidenceDocumentViewer
              evidence={{
                id: vm.previewingEvidence.id,
                title: vm.previewingEvidence.title,
                criterionCode: vm.previewingEvidence.criterionCode,
                category: vm.previewingEvidence.category,
                fileName: vm.previewingEvidence.fileName,
                fileSize: vm.previewingEvidence.fileSize,
                sha256: vm.previewingEvidence.sha256,
                checksum: vm.previewingEvidence.sha256,
                status: vm.previewingEvidence.status,
                uploadedAt: vm.previewingEvidence.uploadedAt,
                sourceType: vm.previewingEvidence.sourceType,
                extractedType: vm.previewingEvidence.extractedType,
                extractedData: vm.previewingEvidence.extractedData,
                previewUrl: vm.previewingEvidence.previewUrl,
                downloadUrl: vm.previewingEvidence.downloadUrl,
              }}
              onClose={() => vm.setPreviewingEvidence(null)}
            />
          </div>
        </div>
      )}

      <div className="flex justify-between pt-4 border-t">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
        >
          Quay lại
        </button>
        <button
          type="button"
          onClick={onNext}
          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          Tiếp tục Bước 4 (Tự chấm điểm) <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
