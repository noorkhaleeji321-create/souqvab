import { safeFetchJson } from '../utils/api.js';

// Local offline fallback when network/API rate-limit occurs
const getLocalFallback = (message: string): string => {
  const lower = (message || '').toLowerCase();

  // Rejection of legacy digital projects
  if (lower.includes('saas') || lower.includes('github') || lower.includes('shopify') || lower.includes('domain') || lower.includes('موقع') || lower.includes('سورس كود')) {
    return '📦 منصة SOUQVAB مخصصة حصرياً للتجارة الإلكترونية في المنتجات والسلع المادية الحقيقية (الجديدة والمستعملة: هواتف، إلكترونيات، أزياء، أثاث، سيارات...). لا نتعامل إطلاقاً في بيع المواقع أو المشاريع الرقمية.';
  }

  // Arabic / Darija queries
  if (lower.includes('خلاص') || lower.includes('دفع') || lower.includes('استلام') || lower.includes('نشري') || lower.includes('شراء') || lower.includes('pay') || lower.includes('cod') || lower.includes('cmi')) {
    return '💳 في SOUQVAB، يمكنك الشراء بكل أمان مع خدمة الدفع عند الاستلام (COD) نقداً عند باب منزلك، أو بالبطاقة البنكية المغربية (CMI) أو PayPal. طلبك محمي بمهلة 48 ساعة لفحص ومعاينة السلعة.';
  }

  if (lower.includes('توصيل') || lower.includes('شحن') || lower.includes('كازا') || lower.includes('رباط') || lower.includes('مدينة') || lower.includes('livraison') || lower.includes('delivery')) {
    return '🚚 التوصيل متاح لجميع مدن وقرى المملكة المغربية مع شركات إرساليات سريعة وتتبع مباشر حتى باب منزلك.';
  }

  if (lower.includes('ضمان') || lower.includes('حماية') || lower.includes('48') || lower.includes('protect') || lower.includes('garantie')) {
    return '🛡️ حماية المشتري في SOUQVAB: تستفيد من مهلة 48 ساعة كاملة بعد استلام الشحنة لتجربة وفحص المنتوج والتأكد من مطابقته قبل تحويل المستحقات للبائع.';
  }

  if (lower.includes('بيع') || lower.includes('نبيع') || lower.includes('متجر') || lower.includes('ستور') || lower.includes('sell') || lower.includes('vendre')) {
    return '🏪 يمكنك فتح متجر مجاني على SOUQVAB في دقائق! اختر "افتح متجري" في القائمة، ضع صور واضحة لمنتجاتك (جديدة أو مستعملة)، حدد مدينتك وثمن البيع بالدرهم، وابدأ البيع لكل المدن.';
  }

  return 'مرحباً بك في SOUQVAB! أكبر سوق مغربي شامل لشراء وبيع المنتجات والسلع المادية (الجديدة والمستعملة) مع الدفع عند الاستلام وضمان حماية المشتري.';
};

export const sendMessageToGemini = async (history: {role: string, text: string}[], newMessage: string): Promise<string> => {
  try {
    const res = await safeFetchJson<{ text?: string; error?: string }>('/api/gemini/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        history,
        message: newMessage
      })
    });

    if (res.ok && res.data?.text) {
      return res.data.text;
    }
    
    if (res.status === 429 || res.error?.includes('Too many requests') || res.data?.error?.includes('Too many requests')) {
      return getLocalFallback(newMessage) + '\n\n*(Note: High AI inquiry volume. Live advisor will resume momentarily.)*';
    }

    if (res.data?.text) {
      return res.data.text;
    }

    return getLocalFallback(newMessage);
  } catch (error: any) {
    return getLocalFallback(newMessage);
  }
};

