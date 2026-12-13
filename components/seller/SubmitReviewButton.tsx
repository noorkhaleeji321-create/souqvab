import React, { useState } from 'react';
import { Send, CheckCircle2, Clock, Sparkles, X, ShieldAlert } from 'lucide-react';
import { SellerProject } from '../../types';
import { submitProjectForReview } from '../../services/sellerStore';
import { trackPublishListing } from '../../src/lib/analytics.js';

interface SubmitReviewButtonProps {
  project: Partial<SellerProject>;
  onSuccessSubmitted: (updatedProject: SellerProject) => void;
  className?: string;
  variant?: 'primary' | 'secondary' | 'badge';
}

export const SubmitReviewButton: React.FC<SubmitReviewButtonProps> = ({
  project,
  onSuccessSubmitted,
  className = '',
  variant = 'primary'
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorList, setErrorList] = useState<string[]>([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [submittedProject, setSubmittedProject] = useState<SellerProject | null>(null);

  const handleValidationCheck = () => {
    setErrorList([]);
    const errors: string[] = [];

    if (!project.title || project.title.trim().length < 3) {
      errors.push('Product Title is required (at least 3 characters).');
    }
    if (!project.description || project.description.trim().length < 10) {
      errors.push('Product Description is required (at least 10 characters).');
    }
    if (!project.askingPrice || Number(project.askingPrice) <= 0) {
      errors.push('Product Price must be greater than 0 DH.');
    }
    if (!project.city || project.city.trim().length < 2) {
      errors.push('Product City / Location is required.');
    }
    if (!project.ownershipDeclaration?.declared) {
      errors.push('Please confirm product authenticity & seller terms in Step 3.');
    }

    if (errors.length > 0) {
      setErrorList(errors);
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    setIsSubmitting(true);
    try {
      const res = await submitProjectForReview(project);
      setIsSubmitting(false);

      if (res.success && res.project) {
        trackPublishListing(res.project);
        setSubmittedProject(res.project);
        setShowConfirmModal(false);
        setShowSuccessModal(true);
      } else if (res.errors) {
        setErrorList(res.errors);
        setShowConfirmModal(false);
      }
    } catch (err) {
      setIsSubmitting(false);
      setShowConfirmModal(false);
      console.error('Error submitting product for review:', err);
    }
  };

  const handleReturnToDashboard = () => {
    setShowSuccessModal(false);
    if (submittedProject) {
      onSuccessSubmitted(submittedProject);
    } else if (project && project.id) {
      onSuccessSubmitted(project as SellerProject);
    }
  };

  return (
    <>
      {variant === 'primary' && (
        <button
          type="button"
          onClick={handleValidationCheck}
          className={`px-5 py-2.5 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-md ${className}`}
        >
          <Send className="w-4 h-4 text-amber-300" />
          <span>Publish Product</span>
        </button>
      )}

      {variant === 'secondary' && (
        <button
          type="button"
          onClick={handleValidationCheck}
          className={`px-4 py-2 bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${className}`}
        >
          <Clock className="w-4 h-4 text-amber-700" />
          <span>Submit for Review</span>
        </button>
      )}

      {errorList.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md bg-red-950 text-red-100 p-4 rounded-2xl shadow-2xl border border-red-700 space-y-2 animate-bounce-in">
          <div className="flex items-center justify-between border-b border-red-800 pb-2">
            <span className="font-bold text-xs flex items-center gap-1.5 text-red-300">
              <ShieldAlert className="w-4 h-4 text-red-400" />
              <span>Missing Product Info ({errorList.length})</span>
            </span>
            <button onClick={() => setErrorList([])} className="p-1 hover:bg-red-900 rounded-lg text-red-300">
              <X className="w-4 h-4" />
            </button>
          </div>
          <ul className="text-xs space-y-1 list-disc list-inside text-red-200">
            {errorList.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2DDD3] rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scale-up">
            <div className="flex items-start justify-between border-b border-[#E2DDD3] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 bg-amber-100 text-amber-900 rounded-xl flex items-center justify-center">
                  <Send className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-lg text-[#2C2A26]">Publish Product on SOUQVAB</h3>
                  <span className="text-xs text-[#5D5A53]">Marketplace Quality & Safety Review</span>
                </div>
              </div>
              <button onClick={() => setShowConfirmModal(false)} className="p-1.5 hover:bg-[#F5F2EB] rounded-xl text-[#8C8275]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#5D5A53] leading-relaxed">
              <p>
                Your product listing will be saved to Supabase under your store and marked <strong className="text-amber-800">Pending Review</strong> until approved by SOUQVAB administration.
              </p>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-emerald-950">
                <strong className="font-bold flex items-center gap-1 text-emerald-900">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Ready for Buyers Across Morocco</span>
                </strong>
                <p className="text-[11px] text-emerald-800">
                  Once approved, your product will appear in Search, Category Browse, New/Used Sections, and Near City feeds.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E2DDD3] flex items-center justify-end gap-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26]"
              >
                Keep Editing
              </button>
              <button
                onClick={handleConfirmSubmit}
                disabled={isSubmitting}
                className="px-5 py-2.5 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Submitting...</span>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-amber-300" />
                    <span>Confirm & Send for Review</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSuccessModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2DDD3] rounded-3xl max-w-lg w-full p-8 text-center space-y-5 shadow-2xl animate-scale-up">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto border-4 border-emerald-50">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">Product Submitted!</h3>
              <p className="text-xs text-[#5D5A53] max-w-sm mx-auto leading-relaxed">
                Your item is now <strong className="text-amber-800">Pending Review</strong> and synced to Supabase. It will go live on SOUQVAB once approved.
              </p>
            </div>

            <button
              id="return-to-seller-dashboard-btn"
              type="button"
              onClick={handleReturnToDashboard}
              className="w-full py-3 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
            >
              Return to My Products
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default SubmitReviewButton;
