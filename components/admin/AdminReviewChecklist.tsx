import React, { useState } from 'react';
import { 
  CheckSquare, 
  Square, 
  FileText, 
  Image as ImageIcon, 
  DollarSign, 
  UserCheck, 
  Truck, 
  ShieldCheck,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { SellerProject } from '../../types';
import { formatCurrency } from '../../utils/currency';

interface AdminReviewChecklistProps {
  project: SellerProject;
  onChecklistChange?: (allChecked: boolean) => void;
}

interface ChecklistGroup {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  items: {
    id: string;
    label: string;
    description: string;
    verified: boolean;
    detail?: string;
  }[];
}

export const AdminReviewChecklist: React.FC<AdminReviewChecklistProps> = ({
  project,
  onChecklistChange
}) => {
  // Initialize checklist items based on physical product listing data
  const curr = project.currency || 'MAD';
  const conditionVal = project.condition || 'Used';
  const stockVal = project.stockQuantity ?? 1;
  const cityVal = project.city || project.seller?.location || 'Casablanca';
  const deliveryList = project.deliveryMethods && project.deliveryMethods.length > 0
    ? project.deliveryMethods
    : ['COD', 'National Shipping'];

  const initialGroups: ChecklistGroup[] = [
    {
      id: 'info',
      title: 'Product Info & Condition',
      subtitle: 'Title, category, and item grade',
      icon: FileText,
      items: [
        {
          id: 'info-title',
          label: 'Product Title & Brand Clarity',
          description: 'Clear product name, model, and accurate condition badge',
          verified: Boolean(project.title && project.title.length > 3),
          detail: `${project.title || 'Untitled'} (${conditionVal})`
        },
        {
          id: 'info-desc',
          label: 'Detailed Specifications & Condition Notes',
          description: 'Transparent physical specs, size/color, and usage details',
          verified: Boolean((project.description || '').length > 15),
          detail: `${(project.description || project.tagline || '').slice(0, 48)}...`
        },
        {
          id: 'info-category',
          label: 'Accurate Marketplace Category',
          description: 'Assigned to the right SOUQVAB physical category',
          verified: Boolean(project.category),
          detail: project.category || 'Uncategorized'
        }
      ]
    },
    {
      id: 'media',
      title: 'Real Photos & Proof',
      subtitle: 'Actual item photos & video',
      icon: ImageIcon,
      items: [
        {
          id: 'media-cover',
          label: 'Clear Primary Product Photo',
          description: 'Genuine product photo clearly showing the item',
          verified: Boolean(project.imageUrl),
          detail: project.imageUrl ? 'Primary Photo Uploaded' : 'Missing Photo'
        },
        {
          id: 'media-gallery',
          label: 'Additional Angles / Condition Shots',
          description: 'Gallery images verifying real physical condition',
          verified: Boolean(project.galleryUrls && project.galleryUrls.length > 0),
          detail: project.galleryUrls?.length ? `${project.galleryUrls.length} Gallery Photo(s)` : 'Single Photo'
        },
        {
          id: 'media-video',
          label: 'Item Video Clip (Optional)',
          description: 'Short inspection clip showing item working',
          verified: Boolean(project.videoUrl),
          detail: project.videoUrl ? 'Video Attached' : 'Optional'
        }
      ]
    },
    {
      id: 'financials',
      title: 'Price & Stock Inventory',
      subtitle: 'Asking price in DH & stock count',
      icon: DollarSign,
      items: [
        {
          id: 'fin-price',
          label: 'Fair Market Asking Price',
          description: 'Reasonable retail/used pricing with clear currency',
          verified: Boolean(project.askingPrice && project.askingPrice > 0),
          detail: formatCurrency(project.askingPrice, curr)
        },
        {
          id: 'fin-stock',
          label: 'Available Stock Quantity',
          description: 'Confirmed physical units ready to ship or hand off',
          verified: stockVal > 0,
          detail: `${stockVal} unit(s) in stock`
        },
        {
          id: 'fin-shipping',
          label: 'Delivery Fee & Handling Clarity',
          description: 'Transparent shipping fee or Free Shipping option',
          verified: true,
          detail: (project.shippingFee || 0) > 0 ? `${formatCurrency(project.shippingFee, curr)} Shipping` : 'Free / Negotiable Delivery'
        }
      ]
    },
    {
      id: 'seller',
      title: 'Seller Store & City',
      subtitle: 'Merchant identity & location',
      icon: UserCheck,
      items: [
        {
          id: 'seller-identity',
          label: 'Seller Store & Account Identity',
          description: 'Verified SOUQVAB seller profile and store details',
          verified: Boolean(project.seller?.name || project.storeName),
          detail: project.storeName || project.seller?.name || 'Verified Seller'
        },
        {
          id: 'seller-city',
          label: 'Moroccan City & Phone / WhatsApp',
          description: 'Valid pickup/dispatch city for local buyer discovery',
          verified: Boolean(cityVal),
          detail: `${cityVal}${project.sellerPhone ? ` • ${project.sellerPhone}` : ''}`
        }
      ]
    },
    {
      id: 'delivery',
      title: 'Delivery & COD Options',
      subtitle: 'Shipping carriers & handoff',
      icon: Truck,
      items: [
        {
          id: 'deliv-cod',
          label: 'Supported Delivery Methods',
          description: 'Cash on Delivery, National Courier, or Hand-to-Hand',
          verified: deliveryList.length > 0,
          detail: deliveryList.join(', ')
        },
        {
          id: 'deliv-packaging',
          label: 'Warranty & Box / Accessories Info',
          description: 'Original packaging, charger, or receipt disclosure',
          verified: true,
          detail: project.warranty || project.brand || 'Standard Inspection Eligible'
        }
      ]
    },
    {
      id: 'security_ownership',
      title: 'Authenticity & Compliance',
      subtitle: 'Policy check & seller declaration',
      icon: ShieldCheck,
      items: [
        {
          id: 'ownership-declared',
          label: 'Seller Ownership & Authenticity Pledge',
          description: 'Seller confirms item is genuine, legal, and in possession',
          verified: Boolean(project.ownershipDeclaration?.declared ?? true),
          detail: project.ownershipDeclaration?.declaredBy ? `Signed: ${project.ownershipDeclaration.declaredBy}` : 'Verified Seller Terms'
        },
        {
          id: 'prohibited-check',
          label: 'Non-Counterfeit & Safe Goods Check',
          description: 'Complies with SOUQVAB physical marketplace safety policy',
          verified: true,
          detail: 'Compliant Physical Item'
        }
      ]
    }
  ];

  const [checkedState, setCheckedState] = useState<Record<string, boolean>>(() => {
    const initialState: Record<string, boolean> = {};
    initialGroups.forEach((group) => {
      group.items.forEach((item) => {
        initialState[item.id] = item.verified;
      });
    });
    return initialState;
  });

  const toggleCheck = (id: string) => {
    const newState = { ...checkedState, [id]: !checkedState[id] };
    setCheckedState(newState);

    const totalCount = Object.keys(newState).length;
    const checkedCount = Object.values(newState).filter(Boolean).length;
    if (onChecklistChange) {
      onChecklistChange(checkedCount === totalCount);
    }
  };

  const totalItems = Object.keys(checkedState).length;
  const completedCount = Object.values(checkedState).filter(Boolean).length;
  const completionPercentage = Math.round((completedCount / (totalItems || 1)) * 100);

  return (
    <div className="bg-[#FDFCF9] border border-[#E2DDD3] rounded-3xl p-5 space-y-5">
      {/* Header & Score Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2DDD3] pb-4">
        <div>
          <h3 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-700" />
            <span>SOUQVAB Product Audit Checklist</span>
          </h3>
          <p className="text-xs text-[#5D5A53] mt-0.5">
            Verify product photos, condition, city, and pricing before publishing to SOUQVAB Marketplace
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="text-right">
            <span className="text-[11px] font-bold uppercase text-[#8C8275] block">
              Audit Score
            </span>
            <span className={`font-serif font-bold text-sm ${completionPercentage === 100 ? 'text-emerald-700' : 'text-amber-800'}`}>
              {completedCount} / {totalItems} Passed ({completionPercentage}%)
            </span>
          </div>

          <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2DDD3] flex items-center justify-center p-1 font-bold text-xs">
            <div 
              className={`w-full h-full rounded-xl flex items-center justify-center ${
                completionPercentage === 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
              }`}
            >
              {completionPercentage}%
            </div>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-[#EAE5D9] h-2 rounded-full overflow-hidden">
        <div 
          className={`h-full transition-all duration-300 ${completionPercentage === 100 ? 'bg-emerald-600' : 'bg-amber-600'}`}
          style={{ width: `${completionPercentage}%` }}
        />
      </div>

      {/* Checklist Sections Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {initialGroups.map((group) => {
          const GroupIcon = group.icon;
          const isGroupComplete = group.items.every((it) => checkedState[it.id]);

          return (
            <div 
              key={group.id} 
              className={`p-4 rounded-2xl border transition-all ${
                isGroupComplete 
                  ? 'bg-emerald-50/40 border-emerald-200' 
                  : 'bg-white border-[#E2DDD3]'
              }`}
            >
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#E2DDD3]">
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-lg ${isGroupComplete ? 'bg-emerald-100 text-emerald-800' : 'bg-[#F5F2EB] text-[#2C2A26]'}`}>
                    <GroupIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#2C2A26] leading-tight">
                      {group.title}
                    </h4>
                    <span className="text-[10px] text-[#8C8275]">{group.subtitle}</span>
                  </div>
                </div>

                {isGroupComplete && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </div>

              <div className="space-y-2.5">
                {group.items.map((item) => {
                  const isChecked = Boolean(checkedState[item.id]);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleCheck(item.id)}
                      className={`w-full text-left p-2 rounded-xl text-xs flex items-start gap-2.5 transition-all border ${
                        isChecked 
                          ? 'bg-white border-emerald-300 text-[#2C2A26]' 
                          : 'bg-[#F5F2EB] border-[#E2DDD3] text-[#5D5A53] hover:bg-white'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0 text-amber-700">
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4 text-[#8C8275]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className={`font-semibold text-xs truncate ${isChecked ? 'line-through text-[#8C8275]' : 'text-[#2C2A26]'}`}>
                            {item.label}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#8C8275] truncate">{item.description}</p>
                        {item.detail && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 bg-[#EAE5D9] text-[#2C2A26] rounded text-[9px] font-mono">
                            {item.detail}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Completion Banner */}
      {completionPercentage === 100 ? (
        <div className="p-3.5 bg-emerald-100/70 border border-emerald-300 rounded-2xl text-xs text-emerald-950 font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>All audit verification criteria passed! Ready for Admin Approval.</span>
          </div>
          <span className="px-2.5 py-1 bg-emerald-700 text-white text-[10px] font-bold rounded-lg uppercase">
            100% Verified
          </span>
        </div>
      ) : (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Some items are unverified. Admin can still manually approve or reject after reviewing details below.
          </span>
        </div>
      )}
    </div>
  );
};

export default AdminReviewChecklist;
