import { Router, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { GuardBot } from '../../services/guardBotService.js';
import { getSystemInstruction } from '../store.js';
import { getDecryptedBotKey, getDecryptedBotConfig } from './botRoutes.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { ALL_SUPABASE_GEMINI_TOOLS, executeSupabaseGeminiToolCall } from '../../services/supabaseGeminiIntegration.js';

const router = Router();

// In-memory challenge store for Captcha on AI Advisor
const activeChallenges = new Map<string, number>();

router.get('/api/ai/challenge', (req: Request, res: Response) => {
  const num1 = Math.floor(Math.random() * 10) + 1;
  const num2 = Math.floor(Math.random() * 10) + 1;
  const challengeId = Math.random().toString(36).substring(7);
  const answer = num1 + num2;
  
  activeChallenges.set(challengeId, answer);
  // Auto-expire after 5 minutes
  setTimeout(() => activeChallenges.delete(challengeId), 300000);

  res.json({
    challengeId,
    question: `What is ${num1} + ${num2}?`,
  });
});

// Degraded Mode Offline Rule-Based Advisor (Fallback when AI API / Quota fails)
const getDegradedModeResponse = (message: string): string => {
  const text = (message || '').toLowerCase();
  
  // Rejection of digital projects / websites
  if (text.includes('saas') || text.includes('github') || text.includes('shopify') || text.includes('code') || text.includes('domain') || text.includes('موقع') || text.includes('برمجة') || text.includes('سورس كود')) {
    return '📦 منصة SOUQVAB مخصصة حصرياً للتجارة الإلكترونية في المنتجات والسلع المادية الحقيقية (جديدة ومستعملة: هواتف، إلكترونيات، ملابس، أثاث، سيارات...). لا نتعامل إطلاقاً في بيع المواقع أو المشاريع الرقمية.';
  }

  // Cash on Delivery & Payment
  if (text.includes('pay') || text.includes('cod') || text.includes('cash') || text.includes('cmi') || text.includes('خلاص') || text.includes('دفع') || text.includes('استلام') || text.includes('فلوس') || text.includes('شراء') || text.includes('نشري')) {
    return '💳 في SOUQVAB يمكنك الشراء بكل أمان عبر الدفع عند الاستلام (COD) نقداً عند باب منزلك، أو بواسطة البطاقة البنكية المغربية (CMI)، التحويل البنكي (التجاري وفا بنك / CIH)، أو PayPal.';
  }

  // Delivery & Cities in Morocco
  if (text.includes('livraison') || text.includes('livrer') || text.includes('ville') || text.includes('توصيل') || text.includes('شحن') || text.includes('مدينة') || text.includes('مدن') || text.includes('كازا') || text.includes('رباط') || text.includes('طنجة') || text.includes('مراكش') || text.includes('فاس') || text.includes('أكادير')) {
    return '🚚 التوصيل متاح لجميع مدن وقرى المملكة المغربية (الدار البيضاء، الرباط، مراكش، طنجة، فاس، أكادير، وغيرها) مع شركات شحن سريعة وموثوقة وأرقام تتبع حية حتى باب منزلك.';
  }

  // Buyer Protection & 48h Inspection Guarantee
  if (text.includes('ضمان') || text.includes('حماية') || text.includes('مشتري') || text.includes('48') || text.includes('escrow') || text.includes('garantie') || text.includes('protect')) {
    return '🛡️ [حماية المشتري في SOUQVAB]: تستفيد من مهلة 48 ساعة بعد استلام الطرد لمعاينة وتجربة السلعة والتأكد من مطابقتها التامة للصور والمواصفات قبل تسليم المستحقات للبائع.';
  }

  // Selling & Opening a Store
  if (text.includes('بيع') || text.includes('نبيع') || text.includes('متجر') || text.includes('ستور') || text.includes('seller') || text.includes('vendre') || text.includes('boutique') || text.includes('عرض')) {
    return '🏪 يمكنك فتح متجرك الخاص مجاناً على SOUQVAB في دقائق! اضغط على "افتح متجري" في القائمة، حمّل صور حقيقية لسلعك (جديدة أو مستعملة)، حدد مدينتك وسعر البيع بالدرهم، وابدأ البيع والشحن لكل المدن.';
  }

  // Categories & Products
  if (text.includes('منتوج') || text.includes('سلعة') || text.includes('تلفون') || text.includes('هاتف') || text.includes('حاسوب') || text.includes('كسوة') || text.includes('ملابس') || text.includes('سيارة') || text.includes('produit')) {
    return '🛍️ في SOUQVAB تجد آلاف المنتجات الجديدة والمستعملة: إلكترونيات وهواتف، ملابس وأزياء، أثاث وديكور، سيارات وقطع غيار، أجهزة كهرومنزلية، ومستحضرات تجميل بأفضل الأسعار وبضمان المعاينة.';
  }

  // Default welcome
  return 'مرحباً بك في SOUQVAB! سوقك المغربي الشامل لشراء وبيع المنتجات والسلع المادية (الجديدة والمستعملة) في كل مدن المغرب مع الدفع عند الاستلام وحماية كاملة للمشتري.';
};

router.post('/api/gemini/chat', aiLimiter, async (req: Request, res: Response) => {
  try {
    const { history, message, challengeId, challengeAnswer } = req.body;

    // 1. Captcha / Challenge Verification
    if (challengeId && challengeAnswer !== undefined) {
      const expected = activeChallenges.get(challengeId);
      if (expected === undefined || Number(challengeAnswer) !== expected) {
        return res.status(403).json({ error: 'Captcha verification failed. Please solve the security challenge.' });
      }
      activeChallenges.delete(challengeId);
    }
    
    // 2. GuardBot Input Filtering
    const inputCheck = GuardBot.isInputSafe(message);
    if (!inputCheck.safe) {
      return res.status(403).json({ error: inputCheck.reason });
    }

    // Try to load bot key & model from Supabase first
    const advisorCfg = (await getDecryptedBotConfig('advisor')) || {};
    let apiKey =
      (await getDecryptedBotKey('advisor')) ||
      (await getDecryptedBotKey('security')) ||
      (await getDecryptedBotKey('escrow'));

    if (!apiKey) {
      apiKey = 
        process.env.GEMINI_API_KEY || 
        process.env.VITE_GEMINI_API_KEY || 
        process.env.VITE_PUBLIC_GEMINI_API_KEY || 
        process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
        process.env.PUBLIC_GEMINI_API_KEY || '';
    }

    if (!apiKey || apiKey.trim() === '') {
      console.warn('[AI Advisor] No API key configured. Entering Degraded Mode.');
      return res.json({ text: getDegradedModeResponse(message) + ' (Note: Enter a Gemini API key in AI Sentinel Hub to enable live generative AI)' });
    }

    const ai = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    let rawModel = (advisorCfg.primaryModel || advisorCfg.aiModel || process.env.PRIMARY_MODEL || process.env.AI_MODEL || 'gemini-3.7-flash').trim();
    if (rawModel.startsWith('models/')) {
      rawModel = rawModel.replace('models/', '');
    }
    let modelName = (rawModel === 'test' || !rawModel.startsWith('gemini-') || rawModel.includes('2.5') || rawModel.includes('1.5') || rawModel.includes('3.6')) 
      ? 'gemini-3.7-flash' 
      : rawModel;

    const formattedContents = [
      { role: 'user', parts: [{ text: getSystemInstruction() }] },
      ...(history || []).map((item: any) => ({
        role: item.role === 'user' ? 'user' : 'model',
        parts: [{ text: item.text }]
      })),
      { role: 'user', parts: [{ text: message }] }
    ];

    const fallbackModels = [
      modelName,
      'gemini-3.7-flash',
      'gemini-3.1-flash-lite'
    ].filter((m, idx, self) => m && self.indexOf(m) === idx);

    const sessionUser = req.body.user ? { id: req.body.user.id, email: req.body.user.email, role: req.body.user.role } : undefined;

    let result: any = null;
    let lastError: any = null;

    const callWithTimeout = async (promise: Promise<any>, ms = 6000) => {
      let timeoutHandle: any;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error('AI generation timeout')), ms);
      });
      return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timeoutHandle));
    };

    for (const modelCandidate of fallbackModels) {
      try {
        result = await callWithTimeout(
          ai.models.generateContent({
            model: modelCandidate,
            contents: formattedContents,
            config: {
              tools: [{ functionDeclarations: ALL_SUPABASE_GEMINI_TOOLS }]
            }
          }),
          6000
        );

        // Handle tool calls if returned by Gemini
        if (result && result.functionCalls && result.functionCalls.length > 0) {
          const functionCall = result.functionCalls[0];
          const toolResult = await executeSupabaseGeminiToolCall(
            functionCall.name,
            functionCall.args,
            sessionUser
          );

          // Second round call to Gemini with function output
          const followUpContents = [
            ...formattedContents,
            { role: 'model', parts: [{ functionCall }] },
            {
              role: 'user',
              parts: [{
                functionResponse: {
                  name: functionCall.name,
                  response: toolResult
                }
              }]
            }
          ];

          result = await callWithTimeout(
            ai.models.generateContent({
              model: modelCandidate,
              contents: followUpContents
            }),
            6000
          );
        }

        if (result && result.text) {
          break;
        }
      } catch (modelErr: any) {
        lastError = modelErr;
        const errMsg = modelErr?.message || String(modelErr);
        console.warn(`[Gemini] Model '${modelCandidate}' notice: ${errMsg}`);
        if (errMsg.includes('429') || errMsg.includes('quota') || errMsg.includes('resource_exhausted')) {
          // If quota exhausted, don't hammer other endpoints rapidly, break to degraded mode
          break;
        }
      }
    }

    if (!result || !result.text) {
      const errMsg = lastError?.message || '';
      console.warn(`[AI Advisor] Fallback mode active (${errMsg}).`);
      return res.json({ 
        text: getDegradedModeResponse(message) 
      });
    }

    const aiResponse = result.text;

    // 3. GuardBot Output Filtering
    if (!GuardBot.isOutputSafe(aiResponse)) {
      return res.status(500).json({ error: 'AI output blocked for security reasons.' });
    }
    
    res.json({ text: aiResponse });
  } catch (err: any) {
    console.error('Error in /api/gemini/chat (Entering Degraded Mode):', err);
    res.json({ text: getDegradedModeResponse(req.body.message || '') });
  }
});

export default router;
