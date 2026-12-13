import React, { useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Clock,
  Lock,
  FileText,
  Mail,
  MessageSquare,
  CheckCircle2,
  Store,
  Truck,
  Scale,
  Send,
  Sparkles,
  MapPin
} from 'lucide-react';
import { PremiumLogo } from './PremiumLogo.js';
import { useTranslation } from '../src/context/I18nContext.js';
import { safeFetchJson } from '../utils/api.js';

export type TrustPageType = 'about' | 'buyer-protection' | 'privacy-policy' | 'terms' | 'contact';

interface TrustCompliancePageProps {
  page: TrustPageType;
  onNavigatePage: (page: TrustPageType) => void;
  onBackToMarketplace: () => void;
  onOpenSellerFlow?: () => void;
  isPublicShell?: boolean;
  onOpenAuth?: (isSignUp: boolean) => void;
}

const TRUST_NAV_ITEMS: { id: TrustPageType; path: string; labelAr: string; labelEn: string; labelFr: string }[] = [
  { id: 'about', path: '/about', labelAr: 'من نحن', labelEn: 'About Us', labelFr: 'À propos' },
  {
    id: 'buyer-protection',
    path: '/buyer-protection',
    labelAr: 'ضمان المعاينة 48 ساعة',
    labelEn: '48h Buyer Protection',
    labelFr: 'Protection 48h'
  },
  { id: 'privacy-policy', path: '/privacy-policy', labelAr: 'سياسة الخصوصية', labelEn: 'Privacy Policy', labelFr: 'Confidentialité' },
  { id: 'terms', path: '/terms', labelAr: 'شروط الاستخدام', labelEn: 'Terms of Service', labelFr: 'Conditions' },
  { id: 'contact', path: '/contact', labelAr: 'تواصل معنا', labelEn: 'Contact Us', labelFr: 'Contact' }
];

export const TrustCompliancePage: React.FC<TrustCompliancePageProps> = ({
  page,
  onNavigatePage,
  onBackToMarketplace,
  onOpenSellerFlow,
  isPublicShell = false,
  onOpenAuth
}) => {
  const { language, dir, isRTL } = useTranslation();

  // Contact form state
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ ok: boolean; text: string } | null>(null);

  const pickLabel = (item: { labelAr: string; labelEn: string; labelFr: string }) => {
    if (language === 'fr') return item.labelFr;
    if (language === 'en') return item.labelEn;
    return item.labelAr;
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || !senderEmail.trim() || !subject.trim() || !message.trim()) return;

    setSubmitting(true);
    setSubmitResult(null);
    try {
      const { ok, data, error } = await safeFetchJson('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim(),
          senderRole: 'VISITOR',
          subject: subject.trim(),
          category: 'general',
          priority: 'medium',
          message: message.trim()
        })
      });

      if (!ok || !data?.success) {
        throw new Error(error || data?.error || 'تعذر إرسال الرسالة، يرجى المحاولة مجدداً.');
      }

      if (data.ticketToken) {
        try {
          const existing = JSON.parse(localStorage.getItem('souqvab_guest_ticket_tokens') || '[]');
          localStorage.setItem('souqvab_guest_ticket_tokens', JSON.stringify([data.ticketToken, ...existing].slice(0, 20)));
        } catch {}
      }

      setSubmitResult({
        ok: true,
        text: `تم استلام رسالتك بنجاح (رقم التذكرة: ${data.ticket?.id || 'SUP'}). سيتواصل معك فريق دعم SOUQVAB قريباً عبر البريد الإلكتروني.`
      });
      setSubject('');
      setMessage('');
    } catch (err: any) {
      setSubmitResult({
        ok: false,
        text: err?.message || 'حدث خطأ أثناء إرسال الرسالة.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2EB] text-[#2C2A26] pb-16" dir={dir}>
      {isPublicShell && (
        <header className="w-full px-4 sm:px-8 py-3 border-b border-[#E2DDD3] bg-[#F5F2EB]/95 backdrop-blur-md sticky top-0 z-40">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBackToMarketplace();
              }}
              className="flex items-center gap-2.5 text-[#2C2A26]"
            >
              <PremiumLogo className="w-8 h-8 shrink-0" />
              <span className="font-serif font-bold text-lg tracking-tight">
                SOUQ<span className="text-[#D97706]">VAB</span>
              </span>
            </a>

            <div className="flex items-center gap-2">
              {onOpenSellerFlow && (
                <button
                  type="button"
                  onClick={onOpenSellerFlow}
                  className="px-3.5 py-2 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-bold hover:bg-[#423E38] transition-colors cursor-pointer whitespace-nowrap"
                >
                  افتح متجرك مجاناً
                </button>
              )}
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => onOpenAuth(false)}
                  className="px-3.5 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] hover:border-[#2C2A26] transition-colors cursor-pointer whitespace-nowrap"
                >
                  تسجيل الدخول
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Top Back & Sub-navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2DDD3]">
          <button
            type="button"
            onClick={onBackToMarketplace}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#E2DDD3] hover:border-[#2C2A26] rounded-xl text-xs font-bold text-[#2C2A26] transition-colors cursor-pointer"
          >
            <ArrowLeft className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
            <span>العودة إلى سوق SOUQVAB</span>
          </button>

          <nav aria-label="روابط الثقة والسياسات" className="flex flex-wrap items-center gap-1.5">
            {TRUST_NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(item.id);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  page === item.id
                    ? 'bg-[#2C2A26] text-[#F5F2EB]'
                    : 'bg-white border border-[#E2DDD3] text-[#5D5A53] hover:text-[#2C2A26] hover:border-[#2C2A26]'
                }`}
              >
                {pickLabel(item)}
              </a>
            ))}
          </nav>
        </div>

        {/* PAGE 1: ABOUT (/about) */}
        {page === 'about' && (
          <article className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-10 space-y-6 shadow-sm" dir="rtl">
            <div className="space-y-2 border-b border-[#E2DDD3] pb-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-xs font-bold">
                <Store className="w-3.5 h-3.5 text-amber-700" />
                <span>منصة مغربية 100% للتجارة الآمنة</span>
              </span>
              <h1 className="font-serif font-bold text-2xl sm:text-4xl text-[#2C2A26]">
                من نحن — SOUQVAB (سوقڤاب)
              </h1>
              <p className="text-sm text-[#5D5A53] leading-relaxed">
                سوقڤاب (SOUQVAB) هي منصة مغربية حديثة لبيع وشراء المنتجات الجديدة والمستعملة في جميع المدن المغربية، صُممت خصيصاً لتمكين التجار الصغار وأصحاب المشاريع والأفراد من امتلاك متجر إلكتروني احترافي ومجاني خلال ثوانٍ، وتوفير تجربة شراء آمنة للمتسوقين عبر الدفع عند الاستلام وضمان معاينة 48 ساعة.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">نشر مجاني بدون اشتراك شهري</h2>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  افتح متجرك مجاناً 100% وانشر منتجاتك بدون أي رسوم مسبقة وبدون إجبارية الواتساب. لا تدفع أي عمولة إلا بعد إتمام البيع بنجاح.
                </p>
              </div>
              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2">
                <Truck className="w-6 h-6 text-amber-700" />
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">توصيل لكل المدن المغربية</h2>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  من الدار البيضاء والرباط إلى طنجة ومراكش وفاس وأكادير ووجدة — تتبع طلباتك بسهولة مع خيار الدفع عند الاستلام (COD) أو الدفع الإلكتروني المحمي.
                </p>
              </div>
              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2">
                <ShieldCheck className="w-6 h-6 text-blue-700" />
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">ضمان معاينة 48 ساعة</h2>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  نحمي المشتري والبائع بنظام توثيق الطلبات وفحص المنتج لمدة 48 ساعة بعد التوصل، مع مركز تحكيم وحل نزاعات شفاف وعادل.
                </p>
              </div>
            </div>

            {onOpenSellerFlow && (
              <div className="p-6 bg-[#2C2A26] text-[#F5F2EB] rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-serif font-bold text-lg text-white">هل لديك منتجات جديدة أو مستعملة للبيع؟</h3>
                  <p className="text-xs text-[#D6D1C7]">ابدأ الآن بإنشاء متجرك المجاني على سوقڤاب واستقبل الطلبات من كل أنحاء المغرب.</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenSellerFlow}
                  className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-[#2C2A26] rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  افتح متجرك مجاناً
                </button>
              </div>
            )}
          </article>
        )}

        {/* PAGE 2: BUYER PROTECTION (/buyer-protection) */}
        {page === 'buyer-protection' && (
          <article className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-10 space-y-6 shadow-sm" dir="rtl">
            <div className="space-y-2 border-b border-[#E2DDD3] pb-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs font-bold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>حماية متكاملة للمشتري والبائع</span>
              </span>
              <h1 className="font-serif font-bold text-2xl sm:text-4xl text-[#2C2A26]">
                ضمان المعاينة 48 ساعة وحماية المشتري والبائع
              </h1>
              <p className="text-sm text-[#5D5A53] leading-relaxed">
                في SOUQVAB، ثقتك هي الأساس. صممنا منظومة حماية واضحة تجعل الشراء والبيع عن بُعد في المغرب آمناً للطرفين.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-sm text-[#2C2A26]">
                  <Clock className="w-5 h-5 text-emerald-700" />
                  <span>1. مهلة معاينة 48 ساعة بعد الاستلام</span>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  بمجرد استلامك للطلب وتأكيد التوصيل، يمنحك سوقڤاب نافذة معاينة مدتها 48 ساعة للتأكد من مطابقة المنتج للمواصفات والصور المعلنة، وجودته وسلامته قبل إغلاق المعاملة نهائياً.
                </p>
              </div>

              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-sm text-[#2C2A26]">
                  <Truck className="w-5 h-5 text-amber-700" />
                  <span>2. الدفع عند الاستلام (COD) أو الدفع المحمي</span>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  يمكنك اختيار الدفع نقداً عند استلام الطرد في مدينتك، أو الدفع بالبطاقة البنكية المغربية CMI / PayPal عبر بوابة مؤمّنة مع تتبع كامل لكل مرحلة من مراحل الشحن.
                </p>
              </div>

              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-sm text-[#2C2A26]">
                  <Scale className="w-5 h-5 text-blue-700" />
                  <span>3. نظام النزاعات والتحكيم العادل</span>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  إذا وصل المنتج مختلفاً عن الوصف أو به عيب غير معلن، يمكن للمشتري فتح نزاع رسمي داخل مركز التتبع خلال 48 ساعة وإرفاق الصور والأدلة ليراجعها فريق الإدارة فوراً ويضمن حق المشتري أو البائع بعدل.
                </p>
              </div>

              <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-sm text-[#2C2A26]">
                  <Store className="w-5 h-5 text-purple-700" />
                  <span>4. حماية حقوق البائع الجاد</span>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  تتم مراجعة كل طلب وتوثيق بيانات الشحن والعنوان والهاتف لحماية البائعين من الطلبات الوهمية وضمان جدية المشترين، مع سجل كامل لكل عملية بيع وتوصيل.
                </p>
              </div>
            </div>
          </article>
        )}

        {/* PAGE 3: PRIVACY POLICY (/privacy-policy) */}
        {page === 'privacy-policy' && (
          <article className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-10 space-y-5 shadow-sm" dir="rtl">
            <div className="space-y-2 border-b border-[#E2DDD3] pb-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-50 border border-purple-200 text-purple-900 rounded-lg text-xs font-bold">
                <Lock className="w-3.5 h-3.5 text-purple-700" />
                <span>الشفافية وحماية المعطيات الشخصية</span>
              </span>
              <h1 className="font-serif font-bold text-2xl sm:text-4xl text-[#2C2A26]">
                سياسة الخصوصية — SOUQVAB (سوقڤاب)
              </h1>
              <p className="text-xs text-[#8C8275]">آخر تحديث: {new Date().getFullYear()} • مطابقة لمتطلبات منصات الإعلان وحماية الخصوصية</p>
            </div>

            <div className="space-y-4 text-xs sm:text-sm text-[#5D5A53] leading-relaxed">
              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">1. المعلومات التي نجمعها</h2>
                <p>
                  عند استخدامك لمنصة SOUQVAB أو إنشاء حساب بائع/مشتري أو إتمام طلب شراء، نجمع فقط البيانات الضرورية لتشغيل الخدمة وتنفيذ الطلبات، مثل الاسم، البريد الإلكتروني، رقم الهاتف، المدينة، وعنوان التوصيل، بالإضافة إلى معلومات المتجر والمنتجات التي تنشرها كبائع.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">2. كيفية استخدام البيانات وأمانها</h2>
                <p>
                  تُحفظ بيانات الحسابات والمنتجات والطلبات بشكل آمن ومشفّر عبر قواعد بيانات مؤمنة (Supabase Auth & RLS). لا نقوم ببيع أو تأجير بياناتك الشخصية لأي طرف ثالث. تُستخدم بيانات التوصيل فقط لتسهيل شحن طلبك والتواصل معك بشأن حالة المعاملة.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">3. ملفات تعريف الارتباط (Cookies) وبيكسلات الإعلان والتحليلات</h2>
                <p>
                  قد تستخدم المنصة ملفات تعريف الارتباط الأساسية لحفظ تفضيلات اللغة والمدينة وجلسة الدخول، كما قد تستخدم أدوات قياس وتحليلات إعلانية مثل <strong>Meta Pixel (Facebook/Instagram)</strong> و<strong>TikTok Pixel</strong> و<strong>Google Analytics 4 (GA4)</strong> لقياس فعالية الحملات الإعلانية وتحسين تجربة التصفح وعرض المنتجات المناسبة لاهتماماتك. يمكنك ضبط إعدادات المتصفح لرفض أو مسح ملفات الارتباط في أي وقت.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">4. حقوقك وتعديل أو حذف بياناتك</h2>
                <p>
                  يحق لك في أي وقت طلب الاطلاع على بياناتك أو تعديلها من إعدادات حسابك أو طلب حذف حسابك ومنتجاتك عبر التواصل معنا من صفحة <a href="/contact" onClick={(e) => { e.preventDefault(); onNavigatePage('contact'); }} className="underline font-bold text-[#2C2A26]">تواصل معنا</a>.
                </p>
              </section>
            </div>
          </article>
        )}

        {/* PAGE 4: TERMS OF SERVICE (/terms) */}
        {page === 'terms' && (
          <article className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-10 space-y-5 shadow-sm" dir="rtl">
            <div className="space-y-2 border-b border-[#E2DDD3] pb-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-xs font-bold">
                <FileText className="w-3.5 h-3.5 text-amber-700" />
                <span>قواعد البيع والشراء على سوقڤاب</span>
              </span>
              <h1 className="font-serif font-bold text-2xl sm:text-4xl text-[#2C2A26]">
                شروط الاستخدام — SOUQVAB (سوقڤاب)
              </h1>
            </div>

            <div className="space-y-4 text-xs sm:text-sm text-[#5D5A53] leading-relaxed">
              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">1. فتح المتجر ونشر المنتجات</h2>
                <p>
                  التسجيل وفتح المتجر ونشر المنتجات على SOUQVAB مجاني 100% دون أي التزام بوجود رقم واتساب إلزامي. تخضع جميع الإعلانات لمراجعة الجودة قبل النشر لضمان صدق الصور والأسعار ومطابقة المنتجات للقوانين المغربية.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">2. العمولة والرسوم</h2>
                <p>
                  لا تُفرض أي رسوم شهرية أو رسوم نشر على البائعين. تُحتسب عمولة المنصة الرمزية المعلنة في لوحة البائع <strong>فقط عند إتمام عملية البيع وتأكيد الطلب بنجاح</strong>.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">3. التزامات البائع والمشتري</h2>
                <p>
                  يلتزم البائع بوصف حالة المنتج بدقة (جديد، شبه جديد، أو مستعمل) وتوضيح أي عيوب وشحن الطلب في الآجال المحددة. ويلتزم المشتري بتقديم معلومات توصيل صحيحة واستلام الطلب المؤكد عند الوصول أو استخدام حقه في المعاينة خلال 48 ساعة عند وجود مخالفة.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="font-serif font-bold text-base text-[#2C2A26]">4. السلع الممنوعة</h2>
                <p>
                  يُمنع منعاً باتاً عرض أي منتجات مقلدة أو غير قانونية أو محظورة بموجب التشريع المغربي، ويحق لإدارة SOUQVAB حذف أي إعلان مخالف أو تعليق الحسابات غير الملتزمة فوراً.
                </p>
              </section>
            </div>
          </article>
        )}

        {/* PAGE 5: CONTACT US (/contact) */}
        {page === 'contact' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" dir="rtl">
            <div className="lg:col-span-5 bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm">
              <div className="space-y-2 border-b border-[#E2DDD3] pb-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-xs font-bold">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-700" />
                  <span>خدمة العملاء والدعم الفني</span>
                </span>
                <h1 className="font-serif font-bold text-2xl sm:text-3xl text-[#2C2A26]">
                  تواصل معنا — SOUQVAB
                </h1>
                <p className="text-xs text-[#5D5A53] leading-relaxed">
                  فريق دعم سوقڤاب جاهز لمساعدتك في كل استفساراتك حول فتح متجرك، تتبع الطلبات، الدفع عند الاستلام، أو حماية المشتري.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-4 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl flex items-start gap-3">
                  <Mail className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#2C2A26]">البريد الرسمي للدعم</div>
                    <div className="text-[#5D5A53] mt-0.5">support@souqvab.com</div>
                  </div>
                </div>

                <div className="p-4 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#2C2A26]">نطاق التغطية</div>
                    <div className="text-[#5D5A53] mt-0.5">جميع المدن المغربية — الدار البيضاء، الرباط، طنجة، مراكش، فاس، أكادير والمزيد</div>
                  </div>
                </div>

                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl flex items-start gap-3">
                  <Sparkles className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#2C2A26]">مساعد SOUQVAB الذكي 24/7</div>
                    <div className="text-[#5D5A53] mt-0.5 leading-relaxed">
                      يمكنك أيضاً التحدث مباشرة مع المساعد الذكي أسفل الشاشة للحصول على إجابات فورية حول التوصيل، فتح المتجر، أو التحدث مع الإدارة.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-8 shadow-sm">
              <h2 className="font-serif font-bold text-xl text-[#2C2A26] mb-4">أرسل رسالة مباشرة لفريق الإدارة</h2>

              {submitResult && (
                <div
                  className={`mb-4 p-4 rounded-2xl text-xs font-semibold border ${
                    submitResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {submitResult.text}
                </div>
              )}

              <form onSubmit={handleContactSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-bold text-[#2C2A26] block">الاسم الكامل *</label>
                    <input
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="مثال: يوسف العمراني"
                      className="w-full px-3.5 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#2C2A26] block">البريد الإلكتروني *</label>
                    <input
                      type="email"
                      required
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-[#2C2A26] block">موضوع الرسالة *</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="استفسار حول متجر / طلب / دعم فني"
                    className="w-full px-3.5 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-[#2C2A26] block">تفاصيل رسالتك *</label>
                  <textarea
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="اكتب استفسارك أو رقم طلبك هنا..."
                    className="w-full px-3.5 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 bg-[#2C2A26] hover:bg-[#423E38] text-[#F5F2EB] rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4 text-amber-300" />
                  <span>{submitting ? 'جاري الإرسال...' : 'إرسال الرسالة الآن'}</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrustCompliancePage;
