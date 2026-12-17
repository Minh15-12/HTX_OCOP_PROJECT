import React, { useEffect, useState, useCallback } from 'react';
import { NavLink } from 'react-router-dom';
import { navigationConfig, NavItem } from '@/router/navigation';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import { cn } from '@/utils/cn';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/apiClient';
import { systemService } from '@/services/systemService';
import { Sprout, Settings, X } from 'lucide-react';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const { activeCooperative } = useTenantContextStore();

  const getSavedName = useCallback(() => {
    const cached = systemService.getCachedSettings(activeCooperative?.id);
    if (cached?.system_name && cached.system_name.trim()) return cached.system_name.trim();
    if (cached?.managing_unit && cached.managing_unit.trim()) return cached.managing_unit.trim();
    return activeCooperative?.legal_name || activeCooperative?.display_name || 'HỢP TÁC XÃ OCOP';
  }, [activeCooperative?.id, activeCooperative?.legal_name, activeCooperative?.display_name]);

  const [currentName, setCurrentName] = useState<string>(getSavedName);

  useEffect(() => {
    setCurrentName(getSavedName());
  }, [getSavedName]);

  useEffect(() => {
    const handleSettingsUpdated = (e: any) => {
      const detail = e?.detail;
      if (detail?.system_name) {
        setCurrentName(detail.system_name);
      } else if (detail?.managing_unit) {
        setCurrentName(detail.managing_unit);
      } else {
        setCurrentName(getSavedName());
      }
    };

    window.addEventListener('system-settings-updated', handleSettingsUpdated);
    window.addEventListener('storage', handleSettingsUpdated);
    return () => {
      window.removeEventListener('system-settings-updated', handleSettingsUpdated);
      window.removeEventListener('storage', handleSettingsUpdated);
    };
  }, [getSavedName]);

  const formatBrandHeader = (name: string) => {
    const uppercase = (name || '').toUpperCase().trim();
    if (uppercase.startsWith('HTX NÔNG NGHIỆP')) {
      const rest = uppercase.replace('HTX NÔNG NGHIỆP', '').trim();
      return {
        line1: 'HTX NÔNG NGHIỆP',
        line2: rest || 'OCOP',
      };
    }
    if (uppercase.startsWith('HỢP TÁC XÃ NÔNG NGHIỆP')) {
      const rest = uppercase.replace('HỢP TÁC XÃ NÔNG NGHIỆP', '').trim();
      return {
        line1: 'HTX NÔNG NGHIỆP',
        line2: rest || 'OCOP',
      };
    }
    if (uppercase.startsWith('HỢP TÁC XÃ')) {
      const rest = uppercase.replace('HỢP TÁC XÃ', '').trim();
      return {
        line1: 'HỢP TÁC XÃ',
        line2: rest || 'NÔNG NGHIỆP',
      };
    }
    if (uppercase.startsWith('HTX')) {
      const rest = uppercase.replace('HTX', '').trim();
      return {
        line1: 'HTX',
        line2: rest || 'NÔNG NGHIỆP',
      };
    }
    const words = uppercase.split(' ');
    if (words.length > 2) {
      return {
        line1: words.slice(0, 2).join(' '),
        line2: words.slice(2).join(' '),
      };
    }
    return { line1: 'HTX NÔNG NGHIỆP', line2: uppercase || 'OCOP' };
  };

  const { user } = useAuthStore();
  const mustChangePassword = Boolean(user?.must_change_password);
  const userRoleNames = (user?.roles || []).map((r: any) =>
    (typeof r === 'string' ? r : r?.code || r?.name || '').toUpperCase()
  );
  const isAdmin = userRoleNames.some((r) =>
    ['SYSTEM_ADMIN', 'ADMIN', 'ROLE_ADMIN', 'SUPER_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'CHAIRMAN'].includes(r)
  );

  const isItemVisible = (item: NavItem) => {
    if (item.hidden) return false;
    if (!item.roles || item.roles.length === 0) return true;
    if (isAdmin) return true;
    return item.roles.some((role) => {
      const upper = role.toUpperCase();
      return userRoleNames.includes(upper) || userRoleNames.includes(`ROLE_${upper}`);
    });
  };

  const canViewInventoryBadge =
    isAdmin ||
    userRoleNames.some((r) =>
      ['STOREKEEPER', 'ROLE_STOREKEEPER', 'ACCOUNTANT', 'ROLE_ACCOUNTANT', 'HTX_STAFF', 'ROLE_HTX_STAFF'].includes(r)
    );

  const canViewAgricultureBadge =
    isAdmin ||
    userRoleNames.some((r) =>
      ['AGRICULTURE_OFFICER', 'ROLE_AGRICULTURE_OFFICER', 'HTX_STAFF', 'ROLE_HTX_STAFF'].includes(r)
    );

  const { data: pendingSummary } = useQuery({
    queryKey: ['inventoryPendingSummary', activeCooperative?.id],
    queryFn: async () => {
      try {
        const res: any = await apiClient.get('/inventory/pending-summary');
        return res?.data?.data || res?.data || { total_pending_actions: 0 };
      } catch {
        return { total_pending_actions: 0 };
      }
    },
    enabled: Boolean(user) && !mustChangePassword && canViewInventoryBadge,
    staleTime: 30000,
    refetchInterval: 60000,
  });

  const { data: farmingLogsSummary } = useQuery({
    queryKey: ['farmingLogsPendingSummary', activeCooperative?.id],
    queryFn: async () => {
      try {
        const res: any = await apiClient.get('/farming-logs/pending-summary');
        return res?.data?.data || res?.data || { pending_count: 0, anomaly_count: 0 };
      } catch {
        return { pending_count: 0, anomaly_count: 0 };
      }
    },
    enabled: Boolean(user) && !mustChangePassword && canViewAgricultureBadge,
    staleTime: 30000,
    refetchInterval: 45000,
  });

  const pendingInventoryCount = Number(pendingSummary?.total_pending_actions || 0);
  const pendingFarmingLogsCount = Number(farmingLogsSummary?.pending_count || 0);
  const anomalyFarmingLogsCount = Number(farmingLogsSummary?.anomaly_count || 0);

  const visibleGroups = navigationConfig
    .map((group) => ({
      ...group,
      items: group.items.filter(isItemVisible).map((item) => {
        if (item.path === '/inventory/materials' && pendingInventoryCount > 0) {
          return {
            ...item,
            badge: {
              text: String(pendingInventoryCount),
              color: 'amber' as const,
            },
          };
        }
        if (item.path === '/agriculture/logs' && pendingFarmingLogsCount > 0) {
          return {
            ...item,
            badge: {
              text: String(pendingFarmingLogsCount),
              color: anomalyFarmingLogsCount > 0 ? ('red' as const) : ('amber' as const),
            },
          };
        }
        return item;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const brand = formatBrandHeader(currentName);

  const renderNavContent = () => (
    <div className="p-3.5 flex flex-col gap-4 flex-1">
      {/* Dynamic Brand Header */}
      <div className="flex items-center justify-between gap-2 px-2 py-2 pb-3 border-b border-emerald-800/60">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 shadow-xs border border-emerald-400/30">
            <Sprout className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="overflow-hidden">
            <div className="font-extrabold text-[12.5px] text-white leading-tight tracking-tight uppercase truncate" title={brand.line1}>
              {brand.line1}
            </div>
            <div className="font-black text-[12px] text-emerald-300 leading-tight uppercase truncate" title={brand.line2}>
              {brand.line2}
            </div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng menu điều hướng"
            className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-800 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      {visibleGroups.map((group, idx) => (
        <div key={idx} className="flex flex-col gap-1">
          <h4 className="px-2 text-[10px] font-black tracking-wider text-emerald-300/70 uppercase">
            {group.groupTitle}
          </h4>
          <nav className="flex flex-col gap-0.5 mt-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => onClose?.()}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-medium transition-all duration-150 group relative',
                      isActive
                        ? 'bg-[#0d6b46] text-white font-extrabold shadow-sm border border-emerald-500/30'
                        : 'text-emerald-100/80 hover:bg-emerald-900/60 hover:text-white'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-emerald-400 rounded-r-full" />
                      )}
                      {Icon && (
                        <Icon className={cn(
                          'w-4 h-4 shrink-0 transition-all',
                          isActive ? 'text-emerald-300 opacity-100 scale-110' : 'text-emerald-200/70 group-hover:text-emerald-200'
                        )} />
                      )}
                      <span className="truncate flex-1">{item.title}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            'pill-badge ml-auto text-[10px] px-2 py-0.5 font-black border',
                            item.badge.color === 'red' && 'bg-rose-500/20 text-rose-300 border-rose-500/30',
                            item.badge.color === 'green' && 'bg-emerald-400/20 text-emerald-300 border-emerald-400/30',
                            item.badge.color === 'amber' && 'bg-amber-400/20 text-amber-300 border-amber-400/30',
                            item.badge.color === 'blue' && 'bg-sky-400/20 text-sky-300 border-sky-400/30'
                          )}
                        >
                          {item.badge.text}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      ))}

      {/* Footer Quick Settings Link (Admin / HTX Owner only) */}
      {isAdmin && (
        <div className="mt-auto pt-3 border-t border-emerald-800/60">
          <NavLink
            to="/system/settings"
            onClick={() => onClose?.()}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[12.5px] font-extrabold transition-all duration-150 border',
                isActive
                  ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
                  : 'bg-emerald-950/60 text-emerald-200 border-emerald-800/50 hover:bg-emerald-900 hover:text-white'
              )
            }
          >
            <Settings className="w-4.5 h-4.5 shrink-0 text-emerald-300" />
            <span className="truncate flex-1">Cài đặt hệ thống</span>
          </NavLink>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex w-64 bg-[#053725] text-slate-100 flex-col h-[calc(100vh-3.5rem)] sticky top-14 shrink-0 border-r border-emerald-950 overflow-y-auto z-20 shadow-md">
        {renderNavContent()}
      </aside>

      {isOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => onClose?.()}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#053725] text-slate-100 flex flex-col h-full overflow-y-auto shadow-2xl border-r border-emerald-950 z-10">
            {renderNavContent()}
          </aside>
        </div>
      )}
    </>
  );
};
