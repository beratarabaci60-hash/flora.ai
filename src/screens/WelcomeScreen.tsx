import React from 'react';
import { ArrowRight } from 'lucide-react';
import { FloraLogo } from '../components/FloraLogo';

interface WelcomeScreenProps {
  onStart: () => void;
}

const WELCOME_BG = '/src/assets/images/welcome_botanical_1797773873103.jpg';

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onStart }) => {
  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#060f09] flex flex-col items-center justify-between px-6 pt-safe pb-safe">
      {/* Full-bleed dark botanical background */}
      <img
        src={WELCOME_BG}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-bottom opacity-90 pointer-events-none select-none"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,15,9,0.88) 0%, rgba(7,18,11,0.58) 46%, rgba(6,15,9,0.34) 76%, rgba(6,15,9,0.72) 100%)',
        }}
      />

      {/* Top spacer */}
      <div className="relative z-10 pt-10 sm:pt-14 flex flex-col items-center text-center max-w-md mx-auto my-auto">
        <div className="mb-5 drop-shadow-[0_12px_36px_rgba(125,216,87,0.35)]">
          <FloraLogo size={108} />
        </div>

        <h1 className="text-[44px] sm:text-6xl font-bold tracking-tight text-[#f6fbf7] leading-[1.08] mb-3">
          Flora AI
        </h1>

        <p className="text-xl sm:text-2xl font-medium text-[#ddece0] leading-snug mb-6 text-balance">
          Doğanın akıllı yardımcısı
        </p>

        <p className="text-sm sm:text-base text-[#b7cab9] leading-relaxed max-w-[280px] text-balance">
          Her bitkiyi tanır, sağlığını korur ve bilimsel kaynaklarla rehberlik eder.
        </p>
      </div>

      {/* Bottom CTA */}
      <div className="relative z-10 w-full max-w-xs pb-10 sm:pb-14 pt-6 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onStart}
          className="w-full h-14 rounded-full flora-cta font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Başla</span>
          <ArrowRight className="w-5 h-5" strokeWidth={2.2} />
        </button>
        <p className="text-xs text-[#9cb39f]/85 text-center">
          iPhone Safari ve Ana Ekran uygulaması olarak hazır
        </p>
      </div>
    </div>
  );
};
