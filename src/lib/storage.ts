import type {
  AnalysisResult,
  AppSettings,
  CareReminder,
  ChatMessage,
  DailyTip,
  PlantRecord,
} from '../types';

const KEYS = {
  settings: 'flora_ai_settings_v1',
  plants: 'flora_ai_plants_cache_v1',
  analyses: 'flora_ai_analyses_cache_v1',
  reminders: 'flora_ai_reminders_cache_v1',
  chat: 'flora_ai_chat_history_v1',
  dailyTip: 'flora_ai_daily_tip_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  userName: '',
  notificationsEnabled: false,
  blurCheckEnabled: true,
  autoSaveAnalyses: true,
  hasSeenWelcome: false,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota exceeded - ignore gracefully
  }
}

export const localStore = {
  getSettings: (): AppSettings => ({ ...DEFAULT_SETTINGS, ...safeRead<Partial<AppSettings>>(KEYS.settings, {}) }),
  saveSettings: (s: AppSettings) => safeWrite(KEYS.settings, s),

  getPlants: (): PlantRecord[] => safeRead<PlantRecord[]>(KEYS.plants, []),
  savePlants: (p: PlantRecord[]) => safeWrite(KEYS.plants, p),

  getAnalyses: (): AnalysisResult[] => safeRead<AnalysisResult[]>(KEYS.analyses, []),
  saveAnalyses: (a: AnalysisResult[]) => safeWrite(KEYS.analyses, a.slice(0, 40)),

  getReminders: (): CareReminder[] => safeRead<CareReminder[]>(KEYS.reminders, []),
  saveReminders: (r: CareReminder[]) => safeWrite(KEYS.reminders, r),

  getChat: (): ChatMessage[] => safeRead<ChatMessage[]>(KEYS.chat, []),
  saveChat: (c: ChatMessage[]) => safeWrite(KEYS.chat, c.slice(-60)),

  getDailyTip: (): DailyTip | null => safeRead<DailyTip | null>(KEYS.dailyTip, null),
  saveDailyTip: (t: DailyTip) => safeWrite(KEYS.dailyTip, t),

  clearAll: () => {
    Object.values(KEYS).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
  },
};
