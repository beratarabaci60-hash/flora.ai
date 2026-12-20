import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Flora AI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flora-bg-mesh flex items-center justify-center p-6">
          <div className="flora-card max-w-sm w-full rounded-3xl p-6 text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-amber-300 mx-auto" />
            <h2 className="text-lg font-semibold text-white">Bir sorun oluştu</h2>
            <p className="text-xs text-[#a5bba9] leading-relaxed break-words">
              Uygulama verisi yüklenirken hata oluştu. Lütfen sayfayı yenileyin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-xl flora-cta font-semibold text-sm inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Yeniden Yükle</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
