import { Router, Request, Response } from 'express';
import { serverSupabase, checkSupabaseAvailability } from '../config.js';
import { serverProjectsStore } from '../store.js';
import { MOCK_LISTINGS, CATEGORIES_LIST } from '../../data/mockListings.js';
import { toSupabaseUUID } from './listingRoutes.js';

const router = Router();

function getSiteUrl(req: Request): string {
  const configured =
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VITE_SITE_URL ||
    '';

  if (configured && configured.trim() && !configured.includes('localhost')) {
    return configured.trim().replace(/\/+$/, '');
  }

  const forwardedHost = (req.headers['x-forwarded-host'] as string) || req.get('host') || '';
  if (forwardedHost && !forwardedHost.includes('localhost') && !forwardedHost.startsWith('127.0.0.1')) {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
  }

  return 'https://souqvab.vercel.app';
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAbsoluteImage(imageUrl: string | undefined, siteUrl: string): string {
  const fallback = `${siteUrl}/og-image.png`;
  if (!imageUrl || typeof imageUrl !== 'string') return fallback;
  const trimmed = imageUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.includes('unsplash.com')) return fallback;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/')) return `${siteUrl}${trimmed}`;
  return fallback;
}

interface PublicSeoItem {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  condition: string;
  city: string;
  storeName: string;
  imageUrl: string;
  status: string;
  updatedAt: string;
}

async function fetchPublicApprovedProducts(): Promise<PublicSeoItem[]> {
  const map = new Map<string, PublicSeoItem>();

  // 1. Seed / fallback catalog items
  for (const item of MOCK_LISTINGS) {
    if (!item?.id) continue;
    map.set(String(item.id), {
      id: String(item.id),
      title: item.title,
      description: item.description || item.tagline || '',
      price: Number(item.askingPrice || item.price || 0),
      currency: item.currency || 'MAD',
      category: item.category || 'Electronics',
      condition: item.condition || 'New',
      city: item.city || 'Casablanca',
      storeName: item.storeName || item.seller?.name || 'SOUQVAB',
      imageUrl: item.imageUrl || '/souqvab-default-product.jpg',
      status: String(item.status || 'approved').toLowerCase(),
      updatedAt: item.createdAt || new Date().toISOString()
    });
  }

  // 2. Server memory store approved items
  for (const item of serverProjectsStore) {
    if (!item?.id) continue;
    const st = String(item.sellerStatus || (item as any).status || '').toLowerCase();
    if (st !== 'approved' && st !== 'sold') continue;
    map.set(String(item.id), {
      id: String(item.id),
      title: item.title,
      description: item.description || item.tagline || '',
      price: Number(item.askingPrice || 0),
      currency: item.currency || 'MAD',
      category: item.category || 'Electronics',
      condition: item.condition || 'New',
      city: item.city || 'Casablanca',
      storeName: item.storeName || item.seller?.name || 'SOUQVAB',
      imageUrl: item.imageUrl || '/souqvab-default-product.jpg',
      status: st,
      updatedAt: item.lastModifiedAt || item.createdAt || new Date().toISOString()
    });
  }

  // 3. Live Supabase approved listings
  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const { data, error } = await serverSupabase
        .from('listings')
        .select('id, title, tagline, description, category, price, asking_price, currency, image_url, status, created_at, data')
        .in('status', ['approved', 'sold'])
        .order('created_at', { ascending: false })
        .limit(500);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (!row?.id) continue;
          map.set(String(row.id), {
            id: String(row.id),
            title: row.title || 'SOUQVAB Product',
            description: row.description || row.tagline || '',
            price: Number(row.asking_price ?? row.price ?? 0),
            currency: row.currency || 'MAD',
            category: row.category || 'Electronics',
            condition: row.data?.condition || 'New',
            city: row.data?.city || 'Casablanca',
            storeName: row.data?.storeName || row.data?.seller_name || 'SOUQVAB',
            imageUrl: row.image_url || '/souqvab-default-product.jpg',
            status: String(row.status || 'approved').toLowerCase(),
            updatedAt: row.data?.lastModifiedAt || row.created_at || new Date().toISOString()
          });
        }
      }
    } catch {}
  }

  return Array.from(map.values());
}

async function fetchSinglePublicProduct(rawId: string): Promise<PublicSeoItem | null> {
  const cleanId = decodeURIComponent(String(rawId || '').trim());
  if (!cleanId) return null;
  const uuid = toSupabaseUUID(cleanId);

  const mockMatch = MOCK_LISTINGS.find((m) => m.id === cleanId || toSupabaseUUID(m.id) === uuid);
  if (mockMatch) {
    return {
      id: mockMatch.id,
      title: mockMatch.title,
      description: mockMatch.description || mockMatch.tagline || '',
      price: Number(mockMatch.askingPrice || mockMatch.price || 0),
      currency: mockMatch.currency || 'MAD',
      category: mockMatch.category || 'Electronics',
      condition: mockMatch.condition || 'New',
      city: mockMatch.city || 'Casablanca',
      storeName: mockMatch.storeName || mockMatch.seller?.name || 'SOUQVAB',
      imageUrl: mockMatch.imageUrl || '/souqvab-default-product.jpg',
      status: 'approved',
      updatedAt: mockMatch.createdAt || new Date().toISOString()
    };
  }

  const memMatch = serverProjectsStore.find((p) => p.id === cleanId || toSupabaseUUID(String(p.id)) === uuid);
  if (memMatch) {
    const st = String(memMatch.sellerStatus || (memMatch as any).status || '').toLowerCase();
    if (st === 'approved' || st === 'sold') {
      return {
        id: memMatch.id,
        title: memMatch.title,
        description: memMatch.description || memMatch.tagline || '',
        price: Number(memMatch.askingPrice || 0),
        currency: memMatch.currency || 'MAD',
        category: memMatch.category || 'Electronics',
        condition: memMatch.condition || 'New',
        city: memMatch.city || 'Casablanca',
        storeName: memMatch.storeName || memMatch.seller?.name || 'SOUQVAB',
        imageUrl: memMatch.imageUrl || '/souqvab-default-product.jpg',
        status: st,
        updatedAt: memMatch.lastModifiedAt || memMatch.createdAt || new Date().toISOString()
      };
    }
  }

  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const { data } = await serverSupabase
        .from('listings')
        .select('id, title, tagline, description, category, price, asking_price, currency, image_url, status, created_at, data')
        .eq('id', uuid)
        .in('status', ['approved', 'sold'])
        .maybeSingle();

      if (data) {
        return {
          id: String(data.id),
          title: data.title || 'SOUQVAB Product',
          description: data.description || data.tagline || '',
          price: Number(data.asking_price ?? data.price ?? 0),
          currency: data.currency || 'MAD',
          category: data.category || 'Electronics',
          condition: data.data?.condition || 'New',
          city: data.data?.city || 'Casablanca',
          storeName: data.data?.storeName || data.data?.seller_name || 'SOUQVAB',
          imageUrl: data.image_url || '/souqvab-default-product.jpg',
          status: String(data.status || 'approved').toLowerCase(),
          updatedAt: data.data?.lastModifiedAt || data.created_at || new Date().toISOString()
        };
      }
    } catch {}
  }

  return null;
}

// =========================================================================
// 1. DYNAMIC XML SITEMAP (/api/sitemap.xml & /sitemap.xml)
// =========================================================================
router.get(['/api/sitemap.xml', '/sitemap.xml'], async (req: Request, res: Response) => {
  try {
    const siteUrl = getSiteUrl(req);
    const today = new Date().toISOString().split('T')[0];
    const products = await fetchPublicApprovedProducts();

    const staticPages = [
      { loc: '/', priority: '1.0', changefreq: 'daily' },
      { loc: '/categories', priority: '0.8', changefreq: 'daily' },
      { loc: '/about', priority: '0.7', changefreq: 'monthly' },
      { loc: '/buyer-protection', priority: '0.8', changefreq: 'monthly' },
      { loc: '/privacy-policy', priority: '0.5', changefreq: 'yearly' },
      { loc: '/terms', priority: '0.5', changefreq: 'yearly' },
      { loc: '/contact', priority: '0.6', changefreq: 'monthly' }
    ];

    const categoryUrls = CATEGORIES_LIST.filter((c) => c.id !== 'All').map((c) => ({
      loc: `/?category=${encodeURIComponent(c.id)}`,
      priority: '0.8',
      changefreq: 'daily'
    }));

    const urlEntries: string[] = [];

    for (const page of [...staticPages, ...categoryUrls]) {
      urlEntries.push(`  <url>
    <loc>${escapeXml(`${siteUrl}${page.loc}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`);
    }

    for (const prod of products) {
      const lastMod = prod.updatedAt ? new Date(prod.updatedAt).toISOString().split('T')[0] : today;
      urlEntries.push(`  <url>
    <loc>${escapeXml(`${siteUrl}/product/${encodeURIComponent(prod.id)}`)}</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries.join('\n')}
</urlset>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    return res.status(200).send(xml);
  } catch (err: any) {
    console.error('[SEO Sitemap Error]', err);
    return res.status(500).type('text/plain').send('Failed to generate sitemap');
  }
});

// =========================================================================
// 2. BOT PRE-RENDERING & DYNAMIC OG META ENDPOINT (/api/og-meta)
// =========================================================================
const STATIC_META_MAP: Record<string, { title: string; description: string; bodyHtml: string }> = {
  '/about': {
    title: 'من نحن — SOUQVAB (سوقڤاب المغرب) | منصة التجارة الإلكترونية المغربية',
    description:
      'تعرف على منصة سوقڤاب المغربية لبيع وشراء المنتجات الجديدة والمستعملة في جميع المدن مع متجر مجاني للبائعين والدفع عند الاستلام للمشترين.',
    bodyHtml:
      '<h1>من نحن — SOUQVAB (سوقڤاب)</h1><p>منصة مغربية شاملة تربط البائعين والمتاجر بالمشترين في كل المدن المغربية بأمان وشفافية، مع نشر مجاني 100% وعمولة فقط عند إتمام البيع.</p>'
  },
  '/buyer-protection': {
    title: 'ضمان المعاينة 48 ساعة وحماية المشتري والبائع — SOUQVAB (سوقڤاب)',
    description:
      'تعرف على نظام حماية المشتري والبائع في سوقڤاب: الدفع عند الاستلام (COD)، مهلة معاينة 48 ساعة لفحص المنتج، وحل النزاعات بعدل.',
    bodyHtml:
      '<h1>ضمان المعاينة 48 ساعة وحماية المشتري والبائع</h1><p>تسوق بثقة على SOUQVAB مع الدفع عند الاستلام (COD)، فحص المنتج خلال 48 ساعة بعد التوصل، وحماية كاملة لحقوق البائع والمشتري.</p>'
  },
  '/privacy-policy': {
    title: 'سياسة الخصوصية وحماية البيانات — SOUQVAB (سوقڤاب)',
    description:
      'سياسة الخصوصية وملفات تعريف الارتباط لمنصة سوقڤاب (SOUQVAB)، بما في ذلك حماية البيانات الشخصية واستخدام بيكسلات التحليلات الإعلانية بشفافية.',
    bodyHtml:
      '<h1>سياسة الخصوصية — SOUQVAB</h1><p>نلتزم بحماية بيانات المستخدمين وفق القوانين المعمول بها في المغرب ونوضح بشفافية استخدام ملفات الارتباط والتحليلات لتحسين تجربتك.</p>'
  },
  '/terms': {
    title: 'شروط الاستخدام وسياسة البيع — SOUQVAB (سوقڤاب)',
    description:
      'شروط الاستخدام الرسمية لمنصة سوقڤاب: قواعد النشر، فتح المتجر المجاني، العمولة عند البيع فقط، وسياسة الشحن والإرجاع.',
    bodyHtml:
      '<h1>شروط الاستخدام — SOUQVAB</h1><p>فتح المتجر ونشر المنتجات مجاني 100%، وتُطبق العمولة الرمزية فقط عند إتمام عملية البيع بنجاح.</p>'
  },
  '/contact': {
    title: 'تواصل معنا والدعم المباشر — SOUQVAB (سوقڤاب)',
    description:
      'تواصل مع فريق دعم سوقڤاب (SOUQVAB) في المغرب للاستفسار عن الطلبات، فتح المتاجر، أو حل النزاعات عبر نموذج الدعم والمساعد الذكي 24/7.',
    bodyHtml:
      '<h1>تواصل معنا — SOUQVAB</h1><p>فريق دعم سوقڤاب رهن إشارتكم لمساعدة المشترين والبائعين في جميع المدن المغربية على مدار الساعة.</p>'
  },
  '/categories': {
    title: 'الأقسام والمنتجات في المغرب — SOUQVAB (سوقڤاب)',
    description:
      'تصفح أقسام سوقڤاب: الهواتف والإلكترونيات، الملابس والأزياء، الأثاث والمنزل، السيارات، الأجهزة المنزلية، والتجميل في جميع المدن المغربية.',
    bodyHtml:
      '<h1>أقسام سوقڤاب</h1><p>اكتشف أفضل العروض الجديدة والمستعملة في الإلكترونيات، الأزياء، الأثاث، السيارات والأجهزة المنزلية بالمغرب.</p>'
  }
};

router.get('/api/og-meta', async (req: Request, res: Response) => {
  try {
    const siteUrl = getSiteUrl(req);
    const rawPath = String(req.query.path || '/').split('?')[0].trim() || '/';
    const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

    let title = 'SOUQVAB (سوقڤاب) — بيع وشراء الجديد والمستعمل في المغرب | افتح متجرك مجاناً';
    let description =
      'منصة سوقڤاب المغربية الشاملة لبيع وشراء المنتجات الجديدة والمستعملة في جميع المدن (Neuf & Occasion Maroc). افتح متجرك مجاناً 100%، ادفع عمولة رمزية فقط عند البيع، مع الدفع عند الاستلام (COD) وضمان معاينة 48 ساعة.';
    let ogImage = `${siteUrl}/og-image.png`;
    let ogType = 'website';
    let canonicalUrl = `${siteUrl}${normalizedPath === '/' ? '/' : normalizedPath}`;
    let jsonLd: any = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'SOUQVAB (سوقڤاب)',
      url: `${siteUrl}/`,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
      }
    };
    let bodyHtml = `
      <h1>SOUQVAB (سوقڤاب) — بيع واشري الجديد والمستعمل فالمغرب بكل أمان</h1>
      <p>${escapeHtml(description)}</p>
      <ul>
        <li>نشر مجاني 100% — افتح متجرك مجاناً بدون إجبارية الواتساب</li>
        <li>الدفع عند الاستلام (COD) أو بالبطاقة البنكية المغربية</li>
        <li>ضمان معاينة 48 ساعة لحماية المشتري والبائع</li>
      </ul>
      <nav>
        <a href="${siteUrl}/about">من نحن</a> |
        <a href="${siteUrl}/buyer-protection">ضمان المعاينة 48 ساعة</a> |
        <a href="${siteUrl}/privacy-policy">سياسة الخصوصية</a> |
        <a href="${siteUrl}/terms">شروط الاستخدام</a> |
        <a href="${siteUrl}/contact">تواصل معنا</a>
      </nav>`;

    const productMatch = normalizedPath.match(/^\/product\/([^/]+)/i);
    if (productMatch && productMatch[1]) {
      const product = await fetchSinglePublicProduct(productMatch[1]);
      if (product) {
        const priceFormatted = `${Number(product.price || 0).toLocaleString('fr-MA')} ${product.currency || 'MAD'}`;
        title = `${product.title} — ${priceFormatted} | SOUQVAB (سوقڤاب)`;
        description = `${product.title} (${product.condition}) في ${product.city} بسعر ${priceFormatted} من متجر ${product.storeName}. ${product.description}`.slice(0, 260);
        ogImage = resolveAbsoluteImage(product.imageUrl, siteUrl);
        ogType = 'product';
        canonicalUrl = `${siteUrl}/product/${encodeURIComponent(product.id)}`;

        jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.title,
          description: product.description || description,
          image: [ogImage],
          sku: product.id,
          category: product.category,
          itemCondition:
            product.condition === 'New'
              ? 'https://schema.org/NewCondition'
              : 'https://schema.org/UsedCondition',
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: product.currency === 'DH' ? 'MAD' : (product.currency || 'MAD'),
            price: Number(product.price || 0),
            availability:
              product.status === 'sold'
                ? 'https://schema.org/OutOfStock'
                : 'https://schema.org/InStock',
            seller: {
              '@type': 'Organization',
              name: product.storeName
            }
          }
        };

        bodyHtml = `
          <article>
            <h1>${escapeHtml(product.title)}</h1>
            <p><strong>السعر:</strong> ${escapeHtml(priceFormatted)} | <strong>المدينة:</strong> ${escapeHtml(product.city)} | <strong>الحالة:</strong> ${escapeHtml(product.condition)}</p>
            <p><strong>المتجر:</strong> ${escapeHtml(product.storeName)}</p>
            <img src="${escapeHtml(ogImage)}" alt="${escapeHtml(product.title)}" style="max-width:600px;height:auto;" />
            <p>${escapeHtml(product.description)}</p>
            <p>الدفع عند الاستلام (COD) متوفر عبر منصة SOUQVAB مع ضمان معاينة 48 ساعة.</p>
          </article>`;
      }
    } else if (STATIC_META_MAP[normalizedPath]) {
      const staticEntry = STATIC_META_MAP[normalizedPath];
      title = staticEntry.title;
      description = staticEntry.description;
      bodyHtml = staticEntry.bodyHtml;
    }

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:site_name" content="SOUQVAB — سوقڤاب" />
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:locale" content="ar_MA" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body style="font-family:sans-serif;background:#F5F2EB;color:#2C2A26;padding:24px;line-height:1.7;">
  <main style="max-width:900px;margin:0 auto;background:#fff;padding:24px;border-radius:16px;">
    ${bodyHtml}
  </main>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
    return res.status(200).send(html);
  } catch (err: any) {
    console.error('[SEO OG-Meta Error]', err);
    return res.status(500).type('text/plain').send('Failed to generate OG metadata');
  }
});

export default router;
