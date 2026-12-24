import React, { useState, useEffect, useCallback } from 'react';
import { Database, Download, RotateCcw, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastNotification';
import { apiClient } from '@/services/apiClient';
import { tokenStorage } from '@/services/tokenStorage';

interface BackupItem {
  filename: string;
  size_bytes: number;
  size_human: string;
  sha256: string;
  created_at: string;
  created_by: string;
  driver: string;
  status: string;
}

export const BackupRestoreCard: React.FC = () => {
  const { showToast } = useToast();
  const [backupHistory, setBackupHistory] = useState<BackupItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [restoringFilename, setRestoringFilename] = useState<string | null>(null);
  const [confirmRestoreFilename, setConfirmRestoreFilename] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchBackups = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res: any = await apiClient.get('/system/backups');
      const items = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      setBackupHistory(items);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải danh sách bản sao lưu từ máy chủ (yêu cầu quyền SYSTEM_ADMIN).');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  const handleCreateBackup = async () => {
    setIsBackingUp(true);
    try {
      const res: any = await apiClient.post('/system/backups');
      const created: BackupItem | undefined = res?.data;
      showToast('Đã tạo bản sao lưu CSDL máy chủ kèm chữ ký SHA-256!', 'success');
      await fetchBackups();
      if (created?.filename) {
        await handleDownloadItem(created.filename);
      }
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi tạo bản sao lưu dữ liệu máy chủ!', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDownloadItem = async (filename: string) => {
    try {
      const token = tokenStorage.getToken();
      const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1';
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const resp = await fetch(`${baseUrl}/system/backups/${encodeURIComponent(filename)}/download`, {
        credentials: 'include',
        headers,
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Đã tải xuống bản sao lưu: ${filename}`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể tải file sao lưu từ máy chủ!', 'error');
    }
  };

  const handleRestoreServerBackup = async (filename: string) => {
    setRestoringFilename(filename);
    try {
      const res: any = await apiClient.post(`/system/backups/${encodeURIComponent(filename)}/restore`);
      const restoredCount = res?.data?.restored_missing_rows ?? 0;
      showToast(`Phục hồi thành công từ ${filename} (${restoredCount} bản ghi được khôi phục).`, 'success');
      await fetchBackups();
    } catch (err: any) {
      showToast(err?.message || 'Phục hồi dữ liệu thất bại hoặc chữ ký SHA-256 không khớp!', 'error');
    } finally {
      setRestoringFilename(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <Database className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">Sao lưu & Phục hồi dữ liệu Máy chủ</h3>
            <p className="text-xs text-slate-500">Chụp toàn bộ CSDL thực trên server kèm kiểm chứng SHA-256 (Chỉ SYSTEM_ADMIN)</p>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="mx-5 mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Sao lưu */}
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/30 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold text-slate-800 uppercase">Sao lưu dữ liệu hệ thống</h4>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Bản sao lưu gần nhất:{' '}
              {backupHistory.length > 0 ? (
                <span className="font-semibold text-slate-700">
                  {new Date(backupHistory[0].created_at).toLocaleString('vi-VN')} ({backupHistory[0].size_human})
                </span>
              ) : (
                <span className="text-slate-400 italic">Chưa có bản sao lưu trên máy chủ</span>
              )}
            </p>

            <div className="mt-3 overflow-x-auto">
              <span className="text-[11px] font-bold text-slate-600 block mb-1">Lịch sử sao lưu máy chủ</span>
              <table className="w-full text-left text-[11px] border border-slate-200 rounded bg-white overflow-hidden">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="py-1.5 px-2">Thời gian</th>
                    <th className="py-1.5 px-2">Dung lượng</th>
                    <th className="py-1.5 px-2">Người tạo</th>
                    <th className="py-1.5 px-2 text-center">SHA-256</th>
                    <th className="py-1.5 px-2 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-2 text-center text-slate-400">Đang tải danh sách sao lưu...</td>
                    </tr>
                  ) : backupHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-2 text-center text-slate-400 italic">
                        Chưa có bản sao lưu nào trên máy chủ. Nhấn &ldquo;Sao lưu ngay&rdquo; để tạo snapshot CSDL thật.
                      </td>
                    </tr>
                  ) : (
                    backupHistory.map((item) => (
                      <tr key={item.filename}>
                        <td className="py-1.5 px-2 font-mono text-slate-600">{new Date(item.created_at).toLocaleString('vi-VN')}</td>
                        <td className="py-1.5 px-2 font-mono">{item.size_human}</td>
                        <td className="py-1.5 px-2">{item.created_by}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-emerald-700" title={item.sha256}>
                          {item.sha256.slice(0, 8)}...
                        </td>
                        <td className="py-1.5 px-2 text-right flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadItem(item.filename)}
                            className="text-slate-500 hover:text-emerald-600 p-0.5 cursor-pointer"
                            title="Tải xuống bản sao lưu"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={restoringFilename === item.filename}
                            onClick={() => setConfirmRestoreFilename(item.filename)}
                            className="text-amber-600 hover:text-amber-700 p-0.5 cursor-pointer disabled:opacity-50"
                            title="Khôi phục dữ liệu từ bản sao lưu này"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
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
            {isBackingUp ? 'Đang tạo bản sao lưu CSDL...' : 'Sao lưu ngay'}
          </Button>
        </div>

        {/* Khôi phục & DR */}
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/30 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold text-slate-800 uppercase">Quy trình Phục hồi Thảm họa (DR)</h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-3">
              Mỗi bản sao lưu tạo từ hệ thống được băm kiểm chứng <code className="font-mono bg-slate-100 px-1 rounded">SHA-256</code>. Khi nhấn nút Khôi phục trên bản sao lưu máy chủ, hệ thống sẽ đối chiếu checksum trước khi khôi phục an toàn các bản ghi thiếu trong transaction mà không làm đứt gãy chuỗi nhật ký kiểm toán.
            </p>
            <div className="p-3 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
              <p><strong>Sao lưu toàn phần PostgreSQL + MinIO (CLI):</strong></p>
              <p className="font-mono text-slate-700">./scripts/backup.sh</p>
              <p className="mt-1.5"><strong>Phục hồi toàn phần &amp; kiểm tra Hash Chain:</strong></p>
              <p className="font-mono text-slate-700">./scripts/restore.sh ./backups/&lt;timestamp&gt;</p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="mt-4 w-full justify-center"
            leftIcon={<RotateCcw className="w-4 h-4" />}
            disabled={backupHistory.length === 0 || Boolean(restoringFilename)}
            onClick={() => backupHistory[0] && setConfirmRestoreFilename(backupHistory[0].filename)}
          >
            {restoringFilename ? 'Đang phục hồi dữ liệu...' : 'Khôi phục từ bản sao lưu gần nhất'}
          </Button>
        </div>
      </div>

      {confirmRestoreFilename && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !restoringFilename) {
              setConfirmRestoreFilename(null);
            }
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-rose-200 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-amber-800 font-black text-sm">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Xác nhận Khôi phục Cơ sở dữ liệu</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Bạn chuẩn bị thực hiện khôi phục dữ liệu từ bản sao lưu{' '}
              <strong className="font-mono text-slate-900 break-all">{confirmRestoreFilename}</strong>. Thao tác này sẽ kiểm chứng chữ ký SHA-256 và ghi lại các bản ghi thiếu trên hệ thống hiện hành.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(restoringFilename)}
                onClick={() => setConfirmRestoreFilename(null)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={Boolean(restoringFilename)}
                onClick={async () => {
                  const target = confirmRestoreFilename;
                  setConfirmRestoreFilename(null);
                  await handleRestoreServerBackup(target);
                }}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                Xác nhận khôi phục
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
