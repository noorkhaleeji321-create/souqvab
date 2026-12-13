/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';

export type CategoryType = string;

export type SellerProjectStatus = 'Draft' | 'Pending Review' | 'Approved' | 'Rejected' | 'Sold';

export type Language = 'en' | 'ar' | 'fr';

export interface TechStack {
  frontend?: string[];
  backend?: string[];
  database?: string[];
  aiModels?: string[];
  hosting?: string[];
  payments?: string[];
}

export interface BusinessOverview {
  model: string;
  monetization: string[];
  targetAudience: string;
  growthOpportunities: string[];
  includedAssets: string[];
  workloadHoursPerWeek: number;
  reasonForSelling?: string;
}

export interface ExpenseItem {
  category: string;
  amount: number;
}

export interface FinancialOverview {
  ttmRevenue: number;
  ttmProfit: number;
  expensesBreakdown: ExpenseItem[];
  highlights: string[];
}

export type ProductCondition = 'New' | 'Like New' | 'Used';

export type DeliveryMethod = 'COD' | 'National Shipping' | 'Local Delivery' | 'Hand-to-Hand';

export interface StoreProfile {
  id?: string;
  storeName: string;
  storeSlug?: string;
  storeDescription?: string;
  storeCity: string;
  storeLogo?: string;
  storeBanner?: string;
  deliveryZones?: string[];
  deliveryFee?: number;
  estimatedDeliveryDays?: string;
  supportsCOD?: boolean;
  supportsPickup?: boolean;
  whatsapp?: string;
  verified?: boolean;
  rating?: number;
  totalSales?: number;
}

export interface ProductSpecs {
  brand?: string;
  model?: string;
  color?: string;
  size?: string;
  material?: string;
  weight?: string;
  warranty?: string;
  year?: string;
}

export interface SellerInfo {
  id: string;
  name: string;
  storeName?: string;
  email?: string;
  avatar: string;
  location: string;
  memberSince: string;
  rating: number;
  responseRate: string;
  completedDeals: number;
  verified: boolean;
  bio: string;
  whatsapp?: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'Buyer' | 'Seller' | 'Both' | 'Super Admin';
  registrationDate: string;
  projectsCount: number;
  purchasesCount: number;
  status: 'Active' | 'Suspended';
  suspensionReason?: string;
  avatar?: string;
  location?: string;
  lastLogin?: string;
  bio?: string;
}

export interface AdminSeller {
  id: string;
  name: string;
  storeName?: string;
  email: string;
  projectsCount: number;
  approvedProjectsCount: number;
  soldProjectsCount: number;
  totalSales: number;
  verificationStatus: 'Verified' | 'Pending' | 'Unverified';
  registrationDate: string;
  status: 'Active' | 'Suspended';
  suspensionReason?: string;
  avatar?: string;
  location?: string;
  rating?: number;
  responseRate?: string;
  bio?: string;
  payoutSettings?: SellerPayoutSettings;
}

export interface VerificationInfo {
  revenueVerified: boolean;
  trafficVerified: boolean;
  codebaseVerified: boolean;
  identityVerified?: boolean;
  sellerIdentityVerified?: boolean;
}

export type BusinessStage = 'PRE_LAUNCH' | 'BETA' | 'LIVE_NO_REVENUE' | 'LIVE_REVENUE' | 'ESTABLISHED';

export type AssetTypeOption =
  | 'New Product'
  | 'Like New'
  | 'Used Item'
  | 'Electronics'
  | 'Fashion'
  | 'Home & Furniture'
  | 'Vehicles'
  | 'Store Bundle'
  | 'SaaS'
  | 'Mobile App'
  | 'Website'
  | 'E-commerce Store'
  | 'Other';

export interface Listing {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  longDescription: string;
  askingPrice: number;
  originalPrice?: number;
  monthlyRevenue: number;
  monthlyProfit: number;
  monthlyVisitors: number;
  category: Exclude<CategoryType, 'All'>;
  platform: string;
  status: 'For Sale' | 'Under Offer' | 'Sold' | 'approved' | 'pending';
  featured?: boolean;
  imageUrl: string;
  gallery: string[];
  demoUrl?: string;
  videoUrl?: string;
  techStack: TechStack;
  businessOverview: BusinessOverview;
  financialOverview: FinancialOverview;
  seller: SellerInfo;
  verification: VerificationInfo;
  createdAt: string;

  // SOUQVAB Physical Marketplace Fields
  condition?: ProductCondition;
  city?: string;
  neighborhood?: string;
  stockQuantity?: number;
  viewsCount?: number;
  isNegotiable?: boolean;
  deliveryMethods?: DeliveryMethod[];
  shippingFee?: number;
  estimatedDelivery?: string;
  livoProductId?: string;
  brand?: string;
  specs?: ProductSpecs;
  storeName?: string;
  storeInfo?: StoreProfile;

  // Legacy stage fields kept optional for backward compatibility
  business_stage?: BusinessStage;
  asset_type?: AssetTypeOption;

  // Handover, vault and platform synchronization
  currency?: string;
  price?: number;
  whatsappNumber?: string;
  secureFiles?: ProjectSecureFile[];
  secure_files?: ProjectSecureFile[];
  handoverCredentials?: HandoverCredentials;
  handover_credentials?: HandoverCredentials;
  data?: any;
}

export type DeliveryStatus = 
  | 'Awaiting Payment' 
  | 'Payment Confirmed' 
  | 'Delivery Pending' 
  | 'Delivered' 
  | 'Buyer Inspection' 
  | 'Accepted' 
  | 'Disputed' 
  | 'Completed'
  | 'Cancelled'
  | 'Refunded';

export type AssetType = 
  | 'Shipping & Tracking'
  | 'Product Packaging'
  | 'Delivery Confirmation'
  | 'Warranty & Receipt'
  | 'Direct Communication'
  | 'Store Access'
  | 'Suppliers & Inventory'
  | 'Marketing & Creatives'
  | 'Store Files & Assets'
  | 'Source Code' 
  | 'Database' 
  | 'Domain Transfer' 
  | 'Hosting & Cloud' 
  | 'Design Files' 
  | 'Documentation' 
  | 'Credentials & Vault';

export interface AssetDeliveryItem {
  id: string;
  type: AssetType | string;
  title: string;
  description: string;
  status: 'Pending' | 'Delivered' | 'Verified';
  isSecret?: boolean;
  deliverableValue?: string;
  deliveredAt?: string;
  verifiedAt?: string;
  notes?: string;
}

export interface OwnershipDeclaration {
  declared: boolean;
  declaredBy: string;
  declaredAt: string;
  ownershipTermsAccepted: boolean;
  declarationText: string;
  ipCheckVerified?: boolean;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actor: 'Seller' | 'Buyer' | 'Admin' | 'Super Admin' | 'Payment Gateway' | 'System' | 'Escrow System Bot' | 'SOUQVAB Courier Bot';
  action: string;
  details: string;
}

export interface DisputeRecord {
  id: string;
  orderId: string;
  status: 'Open' | 'Under Review' | 'Resolved';
  reason: string;
  evidenceDetails: string;
  openedAt: string;
  openedBy: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNotes?: string;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
}

export interface OrderTransaction {
  id: string;
  projectId: string;
  projectTitle: string;
  projectImage: string;
  askingPrice: number;
  quantity?: number;
  shippingFee?: number;
  commissionAmount?: number;
  netSellerAmount?: number;
  currency: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  shippingAddress?: ShippingAddress;
  sellerId: string;
  sellerName: string;
  sellerEmail?: string;
  storeName?: string;
  deliveryStatus: DeliveryStatus;
  carrierName?: string;
  trackingNumber?: string;
  shippedAt?: string;
  estimatedArrival?: string;
  livoOrderId?: string;
  livoStatus?: string;
  livoReturnStatus?: string;
  livoDelivererName?: string;
  livoDelivererPhone?: string;
  livoSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
  termsAccepted: boolean;
  termsAcceptedAt?: string;
  ownershipDeclaration: OwnershipDeclaration;
  assets: AssetDeliveryItem[];
  auditLogs: AuditLogRecord[];
  dispute?: DisputeRecord;
  paymentReference?: string;
  paymentGateway?: 'paypal' | 'cmi' | 'cod';
  payoutStatus?: 'Pending' | 'Disbursed' | 'None';
  payoutDetails?: SellerPayoutSettings;
  payoutReceiptUrl?: string;
  payoutDisbursedAt?: string;
  inspectionStartedAt?: string;
  inspectionExpiresAt?: string;
  sellerDeadlineExpiresAt?: string;
  refundStatus?: 'Refunded' | 'None';
  refundedAt?: string;
  refundAmount?: number;
  cancellationReason?: string;
  whatsappNumber?: string;
  handoverCredentials?: HandoverCredentials;
  secureFiles?: ProjectSecureFile[];
  data?: any;
}

export interface SellerPayoutSettings {
  payoutMethod: 'bank' | 'paypal' | 'cod';
  bankName?: string;
  bankSwift?: string;
  bankIban?: string;
  bankRib?: string;
  bankAccountHolder?: string;
  bankCity?: string;
  bankCountry?: string;
  paypalEmail?: string;
  paddleEmail?: string;
  cryptoWalletAddress?: string;
  cryptoNetwork?: string;
  updatedAt: string;
}

export interface SecurityAuditReport {
  isSafe: boolean;
  threats: string[];
  riskScore: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  recommendation: string;
  scannedAt: string;
  scannedCount: number;
  cleanCount: number;
  flaggedCount: number;
  status: 'PASSED' | 'FLAGGED' | 'CLEAN';
  details?: string;
}

export interface HandoverCredentials {
  githubRepoUrl?: string;
  githubAccessToken?: string;
  githubCloneCommand?: string;
  adminPanelUrl?: string;
  adminUsername?: string;
  adminPassword?: string;
  databaseConnectionUrl?: string;
  databaseSchemaSql?: string;
  environmentVariables?: string;
  domainTransferAuthCode?: string;
  storeDomainUrl?: string;
  whatsappNumber?: string;
  handoverNotes?: string;
}

export interface ProjectSecureFile {
  id: string;
  name: string;
  path: string;
  size: number;
  snippet?: string;
  isExtractedFile?: boolean;
  storageUrl?: string;
  storagePath?: string;
  isTemp?: boolean;
  status?: string;
  type?: string;
  uploadedAt?: string;
  bucket?: string;
  isEncrypted?: boolean;
  isZipContainer?: boolean;
  extractedCount?: number;
  parentZipId?: string;
  securityStatus?: 'CLEAN' | 'FLAGGED' | 'SUSPICIOUS';
  securityThreats?: string[];
}

export interface SellerProject {
  id: string;
  slug: string;
  ownerEmail?: string;
  sellerStatus: SellerProjectStatus;
  rejectionReason?: string;
  lastSavedAt: string;
  submittedAt?: string;
  approvedAt?: string;
  currentStep?: number;
  title: string;
  tagline: string;
  description: string;
  longDescription: string;
  askingPrice: number;
  originalPrice?: number;
  currency: string;
  monthlyRevenue: number;
  monthlyProfit: number;
  monthlyExpenses: number;
  monthlyVisitors: number;
  category: Exclude<CategoryType, 'All'>;
  projectType: string;
  platform: string;
  demoUrl?: string;
  videoUrl?: string;
  imageUrl: string;
  gallery: string[];
  secureFiles?: ProjectSecureFile[];
  securityAudit?: SecurityAuditReport;
  handoverCredentials?: HandoverCredentials;
  techStack: TechStack;
  businessOverview: BusinessOverview;
  financialOverview: FinancialOverview;
  seller: SellerInfo;
  verification: VerificationInfo;
  createdAt: string;
  ownershipDeclaration?: OwnershipDeclaration;
  isModifiedAfterApproval?: boolean;
  hasPendingChanges?: boolean;
  lastModifiedAt?: string;
  reverificationNotes?: string;

  // SOUQVAB Physical Marketplace Fields
  condition?: ProductCondition;
  city?: string;
  neighborhood?: string;
  stockQuantity?: number;
  viewsCount?: number;
  isNegotiable?: boolean;
  deliveryMethods?: DeliveryMethod[];
  shippingFee?: number;
  estimatedDelivery?: string;
  livoProductId?: string;
  brand?: string;
  specs?: ProductSpecs;
  storeName?: string;
  storeInfo?: StoreProfile;
  data?: any;
  seller_email?: string;
  secure_files?: any;
  handover_credentials?: any;

  // Legacy Stage System Fields (optional)
  business_stage?: BusinessStage;
  asset_type?: AssetTypeOption;

  // PRE_LAUNCH / BETA / LIVE / ESTABLISHED kept optional
  expectedLaunchDate?: string;
  developmentProgress?: number;
  featuresCompleted?: string[];
  featuresRemaining?: string[];
  demo?: string;
  technology?: string[];
  betaWaitlistUsers?: number;
  betaStartDate?: string;
  betaUsers?: number;
  payingUsers?: number;
  currentFeatures?: string[];
  knownIssues?: string[];
  expectedPublicLaunch?: string;
  launchDate?: string;
  totalUsers?: number;
  activeUsers?: number;
  traffic?: number;
  growth?: string;
  averageMonthlyRevenue?: number;
  revenuePeriod?: string;
  payingCustomers?: number;
  totalCustomers?: number;
  mrr?: number;
  arr?: number;
  revenueSource?: string;
  revenueVerificationStatus?: 'CLAIMED' | 'VERIFIED';
  businessAge?: string;
  annualRevenue?: number;
  profit?: number;
  users?: number;
  expenses?: number;
  teamSize?: number;
  churn?: string;
  acquisitionChannels?: string[];
  reasonForSale?: string;
  whatsappNumber?: string;
}

export interface FilterOptions {
  search: string;
  category: CategoryType;
  condition?: 'All' | ProductCondition;
  city?: string;
  sellerEmail?: string;
  minPrice: number | null;
  maxPrice: number | null;
  minRevenue: number | null;
  verifiedOnly: boolean;
  selectedTech: string[];
  sortBy: 'newest' | 'most-viewed' | 'price-low' | 'price-high' | 'revenue-high' | 'profit-high';
  businessStageFilter?: 'All' | BusinessStage;
  assetTypeFilter?: 'All' | AssetTypeOption;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export enum LoadingState {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  ERROR = 'ERROR',
  SUCCESS = 'SUCCESS'
}

export type ViewState = 
  | { type: 'home'; initialSubTab?: string }
  | { type: 'project'; listing: Listing }
  | { type: 'sell'; initialSubTab?: string; projectId?: string }
  | { type: 'saved' }
  | { type: 'checkout'; listing: Listing }
  | { type: 'seller-delivery'; orderId: string }
  | { type: 'buyer-delivery'; orderId: string }
  | { type: 'admin'; initialSubTab?: string }
  | { type: 'buyer-purchases' }
  | { type: 'buyer-orders' }
  | { type: 'buyer-messages' }
  | { type: 'buyer-account' }
  | { type: 'categories' }
  | { type: 'on-demand' }
  | { type: 'about' }
  | { type: 'buyer-protection' }
  | { type: 'privacy-policy' }
  | { type: 'terms' }
  | { type: 'contact' };

export interface JournalArticle {
  id: number | string;
  title: string;
  date: string;
  excerpt: string;
  image: string;
  content: React.ReactNode;
}

export type Product = Listing;


