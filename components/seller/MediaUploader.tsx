import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  Trash2,
  Star,
  ArrowLeft,
  ArrowRight,
  Video,
  AlertCircle,
  Plus,
  Loader2
} from 'lucide-react';
import { uploadTempFileToSupabaseStorage } from '../../services/supabaseService';

interface MediaUploaderProps {
  coverImage: string;
  gallery: string[];
  videoUrl?: string;
  errors?: Record<string, string>;
  onChangeCoverImage: (url: string) => void;
  onChangeGallery: (gallery: string[]) => void;
  onChangeVideoUrl?: (url: string) => void;
}

export const MediaUploader: React.FC<MediaUploaderProps> = ({
  coverImage,
  gallery,
  videoUrl = '',
  errors = {} as Record<string, string>,
  onChangeCoverImage,
  onChangeGallery,
  onChangeVideoUrl
}) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [isAddingUrl, setIsAddingUrl] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const MAX_SIZE_MB = 5;
  const [isUploadingTemp, setIsUploadingTemp] = useState(false);

  const handleFiles = async (files: FileList | File[]) => {
    setErrorMsg(null);
    const validFiles: File[] = [];

    Array.from(files).forEach((file) => {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setErrorMsg(`Invalid file "${file.name}". Use JPEG, PNG, WebP, or GIF.`);
        return;
      }
      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        setErrorMsg(`File "${file.name}" exceeds ${MAX_SIZE_MB}MB.`);
        return;
      }
      validFiles.push(file);
    });

    if (validFiles.length === 0) return;

    setIsUploadingTemp(true);
    const currentGallery = [...gallery.filter((u) => !u.includes('souqvab-default-product.jpg'))];
    let currentCover = coverImage && !coverImage.includes('souqvab-default-product.jpg') ? coverImage : '';

    const uploadedUrls = await Promise.all(
      validFiles.map(async (file) => {
        try {
          const uploaded = await uploadTempFileToSupabaseStorage(file, 'images');
          return uploaded?.url;
        } catch {
          return null;
        }
      })
    );

    uploadedUrls.forEach((url) => {
      if (url) {
        currentGallery.push(url);
        if (!currentCover) currentCover = url;
      }
    });

    onChangeGallery(currentGallery.length > 0 ? currentGallery : ['/souqvab-default-product.jpg']);
    onChangeCoverImage(currentCover || '/souqvab-default-product.jpg');
    setIsUploadingTemp(false);
  };

  const handleAddImageUrl = () => {
    if (!urlInput.trim()) return;
    if (!urlInput.startsWith('http://') && !urlInput.startsWith('https://')) {
      setErrorMsg('Please enter a valid HTTP or HTTPS image URL.');
      return;
    }

    const cleaned = gallery.filter((u) => !u.includes('souqvab-default-product.jpg'));
    const updated = [...cleaned, urlInput.trim()];
    onChangeGallery(updated);
    if (!coverImage || coverImage.includes('souqvab-default-product.jpg')) {
      onChangeCoverImage(urlInput.trim());
    }

    setUrlInput('');
    setIsAddingUrl(false);
    setErrorMsg(null);
  };

  const handleRemoveImage = (index: number) => {
    const targetUrl = gallery[index];
    const updated = gallery.filter((_, i) => i !== index);
    onChangeGallery(updated);
    if (targetUrl === coverImage) {
      onChangeCoverImage(updated.length > 0 ? updated[0] : '/souqvab-default-product.jpg');
    }
  };

  const handleMoveImage = (index: number, direction: 'left' | 'right') => {
    if (direction === 'left' && index === 0) return;
    if (direction === 'right' && index === gallery.length - 1) return;
    const newIndex = direction === 'left' ? index - 1 : index + 1;
    const updated = [...gallery];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);
    onChangeGallery(updated);
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !isUploadingTemp && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-3xl p-6 text-center cursor-pointer transition-all ${
          isUploadingTemp
            ? 'border-amber-400 bg-amber-50 cursor-wait'
            : isDragging
            ? 'border-[#2C2A26] bg-[#EAE5D9]'
            : 'border-[#E2DDD3] bg-[#FDFCF9] hover:border-[#2C2A26] hover:bg-white'
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
          multiple
          accept="image/png, image/jpeg, image/webp, image/gif"
          className="hidden"
          disabled={isUploadingTemp}
        />
        <div className="max-w-sm mx-auto space-y-2 pointer-events-none">
          <div className="w-11 h-11 bg-[#F5F2EB] border border-[#E2DDD3] rounded-2xl flex items-center justify-center mx-auto text-[#2C2A26]">
            {isUploadingTemp ? (
              <Loader2 className="w-5 h-5 text-amber-700 animate-spin" />
            ) : (
              <UploadCloud className="w-5 h-5 text-amber-700" />
            )}
          </div>
          <h4 className="font-serif font-bold text-sm text-[#2C2A26]">
            {isUploadingTemp ? 'Uploading Product Photos...' : 'Upload Real Product Photos'}
          </h4>
          <p className="text-xs text-[#5D5A53]">
            Drag & drop or <span className="text-[#2C2A26] font-bold underline">browse photos</span> (JPG, PNG, WebP)
          </p>
        </div>
      </div>

      {/* URL Image Adder */}
      <div className="flex items-center justify-between gap-4 bg-[#F5F2EB] p-3 rounded-2xl border border-[#E2DDD3]">
        {!isAddingUrl ? (
          <button
            type="button"
            onClick={() => setIsAddingUrl(true)}
            className="text-xs font-bold text-[#2C2A26] flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4 text-amber-600" />
            <span>Or Add Product Image via URL</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 w-full">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/product.jpg"
              className="flex-1 px-3 py-1.5 bg-white border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
            />
            <button type="button" onClick={handleAddImageUrl} className="px-3 py-1.5 bg-[#2C2A26] text-white rounded-xl text-xs font-bold">
              Add
            </button>
            <button type="button" onClick={() => setIsAddingUrl(false)} className="px-2 py-1.5 text-xs text-[#8C8275]">
              Cancel
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {errors.imageUrl && (
        <p className="text-xs text-red-600 font-semibold flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5" /> {errors.imageUrl}
        </p>
      )}

      {/* Gallery Grid */}
      {gallery.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-serif font-bold text-xs text-[#2C2A26] flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-amber-700" />
              <span>Product Photos ({gallery.length})</span>
            </h4>
            <span className="text-[11px] text-[#8C8275]">Click ★ to set Main Photo</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {gallery.map((imgUrl, idx) => {
              const isCover = imgUrl === coverImage;
              return (
                <div
                  key={idx}
                  className={`relative group rounded-2xl overflow-hidden border-2 bg-white ${
                    isCover ? 'border-amber-500 ring-2 ring-amber-200' : 'border-[#E2DDD3]'
                  }`}
                >
                  <img
                    src={imgUrl}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/souqvab-default-product.jpg';
                    }}
                    alt={`Product ${idx + 1}`}
                    className="w-full h-28 object-cover"
                    referrerPolicy="no-referrer"
                  />
                  {isCover && (
                    <div className="absolute top-2 left-2 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Star className="w-3 h-3 fill-current" />
                      <span>Main</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-2">
                    {!isCover && (
                      <button
                        type="button"
                        onClick={() => onChangeCoverImage(imgUrl)}
                        className="p-1.5 bg-white text-amber-700 rounded-lg"
                        title="Set as Main Photo"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleMoveImage(idx, 'left')}
                      disabled={idx === 0}
                      className="p-1.5 bg-white text-[#2C2A26] disabled:opacity-30 rounded-lg"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveImage(idx, 'right')}
                      disabled={idx === gallery.length - 1}
                      className="p-1.5 bg-white text-[#2C2A26] disabled:opacity-30 rounded-lg"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="p-1.5 bg-red-600 text-white rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Product Video URL */}
      {onChangeVideoUrl && (
        <div className="pt-2">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1.5 mb-1">
            <Video className="w-3.5 h-3.5 text-amber-700" />
            <span>Product Video URL (Optional)</span>
          </label>
          <input
            type="url"
            value={videoUrl}
            onChange={(e) => onChangeVideoUrl(e.target.value)}
            placeholder="https://youtube.com/watch?v=... (optional short clip showing the item)"
            className="w-full px-3.5 py-2 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none focus:border-[#2C2A26]"
          />
        </div>
      )}
    </div>
  );
};

export default MediaUploader;
