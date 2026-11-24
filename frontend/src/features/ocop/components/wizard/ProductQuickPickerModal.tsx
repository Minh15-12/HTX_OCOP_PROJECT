import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  Package,
  Award,
  Star,
  ShieldCheck,
  Clock,
  AlertTriangle,
  QrCode,
  MapPin,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { productApi, ProductItem, OCOP_STANDARDS_CATEGORIES } from '@/services/productApi';

interface ProductQuickPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProduct: (product: ProductItem) => void;
  selectedProductId?: string;
}

export const ProductQuickPickerModal: React.FC<ProductQuickPickerModalProps> = ({
  isOpen,
  onClose,
  onSelectProduct,
  selectedProductId,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Lấy dữ liệu sản phẩm thật từ Backend / LocalStorage
  const { data: products = [], isLoading } = useQuery<ProductItem[]>({
    queryKey: ['products', 'quick-picker'],
    queryFn: () => productApi.getProducts(),
    enabled: isOpen,
    staleTime: 60 * 1000,
  });

  // Lọc sản phẩm
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCategory = selectedCategory === 'ALL' || p.category === selectedCategory;
      if (!matchCategory) return false;

      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      const matchName = p.product_name?.toLowerCase().includes(q);
      const matchCode = p.product_code?.toLowerCase().includes(q);
      const matchPuc = p.puc_code?.toLowerCase().includes(q) || p.farm_plot_name?.toLowerCase().includes(q);
      const matchGtin = p.gtin_barcode?.toLowerCase().includes(q);
      const matchBrand = p.brand?.toLowerCase().includes(q);

      return matchName || matchCode || matchPuc || matchGtin || matchBrand;
    });
  }, [products, selectedCategory, searchTerm]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in font-sans">
      <div className="bg-white rounded-2xl shadow-modal border border-slate-100 w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50 via-teal-50/40 to-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-xs">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  Chọn Nhanh Từ Danh Mục Sản Phẩm OCOP Của HTX
                </h3>
                <span className="text-[10.5px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full border border-emerald-300">
                  {products.length} sản phẩm
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Tự động điền 100% tên, mã SKU, ngành hàng QĐ 148, mã vùng trồng PUC, GTIN-13 và câu chuyện sản phẩm.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm theo tên sản phẩm, mã SKU, mã PUC, mã vạch GTIN-13..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            />
          </div>
          <div className="sm:w-64">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">-- Tất cả ngành hàng --</option>
              {OCOP_STANDARDS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Product Cards Grid List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-2">
              <Loader2 className="w-7 h-7 text-emerald-600 animate-spin" />
              <span className="text-xs font-semibold">Đang nạp danh mục sản phẩm OCOP...</span>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-14 px-4 bg-slate-50 border border-dashed border-slate-200 rounded-2xl">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h4 className="font-bold text-slate-700 text-sm">Không tìm thấy sản phẩm phù hợp</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Không có sản phẩm nào khớp với từ khóa tìm kiếm. Bạn có thể thêm sản phẩm mới trong menu "Sản phẩm OCOP" hoặc tiếp tục điền thủ công.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredProducts.map((p) => {
                const ocopStatus =
                  p.ocop_status ||
                  (p.decision_number || p.quality_information?.ocop_cert_number
                    ? 'CERTIFIED'
                    : 'CANDIDATE');
                const star =
                  p.star_rating ||
                  p.quality_information?.star_rating ||
                  (ocopStatus === 'CERTIFIED' ? 4 : 0);
                const imageUrl = p.image_url || p.quality_information?.image_url;
                const isSelected = selectedProductId === p.id;

                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 text-xs ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-subtle'
                    }`}
                  >
                    <div>
                      {/* Header SKU & Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[10.5px]">
                          {p.product_code}
                        </span>
                        {ocopStatus === 'CERTIFIED' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[10.5px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300">
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            OCOP {star} Sao
                          </span>
                        ) : ocopStatus === 'IN_EVALUATION' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[10.5px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                            <Clock className="w-3 h-3 text-blue-600" />
                            Đang thẩm định
                          </span>
                        ) : ocopStatus === 'EXPIRED_RENEWAL' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[10.5px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            Quá hạn 36T
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-[10.5px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            Tiềm năng OCOP
                          </span>
                        )}
                      </div>

                      {/* Info & Thumbnail */}
                      <div className="flex items-start gap-3 mt-2.5">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={p.product_name}
                            className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-50"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                            <Package className="w-6 h-6 text-slate-300" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-black text-slate-900 text-[13px] leading-snug line-clamp-1">
                            {p.product_name}
                          </h4>
                          <p className="text-slate-500 text-[11px] truncate mt-0.5">{p.category}</p>
                          {p.brand && (
                            <p className="text-emerald-700 font-semibold text-[10.5px] mt-0.5">
                              Thương hiệu: {p.brand}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Origin & GS1 Details */}
                      <div className="mt-2.5 pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-[10.5px]">
                        <div>
                          <span className="text-slate-400 block">Vùng trồng (PUC):</span>
                          <span className="font-mono font-bold text-slate-800 truncate block">
                            {p.puc_code || p.farm_plot_name || 'Chưa gán mã PUC'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Mã vạch GS1:</span>
                          <span className="font-mono font-bold text-slate-800 truncate block">
                            {p.gtin_barcode || 'Chưa có mã vạch'}
                          </span>
                        </div>
                      </div>

                      {/* Product Story snippet */}
                      {p.product_story && (
                        <p className="mt-2 text-[10.5px] text-slate-600 italic line-clamp-1 bg-slate-50 p-1.5 rounded-lg border border-slate-200/60">
                          "{p.product_story}"
                        </p>
                      )}
                    </div>

                    {/* Button Select */}
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProduct(p);
                        onClose();
                      }}
                      className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                      <span>Chọn sản phẩm này vào hồ sơ OCOP</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-500 text-[11.5px]">
            Hiển thị <strong>{filteredProducts.length}</strong> / {products.length} sản phẩm OCOP
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-700 hover:bg-white transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
