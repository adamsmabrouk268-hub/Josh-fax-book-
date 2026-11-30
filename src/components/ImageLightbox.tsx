import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface LightboxImage {
  src: string;
  title: string;
  subtitle?: string;
}

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ image, onClose }) => {
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragOriginRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(
    null
  );

  // Reset zoom/pan whenever a new image opens
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
  }, [image?.src]);

  // Keyboard shortcuts (Escape, +, -, 0)
  useEffect(() => {
    if (!image) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setScale((prev) => Math.min(MAX_ZOOM, Number((prev + 0.5).toFixed(2))));
      } else if (e.key === '-') {
        setScale((prev) => {
          const next = Math.max(MIN_ZOOM, Number((prev - 0.5).toFixed(2)));
          if (next === 1) setOffset({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [image, onClose]);

  if (!image) return null;

  const zoomIn = () => setScale((prev) => Math.min(MAX_ZOOM, Number((prev + 0.5).toFixed(2))));
  const zoomOut = () =>
    setScale((prev) => {
      const next = Math.max(MIN_ZOOM, Number((prev - 0.5).toFixed(2)));
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };
  const toggleDoubleZoom = () => {
    if (scale > 1) {
      resetZoom();
    } else {
      setScale(2);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scale <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    setOffset({
      x: dragOriginRef.current.startX + dx,
      y: dragOriginRef.current.startY + dy,
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragOriginRef.current = null;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen chart viewer: ${image.title}`}
      data-testid="image-lightbox"
      className="fixed inset-0 z-[70] flex flex-col bg-[#050810]/95 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 pt-safe border-b border-[#1E293B] bg-[#090D16]/90">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">{image.title}</p>
          {image.subtitle && (
            <p className="text-xs text-slate-400 truncate">{image.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={zoomOut}
            disabled={scale <= MIN_ZOOM}
            aria-label="Zoom out"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#111827] border border-[#1E293B] text-slate-200 hover:text-white disabled:opacity-40 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span
            data-testid="lightbox-zoom-level"
            className="min-w-[48px] text-center text-xs font-mono tabular-nums font-semibold text-emerald-400"
          >
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            disabled={scale >= MAX_ZOOM}
            aria-label="Zoom in"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#111827] border border-[#1E293B] text-slate-200 hover:text-white disabled:opacity-40 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {scale > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              aria-label="Reset zoom"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#111827] border border-[#1E293B] text-slate-200 hover:text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image lightbox"
            className="min-h-[40px] min-w-[40px] ml-1 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom/Pan Stage */}
      <div
        className={`flex-1 overflow-hidden flex items-center justify-center p-4 select-none touch-none ${
          scale > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={toggleDoubleZoom}
        onClick={(e) => {
          if (e.target === e.currentTarget && scale === 1) {
            onClose();
          }
        }}
      >
        <img
          src={image.src}
          alt={image.title}
          referrerPolicy="no-referrer"
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          }}
          className="max-w-full max-h-full object-contain rounded-xl border border-[#1E293B] transition-transform duration-150 ease-out will-change-transform"
        />
      </div>

      {/* Bottom Hint */}
      <div className="px-4 py-2.5 pb-safe text-center text-[11px] text-slate-500 border-t border-[#1E293B]/60 bg-[#090D16]/80">
        Double-click or tap + / − to zoom · Drag to pan when zoomed · Press Esc to close
      </div>
    </div>
  );
};
