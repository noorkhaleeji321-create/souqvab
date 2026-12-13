import React, { useEffect } from 'react';

interface SeoHeadProps {
  title?: string;
  description?: string;
  canonicalPath?: string;
  ogImage?: string;
  ogType?: 'website' | 'product' | 'article';
  jsonLd?: Record<string, any> | null;
  noindex?: boolean;
}

const DEFAULT_TITLE =
  'SOUQVAB (سوقڤاب) — بيع وشراء الجديد والمستعمل في المغرب | افتح متجرك مجاناً';
const DEFAULT_DESC =
  'منصة سوقڤاب المغربية الشاملة لبيع وشراء المنتجات الجديدة والمستعملة في جميع المدن (Neuf & Occasion Maroc). افتح متجرك مجاناً 100%، ادفع عمولة رمزية فقط عند البيع، مع الدفع عند الاستلام (COD) وضمان معاينة 48 ساعة.';

function getBaseOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    if (!window.location.origin.includes('localhost')) {
      return window.location.origin;
    }
  }
  return 'https://souqvab.vercel.app';
}

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export const SeoHead: React.FC<SeoHeadProps> = ({
  title = DEFAULT_TITLE,
  description = DEFAULT_DESC,
  canonicalPath = '/',
  ogImage,
  ogType = 'website',
  jsonLd = null,
  noindex = false
}) => {
  useEffect(() => {
    const baseOrigin = getBaseOrigin();
    const cleanPath = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
    const canonicalUrl = `${baseOrigin}${cleanPath}`;
    const resolvedImage =
      ogImage &&
      !ogImage.startsWith('data:') &&
      !ogImage.includes('unsplash.com')
        ? ogImage.startsWith('http')
          ? ogImage
          : `${baseOrigin}${ogImage.startsWith('/') ? ogImage : `/${ogImage}`}`
        : `${baseOrigin}/og-image.png`;

    document.title = title;
    upsertCanonical(canonicalUrl);
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');

    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:image', resolvedImage);
    upsertMeta('property', 'og:locale', 'ar_MA');

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', resolvedImage);

    const scriptId = 'souqvab-dynamic-jsonld';
    let jsonLdScript = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (jsonLd) {
      if (!jsonLdScript) {
        jsonLdScript = document.createElement('script');
        jsonLdScript.id = scriptId;
        jsonLdScript.type = 'application/ld+json';
        document.head.appendChild(jsonLdScript);
      }
      jsonLdScript.textContent = JSON.stringify(jsonLd);
    } else if (jsonLdScript) {
      jsonLdScript.remove();
    }
  }, [title, description, canonicalPath, ogImage, ogType, jsonLd, noindex]);

  return null;
};

export default SeoHead;
