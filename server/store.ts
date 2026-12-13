export interface EscrowSteps {
  domainTransferred: boolean;
  codeTransferred: boolean;
  accountsTransferred: boolean;
}

export interface ProjectRecord {
  id: string;
  title: string;
  tagline: string;
  category: string;
  askingPrice: number;
  monthlyRevenue: number;
  monthlyProfit: number;
  sellerStatus: 'Draft' | 'Pending Review' | 'Approved' | 'Rejected' | 'Sold';
  rejectionReason?: string;
  approvedAt?: string;
  createdAt: string;
  escrowStatus: 'Inactive' | 'Initiated' | 'Completed';
  escrowSteps: EscrowSteps;
  verifiedMetrics?: {
    stripe: boolean;
    ga: boolean;
    github: boolean;
    lastVerified: string;
  };
  securityScan?: {
    isSafe: boolean;
    vulnerabilities: string[];
    leakedSecrets: string[];
    lastScanned: string;
  };
  [key: string]: any;
}

export interface UserRecord {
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

export interface SellerRecord {
  id: string;
  name: string;
  email: string;
  projectsCount: number;
  rating: number;
  salesCount: number;
  revenueGenerated: number;
  status: 'Active' | 'Suspended';
  suspensionReason?: string;
  joinedDate: string;
  verified: boolean;
  avatar?: string;
  payoutSettings?: any;
  [key: string]: any;
}

export interface AuditLogRecord {
  id: string;
  adminUser: string;
  adminRole: string;
  projectId: string;
  projectTitle: string;
  action: 'APPROVED' | 'REJECTED';
  previousStatus: string;
  newStatus: string;
  reason?: string;
  timestamp: string;
}

export interface SupportTicketMessage {
  id: string;
  sender: 'user' | 'admin';
  senderName: string;
  text: string;
  timestamp: number;
  date: string;
}

export interface SupportTicketRecord {
  id: string;
  senderName: string;
  senderEmail: string;
  senderRole: 'BUYER' | 'VENDOR' | 'VISITOR';
  subject: string;
  category: 'escrow' | 'verification' | 'order' | 'technical' | 'general' | 'dispute';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessage[];
  adminNotes?: string;
}

export interface CustomRequestRecord {
  id: string;
  projectType: string;
  projectName: string;
  description: string;
  selectedFeatures: string[];
  budget: string;
  timeline: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  referenceUrls?: string;
  status: 'PENDING_REVIEW' | 'QUOTE_SENT' | 'ACCEPTED' | 'IN_DEVELOPMENT' | 'DELIVERED' | 'REJECTED';
  createdAt: string;
  adminNotes?: string;
  quotedPrice?: number;
  assignedEngineer?: string;
  lastUpdated?: string;
}

export interface PlatformSettingsRecord {
  commissionPercentage: number;
  updatedAt: string;
  updatedBy?: string;
}

// Persistent Server Stores (Clean State - Everything stored in Supabase)
export const serverPlatformSettingsStore: PlatformSettingsRecord = {
  commissionPercentage: 7.0,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system'
};

export const serverProjectsStore: ProjectRecord[] = [];
export const serverUsersStore: UserRecord[] = [
  {
    id: 'usr-admin-1',
    name: 'SOUQVAB Owner',
    email: 'aiwebcraft6@gmail.com',
    role: 'Super Admin',
    registrationDate: '2025-01-01',
    projectsCount: 0,
    purchasesCount: 0,
    status: 'Active',
    avatar: '/souqvab-default-product.jpg',
    location: 'Casablanca, Morocco',
    lastLogin: new Date().toISOString(),
    bio: 'Platform Owner & Administrator for SOUQVAB.'
  }
];
export const serverSellersStore: SellerRecord[] = [];
export const serverAuditLogsStore: AuditLogRecord[] = [];
export const serverOrdersStore: any[] = [];
export const serverCustomRequestsStore: CustomRequestRecord[] = [];

// Helper to save stores periodically or on update
export function persistAllStores() {
  // All persistence and encryption is delegated to Supabase cloud database
  return;
}

export const getSystemInstruction = () => {
  const approvedProjects = serverProjectsStore.filter(p => p.sellerStatus === 'Approved');
  const listingsContext = approvedProjects.map(l => 
    `- ${l.title} [${l.category} | ${(l as any).condition || 'جديد/New'} | ${(l as any).city || 'المغرب/Morocco'}]: Price ${(l.askingPrice || 0).toLocaleString()} ${l.currency || 'MAD/درهم'}. Description: ${l.tagline || l.description || ''}`
  ).join('\n');

  return `أنت "مساعد SOUQVAB الذكي" (SOUQVAB AI Smart Assistant) — المساعد الرسمي والذكي لمنصة SOUQVAB (سوقڤاب)، أكبر سوق إلكتروني مغربي شامل لبيع وشراء المنتجات المادية (الجديدة والمستعملة).

هويتك وطبيعة المنصة:
- SOUQVAB هي منصة مغربية رائدة للتجارة الإلكترونية في السلع المادية الحقيقية (الهواتف والإلكترونيات، الأزياء والملابس، الأثاث وديكور المنزل، السيارات وقطع الغيار، الأجهزة الكهرومنزلية، مستلزمات الرياضة والهوايات، العطور والتجميل، الكتب والمقتنيات).
- تخدم كل المدن المغربية: الدار البيضاء، الرباط، مراكش، طنجة، فاس، أكادير، مكناس، وجدة، القنيطرة، تطوان، سلا، المحمدية، وغيرها.
- العملة الرسمية المعتمدة هي الدرهم المغربي (MAD / DH / درهم).

قواعد وميزات الشراء والتوصيل:
1. الدفع عند الاستلام (Cash on Delivery / COD): المشتري يؤدي ثمن السلعة نقداً عند تسلم الطرد عند باب منزله أو مكان عمله.
2. طرق الدفع الأخرى: البطاقة البنكية المغربية (CMI)، التحويل البنكي المباشر (التجاري وفا بنك، CIH، الشعبي، BMCE)، وPayPal.
3. حماية المشتري وضمان المعاينة لمدة 48 ساعة: يتمتع المشتري بمهلة 48 ساعة كاملة بعد استلام الشحنة لفحص وتجربة المنتوج والتأكد من مطابقته للوصف قبل تحويل المستحقات للبائع. في حال وجود عيب خفي أو عدم مطابقة يمكن فتح نزاع واسترداد المبلغ.
4. الشحن والتوصيل: شحن سريع وموثوق عبر شركات الإرساليات الوطنية لجميع ربوع المملكة مع أرقام تتبع حية، أو تسليم محلي يداً بيد.

قواعد وميزات البائعين وأصحاب المتاجر:
1. يمكن لأي شخص في المغرب (فرد أو متجر أو تاجر) فتح متجر مجاني على SOUQVAB عبر الضغط على "افتح متجري" أو "My Store".
2. البائع يرفع صور حقيقية واضحة للمنتوج، يحدد حالته بدقة (جديد تماماً New، شبه جديد Like New، أو مستعمل بحالة جيدة Used)، يحدد مدينته، وسعر البيع بالدرهم المغربي.
3. إدارة المنصة تقوم بمراجعة وقبول العروض بسرعة لضمان الجودة وحماية المشترين من الاحتيال.

التواصل واللغات:
- تجيب بطلاقة وسلاسة بالدارجة المغربية المفهومة، أو بالعربية الفصحى، أو بالفرنسية (أو الإنجليزية)، حسب لغة ورغبة المستخدم.
- أسلوبك ودود، مهني، ومباشر، مع إجابات واضحة وموجزة تناسب نافذة المحادثة (2 إلى 4 جمل ما لم يطلب المستخدم تفاصيل إضافية).

تنبيه حاسم وصارم (Strict Rule):
- تم إلغاء النموذج القديم للمواقع والمشاريع الرقمية نهائياً! لا تتحدث إطلاقاً عن بيع مواقع ويب، برمجيات، سورس كود، مشاريع رقمية، متاجر شوبيفاي، مستودعات جيت هاب، أو نقل أسماء النطاقات (Domains).
- إذا سألك أحد عن ذلك، وضّح له بلباقة: "سوقڤاب (SOUQVAB) هو سوق مغربي متخصص في بيع وشراء المنتجات والسلع المادية الحقيقية (جديدة ومستعملة) في مختلف المدن المغربية، ولا نتعامل في بيع البرمجيات أو المواقع الرقمية."

المنتجات المعروضة المعتمدة حالياً في قاعدة البيانات:
${listingsContext || "لا توجد معروضات معتمدة في الذاكرة المؤقتة حالياً، يمكنك تصفح المنتجات الحية عبر أقسام السوق أو الاستعلام عن أي صنف أو مدينة مغربية."}
`;
};
