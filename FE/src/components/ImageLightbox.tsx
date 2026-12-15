import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { SecureImage } from './SecureImage';

interface ImageLightboxProps {
  images: string[];
  initialIndex: number;
  title?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  images,
  initialIndex,
  title,
  onClose,
}) => {
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(initialIndex, 0), Math.max(images.length - 1, 0))
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setCurrentIndex((i) => (i - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setCurrentIndex((i) => (i + 1) % images.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [images.length, onClose]);

  if (images.length === 0) return null;

  const prev = () => setCurrentIndex((i) => (i - 1 + images.length) % images.length);
  const next = () => setCurrentIndex((i) => (i + 1) % images.length);

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/90 flex flex-col justify-between p-3 sm:p-5"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between text-white gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs sm:text-sm font-medium truncate">
          {title ? `${title} — ` : ''}
          <span className="font-bold">
            Ảnh {currentIndex + 1} / {images.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng ảnh"
          className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Image + Prev/Next */}
      <div
        className="relative flex-1 flex items-center justify-center min-h-0 my-2"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={prev}
            aria-label="Ảnh trước"
            className="absolute left-1 sm:left-3 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}

        <SecureImage
          src={images[currentIndex]}
          alt={`Ảnh ${currentIndex + 1}`}
          clickable={false}
          className="max-h-[75vh] max-w-[90vw] sm:max-w-[80vw] object-contain rounded-xl shadow-2xl"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={next}
            aria-label="Ảnh tiếp theo"
            className="absolute right-1 sm:right-3 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnails */}
      {images.length > 1 ? (
        <div
          className="flex items-center justify-center gap-2 overflow-x-auto py-1"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                idx === currentIndex ? 'border-white scale-105' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <SecureImage
                src={src}
                alt={`Thumbnail ${idx + 1}`}
                clickable={false}
                className="w-12 h-12 object-cover"
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="h-2" />
      )}
    </div>
  );
};
