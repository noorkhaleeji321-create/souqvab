import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { SellerProject } from '../../../types';
import MediaUploader from '../MediaUploader';

interface Step3MediaProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
}

export const Step3Media: React.FC<Step3MediaProps> = ({
  formData,
  onChangeField,
  errors
}) => {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
          <ImageIcon className="w-5 h-5 text-amber-700" />
          <span>Step 3: Screenshots & Media Preview</span>
        </h3>
        <p className="text-xs text-[#5D5A53] mt-1">
          Upload screenshots of your application dashboard, provide a live preview link, and a walkthrough video to build buyer trust and security.
        </p>
      </div>

      <MediaUploader
        coverImage={formData.imageUrl || ''}
        gallery={formData.gallery || []}
        demoUrl={formData.demoUrl || ''}
        videoUrl={formData.videoUrl || ''}
        errors={errors}
        onChangeCoverImage={(url) => onChangeField('imageUrl', url)}
        onChangeGallery={(gallery) => onChangeField('gallery', gallery)}
        onChangeDemoUrl={(url) => onChangeField('demoUrl', url)}
        onChangeVideoUrl={(url) => onChangeField('videoUrl', url)}
      />
    </div>
  );
};
