import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Image as ImageIcon,
  X,
  ExternalLink,
  Loader2,
  Trash2,
  WifiOff,
  Globe,
  ShieldCheck,
  Info,
  RotateCcw,
} from 'lucide-react';
import type { ChatMessage, PlantRecord } from '../types';
import { FloraLogo } from '../components/FloraLogo';
import { floraApi } from '../lib/api';
import { processImageSource, type ProcessedImage } from '../lib/imageUtils';

interface AssistantScreenProps {
  messages: ChatMessage[];
  plants: PlantRecord[];
  isOnline: boolean;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onSaveMessage: (msg: ChatMessage, rawPhotoDataUrl?: string) => Promise<void>;
  onClearMessages: () => Promise<void>;
}

const SUGGESTIONS = [
  'Bu yaprak neden sarardı?',
  'Bitkim daha fazla nasıl çiçek açar?',
  'Hangi gübreyi ne zaman kullanmalıyım?',
  'Mantar lekesini diğer yapraklara bulaşmadan nasıl önlerim?',
];

function renderBoldInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#f5f9f6]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function renderFormattedText(raw: string): React.ReactNode {
  const lines = raw.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyIdx: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyIdx}`} className="space-y-1.5 pl-4 list-disc marker:text-[#8ee068]/80">
        {listItems.map((item, i) => (
          <li key={`li-${keyIdx}-${i}`} className="text-[#e1eee3] leading-relaxed">
            {renderBoldInline(item, `li-${keyIdx}-${i}`)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }
    flushList(idx);
    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${idx}`} className="font-semibold text-[#b8f596] pt-1">
          {renderBoldInline(headingMatch[1], `h-${idx}`)}
        </p>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-[#e1eee3] leading-relaxed">
        {renderBoldInline(trimmed, `p-${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="space-y-2">{blocks}</div>;
}

export const AssistantScreen: React.FC<AssistantScreenProps> = ({
  messages,
  plants,
  isOnline,
  initialPrompt,
  onClearInitialPrompt,
  onSaveMessage,
  onClearMessages,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<ProcessedImage | null>(null);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  const handleAttachFile = async (file: File) => {
    try {
      const processed = await processImageSource(file, 1024, 0.8);
      setAttachment(processed);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const sendMessage = async (textOverride?: string, skipSaveUser = false) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed && !attachment) return;
    if (!isOnline) {
      setError('Flora Asistan için internet bağlantısı gerekiyor.');
      return;
    }

    const questionText = trimmed || 'Bu bitki fotoğrafını inceleyebilir misin?';
    const currentAttach = attachment;

    if (!skipSaveUser) {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: questionText,
        createdAt: new Date().toISOString(),
        imageUrl: currentAttach?.dataUrl,
      };
      setInput('');
      setAttachment(null);
      await onSaveMessage(userMsg, currentAttach?.dataUrl);
    }

    setSending(true);
    setError(null);
    setLastFailedText(null);

    try {
      const plantSummaries = plants
        .slice(0, 12)
        .map(
          (p) =>
            `- ${p.nickname || p.turkceAd} (${p.bilimselAd}) | Durum: ${p.healthStatus} | Son analiz: ${p.lastAnalysisDate.slice(0, 10)} | Özet: ${p.lastSummary} | Geçmiş sorunlar: ${p.diseaseHistory.map((d) => d.name).join(', ') || 'Yok'}`
        );

      const reply = await floraApi.assistant({
        message: questionText,
        history: messages.map((m) => ({ role: m.role, text: m.text })),
        plantSummaries,
        imageBase64: currentAttach?.base64,
        mimeType: currentAttach?.mimeType,
        useWebSearch,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: reply.text,
        createdAt: new Date().toISOString(),
        sources: reply.sources,
        grounded: reply.grounded,
        verificationNote: reply.verificationNote,
      };
      await onSaveMessage(assistantMsg);
    } catch (err) {
      setError((err as Error).message || 'Yanıt alınamadı. Lütfen tekrar deneyin.');
      setLastFailedText(questionText);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flora-assistant-shell flex flex-col flex-1 min-h-0 h-[100dvh] lg:h-screen w-full flora-bg-mesh pt-safe">
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-4 py-3.5 bg-[#07100a]/90 backdrop-blur-xl border-b border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <FloraLogo size={34} withBackdrop />
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-[#f5f9f6] leading-tight truncate">
              Flora Asistan
            </h1>
            <p className="text-[11px] text-[#8ea393] truncate">
              {plants.length > 0
                ? `${plants.length} kayıtlı bitkiniz dikkate alınıyor`
                : 'Türkçe bitki bakım danışmanı'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setUseWebSearch((prev) => !prev)}
            aria-pressed={useWebSearch}
            title="Web doğrulama aramasını aç veya kapat"
            className={`h-9 px-2.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              useWebSearch
                ? 'bg-[#8ee068]/18 border-[#8ee068]/40 text-[#b8f596]'
                : 'bg-[#122017] border-white/[0.09] text-[#8ea393] hover:text-[#dcebe0]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{useWebSearch ? 'Web Açık' : 'Web Kapalı'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearMessages();
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8fa594] hover:text-rose-300 hover:bg-white/[0.06] cursor-pointer"
              aria-label="Sohbeti temizle"
            >
              <Trash2 className="w-[17px] h-[17px]" />
            </button>
          )}
        </div>
      </header>

      {/* Messages area */}
      <div className="flex-1 min-h-0 overflow-y-auto flora-scroll px-4 py-4 space-y-4 max-w-3xl w-full mx-auto">
        {!isOnline && (
          <div className="rounded-2xl bg-amber-950/35 border border-amber-400/25 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-200">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Çevrimdışı moddasınız. Yeni soru göndermek için internet gerekli.</span>
          </div>
        )}

        {/* Welcome Greeting Bubble */}
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#132619] border border-[#8ee068]/30 flex items-center justify-center shrink-0">
            <FloraLogo size={22} />
          </div>
          <div className="flora-card rounded-2xl rounded-tl-md px-4 py-3.5 max-w-[88%] text-sm text-[#e1eee3] leading-relaxed space-y-2.5">
            <p>
              <strong className="text-white">Merhaba!</strong> Bitkin hakkında aklına gelen her soruyu yazabilir veya doğrudan fotoğraf gönderebilirsin.
            </p>
            <p className="text-[11.5px] text-[#90a894] leading-relaxed">
              İlaç veya ruhsat sorarken üstteki <strong className="text-[#c5ecc0]">Web</strong> düğmesini açarak canlı kaynak doğrulaması deneyebilirsin; doğrulanamayan hiçbir bilgi resmî kaynak gibi sunulmaz.
            </p>
            <div className="space-y-1.5 pt-0.5">
              <p className="text-xs text-[#95aa9a]">Örnek sorular:</p>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => sendMessage(s)}
                    className="text-left text-xs px-3 py-1.5 rounded-xl bg-[#182c1e] border border-[#8ee068]/20 text-[#cce8c4] hover:bg-[#223d2a] transition-colors cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Conversation turns */}
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div className="w-9 h-9 rounded-full bg-[#132619] border border-[#8ee068]/30 flex items-center justify-center shrink-0">
                  <FloraLogo size={22} />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2.5 ${
                  isUser
                    ? 'bg-gradient-to-br from-[#234029] to-[#1b3220] border border-[#8ee068]/28 text-[#f3faf4] rounded-tr-md'
                    : 'flora-card text-[#e1eee3] rounded-tl-md'
                }`}
              >
                {msg.imageUrl && (
                  <img
                    src={msg.imageUrl}
                    alt="Eklenen bitki fotoğrafı"
                    className="rounded-xl max-h-48 w-auto object-cover border border-white/10"
                  />
                )}

                {isUser ? (
                  <p className="whitespace-pre-line">{msg.text}</p>
                ) : (
                  renderFormattedText(msg.text)
                )}

                {!isUser && msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9be874]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Doğrulanan Kaynaklar</span>
                    </div>
                    {msg.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs text-[#91db72] hover:underline break-all"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}

                {!isUser && msg.verificationNote && (
                  <div className="pt-2 border-t border-white/[0.06] flex items-start gap-1.5 text-[11px] text-[#8da392] leading-snug">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#7f9684]" />
                    <span>{msg.verificationNote}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#132619] border border-[#8ee068]/30 flex items-center justify-center shrink-0">
              <FloraLogo size={22} />
            </div>
            <div className="flora-card rounded-2xl rounded-tl-md px-4 py-3 flex items-center gap-2.5 text-sm text-[#a6bea9]">
              <Loader2 className="w-4 h-4 animate-spin text-[#8ee068]" />
              <span>
                {useWebSearch
                  ? 'Web kaynakları kontrol ediliyor...'
                  : 'Flora Asistan yanıt hazırlıyor...'}
              </span>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-950/40 border border-red-400/30 px-4 py-3 text-xs text-red-200 flex items-center justify-between gap-3">
            <span>{error}</span>
            {lastFailedText && (
              <button
                type="button"
                onClick={() => sendMessage(lastFailedText, true)}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-900/50 border border-red-300/30 text-red-100 hover:bg-red-800/50 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Tekrar Dene</span>
              </button>
            )}
          </div>
        )}

        <div ref={bottomRef} className="h-2" />
      </div>

      {/* Input Bar */}
      <div className="flora-assistant-input shrink-0 bg-[#0a140e]/92 backdrop-blur-xl border-t border-white/[0.07] px-3 pt-2.5 pb-[calc(5.6rem+env(safe-area-inset-bottom,0px))] lg:pb-4">
        <div className="max-w-3xl mx-auto">
          {attachment && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-xl bg-[#16291c] border border-[#8ee068]/25 p-1.5 pr-3">
              <img
                src={attachment.dataUrl}
                alt="Seçilen görsel"
                className="w-10 h-10 rounded-lg object-cover"
              />
              <span className="text-xs text-[#d6e9d2]">Fotoğraf eklendi</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-[#9cb2a1] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleAttachFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-11 h-11 rounded-full bg-[#132218] border border-white/[0.09] flex items-center justify-center text-[#b7ccb9] hover:text-white shrink-0 cursor-pointer"
              aria-label="Fotoğraf ekle"
            >
              <ImageIcon className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Sorunu yaz..."
              className="flex-1 h-11 rounded-full bg-[#111d15] border border-white/[0.1] px-4 text-sm text-white placeholder:text-[#788f7d] focus:outline-none focus:border-[#8ee068]/60"
            />

            <button
              type="submit"
              disabled={sending || (!input.trim() && !attachment)}
              className="w-11 h-11 rounded-full flora-cta flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer"
              aria-label="Gönder"
            >
              <Send className="w-[18px] h-[18px]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
