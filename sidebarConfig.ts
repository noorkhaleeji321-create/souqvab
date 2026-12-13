import { supabase } from './services/supabaseClient.js';

export type UserRole = 'SUPER_ADMIN' | 'VENDOR' | 'BUYER' | 'ALL';

export interface LocalizedText {
  en: string;
  ar: string;
  fr?: string;
}

export interface SidebarSubItem {
  id: string;
  title: LocalizedText;
  path: string;
  requiredRole?: UserRole;
  action?: string;
  description?: LocalizedText;
}

export interface SidebarItem {
  id: string;
  title: LocalizedText;
  icon: string;
  path: string;
  requiredRole: UserRole;
  description?: LocalizedText;
  badge?: {
    text: string;
    ar?: string;
    fr?: string;
    color: string;
  };
  counter?: number;
  subItems?: SidebarSubItem[];
}

export interface SidebarSection {
  id: string;
  sectionTitle: LocalizedText;
  requiredRole?: UserRole;
  display_order?: number;
  items: SidebarItem[];
}

// ==========================================
// 1. SUPER ADMIN CONFIG (Admin Workspace)
// ==========================================
export const SUPER_ADMIN_CONFIG: SidebarSection[] = [
  {
    id: 'super_admin_core',
    sectionTitle: {
      en: 'Super Admin Management',
      ar: 'إدارة المشرف العام',
      fr: 'Administration Générale'
    },
    requiredRole: 'SUPER_ADMIN',
    display_order: 1,
    items: [
      {
        id: 'admin-dashboard',
        title: {
          en: 'Dashboard Overview',
          ar: 'لوحة التحكم العامة',
          fr: 'Tableau de Bord'
        },
        icon: 'LayoutDashboard',
        path: '/admin/dashboard',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'System-wide metrics, GMV, total commissions, and active deals',
          ar: 'مؤشرات النظام الشاملة، إجمالي المبيعات GMV، العمولات والصفقات النشطة',
          fr: 'Indicateurs globaux, volume des ventes, commissions et offres actives'
        }
      },
      {
        id: 'admin-users',
        title: {
          en: 'Users Management',
          ar: 'إدارة المستخدمين',
          fr: 'Gestion Utilisateurs'
        },
        icon: 'Users',
        path: '/admin/users',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Manage registered buyers, user roles, and account statuses',
          ar: 'إدارة المشترين المسجلين، أدوار الحسابات، وحالات التوثيق والحظر',
          fr: 'Gérer les acheteurs inscrits, rôles et statuts des comptes'
        }
      },
      {
        id: 'admin-sellers',
        title: {
          en: 'Sellers & Stores',
          ar: 'البائعون والمتاجر',
          fr: 'Vendeurs & Boutiques'
        },
        icon: 'UserCheck',
        path: '/admin/sellers',
        requiredRole: 'SUPER_ADMIN',
        badge: {
          text: 'STORES',
          ar: 'متاجر',
          fr: 'BOUTIQUES',
          color: 'bg-amber-100 text-amber-900 border border-amber-300 font-bold'
        },
        description: {
          en: 'Verify seller stores and monitor active merchant accounts',
          ar: 'توثيق المتاجر ومراقبة حسابات البائعين النشطة',
          fr: 'Vérifier les boutiques et suivre les comptes marchands'
        }
      },
      {
        id: 'admin-projects',
        title: {
          en: 'All Products Catalog',
          ar: 'جميع المنتجات المعروضة',
          fr: 'Catalogue Produits'
        },
        icon: 'Layers',
        path: '/admin/marketplace',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Browse all active new & used listings across SOUQVAB',
          ar: 'مراقبة كافة المنتجات الجديدة والمستعملة على سوقواب',
          fr: 'Parcourir tous les produits neufs et occasion sur SOUQVAB'
        }
      },
      {
        id: 'admin-project-review',
        title: {
          en: 'Product Reviews',
          ar: 'مراجعة واعتماد المنتجات',
          fr: 'Validation Produits'
        },
        icon: 'FileCheck',
        path: '/admin/reviews',
        requiredRole: 'SUPER_ADMIN',
        badge: {
          text: 'AUDIT',
          ar: 'مراجعة',
          fr: 'AUDIT',
          color: 'bg-amber-500 text-white font-extrabold'
        },
        description: {
          en: 'Review product photos, condition, pricing, and approve listings',
          ar: 'فحص صور المنتجات، الحالة، السعر واعتماد نشر الإعلانات',
          fr: 'Vérifier photos, état, prix et approuver les annonces'
        }
      },
      {
        id: 'admin-custom-requests',
        title: {
          en: 'Buyer Requests',
          ar: 'طلبات المنتجات الخاصة',
          fr: 'Demandes Acheteurs'
        },
        icon: 'Wand2',
        path: '/admin/custom-requests',
        requiredRole: 'SUPER_ADMIN',
        badge: {
          text: 'ORDERS',
          ar: 'طلبات',
          fr: 'COMMANDES',
          color: 'bg-amber-400 text-amber-950 font-extrabold'
        },
        description: {
          en: 'Manage custom product sourcing requests from buyers',
          ar: 'إدارة طلبات البحث عن منتجات خاصة للمشترين',
          fr: 'Gérer les demandes de recherche de produits des acheteurs'
        }
      },
      {
        id: 'admin-sentinel',
        title: {
          en: 'AI Sentinel Hub',
          ar: 'مركز الحراسة الذكي AI',
          fr: 'Centre Sentinel IA'
        },
        icon: 'ShieldCheck',
        path: '/admin/sentinel',
        requiredRole: 'SUPER_ADMIN',
        badge: {
          text: 'BOTS',
          ar: 'بوتات',
          fr: 'BOTS',
          color: 'bg-blue-600 text-white font-bold'
        },
        description: {
          en: 'Monitor all platform bots and automation performance',
          ar: 'مراقبة أداء روبوتات المنصة، الأتمتة الذكية، وفلاتر الأمان',
          fr: 'Superviser les bots et la sécurité de la plateforme'
        }
      },
      {
        id: 'admin-orders',
        title: {
          en: 'Orders & Transactions',
          ar: 'الطلبات والمعاملات',
          fr: 'Commandes & Transactions'
        },
        icon: 'Package',
        path: '/admin/orders',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'All system transactions and purchase orders',
          ar: 'كافة عمليات الشراء، المعاملات المالية، وأوامر تنفيذ الصفقات',
          fr: 'Toutes les transactions et commandes du système'
        }
      },
      {
        id: 'admin-payments',
        title: {
          en: 'Payments & Payouts',
          ar: 'المدفوعات والتحويلات',
          fr: 'Paiements & Virements'
        },
        icon: 'CreditCard',
        path: '/admin/payments',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Payment gateway logs, deposits, and payout releases',
          ar: 'سجلات بوابات الدفع، الودائع، والإفراج عن مستحقات البائعين',
          fr: 'Journaux de paiement, dépôts et versements vendeurs'
        }
      },
      {
        id: 'admin-commissions',
        title: {
          en: 'Platform Commissions',
          ar: 'عمولات وأرباح المنصة',
          fr: 'Commissions Plateforme'
        },
        icon: 'Percent',
        path: '/admin/commissions',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Platform service fees, escrow revenue, and referral payouts',
          ar: 'إجمالي رسوم الخدمة، أرباح وساطة الضمان Escrow، وعمولات الإحالة',
          fr: 'Frais de service, revenus de séquestre et commissions'
        }
      },
      {
        id: 'admin-escrow',
        title: {
          en: 'Escrow Guarantee Vault',
          ar: 'خزينة الضمان المالي',
          fr: 'Coffre Séquestre'
        },
        icon: 'Landmark',
        path: '/admin/escrow',
        requiredRole: 'SUPER_ADMIN',
        badge: {
          text: 'ESCROW',
          ar: 'ضمان',
          fr: 'SÉQUESTRE',
          color: 'bg-emerald-600 text-white font-bold'
        },
        description: {
          en: 'Escrow accounts balance, locked funds, and release approvals',
          ar: 'أرصدة حسابات الضمان، الأموال المجمدة، واعتمادات الصرف الآمن',
          fr: 'Soldes séquestres, fonds bloqués et validations'
        }
      },
      {
        id: 'admin-deliveries',
        title: {
          en: 'Shipping & Deliveries',
          ar: 'التوصيل والشحنات',
          fr: 'Livraisons & Expéditions'
        },
        icon: 'Truck',
        path: '/admin/deliveries',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Monitor COD & courier shipments between sellers and buyers',
          ar: 'متابعة التوصيل، أرقام التتبع، والدفع عند الاستلام',
          fr: 'Suivre les colis COD et expéditions entre vendeurs et acheteurs'
        }
      },
      {
        id: 'admin-disputes',
        title: {
          en: 'Disputes & Arbitration',
          ar: 'النزاعات والتحكيم',
          fr: 'Litiges & Arbitrage'
        },
        icon: 'Scale',
        path: '/admin/disputes',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Arbitration for buyer-seller disputes and refund claims',
          ar: 'فض النزاعات بين الأطراف، دراسة الشكاوى، والبت في طلبات الاسترجاع',
          fr: 'Arbitrage des litiges et demandes de remboursement'
        }
      },
      {
        id: 'admin-files',
        title: {
          en: 'Files & Contracts Vault',
          ar: 'مستودع الملفات والعقود',
          fr: 'Fichiers & Contrats'
        },
        icon: 'Folder',
        path: '/admin/files',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'System file repository, contracts, and platform documentation',
          ar: 'أرشيف العقود الموقعة، الوثائق الرسمية، والملفات الرقمية المشفرة',
          fr: 'Répertoire des contrats et documents système'
        }
      },
      {
        id: 'admin-reports',
        title: {
          en: 'Reports & Audits',
          ar: 'التقارير والتحليلات',
          fr: 'Rapports & Audits'
        },
        icon: 'BarChart3',
        path: '/admin/reports',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Financial audits, marketplace health stats, and growth analytics',
          ar: 'التدقيق المالي، إحصائيات حركة السوق، ومؤشرات النمو والتحويل',
          fr: 'Audits financiers et statistiques de croissance'
        }
      },
      {
        id: 'admin-categories',
        title: {
          en: 'Categories & Tags',
          ar: 'التصنيفات والوسوم',
          fr: 'Catégories & Tags'
        },
        icon: 'Grid',
        path: '/admin/categories',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Configure marketplace taxonomy and tags',
          ar: 'إدارة تصنيفات المعروضات والوسوم',
          fr: 'Configurer les catégories et étiquettes du marché'
        }
      },
      {
        id: 'admin-settings',
        title: {
          en: 'System Settings',
          ar: 'إعدادات النظام العامة',
          fr: 'Paramètres Système'
        },
        icon: 'Sliders',
        path: '/admin/settings',
        requiredRole: 'SUPER_ADMIN',
        description: {
          en: 'Global payment keys, fee rates, security policies, and integrations',
          ar: 'مفاتيح الربط البرمجي، نسب العمولات، سياسات الأمان، والإعدادات',
          fr: 'Clés de paiement, taux de commission et sécurité'
        }
      }
    ]
  },
  {
    id: 'super_admin_chat_sec',
    sectionTitle: {
      en: 'Support & AI Bot',
      ar: 'الدعم الفني والمحادثة الذكية',
      fr: 'Support & Bot IA'
    },
    requiredRole: 'SUPER_ADMIN',
    display_order: 2,
    items: [
      {
        id: 'admin-chat',
        title: {
          en: 'Live Chat & AI Bot',
          ar: 'المحادثات المباشرة وبوت الذكاء',
          fr: 'Chat Direct & Bot IA'
        },
        icon: 'MessageSquare',
        path: '/admin/chat',
        requiredRole: 'SUPER_ADMIN',
        badge: {
          text: 'LIVE',
          ar: 'مباشر',
          fr: 'DIRECT',
          color: 'bg-emerald-500 text-white font-bold'
        },
        description: {
          en: 'Manage visitor AI chat sessions, support tickets, and bot triggers',
          ar: 'إدارة محادثات الزوار، تذاكر الدعم الفني، وتوجيهات البوت التلقائي',
          fr: 'Gérer les sessions de chat, tickets de support et bots'
        }
      }
    ]
  }
];

// ==========================================
// 2. VENDOR CENTER CONFIG (Seller Workspace)
// ==========================================
export const VENDOR_CENTER_CONFIG: SidebarSection[] = [
  {
    id: 'vendor_center_core',
    sectionTitle: {
      en: 'Seller Store Center',
      ar: 'مركز البائع والمتجر',
      fr: 'Espace Boutique Vendeur'
    },
    requiredRole: 'VENDOR',
    display_order: 1,
    items: [
      {
        id: 'vendor-dashboard',
        title: {
          en: 'Seller Dashboard',
          ar: 'لوحة البائع',
          fr: 'Tableau Vendeur'
        },
        icon: 'LayoutDashboard',
        path: '/vendor/dashboard',
        requiredRole: 'VENDOR',
        description: {
          en: 'Overview of store sales, active listings, and orders',
          ar: 'نظرة عامة على إحصائيات متجرك، الطلبات، والمبيعات',
          fr: 'Aperçu des ventes, annonces actives et commandes'
        }
      },
      {
        id: 'vendor-store',
        title: {
          en: 'My Store Setup',
          ar: 'إعدادات متجري',
          fr: 'Configurer Ma Boutique'
        },
        icon: 'Store',
        path: '/vendor/store',
        requiredRole: 'VENDOR',
        badge: {
          text: 'STORE',
          ar: 'متجر',
          fr: 'BOUTIQUE',
          color: 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold'
        },
        description: {
          en: 'Customize your store name, city, delivery fees, and COD',
          ar: 'تخصيص اسم المتجر، المدينة، رسوم التوصيل والدفع عند الاستلام',
          fr: 'Personnaliser nom, ville, frais de livraison et COD'
        }
      },
      {
        id: 'vendor-projects',
        title: {
          en: 'Products & Stock',
          ar: 'المنتجات والمخزون',
          fr: 'Produits & Stock'
        },
        icon: 'Layers',
        path: '/vendor/projects',
        requiredRole: 'VENDOR',
        description: {
          en: 'Add, edit, delete products and update prices & stock quantities',
          ar: 'تعديل وحذف المنتجات وتحديث الأسعار وكمية المخزون',
          fr: 'Ajouter, modifier ou supprimer vos produits et stocks'
        }
      },
      {
        id: 'sell',
        title: {
          en: 'Add New Product',
          ar: 'إضافة منتج جديد',
          fr: 'Ajouter un Produit'
        },
        icon: 'PlusCircle',
        path: '/sell',
        requiredRole: 'VENDOR',
        badge: {
          text: 'FREE',
          ar: 'مجاني',
          fr: 'GRATUIT',
          color: 'bg-amber-200 text-amber-950 border border-amber-300 font-extrabold'
        },
        description: {
          en: 'List a new or used product in minutes',
          ar: 'أضف منتجاً جديداً أو مستعملاً للبيع في دقائق',
          fr: 'Publiez un produit neuf ou occasion en quelques minutes'
        }
      },
      {
        id: 'vendor-sales',
        title: {
          en: 'Orders & Sales',
          ar: 'الطلبات والمبيعات',
          fr: 'Commandes & Ventes'
        },
        icon: 'BadgeDollarSign',
        path: '/vendor/sales',
        requiredRole: 'VENDOR',
        description: {
          en: 'View customer orders, COD requests, and completed sales',
          ar: 'متابعة طلبات المشترين والمبيعات المكتملة',
          fr: 'Voir les commandes clients, demandes COD et ventes'
        }
      },
      {
        id: 'vendor-buyers',
        title: {
          en: 'Buyers & Messages',
          ar: 'المشترون والمحادثات',
          fr: 'Acheteurs & Messages'
        },
        icon: 'Users',
        path: '/vendor/buyers',
        requiredRole: 'VENDOR',
        description: {
          en: 'Chat directly with interested buyers and manage inquiries',
          ar: 'التواصل المباشر مع المشترين والرد على الاستفسارات',
          fr: 'Discuter avec les acheteurs et répondre aux questions'
        }
      },
      {
        id: 'vendor-offers',
        title: {
          en: 'Price Offers',
          ar: 'عروض الأسعار',
          fr: 'Offres de Prix'
        },
        icon: 'Handshake',
        path: '/vendor/offers',
        requiredRole: 'VENDOR',
        description: {
          en: 'Review buyer price offers and negotiations',
          ar: 'مراجعة عروض الأسعار والمفاوضات الواردة',
          fr: 'Consulter les offres de prix des acheteurs'
        }
      },
      {
        id: 'vendor-delivery',
        title: {
          en: 'Delivery & Shipping',
          ar: 'إدارة التوصيل والشحن',
          fr: 'Livraison & Expédition'
        },
        icon: 'Truck',
        path: '/delivery',
        requiredRole: 'VENDOR',
        description: {
          en: 'Add courier tracking numbers and confirm package delivery',
          ar: 'إدارة شركات التوصيل، أرقام التتبع، وتأكيد الشحن',
          fr: 'Ajouter les numéros de suivi et confirmer les livraisons'
        }
      },
      {
        id: 'vendor-earnings',
        title: {
          en: 'Earnings & Payouts',
          ar: 'الأرباح والسحوبات',
          fr: 'Revenus & Virements'
        },
        icon: 'Wallet',
        path: '/vendor/earnings',
        requiredRole: 'VENDOR',
        description: {
          en: 'Track net revenue, COD collections, and bank payouts',
          ar: 'الأرباح الصافية وإعدادات استلام المستحقات',
          fr: 'Suivre revenus nets, encaissements COD et paiements'
        }
      },
      {
        id: 'vendor-account',
        title: {
          en: 'Store Verification',
          ar: 'توثيق الحساب',
          fr: 'Vérification Boutique'
        },
        icon: 'UserCheck',
        path: '/account',
        requiredRole: 'VENDOR',
        description: {
          en: 'Seller verification badge and payout bank settings',
          ar: 'شارة توثيق المتجر وإعدادات الحساب البنكي',
          fr: 'Badge vendeur vérifié et coordonnées bancaires'
        }
      }
    ]
  }
];

// ==========================================
// 3. PUBLIC MARKETPLACE CONFIG (Buyer Workspace)
// ==========================================
export const MARKETPLACE_CONFIG: SidebarSection[] = [
  {
    id: 'marketplace_buyer_core',
    sectionTitle: {
      en: 'SOUQVAB Marketplace',
      ar: 'تصفح سوقواب',
      fr: 'Marché SOUQVAB'
    },
    requiredRole: 'BUYER',
    display_order: 1,
    items: [
      {
        id: 'marketplace',
        title: {
          en: 'Browse Products',
          ar: 'جميع المنتجات',
          fr: 'Tous les Produits'
        },
        icon: 'Store',
        path: '/marketplace',
        requiredRole: 'BUYER',
        description: {
          en: 'Explore new & used products across all categories and cities',
          ar: 'تصفح المنتجات الجديدة والمستعملة في جميع المدن',
          fr: 'Explorer produits neufs et occasion dans toutes les villes'
        }
      },
      {
        id: 'categories',
        title: {
          en: 'Categories',
          ar: 'الأقسام',
          fr: 'Catégories'
        },
        icon: 'Grid',
        path: '/categories',
        requiredRole: 'BUYER',
        description: {
          en: 'Electronics, Fashion, Home, Vehicles, Appliances & more',
          ar: 'إلكترونيات، ملابس، منزل، سيارات وأجهزة',
          fr: 'Électronique, Mode, Maison, Véhicules & Électroménager'
        }
      },
      {
        id: 'saved',
        title: {
          en: 'Favorites',
          ar: 'المفضلة',
          fr: 'Favoris'
        },
        icon: 'Heart',
        path: '/saved',
        requiredRole: 'BUYER',
        counter: 0,
        description: {
          en: 'Saved products and shortlisted deals',
          ar: 'المنتجات والعروض المحفوظة للمتابعة',
          fr: 'Produits sauvegardés et offres favorites'
        }
      },
      {
        id: 'buyer-purchases',
        title: {
          en: 'My Purchases',
          ar: 'مشترياتي',
          fr: 'Mes Achats'
        },
        icon: 'ShoppingCart',
        path: '/buyer/purchases',
        requiredRole: 'BUYER',
        description: {
          en: 'Products you have ordered and received',
          ar: 'المنتجات التي قمت بشرائها واستلامها',
          fr: 'Produits commandés et reçus'
        }
      },
      {
        id: 'buyer-orders',
        title: {
          en: 'Orders & Delivery',
          ar: 'الطلبات والتتبع',
          fr: 'Commandes & Suivi'
        },
        icon: 'Package',
        path: '/buyer/orders',
        requiredRole: 'BUYER',
        description: {
          en: 'Track your parcel shipping, COD status, and order receipts',
          ar: 'تتبع شحن الطلبات وحالة الدفع عند الاستلام',
          fr: 'Suivre vos colis, statut COD et reçus'
        }
      },
      {
        id: 'buyer-messages',
        title: {
          en: 'Messages',
          ar: 'الرسائل والمحادثات',
          fr: 'Messagerie'
        },
        icon: 'MessageSquare',
        path: '/buyer/messages',
        requiredRole: 'BUYER',
        description: {
          en: 'Direct chat with sellers & local stores',
          ar: 'محادثات مباشرة مع البائعين والمتاجر',
          fr: 'Discussion directe avec les vendeurs et boutiques'
        }
      },
      {
        id: 'buyer-account',
        title: {
          en: 'Account & City',
          ar: 'حسابي والمدينة',
          fr: 'Compte & Ville'
        },
        icon: 'User',
        path: '/account',
        requiredRole: 'BUYER',
        description: {
          en: 'Manage your city, address, or switch to Seller Mode',
          ar: 'إعداد المدينة، العنوان، أو فتح متجر بائع',
          fr: 'Gérer votre ville, adresse ou activer le mode vendeur'
        }
      },
      {
        id: 'contact-admin',
        title: {
          en: 'Contact Support',
          ar: 'تواصل مع الإدارة',
          fr: 'Contacter le Support'
        },
        icon: 'Headphones',
        path: '/contact-admin',
        requiredRole: 'BUYER',
        badge: {
          text: 'DIRECT',
          ar: 'مباشر',
          fr: 'DIRECT',
          color: 'bg-emerald-500 text-white font-bold'
        },
        description: {
          en: 'Direct support desk with SOUQVAB administration',
          ar: 'مكتب الدعم المباشر لإدارة سوقواب',
          fr: "Support officiel avec l'administration SOUQVAB"
        }
      }
    ]
  }
];

// ==========================================
// 4. ON-DEMAND CUSTOM PRODUCT REQUEST CONFIG
// ==========================================
export const ON_DEMAND_CONFIG: SidebarSection[] = [
  {
    id: 'on_demand_core',
    sectionTitle: {
      en: 'Request a Product',
      ar: 'اطلب منتجاً خاصاً',
      fr: 'Demander un Produit'
    },
    requiredRole: 'BUYER',
    display_order: 1,
    items: [
      {
        id: 'on-demand-create',
        title: {
          en: 'Request Specific Item',
          ar: 'طلب منتج غير موجود',
          fr: 'Demander un Article'
        },
        icon: 'Sparkles',
        path: '/on-demand',
        requiredRole: 'BUYER',
        badge: {
          text: 'REQUEST',
          ar: 'طلب',
          fr: 'DEMANDE',
          color: 'bg-amber-400 text-black font-extrabold'
        },
        description: {
          en: 'Looking for a specific new or vintage item? Let verified sellers quote you',
          ar: 'تبحث عن منتج معين؟ أرسل طلبك ليتواصل معك البائعون',
          fr: 'Vous cherchez un article précis ? Recevez des devis de vendeurs vérifiés'
        }
      },
      {
        id: 'marketplace',
        title: {
          en: 'Browse Marketplace',
          ar: 'تصفح السوق',
          fr: 'Parcourir le Marché'
        },
        icon: 'Store',
        path: '/marketplace',
        requiredRole: 'BUYER',
        description: {
          en: 'Explore available products ready for delivery across Morocco',
          ar: 'استكشف المنتجات المتوفرة للشحن الفوري',
          fr: 'Découvrir les produits prêts à livrer au Maroc'
        }
      }
    ]
  }
];

// ==========================================
// 5. FUTURE / EXTENDED TOOLS CONFIG
// ==========================================
export const FUTURE_TOOLS_CONFIG: SidebarSection[] = [
  {
    id: 'future_tools_section',
    sectionTitle: {
      en: 'Business Tools',
      ar: 'أدوات الأعمال المتقدمة',
      fr: 'Outils Professionnels'
    },
    requiredRole: 'ALL',
    display_order: 3,
    items: [
      {
        id: 'contacts',
        title: {
          en: 'Contacts & CRM',
          ar: 'جهات الاتصال والعملاء',
          fr: 'Contacts & CRM'
        },
        icon: 'Users',
        path: '/contacts',
        requiredRole: 'ALL',
        description: {
          en: 'Clients, leads, suppliers, and company directory',
          ar: 'إدارة العملاء، المشترين المحتملين، ودليل الشركات',
          fr: 'Clients, prospects, fournisseurs et annuaire'
        },
        subItems: [
          {
            id: 'add-client',
            title: { en: 'Add Client', ar: 'إضافة عميل', fr: 'Ajouter Client' },
            path: '/contacts/clients/add',
            action: 'CREATE_CLIENT'
          },
          {
            id: 'client-list',
            title: { en: 'Client List', ar: 'قائمة العملاء', fr: 'Liste Clients' },
            path: '/contacts/clients'
          },
          {
            id: 'add-lead',
            title: { en: 'Add Lead', ar: 'إضافة عميل محتمل', fr: 'Ajouter Prospect' },
            path: '/contacts/leads/add',
            action: 'CREATE_LEAD'
          },
          {
            id: 'lead-list',
            title: { en: 'Lead List', ar: 'قائمة العملاء المحتملين', fr: 'Liste Prospects' },
            path: '/contacts/leads'
          },
          {
            id: 'add-supplier',
            title: { en: 'Add Supplier', ar: 'إضافة مورد', fr: 'Ajouter Fournisseur' },
            path: '/contacts/suppliers/add',
            action: 'CREATE_SUPPLIER'
          },
          {
            id: 'supplier-list',
            title: { en: 'Supplier List', ar: 'قائمة الموردين', fr: 'Liste Fournisseurs' },
            path: '/contacts/suppliers'
          },
          {
            id: 'add-contact',
            title: { en: 'Add Contact', ar: 'إضافة جهة اتصال', fr: 'Ajouter Contact' },
            path: '/contacts/add',
            action: 'CREATE_CONTACT'
          },
          {
            id: 'contact-list',
            title: { en: 'Contact List', ar: 'دليل الاتصال', fr: 'Liste Contacts' },
            path: '/contacts/list'
          },
          {
            id: 'company-list',
            title: { en: 'Company List', ar: 'قائمة الشركات', fr: 'Liste Entreprises' },
            path: '/contacts/companies'
          },
          {
            id: 'duplicates-list',
            title: { en: 'Duplicates Filter', ar: 'تصفية التكرارات', fr: 'Filtre Doublons' },
            path: '/contacts/duplicates'
          },
          {
            id: 'company-directory',
            title: { en: 'Company Directory', ar: 'دليل المؤسسات', fr: 'Annuaire Sociétés' },
            path: '/contacts/directory'
          }
        ]
      },
      {
        id: 'suppliers',
        title: {
          en: 'Suppliers & Partners',
          ar: 'الموردون والشركاء',
          fr: 'Fournisseurs & Partenaires'
        },
        icon: 'ShoppingCart',
        path: '/contacts/suppliers',
        requiredRole: 'ALL',
        description: {
          en: 'Vendor supplier directories and delivery partners',
          ar: 'دليل الموردين وشركاء التوصيل',
          fr: 'Annuaire des fournisseurs et partenaires'
        }
      },
      {
        id: 'timetracking',
        title: {
          en: 'Time Tracking',
          ar: 'تتبع الوقت والمهام',
          fr: 'Suivi du Temps'
        },
        icon: 'Clock',
        path: '/tools/time-tracking',
        requiredRole: 'ALL',
        description: {
          en: 'Log support hours and fulfillment tasks',
          ar: 'تسجيل ساعات العمل ومهام الشحن',
          fr: 'Suivre les heures de support et tâches'
        }
      },
      {
        id: 'marketing',
        title: {
          en: 'Marketing & Outreach',
          ar: 'التسويق والحملات',
          fr: 'Marketing & Campagnes'
        },
        icon: 'Megaphone',
        path: '/tools/marketing',
        requiredRole: 'ALL',
        description: {
          en: 'Promotions and customer newsletters',
          ar: 'حملات الترويج والنشرات البريدية',
          fr: 'Promotions et infolettres clients'
        }
      },
      {
        id: 'mail',
        title: {
          en: 'Internal Mailbox',
          ar: 'صندوق البريد الداخلي',
          fr: 'Boîte Mail Interne'
        },
        icon: 'Mail',
        path: '/tools/mail',
        requiredRole: 'ALL',
        description: {
          en: 'Internal communication inbox and mail sync',
          ar: 'صندوق الرسائل الداخلي ومزامنة الإيميلات الرسمية',
          fr: 'Messagerie interne et synchronisation'
        }
      },
      {
        id: 'accounting',
        title: {
          en: 'Accounting & Ledgers',
          ar: 'المحاسبة والقيود المالية',
          fr: 'Comptabilité & Grands Livres'
        },
        icon: 'Calculator',
        path: '/accounting',
        requiredRole: 'ALL',
        description: {
          en: 'General ledgers, balance sheets, and tax compliance',
          ar: 'دفاتر الأستاذ، الميزانيات، والتقارير المحاسبية الدقيقة',
          fr: 'Comptabilité générale, bilans et rapports'
        }
      }
    ]
  }
];

export const SIDEBAR_CONFIG: SidebarSection[] = [
  ...SUPER_ADMIN_CONFIG,
  ...VENDOR_CENTER_CONFIG,
  ...MARKETPLACE_CONFIG,
  ...ON_DEMAND_CONFIG,
  ...FUTURE_TOOLS_CONFIG
];

export const fetchSidebarConfigFromSupabase = async (role?: UserRole): Promise<SidebarSection[]> => {
  try {
    const { data: tableData, error: tableErr } = await supabase
      .from('sidebar_configs')
      .select('*')
      .order('display_order', { ascending: true });

    if (!tableErr && tableData && tableData.length > 0) {
      const parsedSections: SidebarSection[] = tableData.map((row: any) => ({
        id: row.id,
        sectionTitle: row.section_title || row.sectionTitle,
        requiredRole: row.required_role || row.requiredRole,
        display_order: row.display_order,
        items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items
      }));

      if (role && role !== 'ALL') {
        return parsedSections.filter(s => !s.requiredRole || s.requiredRole === role || s.requiredRole === 'ALL');
      }
      return parsedSections;
    }

    const { data: settingData, error: settingErr } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', 'sidebar_config')
      .maybeSingle();

    if (!settingErr && settingData) {
      const parsed = typeof settingData.value === 'string' ? JSON.parse(settingData.value) : settingData.value;
      const config = parsed?.sections || parsed;
      if (Array.isArray(config) && config.length > 0) {
        if (role && role !== 'ALL') {
          return config.filter((s: SidebarSection) => !s.requiredRole || s.requiredRole === role || s.requiredRole === 'ALL');
        }
        return config;
      }
    }
  } catch (err) {
    console.warn('[SidebarConfig] Falling back to static configuration:', err);
  }

  if (role === 'SUPER_ADMIN') return SUPER_ADMIN_CONFIG;
  if (role === 'VENDOR') return VENDOR_CENTER_CONFIG;
  if (role === 'BUYER') return MARKETPLACE_CONFIG;
  return SIDEBAR_CONFIG;
};

export const saveSidebarConfigToSupabase = async (
  sections: SidebarSection[]
): Promise<{ success: boolean; error?: string }> => {
  try {
    const payload = {
      key: 'sidebar_config',
      value: JSON.stringify({
        sections,
        total_sections: sections.length,
        updated_at: new Date().toISOString()
      }),
      is_public: true,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('system_settings')
      .upsert(payload, { onConflict: 'key' });

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    console.error('[SidebarConfig] Error saving sidebar configuration to Supabase:', err);
    return { success: false, error: err.message || 'Failed to save sidebar config' };
  }
};

export const DEFAULT_SIDEBAR_CONFIG_JSON = {
  super_admin: SUPER_ADMIN_CONFIG,
  vendor: VENDOR_CENTER_CONFIG,
  marketplace: MARKETPLACE_CONFIG,
  on_demand: ON_DEMAND_CONFIG,
  future_tools: FUTURE_TOOLS_CONFIG
};
