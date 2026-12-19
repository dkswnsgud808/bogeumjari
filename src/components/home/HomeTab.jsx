import React, { useEffect, useState, useMemo } from 'react';
import {
  Milk,
  Clock,
  Timer,
  Smile,
  ChevronRight,
  Baby,
  Scale,
  Heart,
} from 'lucide-react';
import {
  calculateBabyAge,
  computeFeedingIntervals,
  formatDateDot,
  formatDurationKorean,
  formatElapsedSince,
  formatTimeKorean,
  getLocalDateFromIso,
  toLocalDateString,
} from '../../utils/dateUtils.js';
import MilestoneSection from './MilestoneSection.jsx';
import InstallShortcutBanner from '../pwa/InstallShortcutBanner.jsx';

function getFeedingLabel(feeding) {
  if (!feeding) return '';
  if (feeding.type === 'breast_left') {
    return `왼쪽 모유 ${formatDurationKorean(feeding.durationMinutes)}`;
  }
  if (feeding.type === 'breast_right') {
    return `오른쪽 모유 ${formatDurationKorean(feeding.durationMinutes)}`;
  }
  const ml = feeding.amountMl ? `${feeding.amountMl}ml` : '';
  const dur = feeding.durationMinutes ? ` · ${formatDurationKorean(feeding.durationMinutes)}` : '';
  return `분유 ${ml}${dur}`.trim();
}

export default function HomeTab({
  activeBaby,
  feedings,
  diapers,
  milestones,
  pwaInstall,
  onGoRecord,
  onOpenBabySettings,
  onAddMilestone,
  onEditMilestone,
  onDeleteMilestone,
}) {
  const [now, setNow] = useState(() => new Date());

  // 30초마다 경과 시간 자동 갱신
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const age = useMemo(
    () => calculateBabyAge(activeBaby?.birthDate, now),
    [activeBaby?.birthDate, now]
  );

  const todayStr = toLocalDateString(now);

  const { averageIntervalMinutes, lastFeeding } = useMemo(
    () => computeFeedingIntervals(feedings),
    [feedings]
  );

  const todayFeedings = useMemo(
    () => feedings.filter((f) => getLocalDateFromIso(f.startedAt) === todayStr),
    [feedings, todayStr]
  );

  const todayFormulaMl = useMemo(
    () =>
      todayFeedings
        .filter((f) => f.type === 'formula')
        .reduce((sum, f) => sum + (Number(f.amountMl) || 0), 0),
    [todayFeedings]
  );

  const todayBreastMin = useMemo(
    () =>
      todayFeedings
        .filter((f) => f.type === 'breast_left' || f.type === 'breast_right')
        .reduce((sum, f) => sum + (Number(f.durationMinutes) || 0), 0),
    [todayFeedings]
  );

  const todayDiapers = useMemo(
    () => diapers.filter((d) => getLocalDateFromIso(d.recordedAt) === todayStr),
    [diapers, todayStr]
  );

  const lastDiaper = useMemo(() => {
    if (diapers.length === 0) return null;
    return diapers
      .slice()
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime())[0];
  }, [diapers]);

  const recentActivities = useMemo(() => {
    const combined = [
      ...feedings.map((f) => ({
        id: f.id,
        kind: 'feeding',
        timestamp: f.startedAt,
        title: getFeedingLabel(f),
        author: f.author,
      })),
      ...diapers.map((d) => ({
        id: d.id,
        kind: 'diaper',
        timestamp: d.recordedAt,
        title: `응가 (${d.condition || '보통'}${
          d.amount === '많음' ? ' · 양 많음' : d.amount === '적음' ? ' · 양 적음' : ''
        })`,
        author: d.author,
      })),
    ];
    return combined
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 3);
  }, [feedings, diapers]);

  const genderLabel =
    activeBaby?.gender === 'boy'
      ? '남아'
      : activeBaby?.gender === 'girl'
      ? '여아'
      : null;

  return (
    <div className="space-y-4">
      {/* Baby Hero Card */}
      <button
        type="button"
        onClick={onOpenBabySettings}
        className="w-full text-left rounded-[28px] bg-gradient-to-br from-peach-100 via-peach-50 to-butter-50 dark:from-[#3A2825] dark:via-[#2E2220] dark:to-[#2B251B] p-5 border border-peach-100/90 dark:border-[#4A3833] shadow-sm active:scale-[0.99] transition"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 dark:bg-[#1C1817]/70 text-peach-600 dark:text-peach-300 text-xs font-bold shadow-sm mb-2">
              <Heart className="w-3 h-3 fill-peach-400 text-peach-400" />
              <span>태어난 지 {age.label}일</span>
            </div>
            <h2 className="text-2xl font-bold text-ink-900 dark:text-[#F5ECE7] tracking-tight">
              {activeBaby?.name}
            </h2>
            <p className="text-sm font-semibold text-ink-600 dark:text-[#D5C3BB] mt-0.5">
              {age.subLabel}
            </p>
          </div>
          <div
            className="w-14 h-14 rounded-3xl flex items-center justify-center text-white shadow-md shrink-0"
            style={{ backgroundColor: activeBaby?.themeColor || '#F48C72' }}
          >
            <Baby className="w-7 h-7" strokeWidth={2.2} />
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 mt-4">
          <span className="px-2.5 py-1 rounded-full bg-white/75 dark:bg-[#1C1817]/65 text-[11px] font-medium text-ink-600 dark:text-[#D5C3BB]">
            {formatDateDot(activeBaby?.birthDate)}
            {activeBaby?.birthTime ? ` ${activeBaby.birthTime}` : ''}
          </span>
          {genderLabel && (
            <span className="px-2.5 py-1 rounded-full bg-white/75 dark:bg-[#1C1817]/65 text-[11px] font-medium text-ink-600 dark:text-[#D5C3BB]">
              {genderLabel}
            </span>
          )}
          {activeBaby?.birthWeightKg && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/75 dark:bg-[#1C1817]/65 text-[11px] font-medium text-ink-600 dark:text-[#D5C3BB]">
              <Scale className="w-3 h-3 text-peach-500" />
              출생 {activeBaby.birthWeightKg}kg
            </span>
          )}
        </div>
      </button>

      {/* Install Home-Screen Shortcut Banner (dismissible) */}
      {pwaInstall?.shouldShowBanner && (
        <InstallShortcutBanner
          canPromptInstall={pwaInstall.canPromptInstall}
          platform={pwaInstall.platform}
          onPromptInstall={pwaInstall.promptInstall}
          onDismiss={pwaInstall.dismissBanner}
        />
      )}

      {/* Summary Bento Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
          <div className="flex items-center gap-1.5 text-peach-600 dark:text-peach-300 mb-2">
            <span className="w-7 h-7 rounded-xl bg-peach-50 dark:bg-[#352623] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">마지막 수유</span>
          </div>
          <p className="text-lg font-bold text-ink-900 dark:text-[#F5ECE7] leading-tight">
            {lastFeeding ? formatElapsedSince(lastFeeding.startedAt, now) : '기록 없음'}
          </p>
          <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1 truncate">
            {lastFeeding
              ? `${formatTimeKorean(lastFeeding.startedAt)} · ${getFeedingLabel(lastFeeding)}`
              : '수유를 기록해보세요'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
          <div className="flex items-center gap-1.5 text-sky-600 dark:text-sky-300 mb-2">
            <span className="w-7 h-7 rounded-xl bg-sky-50 dark:bg-[#1E2E3D] flex items-center justify-center">
              <Timer className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">평균 수유 간격</span>
          </div>
          <p className="text-lg font-bold text-ink-900 dark:text-[#F5ECE7] leading-tight">
            {averageIntervalMinutes !== null
              ? formatDurationKorean(averageIntervalMinutes)
              : '-'}
          </p>
          <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1">
            {averageIntervalMinutes !== null
              ? '최근 수유 간격 평균'
              : '2회 이상 기록 시 계산'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
          <div className="flex items-center gap-1.5 text-lavender-600 dark:text-lavender-400 mb-2">
            <span className="w-7 h-7 rounded-xl bg-lavender-50 dark:bg-[#2A243A] flex items-center justify-center">
              <Milk className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">오늘 총 수유</span>
          </div>
          <p className="text-lg font-bold text-ink-900 dark:text-[#F5ECE7] leading-tight">
            {todayFeedings.length}회
            {todayFormulaMl > 0 && (
              <span className="text-sm font-semibold text-lavender-600 dark:text-lavender-400 ml-1.5">
                {todayFormulaMl}ml
              </span>
            )}
          </p>
          <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1">
            {todayBreastMin > 0
              ? `모유 총 ${formatDurationKorean(todayBreastMin)}`
              : todayFormulaMl > 0
              ? '분유 수유 합계'
              : '오늘 아직 수유 없음'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
          <div className="flex items-center gap-1.5 text-sage-600 dark:text-sage-400 mb-2">
            <span className="w-7 h-7 rounded-xl bg-sage-50 dark:bg-[#1C2C25] flex items-center justify-center">
              <Smile className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">오늘 응가</span>
          </div>
          <p className="text-lg font-bold text-ink-900 dark:text-[#F5ECE7] leading-tight">
            {todayDiapers.length}회
          </p>
          <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1 truncate">
            {lastDiaper
              ? `최근 ${formatTimeKorean(lastDiaper.recordedAt)}`
              : '오늘 배변 기록 없음'}
          </p>
        </div>
      </div>

      {/* Recent Activities Preview */}
      <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[15px] font-bold text-ink-900 dark:text-[#F5ECE7]">최근 기록</h3>
          <button
            type="button"
            onClick={onGoRecord}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-peach-600 dark:text-peach-300 hover:text-peach-500"
          >
            <span>전체 보기</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {recentActivities.length === 0 ? (
          <div className="rounded-2xl bg-cream dark:bg-[#1C1817] border border-dashed border-peach-100 dark:border-[#3D3330] py-5 text-center">
            <p className="text-xs text-ink-400 dark:text-[#8E7F79]">
              아직 기록이 없어요. 아래 마이크 버튼이나 기록 탭에서 시작해 보세요!
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentActivities.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 border border-peach-100/60 dark:border-[#3A312E]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      item.kind === 'feeding' ? 'bg-peach-400' : 'bg-sage-400'
                    }`}
                  />
                  <span className="text-sm font-semibold text-ink-900 dark:text-[#F5ECE7] truncate">
                    {item.title}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-ink-400 dark:text-[#8E7F79] shrink-0">
                  {formatTimeKorean(item.timestamp)} · {item.author}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Developmental Milestones */}
      <MilestoneSection
        activeBaby={activeBaby}
        milestones={milestones}
        onAddMilestone={onAddMilestone}
        onEditMilestone={onEditMilestone}
        onDeleteMilestone={onDeleteMilestone}
      />
    </div>
  );
}
