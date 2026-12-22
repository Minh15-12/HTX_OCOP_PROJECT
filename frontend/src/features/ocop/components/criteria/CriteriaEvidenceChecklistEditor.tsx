import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ClipboardList, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ocopServiceFull } from '@/services/ocopService';
import { useToast } from '@/components/ui/ToastNotification';

export interface ChecklistSchemaItem {
  stt: number;
  code: string;
  label: string;
  mandatory_level: 'REQUIRED' | 'OPTIONAL';
  requirement?: string;
  keywords?: string[];
}

const DEFAULT_14_ITEMS: ChecklistSchemaItem[] = [
  { stt: 1, code: 'MC_01_BUSINESS_REG', label: 'Giấy đăng ký kinh doanh (Giấy CN ĐK HTX)', mandatory_level: 'REQUIRED', keywords: ['đăng ký kinh doanh', 'đk htx'] },
  { stt: 2, code: 'MC_02_PRODUCTION_ELIGIBILITY', label: 'Giấy đủ điều kiện sản xuất / ATTP', mandatory_level: 'REQUIRED', keywords: ['đủ điều kiện', 'attp'] },
  { stt: 3, code: 'MC_03_RAW_MATERIAL', label: 'Nguồn gốc nguyên liệu, vùng trồng & liên kết chuỗi', mandatory_level: 'REQUIRED', keywords: ['nguyên liệu', 'vùng trồng', 'puc'] },
  { stt: 4, code: 'MC_04_QUALITY_DECLARATION', label: 'Công bố chất lượng sản phẩm (Tự công bố + TCCS)', mandatory_level: 'REQUIRED', keywords: ['công bố', 'tccs'] },
  { stt: 5, code: 'MC_05_LAB_TEST', label: 'Phiếu kết quả kiểm nghiệm ATTP ISO/IEC 17025', mandatory_level: 'REQUIRED', keywords: ['kiểm nghiệm', 'iso 17025'] },
  { stt: 6, code: 'MC_06_BARCODE_QR', label: 'Mã số mã vạch GS1 & Tem QR truy xuất nguồn gốc', mandatory_level: 'REQUIRED', keywords: ['mã vạch', 'qr', 'gs1'] },
  { stt: 7, code: 'MC_07_IP_PROTECTION', label: 'Sở hữu trí tuệ (Nhãn hiệu / Chỉ dẫn địa lý)', mandatory_level: 'OPTIONAL', keywords: ['sở hữu trí tuệ', 'nhãn hiệu'] },
  { stt: 8, code: 'MC_08_ENVIRONMENT', label: 'Hồ sơ Bảo vệ môi trường & thu gom bao bì BVTV', mandatory_level: 'REQUIRED', keywords: ['môi trường', 'bvmt'] },
  { stt: 9, code: 'MC_09_QUALITY_SYSTEM', label: 'Hệ thống quản lý chất lượng tiên tiến (VietGAP / GlobalGAP / HACCP)', mandatory_level: 'OPTIONAL', keywords: ['vietgap', 'globalgap', 'haccp'] },
  { stt: 10, code: 'MC_10_ACCOUNTING', label: 'Hồ sơ Kế toán & BCTC theo Thông tư 71/2024/TT-BTC', mandatory_level: 'REQUIRED', keywords: ['kế toán', '71/2024'] },
  { stt: 11, code: 'MC_11_MARKET_PROMOTION', label: 'Phát triển thị trường, hợp đồng bao tiêu & XTTM', mandatory_level: 'OPTIONAL', keywords: ['thị trường', 'bao tiêu'] },
  { stt: 12, code: 'MC_12_PRODUCT_STORY', label: 'Câu chuyện về sản phẩm & Giá trị bản địa', mandatory_level: 'REQUIRED', keywords: ['câu chuyện', 'story'] },
  { stt: 13, code: 'MC_13_INTERNAL_CONTROL', label: 'Kế hoạch kiểm soát nội bộ (ICS), KCS & Nhật ký PHI', mandatory_level: 'REQUIRED', keywords: ['ics', 'phi', 'nhật ký'] },
  { stt: 14, code: 'MC_14_AWARDS', label: 'Giải thưởng, bình chọn uy tín (nếu có)', mandatory_level: 'OPTIONAL', keywords: ['giải thưởng', 'bằng khen'] },
];

interface Props {
  versionId: string;
  initialSchema?: ChecklistSchemaItem[] | null;
  onVersionMutated: () => void;
}

export const CriteriaEvidenceChecklistEditor: React.FC<Props> = ({
  versionId,
  initialSchema,
  onVersionMutated,
}) => {
  const { showToast } = useToast();
  const [items, setItems] = useState<ChecklistSchemaItem[]>(() =>
    Array.isArray(initialSchema) && initialSchema.length > 0 ? initialSchema : []
  );
  const [newItem, setNewItem] = useState({
    code: '',
    label: '',
    mandatory_level: 'REQUIRED' as 'REQUIRED' | 'OPTIONAL',
    keywords: '',
  });

  useEffect(() => {
    setItems(Array.isArray(initialSchema) && initialSchema.length > 0 ? initialSchema : []);
  }, [initialSchema, versionId]);

  const saveMutation = useMutation({
    mutationFn: async (nextItems: ChecklistSchemaItem[]) => {
      const normalized = nextItems.map((it, idx) => ({ ...it, stt: idx + 1 }));
      await ocopServiceFull.updateCriteriaVersion(versionId, {
        evidence_checklist_schema: normalized,
      });
    },
    onSuccess: () => {
      showToast('Đã lưu danh mục minh chứng động cho phiên bản.', 'success');
      onVersionMutated();
    },
    onError: (e: any) => showToast(e?.response?.data?.message || 'Lưu danh mục minh chứng thất bại', 'error'),
  });

  const handleAdd = () => {
    if (!newItem.code.trim() || !newItem.label.trim()) return;
    const code = newItem.code.trim().toUpperCase().replace(/\s+/g, '_');
    const keywords = newItem.keywords
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    setItems((prev) => [
      ...prev,
      {
        stt: prev.length + 1,
        code,
        label: newItem.label.trim(),
        mandatory_level: newItem.mandatory_level,
        keywords: keywords.length > 0 ? keywords : [code.toLowerCase(), newItem.label.trim().toLowerCase()],
      },
    ]);
    setNewItem({ code: '', label: '', mandatory_level: 'REQUIRED', keywords: '' });
  };

  return (
    <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4 text-emerald-700" />
            Danh mục Minh chứng Động của Phiên bản ({items.length > 0 ? `${items.length} mục tùy biến` : 'Đang dùng mặc định 14 mục QĐ 148/1489'})
          </h4>
          <p className="text-[11px] text-slate-500">
            Khi quy định mới thêm/bớt đầu mục minh chứng (VD: Báo cáo kiểm kê Carbon), cấu hình tại đây để Checklist &amp; Biểu 02 tự cập nhật.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setItems(DEFAULT_14_ITEMS)}
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1" /> Nạp 14 mục chuẩn QĐ 148
          </Button>
          <Button
            size="sm"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(items)}
          >
            <Save className="w-3.5 h-3.5 mr-1" /> Lưu danh mục minh chứng
          </Button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {items.map((it, idx) => (
            <div
              key={`${it.code}-${idx}`}
              className="text-xs rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="font-mono font-bold text-emerald-800">{idx + 1}. {it.code}</span>{' '}
                <span className="text-slate-700 break-words">{it.label}</span>{' '}
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    it.mandatory_level === 'REQUIRED'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {it.mandatory_level === 'REQUIRED' ? 'Nhóm A (Bắt buộc)' : 'Nhóm B (Khuyến khích)'}
                </span>
              </div>
              <button
                type="button"
                title="Xóa đầu mục"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <Input
          label="Mã minh chứng"
          placeholder="VD: MC_15_CARBON"
          value={newItem.code}
          onChange={(e) => setNewItem({ ...newItem, code: e.target.value })}
        />
        <Input
          label="Tên đầu mục minh chứng"
          placeholder="VD: Báo cáo kiểm kê Carbon"
          value={newItem.label}
          onChange={(e) => setNewItem({ ...newItem, label: e.target.value })}
        />
        <Select
          label="Mức độ"
          value={newItem.mandatory_level}
          options={[
            { value: 'REQUIRED', label: 'Nhóm A — Bắt buộc' },
            { value: 'OPTIONAL', label: 'Nhóm B — Khuyến khích' },
          ]}
          onChange={(e) => setNewItem({ ...newItem, mandatory_level: e.target.value as 'REQUIRED' | 'OPTIONAL' })}
        />
        <div className="flex gap-1.5 items-end">
          <Input
            label="Từ khóa tự khớp"
            placeholder="carbon, phát thải"
            value={newItem.keywords}
            onChange={(e) => setNewItem({ ...newItem, keywords: e.target.value })}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!newItem.code.trim() || !newItem.label.trim()}
            onClick={handleAdd}
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
