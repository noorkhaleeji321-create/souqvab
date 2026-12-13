import React, { useState } from 'react';
import {
  Lock,
  Globe,
  Key,
  Database,
  FileText,
  Truck,
  Megaphone,
  ShoppingBag,
  Eye,
  EyeOff,
  Info,
  MessageCircle
} from 'lucide-react';
import { SellerProject, HandoverCredentials } from '../../../types';

interface Step7VaultProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors?: Record<string, string>;
}

export const Step7Vault: React.FC<Step7VaultProps> = ({
  formData,
  onChangeField,
  errors = {} as Record<string, string>
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const creds: HandoverCredentials = formData.handoverCredentials || {};

  const handleCredsChange = (field: keyof HandoverCredentials, value: string) => {
    const updated = {
      ...creds,
      [field]: value
    };
    onChangeField('handoverCredentials', updated);
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="border-b border-[#E2DDD3] pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-700" />
            <span>Step 7: Store Handover Vault & Credentials</span>
          </h3>
          <p className="text-xs text-[#5D5A53] mt-1">
            Enter store admin panel access, domain transfer code (EPP), and project keys here. These credentials are encrypted immediately and only released to the buyer once funds are locked in Escrow.
          </p>
        </div>
      </div>

      {errors.step7 && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-800 font-semibold flex items-center gap-2">
          <span>⚠️ {errors.step7}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* Store Access Details */}
        <div className="space-y-5 bg-[#FDFCF9] border border-[#E2DDD3] p-5 rounded-2xl">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-[#2C2A26] flex items-center gap-2 text-sm">
              <ShoppingBag className="w-4 h-4 text-amber-600" />
              <span>1. Store Admin & Ownership Transfer Credentials *</span>
            </h4>
            <span className="text-[11px] bg-amber-100/70 text-amber-900 font-semibold px-2.5 py-0.5 rounded-full border border-amber-300">
              Mandatory
            </span>
          </div>

          <div className="bg-amber-50/60 border border-amber-200/70 p-3 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold mb-0.5">Important Seller Note:</p>
              <p className="text-[#5D5A53] leading-relaxed">
                These four fields are provided to the buyer to manage the store. If your project is source code (Frontend / Vercel / React) without an admin panel, you can provide the repository link or enter <code className="bg-white px-1.5 py-0.5 rounded border border-amber-300 font-mono text-[11px]">Direct Vercel / GitHub Transfer</code> in the admin panel field.
              </p>
            </div>
          </div>
          
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#2C2A26] mb-1.5 flex items-center justify-between">
                  <span>Store Domain URL *</span>
                  <span className="text-[10px] text-gray-500 font-normal">STORE_DOMAIN</span>
                </label>
                <input
                  type="url"
                  placeholder="https://mystore.com or https://app.vercel.app"
                  value={creds.storeDomainUrl || ''}
                  onChange={(e) => handleCredsChange('storeDomainUrl', e.target.value)}
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl text-xs font-medium focus:outline-none ${errors.storeDomainUrl ? 'border-red-500 bg-red-50/20' : 'border-[#E2DDD3] focus:border-[#2C2A26]'}`}
                />
                {errors.storeDomainUrl && (
                  <span className="text-[11px] text-red-600 mt-1 block">{errors.storeDomainUrl}</span>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2C2A26] mb-1.5 flex items-center justify-between">
                  <span>Admin Panel URL *</span>
                  <span className="text-[10px] text-gray-500 font-normal">ADMIN_PANEL_URL</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. https://admin.shopify.com/store/... or /admin"
                  value={creds.adminPanelUrl || ''}
                  onChange={(e) => handleCredsChange('adminPanelUrl', e.target.value)}
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl text-xs font-medium focus:outline-none ${errors.adminPanelUrl ? 'border-red-500 bg-red-50/20' : 'border-[#E2DDD3] focus:border-[#2C2A26]'}`}
                />
                {errors.adminPanelUrl && (
                  <span className="text-[11px] text-red-600 mt-1 block">{errors.adminPanelUrl}</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#2C2A26] mb-1.5 flex items-center justify-between">
                  <span>Admin Username / Email *</span>
                  <span className="text-[10px] text-gray-500 font-normal">ADMIN_USERNAME</span>
                </label>
                <input
                  type="text"
                  placeholder="admin@mystore.com or staff username"
                  value={creds.adminUsername || ''}
                  onChange={(e) => handleCredsChange('adminUsername', e.target.value)}
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl text-xs font-medium focus:outline-none ${errors.adminUsername ? 'border-red-500 bg-red-50/20' : 'border-[#E2DDD3] focus:border-[#2C2A26]'}`}
                />
                {errors.adminUsername && (
                  <span className="text-[11px] text-red-600 mt-1 block">{errors.adminUsername}</span>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-[#2C2A26] mb-1.5 flex items-center justify-between">
                  <span>Temporary Admin Password *</span>
                  <span className="text-[10px] text-gray-500 font-normal">ADMIN_PASSWORD</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Temporary password for buyer initial login"
                    value={creds.adminPassword || ''}
                    onChange={(e) => handleCredsChange('adminPassword', e.target.value)}
                    className={`w-full pl-4 pr-10 py-2.5 bg-white border rounded-xl text-xs font-medium focus:outline-none ${errors.adminPassword ? 'border-red-500 bg-red-50/20' : 'border-[#E2DDD3] focus:border-[#2C2A26]'}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.adminPassword && (
                  <span className="text-[11px] text-red-600 mt-1 block">{errors.adminPassword}</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Domain Transfer & DNS */}
        <div className="space-y-4 bg-[#FDFCF9] border border-[#E2DDD3] p-5 rounded-2xl">
          <h4 className="font-bold text-[#2C2A26] flex items-center gap-2 text-sm">
            <Globe className="w-4 h-4 text-sky-600" />
            <span>2. Domain Registrar Transfer (EPP Auth Code)</span>
          </h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#2C2A26] mb-1.5">
                Domain Registrar
              </label>
              <input
                type="text"
                placeholder="Namecheap, GoDaddy, Cloudflare..."
                value={creds.databaseConnectionUrl || ''}
                onChange={(e) => handleCredsChange('databaseConnectionUrl', e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#2C2A26] mb-1.5">
                Domain EPP / Authorization Code
              </label>
              <input
                type="text"
                placeholder="EPP-AUTH-XXXX-YYYY"
                value={creds.domainTransferAuthCode || ''}
                onChange={(e) => handleCredsChange('domainTransferAuthCode', e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
              />
            </div>
          </div>
        </div>

        {/* Supplier Contacts & Marketing Assets */}
        <div className="space-y-4 bg-[#FDFCF9] border border-[#E2DDD3] p-5 rounded-2xl">
          <h4 className="font-bold text-[#2C2A26] flex items-center gap-2 text-sm">
            <Truck className="w-4 h-4 text-emerald-600" />
            <span>3. Suppliers, Ad Accounts & Marketing Drives</span>
          </h4>

          <div>
            <label className="block text-xs font-bold text-[#2C2A26] mb-1.5">
              Supplier Contacts, Inventory Sheets & Ad Drive Links
            </label>
            <textarea
              rows={3}
              placeholder="Supplier 1: WhatsApp +86..., Contact: Agent Li&#10;Google Drive Brand & Video Assets: https://drive.google.com/...&#10;Klaviyo Customer List / App Settings: Available in admin"
              value={creds.environmentVariables || ''}
              onChange={(e) => handleCredsChange('environmentVariables', e.target.value)}
              className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
            />
          </div>
        </div>

        {/* Operational SOPs & Handover Notes */}
        <div className="space-y-4 bg-[#FDFCF9] border border-[#E2DDD3] p-5 rounded-2xl">
          <h4 className="font-bold text-[#2C2A26] flex items-center gap-2 text-sm">
            <FileText className="w-4 h-4 text-purple-600" />
            <span>4. Standard Operating Procedures (SOPs) & Handover Notes</span>
          </h4>

          <div>
            <textarea
              rows={3}
              placeholder="Provide order fulfillment steps, customer support response templates, or app setup advice for the new owner..."
              value={creds.handoverNotes || ''}
              onChange={(e) => handleCredsChange('handoverNotes', e.target.value)}
              className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
            />
          </div>
        </div>

        {/* Seller WhatsApp Handover Contact */}
        <div className="space-y-3 bg-emerald-50/50 border border-emerald-200 p-5 rounded-2xl">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-emerald-950 flex items-center gap-2 text-sm">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>5. Seller WhatsApp Direct Handover Number *</span>
            </h4>
            <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
              Mandatory
            </span>
          </div>
          <div>
            <input
              type="tel"
              placeholder="+212 612345678 or 0612345678"
              value={creds.whatsappNumber || formData.whatsappNumber || ''}
              onChange={(e) => {
                const val = e.target.value;
                handleCredsChange('whatsappNumber', val);
                onChangeField('whatsappNumber', val);
              }}
              className="w-full px-4 py-2.5 bg-white border border-emerald-300 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-700"
            />
            <p className="text-[11px] text-emerald-800/80 mt-1">
              This number is provided to the buyer in the Delivery Center to coordinate store handover and transfer step by step.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Step7Vault;
