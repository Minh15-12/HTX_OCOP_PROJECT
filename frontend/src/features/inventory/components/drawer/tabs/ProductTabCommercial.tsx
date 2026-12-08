import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  Award,
  Star,
  Calendar,
  ShieldCheck,
  Clock,
  AlertTriangle,
  QrCode,
  MapPin,
  FileText,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { ProductItem } from '@/services/productApi';
import { DataFieldRow } from '@/components/common/DataFieldRow';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface ProductTabCommercialProps {
  product: ProductItem;
  onClose?: () => void;
}

const money = (n?: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

export const ProductTabCommercial: React.FC<ProductTabCommercialProps> = ({ product, onClose }) => {
  const navigate = useNavigate();
  const { activeCooperative } = useTenantContextStore();

  const ocopStatus = product.ocop_status || (product.decision_number || product.quality_information?.ocop_cert_number ? 'CERTIFIED' : 'CANDIDATE');
  const star = product.star_rating || product.quality_information?.star_rating || (ocopStatus === 'CERTIFIED' ? 4 : 0);
  const cert = product.quality_information || {};

  const certNumber = product.decision_number || cert.ocop_cert_number;
  const decisionDate = product.decision_date || cert.cert_date;
  const expiryDate = product.expiry_date;

  // Tính số ngày còn lại của hạn 36 tháng
  let daysRemaining: number | null = null;
  let isExpiringSoon = false;
  let isExpired = false;

  if (expiryDate) {
    const diffMs = new Date(expiryDate).getTime() - Date.now();
    daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    isExpired = daysRemaining <= 0;
    isExpiringSoon = !isExpired && daysRemaining <= 180;
  }

  const handleOpenWizard = () => {
    onClose?.();
    navigate('/ocop/dossiers/create', { state: { product } });
  };

  return (
    <div className="space-y-4 font-sans text-xs">
      {/* OCOP Banner theo Trạng thái Pháp lý */}
      {ocopStatus === 'CERTIFIED' ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950 flex items-start gap-3 shadow-2xs">
          <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-extrabold text-sm text-amber-900">
                <span>Chứng nhận OCOP {star} Sao</span>
                <div className="flex items-center">
                  {Array.from({ length: star }).map((_, idx) => (
                    <Star key={idx} className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  ))}
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                Hiệu lực QĐ UBND
              </span>
            </div>
            <p className="text-amber-800 text-[11.5px] leading-relaxed">
              Được Hội đồng thẩm định đánh giá và UBND công nhận theo Quyết định 148/QĐ-TTg &amp; Quyết định 1489/QĐ-TTg của Thủ tướng Chính phủ.
            </p>
          </div>
        </div>
      ) : ocopStatus === 'IN_EVALUATION' ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-4 text-blue-950 flex items-start gap-3 shadow-2xs">
          <div className="p-2 rounded-xl bg-blue-100 text-blue-800 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="font-extrabold text-sm text-blue-900">
              Đang Thẩm Định Hồ Sơ OCOP
            </div>
            <p className="text-blue-800 text-[11.5px] leading-relaxed">
              Hồ sơ đánh giá sản phẩm đang được Hội đồng cấp thẩm quyền thẩm tra và chấm điểm tiêu chí.
            </p>
          </div>
        </div>
      ) : ocopStatus === 'EXPIRED_RENEWAL' ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-rose-950 flex items-start gap-3 shadow-2xs">
          <div className="p-2 rounded-xl bg-rose-100 text-rose-800 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="font-extrabold text-sm text-rose-900">
              Giấy Chứng Nhận OCOP Đã Hết Hạn 36 Tháng
            </div>
            <p className="text-rose-800 text-[11.5px] leading-relaxed">
              Cần lập hồ sơ tái đánh giá theo quy trình sửa đổi bổ sung tại Quyết định 1489/QĐ-TTg.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 text-slate-800 flex items-start justify-between gap-3 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-slate-200 text-slate-700 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-extrabold text-sm text-slate-900">
                Sản Phẩm Tiềm Năng OCOP (Chưa cấp sao)
              </div>
              <p className="text-slate-600 text-[11.5px] leading-relaxed">
                Sản phẩm đang được HTX hoàn thiện các tiêu chuẩn VietGAP, mã số vùng trồng PUC để tham gia chu trình OCOP.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenWizard}
            className="shrink-0 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-xs transition flex items-center gap-1 cursor-pointer"
          >
            <span>Lập Hồ Sơ</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Thông số thương mại & Bao gói */}
      <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-emerald-600" />
          Hồ sơ Thương mại &amp; Bao gói
        </h4>
        {(product.image_url || (product as any).quality_information?.image_url) && (
          <div className="mb-3 p-2.5 bg-white rounded-xl border border-slate-200 flex items-center gap-3 shadow-2xs">
            <img
              src={product.image_url || (product as any).quality_information?.image_url}
              alt={product.product_name}
              className="w-20 h-20 object-cover rounded-lg border border-slate-200 shrink-0"
            />
            <div className="min-w-0 flex-1 text-[11.5px] text-slate-600 space-y-0.5 break-words whitespace-normal">
              <span className="font-black text-slate-900 block">Bao bì &amp; Nhãn mác thương phẩm</span>
              <p className="text-[11px] text-slate-500 leading-snug">
                Hình ảnh đăng ký công bố chất lượng, mã vạch GS1 và nhãn mác lưu hành thị trường chuẩn QĐ 148.
              </p>
            </div>
          </div>
        )}
        <div className="divide-y divide-slate-200/60 text-xs">
          <DataFieldRow label="Tên thương mại sản phẩm" value={product.product_name} />
          <DataFieldRow label="Mã sản phẩm (SKU)" value={product.product_code} isMono />
          <DataFieldRow
            label="Thương hiệu HTX"
            value={product.brand || activeCooperative?.legal_name || 'Hợp tác xã'}
          />
          <DataFieldRow label="Ngành hàng OCOP (QĐ 148)" value={product.category} />
          <DataFieldRow
            label="Mã số thương phẩm GS1 (GTIN-13)"
            value={
              product.gtin_barcode ? (
                <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                  {product.gtin_barcode}
                </span>
              ) : (
                <span className="text-slate-400 italic">Chưa đăng ký mã vạch GS1</span>
              )
            }
          />
          <DataFieldRow
            label="Vùng trồng & Thửa đất (PUC)"
            value={
              product.puc_code ||
              product.production_unit_name ||
              (product.production_units_summary && product.production_units_summary.length > 0) ||
              (product.farm_plot_names && product.farm_plot_names.length > 0) ||
              product.farm_plot_name ? (
                <div className="space-y-1.5 text-right">
                  {product.production_units_summary && product.production_units_summary.length > 0 ? (
                    <div className="flex flex-wrap justify-end gap-1">
                      {product.production_units_summary.map((u) => (
                        <span
                          key={u.id}
                          className="font-mono font-bold text-[10.5px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                        >
                          {u.name} ({u.puc_code || u.unit_code})
                        </span>
                      ))}
                    </div>
                  ) : (product.puc_code || product.production_unit_name) ? (
                    <div className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 inline-block break-words whitespace-normal">
                      {product.puc_code || product.production_unit_name}
                    </div>
                  ) : null}
                  {product.farm_plots_summary && product.farm_plots_summary.length > 0 ? (
                    <div className="text-[11px] text-slate-600 font-medium break-words whitespace-normal">
                      {product.farm_plots_summary.length} thửa liên kết:{' '}
                      <span className="font-mono font-bold text-slate-800">
                        {product.farm_plots_summary.map((pl) => pl.plot_code).join(', ')}
                      </span>
                    </div>
                  ) : product.farm_plot_name ? (
                    <div className="text-[11px] text-slate-600 font-medium">{product.farm_plot_name}</div>
                  ) : null}
                </div>
              ) : (
                <span className="text-slate-400 italic">Chưa gán vùng trồng / thửa đất</span>
              )
            }
          />
          <DataFieldRow
            label="Quy cách đóng gói"
            value={
              typeof product.specification === 'string'
                ? product.specification
                : (product.specification as any)?.package ||
                  (product.specification as any)?.packaging ||
                  'Chưa cập nhật'
            }
          />
          <DataFieldRow
            label="Giá bán tham chiếu"
            value={
              <span className="font-bold text-emerald-800 font-mono text-sm">
                {money(product.price)} / {product.unit || 'Kg'}
              </span>
            }
          />
        </div>
      </div>

      {/* Hồ sơ pháp lý & Chu kỳ hiệu lực 36 tháng */}
      <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
          <Award className="w-3.5 h-3.5 text-emerald-600" />
          Chứng nhận Chất lượng &amp; Chu kỳ hiệu lực 36 tháng
        </h4>
        <div className="divide-y divide-slate-200/60 text-xs">
          <DataFieldRow
            label="Tiêu chuẩn kỹ thuật áp dụng"
            value={
              <span className="font-bold text-slate-800">
                {product.standard_applied || 'VietGAP TCVN 11892-1:2017'}
              </span>
            }
          />
          <DataFieldRow
            label="Số Quyết định cấp sao UBND"
            value={
              certNumber ? (
                <span className="font-mono font-bold text-slate-800">{certNumber}</span>
              ) : (
                <span className="text-slate-400 italic">Chưa có quyết định</span>
              )
            }
          />
          <DataFieldRow
            label="Ngày ban hành Quyết định"
            value={
              decisionDate ? (
                <span className="font-mono text-slate-800">{decisionDate}</span>
              ) : (
                <span className="text-slate-400 italic">Chưa có</span>
              )
            }
          />
          <DataFieldRow
            label="Hạn hiệu lực Giấy chứng nhận"
            value={
              expiryDate ? (
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-800">{expiryDate}</span>
                  {isExpired ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                      Đã quá hạn
                    </span>
                  ) : isExpiringSoon ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      Còn {daysRemaining} ngày (Cần tái đánh giá)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Còn {daysRemaining} ngày
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-slate-400 italic">36 tháng kể từ ngày ký QĐ</span>
              )
            }
          />
          <DataFieldRow
            label="Thời hạn bảo quản thành phẩm"
            value={`${cert.shelf_life_days || 21} ngày kể từ ngày đóng gói`}
          />
          <DataFieldRow
            label="Điều kiện nhiệt độ lưu kho"
            value={cert.storage_condition || 'Bảo quản mát 8-12°C, độ ẩm 85-90%'}
          />
        </div>
      </div>

      {/* Câu chuyện sản phẩm OCOP (Product Story) */}
      <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
          Câu chuyện sản phẩm OCOP (Tiêu chuẩn QĐ 148)
        </h4>
        {product.product_story ? (
          <div className="p-3 bg-white rounded-xl border border-slate-200 text-slate-700 leading-relaxed italic text-[11.5px] whitespace-normal break-words">
            "{product.product_story}"
          </div>
        ) : (
          <p className="text-slate-400 italic text-[11.5px]">
            Chưa cập nhật nội dung câu chuyện sản phẩm. Bạn có thể chỉnh sửa để bổ sung văn hóa bản địa, lịch sử canh tác và giá trị truyền thống.
          </p>
        )}
      </div>

      {/* Hành động liên kết Wizard OCOP */}
      <div className="pt-2">
        <button
          type="button"
          onClick={handleOpenWizard}
          className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition shadow-xs cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>Lập / Quản Lý Hồ Sơ Đánh Giá OCOP Sản Phẩm Này</span>
          <ExternalLink className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

