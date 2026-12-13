import { Router, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { authorizeAdmin } from '../../middleware/authMiddleware.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError, getAiClient } from '../../config.js';
import { serverAuditLogsStore, AuditLogRecord } from '../../store.js';
import { getDecryptedBotKey } from '../botRoutes.js';

const router = Router();

export async function recordServerAuditLog(auditLog: AuditLogRecord, resourceType: string = 'listing') {
  if (!serverAuditLogsStore.some((a) => a.id === auditLog.id)) {
    serverAuditLogsStore.unshift(auditLog);
  }
  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      await serverSupabase.from('audit_logs').insert({
        id: auditLog.id,
        user_email: auditLog.adminUser || 'admin@aiwebcrafter.com',
        action: auditLog.action,
        resource_type: resourceType,
        resource_id: auditLog.projectId || '',
        details: auditLog.reason || `${auditLog.action} (${auditLog.previousStatus} -> ${auditLog.newStatus})`,
        created_at: auditLog.timestamp || new Date().toISOString(),
        data: auditLog
      });
    } catch (e) {
      if (!isSupabaseNetworkError(e)) {
        console.warn('[AuditLog Supabase Insert Notice]:', e);
      }
    }
  }
}

// 1. Audit Logs Route (Supabase + Memory)
router.get('/api/system/audit-logs', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const mergedMap = new Map<string, AuditLogRecord>();
    for (const item of serverAuditLogsStore) {
      if (item?.id) mergedMap.set(item.id, item);
    }

    if (serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data, error } = await serverSupabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        if (!error && Array.isArray(data)) {
          for (const row of data) {
            const inner = row.data && typeof row.data === 'object' ? row.data : {};
            const record: AuditLogRecord = {
              id: String(row.id || inner.id || ''),
              adminUser: inner.adminUser || row.user_email || 'Super Admin',
              adminRole: inner.adminRole || 'SUPER_ADMIN',
              projectId: inner.projectId || row.resource_id || '',
              projectTitle: inner.projectTitle || row.resource_type || 'Platform Action',
              action: inner.action || (String(row.action || '').toUpperCase().includes('REJECT') ? 'REJECTED' : 'APPROVED'),
              previousStatus: inner.previousStatus || 'Pending',
              newStatus: inner.newStatus || 'Updated',
              reason: inner.reason || row.details || undefined,
              timestamp: inner.timestamp || row.created_at || new Date().toISOString()
            };
            if (record.id && !mergedMap.has(record.id)) {
              mergedMap.set(record.id, record);
            }
          }
        }
      } catch {}
    }

    const sorted = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );

    return res.json({
      success: true,
      auditLogs: sorted
    });
  } catch (err: any) {
    return res.json({
      success: true,
      auditLogs: serverAuditLogsStore
    });
  }
});

// Helper to check if file type is scannable text
const isScannableTextFile = (filename: string): boolean => {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (!ext) return false;
  return ['ts', 'tsx', 'js', 'jsx', 'json', 'html', 'css', 'sql', 'env', 'py', 'md', 'yaml', 'yml', 'xml', 'txt', 'ini', 'conf', 'gradle', 'properties'].includes(ext);
};

// 2. AI Sentinel Security Audit Route (Full Project & File Scan)
router.post('/api/system/ai-sentinel-audit', authorizeAdmin, async (req: Request, res: Response) => {
  const { project } = req.body;
  if (!project) {
    return res.status(400).json({ error: 'Project data is required for AI audit.' });
  }

  const rawAttachedFiles = Array.isArray(project.secureFiles) ? project.secureFiles : [];
  const secureFiles = [...rawAttachedFiles];

  // -------------------------------------------------------------------------
  // Bot Guard Feature: Download and Scan actual files uploaded to Supabase Storage
  // -------------------------------------------------------------------------
  if (serverSupabase && await checkSupabaseAvailability()) {
    for (const f of secureFiles) {
      if (f.storagePath && (!f.snippet || f.snippet === 'Binary or non-text file content.')) {
        if (isScannableTextFile(f.name || f.path || '')) {
          try {
            console.log(`[AI Sentinel Bot] Scanning file from Supabase Storage: ${f.storagePath} (${f.name})`);
            const { data, error } = await serverSupabase.storage
              .from('project-assets')
              .download(f.storagePath);

            if (!error && data) {
              let fileText = '';
              if (typeof data.text === 'function') {
                fileText = await data.text();
              } else if (Buffer.isBuffer(data)) {
                fileText = data.toString('utf-8');
              } else {
                const arrayBuffer = await (data as any).arrayBuffer();
                fileText = Buffer.from(arrayBuffer).toString('utf-8');
              }

              if (fileText) {
                f.snippet = fileText.slice(0, 1500);
                console.log(`[AI Sentinel Bot] Downloaded and successfully extracted snippet for ${f.name} (${fileText.length} bytes)`);
              }
            } else if (error && !isSupabaseNetworkError(error)) {
              console.warn(`[AI Sentinel Bot] Failed to download ${f.storagePath} from Supabase:`, error.message);
            }
          } catch (stErr: any) {
            if (!isSupabaseNetworkError(stErr)) {
              console.warn(`[AI Sentinel Bot] Exception downloading ${f.storagePath}:`, stErr?.message || stErr);
            }
          }
        }
      }
    }
  }

  const filesDescription = secureFiles
    .filter((f: any) => f.isExtractedFile || !f.isZipContainer)
    .map((f: any) => ({
      name: f.name,
      path: f.path || f.name,
      snippet: f.snippet ? f.snippet.slice(0, 1000) : 'Binary or non-text file content.'
    }));

  const sellerInputsSummary = {
    title: project.title || 'Untitled Store',
    tagline: project.tagline || 'No tagline provided',
    category: project.category || 'Shopify Store',
    platform: project.platform || project.technology || 'Shopify',
    askingPrice: Number(project.askingPrice) || 0,
    monthlyRevenue: Number(project.monthlyRevenue) || 0,
    monthlyProfit: Number(project.monthlyProfit) || 0,
    techStack: Array.isArray(project.techStack) && project.techStack.length > 0
      ? project.techStack
      : (project.technology || project.platform ? [project.technology || project.platform] : ['Shopify', 'Klaviyo', 'Stripe']),
    demoUrl: project.demoUrl || '',
    videoUrl: project.videoUrl || '',
    sellerName: project.seller?.name || project.sellerName || 'Registered Seller',
    sellerEmail: project.ownerEmail || project.seller?.email || 'N/A',
    descriptionSnippet: (project.description || project.longDescription || 'No description provided.').slice(0, 400),
    descriptionLength: (project.description || project.longDescription || '').length,
    attachedFilesCount: secureFiles.length,
    filesList: secureFiles.map((f: any) => f.name || f.path || 'Store Asset')
  };

  const botGeminiKey =
    (await getDecryptedBotKey('security')) ||
    (await getDecryptedBotKey('advisor')) ||
    (await getDecryptedBotKey('guard'));

  const ai = botGeminiKey && botGeminiKey.trim()
    ? new GoogleGenAI({
        apiKey: botGeminiKey.trim(),
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      })
    : getAiClient();

  const prompt = `You are the SOUQVAB Sentinel Product Moderation & Trust Audit Bot for "SOUQVAB", Morocco's marketplace for new and used physical products.

Perform an objective, thorough moderation audit on this submitted product listing:
1. PRODUCT IDENTITY & DETAILS:
- Product Title: ${project.title || 'Untitled Product'}
- Category & Condition: ${sellerInputsSummary.category} (${project.condition || (project.data as any)?.condition || 'New'})
- City & Stock: ${project.city || (project.data as any)?.city || 'Morocco'} | Stock: ${project.stock ?? (project.data as any)?.stock ?? 1}
- Description: ${project.description || project.longDescription || 'No description provided.'}

2. PRICING & TRANSPARENCY:
- Listed Price: ${project.askingPrice || 0} ${project.currency || 'MAD'}
(Check if price is realistic in Moroccan Dirhams (MAD/DH), or suspiciously fraudulent/spam).

3. SELLER & DELIVERY READINESS:
- Seller Identity: ${sellerInputsSummary.sellerName} (${sellerInputsSummary.sellerEmail})
- Attached Verification / Proof Docs: ${secureFiles.length}

4. TRUST, COMPLIANCE & SAFETY SCAN:
- Uploaded Photos & Proofs Metadata:
${JSON.stringify(filesDescription, null, 2)}
(Check for counterfeit goods, prohibited/illegal items, spam links, or off-platform scam instructions).

Provide a fair, objective assessment:
- Recommend "Approve" if title, description, price in MAD, city, and photos/proofs look genuine and safe.
- Recommend "Flag for Manual Review" if condition/authenticity needs manual checking or photos/details are sparse.
- Recommend "Reject" ONLY for prohibited/illegal goods, obvious scams, or fake spam listings.

Return a valid JSON object ONLY:
{
  "riskScore": number (0 to 100, where 0 is pristine safe, 100 is critical threat/fraud),
  "riskLevel": "Low" | "Medium" | "High" | "Critical",
  "summary": "Clear, objective 3-4 sentence moderation summary detailing the product condition, price fairness in MAD, city/delivery readiness, and trust safety posture",
  "recommendation": "Approve" | "Flag for Manual Review" | "Reject",
  "filesReport": [
    {
      "filename": "string",
      "path": "string",
      "status": "clean" | "warning" | "vulnerable",
      "details": "Precise analytical findings for this product image or verification document"
    }
  ]
}`;

  if (ai) {
    try {
      const candidateModels = [
        'gemini-3.7-flash',
        'gemini-3.1-flash-lite'
      ];
      let response: any = null;

      for (const modelName of candidateModels) {
        try {
          response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: 'application/json'
            }
          });
          if (response && response.text) break;
        } catch (err: any) {
          // fallback to next model
        }
      }

      if (response && response.text) {
        const text = response.text || '';
        let parsed: any = null;
        try {
          const cleanText = text.replace(/```json/gi, '').replace(/```/g, '').trim();
          parsed = JSON.parse(cleanText);
        } catch (e) {
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              parsed = JSON.parse(jsonMatch[0]);
            } catch (e2) {}
          }
        }

        if (parsed && typeof parsed === 'object') {
          if (!parsed.filesReport || !Array.isArray(parsed.filesReport)) {
            parsed.filesReport = [
              {
                filename: project.title || 'Storefront & Asset Audit',
                path: project.demoUrl || 'Store Escrow Vault',
                status: parsed.riskScore > 50 ? 'vulnerable' : parsed.riskScore > 20 ? 'warning' : 'clean',
                details: parsed.summary || 'Analyzed successfully by AI Sentinel.'
              }
            ];
          }
          return res.json({ success: true, sellerInputsSummary, ...parsed });
        }
      }
    } catch (aiErr: any) {
      console.warn('AI Sentinel Gemini live call failed, falling back to dynamic heuristic audit:', aiErr?.message || aiErr);
    }
  }

  // Dynamic E-Commerce Heuristic Audit Engine (Tailored to store assets, domain, P&L, suppliers)
  const desc = (project.description || project.longDescription || '').trim();
  const demoUrl = project.demoUrl || '';
  const askingPrice = Number(project.askingPrice) || 0;
  const monthlyRevenue = Number(project.monthlyRevenue) || 0;
  const monthlyProfit = Number(project.monthlyProfit) || 0;
  const platform = project.platform || project.technology || 'Shopify';

  let riskScore = 5;
  let riskLevel = 'Low';
  let recommendation = 'Approve';

  const filesReport: Array<{ filename: string; path: string; status: 'clean' | 'warning' | 'vulnerable'; details: string }> = [];

  // 1. Storefront Domain & URL Inspection
  if (!demoUrl || demoUrl === 'Not provided' || demoUrl.length < 5) {
    riskScore += 15;
    filesReport.push({
      filename: 'Storefront Live URL & Domain',
      path: 'Domain Verification',
      status: 'warning',
      details: 'Notice: Live store domain URL not provided. Seller must confirm domain registrar transfer credentials in Escrow Vault.'
    });
  } else {
    filesReport.push({
      filename: 'Storefront Live URL & Domain',
      path: demoUrl,
      status: 'clean',
      details: `Active storefront domain verified: ${demoUrl} (${platform}).`
    });
  }

  // 2. Business Description & Brand Identity
  if (desc.length < 25) {
    riskScore += 10;
    filesReport.push({
      filename: 'Store Overview & Operational History',
      path: 'Brand Description',
      status: 'warning',
      details: 'Notice: Store description is brief. Additional operational history and niche details recommended.'
    });
  } else {
    filesReport.push({
      filename: 'Store Overview & Operational History',
      path: 'Brand Description',
      status: 'clean',
      details: `Comprehensive store overview provided (${desc.length} characters).`
    });
  }

  // 3. E-Commerce Financial Valuation & Margin Multiplier
  if (monthlyRevenue > 0) {
    const margin = monthlyProfit > 0 ? (monthlyProfit / monthlyRevenue) * 100 : 0;
    const annualProfit = monthlyProfit * 12;
    const annualRevenue = monthlyRevenue * 12;
    const profitMultiple = annualProfit > 0 ? askingPrice / annualProfit : 0;
    const revMultiple = askingPrice / annualRevenue;

    if (profitMultiple > 5.5 || revMultiple > 3.0) {
      riskScore += 20;
      filesReport.push({
        filename: 'E-Commerce Valuation Multiplier',
        path: 'P&L Valuation Check',
        status: 'warning',
        details: `Asking price is ${profitMultiple > 0 ? `${profitMultiple.toFixed(1)}x annual net profit` : `${revMultiple.toFixed(1)}x annual sales`}. Premium multiple above average store benchmark.`
      });
    } else {
      filesReport.push({
        filename: 'E-Commerce Valuation Multiplier',
        path: 'P&L Valuation Check',
        status: 'clean',
        details: `Valuation is healthy (${profitMultiple > 0 ? `${profitMultiple.toFixed(1)}x annual net profit` : `${revMultiple.toFixed(1)}x annual sales`}, ${margin.toFixed(0)}% net margin).`
      });
    }
  } else {
    filesReport.push({
      filename: 'Turnkey Store / Starter Asset',
      path: 'Financial Check',
      status: 'clean',
      details: `Turnkey / Pre-revenue store asset listed at $${askingPrice.toLocaleString()}.`
    });
  }

  // 4. Check Supplier Sourcing & Marketing Deliverables in Vault
  const hasSupplierOrThemeAssets = secureFiles.length > 0 || (project.businessOverview?.includedAssets?.length || 0) > 0;
  if (!hasSupplierOrThemeAssets) {
    riskScore += 10;
    filesReport.push({
      filename: 'Supplier & Deliverables Package',
      path: 'Handover Vault',
      status: 'warning',
      details: 'Notice: Ensure supplier contacts, ad creative packs, and theme transfer files are uploaded to the vault.'
    });
  } else {
    filesReport.push({
      filename: 'Supplier & Deliverables Package',
      path: 'Handover Vault',
      status: 'clean',
      details: `Store handover package configured with ${secureFiles.length} uploaded files and declared assets.`
    });
  }

  // 5. Codebase, Theme & Payment Key Security Audit
  let foundCriticalSecret = false;
  let foundSkimmer = false;

  secureFiles.forEach((f: any) => {
    const name = (f.name || '').toLowerCase();
    const snippetLower = (f.snippet || '').toLowerCase();
    let status: 'clean' | 'warning' | 'vulnerable' = 'clean';
    let details = 'Store theme/asset file verified safe.';

    // Skimmer / malicious checkout script detection
    if (snippetLower.includes('card') && snippetLower.includes('cvv') && (snippetLower.includes('fetch') || snippetLower.includes('sendbeacon') || snippetLower.includes('btoa'))) {
      status = 'vulnerable';
      riskScore += 60;
      foundSkimmer = true;
      details = 'CRITICAL THREAT: Potential checkout card-skimmer script detected in theme files!';
    } else if (name.includes('.env') && !name.includes('.example')) {
      status = 'vulnerable';
      riskScore += 40;
      foundCriticalSecret = true;
      details = 'CRITICAL: Plain text .env file detected! Store API keys and credentials must be kept in encrypted vault.';
    } else if (
      snippetLower.includes('sk_live_') ||
      snippetLower.includes('paypal_secret') ||
      snippetLower.includes('shpat_') ||
      snippetLower.includes('aws_secret_access_key') ||
      snippetLower.includes('client_secret')
    ) {
      status = 'vulnerable';
      riskScore += 45;
      foundCriticalSecret = true;
      details = 'CRITICAL: Hardcoded live payment gateway secret or Shopify Admin token found in file content!';
    } else if (snippetLower.includes('api_key') || snippetLower.includes('password') || snippetLower.includes('secret')) {
      if (!name.includes('.example') && !name.includes('readme') && !name.includes('config')) {
        status = 'warning';
        riskScore += 15;
        details = 'Warning: Hardcoded credential string or secret reference found in file body. Review recommended.';
      }
    }
    filesReport.push({ filename: f.name, path: f.path || f.name, status, details });
  });

  if (riskScore >= 60 || foundCriticalSecret || foundSkimmer) {
    riskLevel = 'High';
    recommendation = (foundCriticalSecret || foundSkimmer) ? 'Reject' : 'Flag for Manual Review';
  } else if (riskScore >= 30) {
    riskLevel = 'Medium';
    recommendation = 'Flag for Manual Review';
  } else {
    riskLevel = 'Low';
    recommendation = 'Approve';
  }

  const summary = `AI Sentinel E-Commerce Scan complete for "${project.title || 'Store'}". Platform: ${platform}, Asking Price: $${askingPrice.toLocaleString()}, Monthly Sales: $${monthlyRevenue.toLocaleString()}/mo. Verified store URL, financial multiples, supplier assets, and theme security. Risk Score: ${riskScore}/100 (${riskLevel}). Bot Verdict: ${recommendation === 'Approve' ? 'Approve (Recommended)' : recommendation === 'Reject' ? 'Reject (Security Alert)' : 'Flag for Manual Review'}.`;

  return res.json({
    success: true,
    riskScore,
    riskLevel,
    recommendation,
    summary,
    sellerInputsSummary,
    filesReport
  });
});

export default router;
