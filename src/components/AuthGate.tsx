import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { FloraLogo } from './FloraLogo';

const WELCOME_BG = '/src/assets/images/welcome_botanical_1797773873103.jpg';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = (err as { code?: string; message?: string })?.code || '';
      if (msg === 'auth/popup-closed-by-user' || msg === 'auth/cancelled-popup-request') {
        setError('Giriş penceresi kapatıldı. Tekrar deneyebilirsiniz.');
      } else if (msg === 'auth/popup-blocked') {
        setError(
          'Tarayıcı açılır pencereyi engelledi. Lütfen bu site için açılır pencere izni verin.'
        );
      } else {
        setError('Google ile giriş yapılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#060f09] flex flex-col items-center justify-between px-6 pt-safe pb-safe">
      <img
        src={WELCOME_BG}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-bottom opacity-80 pointer-events-none select-none"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,15,9,0.92) 0%, rgba(7,18,11,0.68) 48%, rgba(6,15,9,0.82) 100%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center text-center max-w-sm mx-auto my-auto space-y-5">
        <div className="drop-shadow-[0_12px_36px_rgba(125,216,87,0.35)]">
          <FloraLogo size={88} />
        </div>

        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#f6fbf7]">Flora AI</h1>
          <p className="text-base text-[#cfe2d2] mt-1.5">Doğanın akıllı yardımcısı</p>
        </div>

        <div className="flora-card rounded-3xl p-5 w-full space-y-4 text-left">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#8ee068] shrink-0 mt-0.5" />
            <p className="text-xs text-[#c7dac9] leading-relaxed">
              Bitkileriniz, fotoğraflarınız, analiz geçmişiniz, sohbetleriniz ve hatırlatmalarınız yalnızca kendi hesabınızda şifreli ve izole olarak saklanır.
            </p>
          </div>

          {error && (
            <div className="rounded-xl bg-red-950/50 border border-red-400/30 p-3 flex items-start gap-2 text-xs text-red-100">
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full h-12 rounded-2xl flora-cta font-semibold text-sm inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Giriş yapılıyor...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#08180c"
                    d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-.9 2.2-2 2.9v2.4h3.2c1.9-1.7 3.1-4.3 3.1-7.1z"
                  />
                  <path
                    fill="#08180c"
                    d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.4c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H3v2.5C4.7 19.9 8.1 22 12 22z"
                  />
                  <path
                    fill="#08180c"
                    d="M6.3 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.5H3C2.4 8.9 2 10.4 2 12s.4 3.1 1 4.5L6.3 14z"
                  />
                  <path
                    fill="#08180c"
                    d="M12 5.8c1.5 0 2.8.5 3.8 1.5l2.9-2.9C17 2.8 14.7 2 12 2 8.1 2 4.7 4.1 3 7.5L6.3 10c.8-2.4 3-4.2 5.7-4.2z"
                  />
                </svg>
                <span>Google ile Giriş Yap</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="relative z-10 pb-8 text-center text-xs text-[#8ea393]">
        Tüm kullanıcı verileri Firestore güvenlik kurallarıyla korunur.
      </div>
    </div>
  );
};
