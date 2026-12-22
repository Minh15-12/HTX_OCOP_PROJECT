import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from 'lucide-react';

interface FieldPhotoLightboxProps {
  photos: string[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onDeletePhoto?: (index: number) => void;
  title?: string;
  imageAlt?: string;
}

export const FieldPhotoLightbox: React.FC<FieldPhotoLightboxProps> = ({
  photos,
  activeIndex,
  onClose,
  onChangeIndex,
  onDeletePhoto,
  title = 'Xem ảnh chụp tại ruộng',
  imageAlt,
}) => {
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    setZoom(1);
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        onChangeIndex((activeIndex + 1) % photos.length);
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(2))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, photos.length, onClose, onChangeIndex]);

  if (activeIndex === null || activeIndex < 0 || activeIndex >= photos.length) {
    return null;
  }

  const currentSrc = photos[activeIndex];
  const hasMultiple = photos.length > 1;

  const handleZoomIn = () => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))));
  const handleResetZoom = () => setZoom(1);
  const handleToggleQuickZoom = () => setZoom((z) => (z > 1 ? 1 : 2));

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-slate-950/92 backdrop-blur-sm flex flex-col animate-fade-in"
    >
      {/* Thanh điều khiển phía trên */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-900/90 border-b border-white/10 text-white"
      >
        <div className="flex items-center gap-2 text-xs font-bold">
          <span>{title}</span>
          <span className="px-2 py-0.5 rounded-full bg-white/15 font-mono text-[11px]">
            Ảnh {activeIndex + 1} / {photos.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoom <= 1}
            aria-label="Thu nhỏ ảnh"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
            <span className="hidden sm:inline">Thu nhỏ</span>
          </button>

          <span className="px-2 py-1 text-xs font-mono font-bold text-emerald-300 min-w-[52px] text-center">
            {Math.round(zoom * 100)}%
          </span>

          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoom >= 3}
            aria-label="Phóng to ảnh"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
            <span className="hidden sm:inline">Phóng to</span>
          </button>

          {zoom > 1 && (
            <button
              type="button"
              onClick={handleResetZoom}
              aria-label="Về kích thước gốc"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Vừa màn hình</span>
            </button>
          )}

          {onDeletePhoto && (
            <button
              type="button"
              onClick={() => {
                const idxToDelete = activeIndex;
                onDeletePhoto(idxToDelete);
                if (photos.length <= 1) {
                  onClose();
                } else {
                  onChangeIndex(Math.max(0, idxToDelete - 1));
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa ảnh</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-200 text-xs font-black cursor-pointer ml-1"
          >
            <X className="w-4 h-4" />
            <span>Đóng</span>
          </button>
        </div>
      </div>

      {/* Khu vực ảnh có thể cuộn khi phóng to */}
      <div className="relative flex-1 overflow-auto flex items-center justify-center p-4">
        {hasMultiple && (
          <button
            type="button"
            aria-label="Ảnh trước"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
            }}
            className="fixed left-3 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center shadow-lg cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <img
          src={currentSrc}
          alt={imageAlt || `Ảnh hiện trường ${activeIndex + 1}`}
          onClick={(e) => {
            e.stopPropagation();
            handleToggleQuickZoom();
          }}
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className={`max-h-[80vh] max-w-[92vw] rounded-2xl shadow-2xl object-contain transition-transform duration-150 select-none ${
            zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
          }`}
        />

        {hasMultiple && (
          <button
            type="button"
            aria-label="Ảnh tiếp theo"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((activeIndex + 1) % photos.length);
            }}
            className="fixed right-3 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center shadow-lg cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Dòng hướng dẫn nhỏ dưới cùng */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="px-4 py-2 text-center text-[11px] text-slate-300 bg-slate-900/80 border-t border-white/10"
      >
        Chạm trực tiếp vào ảnh để phóng to 200% / thu về • Chạm nền tối hoặc bấm <strong>Đóng</strong> để quay lại
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
