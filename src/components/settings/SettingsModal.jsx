import React, { useState, useRef } from 'react';
import {
  X,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  Cloud,
  RotateCcw,
  Check,
  Users,
  Baby,
  Sun,
  Moon,
  Copy,
  Link2,
  RefreshCw,
  KeyRound,
  LogOut,
  Smartphone,
  Download as DownloadIcon,
} from 'lucide-react';
import { InstallGuideModal } from '../pwa/InstallShortcutBanner.jsx';
import { PRESET_MEMBER_COLORS } from '../../services/storageService.js';
import {
  buildInviteShareUrl,
  isValidInviteCodeFormat,
  normalizeInviteCode,
} from '../../services/inviteUtils.js';
import { formatDateDot, toLocalDateString } from '../../utils/dateUtils.js';

export default function SettingsModal({
  open,
  initialSection = 'general',
  state,
  isDark,
  onSetTheme,
  pwaInstall,
  isFirebaseMode,
  authUser,
  onClose,
  onUpdateFamily,
  onSelectBaby,
  onAddBaby,
  onUpdateBaby,
  onDeleteBaby,
  onSelectAuthor,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onGenerateInvite,
  onJoinOtherFamily,
  onSignOut,
  onExportJson,
  onImportJson,
  onResetAll,
}) {
  const [section, setSection] = useState(initialSection);
  const [familyNameInput, setFamilyNameInput] = useState(state.family?.name || '');

  // Invite & Join state
  const [inviteLoading, setInviteLoading] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinRoleInput, setJoinRoleInput] = useState('아빠');
  const [joinLoading, setJoinLoading] = useState(false);

  // Baby form state
  const [editingBabyId, setEditingBabyId] = useState(null);
  const [addingBaby, setAddingBaby] = useState(false);
  const [babyForm, setBabyForm] = useState({
    name: '',
    birthDate: toLocalDateString(),
    gender: 'unknown',
    birthTime: '',
    birthWeightKg: '',
  });

  // Member form state
  const [memberName, setMemberName] = useState('');
  const [memberColor, setMemberColor] = useState(PRESET_MEMBER_COLORS[3]);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [editingMemberName, setEditingMemberName] = useState('');
  const [editingMemberColor, setEditingMemberColor] = useState(PRESET_MEMBER_COLORS[0]);

  const [feedback, setFeedback] = useState('');
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const fileInputRef = useRef(null);

  React.useEffect(() => {
    if (open) {
      setSection(initialSection === 'general' ? 'general' : initialSection);
      setFamilyNameInput(state.family?.name || '');
      setFeedback('');
      setEditingBabyId(null);
      setAddingBaby(false);
    }
  }, [open, initialSection, state.family?.name]);

  if (!open) return null;

  const showTempFeedback = (msg) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const activeInviteCode = state.family?.activeInviteCode || '';
  const activeInviteExpiresAt = state.family?.activeInviteExpiresAt || '';
  const isInviteExpired =
    activeInviteExpiresAt && new Date(activeInviteExpiresAt).getTime() <= Date.now();

  const handleCopyText = async (text, label) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showTempFeedback(`${label}를 복사했어요!`);
    } catch {
      showTempFeedback('복사에 실패했어요. 직접 선택해 복사해 주세요.');
    }
  };

  const handleGenerateInviteClick = async () => {
    setInviteLoading(true);
    try {
      await onGenerateInvite();
      showTempFeedback('새 6자리 초대 코드를 발급했어요! (24시간 유효)');
    } catch (err) {
      showTempFeedback(`발급 실패: ${err.message}`);
    } finally {
      setInviteLoading(false);
    }
  };

  const handleJoinOtherFamilySubmit = async (e) => {
    e.preventDefault();
    const cleaned = normalizeInviteCode(joinCodeInput);
    if (!isValidInviteCodeFormat(cleaned)) {
      showTempFeedback('올바른 6자리 초대 코드를 입력해 주세요. (0, O, 1, I, L 제외)');
      return;
    }
    setJoinLoading(true);
    try {
      await onJoinOtherFamily({ code: cleaned, role: joinRoleInput.trim() || '아빠' });
      setJoinCodeInput('');
      showTempFeedback('새 가족 공간에 합류했어요!');
      onClose();
    } catch (err) {
      showTempFeedback(`합류 실패: ${err.message}`);
    } finally {
      setJoinLoading(false);
    }
  };

  const startEditBaby = (baby) => {
    setAddingBaby(false);
    setEditingBabyId(baby.id);
    setBabyForm({
      name: baby.name,
      birthDate: baby.birthDate,
      gender: baby.gender || 'unknown',
      birthTime: baby.birthTime || '',
      birthWeightKg: baby.birthWeightKg ?? '',
    });
  };

  const startAddBaby = () => {
    setEditingBabyId(null);
    setAddingBaby(true);
    setBabyForm({
      name: '',
      birthDate: toLocalDateString(),
      gender: 'unknown',
      birthTime: '',
      birthWeightKg: '',
    });
  };

  const handleSaveBabyForm = (e) => {
    e.preventDefault();
    if (!babyForm.name.trim() || !babyForm.birthDate) return;
    if (addingBaby) {
      onAddBaby(babyForm);
      setAddingBaby(false);
      showTempFeedback('새 아기 프로필을 추가했어요.');
    } else if (editingBabyId) {
      onUpdateBaby(editingBabyId, babyForm);
      setEditingBabyId(null);
      showTempFeedback('아기 정보를 수정했어요.');
    }
  };

  const handleAddMemberSubmit = (e) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    onAddMember({ name: memberName.trim(), color: memberColor });
    setMemberName('');
    setMemberColor(PRESET_MEMBER_COLORS[(state.members.length + 1) % PRESET_MEMBER_COLORS.length]);
    showTempFeedback('가족 구성원을 추가했어요.');
  };

  const handleSaveMemberEdit = (id) => {
    if (!editingMemberName.trim()) return;
    onUpdateMember(id, { name: editingMemberName.trim(), color: editingMemberColor });
    setEditingMemberId(null);
    showTempFeedback('구성원 정보를 수정했어요.');
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJson(String(reader.result || ''));
        showTempFeedback('백업 데이터를 성공적으로 복원했어요!');
      } catch (err) {
        showTempFeedback(`복원 실패: ${err.message}`);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-end justify-center">
      <div className="w-full max-w-md bg-cream dark:bg-[#1C1817] rounded-t-[32px] h-[90dvh] flex flex-col shadow-2xl animate-sheet-up overflow-hidden">
        {/* Header */}
        <div className="bg-white dark:bg-[#241F1D] px-5 py-4 border-b border-peach-100 dark:border-[#3A312E] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-ink-900 dark:text-[#F5ECE7]">설정 및 가족 관리</h2>
            <p className="text-[11px] text-ink-400 dark:text-[#9D8E87]">
              {state.family?.name || '보금자리'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-ink-400 hover:bg-cream dark:hover:bg-[#322A27]"
            aria-label="설정 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-nav Pills */}
        <div className="bg-white dark:bg-[#241F1D] px-4 pb-3 pt-1 flex gap-1.5 border-b border-peach-100/70 dark:border-[#3A312E] shrink-0">
          {[
            { id: 'general', label: '일반·초대' },
            { id: 'babies', label: '아기 관리' },
            { id: 'members', label: '가족 구성원' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                section === tab.id
                  ? 'bg-peach-500 text-white shadow-sm'
                  : 'bg-cream dark:bg-[#1C1817] text-ink-600 dark:text-[#B5A59E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 rounded-2xl bg-sage-50 dark:bg-[#1C2C25] border border-sage-400/50 text-xs font-bold text-sage-600 dark:text-sage-300 text-center">
            {feedback}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {section === 'general' && (
            <>
              {/* Theme Mode Toggle */}
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-2.5">
                <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">화면 테마</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSetTheme('light')}
                    className={`py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                      !isDark
                        ? 'bg-peach-50 border-peach-400 text-peach-600 shadow-sm'
                        : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    <span>라이트 모드</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTheme('dark')}
                    className={`py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                      isDark
                        ? 'bg-[#352623] border-peach-400 text-peach-300 shadow-sm'
                        : 'bg-cream border-peach-100 text-ink-600'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    <span>다크 모드</span>
                  </button>
                </div>
              </div>

              {/* Home Screen Shortcut / PWA Install Card */}
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-peach-500" />
                    <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                      홈 화면에 바로가기 만들기
                    </h3>
                  </div>
                  {pwaInstall?.isStandalone && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sage-50 dark:bg-[#1C2C25] text-sage-600 dark:text-sage-400">
                      설치됨
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] leading-relaxed">
                  {pwaInstall?.isStandalone
                    ? '이미 앱 화면(바로가기)으로 실행 중이에요!'
                    : '핸드폰 홈 화면에 보금자리 아이콘을 추가해 앱처럼 전체 화면으로 빠르게 열어보세요.'}
                </p>
                {!pwaInstall?.isStandalone && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (pwaInstall?.canPromptInstall) {
                        const res = await pwaInstall.promptInstall();
                        if (res?.outcome === 'accepted') {
                          showTempFeedback('홈 화면 바로가기가 추가되었어요!');
                        } else if (res?.outcome === 'unavailable') {
                          setInstallGuideOpen(true);
                        }
                      } else {
                        setInstallGuideOpen(true);
                      }
                    }}
                    className="w-full py-2.5 rounded-2xl bg-peach-50 dark:bg-[#352623] border border-peach-200 dark:border-[#533832] text-peach-600 dark:text-peach-300 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <DownloadIcon className="w-3.5 h-3.5" />
                    <span>
                      {pwaInstall?.canPromptInstall
                        ? '지금 바로가기 추가하기'
                        : '크롬 / 사파리 추가 방법 보기'}
                    </span>
                  </button>
                )}
              </div>

              {/* [배우자 초대하기] */}
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-sky-500" />
                    <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                      배우자 초대하기
                    </h3>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isFirebaseMode
                        ? 'bg-sage-50 dark:bg-[#1C2C25] text-sage-600 dark:text-sage-400'
                        : 'bg-butter-50 dark:bg-[#332C1E] text-butter-600 dark:text-butter-400'
                    }`}
                  >
                    {isFirebaseMode ? '실시간 연동됨' : 'Firebase 설정 필요'}
                  </span>
                </div>

                {isFirebaseMode ? (
                  <>
                    <div className="rounded-2xl bg-sage-50/70 dark:bg-[#1B2A23] border border-sage-200 dark:border-[#2F4A3E] px-3.5 py-2.5">
                      <p className="text-[11px] font-bold text-sage-600 dark:text-sage-400">
                        현재 가족: {state.family?.name || '보금자리'}
                      </p>
                      <p className="text-[11px] text-ink-600 dark:text-[#BDD0C6] mt-0.5">
                        실시간 연결된 계정{' '}
                        <strong>
                          {state.members.filter((m) => m.isAuthMember).length}명
                        </strong>
                        :{' '}
                        {state.members
                          .filter((m) => m.isAuthMember)
                          .map((m) => m.name)
                          .join(', ') || '확인 중'}
                      </p>
                    </div>

                    <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] leading-relaxed">
                      6자리 초대 코드를 발급해 배우자에게 공유하세요.
                      코드는 <strong className="font-semibold">24시간 유효</strong>하며 재발급 시 기존 코드는 삭제됩니다.
                    </p>

                    {activeInviteCode && !isInviteExpired ? (
                      <div className="rounded-2xl bg-sky-50 dark:bg-[#1A2632] border border-sky-200 dark:border-[#34506A] p-3.5 text-center space-y-2">
                        <p className="text-2xl font-mono font-bold tracking-[0.3em] text-sky-600 dark:text-sky-300">
                          {activeInviteCode}
                        </p>
                        <p className="text-[10px] text-ink-400 dark:text-[#98AABA]">
                          만료: {new Date(activeInviteExpiresAt).toLocaleString('ko-KR')}
                        </p>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopyText(activeInviteCode, '초대 코드')}
                            className="py-2 rounded-xl bg-white dark:bg-[#243444] border border-sky-200 dark:border-[#3E5D7A] text-sky-600 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>코드 복사</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(buildInviteShareUrl(activeInviteCode), '초대 링크')
                            }
                            className="py-2 rounded-xl bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>초대 링크 복사</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-cream dark:bg-[#1C1817] border border-dashed border-peach-200 dark:border-[#3D3330] py-4 text-center text-[11px] text-ink-400 dark:text-[#9D8E87]">
                        {isInviteExpired
                          ? '이전 초대 코드가 만료되었어요. 새로 발급해 주세요.'
                          : '아직 발급된 초대 코드가 없어요.'}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleGenerateInviteClick}
                      disabled={inviteLoading}
                      className="w-full py-2.5 rounded-2xl bg-sky-50 dark:bg-[#1E2E3D] border border-sky-200 dark:border-[#34506A] text-sky-600 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${inviteLoading ? 'animate-spin' : ''}`} />
                      <span>
                        {inviteLoading
                          ? '코드 발급 중...'
                          : activeInviteCode
                          ? '6자리 초대 코드 재발급'
                          : '6자리 초대 코드 발급'}
                      </span>
                    </button>
                  </>
                ) : (
                  <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] leading-relaxed">
                    프로젝트 루트에 <code className="font-mono">.env</code> 파일을 만들고
                    Firebase 환경변수(<code className="font-mono">VITE_FIREBASE_...</code>)를 채우면
                    부부 실시간 동기화와 6자리 초대 코드 기능이 바로 활성화됩니다.
                  </p>
                )}
              </div>

              {/* [다른 가족 초대 코드로 합류하기] */}
              {isFirebaseMode && (
                <form
                  onSubmit={handleJoinOtherFamilySubmit}
                  className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-lavender-600 dark:text-lavender-400" />
                    <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                      다른 가족 초대 코드로 합류하기
                    </h3>
                  </div>
                  <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] leading-relaxed">
                    부부가 각자 새 가족 공간을 만들어버린 경우, 배우자가 발급한 6자리 코드를 입력해 합류할 수 있어요.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(normalizeInviteCode(e.target.value))}
                      placeholder="6자리 코드"
                      className="col-span-2 rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-sm font-mono font-bold tracking-widest text-ink-900 dark:text-[#F5ECE7]"
                    />
                    <input
                      type="text"
                      value={joinRoleInput}
                      onChange={(e) => setJoinRoleInput(e.target.value)}
                      placeholder="내 호칭"
                      className="rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-2.5 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={joinLoading}
                    className="w-full py-2.5 rounded-xl bg-lavender-400 hover:bg-lavender-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {joinLoading ? '확인 중...' : '다른 가족으로 합류하기'}
                  </button>
                </form>
              )}

              {/* Active Author */}
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">현재 기록자 모드</h3>
                <div className="flex flex-wrap gap-2">
                  {state.members.map((m) => {
                    const active = state.activeAuthorId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectAuthor(m.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition ${
                          active
                            ? 'bg-peach-50 dark:bg-[#352623] border-peach-400 text-peach-600 dark:text-peach-300 shadow-sm'
                            : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                        {m.name} 모드
                        {active && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Family Name */}
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-2.5">
                <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">가족 이름</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={familyNameInput}
                    onChange={(e) => setFamilyNameInput(e.target.value)}
                    className="flex-1 rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-sm text-ink-900 dark:text-[#F5ECE7]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!familyNameInput.trim()) return;
                      onUpdateFamily({ name: familyNameInput.trim() });
                      showTempFeedback('가족 이름을 저장했어요.');
                    }}
                    className="px-4 py-2 rounded-xl bg-peach-500 text-white text-xs font-bold"
                  >
                    저장
                  </button>
                </div>
                <p className="text-[10px] text-ink-400 dark:text-[#8E7F79] font-mono truncate">
                  Family ID: {state.family?.id}
                </p>
              </div>

              {/* Backup & Restore */}
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">데이터 백업 &amp; 복원</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onExportJson();
                      showTempFeedback('JSON 백업 파일을 다운로드했어요.');
                    }}
                    className="py-3 rounded-2xl bg-sky-50 dark:bg-[#1E2E3D] border border-sky-200 dark:border-[#34506A] text-sky-600 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>JSON 내보내기</span>
                  </button>
                  {!isFirebaseMode && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="py-3 rounded-2xl bg-sage-50 dark:bg-[#1C2C25] border border-sage-200 dark:border-[#2F4A3E] text-sage-600 dark:text-sage-400 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-4 h-4" />
                      <span>JSON 불러오기</span>
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Auth Account Sign Out OR Local Reset */}
              {isFirebaseMode ? (
                <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7] truncate">
                      {authUser?.displayName || 'Google 계정'}
                    </p>
                    <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] truncate">
                      {authUser?.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-bold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>로그아웃</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        '모든 아기 정보와 기록이 초기화됩니다. 계속하기 전에 JSON 백업을 권장해요. 정말 초기화할까요?'
                      )
                    ) {
                      onResetAll();
                      onClose();
                    }
                  }}
                  className="w-full py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/60 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>전체 데이터 초기화 (온보딩부터 다시 시작)</span>
                </button>
              )}
            </>
          )}

          {/* BABIES MANAGEMENT */}
          {section === 'babies' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <Baby className="w-4 h-4 text-peach-500" />
                  <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                    등록된 아기 ({state.babies.length}명)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={startAddBaby}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-peach-50 dark:bg-[#352623] text-peach-600 dark:text-peach-300 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>아기 추가</span>
                </button>
              </div>

              {state.babies.map((b) => {
                const isActive = b.id === state.activeBabyId;
                return (
                  <div
                    key={b.id}
                    className={`bg-white dark:bg-[#241F1D] rounded-2xl p-4 border shadow-sm ${
                      isActive ? 'border-peach-400' : 'border-peach-100/80 dark:border-[#3A312E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectBaby(b.id)}
                        className="flex items-center gap-3 text-left flex-1 min-w-0"
                      >
                        <span
                          className="w-10 h-10 rounded-2xl text-white font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: b.themeColor || '#F48C72' }}
                        >
                          {b.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7] truncate">
                              {b.name}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-peach-50 dark:bg-[#352623] text-peach-600 dark:text-peach-300">
                                선택됨
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-ink-400 dark:text-[#9D8E87]">
                            {formatDateDot(b.birthDate)}
                            {b.birthTime ? ` · ${b.birthTime}` : ''}
                            {b.birthWeightKg ? ` · ${b.birthWeightKg}kg` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditBaby(b)}
                          className="p-2 rounded-xl text-ink-400 hover:bg-peach-50 dark:hover:bg-[#352623] hover:text-peach-600"
                          aria-label="아기 정보 수정"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {state.babies.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`"${b.name}" 프로필을 삭제할까요?`)) {
                                onDeleteBaby(b.id);
                              }
                            }}
                            className="p-2 rounded-xl text-ink-400 hover:bg-rose-50 hover:text-rose-500"
                            aria-label="아기 삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {(addingBaby || editingBabyId) && (
                <form
                  onSubmit={handleSaveBabyForm}
                  className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-200 dark:border-[#4D3A34] shadow-sm space-y-3 animate-slide-up"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                      {addingBaby ? '새 아기 등록' : '아기 정보 수정'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingBaby(false);
                        setEditingBabyId(null);
                      }}
                      className="text-xs font-semibold text-ink-400"
                    >
                      닫기
                    </button>
                  </div>
                  <input
                    type="text"
                    value={babyForm.name}
                    onChange={(e) => setBabyForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="이름 또는 태명"
                    required
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                  />
                  <input
                    type="date"
                    value={babyForm.birthDate}
                    max={toLocalDateString()}
                    onChange={(e) => setBabyForm((p) => ({ ...p, birthDate: e.target.value }))}
                    required
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { value: 'boy', label: '남아' },
                      { value: 'girl', label: '여아' },
                      { value: 'unknown', label: '비공개' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setBabyForm((p) => ({ ...p, gender: opt.value }))}
                        className={`py-2 rounded-xl text-xs font-bold border ${
                          babyForm.gender === opt.value
                            ? 'bg-peach-50 dark:bg-[#352623] border-peach-400 text-peach-600 dark:text-peach-300'
                            : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={babyForm.birthTime}
                      onChange={(e) => setBabyForm((p) => ({ ...p, birthTime: e.target.value }))}
                      className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-sm text-ink-900 dark:text-[#F5ECE7]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="출생 몸무게(kg)"
                      value={babyForm.birthWeightKg}
                      onChange={(e) => setBabyForm((p) => ({ ...p, birthWeightKg: e.target.value }))}
                      className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-sm text-ink-900 dark:text-[#F5ECE7]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-2xl bg-peach-500 text-white text-sm font-bold"
                  >
                    {addingBaby ? '아기 추가하기' : '수정 저장'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* FAMILY MEMBERS MANAGEMENT */}
          {section === 'members' && (
            <div className="space-y-3">
              <div className="px-1">
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-500" />
                  <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">가족 구성원</h3>
                </div>
                <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] mt-0.5">
                  여기에 등록된 이름은 캘린더 컬러 태그·음성 일정 매칭과 기록자 선택에 자동 연동돼요.
                </p>
              </div>

              <div className="space-y-2">
                {state.members.map((m) => (
                  <div
                    key={m.id}
                    className="bg-white dark:bg-[#241F1D] rounded-2xl p-3.5 border border-peach-100/80 dark:border-[#3A312E] shadow-sm"
                  >
                    {editingMemberId === m.id ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editingMemberName}
                          onChange={(e) => setEditingMemberName(e.target.value)}
                          className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-sm text-ink-900 dark:text-[#F5ECE7]"
                        />
                        <div className="flex gap-1.5 flex-wrap">
                          {PRESET_MEMBER_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditingMemberColor(c)}
                              className={`w-6 h-6 rounded-full border-2 ${
                                editingMemberColor === c ? 'border-ink-900 dark:border-white scale-110' : 'border-transparent'
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMemberId(null)}
                            className="flex-1 py-2 rounded-xl bg-cream dark:bg-[#1C1817] text-xs font-bold text-ink-600 dark:text-[#B5A59E]"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveMemberEdit(m.id)}
                            className="flex-1 py-2 rounded-xl bg-peach-500 text-xs font-bold text-white"
                          >
                            저장
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-8 h-8 rounded-2xl shrink-0"
                            style={{ backgroundColor: m.color }}
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">{m.name}</p>
                              {m.isAuthMember && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 dark:bg-[#1E2E3D] text-sky-600 dark:text-sky-300">
                                  연동 계정
                                </span>
                              )}
                            </div>
                            {state.activeAuthorId === m.id && (
                              <span className="text-[10px] font-semibold text-peach-600 dark:text-peach-300">
                                현재 기록자
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemberId(m.id);
                              setEditingMemberName(m.name);
                              setEditingMemberColor(m.color);
                            }}
                            className="p-2 rounded-xl text-ink-400 hover:bg-peach-50 dark:hover:bg-[#352623] hover:text-peach-600"
                            aria-label="구성원 수정"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {!m.isAuthMember && state.members.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`"${m.name}" 구성원을 삭제할까요?`)) {
                                  onDeleteMember(m.id);
                                }
                              }}
                              className="p-2 rounded-xl text-ink-400 hover:bg-rose-50 hover:text-rose-500"
                              aria-label="구성원 삭제"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddMemberSubmit}
                className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] shadow-sm space-y-3"
              >
                <h4 className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7]">새 구성원 태그 추가</h4>
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="예: 할머니, 할아버지, 이모"
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
                <div className="flex gap-2 flex-wrap">
                  {PRESET_MEMBER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setMemberColor(c)}
                      className={`w-7 h-7 rounded-full border-2 transition ${
                        memberColor === c ? 'border-ink-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-sky-500 text-white text-xs font-bold"
                >
                  구성원 추가
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
      <InstallGuideModal
        open={installGuideOpen}
        platform={pwaInstall?.platform}
        onClose={() => setInstallGuideOpen(false)}
      />
    </div>
  );
}
