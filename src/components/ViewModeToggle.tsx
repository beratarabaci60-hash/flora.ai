import React from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import type { ViewMode } from '../types';

interface ViewModeToggleProps {
  viewMode: ViewMode;
  onChange: (mode: ViewMode) => void;
  compact?: boolean;
  className?: string;
}

export const ViewModeToggle: React.FC<ViewModeToggleProps> = ({
  viewMode,
  onChange,
  compact = false,
  className = '',
}) => {
  return (
    <div
      role="group"
      aria-label="Görünüm modu"
      className={`inline-flex items-center p-1 rounded-2xl bg-[#0c1810]/90 border border-[#8ee068]/18 backdrop-blur-xl shadow-[0_6px_22px_rgba(0,0,0,0.28)] ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange('mobile')}
        aria-pressed={viewMode === 'mobile'}
        title="Telefon Görünümü"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
          compact ? 'px-2.5 h-8 text-xs' : 'flex-1 px-3 h-9 text-xs'
        } ${
          viewMode === 'mobile'
            ? 'bg-gradient-to-br from-[#9be874]/25 to-[#52b843]/20 text-[#b8f596] border border-[#8ee068]/35 shadow-[0_2px_12px_rgba(125,216,87,0.18)]'
            : 'text-[#89a08f] hover:text-[#e7f3e9] border border-transparent'
        }`}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        <span className={compact ? 'hidden sm:inline' : ''}>Telefon</span>
      </button>

      <button
        type="button"
        onClick={() => onChange('desktop')}
        aria-pressed={viewMode === 'desktop'}
        title="PC Görünümü"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
          compact ? 'px-2.5 h-8 text-xs' : 'flex-1 px-3 h-9 text-xs'
        } ${
          viewMode === 'desktop'
            ? 'bg-gradient-to-br from-[#9be874]/25 to-[#52b843]/20 text-[#b8f596] border border-[#8ee068]/35 shadow-[0_2px_12px_rgba(125,216,87,0.18)]'
            : 'text-[#89a08f] hover:text-[#e7f3e9] border border-transparent'
        }`}
      >
        <Monitor className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        <span className={compact ? 'hidden sm:inline' : ''}>PC</span>
      </button>
    </div>
  );
};
