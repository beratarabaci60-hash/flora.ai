import React, { useState } from 'react';
import {
  ArrowLeft,
  Share2,
  Leaf,
  Search,
  Lightbulb,
  Check,
  AlertTriangle,
  ShieldCheck,
  ExternalLink,
  Loader2,
  Droplets,
  Sun,
  Layers,
  Thermometer,
  Sprout,
  Scissors,
  Wind,
  CalendarDays,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
} from 'lucide-react';
import type { AnalysisResult, DetectedIssue, VerifiedTreatmentResult } from '../types';
import { SCAN_TARGET_LABELS } from '../types';
import { floraApi } from '../lib/api';
import { formatTurkishDate } from '../lib/imageUtils';

interface AnalysisResultScreenProps {
  analysis: AnalysisResult;
  isSaved: boolean;
  onSaveToPlants: (analysis: AnalysisResult) => Promise<void>;
  onOpenSavedPlant: () => void;
  onAskAssistant: (prompt: string) => void;
  onUpdateAnalysis: (updated: AnalysisResult) => void;
  onBack: () => void;
}

const CARE_SECTIONS = [
  { key: 'sulama', label: 'Sulama', icon: Droplets, color: 'text-sky-400' },
  { key: 'isik', label: 'Güneş ve Işık', icon: Sun, color: 'text-amber-300' },
  { key: 'toprak', label: 'Toprak', icon: Layers, color: 'text-amber-600' },
  { key: 'gubreleme', label: 'Gübre', icon: Sprout, color: 'text-[#8ee068]' },
  { key: 'budama', label: 'Budama', icon: Scissors, color: 'text-emerald-300' },
  { key: 'sicaklik', label: 'Sıcaklık', icon: Thermometer, color: 'text-rose-400' },
  { key: 'nem', label: 'Nem', icon: Wind, color: 'text-cyan-300' },
  { key: 'mevsimselBakim', label: 'Mevsimsel Bakım', icon: CalendarDays, color: 'text-lime-300' },
] as const;

const SEVERITY_LABELS: Record<string, { label: string; className: string }> = {
  yok: { label: 'Sorun yok', className: 'text-[#8ee068]' },
  dusuk: { label: 'Düşük', className: 'text-[#b5ee84]' },
  orta: { label: 'Orta', className: 'text-amber-300' },
  yuksek: { label: 'Yüksek', className: 'text-rose-400' },
  belirsiz: { label: 'Belirsiz', className: 'text-slate-300' },
};

export const AnalysisResultScreen: React.FC<AnalysisResultScreenProps> = ({
  analysis,
  isSaved,
  onSaveToPlants,
  onOpenSavedPlant,
  onAskAssistant,
  onUpdateAnalysis,
  onBack,
}) => {
  const [activeView, setActiveView] = useState<'summary' | 'care' | 'issues'>('summary');
  const [saving, setSaving] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<Record<string, string>>({});
  const [shareToast, setShareToast] = useState<string | null>(null);

  const photoSrc = analysis.imageUrl || analysis.imageDataUrl || '';

  const handleShare = async () => {
    const shareText = `Flora AI Analizi: ${analysis.turkceAd} (${analysis.bilimselAd}) - Durum: ${analysis.genelSaglikDurumu}. ${analysis.saglikOzeti}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Flora AI – ${analysis.turkceAd}`, text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
        setShareToast('Analiz özeti panoya kopyalandı.');
        setTimeout(() => setShareToast(null), 2600);
      }
    } catch {
      // User canceled share dialog
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveToPlants(analysis);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyIssue = async (issue: DetectedIssue) => {
    setVerifyingId(issue.id);
    setVerifyError((prev) => ({ ...prev, [issue.id]: '' }));
    try {
      const verified: VerifiedTreatmentResult = await floraApi.verifyTreatment({
        plantName: analysis.turkceAd,
        scientificName: analysis.bilimselAd,
        issueName: issue.ad,
        issueCategory: issue.kategori,
      });
      onUpdateAnalysis({
        ...analysis,
        verifiedTreatments: {
          ...(analysis.verifiedTreatments || {}),
          [issue.id]: verified,
        },
      });
    } catch (err) {
      setVerifyError((prev) => ({
        ...prev,
        [issue.id]: (err as Error).message || 'Bilimsel doğrulama şu anda yapılamadı.',
      }));
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flora-bg-mesh pb-nav-safe lg:pb-12 pt-safe">
      {/* Sticky top bar matching mockup screen #3 */}
      <header className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#07100a]/88 backdrop-blur-xl border-b border-white/[0.06]">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full flex items-center justify-center text-[#dcebe0] hover:bg-white/[0.08]"
          aria-label="Geri dön"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-semibold text-[#f5f9f6]">
          {activeView === 'care' ? 'Bakım Rehberi' : 'Analiz Sonucu'}
        </h1>
        <button
          type="button"
          onClick={handleShare}
          className="w-10 h-10 rounded-full flex items-center justify-center text-[#dcebe0] hover:bg-white/[0.08]"
          aria-label="Paylaş"
        >
          <Share2 className="w-5 h-5" />
        </button>
      </header>

      {shareToast && (
        <div className="max-w-2xl mx-auto px-4 pt-3">
          <div className="rounded-xl bg-[#1a3320] border border-[#8ee068]/30 px-3.5 py-2 text-xs text-[#dcf4d3] text-center">
            {shareToast}
          </div>
        </div>
      )}

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Plant Identity Card matching mockup screen #3 */}
        <section className="flora-card rounded-3xl p-4 sm:p-5 flex items-center gap-4">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-[#101e15] shrink-0 border border-white/[0.08]">
            {photoSrc ? (
              <img
                src={photoSrc}
                alt={analysis.turkceAd}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#55705c]">
                <Leaf className="w-8 h-8" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold text-[#f5f9f6] leading-tight truncate">
              {analysis.turkceAd}
            </h2>
            <p className="text-sm italic text-[#b2c7b5] truncate mt-0.5">{analysis.bilimselAd}</p>
            <p className="text-xs text-[#8ea393] mt-1">
              {analysis.aile} · {SCAN_TARGET_LABELS[analysis.scanTarget]}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="font-semibold text-[#9be874]">
                {analysis.tanimaGuvenYuzdesi != null
                  ? `%${Math.round(analysis.tanimaGuvenYuzdesi)} Görsel Güven`
                  : `${analysis.tanimaGuveni} Görsel Güven`}
              </span>
              <span aria-hidden="true" className="text-[#5c7261]">·</span>
              <span className="text-[#dcebe0]">{analysis.genelSaglikDurumu}</span>
            </div>
          </div>
        </section>

        {/* Sub-navigation Segmented Tabs matching mockup screen #4 */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#101b14] border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setActiveView('summary')}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
              activeView === 'summary'
                ? 'bg-[#1f3a25] text-[#f5f9f6] border border-[#8ee068]/30'
                : 'text-[#92a797] hover:text-white'
            }`}
          >
            Genel Özet
          </button>
          <button
            type="button"
            onClick={() => setActiveView('issues')}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
              activeView === 'issues'
                ? 'bg-[#1f3a25] text-[#f5f9f6] border border-[#8ee068]/30'
                : 'text-[#92a797] hover:text-white'
            }`}
          >
            Hastalık & Tedavi ({analysis.tespitEdilenSorunlar.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('care')}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
              activeView === 'care'
                ? 'bg-[#1f3a25] text-[#f5f9f6] border border-[#8ee068]/30'
                : 'text-[#92a797] hover:text-white'
            }`}
          >
            Bakım Rehberi
          </button>
        </div>

        {/* Non-plant warning */}
        {!analysis.isPlantDetected && (
          <div className="rounded-2xl border border-amber-400/35 bg-amber-950/40 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-100 leading-relaxed">
              Fotoğrafta net bir bitki tespit edilemedi. Lütfen bitkinin yaprağı, çiçeği veya gövdesini yakından ve aydınlık bir ortamda yeniden çekin.
            </div>
          </div>
        )}

        {/* Uncertainty notice */}
        {analysis.isPlantDetected && !analysis.kesinTeshisMumkunMu && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-950/30 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-amber-200 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Kesin tür / teşhis için ek fotoğraf öneriliyor</span>
            </div>
            {analysis.ekFotoOnerisi.length > 0 && (
              <ul className="space-y-1 text-xs text-amber-100/90 list-disc pl-5">
                {analysis.ekFotoOnerisi.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            )}
            {analysis.benzerTurler.length > 0 && (
              <div className="pt-2 border-t border-amber-400/15 space-y-1.5">
                <p className="text-xs font-medium text-amber-200">Benzer olası türler:</p>
                {analysis.benzerTurler.map((sp, i) => (
                  <p key={i} className="text-xs text-amber-100/85">
                    <strong className="text-white">{sp.turkceAd}</strong> ({sp.bilimselAd}) — {sp.ayirtEdiciOzellik}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 1: SUMMARY (matching mockup screen #3) */}
        {activeView === 'summary' && (
          <div className="space-y-4">
            {/* Durum Analizi */}
            <section className="flora-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <Leaf className="w-5 h-5 text-[#8ee068]" />
                <h3 className="text-base font-semibold text-[#f5f9f6]">Durum Analizi</h3>
              </div>
              <p className="text-sm text-[#d4e3d6] leading-relaxed">{analysis.saglikOzeti}</p>

              {analysis.gorselOzellikler.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06]">
                  <p className="text-xs font-medium text-[#92a797] mb-1.5">
                    Tanımayı destekleyen görsel özellikler:
                  </p>
                  <ul className="space-y-1 text-xs text-[#bdd0c0] list-disc pl-4">
                    {analysis.gorselOzellikler.map((feat, i) => (
                      <li key={i}>{feat}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Olası Neden */}
            <section className="flora-card rounded-3xl p-5 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <Search className="w-5 h-5 text-fuchsia-300" />
                <h3 className="text-base font-semibold text-[#f5f9f6]">Olası Neden</h3>
              </div>
              <p className="text-sm text-[#d4e3d6] leading-relaxed">{analysis.olasiNedenOzeti}</p>
            </section>

            {/* Önerilen Çözüm */}
            <section className="flora-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <Lightbulb className="w-5 h-5 text-amber-300" />
                <h3 className="text-base font-semibold text-[#f5f9f6]">Önerilen Çözüm</h3>
              </div>
              <ul className="space-y-2.5">
                {analysis.oncelikliAksiyonlar.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-[#d9e7db] leading-relaxed">
                    <Check className="w-4 h-4 text-[#8ee068] shrink-0 mt-1" strokeWidth={2.5} />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Non-visual diagnostic limitations */}
            {analysis.goruntuyleKesinlesemeyenler && analysis.goruntuyleKesinlesemeyenler.length > 0 && (
              <section className="rounded-2xl bg-amber-950/28 border border-amber-400/20 p-4 space-y-2 text-xs text-amber-100 leading-relaxed">
                <div className="flex items-center gap-2 font-semibold text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Yalnızca fotoğraftan kesinleşemeyen durumlar</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-amber-100/90">
                  {analysis.goruntuyleKesinlesemeyenler.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Sources / honesty note */}
            <section className="rounded-2xl bg-[#0e1912] border border-white/[0.06] p-4 text-xs text-[#8ea393] leading-relaxed space-y-1.5">
              <p>
                <strong className="text-[#c9dbcc]">Bitki Tanıma vs. Sağlık Değerlendirmesi:</strong>{' '}
                {analysis.genelKaynakNotu}
              </p>
              <p>Analiz tarihi: {formatTurkishDate(analysis.createdAt)} · Tür / alt tür: {analysis.turVeyaAltTur}</p>
            </section>

            {/* Bottom Actions matching mockup */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveView('care')}
                className="flex-1 h-13 rounded-full flora-cta font-semibold text-sm inline-flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                <span>Detaylı Bakım Rehberi</span>
              </button>

              {isSaved ? (
                <button
                  type="button"
                  onClick={onOpenSavedPlant}
                  className="flex-1 h-13 rounded-full bg-[#19301f] border border-[#8ee068]/35 text-[#dff5d5] font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <BookmarkCheck className="w-4 h-4 text-[#8ee068]" />
                  <span>Bitkilerimde Aç</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-1 h-13 rounded-full bg-[#19301f] border border-[#8ee068]/35 text-[#dff5d5] font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <BookmarkPlus className="w-4 h-4 text-[#8ee068]" />
                  )}
                  <span>Analizi Kaydet</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2: DISEASES & VERIFIED SCIENTIFIC TREATMENT */}
        {activeView === 'issues' && (
          <div className="space-y-4">
            {analysis.tespitEdilenSorunlar.length === 0 ? (
              <div className="flora-card rounded-3xl p-6 text-center space-y-2">
                <ShieldCheck className="w-10 h-10 text-[#8ee068] mx-auto" />
                <h3 className="text-base font-semibold text-[#f5f9f6]">
                  Belirgin hastalık veya zararlı tespit edilmedi
                </h3>
                <p className="text-sm text-[#9bb0a0] leading-relaxed">
                  Görüntüde belirgin bir mantar, bakteri, zararlı veya besin eksikliği belirtisi görülmedi. Düzenli bakım için Bakım Rehberi sekmesini inceleyebilirsiniz.
                </p>
              </div>
            ) : (
              analysis.tespitEdilenSorunlar.map((issue) => {
                const sev = SEVERITY_LABELS[issue.ciddiyet] || SEVERITY_LABELS.belirsiz;
                const verified = analysis.verifiedTreatments?.[issue.id];
                const isVerifying = verifyingId === issue.id;
                const errText = verifyError[issue.id];

                return (
                  <article key={issue.id} className="flora-card rounded-3xl p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#9cb0a0] mb-1">
                          {issue.kategori} · Ciddiyet: <span className={sev.className}>{sev.label}</span>
                        </p>
                        <h3 className="text-lg font-bold text-[#f5f9f6]">{issue.ad}</h3>
                        {issue.bilimselAd && (
                          <p className="text-xs italic text-[#8ea393]">{issue.bilimselAd}</p>
                        )}
                      </div>
                      <span className="text-xs font-medium text-[#b5c9b8] whitespace-nowrap">
                        Güven: {issue.guvenSeviyesi}
                      </span>
                    </div>

                    <p className="text-xs text-[#9cb0a0] leading-relaxed">{issue.guvenAciklamasi}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2 border-t border-white/[0.06]">
                      <div>
                        <h4 className="text-xs font-semibold text-[#9be874] mb-1">Belirtiler</h4>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-[#d4e3d6]">
                          {issue.belirtiler.map((b, i) => <li key={i}>{b}</li>)}
                        </ul>
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-amber-300 mb-1">Olası Nedenler</h4>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-[#d4e3d6]">
                          {issue.olasiNedenler.map((n, i) => <li key={i}>{n}</li>)}
                        </ul>
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-white/[0.06] text-xs text-[#d4e3d6] leading-relaxed">
                      <div>
                        <strong className="text-white block mb-0.5">Ayırıcı Tanı Notu</strong>
                        {issue.ayiriciTaniNotu}
                      </div>
                      <div>
                        <strong className="text-white block mb-0.5">Bitkiye Verdiği Zarar</strong>
                        {issue.bitkiyeVerdigiZarar}
                      </div>
                      <div>
                        <strong className="text-[#9be874] block mb-0.5">1. İlk Yapılması Gereken İşlem</strong>
                        {issue.ilkIslem}
                      </div>
                      <div>
                        <strong className="text-white block mb-1">2. Uygulanacak Tedavi Adımları</strong>
                        <ol className="list-decimal pl-4 space-y-1">
                          {issue.tedaviAdimlari.map((s, i) => <li key={i}>{s}</li>)}
                        </ol>
                      </div>
                      <div>
                        <strong className="text-white block mb-1">3. Kültürel ve Biyolojik Mücadele</strong>
                        <ul className="list-disc pl-4 space-y-1">
                          {issue.kulturelVeBiyolojik.map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                      </div>
                      <div>
                        <strong className="text-amber-200 block mb-0.5">Uygulama Güvenliği</strong>
                        {issue.uygulamaGuvenligi}
                      </div>
                      <div>
                        <strong className="text-white block mb-0.5">Tedavi Sonrası Kontrol Zamanı</strong>
                        {issue.kontrolZamani}
                      </div>
                      {issue.ekBilgiIstegi && (
                        <div className="rounded-xl bg-amber-950/35 border border-amber-400/20 p-3 text-amber-100">
                          <strong className="block mb-0.5">Kesin teşhis için ek bilgi/fotoğraf isteği</strong>
                          {issue.ekBilgiIstegi}
                        </div>
                      )}
                    </div>

                    {/* Scientific Web Source Verification */}
                    <div className="pt-3 border-t border-white/[0.08] space-y-3">
                      {!verified ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleVerifyIssue(issue)}
                            disabled={isVerifying}
                            className="w-full h-11 rounded-xl bg-[#1a3320] border border-[#8ee068]/35 text-[#dcf4d3] font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:bg-[#224229] disabled:opacity-60"
                          >
                            {isVerifying ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Tarım Bakanlığı ve bilimsel kaynaklar taranıyor...</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-4 h-4 text-[#8ee068]" />
                                <span>Bilimsel Kaynak ve Ruhsatlı Tedavi Doğrula</span>
                              </>
                            )}
                          </button>
                          {errText && <p className="text-xs text-red-300">{errText}</p>}
                        </>
                      ) : (
                        <div className="rounded-2xl bg-[#0d1911] border border-[#8ee068]/25 p-4 space-y-3 text-xs text-[#d6e5d8] leading-relaxed">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span
                              className={`font-semibold flex items-center gap-1.5 ${
                                verified.dogrulamaDurumu === 'Dogrulandi'
                                  ? 'text-[#9be874]'
                                  : verified.dogrulamaDurumu === 'KismenDogrulandi'
                                    ? 'text-sky-300'
                                    : 'text-amber-300'
                              }`}
                            >
                              <ShieldCheck className="w-4 h-4" />
                              {verified.dogrulamaDurumu === 'Dogrulandi'
                                ? 'Doğrulandı (Resmî Kaynak)'
                                : verified.dogrulamaDurumu === 'KismenDogrulandi'
                                  ? 'Kısmen Doğrulandı (Akademik)'
                                  : 'Doğrulanamadı'}
                            </span>
                            <span className="text-[#7c9281] tabular-nums">
                              Doğrulama: {formatTurkishDate(verified.dogrulanmaTarihi)}
                            </span>
                          </div>
                          <div>
                            <strong className="text-white block mb-0.5">Resmî Ruhsatlı Ürün Durumu</strong>
                            <p className="whitespace-pre-line">{verified.ruhsaDurumu}</p>
                          </div>
                          <div className="text-[#9cb2a1]">{verified.dogrulanmisIlacNotu}</div>
                          <div>
                            <strong className="text-white block mb-0.5">Kontrol Takvimi</strong>
                            <p className="whitespace-pre-line">{verified.kontrolTakvimi}</p>
                          </div>

                          {verified.kaynaklar.length > 0 ? (
                            <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                              <strong className="text-white block">İncelenen Web Kaynakları</strong>
                              {verified.kaynaklar.map((src, i) => (
                                <a
                                  key={i}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1.5 text-[#8ee068] hover:underline break-all"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{src.title}</span>
                                </a>
                              ))}
                            </div>
                          ) : (
                            <p className="text-amber-200/90">
                              Doğrulanamadı: Bu sorguda doğrulanabilir harici web kaynağı bağlantısı döndürülmedi.
                            </p>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onAskAssistant(
                            `${analysis.turkceAd} bitkimde "${issue.ad}" şüphesi görüldü. Tedavi ve önleme adımlarını detaylandırabilir misin?`
                          )
                        }
                        className="text-xs font-medium text-[#8ee068] hover:text-[#b2f28e]"
                      >
                        Flora Asistan’a bu hastalık hakkında sor &rarr;
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* VIEW 3: CARE GUIDE (matching mockup screen #4) */}
        {activeView === 'care' && (
          <section className="flora-card rounded-3xl p-5 space-y-4">
            {CARE_SECTIONS.map(({ key, label, icon: Icon, color }) => (
              <div
                key={key}
                className="flex items-start gap-3.5 pb-3.5 border-b border-white/[0.06] last:border-b-0 last:pb-0"
              >
                <div className="w-9 h-9 rounded-xl bg-white/[0.04] flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className={`w-5 h-5 ${color}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-semibold text-[#f5f9f6]">{label}</h4>
                  <p className="text-xs sm:text-sm text-[#bdd0c0] mt-0.5 leading-relaxed">
                    {analysis.bakimRehberi[key]}
                  </p>
                </div>
              </div>
            ))}

            {analysis.bakimIpuclari.length > 0 && (
              <div className="pt-3 border-t border-white/[0.08]">
                <h4 className="text-sm font-semibold text-[#9be874] mb-2">Öne Çıkan Bakım İpuçları</h4>
                <ul className="space-y-1.5 text-xs sm:text-sm text-[#d4e3d6] list-disc pl-4">
                  {analysis.bakimIpuclari.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onAskAssistant(`${analysis.turkceAd} (${analysis.bilimselAd}) için mevsime uygun bakım ipuçları verir misin?`)
              }
              className="w-full h-12 rounded-full border border-[#8ee068]/40 bg-[#15281a] text-[#dff4d5] font-medium text-sm hover:bg-[#1e3824] transition-colors"
            >
              Flora Asistan ile Daha Fazla Bilgi Al
            </button>
          </section>
        )}
      </div>
    </div>
  );
};
