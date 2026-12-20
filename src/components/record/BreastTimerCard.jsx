import React, { useEffect, useState } from 'react';
import { Play, Pause, Square, X, HeartHandshake, Maximize2 } from 'lucide-react';
import { formatStopwatch } from '../../utils/dateUtils.js';

export default function BreastTimerCard({
  activeBabyId,
  activeTimer,
  onSaveTimer,
  onStartTimer = null,
  onExpandTimer = null,
  onCancelTimer = null,
  onFinishTimer = null,
  onCompleteTimer,
}) {
  const [tick, setTick] = useState(Date.now());

  const isForCurrentBaby = activeTimer && activeTimer.babyId === activeBabyId;
  const isRunning = isForCurrentBaby && !activeTimer.pausedAt;

  useEffect(() => {
    if (!isRunning) return undefined;
    setTick(Date.now());
    const id = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const elapsedMs = isForCurrentBaby
    ? (activeTimer.accumulatedMs || 0) +
      (activeTimer.pausedAt
        ? 0
        : Math.max(0, tick - new Date(activeTimer.resumedAt || activeTimer.startedAt).getTime()))
    : 0;
  const elapsedSeconds = Math.floor(elapsedMs / 1000);

  const handleStart = (type) => {
    if (onStartTimer) {
      onStartTimer(type);
      setTick(Date.now());
      return;
    }
    const nowIso = new Date().toISOString();
    onSaveTimer({
      babyId: activeBabyId,
      type,
      startedAt: nowIso,
      resumedAt: nowIso,
      pausedAt: null,
      accumulatedMs: 0,
    });
    setTick(Date.now());
  };

  const handlePauseResume = () => {
    if (!isForCurrentBaby) return;
    if (isRunning) {
      onSaveTimer({
        ...activeTimer,
        accumulatedMs: elapsedMs,
        pausedAt: new Date().toISOString(),
      });
    } else {
      const nowIso = new Date().toISOString();
      onSaveTimer({
        ...activeTimer,
        resumedAt: nowIso,
        pausedAt: null,
      });
      setTick(Date.now());
    }
  };

  const handleFinish = () => {
    if (!isForCurrentBaby) return;
    if (onFinishTimer) {
      onFinishTimer();
      return;
    }
    const durationMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    onCompleteTimer({
      type: activeTimer.type,
      startedAt: activeTimer.startedAt,
      durationMinutes,
      source: 'timer',
      memo: '',
    });
    onSaveTimer(null);
  };

  const handleCancel = () => {
    if (onCancelTimer) {
      onCancelTimer();
      return;
    }
    onSaveTimer(null);
  };

  if (isForCurrentBaby) {
    const isLeft = activeTimer.type === 'breast_left';
    return (
      <div
        className={`rounded-3xl p-5 shadow-sm border ${
          isLeft
            ? 'bg-gradient-to-br from-peach-50 to-white dark:from-[#382623] dark:to-[#241F1D] border-peach-200 dark:border-[#5A3A33]'
            : 'bg-gradient-to-br from-sky-50 to-white dark:from-[#1E2E3D] dark:to-[#241F1D] border-sky-200 dark:border-[#34506A]'
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              isLeft ? 'bg-peach-100 text-peach-600' : 'bg-sky-100 text-sky-600'
            }`}
          >
            {isLeft ? '왼쪽 모유' : '오른쪽 모유'} {isRunning ? '측정 중' : '일시정지'}
          </span>
          <div className="flex items-center gap-1">
            {onExpandTimer && (
              <button
                type="button"
                onClick={onExpandTimer}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-[#2E2725] border border-peach-100 dark:border-[#443935] text-[11px] font-bold text-ink-600 dark:text-[#D5C6BF]"
                aria-label="타이머 크게 보기"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>크게 보기</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCancel}
              className="p-1.5 rounded-xl text-ink-400 hover:bg-white/80 hover:text-ink-600"
              aria-label="타이머 취소"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="text-center py-3">
          <p className="text-5xl font-bold tracking-wider text-ink-900 dark:text-[#F5ECE7] tabular-nums">
            {formatStopwatch(elapsedSeconds)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mt-2">
          <button
            type="button"
            onClick={handlePauseResume}
            className="py-3 rounded-2xl bg-white dark:bg-[#2E2725] border border-peach-100 dark:border-[#443935] text-sm font-bold text-ink-900 dark:text-[#F5ECE7] flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition"
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isRunning ? '일시정지' : '계속 측정'}</span>
          </button>
          <button
            type="button"
            onClick={handleFinish}
            className={`py-3 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition ${
              isLeft ? 'bg-peach-500 hover:bg-peach-600' : 'bg-sky-500 hover:bg-sky-600'
            }`}
          >
            <Square className="w-4 h-4 fill-white" />
            <span>기록 저장</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-7 h-7 rounded-xl bg-peach-50 dark:bg-[#352623] flex items-center justify-center text-peach-500">
          <HeartHandshake className="w-4 h-4" />
        </span>
        <div>
          <h3 className="text-[15px] font-bold text-ink-900 dark:text-[#F5ECE7] leading-tight">
            모유 수유 타이머
          </h3>
          <p className="text-[11px] text-ink-400 dark:text-[#8E7F79]">버튼을 눌러 바로 측정하세요</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleStart('breast_left')}
          className="py-4 px-3 rounded-2xl bg-peach-50 dark:bg-[#362623] border border-peach-100 dark:border-[#533832] hover:bg-peach-100/70 active:scale-[0.97] transition flex flex-col items-center gap-1"
        >
          <span className="w-9 h-9 rounded-2xl bg-peach-400 text-white flex items-center justify-center shadow-sm">
            <Play className="w-4 h-4 fill-white ml-0.5" />
          </span>
          <span className="text-sm font-bold text-peach-600 dark:text-peach-300 mt-1">왼쪽 모유</span>
          <span className="text-[10px] font-medium text-ink-400 dark:text-[#A3928B]">타이머 시작</span>
        </button>

        <button
          type="button"
          onClick={() => handleStart('breast_right')}
          className="py-4 px-3 rounded-2xl bg-sky-50 dark:bg-[#1E2E3D] border border-sky-100 dark:border-[#324D66] hover:bg-sky-100/70 active:scale-[0.97] transition flex flex-col items-center gap-1"
        >
          <span className="w-9 h-9 rounded-2xl bg-sky-400 text-white flex items-center justify-center shadow-sm">
            <Play className="w-4 h-4 fill-white ml-0.5" />
          </span>
          <span className="text-sm font-bold text-sky-600 dark:text-sky-300 mt-1">오른쪽 모유</span>
          <span className="text-[10px] font-medium text-ink-400 dark:text-[#98AABA]">타이머 시작</span>
        </button>
      </div>
    </div>
  );
}
