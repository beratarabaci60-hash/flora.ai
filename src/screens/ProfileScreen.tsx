import React, { useState } from 'react';
import {
  UserRound,
  Bell,
  Clock,
  Sprout,
  History,
  Settings,
  Shield,
  Camera,
  Database,
  Info,
  Download,
  Trash2,
  ChevronRight,
  Check,
  X,
} from 'lucide-react';
import type {
  AnalysisResult,
  AppSettings,
  CareReminder,
  PlantRecord,
  ServerHealth,
  ViewMode,
} from '../types';
import { FloraLogo } from '../components/FloraLogo';
import { ViewModeToggle } from '../components/ViewModeToggle';
import { PWAInstallButton } from '../components/PWAInstallBanner';
import { formatShortTurkishDate } from '../lib/imageUtils';

interface ProfileScreenProps {
  userEmail: string;
  settings: AppSettings;
  plants: PlantRecord[];
  analyses: AnalysisResult[];
  reminders: CareReminder[];
  health: ServerHealth | null;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenPlantsTab: () => void;
  onOpenAnalysis: (a: AnalysisResult) => void;
  onOpenWelcome: () => void;
  onToggleReminder: (r: CareReminder) => void;
  onDeleteReminder: (id: string) => void;
  onExportData: () => Promise<void>;
  onResetAllData: () => Promise<void>;
  onSignOut: () => Promise<void>;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

type ModalKey =
  | null
  | 'profile'
  | 'notifications'
  | 'reminders'
  | 'history'
  | 'settings'
  | 'privacy'
  | 'camera'
  | 'data'
  | 'about';

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  userEmail,
  settings,
  plants,
  analyses,
  reminders,
  health,
  onUpdateSettings,
  onOpenPlantsTab,
  onOpenAnalysis,
  onOpenWelcome,
  onToggleReminder,
  onDeleteReminder,
  onExportData,
  onResetAllData,
  onSignOut,
  viewMode,
  onChangeViewMode,
}) => {
  const [modal, setModal] = useState<ModalKey>(null);
  const [nameDraft, setNameDraft] = useState(settings.userName);
  const [camPermStatus, setCamPermStatus] = useState<string>('Kontrol edilmedi');
  const [resetting, setResetting] = useState(false);

  const checkCameraPermission = async () => {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
        setCamPermStatus(
          res.state === 'granted'
            ? 'İzin verildi'
            : res.state === 'denied'
              ? 'Reddedildi (Ayarlar > Safari > Kamera üzerinden açın)'
              : 'Henüz sorulmadı (Tarayıcı açıldığında istenecek)'
        );
      } else {
        setCamPermStatus(
          'iOS Safari izin durumunu önceden raporlamaz; canlı kamerayı açtığınızda izin istenir.'
        );
      }
    } catch {
      setCamPermStatus('Tarayıcı bu sorguyu desteklemiyor. Kamerayı açarak test edebilirsiniz.');
    }
  };

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      onUpdateSettings({ ...settings, notificationsEnabled: false });
      return;
    }
    const perm = await Notification.requestPermission();
    onUpdateSettings({ ...settings, notificationsEnabled: perm === 'granted' });
  };

  const handleExport = async () => {
    await onExportData();
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await onResetAllData();
      setModal(null);
    } finally {
      setResetting(false);
    }
  };

  const menuItems: Array<{
    key: Exclude<ModalKey, null> | 'plants';
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'profile', label: 'Profilim', subtitle: settings.userName || 'İsim ekle', icon: UserRound },
    {
      key: 'notifications',
      label: 'Bildirimler',
      subtitle: settings.notificationsEnabled ? 'Açık' : 'Kapalı',
      icon: Bell,
    },
    {
      key: 'reminders',
      label: 'Bakım Hatırlatmaları',
      subtitle: `${reminders.filter((r) => !r.completed).length} aktif hatırlatma`,
      icon: Clock,
    },
    {
      key: 'plants',
      label: 'Kayıtlı Bitkiler',
      subtitle: `${plants.length} bitki`,
      icon: Sprout,
    },
    {
      key: 'history',
      label: 'Analiz Geçmişim',
      subtitle: `${analyses.length} analiz kaydı`,
      icon: History,
    },
    {
      key: 'settings',
      label: 'Uygulama Ayarları',
      subtitle: 'Bulanıklık uyarısı ve tercihler',
      icon: Settings,
    },
    {
      key: 'privacy',
      label: 'Gizlilik',
      subtitle: 'Veri işleme ve fotoğraf güvenliği',
      icon: Shield,
    },
    {
      key: 'camera',
      label: 'Kamera İzinleri',
      subtitle: 'iPhone Safari kamera kurulumu',
      icon: Camera,
    },
    {
      key: 'data',
      label: 'Veri Yönetimi',
      subtitle: 'Yedek indir veya tüm verileri sil',
      icon: Database,
    },
    {
      key: 'about',
      label: 'Hakkında',
      subtitle: 'Flora AI · Doğanın akıllı yardımcısı',
      icon: Info,
    },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-safe pb-nav-safe lg:pb-12">
      <header className="py-4">
        <h1 className="text-2xl font-bold text-[#f5f9f6] tracking-tight">Profil ve Ayarlar</h1>
      </header>

      {/* Profile Header Card */}
      <section className="flora-card rounded-3xl p-5 flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-4 min-w-0">
          <FloraLogo size={54} withBackdrop />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#f5f9f6] truncate">
              {settings.userName || 'Flora AI Kullanıcısı'}
            </h2>
            <p className="text-xs text-[#a5bba9] truncate">{userEmail}</p>
            <p className="text-[11px] text-[#8ea393] truncate">
              {plants.length} bitki · {analyses.length} analiz ·{' '}
              {health?.geminiConfigured ? 'Analiz servisi hazır' : 'API anahtarı bekleniyor'}
            </p>
          </div>
        </div>
        <div className="hidden sm:block shrink-0">
          <PWAInstallButton compact />
        </div>
      </section>

      {/* Mobile PWA install block */}
      <div className="sm:hidden mb-5">
        <div className="flora-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[#f5f9f6]">iPhone’a Uygulama Olarak Kur</div>
            <div className="text-xs text-[#8ea393]">Safari çubuğu olmadan tam ekran</div>
          </div>
          <PWAInstallButton compact />
        </div>
      </div>

      {/* Appearance / View Mode Card */}
      <section className="flora-card rounded-3xl p-4 sm:p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-[#f5f9f6]">Ekran Görünümü</div>
          <div className="text-xs text-[#8ea393] mt-0.5">
            Telefon çerçevesi veya geniş PC görünümü arasında geçiş yapın
          </div>
        </div>
        <ViewModeToggle viewMode={viewMode} onChange={onChangeViewMode} className="w-full sm:w-48" />
      </section>

      {/* Categorized Menu Groups */}
      <div className="space-y-5">
        {[
          {
            title: 'Hesap ve Takip',
            keys: ['profile', 'plants', 'history', 'reminders'] as Array<Exclude<ModalKey, null> | 'plants'>,
          },
          {
            title: 'Uygulama ve İzinler',
            keys: ['notifications', 'settings', 'camera'] as Array<Exclude<ModalKey, null> | 'plants'>,
          },
          {
            title: 'Gizlilik ve Veri',
            keys: ['privacy', 'data', 'about'] as Array<Exclude<ModalKey, null> | 'plants'>,
          },
        ].map((group) => (
          <div key={group.title} className="space-y-2">
            <h3 className="px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#778f7d]">
              {group.title}
            </h3>
            <section className="flora-card rounded-3xl overflow-hidden divide-y divide-white/[0.06]">
              {group.keys.map((key) => {
                const item = menuItems.find((m) => m.key === key);
                if (!item) return null;
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      if (item.key === 'plants') {
                        onOpenPlantsTab();
                      } else {
                        setModal(item.key);
                        if (item.key === 'camera') checkCameraPermission();
                        if (item.key === 'profile') setNameDraft(settings.userName);
                      }
                    }}
                    className="w-full px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-white/[0.035] transition-colors cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#16291c] border border-[#8ee068]/15 flex items-center justify-center text-[#8ee068] shrink-0 group-hover:border-[#8ee068]/35 transition-colors">
                      <Icon className="w-[17px] h-[17px]" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-[#f5f9f6]">{item.label}</span>
                      <span className="block text-xs text-[#889e8d] truncate">{item.subtitle}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#6d8272] group-hover:text-[#9be874] shrink-0 transition-colors" />
                  </button>
                );
              })}
            </section>
          </div>
        ))}
      </div>

      {/* Sign Out Button */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => {
            onSignOut();
          }}
          className="w-full h-12 rounded-2xl border border-white/[0.1] bg-[#101c14] text-sm font-medium text-rose-200 hover:bg-rose-950/35 transition-colors"
        >
          Hesaptan Çıkış Yap
        </button>
      </div>

      {/* Modals */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/72 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flora-card w-full max-w-md rounded-3xl p-6 max-h-[82vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#f5f9f6]">
                {menuItems.find((m) => m.key === modal)?.label}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#9ab0a0] hover:bg-white/[0.08]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modal === 'profile' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-[#9cb2a1] mb-1.5">Adınız (isteğe bağlı)</label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Örn. Berat"
                    className="w-full h-11 rounded-xl bg-[#0d1811] border border-white/[0.12] px-3.5 text-sm text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ ...settings, userName: nameDraft.trim() });
                    setModal(null);
                  }}
                  className="w-full h-12 rounded-xl flora-cta font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>Kaydet</span>
                </button>
              </div>
            )}

            {modal === 'notifications' && (
              <div className="space-y-3 text-sm text-[#cddccf]">
                <p className="leading-relaxed">
                  Sulama ve bakım hatırlatmaları için tarayıcı bildirim iznini buradan yönetebilirsiniz.
                </p>
                <button
                  type="button"
                  onClick={requestNotificationPermission}
                  className="w-full h-12 rounded-xl flora-cta font-semibold text-sm"
                >
                  {settings.notificationsEnabled ? 'Bildirim İzni Verildi' : 'Bildirimlere İzin Ver'}
                </button>
              </div>
            )}

            {modal === 'reminders' && (
              <div className="space-y-2">
                {reminders.length === 0 ? (
                  <p className="text-sm text-[#95aa9a]">Henüz kayıtlı hatırlatma yok.</p>
                ) : (
                  reminders.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleReminder(r)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className={`text-sm font-medium truncate ${r.completed ? 'line-through text-[#6f8474]' : 'text-white'}`}>
                          {r.title}
                        </div>
                        <div className="text-xs text-[#8ea393]">
                          {r.plantName} · {formatShortTurkishDate(r.dueDate)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(r.id)}
                        className="text-rose-300 p-2 hover:bg-rose-950/40 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {modal === 'history' && (
              <div className="space-y-2">
                {analyses.length === 0 ? (
                  <p className="text-sm text-[#95aa9a]">Henüz analiz geçmişi bulunmuyor.</p>
                ) : (
                  analyses.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setModal(null);
                        onOpenAnalysis(a);
                      }}
                      className="w-full rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 flex items-center gap-3 text-left hover:bg-white/[0.06]"
                    >
                      {a.imageUrl && (
                        <img
                          src={a.imageUrl}
                          alt={a.turkceAd}
                          className="w-11 h-11 rounded-lg object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white truncate">{a.turkceAd}</div>
                        <div className="text-xs text-[#8ea393] truncate">
                          {a.genelSaglikDurumu} · {formatShortTurkishDate(a.createdAt)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#708575]" />
                    </button>
                  ))
                )}
              </div>
            )}

            {modal === 'settings' && (
              <div className="space-y-4 text-sm">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span>
                    <span className="block font-medium text-white">Bulanıklık Uyarısı</span>
                    <span className="block text-xs text-[#8ea393]">
                      Çekilen fotoğraf bulanıksa analiz öncesi uyar.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.blurCheckEnabled}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, blurCheckEnabled: e.target.checked })
                    }
                    className="w-5 h-5 accent-[#7dd857]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setModal(null);
                    onOpenWelcome();
                  }}
                  className="w-full h-11 rounded-xl bg-[#16291c] border border-white/[0.1] text-sm text-[#e1efe3]"
                >
                  Karşılama Ekranını Tekrar Göster
                </button>
              </div>
            )}

            {modal === 'privacy' && (
              <div className="text-sm text-[#cddccf] space-y-2.5 leading-relaxed">
                <p>
                  Fotoğraflarınız yalnızca bitki tanıma, hastalık analizi ve gelişim karşılaştırması için sunucuya gönderilir.
                </p>
                <p>
                  Yapay zekâ API anahtarları yalnızca sunucu tarafında tutulur; tarayıcıya veya uygulama arayüzüne asla aktarılmaz.
                </p>
                <p>
                  Kayıtlı bitkilerinizi ve fotoğraflarınızı istediğiniz zaman Veri Yönetimi menüsünden dışa aktarabilir veya tamamen silebilirsiniz.
                </p>
              </div>
            )}

            {modal === 'camera' && (
              <div className="text-sm text-[#cddccf] space-y-3 leading-relaxed">
                <div className="rounded-xl bg-[#0e1912] border border-white/[0.08] p-3">
                  <div className="text-xs text-[#8ea393]">Mevcut İzin Durumu</div>
                  <div className="font-medium text-white mt-0.5">{camPermStatus}</div>
                </div>
                <p className="text-xs text-[#a5bba9]">
                  iPhone Safari veya Ana Ekran uygulamasında kamera açılmıyorsa:
                </p>
                <ol className="list-decimal pl-5 text-xs space-y-1 text-[#c6d8c9]">
                  <li>Uygulamanın HTTPS üzerinden açıldığını doğrulayın.</li>
                  <li>Safari adres çubuğundaki <strong>aA</strong> &rarr; Web Sitesi Ayarları &rarr; Kamera seçeneğini <strong>İzin Ver</strong> yapın.</li>
                  <li>iOS Ayarlar &rarr; Safari &rarr; Kamera bölümünü kontrol edin.</li>
                </ol>
              </div>
            )}

            {modal === 'data' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleExport}
                  className="w-full h-12 rounded-xl bg-[#162b1c] border border-[#8ee068]/30 text-[#dcf4d3] font-medium text-sm inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4 text-[#8ee068]" />
                  <span>Tüm Verileri JSON Olarak İndir</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={resetting}
                  className="w-full h-12 rounded-xl bg-rose-950/50 border border-rose-400/35 text-rose-200 font-medium text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{resetting ? 'Siliniyor...' : 'Tüm Kayıtları Kalıcı Olarak Sil'}</span>
                </button>
              </div>
            )}

            {modal === 'about' && (
              <div className="text-sm text-[#cddccf] space-y-2.5 leading-relaxed">
                <div className="flex items-center gap-3 pb-2">
                  <FloraLogo size={44} withBackdrop />
                  <div>
                    <div className="font-bold text-white">Flora AI</div>
                    <div className="text-xs text-[#9be874]">Doğanın akıllı yardımcısı</div>
                  </div>
                </div>
                <p className="text-xs text-[#a5bba9]">
                  Canlı kamera ile bitki tanıma, hastalık ve zararlı analizi, Google Search ile bilimsel kaynak doğrulaması ve Türkçe bitki bakım asistanı sunan iPhone uyumlu PWA uygulaması.
                </p>
                <p className="text-xs text-[#8ea393]">
                  Uyarı: Flora AI karar destek ve eğitim amaçlıdır. Tarımsal ilaçlama veya ticari ürün kullanımından önce mutlaka güncel T.C. Tarım ve Orman Bakanlığı BKÜ kayıtlarını ve uzman ziraat mühendisini esas alın.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
