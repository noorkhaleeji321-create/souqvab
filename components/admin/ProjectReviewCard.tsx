import React, { useState } from 'react';
import { 
  MapPin, 
  Package, 
  Truck, 
  ExternalLink, 
  Video, 
  ShieldCheck, 
  Eye, 
  FileText, 
  AlertCircle,
  X,
  Sparkles,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  CheckCircle2,
  Store
} from 'lucide-react';
import { SellerProject } from '../../types';
import ProjectStatusBadge from '../seller/ProjectStatusBadge';
import ApprovalActions from './ApprovalActions';
import ProjectDetails from '../ProjectDetails';
import { toPublicListing } from '../../services/sellerStore';
import { safeFetchJson } from '../../utils/api';
import { getAdminKey } from '../../services/adminService';
import { formatCurrency } from '../../utils/currency';

interface ProjectReviewCardProps {
  project: SellerProject;
  onActionComplete: (updated: SellerProject) => void;
  compact?: boolean;
}

export const ProjectReviewCard: React.FC<ProjectReviewCardProps> = ({
  project,
  onActionComplete,
  compact = false
}) => {
  const [showFullReviewModal, setShowFullReviewModal] = useState(false);
  const [showFilesList, setShowFilesList] = useState(false);
  const [isSentinelCollapsed, setIsSentinelCollapsed] = useState(true);
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(!compact);
  const [isScanning, setIsScanning] = useState(false);
  const [sentinelResult, setSentinelResult] = useState<{
    riskScore: number;
    riskLevel: string;
    summary: string;
    recommendation: string;
    sellerInputsSummary?: {
      title: string;
      tagline: string;
      category: string;
      askingPrice: number;
      monthlyRevenue: number;
      monthlyProfit: number;
      techStack: string[];
      demoUrl: string;
      videoUrl: string;
      sellerName: string;
      sellerEmail: string;
      descriptionSnippet: string;
      descriptionLength: number;
      attachedFilesCount: number;
      filesList: string[];
    };
    filesReport?: Array<{
      filename: string;
      path: string;
      status: 'clean' | 'warning' | 'vulnerable';
      details: string;
    }>;
  } | null>(null);

  const runAiSentinelScan = async () => {
    setIsScanning(true);
    try {
      const adminKey = getAdminKey() || '';
      const res = await safeFetchJson('/api/system/ai-sentinel-audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey
        },
        body: JSON.stringify({ project })
      });
      if (res.ok && res.data?.success) {
        setSentinelResult({
          riskScore: res.data.riskScore ?? 10,
          riskLevel: res.data.riskLevel ?? 'Low',
          summary: res.data.summary ?? 'Project verified safe.',
          recommendation: res.data.recommendation ?? 'Approve',
          sellerInputsSummary: res.data.sellerInputsSummary,
          filesReport: res.data.filesReport
        });
      }
    } catch (err) {
      console.warn('AI Sentinel scan error:', err);
    } finally {
      setIsScanning(false);
    }
  };

  const publicListing = toPublicListing(project);

  return (
    <div
      className={`bg-white border rounded-2xl p-4 sm:p-5 transition-all shadow-xs space-y-3.5 ${
        project.sellerStatus === 'Pending Review'
          ? 'border-amber-300 ring-1 ring-amber-200'
          : 'border-[#E2DDD3]'
      }`}
    >
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={project.imageUrl || '/souqvab-default-product.jpg'}
            alt={project.title}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-[#E2DDD3] shrink-0"
            referrerPolicy="no-referrer"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 bg-[#EAE5D9] text-[#2C2A26] rounded-md text-[10px] font-bold uppercase">
                {project.category || 'Electronics'}
              </span>
              <ProjectStatusBadge status={project.sellerStatus} />
              <span className="px-1.5 py-0.5 bg-[#F5F2EB] text-[#2C2A26] rounded text-[10px] font-bold border border-[#E2DDD3]">
                {project.condition || 'Used'}
              </span>
              {project.city && (
                <span className="px-1.5 py-0.5 bg-[#F5F2EB] text-[#5D5A53] rounded text-[10px] font-semibold border border-[#E2DDD3] inline-flex items-center gap-1">
                  <MapPin className="w-2.5 h-2.5 text-amber-700" />
                  {project.city}
                </span>
              )}
            </div>
            <h3 className="font-serif font-bold text-base text-[#2C2A26] mt-0.5 truncate">
              {project.title || 'Untitled Product'}
            </h3>
            <div className="flex items-center gap-2 text-xs text-[#5D5A53] truncate">
              <span className="truncate">{project.tagline || project.brand || 'SOUQVAB Physical Item'}</span>
              <span className="text-[#8C8275] shrink-0">• Store: <strong className="text-[#2C2A26]">{project.storeName || project.seller?.name || 'Seller'}</strong></span>
            </div>
          </div>
        </div>

        {/* Quick Top Metrics & Action Buttons */}
        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          <div className="text-right mr-1 hidden sm:block">
            <span className="font-serif font-bold text-base text-[#2C2A26] block">
              {formatCurrency(project.askingPrice, project.currency || 'MAD')}
            </span>
            <span className="text-[10px] text-emerald-700 font-semibold block">
              Stock: {project.stockQuantity ?? 1} unit(s)
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowFullReviewModal(true)}
            className="px-3 py-1.5 bg-[#F5F2EB] hover:bg-[#EAE5D9] text-[#2C2A26] border border-[#E2DDD3] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1"
            title="Full Product Inspection"
          >
            <Eye className="w-3.5 h-3.5 text-amber-700" />
            <span className="hidden md:inline">Full Audit</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDetailsExpanded(!isDetailsExpanded)}
            className="px-2.5 py-1.5 bg-[#F5F2EB] hover:bg-[#EAE5D9] text-[#2C2A26] border border-[#E2DDD3] rounded-xl text-xs font-bold transition-all flex items-center gap-1"
          >
            <span>{isDetailsExpanded ? 'Collapse' : 'Expand'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isDetailsExpanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Expanded Sections */}
      {isDetailsExpanded && (
        <div className="space-y-3.5 pt-2 border-t border-[#E2DDD3] animate-fade-in">
          {/* Physical Product Metrics Strip */}
          <div className="grid grid-cols-3 gap-2.5 p-2.5 bg-[#FDFCF9] rounded-xl border border-[#E2DDD3]">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C8275] block">
                Asking Price
              </span>
              <span className="font-serif font-bold text-sm text-[#2C2A26]">
                {formatCurrency(project.askingPrice, project.currency || 'MAD')}
              </span>
            </div>

            <div className="border-l border-[#E2DDD3] pl-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C8275] block">
                Condition & Stock
              </span>
              <div className="flex items-center gap-1 text-xs font-semibold text-[#2C2A26]">
                <Package className="w-3 h-3 text-amber-700 shrink-0" />
                <span>{project.condition || 'Used'} • {project.stockQuantity ?? 1} left</span>
              </div>
            </div>

            <div className="border-l border-[#E2DDD3] pl-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C8275] block">
                City & Delivery
              </span>
              <div className="flex items-center gap-1 text-xs font-semibold text-emerald-800 truncate">
                <Truck className="w-3 h-3 text-emerald-700 shrink-0" />
                <span className="truncate">
                  {project.city || 'Casablanca'} • {(project.deliveryMethods?.[0]) || 'COD'}
                </span>
              </div>
            </div>
          </div>

          {/* Description Preview & Media */}
          <div className="space-y-1.5">
            <p className="text-xs text-[#5D5A53] leading-relaxed line-clamp-2">
              {project.description || project.longDescription || 'No product description provided.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {project.brand && (
                <span className="text-[#2C2A26] font-semibold flex items-center gap-1">
                  <Store className="w-3.5 h-3.5 text-amber-700" />
                  <span>Brand: {project.brand}</span>
                </span>
              )}

              {project.videoUrl && (
                <a
                  href={project.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-800 hover:underline font-bold flex items-center gap-1"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Product Video Clip</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rejection Notice if currently Rejected */}
      {project.sellerStatus === 'Rejected' && project.rejectionReason && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-900 space-y-1">
          <strong className="font-bold flex items-center gap-1 text-red-950">
            <AlertCircle className="w-3.5 h-3.5 text-red-600" />
            <span>Rejection Reason Logged:</span>
          </strong>
          <p className="italic">{project.rejectionReason}</p>
        </div>
      )}

      {/* LOCAL SOURCE FILES VAULT INSPECTOR */}
      {project.secureFiles && project.secureFiles.length > 0 && (
        <div className="p-4 bg-[#FDFCF9] rounded-2xl border border-[#E2DDD3] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-800" />
              <span className="font-serif font-bold text-xs text-[#2C2A26]">
                Store Deliverables & Vault Assets ({project.secureFiles.length} Assets Stored)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowFilesList(!showFilesList)}
              className="text-xs text-amber-800 hover:underline font-bold flex items-center gap-1"
            >
              <span>{showFilesList ? 'Hide Files' : 'Inspect Saved Files'}</span>
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showFilesList ? 'rotate-90' : ''}`} />
            </button>
          </div>

          {showFilesList && (
            <div className="space-y-2 pt-2 border-t border-[#E2DDD3] animate-fade-in">
              <p className="text-[11px] text-[#8C8275]">
                🔒 These files (theme code, supplier contacts, marketing assets, credentials) are stored securely for verification before final Supabase Vault encryption upon approval.
              </p>
              <div className="grid gap-2 max-h-60 overflow-y-auto pr-1">
                {project.secureFiles.map((file, idx) => (
                  <div key={file.id || idx} className="p-3 bg-white rounded-xl border border-[#E2DDD3] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between font-mono font-bold text-[#2C2A26]">
                      <span className="truncate">{file.path || file.name}</span>
                      <span className="text-[10px] text-[#8C8275] font-sans font-normal shrink-0 ml-2">
                        {Math.round((file.size || 0) / 1024)} KB
                      </span>
                    </div>
                    {file.snippet && (
                      <pre className="p-2 bg-slate-900 text-emerald-400 font-mono text-[10px] rounded-lg overflow-x-auto max-h-28 whitespace-pre-wrap">
                        {file.snippet.slice(0, 300)}{file.snippet.length > 300 ? '...' : ''}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* AI SENTINEL BOT SECURITY SCANNER */}
      <div className="p-4 bg-gradient-to-r from-amber-50 to-amber-100/50 rounded-2xl border border-amber-200 space-y-3">
        <div className="flex items-center justify-between cursor-pointer select-none" onClick={() => setIsSentinelCollapsed(!isSentinelCollapsed)}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="w-6 h-6 rounded-lg bg-amber-200/60 hover:bg-amber-200 flex items-center justify-center text-amber-900 transition-all"
              onClick={(e) => {
                e.stopPropagation();
                setIsSentinelCollapsed(!isSentinelCollapsed);
              }}
              aria-label="Toggle AI Sentinel section"
            >
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isSentinelCollapsed ? '-rotate-90' : 'rotate-0'}`} />
            </button>
            <Sparkles className="w-4 h-4 text-amber-700 animate-pulse" />
            <span className="font-serif font-bold text-xs text-amber-950">
              SOUQVAB AI Sentinel (Product Quality, Pricing & Authenticity Scan)
            </span>
          </div>

          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={runAiSentinelScan}
              disabled={isScanning}
              className="px-3 py-1.5 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50 flex items-center gap-1.5"
            >
              {isScanning ? (
                <>
                  <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Auditing Product Listing...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Run AI Audit</span>
                </>
              )}
            </button>
          </div>
        </div>

        {!isSentinelCollapsed && (
          <div className="space-y-4 pt-2 animate-fade-in">
            {/* GuardBot Safety Pre-Check */}
            {project.securityAudit && (
              <div className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                project.securityAudit.isSafe 
                  ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950' 
                  : 'bg-red-50/90 border-red-300 text-red-950'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold">
                    {project.securityAudit.isSafe ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span>GuardBot Product Safety Scan: {project.securityAudit.status}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                    project.securityAudit.riskScore === 'LOW' ? 'bg-emerald-200 text-emerald-900' :
                    project.securityAudit.riskScore === 'MEDIUM' ? 'bg-yellow-200 text-yellow-900' :
                    'bg-red-200 text-red-900'
                  }`}>
                    Risk: {project.securityAudit.riskScore}
                  </span>
                </div>
                <p className="opacity-90">{project.securityAudit.recommendation}</p>
                {project.securityAudit.threats && project.securityAudit.threats.length > 0 && (
                  <div className="p-2.5 bg-white/80 rounded-xl border border-red-200 space-y-1">
                    <strong className="block text-red-900 font-bold text-[11px]">Flagged Policy Signals:</strong>
                    <ul className="list-disc list-inside space-y-0.5 text-[10px] text-red-800 font-mono">
                      {project.securityAudit.threats.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* 1. EXTRACTED SELLER SUBMISSION DATA BREAKDOWN */}
            <div className="p-4 bg-white rounded-2xl border border-amber-200/80 text-xs space-y-3">
              <div className="flex items-center justify-between border-b border-amber-100 pb-2">
                <span className="font-serif font-bold text-[#2C2A26] flex items-center gap-1.5 text-xs">
                  <FileText className="w-4 h-4 text-amber-700" />
                  <span>Product Listing & Store Verification</span>
                </span>
                <span className="text-[10px] text-[#8C8275] font-mono">
                  SOUQVAB Listing Data
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 bg-[#FDFCF9] rounded-xl border border-[#E2DDD3] space-y-1">
                  <span className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Product & Store Profile</span>
                  <div className="font-bold text-[#2C2A26]">{project.title || 'Untitled'}</div>
                  <div className="text-[11px] text-[#5D5A53]">
                    Condition: <strong>{project.condition || 'Used'}</strong> • City: <strong>{project.city || 'Casablanca'}</strong>
                  </div>
                  <div className="text-[11px] text-[#8C8275] pt-1">
                    Seller Store: <strong className="text-amber-900">{project.storeName || project.seller?.name || 'Seller'} ({project.ownerEmail || project.seller?.email || 'N/A'})</strong>
                  </div>
                </div>

                <div className="p-2.5 bg-[#FDFCF9] rounded-xl border border-[#E2DDD3] space-y-1">
                  <span className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Pricing, Stock & Delivery</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-900">Price: {formatCurrency(project.askingPrice, project.currency || 'MAD')}</span>
                    <span className="text-[#8C8275]">|</span>
                    <span className="text-emerald-700 font-semibold">Stock: {project.stockQuantity ?? 1} unit(s)</span>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(project.deliveryMethods && project.deliveryMethods.length > 0 ? project.deliveryMethods : ['COD', 'National Shipping']).map((m: string, i: number) => (
                      <span key={i} className="px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded text-[9px] font-bold">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-[#FDFCF9] rounded-xl border border-[#E2DDD3] space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#8C8275]">Product Description:</span>
                  <span className="text-[10px] text-amber-800 font-mono">({(project.description || project.longDescription || '').length} chars)</span>
                </div>
                <p className="text-[11px] text-[#2C2A26] leading-relaxed max-h-32 overflow-y-auto whitespace-pre-wrap">
                  {project.description || project.longDescription || 'No description provided by seller.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs border-t border-[#E2DDD3]">
                <div className="flex flex-wrap items-center gap-2">
                  {project.videoUrl && (
                    <a
                      href={project.videoUrl.startsWith('http') ? project.videoUrl : `https://${project.videoUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300 rounded-xl font-bold text-xs transition-colors shadow-xs"
                    >
                      <Video className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                      <span>Video Clip</span>
                      <ExternalLink className="w-3 h-3 text-purple-700 shrink-0 ml-0.5" />
                    </a>
                  )}
                  <span className="px-2.5 py-1 bg-[#F5F2EB] text-[#5D5A53] border border-[#E2DDD3] rounded-xl font-semibold text-xs">
                    Gallery Photos: {project.galleryUrls?.length || 0}
                  </span>
                </div>

                <div className="text-amber-900 font-bold font-mono text-xs px-2.5 py-1 bg-amber-50 rounded-xl border border-amber-200">
                  Attachments: {project.secureFiles?.length || 0} file(s)
                </div>
              </div>
            </div>

            {/* 2. AI SENTINEL AUDIT ANALYSIS & RECOMMENDATION */}
            {sentinelResult ? (
              <div className="p-4 bg-white rounded-2xl border border-amber-300 text-xs space-y-4 animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-xl font-bold text-[10px] border ${
                      sentinelResult.recommendation === 'Approve' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                      sentinelResult.recommendation === 'Reject' ? 'bg-rose-50 text-rose-800 border-rose-300' :
                      'bg-amber-50 text-amber-800 border-amber-300'
                    }`}>
                      Risk Level: {sentinelResult.riskLevel} ({sentinelResult.riskScore}/100)
                    </span>
                    <span className="text-xs font-bold text-[#2C2A26]">
                      Bot Recommendation: {' '}
                      <span className={`font-serif font-black px-2 py-0.5 rounded-lg border ${
                        sentinelResult.recommendation === 'Approve' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                        sentinelResult.recommendation === 'Reject' ? 'bg-rose-100 text-rose-900 border-rose-300' :
                        'bg-amber-100 text-amber-900 border-amber-300'
                      }`}>
                        {sentinelResult.recommendation}
                      </span>
                    </span>
                  </div>
                  <div className="text-[10px] text-[#8C8275] font-mono">
                    AI Security Sentinel Scan • Completed
                  </div>
                </div>
                
                <p className="text-[#2C2A26] bg-[#FDFCF9] p-3 rounded-xl border border-amber-200/60 leading-relaxed font-sans">
                  "{sentinelResult.summary}"
                </p>

                {/* FILE-BY-FILE AUDIT BREAKDOWN */}
                {sentinelResult.filesReport && sentinelResult.filesReport.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#2C2A26] uppercase tracking-wider pb-1">
                      <span>📁 Itemized Store Asset & Security Report</span>
                      <span className="text-amber-900 font-mono">({sentinelResult.filesReport.length} Audited Items)</span>
                    </div>
                    <div className="border border-amber-200/60 rounded-xl overflow-hidden divide-y divide-amber-100">
                      {sentinelResult.filesReport.map((file, idx) => (
                        <div key={idx} className="p-2.5 bg-[#FDFCF9]/60 hover:bg-amber-50/40 transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-amber-950 truncate block">
                                {file.filename}
                              </span>
                              <span className="text-[9px] text-[#8C8275] font-mono truncate hidden md:inline">
                                ({file.path})
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5D5A53] leading-relaxed">
                              {file.details}
                            </p>
                          </div>
                          <div className="shrink-0 pt-0.5 self-start sm:self-auto">
                            {file.status === 'clean' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Safe / Verified</span>
                              </span>
                            ) : file.status === 'warning' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3 text-amber-600 animate-pulse" />
                                <span>Review Required</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded-lg text-[10px] font-bold">
                                <AlertCircle className="w-3 h-3 text-rose-600 animate-ping" />
                                <span>Threat / Vulnerable</span>
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50/50 border border-amber-200 rounded-xl text-center text-xs text-[#8C8275]">
                    ⚠️ Store metadata and financials audited successfully.
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 bg-[#FDFCF9] border border-amber-200 rounded-xl text-center text-xs text-[#8C8275] space-y-1">
                <p className="font-bold text-amber-900">Click "Run AI Audit" above to verify product authenticity, pricing fairness, condition details, and policy safety.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* APPROVAL ACTIONS CONTROLS */}
      <div className="pt-2 border-t border-[#E2DDD3]">
        <ApprovalActions
          project={project}
          onActionComplete={(updated) => onActionComplete(updated)}
          layout="horizontal"
        />
      </div>

      {/* FULL INSPECTION MODAL */}
      {showFullReviewModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-6 overflow-y-auto">
          <div className="bg-[#F5F2EB] rounded-3xl border border-[#E2DDD3] max-w-5xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-6 shadow-2xl relative animate-scale-up">
            {/* Modal Header Bar */}
            <div className="sticky top-0 z-20 bg-[#2C2A26] text-[#F5F2EB] p-4 rounded-2xl flex items-center justify-between shadow-lg">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span className="font-serif font-bold text-base text-white truncate">
                  Admin Audit: {project.title}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ProjectStatusBadge status={project.sellerStatus} />
                <button
                  type="button"
                  onClick={() => setShowFullReviewModal(false)}
                  className="p-1.5 hover:bg-white/20 rounded-xl text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Approval Action Bar in Modal */}
            <div className="p-4 bg-white rounded-2xl border border-[#E2DDD3] shadow-sm">
              <h4 className="font-serif font-bold text-sm text-[#2C2A26] mb-2">
                Decision Action for {project.title}:
              </h4>
              <ApprovalActions
                project={project}
                onActionComplete={(updated) => {
                  setShowFullReviewModal(false);
                  onActionComplete(updated);
                }}
              />
            </div>

            {/* Render exact Buyer View */}
            <div className="bg-white rounded-3xl border border-[#E2DDD3] overflow-hidden">
              <ProjectDetails
                listing={publicListing}
                onBack={() => setShowFullReviewModal(false)}
                isSaved={false}
                onToggleSave={() => {}}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectReviewCard;
