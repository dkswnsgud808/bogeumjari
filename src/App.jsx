import React, { useState, useMemo, useCallback, useEffect } from 'react';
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
import CalendarTab from './components/calendar/CalendarTab.jsx';
import HealthTab from './components/health/HealthTab.jsx';
import AlbumTab from './components/album/AlbumTab.jsx';
import VoiceOmnibar from './components/omnibar/VoiceOmnibar.jsx';
import ActionToast from './components/omnibar/ActionToast.jsx';
import QuickEditModal from './components/omnibar/QuickEditModal.jsx';
import SettingsModal from './components/settings/SettingsModal.jsx';

export default function App() {
  const { isDark, setTheme, toggleTheme } = useTheme();
  const pwaInstall = usePwaInstall();
  const firebaseReady = useMemo(() => isFirebaseConfigured(), []);

  // Auth & Family Routing State
  const [authReady, setAuthReady] = useState(!firebaseReady);
  const [authUser, setAuthUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [profileLoaded, setProfileLoaded] = useState(!firebaseReady);
  const [pendingInviteCode, setPendingInviteCode] = useState(() => getInviteCodeFromUrl());
  const [localFallbackActive, setLocalFallbackActive] = useState(!firebaseReady);

  // App Data State
  const [appState, setAppState] = useState(() =>
    firebaseReady ? storage.createEmptyState() : storage.loadAppState()
  );
  const [cloudLoading, setCloudLoading] = useState(false);

  // UI State
  const [activeTab, setActiveTab] = useState('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState('general');
  const [toast, setToast] = useState(null);
  const [editTarget, setEditTarget] = useState(null);

  const isFirebaseMode = firebaseReady && Boolean(authUser) && Boolean(userProfile?.familyId);

  // 1) Subscribe Firebase Auth state
  useEffect(() => {
    if (!firebaseReady) return undefined;
    return subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setProfileLoaded(true);
      } else {
        setProfileLoaded(false);
      }
    });
  }, [firebaseReady]);

  // 2) Subscribe users/{uid} profile after Google login
  useEffect(() => {
    if (!firebaseReady || !authUser) return undefined;
    return subscribeUserProfile(authUser.uid, (profile) => {
      setUserProfile(profile);
      setProfileLoaded(true);
    });
  }, [firebaseReady, authUser]);

  // 3) Subscribe families/{familyId} & all subcollections when familyId exists
  useEffect(() => {
    if (!isFirebaseMode) {
      storage.configureStorageContext({ mode: 'local', familyId: null, uid: null });
      return undefined;
    }

    const familyId = userProfile.familyId;
    setCloudLoading(true);
    storage.configureStorageContext({
      mode: 'firebase',
      familyId,
      uid: authUser.uid,
      activeAuthorName: userProfile.role || authUser.displayName || '가족',
      activeAuthorMemberId: authUser.uid,
    });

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
      () => {
        setCloudLoading(false);
      }
    );

    return () => unsub();
  }, [isFirebaseMode, userProfile?.familyId, userProfile?.role, authUser?.uid, authUser?.displayName]);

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

  // Per-baby slices
  const babyFeedings = useMemo(
    () => appState.feedings.filter((f) => f.babyId === activeBaby?.id),
    [appState.feedings, activeBaby?.id]
  );
  const babyDiapers = useMemo(
    () => appState.diapers.filter((d) => d.babyId === activeBaby?.id),
    [appState.diapers, activeBaby?.id]
  );
  const babyMilestones = useMemo(
    () => appState.milestones.filter((m) => m.babyId === activeBaby?.id),
    [appState.milestones, activeBaby?.id]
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
    setToast({ id: createId('toast'), durationMs: 3000, ...payload });
  }, []);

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
    const { state, record } = storage.addFeeding(input);
    if (!isFirebaseMode && state) setAppState(state);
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
    const { state, record } = storage.addDiaper(input);
    if (!isFirebaseMode && state) setAppState(state);
    showToast({
      title: '배변을 기록했어요',
      summary: `응가 (${record.condition || '보통'})`,
      intent: 'diaper',
      recordId: record.id,
      record,
      canEdit: true,
      canUndo: true,
    });
  };

  const handleAddMilestone = (input) => {
    const { state, record } = storage.addMilestone(input);
    if (!isFirebaseMode && state) setAppState(state);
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
    const { state, record } = storage.addCalendarEvent(input, appState.members);
    if (!isFirebaseMode && state) setAppState(state);
    showToast({
      title: '가족 일정을 저장했어요',
      summary: `${record.date} ${record.title}`,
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

  /* ---- Voice / Text Omnibar ---- */
  const handleOmnibarSubmit = (rawText, source = 'voice') => {
    const parsed = parseNaturalInput(rawText, {
      now: new Date(),
      members: appState.members,
      activeBabyName: activeBaby?.name || '',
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

    const payload = { ...parsed.data, source };
    let result;
    if (parsed.intent === 'feeding') result = storage.addFeeding(payload);
    else if (parsed.intent === 'diaper') result = storage.addDiaper(payload);
    else if (parsed.intent === 'milestone') result = storage.addMilestone(payload);
    else if (parsed.intent === 'calendar') result = storage.addCalendarEvent(payload, appState.members);

    if (result) {
      if (!isFirebaseMode && result.state) setAppState(result.state);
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

        <main className="flex-1 px-4 pt-4 pb-44 overflow-x-hidden">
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
              feedings={babyFeedings}
              diapers={babyDiapers}
              onSaveTimer={handleSaveTimer}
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

        <VoiceOmnibar onSubmitText={handleOmnibarSubmit} />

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
