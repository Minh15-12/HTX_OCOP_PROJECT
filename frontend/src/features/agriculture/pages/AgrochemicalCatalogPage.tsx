import React, { useRef, useState } from 'react';
import {
  FlaskConical,
  Printer,
  Download,
  FileSpreadsheet,
  Loader2,
  BookOpen,
} from 'lucide-react';
import type { AgrochemicalIngredient, CatalogVersion } from '@/types/agriculture';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useToast } from '@/components/ui/ToastNotification';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import {
  useAgrochemicalCatalogData,
  type CatalogTabKey,
} from '../hooks/useAgrochemicalCatalogData';
import { CatalogVersionsTab } from '../components/catalog/CatalogVersionsTab';
import { IngredientsCatalogTab } from '../components/catalog/IngredientsCatalogTab';
import { CatalogVersionImportModal } from '../components/catalog/CatalogVersionImportModal';
import { DraftVersionEditorModal } from '../components/catalog/DraftVersionEditorModal';
import { CatalogVersionDiffModal } from '../components/catalog/CatalogVersionDiffModal';
import { PromoteIngredientModal } from '../components/catalog/PromoteIngredientModal';
import { CompatibilityRulesTab } from '../components/catalog/CompatibilityRulesTab';
import { IcsPolicyConfigForm } from '../components/catalog/IcsPolicyConfigForm';
import { IngredientDetailDrawer } from '../components/catalog/IngredientDetailDrawer';
import { TankMixSimulatorPanel } from '../components/catalog/TankMixSimulatorPanel';
import {
  type MixingGuideExportPayload,
  exportMixingGuideExcel,
  exportMixingGuidePdf,
  printMixingGuide,
} from '../components/catalog/lab/labMixingGuideExport';

export const AgrochemicalCatalogPage: React.FC = () => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);

  const catalog = useAgrochemicalCatalogData();

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [editingDraftVersion, setEditingDraftVersion] = useState<CatalogVersion | null>(null);
  const [selectedIngredient, setSelectedIngredient] = useState<AgrochemicalIngredient | null>(null);
  const [diffVersion, setDiffVersion] = useState<CatalogVersion | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [simulatorExportPayload, setSimulatorExportPayload] = useState<MixingGuideExportPayload | null>(null);

  const handlePrintActiveTab = () => {
    if (catalog.activeTab === 'simulator') {
      if (!simulatorExportPayload) {
        showToast('Hãy chọn ít nhất 1 lọ thuốc để chạy mô phỏng trước khi in Phiếu hướng dẫn pha bình.', 'warning');
        return;
      }
      printMixingGuide(simulatorExportPayload);
      return;
    }
    window.print();
  };

  const handleExportPdf = async () => {
    if (catalog.activeTab === 'simulator') {
      if (!simulatorExportPayload) {
        showToast('Hãy chọn ít nhất 1 lọ thuốc để chạy mô phỏng trước khi tải PDF Phiếu hướng dẫn pha bình.', 'warning');
        return;
      }
      try {
        setIsExportingPdf(true);
        await exportMixingGuidePdf(simulatorExportPayload);
        showToast('Đã tải tệp PDF Phiếu Hướng dẫn Pha bình!', 'success');
      } catch {
        showToast('Chuyển sang chế độ xem trước & In PDF của trình duyệt.', 'warning');
        printMixingGuide(simulatorExportPayload);
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }
    if (!printRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        printRef.current,
        `Kho_Tri_Thuc_BVTV_${catalog.activeTab}_${catalog.selectedDate}.pdf`,
        { format: 'a4', orientation: 'landscape', scale: 2 }
      );
      showToast('Đã tải tệp PDF tài liệu Kho Tri Thức BVTV!', 'success');
    } catch {
      showToast('Chuyển sang chế độ In/Lưu PDF của trình duyệt.', 'warning');
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (catalog.activeTab === 'simulator') {
      if (!simulatorExportPayload) {
        showToast('Hãy chọn ít nhất 1 lọ thuốc để chạy mô phỏng trước khi xuất Excel Phiếu hướng dẫn pha bình.', 'warning');
        return;
      }
      await exportMixingGuideExcel(simulatorExportPayload);
      showToast('Đã xuất tệp Excel Phiếu Hướng dẫn Pha bình!', 'success');
      return;
    }
    catalog.handleExportExcelByActiveTab();
  };

  return (
    <div className="space-y-6 pb-20 text-slate-800">
      {/* Header & R-SYS-011 Multi-Modal Export (theo đúng tab đang mở) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-black text-slate-900">
                Kho Tri Thức Nông Dược &amp; Tương Kỵ Tank-Mix (Có Phiên Bản)
              </h1>
              {catalog.activePublishedVersion && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-900 font-mono text-[11px] font-black">
                  <BookOpen className="w-3 h-3" />
                  {catalog.activePublishedVersion.version_code}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tra cứu theo thời gian thực tại ngày sử dụng • {activeCooperative?.legal_name || 'Hợp tác xã'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handlePrintActiveTab}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>In tài liệu</span>
          </button>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-emerald-700" />}
            <span>Tải PDF (.pdf)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Tải Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white rounded-t-2xl border-b border-slate-200 px-3 pt-2 flex gap-2 overflow-x-auto print:hidden">
        {[
          { key: 'versions', label: `Phiên bản Thông tư (${catalog.versions.length})` },
          { key: 'ingredients', label: `Hoạt chất hợp chuẩn & Cấm (${catalog.ingredients.length})` },
          { key: 'rules', label: `Ma trận Tương kỵ Tank-Mix (${catalog.rules.length})` },
          { key: 'simulator', label: 'Mô phỏng Phối trộn (Simulator)' },
          { key: 'ics_policy', label: 'Quy chế & Ngưỡng Hậu kiểm ICS' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => catalog.setActiveTab(t.key as CatalogTabKey)}
            className={`px-4 py-3 border-b-2 text-xs font-bold whitespace-nowrap cursor-pointer transition ${
              catalog.activeTab === t.key
                ? 'border-emerald-700 text-emerald-800 bg-emerald-50/50 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div ref={printRef} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        {catalog.activeTab === 'versions' && (
          <CatalogVersionsTab
            versions={catalog.versions}
            isLoading={catalog.versionsLoading}
            error={catalog.versionsError}
            isGlobalCatalogAdmin={catalog.isGlobalCatalogAdmin}
            busyVersionId={catalog.busyVersionId}
            onOpenCreateModal={() => setIsImportOpen(true)}
            onOpenDraftEditor={(ver) => setEditingDraftVersion(ver)}
            onOpenDiffModal={(ver) => setDiffVersion(ver)}
            onInspectIngredients={catalog.handleInspectVersionIngredients}
            onPublishVersion={catalog.handlePublishVersion}
            onToggleSchedule={catalog.handleToggleScheduleVersion}
            onDeleteDraft={catalog.handleDeleteDraftVersion}
            onUploadDocument={catalog.handleUploadVersionDocument}
            onDownloadDocument={catalog.handleDownloadVersionDocument}
            onGoToCoopDictionary={() => catalog.setActiveTab('ingredients')}
          />
        )}

        {catalog.activeTab === 'ingredients' && (
          <IngredientsCatalogTab
            ingredients={catalog.ingredients}
            filteredIngredients={catalog.filteredIngredients}
            isLoading={catalog.ingredientsLoading}
            error={catalog.ingredientsError}
            resolvedVersion={catalog.resolvedCatalogVersion}
            pinnedVersionId={catalog.pinnedVersionId}
            selectedDate={catalog.selectedDate}
            onChangeDate={catalog.setSelectedDate}
            onClearPinnedVersion={catalog.handleClearPinnedVersion}
            search={catalog.search}
            onChangeSearch={catalog.setSearch}
            statusFilter={catalog.statusFilter}
            onChangeStatusFilter={catalog.setStatusFilter}
            categoryFilter={catalog.categoryFilter}
            onChangeCategoryFilter={catalog.setCategoryFilter}
            scopeFilter={catalog.scopeFilter}
            onChangeScopeFilter={catalog.setScopeFilter}
            warehouseAudit={catalog.warehouseAudit}
            canManageCoop={catalog.canManageCoop}
            onOpenPromoteModal={() => setIsPromoteOpen(true)}
            onSelectIngredient={(ing) => setSelectedIngredient(ing)}
            onRefresh={catalog.refreshAll}
          />
        )}

        {catalog.activeTab === 'rules' && (
          <>
            {catalog.rulesLoading ? (
              <div className="h-40 bg-slate-100 rounded-xl animate-pulse" />
            ) : catalog.rulesError ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {(catalog.rulesError as any)?.message || 'Không thể tải danh sách quy tắc tương kỵ Tank-Mix.'}
              </div>
            ) : (
              <CompatibilityRulesTab
                rules={catalog.rules}
                ingredients={catalog.ingredients}
                canManageRules={catalog.canManageCoop}
                onRefresh={catalog.refreshAll}
              />
            )}
          </>
        )}

        {catalog.activeTab === 'simulator' && (
          <TankMixSimulatorPanel
            ingredients={catalog.ingredients}
            rules={catalog.rules}
            activeVersion={catalog.activePublishedVersion}
            canManageCoop={catalog.canManageCoop}
            onExportPayloadChange={setSimulatorExportPayload}
          />
        )}

        {catalog.activeTab === 'ics_policy' && (
          <IcsPolicyConfigForm canEdit={catalog.canManageCoop} onSavedAndRecalculated={catalog.refreshAll} />
        )}
      </div>

      <CatalogVersionImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onSuccess={catalog.refreshAll}
      />

      <DraftVersionEditorModal
        version={editingDraftVersion}
        onClose={() => setEditingDraftVersion(null)}
        onUpdated={catalog.refreshAll}
      />

      <CatalogVersionDiffModal
        targetVersion={diffVersion}
        allVersions={catalog.versions}
        onClose={() => setDiffVersion(null)}
      />

      <PromoteIngredientModal
        isOpen={isPromoteOpen}
        existingIngredients={catalog.ingredients}
        onClose={() => setIsPromoteOpen(false)}
        onSuccess={catalog.refreshAll}
      />

      <IngredientDetailDrawer
        ingredient={selectedIngredient}
        rules={catalog.rules}
        linkedMaterials={
          selectedIngredient ? catalog.warehouseAudit?.linked_materials_by_ingredient?.[selectedIngredient.id] || [] : []
        }
        canManageCoop={catalog.canManageCoop}
        onClose={() => setSelectedIngredient(null)}
        onUpdated={catalog.refreshAll}
      />
    </div>
  );
};

export default AgrochemicalCatalogPage;
