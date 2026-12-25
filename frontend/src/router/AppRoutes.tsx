import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { GuestRoute } from './GuestRoute';
import { ProtectedRoute } from './ProtectedRoute';
import { AuthLayout } from '@/layouts/AuthLayout';
import { AppLayout } from '@/layouts/AppLayout';

// Lazy loading pages for optimized bundle size & code splitting
const LoginPage = lazy(() => import('@/features/auth/pages/LoginPage').then(m => ({ default: m.LoginPage })));
const ForgotPasswordPage = lazy(() => import('@/features/auth/pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('@/features/auth/pages/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const DashboardPage = lazy(() => import('@/features/dashboard/pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const MembersPage = lazy(() => import('@/features/members/pages/MembersPage').then(m => ({ default: m.MembersPage })));
const CapitalPage = lazy(() => import('@/features/members/pages/CapitalPage').then(m => ({ default: m.CapitalPage })));
const ProfitPage = lazy(() => import('@/features/members/pages/ProfitPage').then(m => ({ default: m.ProfitPage })));
const MeetingsPage = lazy(() => import('@/features/members/pages/MeetingsPage').then(m => ({ default: m.MeetingsPage })));
const CoopProfilePage = lazy(() => import('@/features/members/pages/CoopProfilePage').then(m => ({ default: m.CoopProfilePage })));
const FarmPlotsPage = lazy(() => import('@/features/agriculture/pages/FarmPlotsPage').then(m => ({ default: m.FarmPlotsPage })));
const CropSeasonsPage = lazy(() => import('@/features/agriculture/pages/CropSeasonsPage').then(m => ({ default: m.CropSeasonsPage })));
const FarmingLogsPage = lazy(() => import('@/features/agriculture/pages/FarmingLogsPage').then(m => ({ default: m.FarmingLogsPage })));
const FieldLogEntryPage = lazy(() => import('@/features/agriculture/pages/FieldLogEntryPage').then(m => ({ default: m.FieldLogEntryPage })));
const HarvestsPage = lazy(() => import('@/features/agriculture/pages/HarvestsPage').then(m => ({ default: m.HarvestsPage })));
const AgrochemicalCatalogPage = lazy(() => import('@/features/agriculture/pages/AgrochemicalCatalogPage').then(m => ({ default: m.AgrochemicalCatalogPage })));
const LotTraceabilityPage = lazy(() => import('@/features/agriculture/pages/LotTraceabilityPage').then(m => ({ default: m.LotTraceabilityPage })));
const PublicTraceabilityPage = lazy(() => import('@/features/agriculture/pages/PublicTraceabilityPage').then(m => ({ default: m.PublicTraceabilityPage })));
const ProductsPage = lazy(() => import('@/features/inventory/pages/ProductsPage').then(m => ({ default: m.ProductsPage })));
const MaterialsPage = lazy(() => import('@/features/inventory/pages/MaterialsPage').then(m => ({ default: m.MaterialsPage })));
const ToolDetailPage = lazy(() => import('@/features/inventory/pages/ToolDetailPage').then(m => ({ default: m.ToolDetailPage })));
const CriteriaPage = lazy(() => import('@/features/ocop/pages/CriteriaPage').then(m => ({ default: m.CriteriaPage })));
const DossiersPage = lazy(() => import('@/features/ocop/pages/DossiersPage').then(m => ({ default: m.DossiersPage })));
const DossierDetailPage = lazy(() => import('@/features/ocop/pages/DossierDetailPage').then(m => ({ default: m.DossierDetailPage })));
const CreateDossierWizardPage = lazy(() => import('@/features/ocop/pages/CreateDossierWizardPage').then(m => ({ default: m.CreateDossierWizardPage })));
const EvidencesPage = lazy(() => import('@/features/ocop/pages/EvidencesPage').then(m => ({ default: m.EvidencesPage })));
const EvaluationsPage = lazy(() => import('@/features/ocop/pages/EvaluationsPage').then(m => ({ default: m.EvaluationsPage })));
const DecisionsPage = lazy(() => import('@/features/ocop/pages/DecisionsPage').then(m => ({ default: m.DecisionsPage })));
const OcopReportsPage = lazy(() => import('@/features/ocop/pages/OcopReportsPage').then(m => ({ default: m.OcopReportsPage })));
const FinancePage = lazy(() => import('@/features/finance/pages/FinancePage').then(m => ({ default: m.FinancePage })));
const ReportsPage = lazy(() => import('@/features/system/pages/ReportsPage').then(m => ({ default: m.ReportsPage })));
const AuditPage = lazy(() => import('@/features/system/pages/AuditPage').then(m => ({ default: m.AuditPage })));
const SystemSettingsPage = lazy(() => import('@/features/system/pages/SystemSettingsPage').then(m => ({ default: m.SystemSettingsPage })));

import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

const PageLoader: React.FC = () => (
  <div className="flex items-center justify-center min-h-[400px] w-full p-8">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" role="status" aria-label="Đang tải trang"></div>
      <span className="text-xs font-semibold text-slate-500">Đang tải trang...</span>
    </div>
  </div>
);

export const AppRoutes: React.FC = () => {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
        {/* Guest Auth Routes */}
        <Route path="/login" element={<Navigate to="/auth/login" replace />} />
        <Route element={<GuestRoute />}>
          <Route element={<AuthLayout />}>
            <Route path="/auth/login" element={<LoginPage />} />
            <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
          </Route>
        </Route>

        {/* Public Consumer QR Traceability Routes (No Auth Required) */}
        <Route path="/trace/:lotId" element={<PublicTraceabilityPage />} />
        <Route path="/public/trace/:lotId" element={<PublicTraceabilityPage />} />
        <Route path="/truy-xuat/:lotId" element={<PublicTraceabilityPage />} />

        {/* Protected App Routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* QUẢN LÝ HTX Module */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_BOARD_MEMBER', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AGRICULTURE_OFFICER', 'STOREKEEPER', 'HTX_STAFF', 'OCOP_PREPARER', 'AUDITOR']} />}>
              <Route path="/cooperative" element={<CoopProfilePage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_BOARD_MEMBER', 'HTX_SUPERVISOR', 'HTX_MEMBER']} />}>
              <Route path="/meetings" element={<MeetingsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'ACCOUNTANT', 'STOREKEEPER', 'AGRICULTURE_OFFICER', 'AUDITOR']} />}>
              <Route path="/members" element={<MembersPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT']} />}>
              <Route path="/capital" element={<CapitalPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AUDITOR', 'HTX_MEMBER']} />}>
              <Route path="/profit-distribution" element={<ProfitPage />} />
              <Route path="/profit" element={<ProfitPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AUDITOR']} />}>
              <Route path="/finance" element={<FinancePage />} />
              <Route path="/finance/*" element={<FinancePage />} />
            </Route>

            {/* Agriculture Production Module */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER', 'HTX_MEMBER', 'OCOP_PREPARER']} />}>
              <Route path="/agriculture/plots" element={<FarmPlotsPage />} />
              <Route path="/agriculture/seasons" element={<CropSeasonsPage />} />
              <Route path="/agriculture/logs" element={<FarmingLogsPage />} />
              <Route path="/agriculture/field-entry" element={<FieldLogEntryPage />} />
              <Route path="/agriculture/harvests" element={<HarvestsPage />} />
              <Route path="/agriculture/lots/:id/traceability" element={<LotTraceabilityPage />} />
            </Route>
            {/* Kho Tri thức Nông dược & Phòng Thí Nghiệm Phối trộn (Phương án A: Quản trị / Kỹ sư / BKS) */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER']} />}>
              <Route path="/agriculture/agrochemical-catalog" element={<AgrochemicalCatalogPage />} />
            </Route>

            {/* Inventory & Products Module */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'STOREKEEPER', 'ACCOUNTANT', 'AGRICULTURE_OFFICER', 'AUDITOR']} />}>
              <Route path="/inventory/materials" element={<MaterialsPage />} />
              <Route path="/tools/:serial" element={<ToolDetailPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'STOREKEEPER', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'HTX_MEMBER', 'OCOP_PREPARER']} />}>
              <Route path="/inventory/products" element={<ProductsPage />} />
            </Route>

            {/* OCOP Digital Suite Module */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'HTX_MEMBER', 'OCOP_PREPARER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER', 'EVALUATOR', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'AUTHORITY', 'CRITERIA_ADMIN']} />}>
              <Route path="/ocop/criteria" element={<CriteriaPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'OCOP_PREPARER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER', 'EVALUATOR', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'AUTHORITY', 'AUDITOR']} />}>
              <Route path="/ocop/dossiers" element={<DossiersPage />} />
              <Route path="/ocop/dossiers/:id" element={<DossierDetailPage />} />
              <Route path="/ocop/reports" element={<OcopReportsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'OCOP_PREPARER']} />}>
              <Route path="/ocop/dossiers/new" element={<CreateDossierWizardPage />} />
              <Route path="/ocop/dossiers/create" element={<CreateDossierWizardPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'OCOP_PREPARER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER', 'EVALUATOR', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY']} />}>
              <Route path="/ocop/evidences" element={<EvidencesPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'CHAIRMAN', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'EVALUATOR', 'AUTHORITY']} />}>
              <Route path="/ocop/evaluation" element={<EvaluationsPage />} />
              <Route path="/ocop/decisions" element={<DecisionsPage />} />
            </Route>

            {/* System & Audit Modules */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'OCOP_PREPARER', 'COUNCIL_CHAIR', 'COUNCIL_SECRETARY', 'AUTHORITY', 'CRITERIA_ADMIN', 'AUDITOR', 'REPORT_VIEWER']} />}>
              <Route path="/reports" element={<ReportsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_SUPERVISOR', 'AUDITOR']} />}>
              <Route path="/audit" element={<AuditPage />} />
              <Route path="/system/audit" element={<AuditPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER']} />}>
              <Route path="/system/settings" element={<SystemSettingsPage />} />
              <Route path="/settings" element={<Navigate to="/system/settings" replace />} />
            </Route>
          </Route>
        </Route>

        {/* Default Fallback */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      </Suspense>
    </ErrorBoundary>
  );
};
