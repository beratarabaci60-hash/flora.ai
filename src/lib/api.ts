import type {
  AnalysisResult,
  DailyTip,
  GroundedSource,
  ScanTarget,
  ServerHealth,
  VerifiedTreatmentResult,
} from '../types';
import { auth } from './firebase';

class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

async function requestJson<T>(
  url: string,
  options?: RequestInit,
  requireAuth = true
): Promise<T> {
  let authHeaders: Record<string, string> = {};
  if (requireAuth) {
    authHeaders = await getAuthHeaders();
    if (!authHeaders.Authorization) {
      throw new ApiError('Bu işlem için Google hesabınızla giriş yapmanız gerekiyor.', 401, 'AUTH_REQUIRED');
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(options?.headers || {}),
      },
    });
  } catch {
    throw new ApiError(
      'Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
      0,
      'NETWORK_ERROR'
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const errObj = payload as { error?: string; code?: string } | null;
    throw new ApiError(
      errObj?.error || `İstek başarısız oldu (HTTP ${response.status}).`,
      response.status,
      errObj?.code
    );
  }

  return payload as T;
}

export const floraApi = {
  health: () => requestJson<ServerHealth>('/api/health', undefined, false),

  analyze: (params: {
    imageBase64: string;
    mimeType: string;
    scanTarget: ScanTarget;
    userNote?: string;
  }) =>
    requestJson<AnalysisResult>('/api/analyze', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  verifyTreatment: (params: {
    plantName: string;
    scientificName: string;
    issueName: string;
    issueCategory: string;
  }) =>
    requestJson<VerifiedTreatmentResult>('/api/verify-treatment', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  compareGrowth: (params: {
    plantName: string;
    previousImageBase64: string;
    previousMimeType: string;
    previousDate: string;
    imageBase64: string;
    mimeType: string;
    appliedTreatment?: string;
  }) =>
    requestJson<{
      symptomTrend: 'İyileşme Eğilimi' | 'Benzer Görünüm' | 'Belirti Artışı' | 'Değerlendirilemedi';
      summary: string;
      visibleChanges: string[];
      nextStepAdvice: string;
      limitationNote: string;
    }>('/api/compare-growth', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  assistant: (params: {
    message: string;
    history: Array<{ role: 'user' | 'assistant'; text: string }>;
    plantSummaries: string[];
    imageBase64?: string;
    mimeType?: string;
    useWebSearch?: boolean;
  }) =>
    requestJson<{
      text: string;
      sources: GroundedSource[];
      grounded: boolean;
      verificationNote?: string;
    }>('/api/assistant', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  dailyTip: (plantNames: string[]) =>
    requestJson<DailyTip>('/api/daily-tip', {
      method: 'POST',
      body: JSON.stringify({ plantNames }),
    }),
};
