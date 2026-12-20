import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Leaf,
  Sprout,
  Search,
  Trash2,
  Droplets,
  Sun,
  Layers,
  Thermometer,
  Scissors,
  Wind,
  CalendarDays,
  Loader2,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Check,
} from 'lucide-react';
import type { AnalysisResult, CareReminder, PlantRecord } from '../types';
import { SCAN_TARGET_LABELS } from '../types';
import { formatShortTurkishDate, formatTurkishDate, processImageSource } from '../lib/imageUtils';

interface PlantsScreenProps {
  plants: PlantRecord[];
  analyses: AnalysisResult[];
  reminders: CareReminder[];
  selectedPlantId: string | null;
  isOnline: boolean;
  onSelectPlant: (id: string | null) => void;
  onRenamePlant: (plantId: string, nickname: string) => Promise<void>;
  onLogTreatment: (plant: PlantRecord, issueName: string, action: string) => Promise<void>;
  onAddGrowthPhoto: (
    plant: PlantRecord,
    processedDataUrl: string,
    processedBase64: string,
    processedMime: string,
    appliedTreatment?: string
  ) => Promise<void>;
  onDeletePlant: (id: string) => Promise<void>;
  onOpenScanner: () => void;
  onOpenAnalysis: (analysis: AnalysisResult) => void;
  onCreateReminder: (payload: Omit<CareReminder, 'id' | 'completed'>) => Promise<void>;
  onToggleReminder: (reminder: CareReminder) => void;
}

const CARE_ITEMS = [
  { key: 'sulama', label: 'Sulama', icon: Droplets, color: 'text-sky-400' },
  { key: 'isik', label: 'Güneş ve Işık', icon: Sun, color: 'text-amber-300' },
  { key: 'toprak', label: 'Toprak', icon: Layers, color: 'text-amber-600' },
  { key: 'gubreleme', label: 'Gübre', icon: Sprout, color: 'text-[#8ee068]' },
  { key: 'budama', label: 'Budama', icon: Scissors, color: 'text-emerald-300' },
  { key: 'sicaklik', label: 'Sıcaklık', icon: Thermometer, color: 'text-rose-400' },
  { key: 'nem', label: 'Nem', icon: Wind, color: 'text-cyan-300' },
  { key: 'mevsimselBakim', label: 'Mevsimsel Bakım', icon: CalendarDays, color: 'text-lime-300' },
] as const;

export const PlantsScreen: React.FC<PlantsScreenProps> = ({
  plants,
  analyses,
  reminders,
  selectedPlantId,
  isOnline,
  onSelectPlant,
  onRenamePlant,
  onLogTreatment,
  onAddGrowthPhoto,
  onDeletePlant,
  onOpenScanner,
  onOpenAnalysis,
  onCreateReminder,
  onToggleReminder,
}) => {
  const compareFileRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [detailTab, setDetailTab] = useState<'tracking' | 'care' | 'history'>('tracking');
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [treatmentInput, setTreatmentInput] = useState('');
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [showAddTreatment, setShowAddTreatment] = useState(false);
  const [newTreatIssue, setNewTreatIssue] = useState('');
  const [newTreatAction, setNewTreatAction] = useState('');
  const [addingReminder, setAddingReminder] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remType, setRemType] = useState<CareReminder['type']>('Sulama');
  const [remDays, setRemDays] = useState(7);

  const selectedPlant = plants.find((p) => p.id === selectedPlantId) || null;

  const handleAddGrowthPhoto = async (file: File) => {
    if (!selectedPlant) return;
    if (!isOnline) {
      setCompareError('Yeni fotoğrafı önceki fotoğrafla karşılaştırmak için internet bağlantısı gerekiyor.');
      return;
    }
    setComparing(true);
    setCompareError(null);
    try {
      const processed = await processImageSource(file);
      await onAddGrowthPhoto(
        selectedPlant,
        processed.dataUrl,
        processed.base64,
        processed.mimeType,
        treatmentInput.trim() || undefined
      );
      setTreatmentInput('');
    } catch (err) {
      setCompareError((err as Error).message || 'Gelişim fotoğrafı eklenemedi.');
    } finally {
      setComparing(false);
    }
  };

  const handleSaveNickname = async () => {
    if (!selectedPlant) return;
    try {
      await onRenamePlant(selectedPlant.id, nicknameDraft);
      setEditingNickname(false);
    } catch {
      // keep silent
    }
  };

  const handleLogTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlant || !newTreatAction.trim()) return;
    await onLogTreatment(
      selectedPlant,
      newTreatIssue.trim() || 'Genel Bakım',
      newTreatAction.trim()
    );
    setNewTreatAction('');
    setNewTreatIssue('');
    setShowAddTreatment(false);
  };

  const handleCreatePlantReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlant || !remTitle.trim()) return;
    await onCreateReminder({
      plantId: selectedPlant.id,
      plantName: selectedPlant.nickname || selectedPlant.turkceAd,
      type: remType,
      title: remTitle.trim(),
      frequencyDays: remDays,
      dueDate: new Date(Date.now() + remDays * 86400000).toISOString(),
    });
    setRemTitle('');
    setAddingReminder(false);
  };

  // DETAIL VIEW (matching mockup screens #4 & #5)
  if (selectedPlant) {
    const plantReminders = reminders.filter((r) => r.plantId === selectedPlant.id);
    const linkedAnalysis = analyses.find((a) => a.id === selectedPlant.latestAnalysisId);

    return (
      <div className="min-h-[100dvh] w-full flora-bg-mesh pb-nav-safe lg:pb-12 pt-safe">
        <input
          ref={compareFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleAddGrowthPhoto(f);
            e.target.value = '';
          }}
        />

        <header className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#07100a]/88 backdrop-blur-xl border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => onSelectPlant(null)}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#dcebe0] hover:bg-white/[0.08]"
            aria-label="Bitkilerim listesine dön"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-semibold text-[#f5f9f6]">Bitki Sağlık Takibi</h1>
          <button
            type="button"
            onClick={async () => {
              await onDeletePlant(selectedPlant.id);
              onSelectPlant(null);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-rose-300 hover:bg-rose-950/50"
            aria-label="Bitkiyi sil"
          >
            <Trash2 className="w-[18px] h-[18px]" />
          </button>
        </header>

        <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
          {/* Header Card matching mockup screen #5 */}
          <section className="flora-card rounded-3xl p-4 sm:p-5 flex items-center gap-4">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-[#101e15] shrink-0">
              {selectedPlant.imageUrl ? (
                <img
                  src={selectedPlant.imageUrl}
                  alt={selectedPlant.turkceAd}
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
              {editingNickname ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    className="flex-1 h-9 rounded-lg bg-[#0d1811] border border-[#8ee068]/50 px-2.5 text-sm text-white"
                    placeholder={selectedPlant.turkceAd}
                  />
                  <button
                    type="button"
                    onClick={handleSaveNickname}
                    className="w-9 h-9 rounded-lg bg-[#8ee068] text-[#07150a] flex items-center justify-center"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-[#f5f9f6] truncate">
                    {selectedPlant.nickname || selectedPlant.turkceAd}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNicknameDraft(selectedPlant.nickname || selectedPlant.turkceAd);
                      setEditingNickname(true);
                    }}
                    className="text-[#7e9584] hover:text-[#9be874]"
                    aria-label="İsim düzenle"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>
              )}
              <p className="text-xs italic text-[#9cb2a1] truncate">{selectedPlant.bilimselAd}</p>
              <p className="text-xs text-[#8ea393] mt-1 tabular-nums">
                Takipte: {selectedPlant.photos.length} fotoğraf · İlk tarama:{' '}
                {formatShortTurkishDate(selectedPlant.firstScanDate)}
              </p>
              <p className="text-xs font-medium text-[#9be874] mt-1">{selectedPlant.healthStatus}</p>
            </div>
          </section>

          {/* Segmented Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#101b14] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => setDetailTab('tracking')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                detailTab === 'tracking'
                  ? 'bg-[#1f3a25] text-white border border-[#8ee068]/30'
                  : 'text-[#92a797]'
              }`}
            >
              Gelişim Takibi
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('care')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                detailTab === 'care'
                  ? 'bg-[#1f3a25] text-white border border-[#8ee068]/30'
                  : 'text-[#92a797]'
              }`}
            >
              Bakım Merkezi
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('history')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                detailTab === 'history'
                  ? 'bg-[#1f3a25] text-white border border-[#8ee068]/30'
                  : 'text-[#92a797]'
              }`}
            >
              Geçmiş
            </button>
          </div>

          {/* TRACKING TAB — Real Photo Timeline & Visual Comparison (NO FAKE PERCENTAGES) */}
          {detailTab === 'tracking' && (
            <div className="space-y-4">
              <section className="flora-card rounded-3xl p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-[#f5f9f6]">
                    Yeni Gelişim Fotoğrafı & Karşılaştırma
                  </h3>
                  <p className="text-xs text-[#92a797] mt-1 leading-relaxed">
                    Aynı bitkinin yeni bir fotoğrafını ekleyerek önceki kayıtla görünür değişimleri (yaprak rengi, lekeler, yeni sürgünler) objektif olarak karşılaştırabilirsiniz. Rastgele sağlık yüzdesi üretilmez.
                  </p>
                </div>

                <input
                  type="text"
                  value={treatmentInput}
                  onChange={(e) => setTreatmentInput(e.target.value)}
                  placeholder="Son tarihten beri uygulanan bakım/tedavi (isteğe bağlı)"
                  className="w-full h-11 rounded-xl bg-[#0c1610] border border-white/[0.1] px-3.5 text-sm text-white placeholder:text-[#637867] focus:outline-none focus:border-[#8ee068]"
                />

                {compareError && (
                  <div className="rounded-xl bg-red-950/40 border border-red-400/30 p-3 flex items-center gap-2 text-xs text-red-200">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{compareError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => compareFileRef.current?.click()}
                  disabled={comparing}
                  className="w-full h-12 rounded-2xl border border-[#8ee068]/40 bg-[#172c1c] text-[#e0f6d5] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#1f3b26] disabled:opacity-60"
                >
                  {comparing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Fotoğraflar karşılaştırılıyor...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 text-[#8ee068]" />
                      <span>Yeni Fotoğraf Ekle</span>
                    </>
                  )}
                </button>
              </section>

              {/* Previous Photos Timeline */}
              <section className="flora-card rounded-3xl p-5 space-y-4">
                <h3 className="text-base font-semibold text-[#f5f9f6]">
                  Önceki Fotoğraflar ve Değişim Günlüğü
                </h3>

                {selectedPlant.photos.length === 0 ? (
                  <p className="text-sm text-[#92a797]">Henüz kayıtlı fotoğraf yok.</p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                      {selectedPlant.photos.map((photo) => (
                        <div key={photo.id} className="shrink-0 w-24 space-y-1">
                          <div className="w-24 h-24 rounded-xl overflow-hidden bg-[#101e15] border border-white/[0.08]">
                            <img
                              src={photo.imageUrl}
                              alt={`${selectedPlant.turkceAd} ${photo.date}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="text-[11px] text-[#9cb2a1] text-center tabular-nums">
                            {formatShortTurkishDate(photo.date)}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="divide-y divide-white/[0.06]">
                      {[...selectedPlant.photos].reverse().map((photo) => (
                        <div key={photo.id} className="py-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#f5f9f6]">
                              {formatTurkishDate(photo.date)} · {SCAN_TARGET_LABELS[photo.scanTarget]}
                            </span>
                            {photo.symptomTrend && (
                              <span
                                className={
                                  photo.symptomTrend === 'İyileşme Eğilimi'
                                    ? 'text-[#8ee068]'
                                    : photo.symptomTrend === 'Belirti Artışı'
                                      ? 'text-rose-300'
                                      : 'text-[#9cb2a1]'
                                }
                              >
                                {photo.symptomTrend}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-[#cddccf] leading-relaxed">
                            {photo.summary}
                          </p>
                          {photo.visibleChanges && photo.visibleChanges.length > 0 && (
                            <ul className="list-disc pl-4 text-xs text-[#a5bba9] space-y-0.5">
                              {photo.visibleChanges.map((c, i) => (
                                <li key={i}>{c}</li>
                              ))}
                            </ul>
                          )}
                          {photo.appliedTreatment && (
                            <p className="text-xs text-[#9be874]">
                              Uygulanan işlem: {photo.appliedTreatment}
                            </p>
                          )}
                          {photo.comparisonNote && (
                            <p className="text-xs text-[#809686] italic">{photo.comparisonNote}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* CARE CENTER TAB */}
          {detailTab === 'care' && (
            <div className="space-y-4">
              <section className="flora-card rounded-3xl p-5 space-y-4">
                {CARE_ITEMS.map(({ key, label, icon: Icon, color }) => (
                  <div
                    key={key}
                    className="flex items-start gap-3.5 pb-3.5 border-b border-white/[0.06] last:border-b-0 last:pb-0"
                  >
                    <div className="w-9 h-9 rounded-xl bg-white/[0.04] flex items-center justify-center shrink-0">
                      <Icon className={`w-5 h-5 ${color}`} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-[#f5f9f6]">{label}</h4>
                      <p className="text-xs sm:text-sm text-[#bdd0c0] mt-0.5 leading-relaxed">
                        {selectedPlant.careGuide[key]}
                      </p>
                    </div>
                  </div>
                ))}
              </section>

              {/* Plant-specific Care Reminders */}
              <section className="flora-card rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#f5f9f6]">Bakım Takvimi</h3>
                  <button
                    type="button"
                    onClick={() => setAddingReminder((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1a3120] border border-[#8ee068]/25 text-xs font-medium text-[#b8f091]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Hatırlatma</span>
                  </button>
                </div>

                {addingReminder && (
                  <form onSubmit={handleCreatePlantReminder} className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                    <input
                      type="text"
                      required
                      value={remTitle}
                      onChange={(e) => setRemTitle(e.target.value)}
                      placeholder="Örn. Toprak nemini kontrol et ve sula"
                      className="w-full h-10 rounded-xl bg-[#0c1610] border border-white/[0.1] px-3 text-sm text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={remType}
                        onChange={(e) => setRemType(e.target.value as CareReminder['type'])}
                        className="h-10 rounded-xl bg-[#0c1610] border border-white/[0.1] px-2.5 text-xs text-white"
                      >
                        <option value="Sulama">Sulama</option>
                        <option value="Gübreleme">Gübreleme</option>
                        <option value="Budama">Budama</option>
                        <option value="Kontrol">Kontrol</option>
                        <option value="İlaçlama / Bakım">İlaçlama / Bakım</option>
                        <option value="Toprak Değişimi">Toprak Değişimi</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={remDays}
                        onChange={(e) => setRemDays(Math.max(1, Number(e.target.value) || 7))}
                        className="h-10 rounded-xl bg-[#0c1610] border border-white/[0.1] px-3 text-xs text-white tabular-nums"
                      />
                    </div>
                    <button type="submit" className="w-full h-10 rounded-xl flora-cta text-xs font-semibold">
                      Kaydet
                    </button>
                  </form>
                )}

                {plantReminders.length === 0 ? (
                  <p className="text-xs text-[#92a797]">Bu bitki için tanımlanmış hatırlatma yok.</p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {plantReminders.map((r) => (
                      <li key={r.id} className="py-2.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleReminder(r)}
                          className={`w-6 h-6 rounded-full flex items-center justify-center ${
                            r.completed
                              ? 'bg-[#8ee068] text-[#07150a]'
                              : 'border border-[#617866] text-transparent'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm ${r.completed ? 'line-through text-[#6e8273]' : 'text-white'}`}>
                            {r.title}
                          </div>
                          <div className="text-xs text-[#899e8e] flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{r.type} · {formatShortTurkishDate(r.dueDate)}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* HISTORY TAB */}
          {detailTab === 'history' && (
            <div className="space-y-4">
              {linkedAnalysis && (
                <button
                  type="button"
                  onClick={() => onOpenAnalysis(linkedAnalysis)}
                  className="w-full flora-card-interactive rounded-2xl p-4 text-left flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#f5f9f6]">Son Detaylı Analiz Raporunu Aç</div>
                    <div className="text-xs text-[#8fa594]">{formatTurkishDate(linkedAnalysis.createdAt)}</div>
                  </div>
                  <span className="text-xs font-medium text-[#8ee068]">Aç &rarr;</span>
                </button>
              )}

              <section className="flora-card rounded-3xl p-5 space-y-3">
                <h3 className="text-base font-semibold text-[#f5f9f6]">Hastalık Geçmişi</h3>
                {selectedPlant.diseaseHistory.length === 0 ? (
                  <p className="text-xs text-[#92a797]">Kayıtlı hastalık geçmişi bulunmuyor.</p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {selectedPlant.diseaseHistory.map((d, idx) => (
                      <li key={idx} className="py-2.5 text-sm">
                        <div className="font-medium text-[#f5f9f6]">{d.name}</div>
                        <div className="text-xs text-[#8ea393]">
                          {d.category} · {d.status} · {formatShortTurkishDate(d.date)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="flora-card rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#f5f9f6]">Tedavi Geçmişi</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddTreatment((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1a3120] border border-[#8ee068]/25 text-xs font-medium text-[#b8f091]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Kayıt Ekle</span>
                  </button>
                </div>

                {showAddTreatment && (
                  <form onSubmit={handleLogTreatment} className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                    <input
                      type="text"
                      value={newTreatIssue}
                      onChange={(e) => setNewTreatIssue(e.target.value)}
                      placeholder="İlgili sorun (isteğe bağlı)"
                      className="w-full h-10 rounded-xl bg-[#0c1610] border border-white/[0.1] px-3 text-sm text-white"
                    />
                    <input
                      type="text"
                      required
                      value={newTreatAction}
                      onChange={(e) => setNewTreatAction(e.target.value)}
                      placeholder="Uygulanan işlem (Örn. Etkilenen yapraklar budandı)"
                      className="w-full h-10 rounded-xl bg-[#0c1610] border border-white/[0.1] px-3 text-sm text-white"
                    />
                    <button type="submit" className="w-full h-10 rounded-xl flora-cta text-xs font-semibold">
                      Tedaviyi Kaydet
                    </button>
                  </form>
                )}

                {selectedPlant.treatmentHistory.length === 0 ? (
                  <p className="text-xs text-[#92a797]">Henüz kaydedilmiş tedavi uygulaması yok.</p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {selectedPlant.treatmentHistory.map((t) => (
                      <li key={t.id} className="py-2.5 text-sm">
                        <div className="font-medium text-[#f5f9f6]">{t.action}</div>
                        <div className="text-xs text-[#8ea393]">
                          {t.issueName} · {formatShortTurkishDate(t.date)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    );
  }

  // LIST VIEW
  const filtered = plants.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.turkceAd.toLowerCase().includes(q) ||
      (p.nickname || '').toLowerCase().includes(q) ||
      p.bilimselAd.toLowerCase().includes(q)
    );
  });

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-safe pb-nav-safe lg:pb-12">
      <header className="py-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#f5f9f6] tracking-tight">Bitkilerim</h1>
          <p className="text-xs text-[#8ea393] mt-0.5 tabular-nums">
            {plants.length} kayıtlı bitki · Sağlık ve gelişim takibi
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenScanner}
          className="h-11 px-4 rounded-xl flora-cta text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Tara</span>
        </button>
      </header>

      {plants.length > 0 && (
        <div className="relative mb-5">
          <Search className="w-4 h-4 text-[#7c9281] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Bitki adı veya bilimsel ad ara..."
            className="w-full h-11 rounded-2xl bg-[#101c14] border border-white/[0.08] pl-10 pr-4 text-sm text-white placeholder:text-[#6f8574] focus:outline-none focus:border-[#8ee068]/50"
          />
        </div>
      )}

      {plants.length === 0 ? (
        <div className="flora-card rounded-3xl p-8 text-center space-y-4 mt-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#172c1d] flex items-center justify-center text-[#8ee068]">
            <Sprout className="w-8 h-8" />
          </div>
          <div className="max-w-sm mx-auto">
            <h2 className="text-lg font-semibold text-[#f5f9f6]">Koleksiyonunuz henüz boş</h2>
            <p className="text-sm text-[#95aa9a] mt-1.5 leading-relaxed">
              Bir bitkiyi canlı kamerayla veya galeriden tarayıp “Analizi Kaydet” dediğinizde bakım takvimi ve gelişim fotoğrafları burada toplanır.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenScanner}
            className="px-6 h-12 rounded-full flora-cta font-semibold text-sm inline-flex items-center gap-2"
          >
            <Camera className="w-4 h-4" />
            <span>İlk Bitkiyi Tara</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((plant) => (
            <button
              key={plant.id}
              type="button"
              onClick={() => {
                setDetailTab('tracking');
                onSelectPlant(plant.id);
              }}
              className="flora-card-interactive rounded-3xl overflow-hidden text-left flex flex-col"
            >
              <div className="aspect-[16/10] w-full bg-[#101e15] overflow-hidden">
                {plant.imageUrl ? (
                  <img
                    src={plant.imageUrl}
                    alt={plant.turkceAd}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#55705c]">
                    <Leaf className="w-10 h-10" />
                  </div>
                )}
              </div>
              <div className="p-4 space-y-1.5 flex-1">
                <div className="font-bold text-base text-[#f5f9f6] truncate">
                  {plant.nickname || plant.turkceAd}
                </div>
                <div className="text-xs italic text-[#92a797] truncate">{plant.bilimselAd}</div>
                <div className="text-xs text-[#9be874] pt-1">{plant.healthStatus}</div>
                <div className="text-[11px] text-[#7e9383] tabular-nums pt-1">
                  Son analiz: {formatShortTurkishDate(plant.lastAnalysisDate)} · {plant.photos.length} fotoğraf
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
