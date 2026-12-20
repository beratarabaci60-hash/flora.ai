import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import type { AnalysisResult, ScanTarget } from './src/types.ts';
import {
  analyzePlantImage,
  chatWithFloraAssistant,
  comparePlantGrowth,
  generateDailyTip,
  isGeminiConfigured,
  verifyTreatmentWithSearch,
} from './server/gemini.ts';
import {
  isFirebaseAuthConfigured,
  requireFirebaseAuth,
  type AuthenticatedRequest,
} from './server/auth.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VALID_SCAN_TARGETS = new Set<ScanTarget>([
  'whole',
  'leaf',
  'flower',
  'stem',
  'fruit',
  'vegetable',
]);

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const e = err as { status?: number; code?: string; message?: string };
  const msg = e?.message || 'Beklenmeyen bir sunucu hatası oluştu.';
  if (e?.code === 'MISSING_API_KEY') {
    return { status: 503, message: msg, code: 'MISSING_API_KEY' };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || e?.status === 403) {
    return {
      status: 502,
      message:
        'Gemini API anahtarı doğrulanamadı. Lütfen Settings > Secrets veya .env dosyasındaki GEMINI_API_KEY değerini kontrol edin.',
      code: 'API_KEY_INVALID',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || e?.status === 429) {
    return {
      status: 429,
      message:
        'Analiz kotası geçici olarak doldu. Biraz sonra tekrar deneyin veya faturalandırma tanımlı API anahtarı kullanın.',
      code: 'RATE_LIMITED',
    };
  }
  return { status: 500, message: msg, code: 'UPSTREAM_ERROR' };
}

function normalizeImageInput(
  rawBase64: unknown,
  rawMime: unknown
): { base64: string; mimeType: string } | null {
  if (typeof rawBase64 !== 'string' || rawBase64.trim().length < 50) return null;
  let mimeType = typeof rawMime === 'string' ? rawMime.toLowerCase().trim() : 'image/jpeg';
  let base64 = rawBase64.trim();

  const dataUrlMatch = base64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    base64 = dataUrlMatch[2];
  }
  if (!ALLOWED_MIMES.has(mimeType)) return null;
  if (base64.length > 11 * 1024 * 1024) return null;
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  return { base64, mimeType };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '14mb' }));

  // Public health check (exposes no secrets or user data)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      firebaseAuthConfigured: isFirebaseAuthConfigured(),
      storageMode: 'firebase-firestore-per-user',
      timestamp: new Date().toISOString(),
    });
  });

  // Protected AI endpoints — every call verifies Firebase ID Token
  app.post('/api/analyze', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const img = normalizeImageInput(req.body?.imageBase64, req.body?.mimeType);
      if (!img) {
        res.status(400).json({
          error: 'Geçerli bir bitki fotoğrafı (JPEG, PNG veya WEBP, en fazla 8 MB) gerekli.',
        });
        return;
      }

      const rawTarget = String(req.body?.scanTarget || 'whole') as ScanTarget;
      const scanTarget: ScanTarget = VALID_SCAN_TARGETS.has(rawTarget) ? rawTarget : 'whole';
      const userNote =
        typeof req.body?.userNote === 'string' ? req.body.userNote.trim().slice(0, 500) : undefined;

      const aiResult = await analyzePlantImage({
        base64: img.base64,
        mimeType: img.mimeType,
        scanTarget,
        userNote,
      });

      const analysis: AnalysisResult = {
        ...aiResult,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };

      res.json(analysis);
    } catch (err) {
      console.error('Analyze error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post(
    '/api/verify-treatment',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const plantName =
          typeof req.body?.plantName === 'string' ? req.body.plantName.trim().slice(0, 120) : '';
        const scientificName =
          typeof req.body?.scientificName === 'string'
            ? req.body.scientificName.trim().slice(0, 140)
            : '';
        const issueName =
          typeof req.body?.issueName === 'string' ? req.body.issueName.trim().slice(0, 140) : '';
        const issueCategory =
          typeof req.body?.issueCategory === 'string'
            ? req.body.issueCategory.trim().slice(0, 80)
            : '';

        if (!plantName || !issueName) {
          res.status(400).json({ error: 'Bitki adı ve hastalık adı zorunludur.' });
          return;
        }

        const verified = await verifyTreatmentWithSearch({
          plantName,
          scientificName,
          issueName,
          issueCategory,
        });

        res.json(verified);
      } catch (err) {
        console.error('Verify treatment error:', err);
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }
    }
  );

  app.post(
    '/api/compare-growth',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const plantName =
          typeof req.body?.plantName === 'string' ? req.body.plantName.trim().slice(0, 160) : '';
        const previousImg = normalizeImageInput(
          req.body?.previousImageBase64,
          req.body?.previousMimeType
        );
        const newImg = normalizeImageInput(req.body?.imageBase64, req.body?.mimeType);
        const previousDate =
          typeof req.body?.previousDate === 'string' ? req.body.previousDate.slice(0, 32) : '';
        const appliedTreatment =
          typeof req.body?.appliedTreatment === 'string'
            ? req.body.appliedTreatment.trim().slice(0, 300)
            : undefined;

        if (!plantName || !previousImg || !newImg) {
          res.status(400).json({
            error: 'Karşılaştırma için bitki adı, önceki fotoğraf ve yeni fotoğraf gereklidir.',
          });
          return;
        }

        const comparison = await comparePlantGrowth({
          plantName,
          previousBase64: previousImg.base64,
          previousMime: previousImg.mimeType,
          previousDate: previousDate || 'Önceki Kayıt',
          newBase64: newImg.base64,
          newMime: newImg.mimeType,
          newDate: new Date().toISOString().slice(0, 10),
          appliedTreatment,
        });

        res.json(comparison);
      } catch (err) {
        console.error('Compare growth error:', err);
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }
    }
  );

  app.post(
    '/api/assistant',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const message =
          typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
        if (!message) {
          res.status(400).json({ error: 'Lütfen bir soru yazın.' });
          return;
        }

        const historyRaw = Array.isArray(req.body?.history) ? req.body.history : [];
        const history = historyRaw
          .filter(
            (item: unknown): item is { role: 'user' | 'assistant'; text: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as { role?: string }).role === 'user' ||
                (item as { role?: string }).role === 'assistant') &&
              typeof (item as { text?: unknown }).text === 'string'
          )
          .slice(-10)
          .map((m: { role: 'user' | 'assistant'; text: string }) => ({
            role: m.role,
            text: m.text.slice(0, 1200),
          }));

        const plantSummaries = Array.isArray(req.body?.plantSummaries)
          ? req.body.plantSummaries
              .filter((s: unknown): s is string => typeof s === 'string')
              .slice(0, 12)
              .map((s: string) => s.slice(0, 280))
          : [];

        let imageBase64: string | undefined;
        let imageMime: string | undefined;
        if (req.body?.imageBase64) {
          const img = normalizeImageInput(req.body.imageBase64, req.body.mimeType);
          if (!img) {
            res.status(400).json({ error: 'Eklenen görsel geçersiz formatta.' });
            return;
          }
          imageBase64 = img.base64;
          imageMime = img.mimeType;
        }

        const useWebSearch =
          typeof req.body?.useWebSearch === 'boolean' ? req.body.useWebSearch : undefined;

        const response = await chatWithFloraAssistant({
          message,
          history,
          plantSummaries,
          imageBase64,
          imageMime,
          useWebSearch,
        });

        res.json(response);
      } catch (err) {
        console.error('Assistant error:', err);
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }
    }
  );

  app.post(
    '/api/daily-tip',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!isGeminiConfigured()) {
          res.status(503).json({
            error: 'Günün önerisini oluşturmak için GEMINI_API_KEY yapılandırması gerekiyor.',
            code: 'MISSING_API_KEY',
          });
          return;
        }
        const plantNames = Array.isArray(req.body?.plantNames)
          ? req.body.plantNames
              .filter((n: unknown): n is string => typeof n === 'string')
              .slice(0, 8)
              .map((n: string) => n.slice(0, 80))
          : [];
        const tip = await generateDailyTip(plantNames);
        res.json(tip);
      } catch (err) {
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }
    }
  );

  // API 404 handler
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API uç noktası bulunamadı.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Flora AI server running on http://localhost:${PORT} (mode: ${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Flora AI server:', err);
  process.exit(1);
});
