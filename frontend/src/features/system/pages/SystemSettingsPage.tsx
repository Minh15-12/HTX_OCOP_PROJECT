import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Settings,
  ShieldCheck,
  Users,
  Building,
  History,
  Database,
  Lock,
  Save,
  Plus,
  RefreshCw,
  FlaskConical,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastNotification';
import { useAuthStore } from '@/stores/authStore';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { tokenStorage } from '@/services/tokenStorage';
import {
  systemService,
  SystemSettings,
  Role,
  PermissionGroup,
  UserItem,
  PasswordResetRequestItem,
} from '@/services/systemService';
import { SystemInfoCard } from '../components/SystemInfoCard';
import { RoleManagementCard } from '../components/RoleManagementCard';
import { RolePermissionMatrixCard } from '../components/RolePermissionMatrixCard';
import { UserManagementCard } from '../components/UserManagementCard';
import { SystemAuditLogCard } from '../components/SystemAuditLogCard';
import { BackupRestoreCard } from '../components/BackupRestoreCard';
import { SecuritySettingsCard } from '../components/SecuritySettingsCard';
import { UserModal } from '../components/UserModal';
import { AdminResetPasswordModal } from '../components/AdminResetPasswordModal';
import { BusinessSettingsCard } from '../components/BusinessSettingsCard';
import { TenantManagementCard } from '../components/TenantManagementCard';
import { IcsPolicySettingsCard } from '../components/IcsPolicySettingsCard';

type TabKey = 'overview' | 'permissions' | 'users' | 'roles' | 'config' | 'business' | 'ics_policy' | 'audit' | 'backup' | 'tenants';

const VALID_TABS: TabKey[] = ['overview', 'permissions', 'users', 'roles', 'config', 'business', 'ics_policy', 'audit', 'backup', 'tenants'];

export const SystemSettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const { user: currentUser, hasRole, hasPermission } = useAuthStore();
  const isSystemAdmin = hasRole(['SYSTEM_ADMIN']);
  const canManageRoles = hasPermission('ROLE.MANAGE');
  const [searchParams] = useSearchParams();
  const { activeCooperative, setCooperative } = useTenantContextStore();
  const initialTab = searchParams.get('tab') as TabKey | null;
  const [activeTab, setActiveTab] = useState<TabKey>(
    initialTab && VALID_TABS.includes(initialTab) && (initialTab !== 'backup' || isSystemAdmin) ? initialTab : 'overview'
  );

  useEffect(() => {
    const tabParam = searchParams.get('tab') as TabKey | null;
    if (tabParam && VALID_TABS.includes(tabParam) && (tabParam !== 'backup' || isSystemAdmin)) {
      setActiveTab(tabParam);
    }
  }, [searchParams, isSystemAdmin]);

  const [settings, setSettings] = useState<SystemSettings>({
    system_name: activeCooperative?.legal_name || 'Hệ thống Quản lý HTX-OCOP',
    managing_unit: activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp',
    default_language: 'Tiếng Việt',
    timezone: '(GMT+07:00) Asia/Ho_Chi_Minh',
    address: 'Trụ sở chính HTX',
    date_format: 'dd/mm/yyyy',
    support_email: 'hotro@htx-ocop.vn',
    support_phone: '1900 1234',
    system_version: 'v1.0.0',
    logo_url: null,
    enable_2fa: false,
    limit_failed_login: true,
    auto_logout_idle: true,
    idle_timeout_minutes: 30,
  });

  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [permissionsGrouped, setPermissionsGrouped] = useState<PermissionGroup[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [pendingResetRequests, setPendingResetRequests] = useState<PasswordResetRequestItem[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // User modal
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<UserItem | null>(null);
  // Admin reset password modal
  const [resetTargetUser, setResetTargetUser] = useState<UserItem | null>(null);
  const [tempPasswordResult, setTempPasswordResult] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  // Role modal
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [newRoleCode, setNewRoleCode] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [isCreatingRole, setIsCreatingRole] = useState(false);

  const handleOpenCreateRole = () => {
    setEditingRole(null);
    setNewRoleCode('');
    setNewRoleName('');
    setNewRoleDesc('');
    setIsRoleModalOpen(true);
  };

  const handleOpenEditRole = (role: Role) => {
    setEditingRole(role);
    setNewRoleCode(role.code);
    setNewRoleName(role.name);
    setNewRoleDesc(role.description || '');
    setIsRoleModalOpen(true);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setIsLoading(true);
    try {
      const [settingRes, roleRes, userRes, permRes, resetReqRes] = await Promise.allSettled([
        systemService.getSettings(),
        systemService.getRoles(),
        systemService.getUsers(),
        systemService.getPermissions(),
        systemService.getPasswordResetRequests(),
      ]);

      if (settingRes.status === 'fulfilled' && settingRes.value) {
        setSettings(prev => ({ ...prev, ...settingRes.value }));
      }
      if (roleRes.status === 'fulfilled' && Array.isArray(roleRes.value) && roleRes.value.length > 0) {
        setRoles(roleRes.value);
        if (!selectedRoleId) setSelectedRoleId(roleRes.value[0].id);
      }
      if (userRes.status === 'fulfilled' && Array.isArray(userRes.value)) {
        setUsers(userRes.value);
      }
      if (permRes.status === 'fulfilled' && permRes.value?.grouped) {
        setPermissionsGrouped(permRes.value.grouped);
      }
      if (resetReqRes.status === 'fulfilled' && Array.isArray(resetReqRes.value)) {
        setPendingResetRequests(resetReqRes.value);
      }
    } catch (err) {
      console.warn('API error, using default state:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSettingChange = (field: keyof SystemSettings, value: any) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      const merged = await systemService.updateSettings(settings);
      const newName = merged.system_name || merged.managing_unit;
      if (newName) {
        const currentCoop = tokenStorage.getCooperative();
        if (currentCoop?.id) {
          setCooperative({
            ...currentCoop,
            legal_name: newName,
            display_name: merged.system_name || settings.system_name || currentCoop.display_name || newName,
            address: merged.address || settings.address || currentCoop.address,
            phone: merged.support_phone || settings.support_phone || currentCoop.phone,
            email: merged.support_email || settings.support_email || currentCoop.email,
            status: currentCoop.status || 'ACTIVE',
          });
        }
      }
      showToast('Cập nhật cài đặt hệ thống thành công!', 'success');
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Không thể lưu cài đặt hệ thống. Vui lòng thử lại!';
      showToast(errorMsg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRolePermissions = async (roleId: string, permissions: string[]) => {
    setIsSaving(true);
    try {
      await systemService.updateRolePermissions(roleId, permissions);
      setRoles(prev => prev.map(r => r.id === roleId ? { ...r, permissions } : r));
      showToast('Cập nhật ma trận phân quyền thành công!', 'success');
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Không thể lưu phân quyền vai trò. Vui lòng thử lại!';
      showToast(errorMsg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveUser = async (formData: any) => {
    setIsSaving(true);
    try {
      if (userToEdit) {
        const updated = await systemService.updateUser(userToEdit.id, formData);
        setUsers(prev => prev.map(u => u.id === userToEdit.id ? { ...u, ...formData, ...updated } : u));
        showToast('Cập nhật người dùng thành công!', 'success');
      } else {
        const created = await systemService.createUser(formData);
        setUsers(prev => [created, ...prev]);
        showToast('Thêm mới người dùng thành công!', 'success');
      }
      setIsUserModalOpen(false);
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Không thể lưu thông tin người dùng. Vui lòng kiểm tra lại!';
      showToast(errorMsg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleUserStatus = async (userId: string) => {
    try {
      const updated = await systemService.toggleUserStatus(userId);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, status: updated?.status || (u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE') } : u));
      showToast('Đã đổi trạng thái tài khoản thành công!', 'success');
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Không thể thay đổi trạng thái tài khoản!';
      showToast(errorMsg, 'error');
    }
  };

  const handleOpenResetPassword = (targetUser: UserItem) => {
    setTempPasswordResult(null);
    setResetTargetUser(targetUser);
  };

  const handleConfirmResetPassword = async (userId: string) => {
    setIsResettingPassword(true);
    try {
      const res = await systemService.resetUserPassword(userId);
      setTempPasswordResult(res.temporary_password);
      setPendingResetRequests(prev => prev.filter(req => req.user_id !== userId));
      showToast('Đã cấp mật khẩu tạm mới thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || err?.response?.data?.message || 'Không thể đặt lại mật khẩu cho tài khoản này!', 'error');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleDismissResetRequest = async (requestId: string) => {
    try {
      await systemService.dismissPasswordResetRequest(requestId);
      setPendingResetRequests(prev => prev.filter(req => req.id !== requestId));
      showToast('Đã đóng yêu cầu khôi phục mật khẩu.', 'info');
    } catch (err: any) {
      showToast(err?.message || err?.response?.data?.message || 'Không thể đóng yêu cầu!', 'error');
    }
  };

  const selectedRole = roles.find(r => r.id === selectedRoleId) || roles[0] || null;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-emerald-600" />
            <h1 className="text-xl font-bold text-slate-800">Cài đặt hệ thống</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Quản lý cấu hình hệ thống, phân quyền, người dùng và các thiết lập chung của Hợp tác xã
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={fetchInitialData}>
            Làm mới
          </Button>
          <Button variant="primary" size="sm" leftIcon={<Save className="w-4 h-4" />} onClick={handleSaveSettings} isLoading={isSaving}>
            Lưu thay đổi
          </Button>
        </div>
      </div>

      {/* Navigation Tabs (filtered by user role permissions) */}
      <div className="border-b border-slate-200 bg-white rounded-t-xl px-3 pt-2 shadow-xs">
        <nav className="flex space-x-2 overflow-x-auto scrollbar-none" aria-label="Tabs">
          {[
            { key: 'overview', label: 'Tổng quan', icon: Building },
            { key: 'tenants', label: 'Mô hình Liên hiệp / Chi nhánh', icon: Building },
            { key: 'config', label: 'Cấu hình nghiệp vụ', icon: Settings },
            { key: 'ics_policy', label: 'Quy chế Hậu kiểm ICS', icon: FlaskConical },
            { key: 'roles', label: 'Vai trò & Phân quyền', icon: ShieldCheck },
            { key: 'users', label: 'Người dùng', icon: Users },
            { key: 'audit', label: 'Nhật ký hệ thống', icon: History },
            ...(isSystemAdmin ? [{ key: 'backup', label: 'Sao lưu & Phục hồi', icon: Database }] : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as TabKey)}
                className={`flex items-center gap-2 py-3 px-4 border-b-2 font-medium text-xs whitespace-nowrap transition-all ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50 font-bold rounded-t-lg'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Contents */}
      <div className="p-6 bg-slate-50/50">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
            <SystemInfoCard settings={settings} onChange={handleSettingChange} onSave={handleSaveSettings} isSaving={isSaving} />
            <SecuritySettingsCard settings={settings} onChange={handleSettingChange} onSave={handleSaveSettings} isSaving={isSaving} />
          </div>
        )}

        {/* TAB: TENANTS */}
        {activeTab === 'tenants' && (
          <div className="animate-fade-in">
            <TenantManagementCard />
          </div>
        )}

        {/* TAB 2: CONFIG / BUSINESS SETTINGS */}
        {activeTab === 'config' && (
          <div className="animate-fade-in">
            <BusinessSettingsCard settings={settings} onChange={handleSettingChange} onSave={handleSaveSettings} isSaving={isSaving} />
          </div>
        )}

        {/* TAB: ICS POLICY */}
        {activeTab === 'ics_policy' && (
          <div className="animate-fade-in">
            <IcsPolicySettingsCard />
          </div>
        )}

        {/* TAB 3: ROLES & PERMISSIONS */}
        {activeTab === 'roles' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
            <div className="lg:col-span-5">
              <RoleManagementCard
                roles={roles}
                selectedRoleId={selectedRoleId}
                onSelectRole={(id) => setSelectedRoleId(id)}
                onAddRole={handleOpenCreateRole}
                onEditRole={handleOpenEditRole}
                canManage={canManageRoles}
              />
            </div>
            <div className="lg:col-span-7">
              <RolePermissionMatrixCard role={selectedRole} permissionGroups={permissionsGrouped} onSavePermissions={handleSaveRolePermissions} isSaving={isSaving} canManage={canManageRoles} />
            </div>
          </div>
        )}

        {/* TAB 4: USERS */}
        {activeTab === 'users' && (
          <div className="animate-fade-in">
            <UserManagementCard
              users={users}
              currentUserId={currentUser?.id}
              pendingResetRequests={pendingResetRequests}
              onAddUser={() => {
                setUserToEdit(null);
                setIsUserModalOpen(true);
              }}
              onEditUser={(u) => {
                setUserToEdit(u);
                setIsUserModalOpen(true);
              }}
              onToggleStatus={handleToggleUserStatus}
              onResetPassword={handleOpenResetPassword}
              onDismissResetRequest={handleDismissResetRequest}
            />
          </div>
        )}

        {/* TAB 5: AUDIT */}
        {activeTab === 'audit' && (
          <div className="animate-fade-in">
            <SystemAuditLogCard />
          </div>
        )}

        {/* TAB 6: BACKUP (SYSTEM_ADMIN only) */}
        {activeTab === 'backup' && isSystemAdmin && (
          <div className="animate-fade-in">
            <BackupRestoreCard />
          </div>
        )}
      </div>

      {/* Add / Edit User Modal */}
      <UserModal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        onSave={handleSaveUser}
        roles={roles}
        userToEdit={userToEdit}
        isLoading={isSaving}
      />

      {/* Admin Reset Password Modal */}
      <AdminResetPasswordModal
        isOpen={Boolean(resetTargetUser)}
        user={resetTargetUser}
        temporaryPassword={tempPasswordResult}
        isSubmitting={isResettingPassword}
        onClose={() => {
          setResetTargetUser(null);
          setTempPasswordResult(null);
        }}
        onConfirmReset={handleConfirmResetPassword}
      />

      {/* Create / Edit Role Modal */}
      {isRoleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <h3 className="text-sm font-black text-slate-900">
              {editingRole ? 'Chỉnh Sửa Vai Trò' : 'Thêm Vai Trò Mới'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mã vai trò (*)</label>
                <input
                  type="text"
                  value={newRoleCode}
                  disabled={Boolean(editingRole)}
                  onChange={(e) => setNewRoleCode(e.target.value.toUpperCase())}
                  placeholder="VD: QC_OFFICER"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-bold disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tên hiển thị (*)</label>
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="VD: Cán bộ kiểm định KCS"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả</label>
                <textarea
                  rows={2}
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsRoleModalOpen(false);
                  setEditingRole(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isCreatingRole || !newRoleCode.trim() || !newRoleName.trim()}
                onClick={async () => {
                  try {
                    setIsCreatingRole(true);
                    if (editingRole) {
                      const updated = await systemService.updateRole(editingRole.id, {
                        name: newRoleName.trim(),
                        description: newRoleDesc.trim() || undefined,
                      });
                      setRoles((prev) =>
                        prev.map((r) => (r.id === editingRole.id ? { ...r, ...updated, name: newRoleName.trim(), description: newRoleDesc.trim() || undefined } : r))
                      );
                      showToast('Đã cập nhật vai trò thành công!', 'success');
                    } else {
                      const created = await systemService.createRole({
                        code: newRoleCode.trim(),
                        name: newRoleName.trim(),
                        description: newRoleDesc.trim() || undefined,
                      });
                      setRoles((prev) => [...prev, created]);
                      showToast('Đã tạo vai trò mới thành công!', 'success');
                    }
                    setIsRoleModalOpen(false);
                    setEditingRole(null);
                    setNewRoleCode('');
                    setNewRoleName('');
                    setNewRoleDesc('');
                  } catch (err: any) {
                    showToast(err?.message || err?.response?.data?.message || 'Lỗi lưu vai trò', 'error');
                  } finally {
                    setIsCreatingRole(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isCreatingRole ? 'Đang lưu...' : editingRole ? 'Lưu thay đổi' : 'Tạo vai trò'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
