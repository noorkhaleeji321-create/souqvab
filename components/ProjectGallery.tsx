import React, { useState } from 'react';
import { Maximize2, ChevronLeft, ChevronRight, X } from 'lucide-react';
import defaultProductImg from '../src/assets/images/souqvab_default_product_1796898418463.jpg';

interface ProjectGalleryProps {
  images: string[];
  title: string;
  demoUrl?: string;
}

const ProjectGallery: React.FC<ProjectGalleryProps> = ({
  images = [],
  title = ''
}) => {
  const safeImages = React.useMemo(() => {
    if (!Array.isArray(images) || images.length === 0) return [defaultProductImg];
    const valid = images
      .map((img) => (img && !String(img).includes('unsplash.com') ? img : defaultProductImg))
      .filter(Boolean);
    return valid.length > 0 ? valid : [defaultProductImg];
  }, [images]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mainImage = safeImages[activeIdx] || safeImages[0];

  const handlePrev = () => {
    setActiveIdx((prev) => (prev - 1 + safeImages.length) % safeImages.length);
  };

  const handleNext = () => {
    setActiveIdx((prev) => (prev + 1) % safeImages.length);
  };

  return (
    <div className="space-y-3" id="project-gallery-component">
      {/* Main Product Photo */}
      <div className="relative h-[320px] sm:h-[460px] w-full bg-[#EAE5D9] rounded-2xl overflow-hidden border border-[#E2DDD3] group shadow-inner">
        <img
          src={mainImage}
          alt={`${title} - Photo ${activeIdx + 1}`}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = defaultProductImg;
          }}
          className="w-full h-full object-contain bg-[#F5F2EB] transition-all duration-300"
          referrerPolicy="no-referrer"
        />

        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2 bg-black/55 hover:bg-black/80 text-white rounded-full transition-all cursor-pointer"
              title="Previous photo"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-black/55 hover:bg-black/80 text-white rounded-full transition-all cursor-pointer"
              title="Next photo"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          className="absolute top-4 right-4 p-2 bg-black/60 hover:bg-black/80 backdrop-blur-md text-white rounded-xl transition-all shadow cursor-pointer"
          title="Zoom photo"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-md text-white px-3 py-1 rounded-lg text-xs font-medium">
          Photo {activeIdx + 1} of {safeImages.length}
        </div>
      </div>

      {/* Thumbnails Row */}
      {safeImages.length > 1 && (
        <div className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar">
          {safeImages.map((img, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`relative w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                activeIdx === idx
                  ? 'border-[#2C2A26] ring-2 ring-[#2C2A26]/20 scale-105'
                  : 'border-[#E2DDD3] opacity-70 hover:opacity-100'
              }`}
            >
              <img
                src={img}
                alt={`Thumbnail ${idx + 1}`}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = defaultProductImg;
                }}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="absolute top-6 right-6 text-white text-sm font-bold bg-white/20 hover:bg-white/30 px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
          <img
            src={mainImage}
            alt={title}
            className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
            referrerPolicy="no-referrer"
          />
        </div>
      )}
    </div>
  );
};

export default ProjectGallery;
