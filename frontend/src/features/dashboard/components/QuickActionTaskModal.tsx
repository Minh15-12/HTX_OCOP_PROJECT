import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Wallet,
  UserCheck,
  ShieldCheck,
  ShieldAlert,
  Award,
  Coins,
  Calendar,
  Warehouse,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TaskItem } from '@/stores/taskNotificationStore';
import { useNavigate } from 'react-router-dom';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  task: TaskItem | null;
  onComplete: (taskId: string, resolutionNote: string) => void;
}

export const QuickActionTaskModal: React.FC<Props> = ({
  isOpen,
  onClose,
  task,
  onComplete,
}) => {
  const navigate = useNavigate();

  // State cho hoàn vốn
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK'>('BANK');
  const [bankAccount, setBankAccount] = useState('');
  const [notes, setNotes] = useState('');

  // State cho công nợ
  const [debtAction, setDebtAction] = useState<'ZALO_SMS' | 'OFFSET_HARVEST' | 'RESCHEDULE'>('ZALO_SMS');

  // State cho cuộc họp
  const [meetingDocReady, setMeetingDocReady] = useState(true);
  const [meetingNoticeSent, setMeetingNoticeSent] = useState(true);

  // State cho VietGAP PHI
  const [quarantineSignPlaced, setQuarantineSignPlaced] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setPaymentMethod('BANK');
      setBankAccount('');
      setNotes('');
      setDebtAction('ZALO_SMS');
      setMeetingDocReady(true);
      setMeetingNoticeSent(true);
      setQuarantineSignPlaced(true);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen || !task) return null;

  const handleConfirm = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      let resolution = '';
      switch (task.actionType) {
        case 'REFUND_CAPITAL':
          resolution = `Đã lập Phiếu Chi ${paymentMethod === 'BANK' ? 'chuyển khoản' : 'tiền mặt'} hoàn trả ${task.meta?.amount?.toLocaleString('vi-VN')} ₫ cho xã viên ${task.meta?.memberName}. ${notes ? `Ghi chú: ${notes}` : ''}`;
          break;
        case 'APPROVE_MEMBER':
          resolution = `HĐQT đã phê duyệt chính thức kết nạp xã viên ${task.meta?.memberName} (${task.meta?.memberCode}).`;
          break;
        case 'VIEW_PLOT_QUARANTINE':
          resolution = `Cán bộ kỹ thuật đã xác nhận gắn biển cảnh báo cách ly PHI và niêm phong vùng trồng ${task.meta?.plotName || ''} đến ngày ${task.meta?.quarantineUntil || 'quy định'}.`;
          break;
        case 'RENEW_OCOP':
          resolution = `Đã kích hoạt quy trình chuẩn bị hồ sơ tái đánh giá OCOP 36 tháng cho sản phẩm ${task.meta?.productName || ''}.`;
          break;
        case 'COLLECT_DEBT':
          const debtActionText =
            debtAction === 'ZALO_SMS'
              ? 'Gửi thông báo Zalo/SMS đôn đốc'
              : debtAction === 'OFFSET_HARVEST'
              ? 'Khấu trừ vào tiền thu mua nông sản mùa vụ tới'
              : 'Gia hạn và lập biên bản cam kết thanh toán';
          resolution = `Kế toán đã thực hiện biện pháp thu hồi nợ: ${debtActionText} đối với ${task.meta?.partnerName || 'đối tác'}. Số tiền: ${Number(task.meta?.amount || 0).toLocaleString('vi-VN')} ₫.`;
          break;
        case 'VIEW_MEETING':
          resolution = `Ban thư ký đã gửi giấy mời và tài liệu hoàn tất cho cuộc họp "${task.meta?.meetingTitle || ''}".`;
          break;
        case 'RESTOCK_INVENTORY':
          resolution = `Thủ kho đã gửi phiếu đề xuất nhập bổ sung vật tư ${task.meta?.materialName || ''}.`;
          break;
        case 'SUBMIT_OCOP':
          resolution = `Đã chuyển hồ sơ OCOP ${task.meta?.dossierName || ''} sang bước nộp Hội đồng thẩm định.`;
          break;
        default:
          resolution = `Đã hoàn thành xử lý nhiệm vụ: ${task.title}.`;
          break;
      }

      onComplete(task.id, resolution);
      setIsSubmitting(false);
      onClose();
    }, 500);
  };

  const getHeaderInfo = () => {
    switch (task.actionType) {
      case 'REFUND_CAPITAL':
        return {
          icon: <Wallet className="w-5 h-5" />,
          title: 'Lập Phiếu Chi Hoàn Tiền Vốn Góp',
          subtitle: 'Phân hệ Tài chính — Thực thi hoàn trả vốn theo Luật HTX 2023',
          btnConfirmText: 'Xác nhận Chi tiền & Đóng việc',
          headerBg: 'bg-emerald-900',
        };
      case 'APPROVE_MEMBER':
        return {
          icon: <UserCheck className="w-5 h-5" />,
          title: 'Phê Duyệt Kết Nạp Xã Viên Mới',
          subtitle: 'Phân hệ Xã viên — Thẩm tra tư cách và kích hoạt tài khoản',
          btnConfirmText: 'Phê duyệt Kết nạp & Đóng việc',
          headerBg: 'bg-indigo-900',
        };
      case 'VIEW_PLOT_QUARANTINE':
        return {
          icon: <ShieldAlert className="w-5 h-5" />,
          title: 'Kiểm Soát Cách Ly Thuốc BVTV (VietGAP PHI)',
          subtitle: 'Phân hệ Nông nghiệp — Tuân thủ TCVN 11892-1:2017 & TCVN 12850',
          btnConfirmText: 'Xác nhận Đã kiểm tra cách ly & Đóng việc',
          headerBg: 'bg-rose-900',
        };
      case 'RENEW_OCOP':
        return {
          icon: <Award className="w-5 h-5" />,
          title: 'Tái Đánh Giá Hạn OCOP 36 Tháng',
          subtitle: 'Phân hệ OCOP — Căn cứ Quyết định 148/QĐ-TTg & QĐ 1489/QĐ-TTg',
          btnConfirmText: 'Ghi nhận Tiến độ & Đóng việc',
          headerBg: 'bg-purple-900',
        };
      case 'COLLECT_DEBT':
        return {
          icon: <Coins className="w-5 h-5" />,
          title: 'Đôn Đốc Thu Hồi Công Nợ Quá Hạn',
          subtitle: 'Phân hệ Kế toán — Bảo toàn dòng tiền hoạt động HTX',
          btnConfirmText: 'Ghi nhận Biện pháp thu nợ & Đóng việc',
          headerBg: 'bg-amber-900',
        };
      case 'VIEW_MEETING':
        return {
          icon: <Calendar className="w-5 h-5" />,
          title: 'Chuẩn Bị Cuộc Họp Đại Hội / Ban Quản Trị',
          subtitle: 'Phân hệ Điều hành — Triệu tập và gửi tài liệu đại biểu',
          btnConfirmText: 'Xác nhận Hoàn tất chuẩn bị & Đóng việc',
          headerBg: 'bg-blue-900',
        };
      case 'RESTOCK_INVENTORY':
        return {
          icon: <Warehouse className="w-5 h-5" />,
          title: 'Đề Xuất Nhập Bổ Sung Kho Vật Tư',
          subtitle: 'Phân hệ Kho vật tư — Đảm bảo vật tư nông nghiệp kịp mùa vụ',
          btnConfirmText: 'Xác nhận Đã đặt hàng & Đóng việc',
          headerBg: 'bg-amber-900',
        };
      case 'SUBMIT_OCOP':
        return {
          icon: <FileText className="w-5 h-5" />,
          title: 'Trình Nộp Hồ Sơ Đánh Giá OCOP',
          subtitle: 'Phân hệ OCOP — Đầy đủ minh chứng sẵn sàng nộp Hội đồng',
          btnConfirmText: 'Đã hoàn tất kiểm tra & Đóng việc',
          headerBg: 'bg-purple-900',
        };
      default:
        return {
          icon: <CheckCircle2 className="w-5 h-5" />,
          title: 'Xử Lý Tác Vụ Hệ Thống',
          subtitle: 'Bàn làm việc Điều hành HTX',
          btnConfirmText: 'Hoàn thành Tác vụ',
          headerBg: 'bg-slate-900',
        };
    }
  };

  const headerInfo = getHeaderInfo();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className={`px-5 py-4 border-b border-slate-100 flex items-center justify-between ${headerInfo.headerBg} text-white`}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-white font-bold">
              {headerInfo.icon}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {headerInfo.title}
              </h3>
              <p className="text-xs text-white/80">{headerInfo.subtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          {/* Task Summary Banner */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
              <AlertCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{task.title}</span>
            </div>
            <p className="text-[11.5px] text-slate-600 leading-relaxed pl-5">
              {task.description}
            </p>
          </div>

          {/* Form 1: REFUND CAPITAL */}
          {task.actionType === 'REFUND_CAPITAL' && (
            <div className="space-y-3.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Xã viên thụ hưởng</label>
                  <input
                    type="text"
                    disabled
                    value={`${task.meta?.memberName || 'N/A'} (${task.meta?.memberCode || 'N/A'})`}
                    className="w-full px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-semibold cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Số tiền hoàn trả</label>
                  <input
                    type="text"
                    disabled
                    value={`${Number(task.meta?.amount || 0).toLocaleString('vi-VN')} ₫`}
                    className="w-full px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 font-bold font-mono cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Hình thức chi trả</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('BANK')}
                    className={`py-2 px-3 rounded-lg border font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      paymentMethod === 'BANK'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Chuyển khoản Ngân hàng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`py-2 px-3 rounded-lg border font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      paymentMethod === 'CASH'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Tiền mặt tại Quỹ HTX</span>
                  </button>
                </div>
              </div>

              {paymentMethod === 'BANK' && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Số tài khoản đích nhận hoàn tiền</label>
                  <input
                    type="text"
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                    placeholder="Số tài khoản - Tên ngân hàng"
                  />
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Ghi chú phiếu chi (Tùy chọn)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ghi rõ lý do hoàn tiền theo biên bản từ chối kết nạp số 08/BB-HTX..."
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          {/* Form 2: APPROVE MEMBER */}
          {task.actionType === 'APPROVE_MEMBER' && (
            <div className="space-y-3.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">Người nộp đơn:</span>
                  <span className="font-extrabold text-emerald-950 text-sm">{task.meta?.memberName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Mã định danh tạm thời:</span>
                  <span className="font-mono font-bold text-slate-800">{task.meta?.memberCode}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Mức vốn đăng ký góp:</span>
                  <span className="font-mono font-bold text-emerald-800">{Number(task.meta?.amount || 0).toLocaleString('vi-VN')} ₫</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Trạng thái hồ sơ:</span>
                  <span className="pill-badge pill-amber text-[10px]">Đã qua thẩm tra điều kiện</span>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nghị quyết phê duyệt của HĐQT</label>
                <input
                  type="text"
                  defaultValue="Nghị quyết HĐQT số 15/NQ-HĐQT-2026 về kết nạp xã viên mới"
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
                />
              </div>

              <div className="flex items-center gap-2 p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-900 text-[11.5px]">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Sau khi phê duyệt, xã viên sẽ được cấp Mã xã viên chính thức và kích hoạt quyền biểu quyết.</span>
              </div>
            </div>
          )}

          {/* Form 3: VIETGAP PHI QUARANTINE */}
          {task.actionType === 'VIEW_PLOT_QUARANTINE' && (
            <div className="space-y-3.5 bg-rose-50/60 p-3.5 rounded-xl border border-rose-200">
              <div className="space-y-1.5 p-3 bg-white border border-rose-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Thửa đất cách ly:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{task.meta?.plotName || 'Thửa đất'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Diện tích canh tác:</span>
                  <span className="font-semibold text-slate-800">{task.meta?.areaM2 ? `${task.meta.areaM2} m²` : 'N/A'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-bold">Ngày kết thúc cách ly an toàn:</span>
                  <span className="font-mono font-extrabold text-rose-700 text-sm">{task.meta?.quarantineUntil || 'N/A'}</span>
                </div>
                {task.meta?.quarantineReason && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Lý do cách ly:</span>
                    <span className="text-slate-800 font-medium">{task.meta.quarantineReason}</span>
                  </div>
                )}
              </div>

              <div className="p-2.5 bg-rose-100/70 border border-rose-300 rounded-lg text-rose-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>Quy định bắt buộc theo TCVN 11892-1:2017:</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Nghiêm cấm mọi hành vi thu hoạch trước ngày kết thúc cách ly (PHI). Sản phẩm thu hoạch trước thời hạn sẽ bị đình chỉ cấp Tem truy xuất GS1 và loại bỏ khỏi chuỗi cung ứng HTX.
                </p>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={quarantineSignPlaced}
                  onChange={(e) => setQuarantineSignPlaced(e.target.checked)}
                  className="rounded text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                />
                <span className="font-semibold text-slate-800 text-[11.5px]">
                  Xác nhận đã cắm biển cảnh báo "Vùng đang cách ly thuốc BVTV" tại hiện trường thửa đất.
                </span>
              </label>
            </div>
          )}

          {/* Form 4: RENEW OCOP 36 MONTHS */}
          {task.actionType === 'RENEW_OCOP' && (
            <div className="space-y-3.5 bg-purple-50/60 p-3.5 rounded-xl border border-purple-200">
              <div className="space-y-1.5 p-3 bg-white border border-purple-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Sản phẩm OCOP:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{task.meta?.productName || 'Sản phẩm'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Hạng sao hiện tại:</span>
                  <span className="pill-badge pill-purple font-bold">
                    ⭐ {task.meta?.ocopStars || 3} Sao OCOP
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-bold">Hạn chứng nhận (36 tháng):</span>
                  <span className="font-mono font-extrabold text-purple-900">{task.meta?.expiryDate || 'N/A'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Thời gian còn lại:</span>
                  <span className="font-bold text-amber-700">
                    {Number(task.meta?.daysRemaining) <= 0
                      ? 'Đã hết hạn'
                      : `Còn ${task.meta?.daysRemaining} ngày`}
                  </span>
                </div>
              </div>

              <div className="p-2.5 bg-purple-100/70 border border-purple-300 rounded-lg text-purple-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <Award className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>Quy định QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg:</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Chứng nhận OCOP có chu kỳ hiệu lực đúng 36 tháng kể từ ngày cấp Quyết định công nhận. Để không bị gián đoạn quyền gắn nhãn OCOP và tem GS1, HTX phải nộp hồ sơ tái đánh giá trước 60 ngày.
                </p>
              </div>
            </div>
          )}

          {/* Form 5: COLLECT DEBT */}
          {task.actionType === 'COLLECT_DEBT' && (
            <div className="space-y-3.5 bg-amber-50/60 p-3.5 rounded-xl border border-amber-200">
              <div className="space-y-1.5 p-3 bg-white border border-amber-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Đối tác / Xã viên nợ:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{task.meta?.partnerName || 'Đối tác'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Mã chứng từ nợ:</span>
                  <span className="font-mono font-bold text-slate-800">{task.meta?.debtCode || 'N/A'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-bold">Số tiền quá hạn:</span>
                  <span className="font-mono font-extrabold text-rose-700 text-sm">
                    {Number(task.meta?.amount || 0).toLocaleString('vi-VN')} ₫
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Thời gian quá hạn:</span>
                  <span className="font-bold text-rose-700">{task.meta?.overdueDays || 0} ngày</span>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Biện pháp đôn đốc / giải quyết</label>
                <div className="space-y-1.5">
                  {[
                    { id: 'ZALO_SMS', label: 'Gửi Thông báo Zalo / SMS đôn đốc trực tiếp cho người nợ' },
                    { id: 'OFFSET_HARVEST', label: 'Lập biên bản cấn trừ công nợ vào tiền bao tiêu nông sản mùa vụ' },
                    { id: 'RESCHEDULE', label: 'Lập thỏa thuận gia hạn nợ có cam kết của HĐQT HTX' },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-all ${
                        debtAction === opt.id
                          ? 'border-amber-600 bg-amber-50/80 text-amber-950 font-bold'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="debtAction"
                        checked={debtAction === opt.id}
                        onChange={() => setDebtAction(opt.id as any)}
                        className="text-amber-600 focus:ring-amber-500"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Form 6: VIEW MEETING */}
          {task.actionType === 'VIEW_MEETING' && (
            <div className="space-y-3.5 bg-blue-50/60 p-3.5 rounded-xl border border-blue-200">
              <div className="space-y-1.5 p-3 bg-white border border-blue-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Cuộc họp:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{task.meta?.meetingTitle || 'Họp HTX'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-bold">Thời gian tổ chức:</span>
                  <span className="font-mono font-extrabold text-blue-900">{task.meta?.meetingDate || 'N/A'}</span>
                </div>
                {task.meta?.location && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Địa điểm:</span>
                    <span className="font-semibold text-slate-800">{task.meta.location}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={meetingNoticeSent}
                    onChange={(e) => setMeetingNoticeSent(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-800 text-[11.5px]">
                    Đã hoàn thành gửi giấy triệu tập / thông báo đến tất cả xã viên, thành viên HĐQT.
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={meetingDocReady}
                    onChange={(e) => setMeetingDocReady(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-800 text-[11.5px]">
                    Đã chuẩn bị đầy đủ tài liệu, dự thảo báo cáo tài chính và phương án sản xuất kinh doanh.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Form 7: RESTOCK INVENTORY */}
          {task.actionType === 'RESTOCK_INVENTORY' && (
            <div className="space-y-3.5 bg-amber-50/60 p-3.5 rounded-xl border border-amber-200">
              <div className="space-y-1.5 p-3 bg-white border border-amber-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Vật tư cảnh báo:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{task.meta?.materialName || 'Vật tư'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-bold">Tồn kho hiện tại:</span>
                  <span className="font-mono font-extrabold text-rose-700 text-sm">
                    {task.meta?.currentStock || 0} {task.meta?.unit || ''}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Ngưỡng tồn kho an toàn:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {task.meta?.reorderThreshold || 0} {task.meta?.unit || ''}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600">
                Lượng tồn kho hiện tại dưới ngưỡng an toàn tối thiểu. Đề nghị thủ kho lập phiếu yêu cầu nhập kho bổ sung để không làm gián đoạn canh tác của xã viên.
              </p>
            </div>
          )}

          {/* Form 8: SUBMIT OCOP */}
          {task.actionType === 'SUBMIT_OCOP' && (
            <div className="space-y-3.5 bg-purple-50/60 p-3.5 rounded-xl border border-purple-200">
              <div className="space-y-1.5 p-3 bg-white border border-purple-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Hồ sơ OCOP:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{task.meta?.dossierName || 'Hồ sơ'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Trạng thái hiện tại:</span>
                  <span className="pill-badge pill-amber font-bold">Sẵn sàng trình nộp</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600">
                Toàn bộ minh chứng pháp lý, bản tự chấm điểm và hồ sơ chất lượng đã hoàn thiện. Chủ tịch HTX cần ký duyệt số và nộp trực tuyến lên Hội đồng đánh giá phân hạng.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Đóng
          </Button>

          <div className="flex items-center gap-2">
            {task.link && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  navigate(task.link);
                }}
                leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
              >
                Đến trang nghiệp vụ
              </Button>
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirm}
              isLoading={isSubmitting}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
            >
              {headerInfo.btnConfirmText}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
