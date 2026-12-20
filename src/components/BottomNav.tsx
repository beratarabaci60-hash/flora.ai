import React from 'react';
import {
  Home,
  Sprout,
  ScanLine,
  MessageCircle,
  UserRound,
  Bell,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import type { AppTab, ViewMode } from '../types';
import { FloraLogo } from './FloraLogo';
import { ViewModeToggle } from './ViewModeToggle';

interface NavigationProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  reminderCount: number;
  plantCount?: number;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: 'home',
    label: 'Ana Sayfa',
    shortLabel: 'Ana Sayfa',
    subtitle: 'Kontrol paneli',
    icon: Home,
  },
  {
    id: 'plants',
    label: 'Bitkilerim',
    shortLabel: 'Bitkiler',
    subtitle: 'Gelişim ve bakım',
    icon: Sprout,
  },
  {
    id: 'scan',
    label: 'Bitki Tara',
    shortLabel: 'Tara',
    subtitle: 'Kamera & galeri',
    icon: ScanLine,
  },
  {
    id: 'assistant',
    label: 'Flora Asistan',
    shortLabel: 'Asistan',
    subtitle: 'Türkçe danışman',
    icon: MessageCircle,
  },
  {
    id: 'profile',
    label: 'Profil & Ayarlar',
    shortLabel: 'Profil',
    subtitle: 'Hesap ve veriler',
    icon: UserRound,
  },
];

export const BottomNav: React.FC<
  Omit<NavigationProps, 'viewMode' | 'onChangeViewMode'> & { forceVisible?: boolean }
> = ({ activeTab, onSelectTab, reminderCount, plantCount = 0, forceVisible = false }) => {
  return (
    <nav
      aria-label="Alt navigasyon"
      className={`flora-dock-shell ${
        forceVisible ? 'block' : 'lg:hidden'
      } fixed bottom-0 left-0 right-0 z-40 px-2.5 pb-[calc(0.55rem+env(safe-area-inset-bottom,0px))] pt-1 pointer-events-none`}
    >
      <div className="pointer-events-auto max-w-[412px] mx-auto rounded-[28px] bg-[#0a150e]/92 backdrop-blur-2xl border border-[#9be874]/14 shadow-[0_14px_38px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.06)] px-1.5 h-[68px] grid grid-cols-5 items-center">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isScan = item.id === 'scan';

          if (isScan) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className="flex flex-col items-center justify-center -mt-6 focus-visible:outline-none group cursor-pointer"
                aria-label="Bitki Tara"
                aria-current={isActive ? 'page' : undefined}
              >
                <span
                  className={`relative w-[54px] h-[54px] rounded-full flex items-center justify-center transition-all duration-200 group-active:scale-95 ${
                    isActive
                      ? 'bg-gradient-to-br from-[#beff8d] via-[#86de5d] to-[#4fb53e] text-[#061409] shadow-[0_8px_28px_rgba(125,216,87,0.58)] ring-[5px] ring-[#07100a]'
                      : 'bg-gradient-to-br from-[#9ee874] via-[#73d14d] to-[#46a839] text-[#061409] shadow-[0_6px_22px_rgba(100,198,66,0.38)] ring-[5px] ring-[#07100a] group-hover:brightness-105'
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={2.2} />
                </span>
                <span
                  className={`text-[10.5px] font-semibold mt-1 whitespace-nowrap tracking-tight transition-colors ${
                    isActive ? 'text-[#a8f282]' : 'text-[#a7b9ab]'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className="relative flex flex-col items-center justify-center gap-0.5 h-[56px] rounded-2xl focus-visible:outline-none active:scale-95 transition-all cursor-pointer group"
              aria-current={isActive ? 'page' : undefined}
            >
              <span
                className={`relative px-3.5 py-1.5 rounded-2xl transition-all duration-200 ${
                  isActive
                    ? 'bg-[#8ee068]/16 border border-[#8ee068]/26 shadow-[0_0_16px_rgba(142,224,104,0.16)]'
                    : 'bg-transparent border border-transparent group-hover:bg-white/[0.04]'
                }`}
              >
                <Icon
                  className={`w-[20px] h-[20px] transition-colors ${
                    isActive ? 'text-[#9be874]' : 'text-[#7f9484] group-hover:text-[#cfe2d3]'
                  }`}
                  strokeWidth={isActive ? 2.15 : 1.75}
                />
                {item.id === 'home' && reminderCount > 0 && (
                  <span className="absolute -top-0.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#8ee068] text-[#07140a] text-[9.5px] font-bold flex items-center justify-center tabular-nums shadow">
                    {reminderCount > 9 ? '9+' : reminderCount}
                  </span>
                )}
                {item.id === 'plants' && plantCount > 0 && !isActive && (
                  <span className="absolute top-0.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#8ee068]/80" />
                )}
              </span>
              <span
                className={`text-[10px] font-medium whitespace-nowrap tracking-tight transition-colors ${
                  isActive ? 'text-[#f3faf4]' : 'text-[#7f9484] group-hover:text-[#bfd3c3]'
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const DesktopSidebar: React.FC<
  NavigationProps & { onOpenWelcome: () => void }
> = ({
  activeTab,
  onSelectTab,
  reminderCount,
  plantCount = 0,
  viewMode,
  onChangeViewMode,
  onOpenWelcome,
}) => {
  const mainItems = NAV_ITEMS.filter((i) => i.id === 'home' || i.id === 'plants');
  const toolItems = NAV_ITEMS.filter((i) => i.id === 'assistant' || i.id === 'profile');

  return (
    <aside className="hidden lg:flex flex-col w-[272px] shrink-0 border-r border-[#9be874]/10 bg-gradient-to-b from-[#09140d]/96 via-[#08110c]/96 to-[#060d09]/98 backdrop-blur-2xl sticky top-0 h-screen px-4 py-5 select-none">
      {/* Brand Header */}
      <button
        type="button"
        onClick={onOpenWelcome}
        className="flex items-center gap-3 px-2 mb-5 text-left group cursor-pointer"
      >
        <div className="transition-transform duration-200 group-hover:scale-105">
          <FloraLogo size={40} withBackdrop />
        </div>
        <div className="min-w-0">
          <div className="font-display font-bold text-[19px] text-[#f5f9f6] leading-tight tracking-tight">
            Flora AI
          </div>
          <div className="text-[11.5px] text-[#8ea594] truncate">Doğanın akıllı yardımcısı</div>
        </div>
      </button>

      {/* Primary Scan CTA Button */}
      <button
        type="button"
        onClick={() => onSelectTab('scan')}
        className={`w-full mb-5 h-12 px-4 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
          activeTab === 'scan'
            ? 'bg-gradient-to-br from-[#b8ff8a] to-[#5ec443] text-[#07150a] shadow-[0_10px_28px_-6px_rgba(125,216,87,0.5)]'
            : 'flora-cta'
        }`}
      >
        <ScanLine className="w-[18px] h-[18px]" strokeWidth={2.2} />
        <span>Bitki Tara</span>
      </button>

      {/* Navigation Sections */}
      <nav className="flex-1 flex flex-col gap-5 overflow-y-auto flora-scroll pr-0.5" aria-label="Masaüstü navigasyon">
        <div>
          <div className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#6d8574]">
            Genel
          </div>
          <div className="flex flex-col gap-1">
            {mainItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-gradient-to-r from-[#1a3322] to-[#132519] text-[#f5f9f6] border-[#8ee068]/28 shadow-[0_6px_18px_rgba(0,0,0,0.22)]'
                      : 'text-[#9cb2a1] hover:text-[#f5f9f6] hover:bg-white/[0.04] border-transparent'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[#8ee068]/18 text-[#9be874]'
                        : 'bg-white/[0.04] text-[#7f9585] group-hover:text-[#cfe4d4]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.1 : 1.8} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium leading-tight truncate">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-[#738a79] truncate mt-0.5">
                      {item.subtitle}
                    </span>
                  </span>
                  {item.id === 'plants' && plantCount > 0 && (
                    <span className="min-w-[22px] h-5 px-1.5 rounded-full bg-[#8ee068]/15 border border-[#8ee068]/25 text-[10.5px] font-semibold text-[#a5ee7e] flex items-center justify-center tabular-nums">
                      {plantCount}
                    </span>
                  )}
                  {item.id === 'home' && reminderCount > 0 && (
                    <span className="min-w-[22px] h-5 px-1.5 rounded-full bg-[#8ee068] text-[#07150a] text-[10.5px] font-bold flex items-center justify-center tabular-nums">
                      {reminderCount > 9 ? '9+' : reminderCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#6d8574]">
            Araçlar
          </div>
          <div className="flex flex-col gap-1">
            {toolItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-gradient-to-r from-[#1a3322] to-[#132519] text-[#f5f9f6] border-[#8ee068]/28 shadow-[0_6px_18px_rgba(0,0,0,0.22)]'
                      : 'text-[#9cb2a1] hover:text-[#f5f9f6] hover:bg-white/[0.04] border-transparent'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[#8ee068]/18 text-[#9be874]'
                        : 'bg-white/[0.04] text-[#7f9585] group-hover:text-[#cfe4d4]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.1 : 1.8} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium leading-tight truncate">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-[#738a79] truncate mt-0.5">
                      {item.subtitle}
                    </span>
                  </span>
                  {item.id === 'assistant' && !isActive && (
                    <Sparkles className="w-3.5 h-3.5 text-[#8ee068]/70 shrink-0" />
                  )}
                  {isActive && <ChevronRight className="w-4 h-4 text-[#8ee068] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Compact Overview */}
        <div className="mt-auto rounded-2xl bg-[#0e1c13]/90 border border-white/[0.07] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#9eb5a3]">
            <span className="inline-flex items-center gap-1.5">
              <Sprout className="w-3.5 h-3.5 text-[#8ee068]" />
              Kayıtlı Bitki
            </span>
            <span className="font-semibold text-[#f3faf4] tabular-nums">{plantCount}</span>
          </div>
          <div className="h-px bg-white/[0.06]" />
          <div className="flex items-center justify-between text-xs text-[#9eb5a3]">
            <span className="inline-flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-amber-300" />
              Bekleyen Bakım
            </span>
            <span className="font-semibold text-[#f3faf4] tabular-nums">{reminderCount}</span>
          </div>
        </div>
      </nav>

      {/* View Mode Switcher */}
      <div className="pt-4 mt-4 border-t border-white/[0.07] space-y-2">
        <div className="px-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#6d8574]">
          Görünüm Modu
        </div>
        <ViewModeToggle viewMode={viewMode} onChange={onChangeViewMode} className="w-full" />
      </div>
    </aside>
  );
};
