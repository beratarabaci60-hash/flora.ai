import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import type {
  AnalysisResult,
  AppSettings,
  AppTab,
  CareReminder,
  ChatMessage,
  DailyTip,
  PlantRecord,
  ServerHealth,
  ViewMode,
} from './types';
import { auth, testConnection } from './lib/firebase';
import {
  addPlantGrowthPhoto,
  addPlantTreatmentLog,
  clearUserMessages,
  createUserReminder,
  deleteAllUserData,
  deletePlantAndPhotos,
  deleteUserReminder,
  exportUserData,
  loadOrCreateProfile,
  loadUserAnalyses,
  loadUserDailyTip,
  loadUserMessages,
  loadUserPlants,
  loadUserReminders,
  saveAnalysisRecord,
  savePlantFromAnalysis,
  saveProfileSettings,
  saveUserDailyTip,
  saveUserMessage,
  saveUserPhoto,
  toggleUserReminder,
  updateAnalysisVerifiedTreatment,
  updatePlantNickname,
} from './lib/firestoreStore';
import { floraApi } from './lib/api';
import { DEFAULT_SETTINGS, localStore } from './lib/storage';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AuthGate } from './components/AuthGate';
import { BottomNav, DesktopSidebar } from './components/BottomNav';
import { ViewModeToggle } from './components/ViewModeToggle';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ScannerScreen } from './screens/ScannerScreen';
import { AnalysisResultScreen } from './screens/AnalysisResultScreen';
import { PlantsScreen } from './screens/PlantsScreen';
import { AssistantScreen } from './screens/AssistantScreen';
import { ProfileScreen } from './screens/ProfileScreen';

export default function App() {
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [showWelcome, setShowWelcome] = useState<boolean>(false);
  const [syncLoading, setSyncLoading] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem('flora_view_mode');
      if (saved === 'mobile' || saved === 'desktop') return saved;
    } catch {
      // ignore storage restrictions
    }
    return typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'desktop' : 'mobile';
  });

  const handleChangeViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('flora_view_mode', mode);
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [plants, setPlants] = useState<PlantRecord[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisResult[]>([]);
  const [reminders, setReminders] = useState<CareReminder[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [dailyTip, setDailyTip] = useState<DailyTip | null>(null);
  const [dailyTipError, setDailyTipError] = useState<string | null>(null);
  const [dailyTipLoading, setDailyTipLoading] = useState(false);

  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisResult | null>(null);
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [pendingGalleryFile, setPendingGalleryFile] = useState<File | null>(null);
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState<string | null>(null);

  const uid = user?.uid || null;

  // Boot connection check & Auth listener
  useEffect(() => {
    testConnection();
    floraApi
      .health()
      .then((h) => setHealth(h))
      .catch(() => {});

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        // Clear in-memory & cached state so another user never sees prior data
        setPlants([]);
        setAnalyses([]);
        setReminders([]);
        setChatMessages([]);
        setDailyTip(null);
        setSettings(DEFAULT_SETTINGS);
        setActiveAnalysis(null);
        setSelectedPlantId(null);
        localStore.clearAll();
      }
    });
    return () => unsub();
  }, []);

  const fetchDailyTip = useCallback(
    async (plantList: PlantRecord[], currentUid: string) => {
      if (!navigator.onLine) {
        setDailyTipError('Günün önerisi için internet bağlantısı gerekiyor.');
        return;
      }
      setDailyTipLoading(true);
      setDailyTipError(null);
      try {
        const tip = await floraApi.dailyTip(plantList.map((p) => p.turkceAd));
        setDailyTip(tip);
        await saveUserDailyTip(currentUid, tip).catch(() => {});
      } catch (err) {
        setDailyTipError((err as Error).message || 'Günün önerisi yüklenemedi.');
      } finally {
        setDailyTipLoading(false);
      }
    },
    []
  );

  // Hydrate strictly scoped per-user Firestore data when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    const currentUid = user.uid;

    setSyncLoading(true);
    (async () => {
      try {
        const [profile, loadedPlants, loadedAnalyses, loadedReminders, loadedMsgs, loadedTip] =
          await Promise.all([
            loadOrCreateProfile(currentUid, {
              displayName: user.displayName || '',
              email: user.email,
            }),
            loadUserPlants(currentUid),
            loadUserAnalyses(currentUid),
            loadUserReminders(currentUid),
            loadUserMessages(currentUid),
            loadUserDailyTip(currentUid),
          ]);

        if (!active) return;

        setSettings(profile);
        setShowWelcome(!profile.hasSeenWelcome);
        setPlants(loadedPlants);
        setAnalyses(loadedAnalyses);
        setReminders(loadedReminders);
        setChatMessages(loadedMsgs);
        setDailyTip(loadedTip);

        const today = new Date().toISOString().slice(0, 10);
        if (!loadedTip || loadedTip.date !== today) {
          fetchDailyTip(loadedPlants, currentUid);
        }
      } catch (err) {
        console.error('Per-user Firestore hydrate error:', err);
      } finally {
        if (active) setSyncLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, user, fetchDailyTip]);

  const updateSettings = async (next: AppSettings) => {
    setSettings(next);
    if (uid) {
      await saveProfileSettings(uid, next).catch((e) => console.error(e));
    }
  };

  const handleStartFromWelcome = async () => {
    const next = { ...settings, hasSeenWelcome: true };
    setShowWelcome(false);
    setActiveTab('home');
    await updateSettings(next);
  };

  const handleSelectTab = (tab: AppTab) => {
    setActiveAnalysis(null);
    if (tab !== 'plants') setSelectedPlantId(null);
    setActiveTab(tab);
  };

  const handleOpenScanner = () => {
    setActiveAnalysis(null);
    setActiveTab('scan');
  };

  const handlePickGalleryFile = (file: File) => {
    setActiveAnalysis(null);
    setPendingGalleryFile(file);
    setActiveTab('scan');
  };

  const handleAnalysisComplete = async (result: AnalysisResult) => {
    let enriched: AnalysisResult = result;
    if (uid) {
      try {
        let photoId: string | undefined;
        let storedDataUrl = result.imageDataUrl;
        if (result.imageDataUrl) {
          const savedPhoto = await saveUserPhoto(uid, result.imageDataUrl);
          photoId = savedPhoto.photoId;
          storedDataUrl = savedPhoto.dataUrl;
        }
        enriched = {
          ...result,
          photoId,
          imageDataUrl: storedDataUrl,
          imageUrl: storedDataUrl,
        };
        await saveAnalysisRecord(uid, enriched, photoId);
      } catch (err) {
        console.error('Failed to persist analysis to Firestore:', err);
      }
    }

    setAnalyses((prev) => [enriched, ...prev.filter((x) => x.id !== enriched.id)].slice(0, 60));
    setActiveAnalysis(enriched);
  };

  const handleUpdateAnalysis = async (updated: AnalysisResult) => {
    setActiveAnalysis(updated);
    setAnalyses((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    if (uid && updated.verifiedTreatments) {
      await updateAnalysisVerifiedTreatment(uid, updated.id, updated.verifiedTreatments).catch((e) =>
        console.error(e)
      );
    }
  };

  const handleSavePlantFromAnalysis = async (analysis: AnalysisResult) => {
    if (!uid) return;
    const saved = await savePlantFromAnalysis(uid, analysis);
    setPlants((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
  };

  const handleRenamePlant = async (plantId: string, nickname: string) => {
    if (!uid) return;
    await updatePlantNickname(uid, plantId, nickname);
    setPlants((prev) =>
      prev.map((p) => (p.id === plantId ? { ...p, nickname: nickname.trim() || undefined } : p))
    );
  };

  const handleLogTreatment = async (plant: PlantRecord, issueName: string, action: string) => {
    if (!uid) return;
    const nextHistory: PlantRecord['treatmentHistory'] = [
      {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        issueName,
        action,
      },
      ...plant.treatmentHistory,
    ];
    await addPlantTreatmentLog(uid, plant.id, nextHistory);
    setPlants((prev) =>
      prev.map((p) => (p.id === plant.id ? { ...p, treatmentHistory: nextHistory } : p))
    );
  };

  const handleAddGrowthPhoto = async (
    plant: PlantRecord,
    processedDataUrl: string,
    processedBase64: string,
    processedMime: string,
    appliedTreatment?: string
  ) => {
    if (!uid) return;
    const savedPhoto = await saveUserPhoto(uid, processedDataUrl);
    const latest = plant.photos[plant.photos.length - 1];
    let comparison: {
      symptomTrend: 'İyileşme Eğilimi' | 'Benzer Görünüm' | 'Belirti Artışı' | 'İlk Kayıt' | 'Değerlendirilemedi';
      summary: string;
      visibleChanges: string[];
      comparisonNote: string;
    } = {
      symptomTrend: 'İlk Kayıt',
      summary: 'Yeni gelişim fotoğrafı kaydedildi.',
      visibleChanges: [],
      comparisonNote: '',
    };

    if (latest?.imageUrl && latest.imageUrl.startsWith('data:image/')) {
      const comp = await floraApi.compareGrowth({
        plantName: `${plant.turkceAd} (${plant.bilimselAd})`,
        previousImageBase64: latest.imageUrl,
        previousMimeType: 'image/jpeg',
        previousDate: latest.date.slice(0, 10),
        imageBase64: processedBase64,
        mimeType: processedMime,
        appliedTreatment,
      });
      comparison = {
        symptomTrend: comp.symptomTrend,
        summary: comp.summary,
        visibleChanges: comp.visibleChanges,
        comparisonNote: [comp.nextStepAdvice, comp.limitationNote].filter(Boolean).join(' '),
      };
    }

    const nowIso = new Date().toISOString();
    const nextTreatmentHistory = appliedTreatment
      ? [
          {
            id: crypto.randomUUID(),
            date: nowIso,
            issueName: 'Gelişim Takibi',
            action: appliedTreatment,
          },
          ...plant.treatmentHistory,
        ]
      : plant.treatmentHistory;

    const newEntry = await addPlantGrowthPhoto(
      uid,
      plant,
      {
        photoId: savedPhoto.photoId,
        date: nowIso,
        imageUrl: savedPhoto.dataUrl,
        scanTarget: 'whole',
        summary: comparison.summary,
        comparisonNote: comparison.comparisonNote,
        visibleChanges: comparison.visibleChanges,
        symptomTrend: comparison.symptomTrend,
        appliedTreatment,
      },
      nextTreatmentHistory
    );

    setPlants((prev) =>
      prev.map((p) =>
        p.id === plant.id
          ? {
              ...p,
              lastAnalysisDate: nowIso,
              lastSummary: comparison.summary,
              treatmentHistory: nextTreatmentHistory,
              photos: [...p.photos, newEntry],
            }
          : p
      )
    );
  };

  const handleDeletePlant = async (id: string) => {
    if (!uid) return;
    await deletePlantAndPhotos(uid, id);
    setPlants((prev) => prev.filter((p) => p.id !== id));
    setReminders((prev) => prev.filter((r) => r.plantId !== id));
  };

  const handleCreateReminder = async (payload: Omit<CareReminder, 'id' | 'completed'>) => {
    if (!uid) return;
    const created = await createUserReminder(uid, payload);
    setReminders((prev) => [created, ...prev]);
  };

  const handleToggleReminder = async (reminder: CareReminder) => {
    if (!uid) return;
    const nextCompleted = !reminder.completed;
    await toggleUserReminder(uid, reminder.id, nextCompleted);
    setReminders((prev) =>
      prev.map((r) => (r.id === reminder.id ? { ...r, completed: nextCompleted } : r))
    );
  };

  const handleDeleteReminder = async (id: string) => {
    if (!uid) return;
    await deleteUserReminder(uid, id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveMessage = async (msg: ChatMessage, rawPhotoDataUrl?: string) => {
    let savedMsg = msg;
    if (uid && rawPhotoDataUrl) {
      try {
        const savedPhoto = await saveUserPhoto(uid, rawPhotoDataUrl);
        savedMsg = { ...msg, photoId: savedPhoto.photoId, imageUrl: savedPhoto.dataUrl };
      } catch {
        // Keep inline preview if photo upload fails
      }
    }
    setChatMessages((prev) => [...prev, savedMsg]);
    if (uid) {
      await saveUserMessage(uid, savedMsg).catch((e) => console.error(e));
    }
  };

  const handleClearMessages = async () => {
    if (!uid) return;
    await clearUserMessages(uid);
    setChatMessages([]);
  };

  const handleExportData = async () => {
    if (!uid) return;
    await exportUserData(uid);
  };

  const handleResetAllData = async () => {
    if (!uid) return;
    await deleteAllUserData(uid);
    setPlants([]);
    setAnalyses([]);
    setReminders([]);
    setChatMessages([]);
    setDailyTip(null);
    setActiveAnalysis(null);
    setSelectedPlantId(null);
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleAskAssistantFromResult = (prompt: string) => {
    setActiveAnalysis(null);
    setPendingAssistantPrompt(prompt);
    setActiveTab('assistant');
  };

  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flora-bg-mesh flex flex-col items-center justify-center gap-3 text-[#d5e7d7]">
        <Loader2 className="w-8 h-8 text-[#8ee068] animate-spin" />
        <p className="text-sm">Flora AI hazırlanıyor...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (syncLoading && plants.length === 0 && analyses.length === 0 && !settings.hasSeenWelcome) {
    return (
      <div className="min-h-[100dvh] flora-bg-mesh flex flex-col items-center justify-center gap-3 text-[#d5e7d7]">
        <Loader2 className="w-8 h-8 text-[#8ee068] animate-spin" />
        <p className="text-sm">Hesap verileriniz yükleniyor...</p>
      </div>
    );
  }

  if (showWelcome) {
    return <WelcomeScreen onStart={handleStartFromWelcome} />;
  }

  const activeReminderCount = reminders.filter((r) => !r.completed).length;
  const savedPlantForActiveAnalysis = activeAnalysis
    ? plants.find((p) => p.latestAnalysisId === activeAnalysis.id)
    : undefined;

  const isPhoneFrame = viewMode === 'mobile';

  const screenContent = activeAnalysis ? (
    <AnalysisResultScreen
      analysis={activeAnalysis}
      isSaved={Boolean(savedPlantForActiveAnalysis)}
      onSaveToPlants={handleSavePlantFromAnalysis}
      onOpenSavedPlant={() => {
        if (savedPlantForActiveAnalysis) {
          setSelectedPlantId(savedPlantForActiveAnalysis.id);
          setActiveAnalysis(null);
          setActiveTab('plants');
        }
      }}
      onAskAssistant={handleAskAssistantFromResult}
      onUpdateAnalysis={handleUpdateAnalysis}
      onBack={() => setActiveAnalysis(null)}
    />
  ) : activeTab === 'home' ? (
    <HomeScreen
      settings={settings}
      plants={plants}
      analyses={analyses}
      reminders={reminders}
      dailyTip={dailyTip}
      dailyTipError={dailyTipError}
      dailyTipLoading={dailyTipLoading}
      isOnline={isOnline}
      geminiConfigured={health ? health.geminiConfigured : null}
      onRefreshTip={() => uid && fetchDailyTip(plants, uid)}
      onOpenScanner={handleOpenScanner}
      onPickGalleryFile={handlePickGalleryFile}
      onOpenAnalysis={(a) => setActiveAnalysis(a)}
      onOpenPlant={(p) => {
        setSelectedPlantId(p.id);
        setActiveTab('plants');
      }}
      onOpenPlantsTab={() => handleSelectTab('plants')}
      onOpenProfileTab={() => handleSelectTab('profile')}
      onToggleReminder={handleToggleReminder}
      onCreateReminder={handleCreateReminder}
      viewMode={viewMode}
      onChangeViewMode={handleChangeViewMode}
    />
  ) : activeTab === 'scan' ? (
    <ScannerScreen
      blurCheckEnabled={settings.blurCheckEnabled}
      isOnline={isOnline}
      initialFile={pendingGalleryFile}
      onClearInitialFile={() => setPendingGalleryFile(null)}
      onAnalysisComplete={handleAnalysisComplete}
      onBack={() => handleSelectTab('home')}
    />
  ) : activeTab === 'plants' ? (
    <PlantsScreen
      plants={plants}
      analyses={analyses}
      reminders={reminders}
      selectedPlantId={selectedPlantId}
      isOnline={isOnline}
      onSelectPlant={setSelectedPlantId}
      onRenamePlant={handleRenamePlant}
      onLogTreatment={handleLogTreatment}
      onAddGrowthPhoto={handleAddGrowthPhoto}
      onDeletePlant={handleDeletePlant}
      onOpenScanner={handleOpenScanner}
      onOpenAnalysis={(a) => setActiveAnalysis(a)}
      onCreateReminder={handleCreateReminder}
      onToggleReminder={handleToggleReminder}
    />
  ) : activeTab === 'assistant' ? (
    <AssistantScreen
      messages={chatMessages}
      plants={plants}
      isOnline={isOnline}
      initialPrompt={pendingAssistantPrompt}
      onClearInitialPrompt={() => setPendingAssistantPrompt(null)}
      onSaveMessage={handleSaveMessage}
      onClearMessages={handleClearMessages}
    />
  ) : (
    <ProfileScreen
      userEmail={user.email || ''}
      settings={settings}
      plants={plants}
      analyses={analyses}
      reminders={reminders}
      health={health}
      onUpdateSettings={updateSettings}
      onOpenPlantsTab={() => handleSelectTab('plants')}
      onOpenAnalysis={(a) => setActiveAnalysis(a)}
      onOpenWelcome={() => setShowWelcome(true)}
      onToggleReminder={handleToggleReminder}
      onDeleteReminder={handleDeleteReminder}
      onExportData={handleExportData}
      onResetAllData={handleResetAllData}
      onSignOut={handleSignOut}
      viewMode={viewMode}
      onChangeViewMode={handleChangeViewMode}
    />
  );

  if (isPhoneFrame) {
    return (
      <div className="min-h-[100dvh] w-full flora-bg-mesh flex flex-col items-center sm:justify-center sm:py-4 text-[#f5f9f6]">
        {/* Persistent switcher bar visible on tablets/PC when previewing Telefon mode */}
        <div className="hidden sm:flex items-center justify-between w-full max-w-[430px] mb-3 px-1">
          <span className="text-xs font-medium text-[#92aa97] tracking-tight">
            Flora AI · Telefon Görünümü
          </span>
          <ViewModeToggle viewMode={viewMode} onChange={handleChangeViewMode} compact />
        </div>

        <div
          className={`flora-phone-frame flora-bg-mesh flora-scroll flex flex-col ${
            activeTab === 'assistant' && !activeAnalysis ? '!overflow-hidden' : ''
          }`}
        >
          <main
            className={`flex-1 min-w-0 flex flex-col ${
              activeTab === 'assistant' && !activeAnalysis ? 'min-h-0 overflow-hidden' : ''
            }`}
          >
            {screenContent}
          </main>
          <BottomNav
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            reminderCount={activeReminderCount}
            plantCount={plants.length}
            forceVisible
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full flora-bg-mesh flex text-[#f5f9f6]">
      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        reminderCount={activeReminderCount}
        plantCount={plants.length}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        onOpenWelcome={() => setShowWelcome(true)}
      />

      <main className="flex-1 min-w-0 min-h-[100dvh]">{screenContent}</main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        reminderCount={activeReminderCount}
        plantCount={plants.length}
      />
    </div>
  );
}
