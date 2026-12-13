import React from 'react';
import { ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import { SellerProject } from '../../../types';

interface Step6LegalProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
}

export const Step6Legal: React.FC<Step6LegalProps> = ({
  formData,
  onChangeField,
  errors
}) => {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-amber-700" />
          <span>Step 6: Ownership & IP Verification</span>
        </h3>
        <p className="text-xs text-[#5D5A53] mt-1">
          As the seller, you must confirm your full legal right to sell and transfer the project source code and assets.
        </p>
      </div>

      <div className="p-5 bg-amber-50/60 border-2 border-amber-200/80 rounded-2xl space-y-4">
        <div className="flex items-center gap-2 text-amber-950 font-serif font-bold text-base">
          <Sparkles className="w-5 h-5 text-amber-700 shrink-0" />
          <span>IP Declaration & Asset Transfer Rights</span>
        </div>
        
        <div className="text-xs text-[#5D5A53] leading-relaxed space-y-2">
          <p>
            <strong>AIWebCrafter</strong> platform strictly requires the seller publishing the project to guarantee and acknowledge full legal responsibility for owning the source code, database, trademark, and domain of the entity being sold.
          </p>
          <p className="font-bold text-[#2C2A26]">
            Any fraud, misleading information, or stolen code will result in account suspension and immediate legal action.
          </p>
        </div>

        {/* Declared By Input */}
        <div className="space-y-1.5 pt-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Legal Owner / Authorized Representative Name *
          </label>
          <input
            type="text"
            value={formData.ownershipDeclaration?.declaredBy || formData.seller?.name || ''}
            onChange={(e) => {
              onChangeField('ownershipDeclaration', {
                ...(formData.ownershipDeclaration || {
                  declared: false,
                  declaredBy: '',
                  declaredAt: '',
                  ownershipTermsAccepted: false,
                  declarationText: ''
                }),
                declaredBy: e.target.value
              });
            }}
            placeholder="Enter full name for digital signature"
            className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none focus:border-[#2C2A26]"
          />
        </div>

        {/* Mandatory Checkbox */}
        <label className="flex items-start gap-3 p-4 bg-white rounded-xl border border-amber-200 cursor-pointer hover:border-amber-400 transition-all shadow-xs">
          <input
            type="checkbox"
            required
            checked={formData.ownershipDeclaration?.declared || false}
            onChange={(e) => {
              const now = new Date().toISOString();
              onChangeField('ownershipDeclaration', {
                declared: e.target.checked,
                declaredBy: formData.ownershipDeclaration?.declaredBy || formData.seller?.name || 'Authorized Seller',
                declaredAt: now,
                ownershipTermsAccepted: e.target.checked,
                declarationText: 'I acknowledge and declare my full legal responsibility for owning 100% of the Source Code, assets, website, data, and the right to authorize their full sale.',
                ipCheckVerified: true
              });
            }}
            className="mt-0.5 accent-amber-700 w-4 h-4 shrink-0 cursor-pointer"
          />
          <div className="text-xs text-[#2C2A26] font-medium leading-relaxed">
            <strong className="text-amber-950 font-bold block mb-1">Mandatory Declaration: *</strong>
            I am the sole legal owner or officially authorized representative of this digital asset, source code, IP rights, and domain name. I guarantee that all financial and operational data provided is 100% accurate and free from any third-party claims or disputes.
          </div>
        </label>

        {errors.ownership && (
          <p className="text-xs font-bold text-red-600 flex items-center gap-1 bg-white p-2 rounded-xl border border-red-200">
            <AlertCircle className="w-4 h-4" />
            <span>{errors.ownership}</span>
          </p>
        )}
      </div>
    </div>
  );
};
