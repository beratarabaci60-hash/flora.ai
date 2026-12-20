import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  SwitchCamera,
  Zap,
  ZapOff,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type { AnalysisResult, ScanTarget } from '../types';
import { SCAN_TARGET_LABELS } from '../types';
import { processImageSource, type ProcessedImage } from '../lib/imageUtils';
import { floraApi } from '../lib/api';

interface ScannerScreenProps {
  blurCheckEnabled: boolean;
  isOnline: boolean;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
  onAnalysisComplete: (result: AnalysisResult) => void;
  onBack: () => void;
}

const TARGET_GUIDANCE: Record<ScanTarget, string> = {
  whole: 'Bitkinin tamamını çerçeve içine alın, iyi ışıkta sabit tutun.',
  leaf: 'Sorunlu yaprağın üst ve gerekiyorsa alt yüzeyini net odaklayın.',
  flower: 'Çiçeğin taç yapraklarını ve merkezini yakından çekin.',
  stem: 'Gövde veya dal üzerindeki leke, çatlak veya zararlıyı odaklayın.',
  fruit: 'Meyvenin tamamını ve renk değişimi olan bölgeyi gösterin.',
  vegetable: 'Sebzenin yüzeyi ve varsa sap bağlantısını net görüntüleyin.',
};

const TARGET_ORDER: ScanTarget[] = ['whole', 'leaf', 'flower', 'stem', 'fruit', 'vegetable'];

type CameraState = 'starting' | 'active' | 'denied' | 'unavailable' | 'insecure';

export const ScannerScreen: React.FC<ScannerScreenProps> = ({
  blurCheckEnabled,
  isOnline,
  initialFile,
  onClearInitialFile,
  onAnalysisComplete,
  onBack,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [scanTarget, setScanTarget] = useState<ScanTarget>('whole');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<CameraState>('starting');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchMessage, setTorchMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [captured, setCaptured] = useState<ProcessedImage | null>(null);
  const [userNote, setUserNote] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setErrorMsg(null);
      setTorchMessage(null);

      if (
        typeof window !== 'undefined' &&
        !window.isSecureContext &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        setCameraState('insecure');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('unavailable');
        return;
      }

      setCameraState('starting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const videoTrack = stream.getVideoTracks()[0];
        const caps = videoTrack?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchSupported(Boolean(caps?.torch));
        setCameraState('active');
      } catch (err) {
        const domErr = err as DOMException;
        if (
          domErr?.name === 'NotAllowedError' ||
          domErr?.name === 'PermissionDeniedError'
        ) {
          setCameraState('denied');
        } else {
          setCameraState('unavailable');
          setErrorMsg(
            domErr?.message ||
              'Kamera başlatılamadı. Galeriden fotoğraf seçerek analize devam edebilirsiniz.'
          );
        }
      }
    },
    [stopStream]
  );

  // Start camera on mount or when returning from preview
  useEffect(() => {
    if (!captured) {
      startCamera(facingMode);
    } else {
      stopStream();
    }
    return () => stopStream();
  }, [facingMode, captured, startCamera, stopStream]);

  // Handle file passed from Home screen gallery button
  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    (async () => {
      try {
        const processed = await processImageSource(initialFile);
        if (active) setCaptured(processed);
      } catch (e) {
        if (active) setErrorMsg((e as Error).message);
      } finally {
        onClearInitialFile?.();
      }
    })();
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    if (!torchSupported) {
      setTorchMessage(
        'Flaş kontrolü bu tarayıcıda (özellikle iOS Safari) web uygulamaları için desteklenmiyor.'
      );
      setTimeout(() => setTorchMessage(null), 4000);
      return;
    }
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchMessage('Flaş açılamadı. Cihaz ışığını ortamdan ayarlayın.');
      setTimeout(() => setTorchMessage(null), 3500);
    }
  };

  const handleCapturePhoto = async () => {
    if (!videoRef.current || cameraState !== 'active') return;
    try {
      const processed = await processImageSource(videoRef.current);
      setAnalyzeError(null);
      setCaptured(processed);
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const handleGallerySelect = async (file: File) => {
    try {
      setErrorMsg(null);
      setAnalyzeError(null);
      const processed = await processImageSource(file);
      setCaptured(processed);
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const runAnalysis = async () => {
    if (!captured) return;
    if (!isOnline) {
      setAnalyzeError('Analiz için internet bağlantısı gerekiyor. Bağlantınızı kontrol edip tekrar deneyin.');
      return;
    }
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const result = await floraApi.analyze({
        imageBase64: captured.base64,
        mimeType: captured.mimeType,
        scanTarget,
        userNote: userNote.trim() || undefined,
      });
      onAnalysisComplete({
        ...result,
        imageDataUrl: captured.dataUrl,
      });
    } catch (err) {
      setAnalyzeError((err as Error).message || 'Analiz başarısız oldu. Lütfen tekrar deneyin.');
    } finally {
      setAnalyzing(false);
    }
  };

  // Preview & Confirm Screen
  if (captured) {
    return (
      <div className="min-h-[100dvh] w-full flora-bg-mesh flex flex-col pb-nav-safe lg:pb-10 pt-safe">
        <header className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#07100a]/85 backdrop-blur-xl border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setCaptured(null);
              setAnalyzeError(null);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#dcebe0] hover:bg-white/[0.08]"
            aria-label="Tekrar çek"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-semibold text-[#f5f9f6]">Fotoğrafı İncele</h1>
          <div className="w-10" />
        </header>

        <div className="w-full max-w-xl mx-auto px-4 pt-4 space-y-4">
          <div className="relative rounded-3xl overflow-hidden border border-white/[0.1] bg-[#0b150e] aspect-[4/3]">
            <img
              src={captured.dataUrl}
              alt="Çekilen bitki fotoğrafı"
              className="w-full h-full object-contain bg-black"
            />
            {analyzing && (
              <div className="absolute inset-0 bg-[#06110a]/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3 px-6 text-center">
                <Loader2 className="w-10 h-10 text-[#8ee068] animate-spin" />
                <div className="font-semibold text-base text-white">Bitki analiz ediliyor</div>
                <p className="text-xs text-[#b5c9b8]">
                  Tür tanıma, yaprak ve hastalık belirtileri inceleniyor...
                </p>
              </div>
            )}
          </div>

          {/* Real Blur Detection Warning */}
          {blurCheckEnabled && captured.isBlurry && (
            <div className="rounded-2xl border border-amber-400/35 bg-amber-950/40 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-100">
                <strong className="font-semibold block mb-0.5">Fotoğraf bulanık görünüyor</strong>
                <span>
                  Daha doğru bir bitki ve hastalık teşhisi için telefonu sabit tutup ışıklı ortamda tekrar çekmenizi öneririz.
                </span>
              </div>
            </div>
          )}

          {!isOnline && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-950/35 p-3.5 flex items-center gap-2.5 text-xs text-amber-200">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>İnternet bağlantısı yok. Analizi başlatmak için çevrimiçi olun.</span>
            </div>
          )}

          {/* Scan Target Selector */}
          <div className="flora-card rounded-2xl p-4">
            <p className="text-xs font-medium text-[#9bb0a0] mb-2.5">İncelenen bitki bölümü</p>
            <div className="flex flex-wrap gap-2">
              {TARGET_ORDER.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setScanTarget(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    scanTarget === t
                      ? 'bg-[#8ee068] text-[#07160b]'
                      : 'bg-white/[0.05] text-[#bdd0c0] hover:bg-white/[0.1]'
                  }`}
                >
                  {SCAN_TARGET_LABELS[t]}
                </button>
              ))}
            </div>

            <label className="block text-xs font-medium text-[#9bb0a0] mt-4 mb-1.5">
              Ek bilgi veya gözlem (isteğe bağlı)
            </label>
            <textarea
              value={userNote}
              onChange={(e) => setUserNote(e.target.value)}
              rows={2}
              placeholder="Örn. Balkonda duruyor, haftada 2 kez suluyorum, 4 gündür yaprak uçları sararıyor."
              className="w-full rounded-xl bg-[#0c1610] border border-white/[0.1] px-3 py-2.5 text-sm text-white placeholder:text-[#637867] focus:outline-none focus:border-[#8ee068]"
            />
          </div>

          {analyzeError && (
            <div className="rounded-2xl border border-red-400/35 bg-red-950/40 p-4 text-sm text-red-100 space-y-2">
              <div className="font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-300" />
                <span>Analiz tamamlanamadı</span>
              </div>
              <p className="text-xs leading-relaxed text-red-200">{analyzeError}</p>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setCaptured(null);
                setAnalyzeError(null);
              }}
              disabled={analyzing}
              className="px-5 h-13 rounded-2xl bg-[#132218] border border-white/[0.12] text-[#e1efe3] font-medium text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tekrar Çek</span>
            </button>
            <button
              type="button"
              onClick={runAnalysis}
              disabled={analyzing}
              className="flex-1 h-13 rounded-2xl flora-cta font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analiz Ediliyor...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{analyzeError ? 'Tekrar Dene' : 'Analizi Başlat'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Live Camera Screen matching mockup screen #2
  return (
    <div className="relative h-[100dvh] lg:h-screen w-full bg-black overflow-hidden flex flex-col">
      {/* Hidden Gallery Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleGallerySelect(f);
          e.target.value = '';
        }}
      />

      {/* Live video feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover ${
          cameraState === 'active' ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
      />

      {/* Top Controls */}
      <div className="relative z-20 pt-safe px-4 pt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white"
          aria-label="Geri dön"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="px-4 py-2 rounded-2xl bg-black/55 backdrop-blur-md border border-white/12 text-center max-w-[230px]">
          <p className="text-xs font-medium text-white leading-snug">
            Bitkinin fotoğrafını çek veya kameranı ona tut
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
          className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white"
          aria-label="Kamerayı çevir"
        >
          <SwitchCamera className="w-5 h-5" />
        </button>
      </div>

      {/* Camera State Overlay (Denied / Insecure / Unavailable) */}
      {cameraState !== 'active' && cameraState !== 'starting' && (
        <div className="relative z-20 flex-1 flex items-center justify-center px-6">
          <div className="flora-card max-w-sm w-full rounded-3xl p-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-950/50 border border-amber-400/25 flex items-center justify-center text-amber-300">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white mb-1.5">
                {cameraState === 'denied'
                  ? 'Kamera İzni Gerekli'
                  : cameraState === 'insecure'
                    ? 'HTTPS Bağlantısı Gerekli'
                    : 'Kamera Kullanılamıyor'}
              </h2>
              <p className="text-sm text-[#adc2b0] leading-relaxed">
                {cameraState === 'denied'
                  ? 'iPhone’da Safari adres çubuğundaki aA / Site Ayarları menüsünden veya Ayarlar > Safari > Kamera bölümünden izin verip sayfayı yenileyin.'
                  : cameraState === 'insecure'
                    ? 'iOS Safari ve Ana Ekran uygulamalarında canlı kamera yalnızca güvenli (HTTPS) bağlantı üzerinden açılır.'
                    : errorMsg || 'Bu cihazda canlı kamera başlatılamadı. Galeriden bitki fotoğrafı seçerek devam edebilirsiniz.'}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="w-full h-11 rounded-xl bg-[#1a3120] border border-[#8ee068]/35 text-[#dcf4d3] text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4 text-[#8ee068]" />
                <span>Kamerayı Tekrar Dene</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-11 rounded-xl flora-cta text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Galeriden Fotoğraf Seç</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Reticle Frame */}
      {(cameraState === 'active' || cameraState === 'starting') && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 pointer-events-none">
          <div className="relative w-full max-w-[300px] aspect-square">
            {/* Corner brackets matching mockup */}
            <span className="absolute top-0 left-0 w-10 h-10 border-t-[3.5px] border-l-[3.5px] border-white/95 rounded-tl-3xl" />
            <span className="absolute top-0 right-0 w-10 h-10 border-t-[3.5px] border-r-[3.5px] border-white/95 rounded-tr-3xl" />
            <span className="absolute bottom-0 left-0 w-10 h-10 border-b-[3.5px] border-l-[3.5px] border-white/95 rounded-bl-3xl" />
            <span className="absolute bottom-0 right-0 w-10 h-10 border-b-[3.5px] border-r-[3.5px] border-white/95 rounded-br-3xl" />
            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-[#8ee068] animate-spin" />
              </div>
            )}
          </div>
          <p className="mt-4 text-xs text-white/90 bg-black/45 backdrop-blur-md px-3.5 py-1.5 rounded-full text-center max-w-[290px]">
            {TARGET_GUIDANCE[scanTarget]}
          </p>
          <p className="mt-1.5 text-[11px] text-[#cde3cf]/90 bg-black/35 px-3 py-1 rounded-full text-center">
            Canlı önizleme · Gerçek analiz fotoğraf çekildiğinde başlar
          </p>
        </div>
      )}

      {torchMessage && (
        <div className="relative z-20 mx-auto mb-2 px-4 py-2 rounded-xl bg-black/80 border border-white/15 text-xs text-amber-200 max-w-xs text-center">
          {torchMessage}
        </div>
      )}

      {/* Bottom Controls: Target selector + Gallery / Shutter / Flash */}
      <div className="relative z-20 pb-[calc(5.2rem+env(safe-area-inset-bottom,0px))] lg:pb-8 pt-3 px-4 bg-gradient-to-t from-black/90 via-black/55 to-transparent">
        {/* Scan Target horizontal selector */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-md mx-auto pb-4">
          {TARGET_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setScanTarget(t)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                scanTarget === t
                  ? 'bg-[#8ee068] text-[#07150a]'
                  : 'bg-black/50 border border-white/20 text-white/90'
              }`}
            >
              {SCAN_TARGET_LABELS[t]}
            </button>
          ))}
        </div>

        {/* Main shutter row matching mockup */}
        <div className="flex items-center justify-center gap-9 max-w-xs mx-auto">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-13 h-13 rounded-2xl bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center text-white active:scale-95 transition-transform"
            aria-label="Galeriden fotoğraf seç"
          >
            <ImageIcon className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={handleCapturePhoto}
            disabled={cameraState !== 'active'}
            className="w-[74px] h-[74px] rounded-full border-[4px] border-white/90 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
            aria-label="Fotoğraf çek"
          >
            <span className="w-[58px] h-[58px] rounded-full bg-white block shadow-inner" />
          </button>

          <button
            type="button"
            onClick={toggleTorch}
            className={`w-13 h-13 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-95 transition-all ${
              torchOn
                ? 'bg-[#8ee068] border-[#8ee068] text-[#07150a]'
                : 'bg-black/55 border-white/25 text-white'
            }`}
            aria-label={torchOn ? 'Flaşı kapat' : 'Flaşı aç'}
          >
            {torchOn ? <Zap className="w-6 h-6" /> : <ZapOff className="w-6 h-6" />}
          </button>
        </div>
      </div>
    </div>
  );
};
