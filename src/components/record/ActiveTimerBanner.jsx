import React, { useEffect, useState } from 'react';
import { Pause, Play, Square, X } from 'lucide-react';
import { formatStopwatch } from '../../utils/dateUtils.js';

export default function ActiveTimerBanner({
  activeTimer,
  onExpand = null,
  onPauseResume,
  onFinish,
  onCancel,
}) {
  const [tick, setTick] = useState(Date.now());

  const isRunning = activeTimer && !activeTimer.pausedAt;

  useEffect(() => {
    if (!isRunning) return undefined;
    setTick(Date.now());
    const id = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isRunning]);

  if (!activeTimer) return null;

  const elapsedMs =
    (activeTimer.accumulatedMs || 0) +
    (activeTimer.pausedAt
      ? 0
      : Math.max(0, tick - new Date(activeTimer.resumedAt || activeTimer.startedAt).getTime()));
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const isLeft = activeTimer.type === 'breast_left';

  return (
    <div
      className={`mx-4 mt-3 px-3.5 py-2.5 rounded-2xl border shadow-sm flex items-center justify-between gap-2 animate-slide-up ${
        isLeft
          ? 'bg-peach-50 dark:bg-[#382623] border-peach-200 dark:border-[#5A3A33]'
          : 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-200 dark:border-[#34506A]'
      }`}
    >
      <button
        type="button"
        onClick={() => onExpand?.()}
        className="flex items-center gap-2 min-w-0 text-left flex-1"
        aria-label="타이머 크게 보기"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            isRunning ? 'animate-pulse' : 'opacity-50'
          } ${isLeft ? 'bg-peach-500' : 'bg-sky-500'}`}
        />
        <div className="min-w-0">
          <p
            className={`text-[10px] font-bold leading-none ${
              isLeft
                ? 'text-peach-600 dark:text-peach-300'
                : 'text-sky-600 dark:text-sky-300'
            }`}
          >
            {isLeft ? '왼쪽 모유' : '오른쪽 모유'} {isRunning ? '측정 중' : '일시정지'} · 크게 보기
          </p>
          <p className="text-base font-bold text-ink-900 dark:text-[#F5ECE7] tabular-nums leading-tight mt-0.5">
            {formatStopwatch(elapsedSeconds)}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onPauseResume}
          className="w-8 h-8 rounded-xl bg-white dark:bg-[#2E2725] border border-peach-100 dark:border-[#443935] text-ink-900 dark:text-[#F5ECE7] flex items-center justify-center"
          aria-label={isRunning ? '일시정지' : '계속 측정'}
        >
          {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={onFinish}
          className={`px-2.5 h-8 rounded-xl text-white text-xs font-bold flex items-center gap-1 ${
            isLeft ? 'bg-peach-500 hover:bg-peach-600' : 'bg-sky-500 hover:bg-sky-600'
          }`}
        >
          <Square className="w-3 h-3 fill-white" />
          <span>저장</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="w-7 h-8 rounded-xl text-ink-400 hover:text-rose-500 flex items-center justify-center"
          aria-label="타이머 취소"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
