import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { FloraLogo } from './FloraLogo';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return compact ? null : (
      <div className="text-xs text-[#8ee068]">Ana ekrana kurulu uygulama modunda çalışıyor.</div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-2 rounded-xl flora-cta px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        <span>Uygulamayı Kur</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#8ee068]/30 bg-[#15251a] text-[#dff2d8] hover:bg-[#1b3021] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs font-medium' : 'px-4 py-2.5 text-sm font-medium'
        }`}
      >
        <Share className="w-4 h-4 text-[#8ee068]" />
        <span>{isIOS ? 'iPhone’a Ekle' : 'Ana Ekrana Ekle'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="iPhone Ana Ekrana Ekleme Rehberi"
        >
          <div className="flora-card w-full max-w-sm rounded-3xl p-6 pb-safe relative">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-[#9ab0a0] hover:text-white hover:bg-white/[0.08]"
              aria-label="Kapat"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <FloraLogo size={48} withBackdrop />
              <div>
                <h3 className="text-lg font-semibold text-[#f5f9f6]">Flora AI’ı Yükle</h3>
                <p className="text-xs text-[#9ab0a0]">iPhone Ana Ekran Kurulumu</p>
              </div>
            </div>

            <ol className="space-y-3.5 text-sm text-[#d4e2d6] my-5">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#1f3725] text-[#9be874] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  1
                </span>
                <span>
                  Bu sayfayı iPhone’da <strong className="text-white">Safari</strong> ile açın ve alt araç çubuğundaki <strong className="text-white inline-flex items-center gap-1">Paylaş <Share className="w-3.5 h-3.5 inline text-[#8ee068]" /></strong> simgesine dokunun.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#1f3725] text-[#9be874] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  2
                </span>
                <span>
                  Açılan menüde aşağı kaydırıp <strong className="text-white inline-flex items-center gap-1">Ana Ekrana Ekle <PlusSquare className="w-3.5 h-3.5 inline text-[#8ee068]" /></strong> seçeneğine dokunun.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#1f3725] text-[#9be874] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  3
                </span>
                <span>
                  Sağ üstten <strong className="text-white">Ekle</strong> butonuna dokunun. Flora AI Safari çubuğu olmadan bağımsız uygulama olarak açılır.
                </span>
              </li>
            </ol>

            <p className="text-xs text-[#899c8e] mb-5 leading-relaxed">
              Not: Canlı kamera özelliği iOS Safari ve ana ekran uygulamasında HTTPS bağlantısı gerektirir.
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-3 rounded-xl flora-cta font-semibold text-sm"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
};
