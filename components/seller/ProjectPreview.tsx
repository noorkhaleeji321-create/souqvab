import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Sparkles,
  LayoutGrid,
  FileText,
  Save
} from 'lucide-react';
import { SellerProject } from '../../types';
import { toPublicListing } from '../../services/sellerStore';
import ListingCard from '../ListingCard';
import ProjectDetails from '../ProjectDetails';
import SubmitReviewButton from './SubmitReviewButton';

interface ProjectPreviewProps {
  project: Partial<SellerProject>;
  onBackToEdit: () => void;
  onSaveDraft: () => void;
  onSuccessSubmitted: (updated: SellerProject) => void;
}

export const ProjectPreview: React.FC<ProjectPreviewProps> = ({
  project,
  onBackToEdit,
  onSaveDraft,
  onSuccessSubmitted
}) => {
  const [previewTab, setPreviewTab] = useState<'card' | 'details'>('details');
  const [isSavedDemo, setIsSavedDemo] = useState(false);

  const publicListing = useMemo(() => {
    const mergedProject: SellerProject = {
      id: project.id || 'preview-temp',
      slug: project.slug || 'preview',
      sellerStatus: project.sellerStatus || 'Draft',
      lastSavedAt: project.lastSavedAt || new Date().toISOString(),
      createdAt: project.createdAt || new Date().toISOString().split('T')[0],
      title: project.title || 'Untitled Product',
      tagline: project.tagline || `${project.condition || 'New'} • ${project.city || 'Casablanca'}`,
      description: project.description || 'No product description provided yet.',
      longDescription: project.longDescription || project.description || 'No description provided.',
      askingPrice: Number(project.askingPrice) || 0,
      currency: project.currency || 'MAD',
      monthlyRevenue: 0,
      monthlyProfit: 0,
      monthlyExpenses: 0,
      monthlyVisitors: 0,
      category: project.category || 'Electronics',
      condition: project.condition || 'New',
      city: project.city || 'Casablanca',
      stockQuantity: project.stockQuantity ?? 1,
      deliveryMethods: project.deliveryMethods || ['COD', 'National Shipping'],
      shippingFee: project.shippingFee ?? 35,
      estimatedDelivery: project.estimatedDelivery || '24h - 72h',
      imageUrl: project.imageUrl || '/souqvab-default-product.jpg',
      gallery:
        project.gallery && project.gallery.length > 0
          ? project.gallery
          : ['/souqvab-default-product.jpg'],
      seller: project.seller || {
        id: 'sel-current-user',
        name: project.storeName || 'SOUQVAB Seller',
        avatar: '',
        location: project.city || 'Casablanca, Morocco',
        memberSince: '2025',
        rating: 5.0,
        responseRate: '< 30 min',
        completedDeals: 0,
        verified: true,
        bio: 'Verified seller on SOUQVAB.'
      },
      verification: project.verification || {
        revenueVerified: false,
        trafficVerified: false,
        codebaseVerified: false,
        identityVerified: true
      },
      ...project
    } as SellerProject;

    return toPublicListing(mergedProject);
  }, [project]);

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="sticky top-20 z-30 bg-[#2C2A26] text-[#F5F2EB] border border-[#423E38] rounded-3xl p-4 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToEdit}
            className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Editor</span>
          </button>

          <div>
            <div className="inline-flex items-center gap-1.5 text-amber-300 font-bold text-xs">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Buyer Preview Mode</span>
            </div>
            <h3 className="font-serif font-bold text-base text-white truncate max-w-xs sm:max-w-md">
              {project.title || 'Untitled Product'}
            </h3>
          </div>
        </div>

        <div className="flex items-center bg-black/40 p-1 rounded-2xl border border-white/10 text-xs font-semibold">
          <button
            onClick={() => setPreviewTab('details')}
            className={`px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 ${
              previewTab === 'details' ? 'bg-amber-400 text-amber-950 font-bold' : 'text-white/70'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Product Page</span>
          </button>
          <button
            onClick={() => setPreviewTab('card')}
            className={`px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 ${
              previewTab === 'card' ? 'bg-amber-400 text-amber-950 font-bold' : 'text-white/70'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Feed Card</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveDraft}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-amber-300" />
            <span>Save Draft</span>
          </button>

          <SubmitReviewButton project={project} onSuccessSubmitted={onSuccessSubmitted} variant="primary" />
        </div>
      </div>

      {previewTab === 'card' ? (
        <div className="max-w-sm mx-auto py-8 space-y-4">
          <ListingCard
            listing={publicListing}
            isSaved={isSavedDemo}
            onToggleSave={() => setIsSavedDemo(!isSavedDemo)}
            onViewDetails={() => setPreviewTab('details')}
          />
        </div>
      ) : (
        <div className="bg-[#F5F2EB] rounded-3xl border border-[#E2DDD3] overflow-hidden">
          <ProjectDetails
            listing={publicListing}
            onBack={onBackToEdit}
            isSaved={isSavedDemo}
            onToggleSave={() => setIsSavedDemo(!isSavedDemo)}
          />
        </div>
      )}
    </div>
  );
};

export default ProjectPreview;
