import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCode2, FileText, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { apiClient } from '@/services/apiClient';
import { useToast } from '@/components/ui/ToastNotification';

interface Props {
  versionId: string;
}

const FORM_TYPE_OPTIONS = [
  { value: 'FORM_01', label: 'Biểu số 01 — Phiếu đăng ký sản phẩm' },
  { value: 'FORM_02', label: 'Biểu số 02 — Báo cáo tự đánh giá' },
  { value: 'FORM_03', label: 'Biểu số 03 — Xác nhận của UBND cấp xã' },
  { value: 'FULL_DOSSIER', label: 'Trọn bộ hồ sơ OCOP' },
];

export const CriteriaDocumentTemplatePanel: React.FC<Props> = ({ versionId }) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [formType, setFormType] = useState('FORM_02');
  const [name, setName] = useState('');
  const [templateVersion, setTemplateVersion] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const { data } = useQuery({
    queryKey: ['criteria-document-templates', versionId],
    enabled: Boolean(versionId),
    queryFn: async () => {
      const res: any = await apiClient.get(`/ocop/criteria-versions/${versionId}/document-templates`);
      return res?.data?.data ?? res?.data ?? res;
    },
  });

  const templates: any[] = data?.templates ?? [];
  const supportedPlaceholders: Array<{ key: string; description: string }> = data?.supported_placeholders ?? [];

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Vui lòng chọn tệp mẫu Word (.docx)');
      const form = new FormData();
      form.append('file', file);
      form.append('form_type', formType);
      form.append('name', name.trim() || `Mẫu ${formType}`);
      if (templateVersion.trim()) form.append('template_version', templateVersion.trim());
      await apiClient.post(`/ocop/criteria-versions/${versionId}/document-templates`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      showToast('Đã tải lên mẫu biểu Word (.docx) thành công!', 'success');
      setFile(null);
      setName('');
      setTemplateVersion('');
      queryClient.invalidateQueries({ queryKey: ['criteria-document-templates', versionId] });
    },
    onError: (e: any) =>
      showToast(e?.response?.data?.message || e?.message || 'Tải lên mẫu biểu thất bại', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (templateId: string) => {
      await apiClient.delete(`/ocop/criteria-versions/${versionId}/document-templates/${templateId}`);
    },
    onSuccess: () => {
      showToast('Đã xóa / lưu trữ mẫu biểu kết xuất.', 'success');
      queryClient.invalidateQueries({ queryKey: ['criteria-document-templates', versionId] });
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Thao tác thất bại', 'error'),
  });

  return (
    <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
      <div>
        <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
          <FileCode2 className="w-4 h-4 text-sky-700" />
          Động cơ Biểu mẫu Kết xuất Có Phiên bản (DOCX Template Engine)
        </h4>
        <p className="text-[11px] text-slate-500">
          Tải lên tệp Word mẫu (.docx) chứa biến giữ chỗ như <code className="font-mono text-sky-800">{'${coop_name}'}</code>,{' '}
          <code className="font-mono text-sky-800">{'${product_name}'}</code>,{' '}
          <code className="font-mono text-sky-800">{'${total_score}'}</code>, bảng lặp{' '}
          <code className="font-mono text-sky-800">{'${indicator_code}'}</code> để đổi bố cục Biểu 01/02/03 mà không cần sửa mã nguồn.
        </p>
      </div>

      {templates.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="text-xs rounded-xl border border-sky-200 bg-sky-50/50 p-2.5 flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                  <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>{tpl.form_type}</span>
                  <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-white border border-sky-200 text-sky-800">
                    {tpl.template_version}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                      tpl.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {tpl.status}
                  </span>
                </div>
                <div className="text-slate-700 break-words">{tpl.name} ({tpl.original_filename})</div>
                {Array.isArray(tpl.placeholder_schema?.detected_variables) &&
                  tpl.placeholder_schema.detected_variables.length > 0 && (
                    <div className="text-[10.5px] text-slate-500 font-mono break-words">
                      Biến phát hiện: {tpl.placeholder_schema.detected_variables.map((v: string) => `\${${v}}`).join(', ')}
                    </div>
                  )}
              </div>
              <button
                type="button"
                title="Xóa / Lưu trữ mẫu biểu"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (window.confirm(`Xóa / lưu trữ mẫu biểu [${tpl.template_version}]?`)) {
                    deleteMutation.mutate(tpl.id);
                  }
                }}
                className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <Select
          label="Loại biểu mẫu"
          value={formType}
          options={FORM_TYPE_OPTIONS}
          onChange={(e) => setFormType(e.target.value)}
        />
        <Input
          label="Tên mẫu biểu"
          placeholder="VD: Biểu 02 chuẩn ESG 2027"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label="Mã phiên bản mẫu (tùy chọn)"
          placeholder="VD: ESG-FORM02-V1"
          value={templateVersion}
          onChange={(e) => setTemplateVersion(e.target.value)}
        />
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">Tệp Word mẫu (.docx)</label>
          <input
            type="file"
            accept=".docx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs border border-slate-200 rounded-lg p-1.5 bg-white"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          size="sm"
          disabled={!file || uploadMutation.isPending}
          onClick={() => uploadMutation.mutate()}
        >
          <Upload className="w-3.5 h-3.5 mr-1" />
          {uploadMutation.isPending ? 'Đang quét & tải lên...' : 'Tải lên mẫu Word (.docx)'}
        </Button>

        {supportedPlaceholders.length > 0 && (
          <details className="text-[11px] text-slate-600">
            <summary className="cursor-pointer font-bold text-sky-800">
              Xem danh sách {supportedPlaceholders.length} biến giữ chỗ chuẩn hệ thống hỗ trợ
            </summary>
            <div className="mt-1.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-40 overflow-y-auto">
              {supportedPlaceholders.map((p) => (
                <div key={p.key} className="break-words">
                  <code className="font-mono font-bold text-sky-900">{`\${${p.key}}`}</code>: {p.description}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
};
