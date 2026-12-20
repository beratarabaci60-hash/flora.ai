export type ScanTarget = 'whole' | 'leaf' | 'flower' | 'stem' | 'fruit' | 'vegetable';

export const SCAN_TARGET_LABELS: Record<ScanTarget, string> = {
  whole: 'Bitkinin Tamamı',
  leaf: 'Yaprak',
  flower: 'Çiçek',
  stem: 'Gövde',
  fruit: 'Meyve',
  vegetable: 'Sebze',
};

export type SeverityLevel = 'yok' | 'dusuk' | 'orta' | 'yuksek' | 'belirsiz';

export type HealthStatusLabel =
  | 'Sağlıklı Görünüyor'
  | 'Hafif Stres / Dikkat'
  | 'Müdahale Önerilir'
  | 'Acil İnceleme Gerekli'
  | 'Ek Bilgi Gerekli';

export interface GroundedSource {
  title: string;
  url: string;
}

export interface SimilarSpecies {
  turkceAd: string;
  bilimselAd: string;
  ayirtEdiciOzellik: string;
}

export interface DetectedIssue {
  id: string;
  ad: string;
  bilimselAd?: string;
  kategori:
    | 'Yaprak Hastalığı'
    | 'Mantar Hastalığı'
    | 'Bakteriyel Hastalık'
    | 'Viral Hastalık'
    | 'Böcek Zararı'
    | 'Besin Eksikliği'
    | 'Sulama Kaynaklı'
    | 'Güneş ve Sıcaklık'
    | 'Toprak Kaynaklı'
    | 'Diğer';
  ciddiyet: SeverityLevel;
  guvenSeviyesi: 'Yüksek' | 'Orta' | 'Düşük';
  guvenAciklamasi: string;
  belirtiler: string[];
  olasiNedenler: string[];
  ayiriciTaniNotu: string;
  ilkIslem: string;
  tedaviAdimlari: string[];
  kulturelVeBiyolojik: string[];
  bitkiyeVerdigiZarar: string;
  uygulamaGuvenligi: string;
  kontrolZamani: string;
  ekBilgiIstegi?: string;
}

export interface CareGuide {
  sulama: string;
  isik: string;
  toprak: string;
  gubreleme: string;
  budama: string;
  sicaklik: string;
  nem: string;
  mevsimselBakim: string;
}

export interface VerifiedTreatmentResult {
  issueName: string;
  dogrulamaDurumu: 'Dogrulandi' | 'KismenDogrulandi' | 'Dogrulanamadi';
  ozet: string;
  ruhsaDurumu: string;
  dogrulanmisIlacNotu: string;
  kulturelVeBiyolojikOneriler: string[];
  uygulamaGuvenligi: string;
  kontrolTakvimi: string;
  kaynaklar: GroundedSource[];
  dogrulanmaTarihi: string;
}

export interface AnalysisResult {
  id: string;
  createdAt: string;
  scanTarget: ScanTarget;
  userNote?: string;
  photoId?: string;
  imageUrl?: string;
  imageDataUrl?: string; // local preview or offline fallback
  isPlantDetected: boolean;
  turkceAd: string;
  bilimselAd: string;
  aile: string;
  turVeyaAltTur: string;
  tanimaGuveni: 'Yüksek' | 'Orta' | 'Düşük';
  tanimaGuvenYuzdesi?: number | null; // AI görsel tahmin güveni (null when uncertain)
  gorselOzellikler: string[];
  kesinTeshisMumkunMu: boolean;
  ekFotoOnerisi: string[];
  benzerTurler: SimilarSpecies[];
  goruntuyleKesinlesemeyenler?: string[];
  genelSaglikDurumu: HealthStatusLabel;
  saglikOzeti: string;
  tespitEdilenSorunlar: DetectedIssue[];
  bakimRehberi: CareGuide;
  bakimIpuclari: string[];
  oncelikliAksiyonlar: string[];
  olasiNedenOzeti: string;
  genelKaynakNotu: string;
  verifiedTreatments?: Record<string, VerifiedTreatmentResult>;
  kaynaklar?: GroundedSource[];
}

export interface GrowthPhotoEntry {
  id: string;
  photoId?: string;
  date: string;
  imageUrl: string;
  scanTarget: ScanTarget;
  summary: string;
  comparisonNote?: string;
  visibleChanges?: string[];
  symptomTrend?: 'İyileşme Eğilimi' | 'Benzer Görünüm' | 'Belirti Artışı' | 'İlk Kayıt' | 'Değerlendirilemedi';
  appliedTreatment?: string;
  analysisId?: string;
}

export interface PlantRecord {
  id: string;
  nickname?: string;
  turkceAd: string;
  bilimselAd: string;
  aile: string;
  photoId?: string;
  imageUrl: string;
  firstScanDate: string;
  lastAnalysisDate: string;
  healthStatus: HealthStatusLabel;
  lastSummary: string;
  latestAnalysisId: string;
  diseaseHistory: Array<{
    date: string;
    name: string;
    category: string;
    severity: SeverityLevel;
    status: 'Aktif' | 'Takipte' | 'Gözlem Altında';
  }>;
  treatmentHistory: Array<{
    id: string;
    date: string;
    issueName: string;
    action: string;
    note?: string;
  }>;
  careGuide: CareGuide;
  careTips: string[];
  photos: GrowthPhotoEntry[];
  photoCount?: number;
}

export interface CareReminder {
  id: string;
  plantId?: string;
  plantName: string;
  type: 'Sulama' | 'Gübreleme' | 'Budama' | 'Kontrol' | 'İlaçlama / Bakım' | 'Toprak Değişimi';
  title: string;
  dueDate: string;
  frequencyDays: number;
  completed: boolean;
  lastCompletedAt?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  photoId?: string;
  imageUrl?: string;
  sources?: GroundedSource[];
  grounded?: boolean;
  verificationNote?: string;
  relatedPlantName?: string;
}

export interface DailyTip {
  date: string;
  season: string;
  title: string;
  content: string;
  sourceNote: string;
  sources?: GroundedSource[];
}

export interface AppSettings {
  userName: string;
  notificationsEnabled: boolean;
  blurCheckEnabled: boolean;
  autoSaveAnalyses: boolean;
  hasSeenWelcome: boolean;
}

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  firebaseAuthConfigured?: boolean;
  storageMode: string;
  timestamp: string;
}

export type AppTab = 'home' | 'plants' | 'scan' | 'assistant' | 'profile';

export type ViewMode = 'desktop' | 'mobile';
