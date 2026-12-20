import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisResult,
  DailyTip,
  GroundedSource,
  ScanTarget,
  VerifiedTreatmentResult,
} from '../src/types.ts';
import { SCAN_TARGET_LABELS } from '../src/types.ts';

const PRIMARY_MODEL = 'gemini-helium';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function isQuotaError(err: unknown): boolean {
  const e = err as { status?: number; code?: string | number; message?: string };
  const msg = String(e?.message || '').toUpperCase();
  return (
    e?.status === 429 ||
    e?.code === 429 ||
    e?.code === 'RESOURCE_EXHAUSTED' ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QUOTA') ||
    msg.includes('RATE LIMIT') ||
    msg.includes('429')
  );
}

function isTransientError(err: unknown): boolean {
  const e = err as { status?: number; message?: string };
  const msg = String(e?.message || '').toUpperCase();
  return (
    e?.status === 503 ||
    e?.status === 500 ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('OVERLOADED') ||
    msg.includes('DEADLINE_EXCEEDED')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function needsWebSearchForMessage(message: string): boolean {
  const lower = message.toLocaleLowerCase('tr-TR');
  const keywords = [
    'bku',
    'bkü',
    'ruhsat',
    'etken madde',
    'tarım bakanlığı',
    'tarim bakanligi',
    'tarım ve orman',
    'tarim ve orman',
    'webden ara',
    'kaynak ver',
    'kaynak göster',
    'link ver',
    'doğrula',
    'araştır',
    'güncel',
    '2025',
    '2026',
  ];
  return keywords.some((kw) => lower.includes(kw));
}

async function runInteractionWithFallback(
  ai: GoogleGenAI,
  request: Record<string, unknown>,
  options?: { allowFallbackModel?: boolean; thinkingLevel?: 'minimal' | 'low' }
) {
  const thinkingLevel = options?.thinkingLevel;
  const primaryPayload: Record<string, unknown> = {
    ...request,
    model: PRIMARY_MODEL,
    store: false,
    ...(thinkingLevel
      ? {
          generation_config: {
            ...((request.generation_config as Record<string, unknown>) || {}),
            thinking_level: thinkingLevel,
          },
        }
      : {}),
  };

  try {
    return await ai.interactions.create(primaryPayload as never);
  } catch (err) {
    if (isTransientError(err)) {
      await sleep(700);
      try {
        return await ai.interactions.create(primaryPayload as never);
      } catch (retryErr) {
        if (!isQuotaError(retryErr) && !isTransientError(retryErr)) throw retryErr;
        if (!options?.allowFallbackModel) throw retryErr;
      }
    } else if (!isQuotaError(err) || !options?.allowFallbackModel) {
      throw err;
    }

    const fallbackPayload: Record<string, unknown> = {
      ...request,
      model: FALLBACK_MODEL,
      store: false,
    };
    return await ai.interactions.create(fallbackPayload as never);
  }
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY yapılandırılmamış. Lütfen sunucu ortam değişkenlerinde (Settings > Secrets veya .env) GEMINI_API_KEY değerini tanımlayın.'
    ) as Error & { code?: string; status?: number };
    err.code = 'MISSING_API_KEY';
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractSources(interaction: unknown): GroundedSource[] {
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];
  const steps =
    (
      interaction as {
        steps?: Array<{
          type?: string;
          content?: Array<{
            type?: string;
            annotations?: Array<{ type?: string; url?: string; title?: string }>;
          }>;
        }>;
      }
    )?.steps ?? [];
  for (const step of steps) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              try {
                const parsed = new URL(ann.url);
                if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                  seen.add(ann.url);
                  sources.push({
                    url: ann.url,
                    title: ann.title || parsed.hostname.replace(/^www\./, ''),
                  });
                }
              } catch {
                // Skip invalid URLs
              }
            }
          }
        }
      }
    }
  }
  return sources;
}

function isOfficialSourceUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host.includes('tarimorman.gov.tr') ||
      host.includes('bku.tarimorman.gov.tr') ||
      host.endsWith('.edu.tr') ||
      host.includes('dergipark.org.tr') ||
      host.includes('eppo.int') ||
      host.includes('cornell.edu') ||
      host.includes('ufl.edu') ||
      host.includes('ucanr.edu') ||
      host.includes('rhs.org.uk')
    );
  } catch {
    return false;
  }
}

function sanitizeJsonText(raw: string | undefined): string {
  if (!raw) return '{}';
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  return text.trim();
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    isPlantDetected: { type: 'boolean' },
    turkceAd: { type: 'string' },
    bilimselAd: { type: 'string' },
    aile: { type: 'string' },
    turVeyaAltTur: { type: 'string' },
    tanimaGuveni: { type: 'string', enum: ['Yüksek', 'Orta', 'Düşük'] },
    tanimaGuvenYuzdesi: { type: 'number', nullable: true },
    gorselOzellikler: { type: 'array', items: { type: 'string' } },
    kesinTeshisMumkunMu: { type: 'boolean' },
    ekFotoOnerisi: { type: 'array', items: { type: 'string' } },
    benzerTurler: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          turkceAd: { type: 'string' },
          bilimselAd: { type: 'string' },
          ayirtEdiciOzellik: { type: 'string' },
        },
        required: ['turkceAd', 'bilimselAd', 'ayirtEdiciOzellik'],
      },
    },
    goruntuyleKesinlesemeyenler: { type: 'array', items: { type: 'string' } },
    genelSaglikDurumu: {
      type: 'string',
      enum: [
        'Sağlıklı Görünüyor',
        'Hafif Stres / Dikkat',
        'Müdahale Önerilir',
        'Acil İnceleme Gerekli',
        'Ek Bilgi Gerekli',
      ],
    },
    saglikOzeti: { type: 'string' },
    olasiNedenOzeti: { type: 'string' },
    oncelikliAksiyonlar: { type: 'array', items: { type: 'string' } },
    tespitEdilenSorunlar: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          ad: { type: 'string' },
          bilimselAd: { type: 'string' },
          kategori: {
            type: 'string',
            enum: [
              'Yaprak Hastalığı',
              'Mantar Hastalığı',
              'Bakteriyel Hastalık',
              'Viral Hastalık',
              'Böcek Zararı',
              'Besin Eksikliği',
              'Sulama Kaynaklı',
              'Güneş ve Sıcaklık',
              'Toprak Kaynaklı',
              'Diğer',
            ],
          },
          ciddiyet: { type: 'string', enum: ['yok', 'dusuk', 'orta', 'yuksek', 'belirsiz'] },
          guvenSeviyesi: { type: 'string', enum: ['Yüksek', 'Orta', 'Düşük'] },
          guvenAciklamasi: { type: 'string' },
          belirtiler: { type: 'array', items: { type: 'string' } },
          olasiNedenler: { type: 'array', items: { type: 'string' } },
          ayiriciTaniNotu: { type: 'string' },
          ilkIslem: { type: 'string' },
          tedaviAdimlari: { type: 'array', items: { type: 'string' } },
          kulturelVeBiyolojik: { type: 'array', items: { type: 'string' } },
          bitkiyeVerdigiZarar: { type: 'string' },
          uygulamaGuvenligi: { type: 'string' },
          kontrolZamani: { type: 'string' },
          ekBilgiIstegi: { type: 'string' },
        },
        required: [
          'id',
          'ad',
          'kategori',
          'ciddiyet',
          'guvenSeviyesi',
          'guvenAciklamasi',
          'belirtiler',
          'olasiNedenler',
          'ayiriciTaniNotu',
          'ilkIslem',
          'tedaviAdimlari',
          'kulturelVeBiyolojik',
          'bitkiyeVerdigiZarar',
          'uygulamaGuvenligi',
          'kontrolZamani',
        ],
      },
    },
    bakimRehberi: {
      type: 'object',
      properties: {
        sulama: { type: 'string' },
        isik: { type: 'string' },
        toprak: { type: 'string' },
        gubreleme: { type: 'string' },
        budama: { type: 'string' },
        sicaklik: { type: 'string' },
        nem: { type: 'string' },
        mevsimselBakim: { type: 'string' },
      },
      required: [
        'sulama',
        'isik',
        'toprak',
        'gubreleme',
        'budama',
        'sicaklik',
        'nem',
        'mevsimselBakim',
      ],
    },
    bakimIpuclari: { type: 'array', items: { type: 'string' } },
    genelKaynakNotu: { type: 'string' },
  },
  required: [
    'isPlantDetected',
    'turkceAd',
    'bilimselAd',
    'aile',
    'turVeyaAltTur',
    'tanimaGuveni',
    'gorselOzellikler',
    'kesinTeshisMumkunMu',
    'ekFotoOnerisi',
    'benzerTurler',
    'goruntuyleKesinlesemeyenler',
    'genelSaglikDurumu',
    'saglikOzeti',
    'olasiNedenOzeti',
    'oncelikliAksiyonlar',
    'tespitEdilenSorunlar',
    'bakimRehberi',
    'bakimIpuclari',
    'genelKaynakNotu',
  ],
};

export async function analyzePlantImage(params: {
  base64: string;
  mimeType: string;
  scanTarget: ScanTarget;
  userNote?: string;
}): Promise<Omit<AnalysisResult, 'id' | 'createdAt' | 'imageUrl'>> {
  const ai = getClient();
  const targetLabel = SCAN_TARGET_LABELS[params.scanTarget] || 'Bitkinin Tamamı';

  const systemInstruction = `Sen Flora AI'sın; botanik, bitki patolojisi, entomoloji ve bahçe bitkileri alanında bilimsel dürüstlükle çalışan uzman bir görüntü analiz sistemisin.
TÜM çıktılarını yalnızca Türkçe olarak üret (bilimsel Latince adlar hariç).

BİTKİ TANIMA VE HASTALIK TEŞHİSİNİ KESİN OLARAK AYIR:
1. Önce yalnızca tür tanımayı yap (turkceAd, bilimselAd, aile, turVeyaAltTur, gorselOzellikler, tanimaGuveni).
2. Görüntüde bir bitki veya bitki parçası yoksa isPlantDetected=false döndür, uydurma isim verme ve tespitEdilenSorunlar=[] bırak.
3. Bitki türünü kesin belirleyemiyorsan UYDURMA tür/alt tür adı yazma. tanimaGuveni='Düşük' veya 'Orta', kesinTeshisMumkunMu=false yap, benzerTurler listesini doldur ve ekFotoOnerisi'nde hangi açı/parça gerektiğini açıkça belirt.
4. tanimaGuvenYuzdesi alanını yalnızca görsel tanıma netliğine dayalı dürüst bir tahmin olarak ver; fotoğraf belirsizse null bırak. Rastgele veya abartılı yüzde verme.
5. Ardından hastalık/zararlı/stres teşhisini AYRI değerlendir. Bitki sağlıklı görünüyorsa tespitEdilenSorunlar listesini KESİNLİKLE boş [] bırak; yapay veya hayali hastalık uydurma.
6. GÖRÜNTÜYLE KESİNLEŞEMEYEN DURUMLAR: Kök çürüklüğü, toprak pH/tuzluluk, damar solgunluğu, erken viral enfeksiyon veya sistemik besin eksikliği gibi durumlar yalnızca yaprak/çiçek fotoğrafından KESİN teşhis edilemez! Bu tür sınırları goruntuyleKesinlesemeyenler listesine açıkça yaz ve kesinTeshisMumkunMu=false yap.
7. Birbirine benzeyen hastalıkları ayiriciTaniNotu içinde açıkça ayrıştır.
8. İLAÇ/DOZ YASAĞI: Doğrulanmamış hiçbir ticari ilaç adı, etken madde veya kimyasal dozaj UYDURMA! Yalnızca kültürel ve biyolojik mücadele ile güvenli ilk müdahaleyi yaz; resmî ruhsatlı BKÜ doğrulaması ayrı bir Google Search adımıyla yapılır.
9. genelKaynakNotu içinde bu raporun görsel yapay zekâ ön değerlendirmesi olduğunu, doğrulanmış resmî kaynak bağlantısı içermediğini ve kesin teşhis/ilaçlama öncesi doğrulama gerektiğini dürüstçe belirt.`;

  const promptText = `Kullanıcının tarama odağı: ${targetLabel}.
${params.userNote ? `Kullanıcının ek notu: "${params.userNote}"` : ''}
Bu fotoğrafı dikkatle analiz et. Bitki tanıma ile hastalık değerlendirmesini birbirinden ayırarak belirlenen JSON şemasına eksiksiz uy.`;

  const interaction = await runInteractionWithFallback(
    ai,
    {
      system_instruction: systemInstruction,
      input: [
        {
          type: 'image',
          mime_type: params.mimeType,
          data: params.base64,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ANALYSIS_SCHEMA,
      },
    },
    { allowFallbackModel: true }
  );

  const rawJson = sanitizeJsonText(interaction.output_text);
  const parsed = JSON.parse(rawJson) as Omit<AnalysisResult, 'id' | 'createdAt' | 'imageUrl'>;

  if (Array.isArray(parsed.tespitEdilenSorunlar)) {
    parsed.tespitEdilenSorunlar = parsed.tespitEdilenSorunlar.map((issue, idx) => ({
      ...issue,
      id: issue.id || `issue-${idx + 1}-${crypto.randomUUID().slice(0, 6)}`,
    }));
  } else {
    parsed.tespitEdilenSorunlar = [];
  }

  return {
    ...parsed,
    goruntuyleKesinlesemeyenler: Array.isArray(parsed.goruntuyleKesinlesemeyenler)
      ? parsed.goruntuyleKesinlesemeyenler
      : [],
    scanTarget: params.scanTarget,
    userNote: params.userNote,
  };
}

export async function verifyTreatmentWithSearch(params: {
  plantName: string;
  scientificName: string;
  issueName: string;
  issueCategory: string;
}): Promise<VerifiedTreatmentResult> {
  const ai = getClient();

  const systemInstruction = `Sen Flora AI'nın bilimsel bitki koruma doğrulama uzmanısın.
Web araması (Google Search) kullanarak ÖNCELİKLE şu resmî kaynakları ara:
- T.C. Tarım ve Orman Bakanlığı Bitki Koruma Ürünleri Veri Tabanı: site:bku.tarimorman.gov.tr ve site:tarimorman.gov.tr
- Türk üniversitelerinin bitki koruma yayınları (site:edu.tr, site:dergipark.org.tr)
- Uluslararası güvenilir bitki patolojisi kaynakları (EPPO, Cornell, UF/IFAS, UC IPM, RHS)

MUTLAK DOĞRULUK KURALLARI:
- İlaç adı, ticari marka, etken madde, ruhsat numarası veya dozaj BİLGİSİNİ ASLA UYDURMA.
- Web aramasında ilgili "${params.plantName}" + "${params.issueName}" eşleşmesi için bku.tarimorman.gov.tr veya tarimorman.gov.tr üzerinde açık bir ruhsat kaydı DOĞRULANAMIYORSA, ruhsat bölümüne tam olarak şu ifadeyi yaz: "Doğrulanamadı: Bu bitki ve hastalık eşleşmesi için resmî Tarım ve Orman Bakanlığı BKÜ ruhsat kaydı bu aramada doğrulanamadı. İlaç adı, etken madde veya dozaj önerilmiyor."
- Kendi bilgini doğrulanmış web kaynağı gibi sunma. Bulamadığın her bilgiyi açıkça "Doğrulanamadı" olarak işaretle.
- Yanıtını şu 5 net Türkçe başlıkla ver:
  1. Özet ve Bilimsel Doğrulama
  2. Resmî Ruhsatlı Ürün Durumu
  3. Kültürel ve Biyolojik Mücadele Yöntemleri
  4. Uygulama Güvenliği
  5. Tedavi Sonrası Kontrol Takvimi`;

  const query = `site:bku.tarimorman.gov.tr OR site:tarimorman.gov.tr OR site:edu.tr OR site:dergipark.org.tr "${params.plantName}" "${params.issueName}" mücadele ruhsat tedavi.
Ayrıca "${params.scientificName}" üzerinde "${params.issueName}" (${params.issueCategory}) için güvenilir akademik bitki koruma önerilerini doğrula.`;

  let searchQuotaLimited = false;
  let interaction: unknown;

  try {
    interaction = await ai.interactions.create({
      model: PRIMARY_MODEL,
      system_instruction: systemInstruction,
      input: query,
      tools: [{ type: 'google_search' }],
      store: false,
    });
  } catch (err) {
    if (!isQuotaError(err) && !isTransientError(err)) throw err;
    searchQuotaLimited = true;
    interaction = await runInteractionWithFallback(
      ai,
      {
        system_instruction: `${systemInstruction}

ÖNEMLİ EK KURAL: Bu istekte canlı web araması (Google Search) geçici kota nedeniyle çalıştırılamadı. Bu yüzden:
- ASLA herhangi bir web adresi, ruhsat numarası, ticari ilaç adı, etken madde veya kimyasal dozaj yazma.
- 2. başlıkta açıkça "Doğrulanamadı: Canlı web araması / BKÜ sorgu kotası geçici olarak dolduğu için resmî Tarım ve Orman Bakanlığı BKÜ ruhsat kaydı bu istekte doğrulanamadı. İlaç adı, etken madde veya dozaj önerilmiyor." yaz.
- Yalnızca genel olarak kabul görmüş kültürel ve biyolojik mücadele, uygulama güvenliği ve kontrol takvimini dürüstçe paylaş.`,
        input: `Bitki: "${params.plantName}" (${params.scientificName})
Sorun: "${params.issueName}" (${params.issueCategory})
Yukarıdaki kurallara uyarak 5 başlıkta yanıt ver.`,
      },
      { allowFallbackModel: true, thinkingLevel: 'low' }
    );
  }

  const interactionObj = interaction as { output_text?: string };
  const text =
    interactionObj.output_text?.trim() || 'Doğrulanamadı: Web aramasından yanıt alınamadı.';
  const kaynaklar = searchQuotaLimited ? [] : extractSources(interaction);
  const officialSources = kaynaklar.filter((k) => isOfficialSourceUrl(k.url));
  const hasBkuOrOfficial = officialSources.some((k) =>
    k.url.toLowerCase().includes('tarimorman.gov.tr')
  );

  const extractSection = (headerPatterns: string[], fallback: string): string => {
    for (const pat of headerPatterns) {
      const re = new RegExp(
        `(?:^|\\n)\\s*(?:#+\\s*)?(?:\\d+\\.\\s*)?\\**${pat}[^\\n]*\\n([\\s\\S]*?)(?=\\n\\s*(?:#+\\s*)?\\d+\\.\\s*|\\n\\s*\\*\\*\\d+\\.|$)`,
        'i'
      );
      const m = text.match(re);
      if (m && m[1]?.trim()) return m[1].trim();
    }
    return fallback;
  };

  const culturalText = extractSection(
    ['Kültürel ve Biyolojik', 'Kültürel Mücadele'],
    'Doğrulanamadı: Harici kaynaklarda kültürel mücadele adımları ayrıca teyit edilemedi.'
  );
  const bullets = culturalText
    .split('\n')
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length > 8);

  const dogrulamaDurumu: VerifiedTreatmentResult['dogrulamaDurumu'] = searchQuotaLimited
    ? 'Dogrulanamadi'
    : hasBkuOrOfficial
      ? 'Dogrulandi'
      : officialSources.length > 0
        ? 'KismenDogrulandi'
        : 'Dogrulanamadi';

  const ruhsatText = searchQuotaLimited
    ? 'Doğrulanamadı: Canlı web araması / BKÜ sorgu kotası geçici olarak dolduğu için resmî Tarım ve Orman Bakanlığı BKÜ ruhsat kaydı bu istekte doğrulanamadı. İlaç adı, etken madde veya dozaj önerilmiyor.'
    : extractSection(
        ['Resmî Ruhsatlı', 'Resmi Ruhsatlı', 'Ruhsat Durumu'],
        'Doğrulanamadı: Bu bitki ve hastalık eşleşmesi için resmî Tarım ve Orman Bakanlığı BKÜ ruhsat kaydı bu aramada doğrulanamadı. İlaç adı, etken madde veya dozaj önerilmiyor.'
      );

  return {
    issueName: params.issueName,
    dogrulamaDurumu,
    ozet: extractSection(['Özet ve Bilimsel', 'Özet'], text),
    ruhsaDurumu: hasBkuOrOfficial
      ? ruhsatText
      : searchQuotaLimited
        ? ruhsatText
        : `Doğrulanamadı (doğrudan bku.tarimorman.gov.tr kaydı eşleşmedi): ${ruhsatText}`,
    dogrulanmisIlacNotu: searchQuotaLimited
      ? 'Doğrulanamadı: Web arama kotası dolu olduğundan harici kaynak bağlantısı eklenmedi. Modelin ürettiği bilgiler resmî ruhsat yerine geçmez; lütfen bku.tarimorman.gov.tr üzerinden doğrudan doğrulayın.'
      : kaynaklar.length > 0
        ? `${kaynaklar.length} web kaynağı (${officialSources.length} resmî/akademik) incelendi. Güncel ruhsat durumu için bku.tarimorman.gov.tr üzerinden doğrudan sorgulama yapın.`
        : 'Doğrulanamadı: Bu aramada doğrulanabilir web kaynağı döndürülmedi. Modelin ürettiği hiçbir bilgi resmî kaynak yerine geçmez.',
    kulturelVeBiyolojikOneriler: bullets.length > 0 ? bullets : [culturalText],
    uygulamaGuvenligi: extractSection(
      ['Uygulama Güvenliği', 'Güvenlik'],
      'Müdahale sırasında koruyucu eldiven kullanın, hasta bitki artıklarını uzaklaştırın ve kapalı alanlarda havalandırma sağlayın.'
    ),
    kontrolTakvimi: extractSection(
      ['Tedavi Sonrası Kontrol', 'Kontrol Takvimi'],
      'Uygulama sonrasında 7 gün içinde yeni yaprak ve belirti gelişimini fotoğraflayarak karşılaştırın.'
    ),
    kaynaklar,
    dogrulanmaTarihi: new Date().toISOString(),
  };
}

const COMPARE_SCHEMA = {
  type: 'object',
  properties: {
    symptomTrend: {
      type: 'string',
      enum: ['İyileşme Eğilimi', 'Benzer Görünüm', 'Belirti Artışı', 'Değerlendirilemedi'],
    },
    summary: { type: 'string' },
    visibleChanges: { type: 'array', items: { type: 'string' } },
    nextStepAdvice: { type: 'string' },
    limitationNote: { type: 'string' },
  },
  required: ['symptomTrend', 'summary', 'visibleChanges', 'nextStepAdvice', 'limitationNote'],
};

export async function comparePlantGrowth(params: {
  plantName: string;
  previousBase64: string;
  previousMime: string;
  previousDate: string;
  newBase64: string;
  newMime: string;
  newDate: string;
  appliedTreatment?: string;
}): Promise<{
  symptomTrend: 'İyileşme Eğilimi' | 'Benzer Görünüm' | 'Belirti Artışı' | 'Değerlendirilemedi';
  summary: string;
  visibleChanges: string[];
  nextStepAdvice: string;
  limitationNote: string;
}> {
  const ai = getClient();

  const interaction = await runInteractionWithFallback(
    ai,
    {
      system_instruction: `Sen Flora AI'nın bitki gelişim ve iyileşme karşılaştırma uzmanısın.
İki fotoğrafı objektif olarak karşılaştır.
KESİN KURAL: Gerçek laboratuvar ölçümü olmadığı için RASTGELE iyileşme yüzdesi veya sağlık puanı (%80, %95 vb.) ASLA ÜRETME. Yalnızca fotoğraflarda GÖRÜLEBİLEN somut değişimleri (yaprak rengi, leke alanı, yeni sürgün, solgunluk, çiçeklenme, ışık/açı farkı) Türkçe olarak açıkla. Işık, mesafe veya açı farkı değerlendirmeyi kısıtlıyorsa bunu limitationNote içinde belirt.`,
      input: [
        { type: 'text', text: `1. Fotoğraf (Önceki - ${params.previousDate}) - Bitki: ${params.plantName}` },
        { type: 'image', mime_type: params.previousMime, data: params.previousBase64 },
        {
          type: 'text',
          text: `2. Fotoğraf (Yeni - ${params.newDate})${params.appliedTreatment ? ` - Uygulanan işlem: ${params.appliedTreatment}` : ''}`,
        },
        { type: 'image', mime_type: params.newMime, data: params.newBase64 },
        {
          type: 'text',
          text: 'Bu iki fotoğraf arasındaki görünür değişimleri karşılaştırıp JSON şemasına göre raporla.',
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: COMPARE_SCHEMA,
      },
    },
    { allowFallbackModel: true }
  );

  return JSON.parse(sanitizeJsonText(interaction.output_text));
}

export async function chatWithFloraAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  plantSummaries: string[];
  imageBase64?: string;
  imageMime?: string;
  useWebSearch?: boolean;
}): Promise<{
  text: string;
  sources: GroundedSource[];
  grounded: boolean;
  verificationNote?: string;
}> {
  const ai = getClient();

  const plantContext =
    params.plantSummaries.length > 0
      ? params.plantSummaries.slice(0, 12).join('\n')
      : 'Kullanıcının henüz kayıtlı bitkisi bulunmuyor.';

  const systemInstruction = `Sen Flora AI Asistan'sın; doğanın akıllı yardımcısı olarak Türkçe konuşan, samimi ama bilimsel açıdan dürüst bir bitki bakım ve bitki koruma danışmanısın.

KULLANICININ KAYITLI BİTKİLERİ:
${plantContext}

KURALLAR:
1. Kullanıcının sorusu kayıtlı bitkilerinden biriyle ilgiliyse önce o bitkinin mevcut kayıtlı durumunu dikkate al.
2. Bilimsel olarak doğrulanamayan bilgileri kesin gerçek gibi sunma; doğrulayamadığın bilgileri açıkça "Doğrulanamadı" olarak belirt.
3. Doğrulanmamış kimyasal ilaç adı, ticari marka, etken madde, ruhsat numarası veya dozaj ASLA UYDURMA. Kültürel ve biyolojik önlemleri önceliklendir; ruhsatlı ürün için T.C. Tarım ve Orman Bakanlığı BKÜ veri tabanını (bku.tarimorman.gov.tr) hatırlat.
4. Kesin web araması yapmadıysan uydurma link/URL yazma ve kaynak doğrulaması yaptığını iddia etme.
5. Yanıtlarını kısa, anlaşılır, madde işaretli ve okunaklı Türkçe paragraflar hâlinde yaz.`;

  const historyLines = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Kullanıcı' : 'Flora Asistan'}: ${m.text}`)
    .join('\n\n');

  const inputBlocks: Array<
    { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
  > = [];

  if (params.imageBase64 && params.imageMime) {
    inputBlocks.push({
      type: 'image',
      mime_type: params.imageMime,
      data: params.imageBase64,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: historyLines
      ? `Önceki konuşma özeti:\n${historyLines}\n\nYeni soru:\n${params.message}`
      : params.message,
  });

  const shouldTrySearch =
    params.useWebSearch === true ||
    (params.useWebSearch !== false && needsWebSearchForMessage(params.message));

  let interaction: unknown;
  let grounded = false;
  let verificationNote: string | undefined;

  if (shouldTrySearch) {
    try {
      interaction = await ai.interactions.create({
        model: PRIMARY_MODEL,
        system_instruction: systemInstruction,
        input: inputBlocks,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      grounded = true;
    } catch (err) {
      if (!isQuotaError(err) && !isTransientError(err)) throw err;
      interaction = await runInteractionWithFallback(
        ai,
        {
          system_instruction: systemInstruction,
          input: inputBlocks,
        },
        { allowFallbackModel: true, thinkingLevel: 'low' }
      );
      verificationNote =
        'Canlı web araması kotası şu an dolu olduğu için bu yanıt web taraması yapılmadan genel botanik bilgisiyle hazırlandı. Resmî ruhsat ve ilaç bilgilerini bku.tarimorman.gov.tr üzerinden doğrudan doğrulayın.';
    }
  } else {
    interaction = await runInteractionWithFallback(
      ai,
      {
        system_instruction: systemInstruction,
        input: inputBlocks,
      },
      { allowFallbackModel: true, thinkingLevel: 'low' }
    );
    verificationNote =
      'Genel botanik bilgisiyle yanıtlandı (canlı web araması kapalı). İlaç/ruhsat bilgisi için Web Doğrulama düğmesini açabilir veya bku.tarimorman.gov.tr adresini kontrol edebilirsiniz.';
  }

  const out = interaction as { output_text?: string };
  const sources = grounded ? extractSources(interaction) : [];
  if (grounded && sources.length === 0) {
    verificationNote =
      'Web araması çalıştırıldı ancak doğrulanabilir dış kaynak bağlantısı döndürülmedi. Kritik ruhsat kararları için bku.tarimorman.gov.tr adresini kontrol edin.';
  }

  return {
    text: out.output_text?.trim() || 'Şu anda yanıt oluşturulamadı. Lütfen tekrar deneyin.',
    sources,
    grounded: grounded && sources.length > 0,
    verificationNote,
  };
}

export async function generateDailyTip(plantNamesList: string[]): Promise<DailyTip> {
  const ai = getClient();
  const now = new Date();
  const monthNames = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
  ];
  const month = now.getMonth();
  const season =
    month >= 2 && month <= 4
      ? 'İlkbahar'
      : month >= 5 && month <= 7
        ? 'Yaz'
        : month >= 8 && month <= 10
          ? 'Sonbahar'
          : 'Kış';

  const plantNames = plantNamesList.slice(0, 6).join(', ');
  const prompt = `Türkiye iklim koşullarında ${monthNames[month]} ayı (${season}) için uygulanabilir, bilimsel açıdan doğru, tek ve net bir "Günün Bitki Bakım Önerisi" yaz.
${plantNames ? `Kullanıcının evinde/bahçesinde şu bitkiler var: ${plantNames}.` : 'Ev ve balkon bitkilerine genel olarak uygulanabilir olsun.'}
Yalnızca geçerli JSON üret: { "title": "kısa başlık (max 6 kelime)", "content": "2-3 cümle pratik öneri", "sourceNote": "dayandığı temel bahçecilik ilkesi" }`;

  const interaction = await runInteractionWithFallback(
    ai,
    {
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            content: { type: 'string' },
            sourceNote: { type: 'string' },
          },
          required: ['title', 'content', 'sourceNote'],
        },
      },
    },
    { allowFallbackModel: true, thinkingLevel: 'low' }
  );

  const parsed = JSON.parse(sanitizeJsonText(interaction.output_text)) as {
    title: string;
    content: string;
    sourceNote: string;
  };

  return {
    date: now.toISOString().slice(0, 10),
    season,
    title: parsed.title,
    content: parsed.content,
    sourceNote: parsed.sourceNote,
  };
}
