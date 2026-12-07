import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MemberToolTracking, Material } from '../../../../types/inventory';
import { inventoryApi } from '../../../../services/inventoryApi';
import { getMembersFromApi } from '@/services/memberService';

export interface ToolAssignFormState {
  member_id: string;
  material_id: string;
  farm_plot_id: string;
  serial_number: string;
  device_type: string;
  brand: string;
  quantity: number;
  assigned_date: string;
  last_calibration_date: string;
  next_calibration_date: string;
  note: string;
}

const createInitialAssignForm = (): ToolAssignFormState => ({
  member_id: '',
  material_id: '',
  farm_plot_id: '',
  serial_number: '',
  device_type: '',
  brand: '',
  quantity: 1,
  assigned_date: new Date().toISOString().slice(0, 10),
  last_calibration_date: new Date().toISOString().slice(0, 10),
  next_calibration_date: '',
  note: '',
});

export function useMemberToolTracking(materials: Material[]) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [calibrationFilter, setCalibrationFilter] = useState<string>('ALL');
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<MemberToolTracking | null>(null);
  const [replaceNote, setReplaceNote] = useState('');
  const [qrModalTool, setQrModalTool] = useState<MemberToolTracking | null>(null);
  const [recalibrateTool, setRecalibrateTool] = useState<MemberToolTracking | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [assignForm, setAssignForm] = useState<ToolAssignFormState>(createInitialAssignForm);

  const { data: toolTrackings = [], isLoading } = useQuery({
    queryKey: ['toolTrackings'],
    queryFn: () => inventoryApi.getToolTrackings(),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['membersList'],
    queryFn: () => getMembersFromApi().catch(() => []),
  });

  const durableMaterials = useMemo(
    () => materials.filter((m) => m.isDurableTool || m.category === 'Nông cụ'),
    [materials]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const kpiStats = useMemo(() => {
    const total = toolTrackings.length;
    const inUse = toolTrackings.filter((t) => t.status === 'IN_USE').length;
    const maintenance = toolTrackings.filter((t) => t.status === 'MAINTENANCE').length;
    const kcsTools = toolTrackings.filter((t) => t.next_calibration_date || t.device_type);

    const today = new Date().toISOString().slice(0, 10);
    const fifteenDaysLater = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

    let dueSoon = 0;
    let overdue = 0;
    let calibrated = 0;

    kcsTools.forEach((t) => {
      const nextDate = t.next_calibration_date;
      if (!nextDate) return;
      if (nextDate < today || t.calibration_status === 'OVERDUE') {
        overdue++;
      } else if (nextDate <= fifteenDaysLater || t.calibration_status === 'DUE_SOON') {
        dueSoon++;
      } else {
        calibrated++;
      }
    });

    const ocopReadiness = kcsTools.length > 0 ? Math.round((calibrated / kcsTools.length) * 100) : 100;
    return {
      total,
      inUse,
      maintenance,
      kcsTotal: kcsTools.length,
      calibrated,
      dueSoon,
      overdue,
      ocopReadiness,
    };
  }, [toolTrackings]);

  const assignMutation = useMutation({
    mutationFn: (payload: any) => inventoryApi.assignTool(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['toolTrackings'] });
      setIsAssignModalOpen(false);
      setAssignForm(createInitialAssignForm());
      showToast('Cấp phát nông cụ định danh cho xã viên thành công (TK 005)!');
    },
    onError: () => showToast('Không thể cấp phát nông cụ lúc này. Vui lòng thử lại!'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: string; note?: string }) =>
      inventoryApi.updateToolStatus(id, { action, note }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['toolTrackings'] });
      setReplaceTarget(null);
      setReplaceNote('');
      showToast(
        variables.action === 'REPLACE_1_1'
          ? 'Đã đổi mới 1:1 nông cụ hỏng cho xã viên!'
          : 'Đã cập nhật trạng thái nông cụ thành công!'
      );
    },
    onError: () => showToast('Cập nhật trạng thái nông cụ thất bại!'),
  });

  const filtered = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const fifteenDaysLater = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

    return toolTrackings.filter((t) => {
      const q = search.toLowerCase().trim();
      const matchText =
        !q ||
        (t.material_name && t.material_name.toLowerCase().includes(q)) ||
        (t.member_name && t.member_name.toLowerCase().includes(q)) ||
        (t.serial_number && t.serial_number.toLowerCase().includes(q)) ||
        (t.brand && t.brand.toLowerCase().includes(q)) ||
        (t.device_type && t.device_type.toLowerCase().includes(q)) ||
        (t.farm_plot_name && t.farm_plot_name.toLowerCase().includes(q));

      const matchStatus = statusFilter === 'ALL' || t.status === statusFilter;

      let matchCalibration = true;
      if (calibrationFilter === 'CALIBRATED') {
        matchCalibration = Boolean(
          t.next_calibration_date && t.next_calibration_date > fifteenDaysLater && t.calibration_status !== 'OVERDUE'
        );
      } else if (calibrationFilter === 'DUE_SOON') {
        matchCalibration = Boolean(
          t.next_calibration_date && t.next_calibration_date >= today && t.next_calibration_date <= fifteenDaysLater
        );
      } else if (calibrationFilter === 'OVERDUE') {
        matchCalibration = Boolean(
          (t.next_calibration_date && t.next_calibration_date < today) || t.calibration_status === 'OVERDUE'
        );
      } else if (calibrationFilter === 'KCS_ONLY') {
        matchCalibration = Boolean(t.next_calibration_date || t.device_type);
      }

      return matchText && matchStatus && matchCalibration;
    });
  }, [toolTrackings, search, statusFilter, calibrationFilter]);

  const exportCSV = () => {
    const headers = [
      'Tên Nông Cụ',
      'Số Serial / Mã Quản Lý',
      'Loại Thiết Bị',
      'Thương Hiệu',
      'Xã Viên Phụ Trách',
      'Nhà Màng / Vùng Trồng',
      'Số Lượng',
      'Ngày Cấp Phát',
      'Hạn Hiệu Chuẩn KCS',
      'Trạng Thái TK 005',
      'Ghi Chú',
    ];
    const rows = filtered.map((t) => [
      `"${(t.material_name || '').replace(/"/g, '""')}"`,
      `"${(t.serial_number || '').replace(/"/g, '""')}"`,
      `"${(t.device_type || '').replace(/"/g, '""')}"`,
      `"${(t.brand || '').replace(/"/g, '""')}"`,
      `"${(t.member_name || '').replace(/"/g, '""')}"`,
      `"${(t.farm_plot_name || '').replace(/"/g, '""')}"`,
      t.quantity,
      t.assigned_date,
      t.next_calibration_date || 'N/A',
      t.status,
      `"${(t.note || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Theo_doi_Nong_cu_TK005_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    calibrationFilter,
    setCalibrationFilter,
    isAssignModalOpen,
    setIsAssignModalOpen,
    replaceTarget,
    setReplaceTarget,
    replaceNote,
    setReplaceNote,
    qrModalTool,
    setQrModalTool,
    recalibrateTool,
    setRecalibrateTool,
    toast,
    showToast,
    assignForm,
    setAssignForm,
    members,
    durableMaterials,
    isLoading,
    kpiStats,
    filtered,
    assignMutation,
    statusMutation,
    exportCSV,
  };
}
