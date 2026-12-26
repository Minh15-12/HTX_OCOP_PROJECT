import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Smartphone,
  Layers,
  Sprout,
  CheckCircle2,
  Clock,
  History,
  ArrowRight,
  ShieldAlert,
  MapPin,
  Calendar,
  AlertTriangle,
  Search,
  Edit3,
} from 'lucide-react';
import { FieldPlotSelectorCard, FieldPlotItem } from '../components/field/FieldPlotSelectorCard';
import { FieldLogQuickForm } from '../components/field/FieldLogQuickForm';
import { CorrectRejectedLogModal } from '../components/field/CorrectRejectedLogModal';
import type { CorrectionSectionKey } from '../components/field/farmerCorrectionGuides';
import { FieldRejectedAndGuideSection } from '../components/field/FieldRejectedAndGuideSection';
import { fetchAllPlots, FarmPlot } from '@/services/farmPlotApi';
import { fetchCropSeasons, CropSeason } from '@/services/cropSeasonApi';
import { fetchFarmingLogs, createFarmingLog } from '@/services/farmingLogApi';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/components/ui/ToastNotification';
import type { FarmingLog, FarmingLogPayload } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import {
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from '../components/field/fieldActivityConfig';
import { getOfflineQueueAsync, syncOfflineQueue } from '../utils/offlineLogStorage';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

export const FieldLogEntryPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { showToast } = useToast();

  const [selectedPlot, setSelectedPlot] = useState<FieldPlotItem | null>(null);
  const hasUserSelectedPlotRef = useRef(false);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [plotSearch, setPlotSearch] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [offlineCount, setOfflineCount] = useState<number>(0);
  const [isSyncingOffline, setIsSyncingOffline] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [editingLogForCorrection, setEditingLogForCorrection] = useState<FarmingLog | null>(null);
  const [correctionFocusSection, setCorrectionFocusSection] = useState<CorrectionSectionKey | undefined>(undefined);

  // Monitor network status & IndexedDB offline queue
  useEffect(() => {
    const updateStatus = async () => {
      setIsOnline(navigator.onLine);
      const q = await getOfflineQueueAsync();
      setOfflineCount(q.length);
    };
    void updateStatus();

    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    const interval = setInterval(() => {
      void updateStatus();
    }, 3000);
    return () => {
      window.removeEventListener('online', updateStatus);
      window.removeEventListener('offline', updateStatus);
      clearInterval(interval);
    };
  }, []);

  const handleSyncOffline = async () => {
    if (!navigator.onLine) {
      showToast('Thiết bị đang ngoại tuyến. Vui lòng kết nối Internet/4G trước khi đồng bộ!', 'warning');
      return;
    }
    setIsSyncingOffline(true);
    try {
      const count = await syncOfflineQueue();
      const q = await getOfflineQueueAsync();
      setOfflineCount(q.length);
      showToast(`Đồng bộ thành công ${count} bản ghi nhật ký ngoại tuyến lên máy chủ HTX!`, 'success');
      queryClient.invalidateQueries({ queryKey: ['farming-logs'] });
      refetchLogs();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi đồng bộ hàng đợi ngoại tuyến!', 'error');
    } finally {
      setIsSyncingOffline(false);
    }
  };

  // Role-based scoping: determine if user is a Farmer or Manager/Officer
  const userRoles = useMemo(() => {
    if (!user?.roles) return [];
    return user.roles.map((r: any) => (typeof r === 'string' ? r : r.code || r.name));
  }, [user]);

  const isFarmer = useMemo(() => {
    const hasAdminRole = userRoles.some((r) =>
      ['SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'STOREKEEPER', 'ACCOUNTANT'].includes(r)
    );
    if (hasAdminRole) return false;
    return userRoles.includes('HTX_MEMBER') || userRoles.includes('MEMBER') || !!user?.member_id;
  }, [userRoles, user]);

  const isManagerOrOfficer = !isFarmer;
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('ALL');

  // Fetch real plots from backend API (scoped if farmer)
  const { data: rawPlots = [] } = useQuery<FarmPlot[]>({
    queryKey: ['farmPlots', isFarmer ? user?.member_id || 'member' : 'all'],
    queryFn: () =>
      isFarmer && user?.member_id
        ? fetchAllPlots({ member_id: user.member_id, per_page: 50 })
        : fetchAllPlots({ per_page: 100 }),
  });

  // Fetch real crop seasons
  const { data: seasons = [] } = useQuery<CropSeason[]>({
    queryKey: ['cropSeasons'],
    queryFn: () => fetchCropSeasons(),
  });

  // Fetch real farming logs
  const { data: allLogs = [], refetch: refetchLogs } = useQuery<FarmingLog[]>({
    queryKey: ['farming-logs'],
    queryFn: () => fetchFarmingLogs(),
  });

  const pendingFieldLogsCount = useMemo(
    () => allLogs.filter((l) => (l.status || 'SUBMITTED') === 'SUBMITTED').length,
    [allLogs]
  );

  // Extract unique assigned members for manager dropdown filter
  const assignedMembersList = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name: string }>();
    rawPlots.forEach((p) => {
      p.assignments?.forEach((a) => {
        if (a.member_id && !map.has(a.member_id)) {
          map.set(a.member_id, {
            id: a.member_id,
            code: a.member_code || '',
            name: a.member_name || a.member_code || 'Xã viên',
          });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [rawPlots]);

  // Map plots dynamically from real database data with role scoping
  const plots: FieldPlotItem[] = useMemo(() => {
    let sourcePlots = rawPlots;

    // Strict defense-in-depth: if farmer, strictly filter by member_id or member_code
    if (isFarmer && (user?.member_id || user?.member_code)) {
      sourcePlots = rawPlots.filter((p) =>
        p.assignments?.some(
          (a) =>
            (user?.member_id && a.member_id === user.member_id) ||
            (user?.member_code && a.member_code === user.member_code)
        )
      );
    } else if (selectedMemberFilter !== 'ALL') {
      sourcePlots = rawPlots.filter((p) =>
        p.assignments?.some((a) => a.member_id === selectedMemberFilter)
      );
    }

    return sourcePlots.map((p) => {
      const isQuarantine = p.status === 'IN_QUARANTINE';
      let phiRemaining = 0;
      const safeHarvestDate = p.safe_harvest_date || (p as any).quarantine_until || (p as any).land_relation?.safe_harvest_date;
      if (isQuarantine && safeHarvestDate) {
        const diffMs = new Date(safeHarvestDate).getTime() - Date.now();
        phiRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      }
      const firstAssignment = p.assignments?.[0];
      const areaNum = p.area ? Number(p.area) : 0;
      const areaHa = areaNum < 100 ? areaNum : areaNum / 10000;
      const areaM2 = areaNum < 100 ? areaNum * 10000 : areaNum;

      return {
        id: p.id,
        plot_code: p.plot_code,
        name: `${p.plot_code}${p.unit_name ? ` - ${p.unit_name}` : ''}`,
        crop_name: p.unit_code ? `Cây trồng vùng ${p.unit_code}` : 'Cây trồng HTX',
        area_m2: areaM2,
        area_ha: areaHa,
        assigned_member_name: firstAssignment?.member_name,
        assigned_member_code: firstAssignment?.member_code,
        is_in_quarantine: isQuarantine,
        phi_days_remaining: phiRemaining,
        safe_harvest_date: safeHarvestDate || undefined,
      };
    });
  }, [rawPlots, isFarmer, user, selectedMemberFilter]);

  const displayedPlots = useMemo(() => {
    const q = plotSearch.trim().toLowerCase();
    if (!q) return plots;
    return plots.filter(
      (p) =>
        p.plot_code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.assigned_member_name && p.assigned_member_name.toLowerCase().includes(q))
    );
  }, [plots, plotSearch]);

  // Tập hợp production_unit_id đang có mùa vụ hoạt động (hoặc chưa đóng) để chọn mặc định thửa hợp lệ
  const unitIdsWithOpenSeasons = useMemo(() => {
    const ids = new Set<string>();
    seasons.forEach((s) => {
      if (
        s.production_unit_id &&
        s.status !== 'COMPLETED' &&
        s.status !== 'CANCELLED' &&
        s.logbook_status !== 'FROZEN_ARCHIVED'
      ) {
        ids.add(s.production_unit_id);
      }
    });
    return ids;
  }, [seasons]);

  useEffect(() => {
    if (plots.length === 0) return;

    const currentStillInList = Boolean(selectedPlot && plots.some((p) => p.id === selectedPlot.id));
    const preferredPlot =
      plots.find((p) => {
        const raw = rawPlots.find((rp) => rp.id === p.id);
        return Boolean(raw?.production_unit_id && unitIdsWithOpenSeasons.has(raw.production_unit_id));
      }) || plots[0];

    if (!currentStillInList) {
      setSelectedPlot(preferredPlot);
      return;
    }

    // Nếu người dùng chưa tự chọn thửa và thửa mặc định ban đầu không có mùa vụ, tự động chuyển sang thửa có mùa vụ mở
    if (!hasUserSelectedPlotRef.current && selectedPlot && preferredPlot.id !== selectedPlot.id) {
      const currentRaw = rawPlots.find((rp) => rp.id === selectedPlot.id);
      const currentHasOpenSeason = Boolean(
        currentRaw?.production_unit_id && unitIdsWithOpenSeasons.has(currentRaw.production_unit_id)
      );
      if (!currentHasOpenSeason) {
        setSelectedPlot(preferredPlot);
      }
    }
  }, [plots, rawPlots, selectedPlot, unitIdsWithOpenSeasons]);

  // Active selected raw plot
  const activeRawPlot = useMemo(() => {
    return rawPlots.find((p) => p.id === selectedPlot?.id) || null;
  }, [rawPlots, selectedPlot]);

  // Lọc các mùa vụ phù hợp với vùng sản xuất của thửa đất đang chọn (không fallback chéo vùng gây lỗi 400)
  const availableSeasons = useMemo(() => {
    const unitScoped = activeRawPlot?.production_unit_id
      ? seasons.filter((s) => s.production_unit_id === activeRawPlot.production_unit_id)
      : seasons;
    const nonClosed = unitScoped.filter(
      (s) => s.status !== 'COMPLETED' && s.status !== 'CANCELLED' && s.logbook_status !== 'FROZEN_ARCHIVED'
    );
    return nonClosed.length > 0 ? nonClosed : unitScoped;
  }, [seasons, activeRawPlot]);

  useEffect(() => {
    if (availableSeasons.length > 0) {
      const stillValid = availableSeasons.some((s) => s.id === selectedSeasonId);
      if (!stillValid) {
        const activeSeasonInUnit = availableSeasons.find((s) => s.status === 'ACTIVE') || availableSeasons[0];
        setSelectedSeasonId(activeSeasonInUnit.id);
      }
    } else if (selectedSeasonId) {
      setSelectedSeasonId('');
    }
  }, [availableSeasons, selectedSeasonId]);

  // Active selected crop season
  const activeSeason = useMemo(() => {
    return seasons.find((s) => s.id === selectedSeasonId) || null;
  }, [seasons, selectedSeasonId]);

  // Extract GPS centroid & Boundary from activeRawPlot
  const { plotGpsLat, plotGpsLng, plotBoundary } = useMemo(() => {
    let lat: number | undefined;
    let lng: number | undefined;
    let boundary: any[] | undefined;

    if (activeRawPlot) {
      if (activeRawPlot.geometry_geojson) {
        const geo = activeRawPlot.geometry_geojson;
        const coords = geo.coordinates || geo.geometry?.coordinates;
        if (Array.isArray(coords)) {
          const ring = Array.isArray(coords[0]) && Array.isArray(coords[0][0]) ? coords[0] : coords;
          if (Array.isArray(ring) && ring.length > 0) {
            boundary = ring;
            let sumLat = 0;
            let sumLng = 0;
            let count = 0;
            for (const pt of ring) {
              if (Array.isArray(pt) && pt.length >= 2) {
                sumLng += Number(pt[0]);
                sumLat += Number(pt[1]);
                count++;
              }
            }
            if (count > 0) {
              lat = sumLat / count;
              lng = sumLng / count;
            }
          }
        }
      }

      if ((!lat || !lng) && activeRawPlot.gps_coordinates) {
        const parts = activeRawPlot.gps_coordinates.split(',').map((s) => parseFloat(s.trim()));
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          lat = parts[0];
          lng = parts[1];
        }
      }
    }

    return { plotGpsLat: lat, plotGpsLng: lng, plotBoundary: boundary };
  }, [activeRawPlot]);

  // Tập hợp ID các thửa đất được phân công trực tiếp cho xã viên hiện tại (nếu có liên kết member_id/member_code)
  const directlyAssignedPlotIds = useMemo(() => {
    if (!isFarmer || (!user?.member_id && !user?.member_code)) {
      return new Set<string>();
    }
    const ids = new Set<string>();
    rawPlots.forEach((p) => {
      const assigned = p.assignments?.some(
        (a) =>
          (user?.member_id && a.member_id === user.member_id) ||
          (user?.member_code && a.member_code === user.member_code)
      );
      if (assigned) ids.add(p.id);
    });
    return ids;
  }, [rawPlots, isFarmer, user]);

  // Kiểm tra quyền sửa/hủy 1 bản ghi:
  // - Ngoại lệ quản lý/kỹ sư: được xử lý hỗ trợ trên toàn HTX.
  // - Nông dân: CHỈ bản ghi do chính mình tạo (performed_by === user.id) hoặc thuộc thửa được phân công trực tiếp.
  const canCurrentUserEditLog = useMemo(() => {
    return (log: FarmingLog): boolean => {
      if (isManagerOrOfficer) return true;
      if (user?.id && log.performed_by === user.id) return true;
      if (directlyAssignedPlotIds.has(log.plot_id)) return true;
      return false;
    };
  }, [isManagerOrOfficer, user?.id, directlyAssignedPlotIds]);

  // Filter recent logs for selected plot (newest created_at first so newly submitted logs appear immediately)
  const recentLogs = useMemo(() => {
    const visiblePool = isFarmer ? allLogs.filter((l) => canCurrentUserEditLog(l)) : allLogs;
    const base = selectedPlot
      ? visiblePool.filter((l) => l.plot_id === selectedPlot.id || l.plot_code === selectedPlot.plot_code)
      : visiblePool;
    const pool = base.length > 0 ? base : visiblePool;
    return [...pool]
      .sort((a, b) => (b.created_at || b.activity_date || '').localeCompare(a.created_at || a.activity_date || ''))
      .slice(0, 5);
  }, [allLogs, selectedPlot, isFarmer, canCurrentUserEditLog]);

  // Các nhật ký bị từ chối thẩm định ICS cần giải trình/sửa lại:
  // Nông dân CHỈ thấy đúng phiếu thuộc trách nhiệm của mình (không bao giờ lẫn phiếu người khác).
  const rejectedLogs = useMemo(() => {
    return allLogs.filter((l) => l.status === 'REJECTED' && canCurrentUserEditLog(l));
  }, [allLogs, canCurrentUserEditLog]);

  const handleFormSubmit = async (payload: FarmingLogPayload) => {
    setIsSubmitting(true);
    try {
      await createFarmingLog(payload);
      showToast('Ghi nhận nhật ký canh tác thực địa thành công! Đã gửi lên hàng đợi Hậu kiểm ICS.', 'success');
      queryClient.invalidateQueries({ queryKey: ['farming-logs'] });
      queryClient.invalidateQueries({ queryKey: ['farmingLogsPendingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['pendingFarmingLogsDashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      refetchLogs();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi lưu nhật ký!', 'error');
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-24 animate-fade-in text-slate-800">
      {/* 1. Header with Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-200">
            <Smartphone className="w-3.5 h-3.5" />
            <span>Ghi sổ nhanh tại ruộng</span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900">
            Nhật Ký Canh Tác Ngoài Đồng
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 font-medium">
            4 bước ghi nhanh cho xã viên • Chuẩn VietGAP TCVN 11892-1:2017 &amp; Truy xuất TCVN 12850:2019
          </p>
        </div>

        {/* Mode Switcher to Supervisory Desk (Only for managers / officers) */}
        {isManagerOrOfficer ? (
          <button
            type="button"
            onClick={() => navigate('/agriculture/logs?tab=all_logs&ics=SUBMITTED')}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-slate-400 px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition cursor-pointer active:scale-95 shrink-0"
          >
            <Layers className="w-4 h-4 text-slate-500" />
            <span>Sang Bàn Hậu Kiểm HTX</span>
            {pendingFieldLogsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                {pendingFieldLogsCount} chờ duyệt
              </span>
            )}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 shadow-2xs shrink-0">
            <span>👤 Xã viên: {user?.member_code ? `[${user.member_code}] ` : ''}{user?.full_name}</span>
          </div>
        )}
      </div>

      {/* Offline Queue Status Bar */}
      {offlineCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 text-amber-800">
              <WifiOff className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-2">
                <span>Hàng đợi nhật ký ngoại tuyến ({offlineCount} bản ghi)</span>
                {!isOnline && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">
                    Mất sóng ruộng
                  </span>
                )}
              </h4>
              <p className="text-xs text-amber-800 font-medium mt-0.5">
                Các bản ghi được lưu cục bộ an toàn trên máy. Nhấn đồng bộ khi có kết nối 4G/Wifi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSyncOffline}
            disabled={isSyncingOffline}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isSyncingOffline ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Đồng bộ ngay ({offlineCount})</span>
          </button>
        </div>
      )}

      {/* 1.5. Cảnh báo nhật ký bị trả về (toàn bộ thửa phụ trách) & Hướng dẫn 3 bước cho bà con */}
      <FieldRejectedAndGuideSection
        rejectedLogs={rejectedLogs}
        isManagerOrOfficer={isManagerOrOfficer}
        onStartCorrection={(rl, focusSection) => {
          const matchedPlot = plots.find((p) => p.id === rl.plot_id);
          if (matchedPlot) {
            setSelectedPlot(matchedPlot);
          }
          setCorrectionFocusSection(focusSection);
          setEditingLogForCorrection(rl);
        }}
        onNavigateLogbook={() => navigate('/agriculture/logs')}
      />

      {/* 2. Thửa đất canh tác (Assigned Plots) */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
              1. {isFarmer ? 'Chọn thửa đất của bạn' : 'Chọn thửa đất đang canh tác'} ({plots.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {plots.length > 6 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={plotSearch}
                  onChange={(e) => setPlotSearch(e.target.value)}
                  placeholder="Tìm mã thửa..."
                  className="pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-40 sm:w-48"
                />
              </div>
            )}
            {isManagerOrOfficer && assignedMembersList.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Lọc xã viên:</span>
                <select
                  value={selectedMemberFilter}
                  onChange={(e) => setSelectedMemberFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
                >
                  <option value="ALL">Tất cả Xã viên ({rawPlots.length} thửa)</option>
                  {assignedMembersList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code ? `[${m.code}] ` : ''}{m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">Chạm để chọn thửa</span>
          </div>
        </div>

        {displayedPlots.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-white border border-slate-200 text-slate-500 text-xs">
            {isFarmer
              ? 'Tài khoản xã viên của bạn hiện chưa được phân công thửa đất canh tác nào. Vui lòng liên hệ Cán bộ Kỹ thuật HTX để được phân công thửa.'
              : 'Không tìm thấy thửa đất nào phù hợp với điều kiện lọc đã chọn.'}
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 ${
              displayedPlots.length > 6 ? 'max-h-[340px] overflow-y-auto pr-1 custom-scrollbar' : ''
            }`}
          >
            {displayedPlots.map((plot) => (
              <FieldPlotSelectorCard
                key={plot.id}
                plot={plot}
                isSelected={selectedPlot?.id === plot.id}
                onSelect={(p) => {
                  hasUserSelectedPlotRef.current = true;
                  setSelectedPlot(p);
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* 3. Form Ghi nhật ký nhanh (Form tác nghiệp) */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <span>Ghi nhận công việc hôm nay</span>
              {selectedPlot && (
                <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                  {selectedPlot.plot_code}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hệ thống tự kiểm tra thuốc cấm, xung đột pha chung và ngày cách ly an toàn
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {availableSeasons.length > 0 ? (
              <select
                value={selectedSeasonId}
                onChange={(e) => setSelectedSeasonId(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[260px]"
                title="Chọn mùa vụ áp dụng cho thửa đất này"
              >
                {availableSeasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : selectedPlot && seasons.length > 0 ? (
              <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                Chưa có mùa vụ hoạt động cho vùng của thửa này
              </span>
            ) : null}
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-bold text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
              <Clock className="w-3.5 h-3.5" />
              <span>{new Date().toLocaleDateString('vi-VN')}</span>
            </div>
          </div>
        </div>

        {selectedPlot?.is_in_quarantine && (
          <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5 break-words whitespace-normal">
              <p className="font-black text-amber-900">
                Cảnh báo cách ly PHI trên thửa {selectedPlot.plot_code}: Còn {selectedPlot.phi_days_remaining} ngày cách ly
                {selectedPlot.safe_harvest_date ? ` (an toàn thu hoạch từ ${selectedPlot.safe_harvest_date})` : ''}.
              </p>
              <p className="text-[11.5px] text-amber-800 font-medium leading-relaxed">
                Hệ thống sẽ <strong>khóa ghi nhận Thu hoạch</strong> cho đến hết thời gian cách ly thuốc BVTV. Bà con vẫn ghi bình thường các việc chăm sóc, tưới nước hoặc bón phân hữu cơ.
              </p>
            </div>
          </div>
        )}

        {selectedPlot ? (
          <FieldLogQuickForm
            selectedPlotId={selectedPlot.id}
            selectedPlotCode={selectedPlot.plot_code}
            selectedSeasonId={selectedSeasonId}
            plotAreaM2={selectedPlot.area_m2}
            cropName={(activeSeason as any)?.crop_name || selectedPlot.crop_name}
            plotGpsLat={plotGpsLat}
            plotGpsLng={plotGpsLng}
            plotBoundary={plotBoundary}
            expectedHarvestStart={(activeSeason as any)?.expected_harvest_start || activeSeason?.start_date}
            isPlotQuarantined={selectedPlot.is_in_quarantine}
            quarantineSafeDate={selectedPlot.safe_harvest_date}
            quarantineDaysRemaining={selectedPlot.phi_days_remaining}
            onSuccess={() => {
              void refetchLogs();
              void getOfflineQueueAsync().then((q) => setOfflineCount(q.length));
            }}
            onSubmit={handleFormSubmit}
            onNavigateHarvests={() => navigate('/agriculture/harvests')}
            isSubmitting={isSubmitting}
          />
        ) : (
          <div className="p-8 text-center text-xs text-slate-400 font-medium">
            Vui lòng chọn thửa đất ở trên để bắt đầu ghi nhật ký canh tác.
          </div>
        )}
      </section>

      {/* 4. Dòng thời gian các lần ghi gần đây của thửa (Recent Log Timeline) */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
              Lịch sử ghi chép gần nhất {selectedPlot ? `(Thửa ${selectedPlot.plot_code})` : ''}
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-medium">5 lần gần nhất</span>
        </div>

        {recentLogs.length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-400 font-medium">
            Chưa có lượt ghi nhật ký nào cho thửa đất này.
          </div>
        ) : (
          <div className="space-y-3">
            {recentLogs.map((log) => {
              const meta = ACTIVITY_TYPES_META[log.activity_type] || {
                label: log.activity_type,
                badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
              };

              return (
                <div
                  key={log.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border transition ${
                    log.status === 'REJECTED'
                      ? 'border-rose-200 bg-rose-50/50'
                      : 'border-slate-100 bg-slate-50/60 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-lg shadow-2xs">
                      {getActivityIcon(log.activity_type)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black border ${meta.badgeClass}`}>
                          {getActivityFriendlyLabel(log.activity_type, meta.label)}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {log.plot_code}
                        </span>
                        {log.status === 'VERIFIED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            ✓ Đã thẩm định ICS
                          </span>
                        ) : log.status === 'REJECTED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            ✕ Bị từ chối ICS
                          </span>
                        ) : log.status === 'VOIDED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300 line-through">
                            🚫 Đã hủy (VOIDED)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            ⏳ Chờ thẩm định
                          </span>
                        )}
                        {log.items && log.items.length > 1 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800 border border-purple-200">
                            Tank-Mix ({log.items.length} thuốc)
                          </span>
                        )}
                      </div>
                      {log.items && log.items.length > 0 && (
                        <p className="text-[11px] font-semibold text-rose-900 mt-1 break-words">
                          Thuốc phun: {log.items.map((it) => `${it.material_name || it.item_name} (${it.quantity_applied} ${it.unit})`).join(' + ')}
                        </p>
                      )}
                      {log.pest_target && (
                        <p className="text-[11px] font-semibold text-purple-900 mt-1 break-words">
                          Thăm vườn: {log.pest_target}
                          {log.pest_density ? ` (${log.pest_density})` : ''}
                        </p>
                      )}
                      {log.biocontrol_agent_name && (
                        <p className="text-[11px] font-semibold text-teal-900 mt-1 break-words">
                          Thả thiên địch: {log.biocontrol_agent_name}
                          {log.biocontrol_release_rate ? ` — ${log.biocontrol_release_rate}` : ''}
                        </p>
                      )}
                      <p className="text-xs text-slate-600 font-medium mt-1 line-clamp-1">
                        {log.description || log.material_name || (log.items?.length ? 'Phun thuốc theo quy trình VietGAP' : 'Không có ghi chú thêm')}
                      </p>
                      {log.status === 'REJECTED' && log.rejection_reason && (
                        <p className="text-[11px] font-bold text-rose-700 mt-0.5">
                          Lý do từ chối: {log.rejection_reason}
                        </p>
                      )}
                      <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400 font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          <span>{formatVietnamDate(log.activity_date)}</span>
                        </span>
                        {log.gps_latitude && log.gps_longitude && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <MapPin className="w-3 h-3" />
                            <span>GPS: {log.gps_latitude.toFixed(3)}, {log.gps_longitude.toFixed(3)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* PHI status badge & Correction trigger */}
                  <div className="shrink-0 flex items-center gap-2 flex-wrap">
                    {log.status === 'VOIDED' ? (
                      <span className="px-2.5 py-1 rounded-xl bg-slate-200 text-slate-700 text-[11px] font-bold">
                        Đã hủy (VOIDED)
                      </span>
                    ) : log.phi_days && log.phi_days > 0 ? (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                        <span>Cách ly {log.phi_days} ngày (đến {log.safe_harvest_date})</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 text-emerald-700 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>An toàn thu hoạch</span>
                      </div>
                    )}

                    {(log.status === 'REJECTED' || log.status === 'SUBMITTED') && canCurrentUserEditLog(log) && (
                      <button
                        type="button"
                        onClick={() => setEditingLogForCorrection(log)}
                        className="px-2.5 py-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{log.status === 'REJECTED' ? 'Giải trình' : 'Sửa / Hủy'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <CorrectRejectedLogModal
        isOpen={Boolean(editingLogForCorrection)}
        onClose={() => {
          setEditingLogForCorrection(null);
          setCorrectionFocusSection(undefined);
        }}
        log={editingLogForCorrection}
        initialFocusSection={correctionFocusSection}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['farming-logs'] });
          void queryClient.invalidateQueries({ queryKey: ['farmingLogsPendingSummary'] });
          void queryClient.invalidateQueries({ queryKey: ['pendingFarmingLogsDashboard'] });
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          void queryClient.invalidateQueries({ queryKey: ['farmPlots'] });
          void refetchLogs();
        }}
      />
    </div>
  );
};
