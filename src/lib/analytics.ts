// Safe, environment-configurable Ad Tracking & Funnel Analytics for SOUQVAB
// Supports Meta Pixel, TikTok Pixel, and Google Analytics 4 (GA4).
// Only injects tracking scripts when the corresponding env var ID is provided.

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
    _fbq?: any;
    ttq?: any;
    gtag?: (...args: any[]) => void;
    dataLayer?: any[];
  }
}

const getEnvVar = (key: string): string => {
  try {
    const env = (import.meta as any).env || {};
    return String(env[key] || '').trim();
  } catch {
    return '';
  }
};

const META_PIXEL_ID = getEnvVar('VITE_META_PIXEL_ID') || getEnvVar('NEXT_PUBLIC_META_PIXEL_ID');
const TIKTOK_PIXEL_ID = getEnvVar('VITE_TIKTOK_PIXEL_ID') || getEnvVar('NEXT_PUBLIC_TIKTOK_PIXEL_ID');
const GA4_ID = getEnvVar('VITE_GA4_ID') || getEnvVar('NEXT_PUBLIC_GA4_ID');

let analyticsInitialized = false;

export function initAnalytics(): void {
  if (typeof window === 'undefined' || analyticsInitialized) return;
  analyticsInitialized = true;

  // 1. Meta (Facebook / Instagram) Pixel
  if (META_PIXEL_ID && !window.fbq) {
    try {
      (function (f: any, b: Document, e: string, v: string, n?: any, t?: any, s?: any) {
        if (f.fbq) return;
        n = f.fbq = function () {
          n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
        };
        if (!f._fbq) f._fbq = n;
        n.push = n;
        n.loaded = true;
        n.version = '2.0';
        n.queue = [];
        t = b.createElement(e);
        t.async = true;
        t.src = v;
        s = b.getElementsByTagName(e)[0];
        s?.parentNode?.insertBefore(t, s);
      })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq?.('init', META_PIXEL_ID);
      window.fbq?.('track', 'PageView');
    } catch {}
  }

  // 2. TikTok Pixel
  if (TIKTOK_PIXEL_ID && !window.ttq) {
    try {
      (function (w: any, d: Document, t: string) {
        w.TiktokAnalyticsObject = t;
        const ttq = (w[t] = w[t] || []);
        ttq.methods = [
          'page',
          'track',
          'identify',
          'instances',
          'debug',
          'on',
          'off',
          'once',
          'ready',
          'alias',
          'group',
          'enableCookie',
          'disableCookie',
          'holdConsent',
          'revokeConsent',
          'grantConsent'
        ];
        ttq.setAndDefer = function (obj: any, method: string) {
          obj[method] = function () {
            obj.push([method].concat(Array.prototype.slice.call(arguments, 0)));
          };
        };
        for (let i = 0; i < ttq.methods.length; i++) {
          ttq.setAndDefer(ttq, ttq.methods[i]);
        }
        ttq.instance = function (id: string) {
          const inst = ttq._i[id] || [];
          for (let n = 0; n < ttq.methods.length; n++) {
            ttq.setAndDefer(inst, ttq.methods[n]);
          }
          return inst;
        };
        ttq.load = function (id: string, opts?: any) {
          const url = 'https://analytics.tiktok.com/i18n/pixel/events.js';
          ttq._i = ttq._i || {};
          ttq._i[id] = [];
          ttq._i[id]._u = url;
          ttq._t = ttq._t || {};
          ttq._t[id] = +new Date();
          ttq._o = ttq._o || {};
          ttq._o[id] = opts || {};
          const script = d.createElement('script');
          script.type = 'text/javascript';
          script.async = true;
          script.src = `${url}?sdkid=${encodeURIComponent(id)}&lib=${t}`;
          const first = d.getElementsByTagName('script')[0];
          first?.parentNode?.insertBefore(script, first);
        };
        ttq.load(TIKTOK_PIXEL_ID);
        ttq.page();
      })(window, document, 'ttq');
    } catch {}
  }

  // 3. Google Analytics 4 (GA4)
  if (GA4_ID && !window.gtag) {
    try {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () {
        window.dataLayer?.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', GA4_ID, { send_page_view: true });

      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA4_ID)}`;
      document.head.appendChild(script);
    } catch {}
  }
}

export function trackPageView(path?: string, title?: string): void {
  if (typeof window === 'undefined') return;
  const pagePath = path || window.location.pathname + window.location.search;
  const pageTitle = title || document.title;

  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'PageView');
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.page) {
      window.ttq.page();
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'page_view', {
        page_path: pagePath,
        page_title: pageTitle
      });
    }
  } catch {}
}

export function trackViewContent(listing: {
  id: string;
  title: string;
  askingPrice?: number;
  price?: number;
  category?: string;
}): void {
  if (typeof window === 'undefined' || !listing?.id) return;
  const value = Number(listing.askingPrice ?? listing.price ?? 0);

  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'ViewContent', {
        content_name: listing.title,
        content_ids: [String(listing.id)],
        content_category: listing.category || 'Marketplace',
        content_type: 'product',
        value,
        currency: 'MAD'
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('ViewContent', {
        content_id: String(listing.id),
        content_name: listing.title,
        content_type: 'product',
        value,
        currency: 'MAD'
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'view_item', {
        currency: 'MAD',
        value,
        items: [
          {
            item_id: String(listing.id),
            item_name: listing.title,
            item_category: listing.category || 'Marketplace',
            price: value
          }
        ]
      });
    }
  } catch {}
}

export function trackSearch(params: { search_string?: string; city?: string; category?: string }): void {
  if (typeof window === 'undefined') return;
  const searchString = [params.search_string, params.category !== 'All' ? params.category : '', params.city !== 'All' ? params.city : '']
    .filter(Boolean)
    .join(' | ');
  if (!searchString) return;

  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'Search', {
        search_string: searchString,
        content_category: params.category || 'All'
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('Search', {
        query: searchString
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'search', {
        search_term: searchString
      });
    }
  } catch {}
}

export function trackCompleteRegistration(method: string = 'email'): void {
  if (typeof window === 'undefined') return;
  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'CompleteRegistration', {
        content_name: 'SOUQVAB Account',
        status: true,
        method
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('CompleteRegistration', {
        content_name: 'SOUQVAB Account'
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'sign_up', { method });
    }
  } catch {}
}

export function trackLead(source: string = 'open_store_cta'): void {
  if (typeof window === 'undefined') return;
  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'Lead', {
        content_name: source,
        content_category: 'Seller Acquisition'
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('SubmitForm', {
        content_name: source
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'generate_lead', {
        event_category: 'Seller',
        event_label: source
      });
    }
  } catch {}
}

export function trackPublishListing(listing: { id?: string; title?: string; askingPrice?: number; category?: string }): void {
  if (typeof window === 'undefined') return;
  const value = Number(listing?.askingPrice || 0);
  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'Lead', {
        content_name: listing?.title || 'Published Product',
        content_category: listing?.category || 'Seller Listing',
        value,
        currency: 'MAD'
      });
      window.fbq('trackCustom', 'PublishListing', {
        content_id: listing?.id,
        content_name: listing?.title,
        value,
        currency: 'MAD'
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('SubmitForm', {
        content_id: listing?.id || 'listing',
        content_name: listing?.title || 'Published Product',
        value,
        currency: 'MAD'
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'publish_listing', {
        item_id: listing?.id,
        item_name: listing?.title,
        value,
        currency: 'MAD'
      });
    }
  } catch {}
}

export function trackInitiateCheckout(listing: { id: string; title: string; askingPrice?: number; price?: number }, totalValue?: number): void {
  if (typeof window === 'undefined' || !listing?.id) return;
  const value = Number(totalValue ?? listing.askingPrice ?? listing.price ?? 0);
  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'InitiateCheckout', {
        content_ids: [String(listing.id)],
        content_name: listing.title,
        content_type: 'product',
        num_items: 1,
        value,
        currency: 'MAD'
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('InitiateCheckout', {
        content_id: String(listing.id),
        content_name: listing.title,
        value,
        currency: 'MAD'
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'begin_checkout', {
        currency: 'MAD',
        value,
        items: [{ item_id: String(listing.id), item_name: listing.title, price: value }]
      });
    }
  } catch {}
}

export function trackPurchase(order: {
  id: string;
  projectId?: string;
  projectTitle?: string;
  askingPrice?: number;
  shippingFee?: number;
  quantity?: number;
  paymentGateway?: string;
}): void {
  if (typeof window === 'undefined' || !order?.id) return;
  const qty = Math.max(1, Number(order.quantity || 1));
  const value = Number(order.askingPrice || 0) * qty + Number(order.shippingFee || 0);

  try {
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'Purchase', {
        content_ids: [String(order.projectId || order.id)],
        content_name: order.projectTitle || 'SOUQVAB Order',
        content_type: 'product',
        num_items: qty,
        value,
        currency: 'MAD',
        order_id: order.id
      });
    }
    if (TIKTOK_PIXEL_ID && window.ttq?.track) {
      window.ttq.track('CompletePayment', {
        content_id: String(order.projectId || order.id),
        content_name: order.projectTitle || 'SOUQVAB Order',
        quantity: qty,
        value,
        currency: 'MAD'
      });
    }
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'purchase', {
        transaction_id: order.id,
        value,
        currency: 'MAD',
        payment_type: order.paymentGateway || 'cod',
        items: [
          {
            item_id: String(order.projectId || order.id),
            item_name: order.projectTitle || 'SOUQVAB Order',
            quantity: qty,
            price: Number(order.askingPrice || 0)
          }
        ]
      });
    }
  } catch {}
}
