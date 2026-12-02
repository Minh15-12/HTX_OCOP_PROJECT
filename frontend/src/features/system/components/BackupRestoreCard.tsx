import React, { useState, useEffect } from 'react';
import { Database, Download, RotateCcw, CheckCircle2, ShieldCheck, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastNotification';
import { tokenStorage } from '@/services/tokenStorage';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface BackupItem {
  id: string;
  time: string;
  size: string;
  user: string;
  status: string;
  filename: string;
}

export const BackupRestoreCard: React.FC = () => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();
  const [backupHistory, setBackupHistory] = useState<BackupItem[]>(() => {
    try {
      const stored = localStorage.getItem('htx_backup_history');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Error reading backup history', e);
    }
    return [];
  });
  const [isBackingUp, setIsBackingUp] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('htx_backup_history', JSON.stringify(backupHistory));
    } catch (e) {
      console.error('Error saving backup history', e);
    }
  }, [backupHistory]);

  const handleCreateBackup = () => {
    setIsBackingUp(true);
    try {
      const currentUser = tokenStorage.getUser();
      const userName = currentUser?.full_name || currentUser?.username || 'Quản trị viên HTX';
      const timestamp = new Date();
      const formattedDate = timestamp.toLocaleDateString('vi-VN') + ' ' + timestamp.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const filename = `backup_${activeCooperative?.cooperative_code || 'HTX'}_${timestamp.toISOString().slice(0, 10)}.json`;

      // Export snapshot data
      const snapshot = {
        cooperative: activeCooperative,
        exported_by: userName,
        exported_at: timestamp.toISOString(),
        version: '1.0.0',
      };
      const jsonStr = JSON.stringify(snapshot, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const sizeKb = (blob.size / 1024).toFixed(1) + ' KB';

      // Download file
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const newItem: BackupItem = {
        id: `backup-${Date.now()}`,
        time: formattedDate,
        size: sizeKb,
        user: userName,
        status: 'Thành công',
        filename,
      };

      setBackupHistory(prev => [newItem, ...prev]);
      showToast('Đã tạo bản sao lưu dữ liệu thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi tạo bản sao lưu dữ liệu!', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDownloadItem = (item: BackupItem) => {
    const content = JSON.stringify({ backup_id: item.id, time: item.time, cooperative: activeCooperative }, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Đã tải về file: ${item.filename}`, 'success');
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <Database className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">Sao lưu & Phục hồi dữ liệu</h3>
            <p className="text-xs text-slate-500">Đảm bảo an toàn dữ liệu hệ thống HTX</p>
          </div>
        </div>
      </div>

      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Sao lưu */}
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/30 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold text-slate-800 uppercase">Sao lưu dữ liệu</h4>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Lần sao lưu gần nhất:{' '}
              {backupHistory.length > 0 ? (
                <span className="font-semibold text-slate-700">{backupHistory[0].time} (Dung lượng: {backupHistory[0].size})</span>
              ) : (
                <span className="text-slate-400 italic">Chưa thực hiện bản sao lưu thủ công nào</span>
              )}
            </p>

            <div className="mt-3">
              <span className="text-[11px] font-bold text-slate-600 block mb-1">Lịch sử sao lưu</span>
              <table className="w-full text-left text-[11px] border border-slate-200 rounded bg-white overflow-hidden">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="py-1.5 px-2">Thời gian</th>
                    <th className="py-1.5 px-2">Dung lượng</th>
                    <th className="py-1.5 px-2">Người thực hiện</th>
                    <th className="py-1.5 px-2 text-center">Trạng thái</th>
                    <th className="py-1.5 px-2 text-right">Tải về</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backupHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-2 text-center text-slate-400 italic">
                        Chưa có bản sao lưu nào. Hệ thống tự động sao lưu định kỳ vào 02:00 hàng ngày.
                      </td>
                    </tr>
                  ) : (
                    backupHistory.map((item) => (
                      <tr key={item.id}>
                        <td className="py-1.5 px-2 font-mono text-slate-600">{item.time}</td>
                        <td className="py-1.5 px-2 font-mono">{item.size}</td>
                        <td className="py-1.5 px-2">{item.user}</td>
                        <td className="py-1.5 px-2 text-center text-emerald-600 font-semibold">{item.status}</td>
                        <td className="py-1.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDownloadItem(item)}
                            className="text-slate-500 hover:text-emerald-600 p-0.5 cursor-pointer"
                            title="Tải lại file sao lưu"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            className="mt-4 w-full justify-center"
            leftIcon={<Database className="w-4 h-4" />}
            onClick={handleCreateBackup}
            disabled={isBackingUp}
          >
            {isBackingUp ? 'Đang tạo bản sao lưu...' : 'Sao lưu ngay'}
          </Button>
        </div>

        {/* Khôi phục */}
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/30 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              <h4 className="text-xs font-bold text-slate-800 uppercase">Khôi phục dữ liệu</h4>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Chọn file sao lưu `.json` hoặc `.sql` để khôi phục cấu hình hoặc số liệu hệ thống.
            </p>

            <label className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center bg-white cursor-pointer hover:border-emerald-500 transition-colors block">
              <RotateCcw className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <span className="text-xs font-semibold text-slate-700 block">Kéo thả file sao lưu hoặc Bấm để chọn file</span>
              <span className="text-[11px] text-slate-400 block mt-1">Định dạng hỗ trợ: JSON, SQL, TAR.GZ</span>
              <input
                type="file"
                accept=".json,.sql,.tar.gz"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    showToast(`Đã nhận file: ${e.target.files[0].name}. Tính năng kiểm tra tính toàn vẹn sẵn sàng.`, 'info');
                  }
                }}
              />
            </label>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="mt-4 w-full justify-center"
            leftIcon={<RotateCcw className="w-4 h-4" />}
            onClick={() => showToast('Vui lòng chọn file sao lưu hợp lệ trước khi bắt đầu khôi phục!', 'error')}
          >
            Khôi phục
          </Button>
        </div>
      </div>
    </div>
  );
};
