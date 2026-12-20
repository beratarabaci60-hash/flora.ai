import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AnalysisResult,
  AppSettings,
  CareReminder,
  ChatMessage,
  DailyTip,
  GrowthPhotoEntry,
  PlantRecord,
  VerifiedTreatmentResult,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clampStr(val: string | undefined, max: number): string {
  if (!val) return '';
  return val.slice(0, max);
}

/**
 * Compresses an image data URL so it stays strictly below 380KB for safe
 * storage in per-user Firestore photo documents (well under 1MB limit).
 */
export async function compressDataUrlForCloud(dataUrl: string): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
}> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Görsel sıkıştırılamadı.'));
    el.src = dataUrl;
  });

  const attempts = [
    { maxDim: 820, quality: 0.72 },
    { maxDim: 680, quality: 0.64 },
    { maxDim: 540, quality: 0.56 },
    { maxDim: 420, quality: 0.5 },
  ];

  let out = { dataUrl: '', mimeType: 'image/jpeg' as const, width: img.width, height: img.height };
  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas bağlamı başlatılamadı.');
    ctx.drawImage(img, 0, 0, w, h);
    const encoded = canvas.toDataURL('image/jpeg', quality);
    out = { dataUrl: encoded, mimeType: 'image/jpeg', width: w, height: h };
    if (encoded.length <= 380_000) return out;
  }
  return out;
}

export async function saveUserPhoto(uid: string, sourceDataUrl: string): Promise<{
  photoId: string;
  dataUrl: string;
}> {
  const photoId = makeId('ph');
  const compressed = await compressDataUrlForCloud(sourceDataUrl);
  const path = `users/${uid}/photos/${photoId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'photos', photoId), {
      id: photoId,
      userId: uid,
      mimeType: compressed.mimeType,
      dataUrl: compressed.dataUrl,
      width: compressed.width,
      height: compressed.height,
      createdAt: serverTimestamp(),
    });
    return { photoId, dataUrl: compressed.dataUrl };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadUserPhotoMap(
  uid: string,
  photoIds: string[]
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(photoIds.filter(Boolean))).slice(0, 60);
  const map = new Map<string, string>();
  await Promise.all(
    uniqueIds.map(async (photoId) => {
      try {
        const snap = await getDoc(doc(db, 'users', uid, 'photos', photoId));
        if (snap.exists()) {
          const data = snap.data() as { dataUrl?: string };
          if (data.dataUrl) map.set(photoId, data.dataUrl);
        }
      } catch {
        // Ignore single missing/offline photo gracefully
      }
    })
  );
  return map;
}

// Profile & Preferences
export async function loadOrCreateProfile(
  uid: string,
  defaults: { displayName: string; email?: string | null }
): Promise<AppSettings> {
  const path = `users/${uid}/profile/info`;
  try {
    const ref = doc(db, 'users', uid, 'profile', 'info');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data() as Partial<AppSettings> & { displayName?: string };
      return {
        userName: d.displayName || defaults.displayName || '',
        notificationsEnabled: Boolean(d.notificationsEnabled),
        blurCheckEnabled: d.blurCheckEnabled !== false,
        autoSaveAnalyses: d.autoSaveAnalyses !== false,
        hasSeenWelcome: Boolean(d.hasSeenWelcome),
      };
    }
    const initial: AppSettings = {
      userName: clampStr(defaults.displayName, 80),
      notificationsEnabled: false,
      blurCheckEnabled: true,
      autoSaveAnalyses: true,
      hasSeenWelcome: false,
    };
    await setDoc(ref, {
      userId: uid,
      displayName: initial.userName,
      email: clampStr(defaults.email || '', 200),
      notificationsEnabled: initial.notificationsEnabled,
      blurCheckEnabled: initial.blurCheckEnabled,
      autoSaveAnalyses: initial.autoSaveAnalyses,
      hasSeenWelcome: initial.hasSeenWelcome,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveProfileSettings(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}/profile/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'profile', 'info'), {
      displayName: clampStr(settings.userName, 80),
      notificationsEnabled: Boolean(settings.notificationsEnabled),
      blurCheckEnabled: Boolean(settings.blurCheckEnabled),
      autoSaveAnalyses: Boolean(settings.autoSaveAnalyses),
      hasSeenWelcome: Boolean(settings.hasSeenWelcome),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Analyses
export async function saveAnalysisRecord(
  uid: string,
  analysis: AnalysisResult,
  photoId?: string
): Promise<void> {
  const path = `users/${uid}/analyses/${analysis.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'analyses', analysis.id), {
      id: analysis.id,
      userId: uid,
      photoId: photoId || analysis.photoId || '',
      scanTarget: analysis.scanTarget,
      userNote: clampStr(analysis.userNote, 500),
      isPlantDetected: Boolean(analysis.isPlantDetected),
      turkceAd: clampStr(analysis.turkceAd, 120),
      bilimselAd: clampStr(analysis.bilimselAd, 160),
      aile: clampStr(analysis.aile, 120),
      turVeyaAltTur: clampStr(analysis.turVeyaAltTur, 160),
      tanimaGuveni: analysis.tanimaGuveni,
      tanimaGuvenYuzdesi:
        typeof analysis.tanimaGuvenYuzdesi === 'number'
          ? Math.max(0, Math.min(100, analysis.tanimaGuvenYuzdesi))
          : null,
      gorselOzellikler: (analysis.gorselOzellikler || []).slice(0, 25),
      kesinTeshisMumkunMu: Boolean(analysis.kesinTeshisMumkunMu),
      ekFotoOnerisi: (analysis.ekFotoOnerisi || []).slice(0, 15),
      benzerTurler: (analysis.benzerTurler || []).slice(0, 10),
      goruntuyleKesinlesemeyenler: (analysis.goruntuyleKesinlesemeyenler || []).slice(0, 15),
      genelSaglikDurumu: clampStr(analysis.genelSaglikDurumu, 64),
      saglikOzeti: clampStr(analysis.saglikOzeti, 2000),
      tespitEdilenSorunlar: (analysis.tespitEdilenSorunlar || []).slice(0, 15),
      bakimRehberi: analysis.bakimRehberi,
      bakimIpuclari: (analysis.bakimIpuclari || []).slice(0, 20),
      oncelikliAksiyonlar: (analysis.oncelikliAksiyonlar || []).slice(0, 20),
      olasiNedenOzeti: clampStr(analysis.olasiNedenOzeti, 1500),
      genelKaynakNotu: clampStr(analysis.genelKaynakNotu, 1500),
      verifiedTreatments: analysis.verifiedTreatments || {},
      createdAtIso: analysis.createdAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAnalysisVerifiedTreatment(
  uid: string,
  analysisId: string,
  verifiedMap: Record<string, VerifiedTreatmentResult>
): Promise<void> {
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'analyses', analysisId), {
      verifiedTreatments: verifiedMap,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadUserAnalyses(uid: string): Promise<AnalysisResult[]> {
  const path = `users/${uid}/analyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'analyses'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data() as AnalysisResult & { createdAtIso?: string };
      return {
        ...data,
        createdAt: data.createdAtIso || new Date().toISOString(),
      };
    });
    const photoMap = await loadUserPhotoMap(
      uid,
      list.map((a) => a.photoId || '')
    );
    return list.map((a) => ({
      ...a,
      imageDataUrl: a.photoId ? photoMap.get(a.photoId) : undefined,
      imageUrl: a.photoId ? photoMap.get(a.photoId) : undefined,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// Plants & Growth Photos
export async function savePlantFromAnalysis(
  uid: string,
  analysis: AnalysisResult
): Promise<PlantRecord> {
  const plantId = makeId('pl');
  const firstPhotoId = makeId('gp');
  const path = `users/${uid}/plants/${plantId}`;

  const plantDoc = {
    id: plantId,
    userId: uid,
    turkceAd: clampStr(analysis.turkceAd, 120),
    bilimselAd: clampStr(analysis.bilimselAd, 160),
    aile: clampStr(analysis.aile, 120),
    photoId: analysis.photoId || '',
    firstScanDate: analysis.createdAt,
    lastAnalysisDate: analysis.createdAt,
    healthStatus: clampStr(analysis.genelSaglikDurumu, 64),
    lastSummary: clampStr(analysis.saglikOzeti, 1200),
    latestAnalysisId: analysis.id,
    diseaseHistory: (analysis.tespitEdilenSorunlar || []).slice(0, 50).map((d) => ({
      date: analysis.createdAt,
      name: clampStr(d.ad, 120),
      category: clampStr(d.kategori, 64),
      severity: d.ciddiyet,
      status: 'Takipte' as const,
    })),
    treatmentHistory: [],
    careGuide: analysis.bakimRehberi,
    careTips: (analysis.bakimIpuclari || []).slice(0, 20),
    photoCount: analysis.photoId ? 1 : 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'plants', plantId), plantDoc);
    const photos: GrowthPhotoEntry[] = [];
    if (analysis.photoId) {
      await setDoc(doc(db, 'users', uid, 'plants', plantId, 'photos', firstPhotoId), {
        id: firstPhotoId,
        userId: uid,
        plantId,
        photoId: analysis.photoId,
        date: analysis.createdAt,
        scanTarget: analysis.scanTarget,
        summary: clampStr(analysis.saglikOzeti, 1500),
        symptomTrend: 'İlk Kayıt',
        analysisId: analysis.id,
        createdAt: serverTimestamp(),
      });
      photos.push({
        id: firstPhotoId,
        photoId: analysis.photoId,
        date: analysis.createdAt,
        imageUrl: analysis.imageUrl || analysis.imageDataUrl || '',
        scanTarget: analysis.scanTarget,
        summary: analysis.saglikOzeti,
        symptomTrend: 'İlk Kayıt',
        analysisId: analysis.id,
      });
    }
    return {
      ...plantDoc,
      healthStatus: analysis.genelSaglikDurumu,
      imageUrl: analysis.imageUrl || analysis.imageDataUrl || '',
      photos,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadUserPlants(uid: string): Promise<PlantRecord[]> {
  const path = `users/${uid}/plants`;
  try {
    const q = query(
      collection(db, 'users', uid, 'plants'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const rawPlants = snap.docs.map((d) => d.data() as Omit<PlantRecord, 'photos' | 'imageUrl'>);

    const growthMap = new Map<string, GrowthPhotoEntry[]>();
    const allPhotoIds: string[] = rawPlants.map((p) => p.photoId || '');

    await Promise.all(
      rawPlants.map(async (plant) => {
        try {
          const gpQuery = query(
            collection(db, 'users', uid, 'plants', plant.id, 'photos'),
            where('userId', '==', uid),
            orderBy('createdAt', 'asc'),
            limit(40)
          );
          const gpSnap = await getDocs(gpQuery);
          const entries = gpSnap.docs.map((g) => {
            const gd = g.data() as GrowthPhotoEntry;
            if (gd.photoId) allPhotoIds.push(gd.photoId);
            return { ...gd, imageUrl: '' };
          });
          growthMap.set(plant.id, entries);
        } catch {
          growthMap.set(plant.id, []);
        }
      })
    );

    const photoMap = await loadUserPhotoMap(uid, allPhotoIds);

    return rawPlants.map((p) => ({
      ...p,
      imageUrl: p.photoId ? photoMap.get(p.photoId) || '' : '',
      photos: (growthMap.get(p.id) || []).map((entry) => ({
        ...entry,
        imageUrl: entry.photoId ? photoMap.get(entry.photoId) || '' : '',
      })),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updatePlantNickname(
  uid: string,
  plantId: string,
  nickname: string
): Promise<void> {
  const path = `users/${uid}/plants/${plantId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'plants', plantId), {
      nickname: clampStr(nickname.trim(), 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addPlantTreatmentLog(
  uid: string,
  plantId: string,
  nextHistory: PlantRecord['treatmentHistory']
): Promise<void> {
  const path = `users/${uid}/plants/${plantId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'plants', plantId), {
      treatmentHistory: nextHistory.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addPlantGrowthPhoto(
  uid: string,
  plant: PlantRecord,
  newEntry: Omit<GrowthPhotoEntry, 'id'>,
  nextTreatmentHistory: PlantRecord['treatmentHistory']
): Promise<GrowthPhotoEntry> {
  const entryId = makeId('gp');
  const path = `users/${uid}/plants/${plant.id}/photos/${entryId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'plants', plant.id, 'photos', entryId), {
      id: entryId,
      userId: uid,
      plantId: plant.id,
      photoId: newEntry.photoId || '',
      date: newEntry.date,
      scanTarget: newEntry.scanTarget,
      summary: clampStr(newEntry.summary, 1500),
      comparisonNote: clampStr(newEntry.comparisonNote, 1500),
      visibleChanges: (newEntry.visibleChanges || []).slice(0, 20),
      symptomTrend: clampStr(newEntry.symptomTrend, 64),
      appliedTreatment: clampStr(newEntry.appliedTreatment, 300),
      analysisId: newEntry.analysisId || '',
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', uid, 'plants', plant.id), {
      lastAnalysisDate: newEntry.date,
      lastSummary: clampStr(newEntry.summary, 1200),
      photoCount: Math.min(500, (plant.photos.length || 0) + 1),
      treatmentHistory: nextTreatmentHistory.slice(0, 100),
      healthStatus: plant.healthStatus,
      updatedAt: serverTimestamp(),
    });

    return { ...newEntry, id: entryId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deletePlantAndPhotos(uid: string, plantId: string): Promise<void> {
  const path = `users/${uid}/plants/${plantId}`;
  try {
    const gpSnap = await getDocs(
      query(collection(db, 'users', uid, 'plants', plantId, 'photos'), where('userId', '==', uid))
    );
    const batch = writeBatch(db);
    gpSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'plants', plantId));

    const remSnap = await getDocs(
      query(collection(db, 'users', uid, 'reminders'), where('userId', '==', uid))
    );
    remSnap.docs.forEach((d) => {
      if ((d.data() as { plantId?: string }).plantId === plantId) {
        batch.delete(d.ref);
      }
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Reminders
export async function loadUserReminders(uid: string): Promise<CareReminder[]> {
  const path = `users/${uid}/reminders`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reminders'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CareReminder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createUserReminder(
  uid: string,
  payload: Omit<CareReminder, 'id' | 'completed'>
): Promise<CareReminder> {
  const id = makeId('rm');
  const path = `users/${uid}/reminders/${id}`;
  const docData = {
    id,
    userId: uid,
    plantId: payload.plantId || '',
    plantName: clampStr(payload.plantName, 100),
    type: payload.type,
    title: clampStr(payload.title, 140),
    dueDate: payload.dueDate,
    frequencyDays: Math.max(1, Math.min(365, Math.round(payload.frequencyDays || 7))),
    completed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', id), docData);
    return {
      ...payload,
      id,
      completed: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleUserReminder(
  uid: string,
  reminderId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), {
      completed,
      lastCompletedAt: completed ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserReminder(uid: string, reminderId: string): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Chat Messages
export async function loadUserMessages(uid: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data() as ChatMessage & { createdAtIso?: string };
      return {
        ...data,
        createdAt: data.createdAtIso || new Date().toISOString(),
      };
    });
    const photoMap = await loadUserPhotoMap(
      uid,
      list.map((m) => m.photoId || '')
    );
    return list.map((m) => ({
      ...m,
      imageUrl: m.photoId ? photoMap.get(m.photoId) : undefined,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUserMessage(uid: string, msg: ChatMessage): Promise<void> {
  const path = `users/${uid}/messages/${msg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'messages', msg.id), {
      id: msg.id,
      userId: uid,
      role: msg.role,
      text: clampStr(msg.text, 6000),
      photoId: msg.photoId || '',
      sources: (msg.sources || []).slice(0, 20),
      createdAtIso: msg.createdAt,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearUserMessages(uid: string): Promise<void> {
  const path = `users/${uid}/messages`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'messages'), where('userId', '==', uid), limit(120))
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Daily Tip Cache
export async function loadUserDailyTip(uid: string): Promise<DailyTip | null> {
  const path = `users/${uid}/meta/dailyTip`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'meta', 'dailyTip'));
    if (!snap.exists()) return null;
    return snap.data() as DailyTip;
  } catch {
    return null;
  }
}

export async function saveUserDailyTip(uid: string, tip: DailyTip): Promise<void> {
  const path = `users/${uid}/meta/dailyTip`;
  try {
    await setDoc(doc(db, 'users', uid, 'meta', 'dailyTip'), {
      userId: uid,
      date: clampStr(tip.date, 32),
      season: clampStr(tip.season, 32),
      title: clampStr(tip.title, 120),
      content: clampStr(tip.content, 1200),
      sourceNote: clampStr(tip.sourceNote, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Authorized User Data Export
export async function exportUserData(uid: string) {
  const [plants, analyses, reminders, messages] = await Promise.all([
    loadUserPlants(uid),
    loadUserAnalyses(uid),
    loadUserReminders(uid),
    loadUserMessages(uid),
  ]);
  const payload = {
    exportedAt: new Date().toISOString(),
    userId: uid,
    plants,
    analyses,
    reminders,
    messages,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `flora-ai-yedek-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// Authorized Delete All User Data
export async function deleteAllUserData(uid: string): Promise<void> {
  const rootCollections = ['analyses', 'reminders', 'messages', 'photos'];
  try {
    const plantsSnap = await getDocs(
      query(collection(db, 'users', uid, 'plants'), where('userId', '==', uid))
    );
    for (const plantDoc of plantsSnap.docs) {
      await deletePlantAndPhotos(uid, plantDoc.id);
    }

    for (const colName of rootCollections) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, colName), where('userId', '==', uid), limit(200))
      );
      if (snap.docs.length > 0) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    await deleteDoc(doc(db, 'users', uid, 'meta', 'dailyTip')).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
