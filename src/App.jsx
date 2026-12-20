import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import * as storage from './services/storageService.js';
import { isFirebaseConfigured } from './services/firebase.js';
import {
  subscribeAuthState,
  signInWithGoogle,
  signOutUser,
  subscribeUserProfile,
} from './services/authService.js';
import {
  getInviteCodeFromUrl,
  clearInviteCodeFromUrl,
} from './services/inviteUtils.js';
import { parseNaturalInput } from './services/voiceParser.js';
import { toLocalDateString } from './utils/dateUtils.js';
import { createId } from './utils/idUtils.js';
import { useTheme } from './hooks/useTheme.js';
import { usePwaInstall } from './hooks/usePwaInstall.js';
import LoginView from './components/auth/LoginView.jsx';
import FamilyEntryView from './components/auth/FamilyEntryView.jsx';
import OnboardingView from './components/onboarding/OnboardingView.jsx';
import AppHeader from './components/layout/AppHeader.jsx';
import BottomNav from './components/layout/BottomNav.jsx';
import HomeTab from './components/home/HomeTab.jsx';
import RecordTab from './components/record/RecordTab.jsx';
import ActiveTimerBanner from './components/record/ActiveTimerBanner.jsx';
import BreastTimerFullScreen from './components/record/BreastTimerFullScreen.jsx';
import CalendarTab from './components/calendar/CalendarTab.jsx';
import HealthTab from './components/health/HealthTab.jsx';
import AlbumTab from './components/album/AlbumTab.jsx';
import VoiceOmnibar from './components/omnibar/VoiceOmnibar.jsx';
import ActionToast from './components/omnibar/ActionToast.jsx';
import QuickEditModal from './components/omnibar/QuickEditModal.jsx';
import SettingsModal from './components/settings/SettingsModal.jsx';

const WARM_SNAPSHOT_KEY = 'bogeumjari_warm_snapshot_v1';

function consumeWarmSnapshot() {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(WARM_SNAPSHOT_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(WARM_SNAPSHOT_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.ts || Date.now() - parsed.ts > 15000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const { isDark, setTheme, toggleTheme } = useTheme();
  const pwaInstall = usePwaInstall();
  const firebaseReady = useMemo(() => isFirebaseConfigured(), []);
  const [initialWarm] = useState(() => consumeWarmSnapshot());
  const prevUidRef = useRef(initialWarm?.authUser?.uid || null);

  // Auth & Family Routing State
  const [sdkAuthReady, setSdkAuthReady] = useState(false);
  const [authReady, setAuthReady] = useState(() => Boolean(initialWarm) || !firebaseReady);
  const [authUser, setAuthUser] = useState(() => initialWarm?.authUser || null);
  const [userProfile, setAuthUserProfile] = useState(() => initialWarm?.userProfile || null);
  const setUserProfile = setAuthUserProfile;
  const [profileLoaded, setProfileLoaded] = useState(() => Boolean(initialWarm) || !firebaseReady);
  const [pendingInviteCode, setPendingInviteCode] = useState(() => getInviteCodeFromUrl());
  const [localFallbackActive, setLocalFallbackActive] = useState(
    () => Boolean(initialWarm?.localFallbackActive) || !firebaseReady
  );

  // App Data State
  const [appState, setAppState] = useState(() => {
    if (initialWarm?.appState) return initialWarm.appState;
    return firebaseReady ? storage.createEmptyState() : storage.loadAppState();
  });
  const [cloudLoading, setCloudLoading] = useState(false);

  // UI State
  const [activeTab, setActiveTab] = useState(() => {
    if (initialWarm?.activeTab) return initialWarm.activeTab;
    try {
      return window.sessionStorage?.getItem('bogeumjari_active_tab') || 'home';
    } catch {
      return 'home';
    }
  });

  useEffect(() => {
    try {
      window.sessionStorage?.setItem('bogeumjari_active_tab', activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState('general');
  const [toast, setToast] = useState(() => initialWarm?.toast || null);
  const [editTarget, setEditTarget] = useState(null);
  const voiceOmnibarRef = useRef(null);
  const [timerMinimized, setTimerMinimized] = useState(() => Boolean(initialWarm?.timerMinimized));
  const [timerVoiceState, setTimerVoiceState] = useState({
    micStatus: 'paused',
    liveTranscript: '',
    micHint: '',
  });
  const [iosMicUsed, setIosMicUsed] = useState(false);
  const [iosVoiceBusy, setIosVoiceBusy] = useState(false);

  const isFirebaseMode = firebaseReady && Boolean(authUser) && Boolean(userProfile?.familyId);

  // 1) Subscribe Firebase Auth state
  useEffect(() => {
    if (!firebaseReady) return undefined;
    return subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthReady(true);
      setSdkAuthReady(true);
      if (!user) {
        prevUidRef.current = null;
        setUserProfile(null);
        setProfileLoaded(true);
      } else if (prevUidRef.current !== user.uid) {
        prevUidRef.current = user.uid;
        setProfileLoaded(false);
      }
    });
  }, [firebaseReady]);

  // 2) Subscribe users/{uid} profile after Google login
  useEffect(() => {
    if (!firebaseReady || !sdkAuthReady || !authUser) return undefined;
    return subscribeUserProfile(authUser.uid, (profile) => {
      setUserProfile(profile);
      setProfileLoaded(true);
    });
  }, [firebaseReady, sdkAuthReady, authUser]);

  // 3) Subscribe families/{familyId} & all subcollections when familyId exists
  useEffect(() => {
    if (!isFirebaseMode) {
      storage.configureStorageContext({ mode: 'local', familyId: null, uid: null });
      return undefined;
    }

    const familyId = userProfile.familyId;
    storage.configureStorageContext({
      mode: 'firebase',
      familyId,
      uid: authUser.uid,
      activeAuthorName: userProfile.role || authUser.displayName || '가족',
      activeAuthorMemberId: authUser.uid,
    });

    if (!sdkAuthReady) {
      return undefined;
    }

    setCloudLoading(true);

    const unsub = storage.subscribeFamilyData(
      familyId,
      (snap) => {
        setAppState((prev) => {
          const nextBabies = snap.babies || [];
          const nextActiveBabyId =
            prev.activeBabyId && nextBabies.some((b) => b.id === prev.activeBabyId)
              ? prev.activeBabyId
              : nextBabies[0]?.id || null;
          const nextMembers = snap.members || [];
          const nextActiveAuthorId =
            prev.activeAuthorId && nextMembers.some((m) => m.id === prev.activeAuthorId)
              ? prev.activeAuthorId
              : authUser.uid;
          return {
            ...prev,
            family: snap.family,
            babies: nextBabies,
            activeBabyId: nextActiveBabyId,
            members: nextMembers,
            activeAuthorId: nextActiveAuthorId,
            feedings: snap.feedings,
            diapers: snap.diapers,
            calendarEvents: snap.calendarEvents,
            milestones: snap.milestones,
            vaccinations: snap.vaccinations,
            albums: snap.albums,
            activeTimer: storage.loadLocalTimer(familyId),
          };
        });
        if (snap.initialLoaded) setCloudLoading(false);
      },
      (err) => {
        setCloudLoading(false);
        setToast({
          id: createId('toast'),
          kind: 'warning',
          title: '실시간 동기화 오류',
          summary: err?.message || '데이터를 불러오지 못했어요. 새로고침해 주세요.',
          durationMs: 5000,
        });
      }
    );

    return () => unsub();
  }, [isFirebaseMode, sdkAuthReady, userProfile?.familyId, userProfile?.role, authUser?.uid, authUser?.displayName]);

  // Surface any Firestore write error visibly instead of failing silently
  useEffect(() => {
    storage.setStorageErrorHandler((actionLabel, err) => {
      setToast({
        id: createId('toast'),
        kind: 'warning',
        title: `${actionLabel} 실패`,
        summary: err?.code === 'permission-denied'
          ? '권한이 없어 저장되지 않았어요. 가족 연결 상태를 확인해 주세요.'
          : err?.message || '클라우드 저장 중 문제가 발생했어요.',
        durationMs: 5000,
      });
    });
    return () => storage.setStorageErrorHandler(null);
  }, []);

  // Keep storage context synced with active baby & author
  const activeBaby = useMemo(
    () => appState.babies.find((b) => b.id === appState.activeBabyId) || appState.babies[0] || null,
    [appState.babies, appState.activeBabyId]
  );

  const activeAuthor = useMemo(
    () => appState.members.find((m) => m.id === appState.activeAuthorId) || appState.members[0] || null,
    [appState.members, appState.activeAuthorId]
  );

  useEffect(() => {
    if (isFirebaseMode) {
      storage.configureStorageContext({
        mode: 'firebase',
        familyId: userProfile.familyId,
        uid: authUser.uid,
        activeBabyId: activeBaby?.id || null,
        activeAuthorName: activeAuthor?.name || userProfile.role || '가족',
        activeAuthorMemberId: activeAuthor?.id || authUser.uid,
      });
    }
  }, [isFirebaseMode, userProfile?.familyId, userProfile?.role, authUser?.uid, activeBaby?.id, activeAuthor?.id, activeAuthor?.name]);

  // Per-baby slices (아기가 1명일 때는 babyId가 누락된 기존 기록도 안전하게 표시)
  const isSingleBaby = appState.babies.length <= 1;
  const babyFeedings = useMemo(
    () => appState.feedings.filter((f) => f.babyId === activeBaby?.id || (isSingleBaby && !f.babyId)),
    [appState.feedings, activeBaby?.id, isSingleBaby]
  );
  const babyDiapers = useMemo(
    () => appState.diapers.filter((d) => d.babyId === activeBaby?.id || (isSingleBaby && !d.babyId)),
    [appState.diapers, activeBaby?.id, isSingleBaby]
  );
  const babyMilestones = useMemo(
    () => appState.milestones.filter((m) => m.babyId === activeBaby?.id || (isSingleBaby && !m.babyId)),
    [appState.milestones, activeBaby?.id, isSingleBaby]
  );
  const babyAlbums = useMemo(
    () => appState.albums.filter((a) => !a.babyId || a.babyId === activeBaby?.id),
    [appState.albums, activeBaby?.id]
  );

  const legacySummary = useMemo(
    () => (firebaseReady && authUser && !userProfile?.familyId ? storage.getLocalLegacyDataSummary() : null),
    [firebaseReady, authUser, userProfile?.familyId]
  );

  const showToast = useCallback((payload) => {
    setToast({ id: createId('toast'), durationMs: 3000, createdAtMs: Date.now(), ...payload });
  }, []);

  const prependRecordOptimistically = useCallback((intent, record) => {
    if (!record?.id) return;
    const keyMap = {
      feeding: 'feedings',
      diaper: 'diapers',
      milestone: 'milestones',
      calendar: 'calendarEvents',
    };
    const key = keyMap[intent];
    if (!key) return;
    setAppState((prev) => {
      const list = Array.isArray(prev[key]) ? prev[key] : [];
      if (list.some((item) => item.id === record.id)) return prev;
      return { ...prev, [key]: [record, ...list] };
    });
  }, []);

  // iOS WebKit 1회 제한(Document 단위 SpeechRecognition 버그)을 무깜빡임으로 초기화
  const latestSnapshotRef = useRef({});
  latestSnapshotRef.current = {
    authUser,
    userProfile,
    localFallbackActive,
    activeTab,
    timerMinimized,
    toast,
    appState,
    iosVoiceBusy,
    editTarget,
    settingsOpen,
  };

  useEffect(() => {
    if (!iosMicUsed || iosVoiceBusy || editTarget || settingsOpen) return undefined;
    let cancelled = false;
    const timerId = window.setTimeout(async () => {
      await storage.flushPendingWrites(2200);
      if (cancelled) return;
      const cur = latestSnapshotRef.current;
      if (cur.iosVoiceBusy || cur.editTarget || cur.settingsOpen) return;
      try {
        let warmToast = null;
        if (cur.toast) {
          const elapsed = Date.now() - (cur.toast.createdAtMs || Date.now());
          const remain = (cur.toast.durationMs || 3000) - elapsed;
          if (remain > 600) {
            warmToast = {
              ...cur.toast,
              durationMs: Math.max(1200, remain),
              createdAtMs: Date.now(),
            };
          }
        }
        const snap = {
          ts: Date.now(),
          authUser: cur.authUser
            ? {
                uid: cur.authUser.uid,
                displayName: cur.authUser.displayName || '',
                email: cur.authUser.email || '',
              }
            : null,
          userProfile: cur.userProfile,
          localFallbackActive: cur.localFallbackActive,
          activeTab: cur.activeTab,
          timerMinimized: cur.timerMinimized,
          toast: warmToast,
          appState: {
            ...cur.appState,
            albums: [],
          },
        };
        window.sessionStorage?.setItem(WARM_SNAPSHOT_KEY, JSON.stringify(snap));
        window.location.reload();
      } catch {
        setIosMicUsed(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [iosMicUsed, iosVoiceBusy, editTarget, settingsOpen]);

  const dismissToast = useCallback(() => setToast(null), []);

  const handleOpenSettings = (section = 'general') => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

  /* ---- Auth / Family Entry Handlers ---- */
  const handleCreateCloudFamily = async (payload) => {
    const { familyId } = await storage.createNewFamily({
      uid: authUser.uid,
      displayName: authUser.displayName || '',
      ...payload,
    });
    setUserProfile((prev) => ({
      ...(prev || {}),
      familyId,
      role: payload.role || '엄마',
      displayName: authUser.displayName || '',
    }));
    clearInviteCodeFromUrl();
    setPendingInviteCode('');
  };

  const handleJoinCloudFamily = async ({ code, role }) => {
    const { familyId } = await storage.joinFamilyWithInviteCode({
      code,
      uid: authUser.uid,
      displayName: authUser.displayName || '',
      role,
    });
    setUserProfile((prev) => ({
      ...(prev || {}),
      familyId,
      role: role || '아빠',
      displayName: authUser.displayName || '',
    }));
    clearInviteCodeFromUrl();
    setPendingInviteCode('');
  };

  const handleSignOut = async () => {
    setSettingsOpen(false);
    await signOutUser();
    setAppState(storage.createEmptyState());
  };

  /* ---- Local Onboarding ---- */
  const handleLocalOnboardingComplete = ({ familyName, babyInput }) => {
    setAppState(storage.initializeFamily({ familyName, babyInput }));
    setActiveTab('home');
  };

  /* ---- Family / Babies / Members Handlers ---- */
  const handleUpdateFamily = (patch) => {
    const res = storage.updateFamily(patch);
    if (res) setAppState(res);
  };
  const handleSelectBaby = (babyId) => {
    if (isFirebaseMode) {
      setAppState((prev) => ({ ...prev, activeBabyId: babyId }));
      storage.setActiveBaby(babyId);
    } else {
      setAppState(storage.setActiveBaby(babyId));
    }
  };
  const handleAddBaby = (babyInput) => {
    const res = storage.addBaby(babyInput);
    if (!isFirebaseMode && res) setAppState(res);
    else if (isFirebaseMode && res?.id) setAppState((prev) => ({ ...prev, activeBabyId: res.id }));
  };
  const handleUpdateBaby = (babyId, patch) => {
    const res = storage.updateBaby(babyId, patch);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleDeleteBaby = (babyId) => {
    const res = storage.deleteBaby(babyId);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleSelectAuthor = (memberId) => {
    if (isFirebaseMode) {
      setAppState((prev) => ({ ...prev, activeAuthorId: memberId }));
      storage.setActiveAuthor(memberId);
    } else {
      setAppState(storage.setActiveAuthor(memberId));
    }
  };
  const handleAddMember = (memberInput) => {
    const res = storage.addMember(memberInput, appState.family);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleUpdateMember = (memberId, patch) => {
    const res = storage.updateMember(memberId, patch, appState.family);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleDeleteMember = (memberId) => {
    const res = storage.deleteMember(memberId, appState.family);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleSaveTimer = (timer) => {
    const res = storage.saveActiveTimer(timer);
    if (isFirebaseMode) {
      setAppState((prev) => ({ ...prev, activeTimer: timer || null }));
    } else if (res) {
      setAppState(res);
    }
  };

  /* ---- Invite Generate / Re-join ---- */
  const handleGenerateInvite = async () => {
    await storage.createOrRegenerateInviteCode({
      familyId: userProfile.familyId,
      uid: authUser.uid,
      previousCode: appState.family?.activeInviteCode || null,
    });
  };

  /* ---- CRUD Handlers ---- */
  const handleAddFeeding = (input) => {
    const { state, record } = storage.addFeeding({ ...input, babyId: input.babyId || activeBaby?.id });
    if (!isFirebaseMode && state) setAppState(state);
    else if (isFirebaseMode) prependRecordOptimistically('feeding', record);
    const label =
      record.type === 'formula'
        ? `분유 ${record.amountMl || 0}ml`
        : record.type === 'breast_left'
        ? `왼쪽 모유 ${record.durationMinutes}분`
        : `오른쪽 모유 ${record.durationMinutes}분`;
    showToast({
      title: '수유를 기록했어요',
      summary: label,
      intent: 'feeding',
      recordId: record.id,
      record,
      canEdit: true,
      canUndo: true,
    });
  };

  const handleAddDiaper = (input) => {
    const { state, record } = storage.addDiaper({ ...input, babyId: input.babyId || activeBaby?.id });
    if (!isFirebaseMode && state) setAppState(state);
    else if (isFirebaseMode) prependRecordOptimistically('diaper', record);
    const amountText =
      record.amount === '많음' ? ' · 양 많음' : record.amount === '적음' ? ' · 양 적음' : '';
    showToast({
      title: '배변을 기록했어요',
      summary: `응가 (${record.condition || '보통'}${amountText})`,
      intent: 'diaper',
      recordId: record.id,
      record,
      canEdit: true,
      canUndo: true,
    });
  };

  const handleAddMilestone = (input) => {
    const { state, record } = storage.addMilestone({ ...input, babyId: input.babyId || activeBaby?.id });
    if (!isFirebaseMode && state) setAppState(state);
    else if (isFirebaseMode) prependRecordOptimistically('milestone', record);
    showToast({
      title: '마일스톤을 저장했어요',
      summary: `${record.title} (${record.date})`,
      intent: 'milestone',
      recordId: record.id,
      record,
      canEdit: true,
      canUndo: true,
    });
  };

  const handleAddCalendarEvent = (input) => {
    const { state, record } = storage.addCalendarEvent(
      { ...input, babyId: input.babyId || activeBaby?.id },
      appState.members
    );
    if (!isFirebaseMode && state) setAppState(state);
    else if (isFirebaseMode) prependRecordOptimistically('calendar', record);
    showToast({
      title: '가족 일정을 저장했어요',
      summary: `${record.date}${record.endDate ? ` ~ ${record.endDate}` : ''} ${record.title}`,
      intent: 'calendar',
      recordId: record.id,
      record,
      canEdit: true,
      canUndo: true,
    });
  };

  const handleToggleVaccination = (payload) => {
    const res = storage.toggleVaccinationRecord(payload);
    if (!isFirebaseMode && res) setAppState(res);
  };

  const handleUploadPhoto = async (payload) => {
    const { state } = await storage.uploadAlbumPhoto(payload);
    if (!isFirebaseMode && state) setAppState(state);
    showToast({
      kind: 'info',
      title: '업로드 완료',
      summary: '추억 앨범에 사진을 저장했어요.',
      durationMs: 2200,
    });
  };

  const handleDeletePhoto = async (photo) => {
    const res = await storage.deleteAlbumPhoto(photo);
    if (!isFirebaseMode && res) setAppState(res);
  };

  const handleDeleteFeeding = (id) => {
    const res = storage.deleteFeeding(id);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleDeleteDiaper = (id) => {
    const res = storage.deleteDiaper(id);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleDeleteMilestone = (id) => {
    const res = storage.deleteMilestone(id);
    if (!isFirebaseMode && res) setAppState(res);
  };
  const handleDeleteCalendarEvent = (id) => {
    const res = storage.deleteCalendarEvent(id);
    if (!isFirebaseMode && res) setAppState(res);
  };

  const handleSaveQuickEdit = (intent, id, patch) => {
    if (intent === 'feeding') {
      const { state } = storage.updateFeeding(id, patch);
      if (!isFirebaseMode && state) setAppState(state);
    } else if (intent === 'diaper') {
      const { state } = storage.updateDiaper(id, patch);
      if (!isFirebaseMode && state) setAppState(state);
    } else if (intent === 'milestone') {
      const { state } = storage.updateMilestone(id, patch);
      if (!isFirebaseMode && state) setAppState(state);
    } else if (intent === 'calendar') {
      const { state } = storage.updateCalendarEvent(id, patch, appState.members);
      if (!isFirebaseMode && state) setAppState(state);
    }
    showToast({
      kind: 'info',
      title: '수정 완료',
      summary: '기록 내용을 업데이트했어요.',
      durationMs: 2000,
    });
  };

  const handleToastEdit = (activeToast) => {
    dismissToast();
    if (!activeToast?.intent || !activeToast?.record) return;
    setEditTarget({ intent: activeToast.intent, record: activeToast.record });
  };

  const handleToastUndo = (activeToast) => {
    if (activeToast.intent === 'feeding') handleDeleteFeeding(activeToast.recordId);
    else if (activeToast.intent === 'diaper') handleDeleteDiaper(activeToast.recordId);
    else if (activeToast.intent === 'milestone') handleDeleteMilestone(activeToast.recordId);
    else if (activeToast.intent === 'calendar') handleDeleteCalendarEvent(activeToast.recordId);
    showToast({
      kind: 'info',
      title: '기록 취소됨',
      summary: '방금 저장한 기록을 되돌렸어요.',
      durationMs: 2000,
    });
  };

  const currentBabyTimer =
    appState.activeTimer && appState.activeTimer.babyId === activeBaby?.id
      ? appState.activeTimer
      : null;

  const showFullScreenTimer = Boolean(currentBabyTimer && !timerMinimized);

  const getTimerElapsedMs = (timer) => {
    if (!timer) return 0;
    return (
      (timer.accumulatedMs || 0) +
      (timer.pausedAt
        ? 0
        : Math.max(0, Date.now() - new Date(timer.resumedAt || timer.startedAt).getTime()))
    );
  };

  const handleStartBreastTimer = (type, source = 'voice') => {
    const resolvedType =
      type === 'toggle'
        ? currentBabyTimer
          ? currentBabyTimer.type === 'breast_left'
            ? 'breast_right'
            : 'breast_left'
          : null
        : type;

    if (!resolvedType) {
      showToast({
        kind: 'warning',
        title: '타이머 없음',
        summary: "실행 중인 모유 타이머가 없어요. '왼쪽 모유수유 시작해'라고 먼저 말씀해 주세요.",
        durationMs: 3500,
      });
      return;
    }

    const sideLabel = resolvedType === 'breast_right' ? '오른쪽 모유' : '왼쪽 모유';
    setTimerMinimized(false);
    if (currentBabyTimer && currentBabyTimer.type === resolvedType && !currentBabyTimer.pausedAt) {
      if (source === 'manual') {
        voiceOmnibarRef.current?.startForTimer();
      }
      showToast({
        kind: 'info',
        title: `${sideLabel} 측정 중`,
        summary: "이미 타이머가 돌아가고 있어요. 끝나면 '모유수유 끝났어'라고 말씀해 주세요.",
        durationMs: 3000,
      });
      return;
    }

    const nowIso = new Date().toISOString();

    // 반대쪽 모유로 전환할 때는 기존 측정 시간을 자동 저장하고 새 방향 타이머를 즉시 시작
    if (currentBabyTimer && currentBabyTimer.type !== resolvedType) {
      const prevElapsedSeconds = Math.floor(getTimerElapsedMs(currentBabyTimer) / 1000);
      const prevDurationMinutes = Math.max(1, Math.round(prevElapsedSeconds / 60));
      const prevType = currentBabyTimer.type;
      const prevLabel = prevType === 'breast_right' ? '오른쪽 모유' : '왼쪽 모유';
      const { state, record } = storage.addFeeding({
        type: prevType,
        startedAt: currentBabyTimer.startedAt,
        endedAt: nowIso,
        durationMinutes: prevDurationMinutes,
        source,
        memo: '',
        babyId: activeBaby?.id,
      });
      if (!isFirebaseMode && state) setAppState(state);
      handleSaveTimer({
        babyId: activeBaby?.id,
        type: resolvedType,
        startedAt: nowIso,
        resumedAt: nowIso,
        pausedAt: null,
        accumulatedMs: 0,
      });
      if (source === 'manual') {
        voiceOmnibarRef.current?.startForTimer();
      }
      showToast({
        title: `${prevLabel} ${prevDurationMinutes}분 저장 · ${sideLabel} 시작`,
        summary: "계속 측정 중이에요. 끝나면 '모유수유 끝났어'라고 말씀해 주세요!",
        intent: 'feeding',
        recordId: record.id,
        record,
        canEdit: true,
        canUndo: true,
        durationMs: 3500,
      });
      return;
    }

    handleSaveTimer({
      babyId: activeBaby?.id,
      type: resolvedType,
      startedAt: nowIso,
      resumedAt: nowIso,
      pausedAt: null,
      accumulatedMs: 0,
    });
    if (source === 'manual') {
      voiceOmnibarRef.current?.startForTimer();
    }
    showToast({
      kind: 'info',
      title: `${sideLabel} 타이머 시작`,
      summary: "끝나면 '모유수유 끝났어'라고 말씀해 주세요!",
      durationMs: 3500,
    });
  };

  const handlePauseResumeTimer = () => {
    if (!currentBabyTimer) return;
    if (!currentBabyTimer.pausedAt) {
      handleSaveTimer({
        ...currentBabyTimer,
        accumulatedMs: getTimerElapsedMs(currentBabyTimer),
        pausedAt: new Date().toISOString(),
      });
    } else {
      handleSaveTimer({
        ...currentBabyTimer,
        resumedAt: new Date().toISOString(),
        pausedAt: null,
      });
    }
  };

  const handleStopAndSaveBreastTimer = (source = 'voice') => {
    if (!currentBabyTimer) {
      showToast({
        kind: 'warning',
        title: '타이머 없음',
        summary: "실행 중인 모유 타이머가 없어요. '왼쪽 모유수유 시작해'라고 먼저 말씀해 주세요.",
        durationMs: 3500,
      });
      return;
    }
    const elapsedSeconds = Math.floor(getTimerElapsedMs(currentBabyTimer) / 1000);
    const durationMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    const timerType = currentBabyTimer.type;
    const timerStartedAt = currentBabyTimer.startedAt;
    voiceOmnibarRef.current?.stopTimerMic();
    setTimerMinimized(false);
    handleSaveTimer(null);
    handleAddFeeding({
      type: timerType,
      startedAt: timerStartedAt,
      endedAt: new Date().toISOString(),
      durationMinutes,
      source,
      memo: '',
    });
  };

  /* ---- Voice / Text Omnibar ---- */
  const handleOmnibarSubmit = (rawText, source = 'voice') => {
    const parsed = parseNaturalInput(rawText, {
      now: new Date(),
      members: appState.members,
      activeBabyName: activeBaby?.name || '',
      hasActiveTimer: Boolean(currentBabyTimer),
    });

    if (parsed.intent === 'unknown' || !parsed.data) {
      showToast({
        kind: 'warning',
        title: '다시 말씀해 주세요',
        summary: parsed.summary,
        rawText,
        durationMs: 4000,
      });
      return;
    }

    if (parsed.intent === 'timer_start' || parsed.intent === 'timer_switch') {
      handleStartBreastTimer(parsed.data.type, source);
      return;
    }
    if (parsed.intent === 'timer_stop') {
      handleStopAndSaveBreastTimer(source);
      return;
    }
    if (parsed.intent === 'timer_cancel') {
      if (currentBabyTimer) {
        voiceOmnibarRef.current?.stopTimerMic();
        setTimerMinimized(false);
        handleSaveTimer(null);
        showToast({
          kind: 'info',
          title: '타이머 취소됨',
          summary: '진행 중이던 모유 타이머를 취소했어요.',
          durationMs: 2500,
        });
      } else {
        showToast({
          kind: 'warning',
          title: '타이머 없음',
          summary: '취소할 모유 타이머가 없어요.',
          durationMs: 2500,
        });
      }
      return;
    }

    const payload = { ...parsed.data, source, babyId: activeBaby?.id };
    let result;
    if (parsed.intent === 'feeding') result = storage.addFeeding(payload);
    else if (parsed.intent === 'diaper') result = storage.addDiaper(payload);
    else if (parsed.intent === 'milestone') result = storage.addMilestone(payload);
    else if (parsed.intent === 'calendar') result = storage.addCalendarEvent(payload, appState.members);

    if (result) {
      if (!isFirebaseMode && result.state) setAppState(result.state);
      else if (isFirebaseMode) prependRecordOptimistically(parsed.intent, result.record);
      showToast({
        title: '이렇게 기록했어요',
        summary: parsed.summary,
        rawText: parsed.rawText,
        intent: parsed.intent,
        recordId: result.record.id,
        record: result.record,
        canEdit: true,
        canUndo: true,
        durationMs: 3000,
      });
    }
  };

  /* ---- JSON Backup / Restore ---- */
  const handleExportJson = () => {
    const json = storage.exportBackupJson(appState);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bogeumjari-backup-${toLocalDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (jsonString) => {
    const restored = storage.importBackupJson(jsonString);
    setAppState(restored);
    setActiveTab('home');
  };

  const handleResetAll = () => {
    setAppState(storage.resetAllData());
    setToast(null);
  };

  /* ==================== 화면 분기 ==================== */

  // 1. Firebase Auth 초기화 중 로딩
  if (firebaseReady && (!authReady || (authUser && !profileLoaded))) {
    return (
      <div className="min-h-[100dvh] bg-[#FAF3EC] dark:bg-[#141110] flex items-center justify-center">
        <div className="text-center space-y-2">
          <Loader2 className="w-8 h-8 animate-spin text-peach-500 mx-auto" />
          <p className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">
            보금자리를 불러오는 중...
          </p>
        </div>
      </div>
    );
  }

  // 2. Firebase 모드 - 미로그인 시 Google 로그인 화면
  if (firebaseReady && !authUser && !localFallbackActive) {
    return (
      <LoginView
        firebaseReady={firebaseReady}
        pendingInviteCode={pendingInviteCode}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onGoogleLogin={signInWithGoogle}
        onContinueLocal={() => setLocalFallbackActive(true)}
        pwaInstall={pwaInstall}
      />
    );
  }

  // 3. Firebase 모드 - 로그인 완료했으나 familyId 없음 -> [새 가족 시작하기 / 초대 코드로 합류하기]
  if (firebaseReady && authUser && !userProfile?.familyId) {
    return (
      <FamilyEntryView
        user={authUser}
        pendingInviteCode={pendingInviteCode}
        legacySummary={legacySummary}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onCreateFamily={handleCreateCloudFamily}
        onJoinFamily={handleJoinCloudFamily}
        onSignOut={handleSignOut}
      />
    );
  }

  // 4. 클라우드 가족 데이터 첫 수신 대기
  if (isFirebaseMode && cloudLoading && appState.babies.length === 0) {
    return (
      <div className="min-h-[100dvh] bg-[#FAF3EC] dark:bg-[#141110] flex items-center justify-center">
        <div className="text-center space-y-2">
          <Loader2 className="w-8 h-8 animate-spin text-peach-500 mx-auto" />
          <p className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">
            가족 데이터를 동기화하는 중...
          </p>
        </div>
      </div>
    );
  }

  // 5. 로컬 모드 - 등록된 아기가 없는 경우 온보딩 화면
  if (!isFirebaseMode && appState.babies.length === 0) {
    return (
      <OnboardingView
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onComplete={handleLocalOnboardingComplete}
        onImportJson={handleImportJson}
      />
    );
  }

  // 6. 메인 앱 쉘
  return (
    <div className="min-h-[100dvh] bg-[#FAF3EC] dark:bg-[#141110] flex justify-center transition-colors">
      <div className="w-full max-w-md min-h-[100dvh] bg-cream dark:bg-[#1C1817] relative shadow-xl flex flex-col transition-colors">
        <AppHeader
          babies={appState.babies}
          activeBaby={activeBaby}
          members={appState.members}
          activeAuthor={activeAuthor}
          isDark={isDark}
          isFirebaseMode={isFirebaseMode}
          onToggleTheme={toggleTheme}
          onSelectBaby={handleSelectBaby}
          onSelectAuthor={handleSelectAuthor}
          onOpenSettings={handleOpenSettings}
        />

        {currentBabyTimer && timerMinimized && activeTab !== 'record' && (
          <ActiveTimerBanner
            activeTimer={currentBabyTimer}
            onExpand={() => setTimerMinimized(false)}
            onPauseResume={handlePauseResumeTimer}
            onFinish={() => handleStopAndSaveBreastTimer('timer')}
            onCancel={() => {
              voiceOmnibarRef.current?.stopTimerMic();
              setTimerMinimized(false);
              handleSaveTimer(null);
            }}
          />
        )}

        <main className="flex-1 px-4 pt-4 pb-44 overflow-x-hidden">
          {/* 이미 다른 가족으로 로그인한 상태에서 초대 링크(?invite=CODE)로 접속한 경우 */}
          {isFirebaseMode &&
            pendingInviteCode &&
            pendingInviteCode !== appState.family?.activeInviteCode && (
              <div className="mb-4 rounded-2xl bg-sky-50 dark:bg-[#1E2E3D] border border-sky-200 dark:border-[#34506A] p-3.5 shadow-sm">
                <p className="text-xs font-bold text-sky-700 dark:text-sky-300">
                  초대 코드 <span className="font-mono tracking-wider">{pendingInviteCode}</span> 링크로 접속했어요!
                </p>
                <p className="text-[11px] text-ink-600 dark:text-[#BDD0E2] mt-0.5 leading-relaxed">
                  현재 가족({appState.family?.name})에서 배우자의 가족 공간으로 합류할까요?
                </p>
                <div className="flex gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await handleJoinCloudFamily({
                          code: pendingInviteCode,
                          role: userProfile?.role || '엄마',
                        });
                        showToast({
                          kind: 'info',
                          title: '가족 합류 완료',
                          summary: '배우자의 가족 공간으로 연결되었어요!',
                          durationMs: 3000,
                        });
                      } catch (err) {
                        showToast({
                          kind: 'warning',
                          title: '합류 실패',
                          summary: err?.message || '초대 코드를 확인해 주세요.',
                          durationMs: 4000,
                        });
                      }
                    }}
                    className="flex-1 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold"
                  >
                    이 가족으로 합류하기
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearInviteCodeFromUrl();
                      setPendingInviteCode('');
                    }}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#243444] text-ink-600 dark:text-[#C9D6E2] text-xs font-bold border border-sky-200 dark:border-[#3D5B78]"
                  >
                    닫기
                  </button>
                </div>
              </div>
            )}

          {activeTab === 'home' && (
            <HomeTab
              activeBaby={activeBaby}
              feedings={babyFeedings}
              diapers={babyDiapers}
              milestones={babyMilestones}
              pwaInstall={pwaInstall}
              onGoRecord={() => setActiveTab('record')}
              onOpenBabySettings={() => handleOpenSettings('babies')}
              onAddMilestone={handleAddMilestone}
              onEditMilestone={(record) => setEditTarget({ intent: 'milestone', record })}
              onDeleteMilestone={handleDeleteMilestone}
            />
          )}

          {activeTab === 'record' && (
            <RecordTab
              activeBabyId={activeBaby?.id}
              activeTimer={appState.activeTimer}
              onSaveTimer={handleSaveTimer}
              onStartTimer={(type) => handleStartBreastTimer(type, 'manual')}
              onExpandTimer={() => setTimerMinimized(false)}
              onCancelTimer={() => {
                voiceOmnibarRef.current?.stopTimerMic();
                setTimerMinimized(false);
                handleSaveTimer(null);
              }}
              onFinishTimer={() => handleStopAndSaveBreastTimer('timer')}
              feedings={babyFeedings}
              diapers={babyDiapers}
              onAddFeeding={handleAddFeeding}
              onAddDiaper={handleAddDiaper}
              onEditFeeding={(record) => setEditTarget({ intent: 'feeding', record })}
              onDeleteFeeding={handleDeleteFeeding}
              onEditDiaper={(record) => setEditTarget({ intent: 'diaper', record })}
              onDeleteDiaper={handleDeleteDiaper}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarTab
              members={appState.members}
              calendarEvents={appState.calendarEvents}
              onAddCalendarEvent={handleAddCalendarEvent}
              onEditCalendarEvent={(record) => setEditTarget({ intent: 'calendar', record })}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
            />
          )}

          {activeTab === 'health' && (
            <HealthTab
              activeBaby={activeBaby}
              vaccinationRecords={appState.vaccinations}
              onToggleVaccination={handleToggleVaccination}
            />
          )}

          {activeTab === 'album' && (
            <AlbumTab
              activeBaby={activeBaby}
              albums={babyAlbums}
              isFirebaseMode={isFirebaseMode}
              onUploadPhoto={handleUploadPhoto}
              onDeletePhoto={handleDeletePhoto}
            />
          )}
        </main>

        <ActionToast
          toast={toast}
          onEdit={handleToastEdit}
          onUndo={handleToastUndo}
          onDismiss={dismissToast}
        />

        <BreastTimerFullScreen
          open={showFullScreenTimer}
          activeTimer={currentBabyTimer}
          micStatus={timerVoiceState.micStatus}
          liveTranscript={timerVoiceState.liveTranscript}
          micHint={timerVoiceState.micHint}
          onToggleMic={() => voiceOmnibarRef.current?.toggleTimerMic()}
          onPauseResume={handlePauseResumeTimer}
          onFinish={() => handleStopAndSaveBreastTimer('timer')}
          onSwitchSide={() => handleStartBreastTimer('toggle', 'timer')}
          onCancel={() => {
            voiceOmnibarRef.current?.stopTimerMic();
            setTimerMinimized(false);
            handleSaveTimer(null);
          }}
          onMinimize={() => setTimerMinimized(true)}
        />

        <VoiceOmnibar
          ref={voiceOmnibarRef}
          activeTimer={currentBabyTimer}
          timerOverlayOpen={showFullScreenTimer}
          members={appState.members}
          activeBabyName={activeBaby?.name || ''}
          onVoiceStateChange={setTimerVoiceState}
          onQuickStopTimer={() => handleStopAndSaveBreastTimer('voice')}
          onQuickSwitchTimer={() => handleStartBreastTimer('toggle', 'voice')}
          onIosMicUsed={() => setIosMicUsed(true)}
          onIosVoiceBusyChange={setIosVoiceBusy}
          onSubmitText={handleOmnibarSubmit}
        />

        <BottomNav activeTab={activeTab} onChangeTab={setActiveTab} />

        <SettingsModal
          open={settingsOpen}
          initialSection={settingsSection}
          state={appState}
          isDark={isDark}
          onSetTheme={setTheme}
          pwaInstall={pwaInstall}
          isFirebaseMode={isFirebaseMode}
          authUser={authUser}
          onClose={() => setSettingsOpen(false)}
          onUpdateFamily={handleUpdateFamily}
          onSelectBaby={handleSelectBaby}
          onAddBaby={handleAddBaby}
          onUpdateBaby={handleUpdateBaby}
          onDeleteBaby={handleDeleteBaby}
          onSelectAuthor={handleSelectAuthor}
          onAddMember={handleAddMember}
          onUpdateMember={handleUpdateMember}
          onDeleteMember={handleDeleteMember}
          onGenerateInvite={handleGenerateInvite}
          onJoinOtherFamily={handleJoinCloudFamily}
          onSignOut={handleSignOut}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onResetAll={handleResetAll}
        />

        <QuickEditModal
          target={editTarget}
          members={appState.members}
          onSave={handleSaveQuickEdit}
          onClose={() => setEditTarget(null)}
        />
      </div>
    </div>
  );
}
