import React, { useState, useEffect } from 'react';
import {
  Home,
  KeyRound,
  LogOut,
  Sun,
  Moon,
  Database,
  Check,
} from 'lucide-react';
import { toLocalDateString } from '../../utils/dateUtils.js';
import {
  isValidInviteCodeFormat,
  normalizeInviteCode,
} from '../../services/inviteUtils.js';

export default function FamilyEntryView({
  user,
  pendingInviteCode = '',
  legacySummary,
  isDark,
  onToggleTheme,
  onCreateFamily,
  onJoinFamily,
  onSignOut,
}) {
  const [mode, setMode] = useState(pendingInviteCode ? 'join' : 'create');

  // New family state
  const [familyName, setFamilyName] = useState('');
  const [createRole, setCreateRole] = useState('엄마');
  const [babyName, setBabyName] = useState(legacySummary?.rawState?.babies?.[0]?.name || '');
  const [birthDate, setBirthDate] = useState(
    legacySummary?.rawState?.babies?.[0]?.birthDate || toLocalDateString()
  );
  const [gender, setGender] = useState(legacySummary?.rawState?.babies?.[0]?.gender || 'unknown');
  const [birthTime, setBirthTime] = useState(legacySummary?.rawState?.babies?.[0]?.birthTime || '');
  const [birthWeightKg, setBirthWeightKg] = useState(
    legacySummary?.rawState?.babies?.[0]?.birthWeightKg ?? ''
  );
  const [migrateLocal, setMigrateLocal] = useState(Boolean(legacySummary?.hasData));

  // Join state
  const [inviteCode, setInviteCode] = useState(pendingInviteCode || '');
  const [joinRole, setJoinRole] = useState('아빠');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (pendingInviteCode) {
      setInviteCode(normalizeInviteCode(pendingInviteCode));
      setMode('join');
    }
  }, [pendingInviteCode]);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!migrateLocal && !babyName.trim()) {
      setError('아기 이름 또는 태명을 입력해 주세요.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onCreateFamily({
        familyName,
        role: createRole.trim() || '엄마',
        migrateLocal: Boolean(legacySummary?.hasData && migrateLocal),
        babyInput: {
          name: babyName.trim() || legacySummary?.rawState?.babies?.[0]?.name || '아기',
          birthDate: birthDate || toLocalDateString(),
          gender,
          birthTime,
          birthWeightKg,
        },
      });
    } catch (err) {
      setError(err?.message || '가족 공간을 생성하는 중 오류가 발생했어요.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    const cleaned = normalizeInviteCode(inviteCode);
    if (!isValidInviteCodeFormat(cleaned)) {
      setError('올바른 6자리 초대 코드를 입력해 주세요. (0, O, 1, I, L 제외)');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onJoinFamily({ code: cleaned, role: joinRole.trim() || '아빠' });
    } catch (err) {
      setError(err?.message || '가족 합류에 실패했어요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#FAF3EC] dark:bg-[#141110] flex justify-center transition-colors">
      <div className="w-full max-w-md min-h-[100dvh] bg-cream dark:bg-[#1C1817] shadow-xl px-5 py-6 flex flex-col">
        {/* Header Bar */}
        <div className="flex items-center justify-between mb-5">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-400 dark:text-[#9D8E87] hover:text-ink-900 dark:hover:text-[#F5ECE7]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>로그아웃</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-full bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#E8DDD8]"
            aria-label="테마 전환"
          >
            {isDark ? <Sun className="w-4 h-4 text-butter-400" /> : <Moon className="w-4 h-4 text-lavender-600" />}
          </button>
        </div>

        {/* Title */}
        <div className="text-center mb-5">
          <h1 className="text-2xl font-bold text-ink-900 dark:text-[#F5ECE7]">
            보금자리 시작하기
          </h1>
          <p className="text-xs text-ink-600 dark:text-[#B5A59E] mt-1">
            {user?.displayName || user?.email || '회원'}님, 반가워요! 가족 공간을 선택해 주세요.
          </p>
        </div>

        {/* Choice Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-white dark:bg-[#241F1D] p-1.5 rounded-2xl border border-peach-100 dark:border-[#3A312E] mb-4 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError('');
            }}
            className={`py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              mode === 'create'
                ? 'bg-peach-500 text-white shadow-sm'
                : 'text-ink-600 dark:text-[#B5A59E]'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>새 가족 시작하기</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError('');
            }}
            className={`py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              mode === 'join'
                ? 'bg-sky-500 text-white shadow-sm'
                : 'text-ink-600 dark:text-[#B5A59E]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>초대 코드로 합류하기</span>
          </button>
        </div>

        {/* Create New Family Form */}
        {mode === 'create' && (
          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            {legacySummary?.hasData && (
              <div className="rounded-3xl bg-sage-50 dark:bg-[#1C2A24] border border-sage-200 dark:border-[#2F4A3E] p-4">
                <div className="flex items-start gap-2.5">
                  <Database className="w-5 h-5 text-sage-600 dark:text-sage-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-sage-600 dark:text-sage-300">
                      이 기기에 저장된 기존 기록을 발견했어요!
                    </p>
                    <p className="text-[11px] text-ink-600 dark:text-[#B8CBC2] mt-0.5">
                      아기 {legacySummary.babiesCount}명 · 수유/배변 {legacySummary.logsCount}건 ·
                      마일스톤 {legacySummary.milestonesCount}건 · 일정 {legacySummary.eventsCount}건
                    </p>
                    <button
                      type="button"
                      onClick={() => setMigrateLocal((v) => !v)}
                      className={`mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        migrateLocal
                          ? 'bg-sage-600 text-white border-sage-600'
                          : 'bg-white dark:bg-[#25352E] text-sage-600 dark:text-sage-300 border-sage-200 dark:border-[#3A5A4B]'
                      }`}
                    >
                      {migrateLocal && <Check className="w-3.5 h-3.5" />}
                      <span>{migrateLocal ? '기존 데이터 함께 옮기기 (선택됨)' : '새로 시작하기 (이관 안 함)'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] space-y-3 shadow-sm">
              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                  가족 이름 (선택)
                </label>
                <input
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="예: 행복한 우리집"
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  내 호칭
                </label>
                <div className="flex gap-2 mb-2">
                  {['엄마', '아빠'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCreateRole(r)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                        createRole === r
                          ? 'bg-peach-50 dark:bg-[#3A2825] border-peach-400 text-peach-600 dark:text-peach-300'
                          : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value)}
                  placeholder="직접 입력 (예: 엄마, 아빠)"
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
            </div>

            {!(legacySummary?.hasData && migrateLocal) && (
              <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] space-y-3 shadow-sm">
                <p className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7]">첫 아기 정보</p>
                <input
                  type="text"
                  value={babyName}
                  onChange={(e) => setBabyName(e.target.value)}
                  placeholder="아기 이름 또는 태명 *"
                  required
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
                <input
                  type="date"
                  value={birthDate}
                  max={toLocalDateString()}
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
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
                      onClick={() => setGender(opt.value)}
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        gender === opt.value
                          ? 'bg-peach-50 dark:bg-[#3A2825] border-peach-400 text-peach-600 dark:text-peach-300'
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
                    value={birthTime}
                    onChange={(e) => setBirthTime(e.target.value)}
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="출생 몸무게(kg)"
                    value={birthWeightKg}
                    onChange={(e) => setBirthWeightKg(e.target.value)}
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-2xl px-4 py-2.5 border border-rose-200 dark:border-rose-800/60">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-peach-400 to-peach-500 text-white font-bold text-sm shadow-lg active:scale-[0.99] transition disabled:opacity-60"
            >
              {submitting
                ? '가족 공간 만드는 중...'
                : migrateLocal && legacySummary?.hasData
                ? '기존 기록 이관하고 보금자리 시작하기'
                : '새 가족 공간 만들기'}
            </button>
          </form>
        )}

        {/* Join With Invite Code Form */}
        {mode === 'join' && (
          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 border border-peach-100/80 dark:border-[#3A312E] space-y-4 shadow-sm">
              <div className="text-center">
                <p className="text-xs text-ink-600 dark:text-[#B5A59E] leading-relaxed">
                  배우자의 보금자리 앱 <strong className="font-bold">설정 &gt; 배우자 초대하기</strong>에서
                  발급한 6자리 코드를 입력해 주세요.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  6자리 초대 코드
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(normalizeInviteCode(e.target.value))}
                  placeholder="예: A7K9M3"
                  required
                  className="w-full rounded-2xl border-2 border-sky-200 dark:border-[#35506A] bg-sky-50/50 dark:bg-[#1A2632] px-4 py-3.5 text-center text-2xl font-mono font-bold tracking-[0.28em] text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <p className="text-[10px] text-ink-400 dark:text-[#8E7F79] text-center mt-1.5">
                  혼동 방지를 위해 0, O, 1, I, L은 사용하지 않습니다. (24시간 유효)
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  내 호칭
                </label>
                <div className="flex gap-2 mb-2">
                  {['아빠', '엄마'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setJoinRole(r)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                        joinRole === r
                          ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300'
                          : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={joinRole}
                  onChange={(e) => setJoinRole(e.target.value)}
                  placeholder="직접 입력 (예: 아빠, 엄마, 할머니)"
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-2xl px-4 py-2.5 border border-rose-200 dark:border-rose-800/60">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-sky-400 to-sky-600 text-white font-bold text-sm shadow-lg active:scale-[0.99] transition disabled:opacity-60"
            >
              {submitting ? '초대 코드 확인 중...' : '가족에 합류하기'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
