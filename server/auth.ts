import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';

function readProjectId(): string | null {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
      if (cfg.projectId && cfg.projectId !== 'remixed-project-id') {
        return cfg.projectId;
      }
    }
  } catch {
    // Ignore malformed config
  }
  return null;
}

const projectId = readProjectId();

function getAdminAuth() {
  if (!projectId) {
    throw new Error('Firebase projectId yapılandırması bulunamadı.');
  }
  // Initialize with projectId only — verifyIdToken requires no IAM role or service account key.
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(projectId);
}

export interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified: boolean;
  };
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Bu işlem için Google hesabınızla giriş yapmanız gerekiyor.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'Geçersiz oturum belirteci.',
      code: 'INVALID_TOKEN',
    });
    return;
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        error: 'Devam etmek için doğrulanmış bir e-posta hesabıyla giriş yapın.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch {
    res.status(401).json({
      error: 'Oturum doğrulanamadı veya süresi doldu. Lütfen tekrar giriş yapın.',
      code: 'INVALID_TOKEN',
    });
  }
}
