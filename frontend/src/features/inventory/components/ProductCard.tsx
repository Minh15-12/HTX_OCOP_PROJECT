import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, ShieldCheck, QrCode, Clock, AlertTriangle, FileText, ChevronRight, Award, Package, Eye, RotateCw, Pencil } from 'lucide-react';
import { ProductItem } from '@/services/productApi';

interface ProductCardProps {
  product: ProductItem;
  onOpenAttachLot: (productId: string) => void;
  onSelectProduct?: (product: ProductItem) => void;
  onEditProduct?: (product: ProductItem) => void;
  onOpenDossierWizard?: (product: ProductItem) => void;
  onViewDossier?: (dossierId?: string) => void;
  isSelected?: boolean;
}

const money = (n?: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onOpenAttachLot,
  onSelectProduct,
  onEditProduct,
  onOpenDossierWizard,
  onViewDossier,
  isSelected,
}) => {
  const navigate = useNavigate();
  const ocopStatus = product.ocop_status || (product.decision_number || product.quality_information?.ocop_cert_number ? 'CERTIFIED' : 'CANDIDATE');
  const star = product.star_rating || product.quality_information?.star_rating || (ocopStatus === 'CERTIFIED' ? 4 : 0);
  const certNum = product.decision_number || product.quality_information?.ocop_cert_number || 'Chưa cấp số';
  const expiryDate = product.expiry_date;
  const imageUrl = product.image_url || product.quality_information?.image_url;

  // Tính số ngày còn lại của hạn 36 tháng
  let daysRemaining: number | null = null;
  let isExpiringSoon = false;
  let isExpired = false;

  if (expiryDate) {
    const diffMs = new Date(expiryDate).getTime() - Date.now();
    daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    isExpired = daysRemaining <= 0;
    isExpiringSoon = !isExpired && daysRemaining <= 180; // Dưới 6 tháng (180 ngày)
  }

  const renderStatusBadge = () => {
    switch (ocopStatus) {
      case 'CERTIFIED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            Đạt OCOP {star} Sao
          </span>
        );
      case 'IN_EVALUATION':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-900 border border-blue-200 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-blue-600 animate-spin" />
            Đang Thẩm Định
          </span>
        );
      case 'EXPIRED_RENEWAL':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-900 border border-rose-200 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            Quá Hạn 36 Tháng
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            Dự Kiến Tham Gia
          </span>
        );
    }
  };

  return (
    <div
      onClick={() => onSelectProduct?.(product)}
      className={`bg-white border rounded-2xl p-5 transition-all flex flex-col justify-between relative group cursor-pointer ${
        isSelected
          ? 'border-emerald-600 ring-2 ring-emerald-500/30 shadow-panel bg-emerald-50/20'
          : 'border-[#e7e9ec] shadow-subtle hover:shadow-panel hover:border-emerald-300'
      }`}
    >
      <div>
        {/* Header Card: Mã SKU & Trạng thái OCOP */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              {product.product_code}
            </span>
            {product.product_group_code && (
              <span
                className="text-[10px] font-mono font-bold text-sky-800 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-md"
                title={`Bộ sản phẩm OCOP: ${product.product_group_code}`}
              >
                {product.product_group_code}
              </span>
            )}
          </div>
          {renderStatusBadge()}
        </div>

        {/* Thông tin sản phẩm kèm ảnh Thumbnail */}
        <div className="mt-3 flex items-start gap-3">
          {imageUrl ? (
            <div className="w-14 h-14 rounded-xl border border-slate-200 overflow-hidden shrink-0 bg-slate-50 shadow-2xs">
              <img src={imageUrl} alt={product.product_name} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
              <Package className="w-6 h-6 text-slate-300" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="font-black text-[14.5px] text-slate-900 leading-snug group-hover:text-emerald-700 transition-colors line-clamp-2">
              {product.product_name}
            </h3>
            <p className="text-[11.5px] text-slate-500 mt-0.5 truncate">{product.category}</p>
            {product.specification && (
              <p className="text-[11px] text-slate-400 italic truncate mt-0.5">
                {typeof product.specification === 'string'
                  ? product.specification
                  : (product.specification as any)?.package ||
                    (product.specification as any)?.packaging ||
                    JSON.stringify(product.specification)}
              </p>
            )}
          </div>
        </div>

        {/* Dữ liệu vùng trồng PUC & GS1 nếu có */}
        {(product.puc_code || product.farm_plot_name) && (
          <div className="mt-2 text-[10.5px] font-medium text-emerald-800 bg-emerald-50/60 px-2.5 py-1 rounded-lg border border-emerald-100 flex items-center justify-between">
            <span>Mã vùng trồng (PUC):</span>
            <span className="font-mono font-bold text-emerald-900">{product.puc_code || product.farm_plot_name}</span>
          </div>
        )}

        {/* Box Quyết định OCOP / Lập hồ sơ OCOP phân luồng thông minh */}
        {ocopStatus === 'CERTIFIED' ? (
          <div className="mt-3.5 p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                  Quyết Định Công Nhận:
                </div>
                <div className="text-[11.5px] font-extrabold text-slate-800 font-mono">{certNum}</div>
              </div>
              <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs">
                {Array.from({ length: star }).map((_, idx) => (
                  <Star key={idx} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                ))}
                <span className="text-[11.5px] font-black text-amber-800 ml-0.5">{star} sao</span>
              </div>
            </div>

            {/* Cảnh báo chu kỳ 36 tháng */}
            {expiryDate && (
              <div className="pt-1.5 border-t border-amber-200/60 flex items-center justify-between text-[10px]">
                <span className="text-slate-500 font-medium">Hiệu lực 36 tháng:</span>
                {isExpired ? (
                  <span className="font-bold text-rose-700 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Hết hạn ({expiryDate})
                  </span>
                ) : isExpiringSoon ? (
                  <span className="font-bold text-amber-700 flex items-center gap-1" title="Cần lập hồ sơ tái đánh giá">
                    <Clock className="w-3 h-3 text-amber-600" /> Còn {daysRemaining} ngày ({expiryDate})
                  </span>
                ) : (
                  <span className="font-semibold text-emerald-800 font-mono">
                    Đến {expiryDate}
                  </span>
                )}
              </div>
            )}

            {isExpired ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDossierWizard?.(product);
                }}
                className="w-full py-1.5 px-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>🔄 Lập Hồ Sơ Tái Đánh Giá OCOP</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (product.dossier_id) {
                    navigate(`/ocop/dossiers/${product.dossier_id}`);
                  } else {
                    onSelectProduct?.(product);
                  }
                }}
                className="w-full py-1 px-2 bg-amber-100/80 hover:bg-amber-200 text-amber-900 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-amber-700" />
                <span>Xem Hồ Sơ &amp; Quyết Định Cấp Sao</span>
              </button>
            )}
          </div>
        ) : ocopStatus === 'IN_EVALUATION' ? (
          <div className="mt-3.5 p-2.5 bg-blue-50/80 border border-blue-200 rounded-xl space-y-2">
            <div className="text-[11px] text-blue-900 flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Hồ sơ đang được Hội đồng thẩm định đánh giá</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (product.dossier_id) {
                  navigate(`/ocop/dossiers/${product.dossier_id}`);
                } else {
                  navigate('/ocop/dossiers');
                }
              }}
              className="w-full py-1.5 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>🔍 Xem Tiến Độ Thẩm Định Hồ Sơ</span>
            </button>
          </div>
        ) : ocopStatus === 'EXPIRED_RENEWAL' ? (
          <div className="mt-3.5 p-2.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
            <div className="text-[11px] text-rose-800 flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>Đã hết hạn 36 tháng — Cần tái đánh giá</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDossierWizard?.(product);
              }}
              className="w-full py-1.5 px-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>🔄 Lập Hồ Sơ Tái Đánh Giá OCOP</span>
            </button>
          </div>
        ) : (
          <div className="mt-3.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>Chưa hoàn thiện hồ sơ đánh giá OCOP</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDossierWizard?.(product);
              }}
              className="w-full py-1.5 px-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
            >
              <span>📋 Lập Hồ Sơ Đánh Giá OCOP</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Linked GS1 Lots status */}
        <div className="mt-3 p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-emerald-700" />
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                Lô tem GS1 liên kết:
              </div>
              <div className="text-[11.5px] font-black text-slate-900">
                {product.lots_count ?? 0} lô thu hoạch đang lưu hành
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAttachLot(product.id);
            }}
            className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            + Gán thêm lô
          </button>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[12.8px] gap-2">
        <div>
          <div className="text-[10px] text-slate-400 font-bold">Giá bán tham chiếu:</div>
          <div className="font-black text-emerald-700 text-base">{money(product.price)}</div>
        </div>
        <div className="flex items-center gap-1.5">
          {onEditProduct && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEditProduct(product);
              }}
              title="Chỉnh sửa sản phẩm"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              Sửa
            </button>
          )}
          <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
            {product.unit || 'Kg'}
          </span>
        </div>
      </div>
    </div>
  );
};
