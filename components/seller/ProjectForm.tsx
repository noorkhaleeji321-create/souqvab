import React, { useState, useEffect } from 'react';
import {
  Package,
  DollarSign,
  Truck,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Save,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { SellerProject } from '../../types';
import {
  saveProjectDraft,
  getCurrentLoggedInEmail,
  getSellerStoreProfile
} from '../../services/sellerStore';
import ProjectStep from './ProjectStep';
import ProjectPreview from './ProjectPreview';
import SubmitReviewButton from './SubmitReviewButton';

interface ProjectFormProps {
  initialProject?: SellerProject | null;
  onCancel: () => void;
  onSuccessSubmitted: (project: SellerProject) => void;
}

export const ProjectForm: React.FC<ProjectFormProps> = ({
  initialProject,
  onCancel,
  onSuccessSubmitted
}) => {
  const email = getCurrentLoggedInEmail();
  const storeProfile = getSellerStoreProfile(email);

  const [currentStep, setCurrentStep] = useState<number>(
    initialProject?.currentStep && initialProject.currentStep <= 3 ? initialProject.currentStep : 1
  );
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState<Partial<SellerProject>>(
    initialProject || {
      title: '',
      tagline: '',
      description: '',
      longDescription: '',
      askingPrice: 500,
      currency: 'MAD',
      category: 'Electronics',
      condition: 'New',
      city: storeProfile.storeCity || 'Casablanca',
      neighborhood: '',
      stockQuantity: 1,
      isNegotiable: true,
      deliveryMethods: storeProfile.supportsCOD !== false ? ['COD', 'National Shipping'] : ['National Shipping'],
      shippingFee: storeProfile.deliveryFee ?? 35,
      estimatedDelivery: storeProfile.estimatedDeliveryDays || '24h - 72h',
      brand: '',
      specs: {},
      storeName: storeProfile.storeName,
      storeInfo: storeProfile,
      whatsappNumber: storeProfile.whatsapp || '',
      imageUrl: '/souqvab-default-product.jpg',
      gallery: ['/souqvab-default-product.jpg'],
      sellerStatus: 'Draft',
      status: 'For Sale',
      seller: {
        id: storeProfile.id || 'sel-current',
        name: storeProfile.storeName || 'SOUQVAB Seller',
        storeName: storeProfile.storeName,
        avatar: storeProfile.storeLogo || '',
        location: storeProfile.storeCity || 'Casablanca',
        memberSince: '2025',
        rating: 5.0,
        responseRate: '< 1 hour',
        completedDeals: 0,
        verified: true,
        whatsapp: storeProfile.whatsapp || '',
        bio: storeProfile.storeDescription || 'Verified SOUQVAB Seller'
      },
      ownershipDeclaration: {
        declared: true,
        declaredBy: storeProfile.storeName || 'Seller',
        declaredAt: new Date().toISOString(),
        ownershipTermsAccepted: true,
        declarationText: 'Verified SOUQVAB product listing.'
      },
      currentStep: 1
    }
  );

  useEffect(() => {
    if (initialProject) {
      setFormData(initialProject);
      setCurrentStep(initialProject.currentStep && initialProject.currentStep <= 3 ? initialProject.currentStep : 1);
    }
  }, [initialProject]);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const STEP_TITLES = [
    { number: 1, name: 'Photos & Details', sub: 'Title, Category, Condition, City', icon: Package },
    { number: 2, name: 'Price & Stock', sub: 'Price (DH), Qty & Specs', icon: DollarSign },
    { number: 3, name: 'Delivery & Publish', sub: 'COD, Shipping & WhatsApp', icon: Truck }
  ];

  const handleFieldChange = (field: keyof SellerProject, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field as string]) {
      setErrors((prev) => {
        const updated = { ...prev };
        delete updated[field as string];
        return updated;
      });
    }
  };

  const validateCurrentStep = (): boolean => {
    const errs: Record<string, string> = {};

    if (currentStep === 1) {
      if (!formData.title || formData.title.trim().length < 3) {
        errs.title = 'Product Title must be at least 3 characters.';
      }
      if (!formData.description || formData.description.trim().length < 10) {
        errs.description = 'Description must be at least 10 characters.';
      }
    }

    if (currentStep === 2) {
      if (!formData.askingPrice || Number(formData.askingPrice) <= 0) {
        errs.askingPrice = 'Price must be greater than 0 DH.';
      }
    }

    if (currentStep === 3) {
      if (!formData.ownershipDeclaration?.declared) {
        errs.ownership = 'Please confirm authenticity & marketplace rules.';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildEnrichedProject = (stepOverride?: number): Partial<SellerProject> => {
    const activeEmail = getCurrentLoggedInEmail();
    const latestStore = getSellerStoreProfile(activeEmail);
    return {
      ...formData,
      ownerEmail: formData.ownerEmail && formData.ownerEmail !== 'guest@aiwebcrafter.local' ? formData.ownerEmail : (activeEmail || formData.ownerEmail),
      storeName: formData.storeName || latestStore.storeName,
      storeInfo: formData.storeInfo || latestStore,
      seller: {
        ...(formData.seller || ({} as any)),
        id: formData.seller?.id || latestStore.id || 'sel-current',
        name: formData.storeName || latestStore.storeName || formData.seller?.name || 'SOUQVAB Seller',
        storeName: formData.storeName || latestStore.storeName,
        email: activeEmail || formData.seller?.email,
        avatar: latestStore.storeLogo || formData.seller?.avatar || '',
        location: formData.city || latestStore.storeCity || formData.seller?.location || 'Casablanca',
        memberSince: formData.seller?.memberSince || '2025',
        rating: formData.seller?.rating ?? 5.0,
        responseRate: formData.seller?.responseRate || '< 1 hour',
        completedDeals: formData.seller?.completedDeals ?? 0,
        verified: formData.seller?.verified ?? true,
        bio: formData.seller?.bio || latestStore.storeDescription || 'Verified SOUQVAB Seller',
        whatsapp: formData.whatsappNumber || latestStore.whatsapp || formData.seller?.whatsapp || ''
      },
      tagline: formData.tagline || `${formData.condition || 'New'} • ${formData.city || latestStore.storeCity || 'Casablanca'}`,
      currentStep: stepOverride || currentStep
    };
  };

  const saveDraftInternal = (stepToSave?: number) => {
    setIsSaving(true);
    setSaveErrorMsg(null);
    const toSave = buildEnrichedProject(stepToSave);

    try {
      const saved = saveProjectDraft(toSave);
      setFormData(saved);
      setIsSaving(false);
      setSaveSuccessMsg('Draft saved!');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch (err: any) {
      setIsSaving(false);
      setSaveErrorMsg(err?.message || 'Failed to save draft.');
      setTimeout(() => setSaveErrorMsg(null), 4000);
    }
  };

  const handleNextStep = () => {
    if (validateCurrentStep()) {
      const nextStep = Math.min(3, currentStep + 1);
      setCurrentStep(nextStep);
      saveDraftInternal(nextStep);
    }
  };

  if (isPreviewMode) {
    return (
      <ProjectPreview
        project={buildEnrichedProject()}
        onBackToEdit={() => setIsPreviewMode(false)}
        onSaveDraft={() => saveDraftInternal()}
        onSuccessSubmitted={onSuccessSubmitted}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Wizard Header */}
      <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-4">
          <div className="flex items-center gap-3">
            <button onClick={onCancel} className="p-2 hover:bg-[#F5F2EB] rounded-xl text-[#8C8275]" title="Back">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-serif font-bold text-2xl text-[#2C2A26]">
                {formData.id ? 'Edit Product Listing' : 'List a New or Used Product'}
              </h1>
              <p className="text-xs text-[#5D5A53] mt-0.5">
                Quick 3-step listing for SOUQVAB Marketplace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {saveSuccessMsg && (
              <span className="text-xs text-emerald-700 font-bold flex items-center gap-1 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" /> {saveSuccessMsg}
              </span>
            )}
            {saveErrorMsg && (
              <span className="text-xs text-rose-700 font-bold flex items-center gap-1 bg-rose-50 px-3 py-1.5 rounded-xl border border-rose-200">
                <AlertCircle className="w-3.5 h-3.5" /> {saveErrorMsg}
              </span>
            )}
            <button
              type="button"
              onClick={() => saveDraftInternal()}
              disabled={isSaving}
              className="px-3.5 py-2 bg-[#F5F2EB] border border-[#E2DDD3] hover:border-[#2C2A26] text-[#2C2A26] rounded-xl text-xs font-semibold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5 text-amber-700" />
              <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPreviewMode(true)}
              className="px-3.5 py-2 bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Preview</span>
            </button>
          </div>
        </div>

        {/* 3 Step Indicators */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {STEP_TITLES.map((step) => {
            const Icon = step.icon;
            const isActive = currentStep === step.number;
            const isCompleted = currentStep > step.number;
            return (
              <button
                key={step.number}
                type="button"
                onClick={() => {
                  if (step.number < currentStep || validateCurrentStep()) {
                    setCurrentStep(step.number);
                  }
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                  isActive
                    ? 'bg-[#2C2A26] text-[#F5F2EB] border-[#2C2A26] shadow-sm'
                    : isCompleted
                    ? 'bg-emerald-50 text-emerald-950 border-emerald-200 font-semibold'
                    : 'bg-[#FDFCF9] text-[#8C8275] border-[#E2DDD3] hover:border-[#2C2A26]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-amber-300 text-[#2C2A26]' : isCompleted ? 'bg-emerald-600 text-white' : 'bg-[#F5F2EB]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <span className={`text-[10px] font-bold uppercase block ${isActive ? 'text-amber-300' : ''}`}>
                    Step {step.number} of 3
                  </span>
                  <span className="text-xs font-serif font-bold block">{step.name}</span>
                  <span className="text-[10px] opacity-75 block">{step.sub}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-8 shadow-sm">
        <ProjectStep
          currentStep={currentStep}
          formData={formData}
          onChangeField={handleFieldChange}
          errors={errors}
          onGoToPreview={() => setIsPreviewMode(true)}
        />

        {/* Footer Controls */}
        <div className="mt-8 pt-6 border-t border-[#E2DDD3] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCurrentStep((s) => Math.max(1, s - 1))}
            disabled={currentStep === 1}
            className="px-4 py-2.5 bg-[#F5F2EB] border border-[#E2DDD3] text-[#2C2A26] rounded-xl text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2">
            {currentStep < 3 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="px-6 py-2.5 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-xl text-xs font-bold flex items-center gap-2 shadow-md"
              >
                <span>Continue to Step {currentStep + 1}</span>
                <ArrowRight className="w-4 h-4 text-amber-300" />
              </button>
            ) : (
              <SubmitReviewButton
                project={buildEnrichedProject()}
                onSuccessSubmitted={onSuccessSubmitted}
                variant="primary"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectForm;
