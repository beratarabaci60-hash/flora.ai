import React, { useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Image as ImageIcon,
  ScanLine,
  Sprout,
  ChevronRight,
  Clock,
  CheckCircle2,
  Plus,
  RefreshCw,
  AlertCircle,
  WifiOff,
  Leaf,
  X,
} from 'lucide-react';
import type {
  AnalysisResult,
  AppSettings,
  CareReminder,
  DailyTip,
  PlantRecord,
  ViewMode,
} from '../types';
import { FloraLogo } from '../components/FloraLogo';
import { ViewModeToggle } from '../components/ViewModeToggle';
import { PWAInstallButton } from '../components/PWAInstallBanner';
import { formatShortTurkishDate } from '../lib/imageUtils';

interface HomeScreenProps {
  settings: AppSettings;
  plants: PlantRecord[];
  analyses: AnalysisResult[];
  reminders: CareReminder[];
  dailyTip: DailyTip | null;
  dailyTipError: string | null;
  dailyTipLoading: boolean;
  isOnline: boolean;
  geminiConfigured: boolean | null;
  onRefreshTip: () => void;
  onOpenScanner: (autoStartCamera?: boolean) => void;
  onPickGalleryFile: (file: File) => void;
  onOpenAnalysis: (analysis: AnalysisResult) => void;
  onOpenPlant: (plant: PlantRecord) => void;
  onOpenPlantsTab: () => void;
  onOpenProfileTab: () => void;
  onToggleReminder: (reminder: CareReminder) => void;
  onCreateReminder: (payload: Omit<CareReminder, 'id' | 'completed'>) => Promise<void>;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

const HOME_BANNER = '/src/assets/images/home_scanner_banner_1797773870945.jpg';

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  plants,
  analyses,
  reminders,
  dailyTip,
  dailyTipError,
  dailyTipLoading,
  isOnline,
  geminiConfigured,
  onRefreshTip,
  onOpenScanner,
  onPickGalleryFile,
  onOpenAnalysis,
  onOpenPlant,
  onOpenPlantsTab,
  onOpenProfileTab,
  onToggleReminder,
  onCreateReminder,
  viewMode,
  onChangeViewMode,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remPlantName, setRemPlantName] = useState('');
  const [remType, setRemType] = useState<CareReminder['type']>('Sulama');
  const [remDays, setRemDays] = useState(7);
  const [savingRem, setSavingRem] = useState(false);

  const activeReminders = reminders.filter((r) => !r.completed);
  const healthyCount = plants.filter((p) => p.healthStatus === 'Sağlıklı Görünüyor').length;
  const attentionCount = plants.filter(
    (p) =>
      p.healthStatus === 'Hafif Stres / Dikkat' ||
      p.healthStatus === 'Müdahale Önerilir' ||
      p.healthStatus === 'Acil İnceleme Gerekli'
  ).length;

  const greetingName = settings.userName.trim();

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remPlantName.trim()) return;
    setSavingRem(true);
    try {
      await onCreateReminder({
        plantName: remPlantName.trim(),
        title: remTitle.trim(),
        type: remType,
        frequencyDays: remDays,
        dueDate: new Date(Date.now() + remDays * 86400000).toISOString(),
      });
      setRemTitle('');
      setRemPlantName('');
      setRemDays(7);
      setShowAddReminder(false);
    } finally {
      setSavingRem(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-safe pb-nav-safe lg:pb-12">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flora-mobile-only-logo lg:hidden shrink-0">
            <FloraLogo size={38} withBackdrop />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[#90a894] truncate">
              {greetingName ? `Tekrar hoş geldin, ${greetingName}` : 'Doğanın akıllı yardımcısı'}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-[#f5f9f6] tracking-tight truncate">
              Merhaba, Flora AI’a hoş geldin
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ViewModeToggle
            viewMode={viewMode}
            onChange={onChangeViewMode}
            compact
            className="hidden sm:inline-flex"
          />

          <button
            type="button"
            onClick={() => setShowNotifications(true)}
            className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#122017] border border-white/[0.08] flex items-center justify-center text-[#dcebe0] hover:border-[#8ee068]/35 transition-colors cursor-pointer"
            aria-label="Bildirimler ve hatırlatmalar"
          >
            <Bell className="w-[18px] h-[18px]" />
            {activeReminders.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8ee068] text-[#07140a] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {activeReminders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfileTab}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1a2f1f] border border-[#8ee068]/30 flex items-center justify-center text-sm font-semibold text-[#c9f79e] hover:bg-[#223c28] transition-colors cursor-pointer"
            aria-label="Profil"
          >
            {greetingName ? greetingName.charAt(0).toUpperCase() : <Leaf className="w-[18px] h-[18px]" />}
          </button>
        </div>
      </header>

      {/* Alerts: Offline or missing server API key */}
      {!isOnline && (
        <div className="mb-4 rounded-2xl border border-amber-400/25 bg-amber-950/35 px-4 py-3 flex items-center gap-3 text-sm text-amber-200">
          <WifiOff className="w-5 h-5 shrink-0 text-amber-300" />
          <span>Çevrimdışı moddasınız. Kayıtlı bitkilerinizi görüntüleyebilirsiniz; yeni analizler internet gerektirir.</span>
        </div>
      )}

      {isOnline && geminiConfigured === false && (
        <div className="mb-4 rounded-2xl border border-amber-400/25 bg-amber-950/35 px-4 py-3 flex items-start gap-3 text-sm text-amber-100">
          <AlertCircle className="w-5 h-5 shrink-0 text-amber-300 mt-0.5" />
          <div>
            <strong className="font-semibold">Analiz servisi henüz yapılandırılmadı.</strong> Sunucuda{' '}
            <code className="font-mono text-xs bg-black/30 px-1.5 py-0.5 rounded">GEMINI_API_KEY</code>{' '}
            ortam değişkeni tanımlandığında canlı bitki tanıma, hastalık analizi ve Flora Asistan aktif olur.
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Dominant Plant Scan Card */}
        <section className="lg:col-span-7 relative overflow-hidden rounded-3xl border border-white/[0.1] min-h-[280px] flex flex-col justify-between p-5 sm:p-7">
          <img
            src={HOME_BANNER}
            alt="Taze bitki ve çiçek makro görünümü"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(8,19,12,0.52) 0%, rgba(7,17,11,0.78) 55%, rgba(6,14,9,0.96) 100%)',
            }}
          />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="max-w-md">
              <p className="text-xs font-medium text-[#b5f088] mb-1.5">
                Gerçek görüntü ve hastalık analizi
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight tracking-tight text-balance">
                Bitkini hemen tara, sağlığını koru
              </h2>
              <p className="text-sm text-[#c7d8ca] mt-2 leading-relaxed">
                Yaprak, çiçek, gövde, meyve veya sebze fotoğrafını çekerek türü ve olası sorunları bilimsel rehberlerle incele.
              </p>
            </div>
            <div className="hidden sm:block shrink-0">
              <PWAInstallButton compact />
            </div>
          </div>

          <div className="relative z-10 mt-6 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => onOpenScanner(false)}
              className="flex-1 h-12 rounded-2xl flora-cta font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap px-4"
            >
              <ScanLine className="w-[18px] h-[18px]" />
              <span>Bitkini Tanı</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenScanner(true)}
              className="flex-1 h-12 rounded-2xl bg-[#102116]/90 border border-[#8ee068]/35 text-[#eef7ef] hover:bg-[#162d1e] transition-colors font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap px-4 backdrop-blur-md"
            >
              <Camera className="w-[18px] h-[18px] text-[#8ee068]" />
              <span>Canlı Kamerayı Aç</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 h-12 rounded-2xl bg-black/50 border border-white/[0.16] text-[#eef7ef] hover:bg-black/65 transition-colors font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap px-4 backdrop-blur-md"
            >
              <ImageIcon className="w-[18px] h-[18px] text-[#b9d4bd]" />
              <span>Galeriden Seç</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPickGalleryFile(file);
              e.target.value = '';
            }}
          />
        </section>

        {/* Right Column: Health Summary & Daily Tip */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Health Overview */}
          <section className="flora-card rounded-3xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#f5f9f6]">Bitki Sağlık Durumları</h3>
              <button
                type="button"
                onClick={onOpenPlantsTab}
                className="text-xs font-medium text-[#8ee068] hover:text-[#b1f28f] inline-flex items-center gap-0.5"
              >
                <span>Tümü</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-white/[0.07] text-center">
              <div className="px-2">
                <div className="text-2xl font-bold text-[#f5f9f6] tabular-nums">{plants.length}</div>
                <div className="text-xs text-[#91a696] mt-0.5">Kayıtlı Bitki</div>
              </div>
              <div className="px-2">
                <div className="text-2xl font-bold text-[#8ee068] tabular-nums">{healthyCount}</div>
                <div className="text-xs text-[#91a696] mt-0.5">Sağlıklı</div>
              </div>
              <div className="px-2">
                <div className="text-2xl font-bold text-amber-300 tabular-nums">{attentionCount}</div>
                <div className="text-xs text-[#91a696] mt-0.5">Takip Gerekli</div>
              </div>
            </div>
          </section>

          {/* Daily Plant Care Tip */}
          <section className="flora-card rounded-3xl p-5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="text-base font-semibold text-[#f5f9f6]">Günün Bitki Bakım Önerisi</h3>
                <button
                  type="button"
                  onClick={onRefreshTip}
                  disabled={dailyTipLoading || !isOnline}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#9ab0a0] hover:text-white hover:bg-white/[0.06] disabled:opacity-40 transition-colors"
                  aria-label="Öneriyi yenile"
                >
                  <RefreshCw className={`w-4 h-4 ${dailyTipLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {dailyTip ? (
                <>
                  <p className="text-xs text-[#8ee068] mb-1">
                    {dailyTip.season} · {formatShortTurkishDate(dailyTip.date)}
                  </p>
                  <h4 className="text-[15px] font-semibold text-[#eef7ef] mb-1.5">{dailyTip.title}</h4>
                  <p className="text-sm text-[#bccdbf] leading-relaxed">{dailyTip.content}</p>
                  <p className="text-xs text-[#7f9484] mt-3">{dailyTip.sourceNote}</p>
                </>
              ) : dailyTipLoading ? (
                <p className="text-sm text-[#95aa9a]">Mevsime uygun bakım önerisi hazırlanıyor...</p>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-[#9eb2a3] leading-relaxed">
                    {dailyTipError || 'Günün bakım önerisini yüklemek için yenile simgesine dokunun.'}
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* My Plants Preview */}
      <section className="mt-7">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-lg font-semibold text-[#f5f9f6]">Bitkilerim</h3>
          <button
            type="button"
            onClick={onOpenPlantsTab}
            className="text-xs font-medium text-[#8ee068] hover:text-[#b1f28f] inline-flex items-center gap-0.5"
          >
            <span>Tümünü Gör</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {plants.length === 0 ? (
          <div className="flora-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#182d1e] flex items-center justify-center text-[#8ee068] shrink-0">
                <Sprout className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-[#f5f9f6]">Henüz kayıtlı bitkiniz yok</h4>
                <p className="text-sm text-[#96ab9b] mt-0.5">
                  İlk bitkinizi tarayıp kaydettiğinizde sağlık ve bakım geçmişi burada takip edilir.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenScanner(false)}
              className="px-5 py-2.5 rounded-xl bg-[#1a2f1f] border border-[#8ee068]/35 text-[#dff2d8] text-sm font-medium hover:bg-[#233e29] whitespace-nowrap shrink-0"
            >
              İlk Bitkiyi Tara
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {plants.slice(0, 4).map((plant) => (
              <button
                key={plant.id}
                type="button"
                onClick={() => onOpenPlant(plant)}
                className="flora-card-interactive rounded-2xl overflow-hidden text-left flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-[#101e15] overflow-hidden">
                  {plant.imageUrl ? (
                    <img
                      src={plant.imageUrl}
                      alt={plant.turkceAd}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#55705c]">
                      <Leaf className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="font-semibold text-sm text-[#f5f9f6] truncate">
                    {plant.nickname || plant.turkceAd}
                  </div>
                  <div className="text-xs italic text-[#8ca191] truncate">{plant.bilimselAd}</div>
                  <div className="text-xs text-[#9be874] mt-1.5 truncate">{plant.healthStatus}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Bottom 2-Column Row: Care Reminders & Recent Analyses */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Reminders */}
        <section className="flora-card rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-[#f5f9f6]">Bakım Hatırlatmaları</h3>
            <button
              type="button"
              onClick={() => setShowAddReminder(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182c1d] border border-[#8ee068]/25 text-xs font-medium text-[#b8f091] hover:bg-[#203926]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ekle</span>
            </button>
          </div>

          {reminders.length === 0 ? (
            <p className="text-sm text-[#92a797] py-4">
              Henüz bakım hatırlatması oluşturmadınız. Sulama, gübreleme veya hastalık kontrolü için hatırlatma ekleyebilirsiniz.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {reminders.slice(0, 5).map((r) => (
                <li key={r.id} className="py-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleReminder(r)}
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      r.completed
                        ? 'bg-[#8ee068] text-[#07150a]'
                        : 'border border-[#617866] text-transparent hover:border-[#8ee068]'
                    }`}
                    aria-label={r.completed ? 'Tamamlandı olarak işaretle' : 'Tamamla'}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-medium truncate ${
                        r.completed ? 'line-through text-[#6e8273]' : 'text-[#eef7ef]'
                      }`}
                    >
                      {r.title}
                    </div>
                    <div className="text-xs text-[#899e8e] truncate">
                      {r.plantName} · {r.type} · {formatShortTurkishDate(r.dueDate)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Analyses */}
        <section className="flora-card rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-[#f5f9f6]">Son Analizler</h3>
            <span className="text-xs text-[#899e8e] tabular-nums">{analyses.length} kayıt</span>
          </div>

          {analyses.length === 0 ? (
            <p className="text-sm text-[#92a797] py-4">
              Henüz tamamlanmış bir analiz bulunmuyor. Gerçek bitki fotoğrafı taradığınızda sonuçlarınız burada listelenir.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {analyses.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onOpenAnalysis(item)}
                    className="w-full py-3 flex items-center gap-3 text-left hover:bg-white/[0.025] rounded-xl px-1 -mx-1 transition-colors"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#101d15] shrink-0">
                      {item.imageUrl || item.imageDataUrl ? (
                        <img
                          src={item.imageUrl || item.imageDataUrl}
                          alt={item.turkceAd}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#55705c]">
                          <Leaf className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#f5f9f6] truncate">
                        {item.turkceAd}
                      </div>
                      <div className="text-xs text-[#8fa594] truncate">
                        {item.genelSaglikDurumu} · {formatShortTurkishDate(item.createdAt)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#708575] shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Notifications Drawer */}
      {showNotifications && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flora-card w-full max-w-md rounded-3xl p-6 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-[#f5f9f6]">Bildirimler ve Hatırlatmalar</h3>
              <button
                type="button"
                onClick={() => setShowNotifications(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#9ab0a0] hover:bg-white/[0.08]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 space-y-3">
              {activeReminders.length === 0 ? (
                <p className="text-sm text-[#95aa9a] py-6 text-center">
                  Şu anda bekleyen bir bakım hatırlatması yok.
                </p>
              ) : (
                activeReminders.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 flex items-center gap-3"
                  >
                    <Clock className="w-4 h-4 text-[#8ee068] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[#f5f9f6] truncate">{r.title}</div>
                      <div className="text-xs text-[#8fa594]">
                        {r.plantName} · {formatShortTurkishDate(r.dueDate)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleReminder(r)}
                      className="text-xs font-medium text-[#9be874] px-2.5 py-1.5 rounded-lg bg-[#1a2f1f]"
                    >
                      Tamam
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Reminder Modal */}
      {showAddReminder && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleSaveReminder} className="flora-card w-full max-w-md rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#f5f9f6]">Yeni Bakım Hatırlatması</h3>
              <button
                type="button"
                onClick={() => setShowAddReminder(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#9ab0a0] hover:bg-white/[0.08]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-[#9cb0a0] mb-1.5">Bitki Adı</label>
              <input
                type="text"
                required
                value={remPlantName}
                onChange={(e) => setRemPlantName(e.target.value)}
                placeholder="Örn. Gül, Monstera, Domates"
                list="saved-plants-list"
                className="w-full h-11 rounded-xl bg-[#0d1811] border border-white/[0.12] px-3.5 text-sm text-white focus:outline-none focus:border-[#8ee068]"
              />
              <datalist id="saved-plants-list">
                {plants.map((p) => (
                  <option key={p.id} value={p.nickname || p.turkceAd} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-[#9cb0a0] mb-1.5">Hatırlatma Başlığı</label>
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Örn. Sabah sulaması veya yaprak kontrolü"
                className="w-full h-11 rounded-xl bg-[#0d1811] border border-white/[0.12] px-3.5 text-sm text-white focus:outline-none focus:border-[#8ee068]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9cb0a0] mb-1.5">Bakım Türü</label>
                <select
                  value={remType}
                  onChange={(e) => setRemType(e.target.value as CareReminder['type'])}
                  className="w-full h-11 rounded-xl bg-[#0d1811] border border-white/[0.12] px-3 text-sm text-white focus:outline-none focus:border-[#8ee068]"
                >
                  <option value="Sulama">Sulama</option>
                  <option value="Gübreleme">Gübreleme</option>
                  <option value="Budama">Budama</option>
                  <option value="Kontrol">Kontrol</option>
                  <option value="İlaçlama / Bakım">İlaçlama / Bakım</option>
                  <option value="Toprak Değişimi">Toprak Değişimi</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9cb0a0] mb-1.5">Sıklık (gün)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={remDays}
                  onChange={(e) => setRemDays(Math.max(1, Number(e.target.value) || 7))}
                  className="w-full h-11 rounded-xl bg-[#0d1811] border border-white/[0.12] px-3 text-sm text-white tabular-nums focus:outline-none focus:border-[#8ee068]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingRem}
              className="w-full h-12 rounded-xl flora-cta font-semibold text-sm disabled:opacity-60"
            >
              {savingRem ? 'Kaydediliyor...' : 'Hatırlatmayı Kaydet'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
