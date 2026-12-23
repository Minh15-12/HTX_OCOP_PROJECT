import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Award,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  FileSpreadsheet,
  BookOpen,
  Filter,
  Building2,
  Layers,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  productApi,
  ProductItem,
  CreateProductPayload,
  AttachProductLotPayload,
  OcopProductStatus,
  OCOP_STANDARDS_CATEGORIES,
} from '@/services/productApi';
import { fetchHarvests } from '@/services/harvestApi';
import { fetchAllPlots, fetchProductionUnits, FarmPlot, ProductionUnit } from '@/services/farmPlotApi';
import type { HarvestItem } from '@/types/agriculture';
import { exportToExcel } from '@/utils/exportUtils';
import { Pagination } from '@/components/ui/Pagination';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { ProductCard } from '../components/ProductCard';
import { CreateProductModal } from '../components/CreateProductModal';
import { AttachLotModal } from '../components/AttachLotModal';
import { OcopProductCatalogueModal } from '../components/OcopProductCatalogueModal';
import { ProductDrawer } from '../components/drawer/ProductDrawer';
import { ProductKpiCards } from '../components/ProductKpiCards';
import { FinishedWarehousesTab } from '../components/FinishedWarehousesTab';

export const ProductsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeCooperative } = useTenantContextStore();

  const [activeTab, setActiveTab] = useState<'products' | 'warehouses'>('products');
  const [search, setSearch] = useState('');
  const [starFilter, setStarFilter] = useState<number | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<OcopProductStatus | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'danger' } | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [catalogueModalOpen, setCatalogueModalOpen] = useState(false);

  const showToast = (message: string, type: 'success' | 'danger' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Queries
  const { data: products = [], isLoading: loadingProducts } = useQuery<ProductItem[]>({
    queryKey: ['products'],
    queryFn: () => productApi.getProducts(),
  });

  const { data: harvests = [] } = useQuery<HarvestItem[]>({
    queryKey: ['harvests'],
    queryFn: () => fetchHarvests(),
  });

  const { data: plots = [] } = useQuery<FarmPlot[]>({
    queryKey: ['farm-plots'],
    queryFn: () => fetchAllPlots(),
  });

  const { data: productionUnits = [] } = useQuery<ProductionUnit[]>({
    queryKey: ['production-units'],
    queryFn: () => fetchProductionUnits(),
  });

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateProductPayload>({
    product_code: `PRD-${Date.now().toString().slice(-4)}`,
    product_name: '',
    category: OCOP_STANDARDS_CATEGORIES[0],
    product_group_code: '',
    specification: '',
    brand: activeCooperative?.legal_name || '',
    production_unit_id: '',
    production_unit_ids: [],
    farm_plot_ids: [],
    star_rating: 3,
    price: 0,
    unit: 'kg',
  });
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<ProductItem | null>(null);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedLotId, setSelectedLotId] = useState<string>('');
  const [attachQuantity, setAttachQuantity] = useState<number>(0);

  // Mutations
  const createProductMutation = useMutation({
    mutationFn: (payload: CreateProductPayload) => productApi.createProduct(payload),
    onSuccess: (newProd) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setCreateModalOpen(false);
      setEditingProductId(null);
      showToast(`Đã thêm sản phẩm OCOP "${newProd.product_name}" thành công!`);
    },
    onError: (err: any) => showToast(err?.message || err?.response?.data?.message || 'Có lỗi khi tạo sản phẩm', 'danger'),
  });

  const updateProductMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CreateProductPayload> }) =>
      productApi.updateProduct(id, payload),
    onSuccess: (updatedProd) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setCreateModalOpen(false);
      setEditingProductId(null);
      setSelectedProduct(updatedProd);
      showToast(`Đã cập nhật sản phẩm "${updatedProd.product_name}" thành công!`);
    },
    onError: (err: any) => showToast(err?.message || err?.response?.data?.message || 'Có lỗi khi cập nhật sản phẩm', 'danger'),
  });

  const deleteProductMutation = useMutation({
    mutationFn: (id: string) => productApi.deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setDeleteConfirmProduct(null);
      setSelectedProduct(null);
      showToast('Đã xóa sản phẩm OCOP thành công!');
    },
    onError: (err: any) => {
      showToast(err?.message || err?.response?.data?.message || 'Không thể xóa sản phẩm OCOP', 'danger');
    },
  });

  const attachLotMutation = useMutation({
    mutationFn: ({ productId, payload }: { productId: string; payload: AttachProductLotPayload }) => productApi.attachLotToProduct(productId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['productLots'] });
      setAttachModalOpen(false);
      showToast('Đã liên kết Lô thu hoạch GS1 vào sản phẩm OCOP thành công!');
    },
    onError: (err: any) => showToast(err?.message || err?.response?.data?.message || 'Có lỗi khi liên kết lô thu hoạch', 'danger'),
  });

  const normalizeSearch = (s: string) =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const filteredProducts = products.filter((p) => {
    const term = normalizeSearch(search);
    const matchSearch =
      !term ||
      normalizeSearch(p.product_name).includes(term) ||
      normalizeSearch(p.product_code).includes(term) ||
      normalizeSearch(p.category).includes(term) ||
      normalizeSearch(p.puc_code || '').includes(term) ||
      normalizeSearch(p.gtin_barcode || '').includes(term);

    const ocopStatus = p.ocop_status || (p.decision_number || p.quality_information?.ocop_cert_number ? 'CERTIFIED' : 'CANDIDATE');
    const star = p.star_rating || p.quality_information?.star_rating || (ocopStatus === 'CERTIFIED' ? 4 : 0);

    const matchStar =
      starFilter === 'ALL' ||
      (starFilter === 0 ? star === 0 : star === starFilter);

    const matchCategory =
      categoryFilter === 'ALL' || p.category === categoryFilter;

    const matchStatus =
      statusFilter === 'ALL' || ocopStatus === statusFilter;

    return matchSearch && matchStar && matchCategory && matchStatus;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search, starFilter, categoryFilter, statusFilter]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  const totalStar5 = products.filter(
    (p) => (p.star_rating || p.quality_information?.star_rating) === 5
  ).length;
  const totalStar4 = products.filter(
    (p) => (p.star_rating || p.quality_information?.star_rating) === 4
  ).length;
  const totalStar3 = products.filter(
    (p) => (p.star_rating || p.quality_information?.star_rating) === 3
  ).length;
  const totalLotsLinked = products.reduce((sum, p) => sum + (p.lots_count || 0), 0);

  const handleOpenAttachLot = (productId?: string) => {
    const targetProdId = productId || products[0]?.id || '';
    if (targetProdId) setSelectedProductId(targetProdId);
    const targetProd = products.find((p) => p.id === targetProdId);
    const blockedStatuses = ['RECALLED', 'EXPIRED', 'REJECTED', 'TRANSFORMED', 'DISPOSED', 'CANCELLED'];
    const allowedPlotIds = targetProd?.farm_plot_ids?.length
      ? targetProd.farm_plot_ids
      : targetProd?.farm_plot_id
      ? [targetProd.farm_plot_id]
      : [];
    const allowedUnitIds = targetProd?.production_unit_ids?.length
      ? targetProd.production_unit_ids
      : targetProd?.production_unit_id
      ? [targetProd.production_unit_id]
      : [];
    const targetPucs = (targetProd?.puc_code || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const validLotHarvest = harvests.find((h) => {
      if (!h.lot_id) return false;
      const st = String((h as any).lot_status || 'CREATED').toUpperCase();
      if (blockedStatuses.includes(st)) return false;
      if (
        h.quality_grade === 'REJECT' ||
        h.kcs_status === 'REJECTED' ||
        h.kcs_quick_lab?.test_result === 'LAB_REJECTED' ||
        h.is_phi_cleared === false
      ) {
        return false;
      }
      if (allowedPlotIds.length > 0 && h.plot_id && !allowedPlotIds.includes(h.plot_id)) return false;
      const harvestPlot = plots.find((pl) => pl.id === h.plot_id);
      const harvestUnitId = (h as any).production_unit_id || harvestPlot?.production_unit_id;
      if (
        allowedPlotIds.length === 0 &&
        allowedUnitIds.length > 0 &&
        harvestUnitId &&
        !allowedUnitIds.includes(harvestUnitId)
      ) {
        return false;
      }
      const hPucCandidates = [
        (h as any).puc_code,
        (h as any).unit_code,
        harvestPlot?.unit_code,
        (harvestPlot as any)?.puc_code,
      ]
        .flatMap((v) => String(v || '').split(','))
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      if (
        targetPucs.length > 0 &&
        hPucCandidates.length > 0 &&
        !hPucCandidates.some((code) => targetPucs.includes(code))
      ) {
        return false;
      }
      return true;
    });
    setSelectedLotId(validLotHarvest?.lot_id || '');
    setAttachQuantity(Number(validLotHarvest?.quantity_kg || 0));
    setAttachModalOpen(true);
  };

  const handleOpenEditProduct = (prod: ProductItem) => {
    setEditingProductId(prod.id);
    const resolvedPlotIds = prod.farm_plot_ids?.length
      ? prod.farm_plot_ids
      : prod.farm_plot_id
      ? [prod.farm_plot_id]
      : [];
    const resolvedUnitIds = prod.production_unit_ids?.length
      ? prod.production_unit_ids
      : prod.production_unit_id
      ? [prod.production_unit_id]
      : [];
    const normalizedSpec =
      typeof prod.specification === 'string'
        ? prod.specification
        : prod.specification && typeof prod.specification === 'object'
        ? (prod.specification as any).package ||
          (prod.specification as any).packaging ||
          JSON.stringify(prod.specification)
        : '';
    setCreateForm({
      product_code: prod.product_code,
      product_name: prod.product_name,
      category: prod.category,
      product_group_code: prod.product_group_code || '',
      specification: normalizedSpec,
      brand: prod.brand || activeCooperative?.legal_name || '',
      puc_code: prod.puc_code || '',
      production_unit_id: prod.production_unit_id || resolvedUnitIds[0] || '',
      production_unit_ids: resolvedUnitIds,
      farm_plot_id: prod.farm_plot_id || resolvedPlotIds[0] || '',
      farm_plot_ids: resolvedPlotIds,
      gtin_barcode: prod.gtin_barcode || '',
      standard_applied: prod.standard_applied || '',
      product_story: prod.product_story || '',
      ocop_status: prod.ocop_status || 'CANDIDATE',
      decision_number: prod.decision_number || '',
      decision_date: prod.decision_date || '',
      expiry_date: prod.expiry_date || '',
      dossier_id: prod.dossier_id || '',
      star_rating: prod.star_rating,
      price: prod.price || 0,
      unit: prod.unit || 'kg',
      image_url: prod.image_url || prod.quality_information?.image_url || '',
    });
    setSelectedProduct(null);
    setCreateModalOpen(true);
  };

  const handleExportProductsExcel = () => {
    if (!products || products.length === 0) {
      showToast('Không có sản phẩm nào để xuất Excel!', 'danger');
      return;
    }
    const exportRows = products.map((p, index) => {
      const rating = p.star_rating || p.quality_information?.star_rating;
      return {
        STT: index + 1,
        'Mã sản phẩm': p.product_code,
        'Tên sản phẩm OCOP': p.product_name,
        'Phân hạng OCOP': rating ? `${rating} sao` : 'Chưa phân hạng',
        'Danh mục': p.category,
        'Thương hiệu': p.brand || activeCooperative?.legal_name || 'Hợp tác xã',
        'Quy cách đóng gói': p.specification || '',
        'Giá bán tham chiếu': p.price ? `${p.price.toLocaleString('vi-VN')} đ` : '-',
        'Đơn vị tính': p.unit || 'Kg',
        'Trạng thái': p.status === 'ACTIVE' ? 'Đang lưu hành' : 'Tạm ngưng',
      };
    });
    exportToExcel(exportRows, 'Danh_Muc_San_Pham_OCOP', 'SanPhamOCOP');
    showToast('Xuất danh mục sản phẩm OCOP sang file Excel (.xlsx) thành công!');
  };

  return (
    <div className="space-y-4 pb-12 animate-fade-in font-sans">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-modal text-white text-xs font-extrabold flex items-center gap-2 animate-bounce ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertCircle className="w-4 h-4" />
          )}
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#e7e9ec] p-4 rounded-2xl shadow-subtle">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-black uppercase tracking-wider">
            <Award className="w-4 h-4 text-emerald-600" /> Chu trình Đánh giá & Phân hạng OCOP (QĐ 148/QĐ-TTg)
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Danh Mục Sản Phẩm OCOP & Liên Kết Lô GS1
          </h1>
          <p className="text-[12.8px] text-slate-500 mt-0.5">
            Quản lý nhãn hiệu, số quyết định cấp sao UBND và liên kết lô tem truy xuất nguồn gốc GS1 từ ruộng đất.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCatalogueModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-extrabold text-[12.5px] border border-amber-300 transition-all cursor-pointer shadow-xs"
            title="In trực tiếp hoặc tải PDF Catalogue OCOP chuẩn khổ A4"
          >
            <BookOpen className="w-4 h-4 text-amber-700" />
            In Catalogue OCOP
          </button>
          <button
            onClick={() => handleExportProductsExcel()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[12.5px] border border-slate-300 transition-all cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Xuất Excel Sản Phẩm
          </button>
          <button
            onClick={() => handleOpenAttachLot()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[12.5px] border border-slate-300 transition-all cursor-pointer shadow-xs"
          >
            <LinkIcon className="w-4 h-4 text-emerald-700" />
            Liên kết Lô tem GS1
          </button>
          <button
            onClick={() => {
              setEditingProductId(null);
              setCreateForm({
                product_code: `PRD-${Date.now().toString().slice(-4)}`,
                product_name: '',
                category: OCOP_STANDARDS_CATEGORIES[0],
                product_group_code: '',
                specification: '',
                brand: activeCooperative?.legal_name || '',
                production_unit_id: '',
                production_unit_ids: [],
                farm_plot_ids: [],
                star_rating: 3,
                price: 0,
                unit: 'kg',
              });
              setCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[12.5px] shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm sản phẩm mới
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <ProductKpiCards
        totalProducts={products.length}
        totalStar5={totalStar5}
        totalStar4={totalStar4}
        totalStar3={totalStar3}
        totalLotsLinked={totalLotsLinked}
        cooperativeCode={activeCooperative?.short_name || activeCooperative?.cooperative_code || 'HTX'}
      />

      {/* 2-Tabs Navigation Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-2xl shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'products'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Tab 1: Thành Phẩm OCOP &amp; Liên Kết Lô GS1 ({products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('warehouses')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'warehouses'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Tab 2: Kho Thành Phẩm &amp; Bảo Quản</span>
        </button>
      </div>

      {activeTab === 'warehouses' ? (
        <FinishedWarehousesTab />
      ) : (
        <>
          {/* Filter and Search Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-subtle flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Tìm theo tên sản phẩm, mã SKU, PUC, GTIN..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Ngành hàng theo QĐ 148 */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-bold text-slate-500">Ngành hàng:</span>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold text-slate-700 max-w-[170px] truncate"
                >
                  <option value="ALL">Tất cả ngành hàng (6)</option>
                  {OCOP_STANDARDS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Trạng thái Pháp lý */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-bold text-slate-500">Trạng thái OCOP:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold text-slate-700"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="CERTIFIED">Đã đạt sao OCOP</option>
                  <option value="IN_EVALUATION">Đang thẩm định</option>
                  <option value="CANDIDATE">Tiềm năng tham gia</option>
                  <option value="EXPIRED_RENEWAL">Hết hạn 36 tháng</option>
                </select>
              </div>

              {/* Phân hạng Sao */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-bold text-slate-500">Phân hạng:</span>
                <select
                  value={starFilter}
                  onChange={(e) =>
                    setStarFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold text-slate-700"
                >
                  <option value="ALL">Tất cả sao</option>
                  <option value={5}>5 sao (Quốc gia)</option>
                  <option value={4}>4 sao (Tỉnh)</option>
                  <option value={3}>3 sao (Tỉnh)</option>
                  <option value={0}>Chưa cấp sao (0 sao)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Grid of Product Cards */}
          {loadingProducts ? (
            <div className="text-center py-12 text-slate-400 text-xs font-medium">
              Đang nạp danh mục sản phẩm OCOP...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs font-medium">
              Không tìm thấy sản phẩm nào phù hợp điều kiện tìm kiếm.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {paginatedProducts.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onOpenAttachLot={(id) => handleOpenAttachLot(id)}
                    onSelectProduct={(prod) => setSelectedProduct(prod)}
                    onEditProduct={handleOpenEditProduct}
                    onOpenDossierWizard={(prod) =>
                      navigate('/ocop/dossiers/create', { state: { product: prod } })
                    }
                    isSelected={selectedProduct?.id === p.id}
                  />
                ))}
              </div>

              {filteredProducts.length > 0 && (
                <div className="bg-white border border-[#e7e9ec] rounded-2xl p-3 shadow-subtle">
                  <Pagination
                    currentPage={currentPage}
                    totalItems={filteredProducts.length}
                    pageSize={pageSize}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={(newSize) => {
                      setPageSize(newSize);
                      setCurrentPage(1);
                    }}
                    pageSizeOptions={[6, 9, 12, 24]}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Modals */}
      <CreateProductModal
        isOpen={createModalOpen}
        mode={editingProductId ? 'edit' : 'create'}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingProductId(null);
        }}
        form={createForm}
        setForm={setCreateForm}
        plots={plots}
        productionUnits={productionUnits}
        onSubmit={(e) => {
          e.preventDefault();
          if (editingProductId) {
            updateProductMutation.mutate({ id: editingProductId, payload: createForm });
          } else {
            createProductMutation.mutate(createForm);
          }
        }}
        isPending={createProductMutation.isPending || updateProductMutation.isPending}
      />

      <AttachLotModal
        isOpen={attachModalOpen}
        onClose={() => setAttachModalOpen(false)}
        products={products}
        harvests={harvests}
        plots={plots}
        selectedProductId={selectedProductId}
        setSelectedProductId={setSelectedProductId}
        selectedLotId={selectedLotId}
        setSelectedLotId={setSelectedLotId}
        attachQuantity={attachQuantity}
        setAttachQuantity={setAttachQuantity}
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedProductId || !selectedLotId) {
            showToast('Vui lòng chọn đầy đủ sản phẩm và lô thu hoạch!', 'danger');
            return;
          }
          attachLotMutation.mutate({
            productId: selectedProductId,
            payload: {
              lot_id: selectedLotId,
              quantity: attachQuantity,
            },
          });
        }}
        isPending={attachLotMutation.isPending}
      />

      {/* Product Detail Drawer */}
      <ProductDrawer
        product={selectedProduct}
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onEditProduct={handleOpenEditProduct}
        onDeleteProduct={(prod) => setDeleteConfirmProduct(prod)}
        onOpenAttachLot={(id) => {
          setSelectedProduct(null);
          handleOpenAttachLot(id);
        }}
      />

      {/* Delete Product Confirmation Modal */}
      {deleteConfirmProduct && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-modal border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-sm text-slate-900">Xác nhận xóa sản phẩm OCOP</h4>
                <p className="text-xs text-slate-500">
                  Hệ thống chỉ cho phép xóa sản phẩm chưa liên kết lô GS1 và chưa lập hồ sơ OCOP.
                </p>
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <div>Mã sản phẩm: <strong className="font-mono text-slate-800">{deleteConfirmProduct.product_code}</strong></div>
              <div>Tên sản phẩm: <strong className="text-slate-900">{deleteConfirmProduct.product_name}</strong></div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteConfirmProduct(null)}
                disabled={deleteProductMutation.isPending}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => deleteProductMutation.mutate(deleteConfirmProduct.id)}
                disabled={deleteProductMutation.isPending}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                {deleteProductMutation.isPending ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OCOP Product Catalogue Modal (Print & PDF) */}
      <OcopProductCatalogueModal
        isOpen={catalogueModalOpen}
        onClose={() => setCatalogueModalOpen(false)}
        products={filteredProducts}
      />
    </div>
  );
};

export default ProductsPage;
