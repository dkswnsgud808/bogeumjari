import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  X,
  Mic,
  MicOff,
  Square,
  Pause,
  Play,
  ArrowLeftRight,
} from 'lucide-react';
import { formatStopwatch, formatTimeKorean } from '../../utils/dateUtils.js';

export default function BreastTimerFullScreen({
  open,
  activeTimer,
  micStatus = 'paused', // 'starting' | 'listening' | 'hearing' | 'paused' | 'unsupported' | 'error'
  liveTranscript = '',
  micHint = '',
  onToggleMic,
  onPauseResume,
  onFinish,
  onSwitchSide,
  onCancel,
  onMinimize,
}) {
  const [tick, setTick] = useState(Date.now());
  const isRunning = Boolean(open && activeTimer && !activeTimer.pausedAt);

  useEffect(() => {
    if (!isRunning) return undefined;
    setTick(Date.now());
    const id = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isRunning]);

  // 수유 중 화면이 꺼지지 않도록 Screen Wake Lock 요청 (미지원/거부 시 조용히 무시)
  useEffect(() => {
    if (!isRunning) return undefined;
    let wakeLockSentinel = null;
    let disposed = false;

    const acquireWakeLock = async () => {
      if (disposed || typeof navigator === 'undefined' || !navigator.wakeLock?.request) return;
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
      } catch {
        // ignore unsupported or blocked wake lock
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquireWakeLock();
      }
    };

    acquireWakeLock();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockSentinel) {
        try {
          wakeLockSentinel.release();
        } catch {
          // ignore release errors
        }
      }
    };
  }, [isRunning]);

  if (!open || !activeTimer) return null;

  const elapsedMs =
    (activeTimer.accumulatedMs || 0) +
    (activeTimer.pausedAt
      ? 0
      : Math.max(0, tick - new Date(activeTimer.resumedAt || activeTimer.startedAt).getTime()));
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const isLeft = activeTimer.type === 'breast_left';
  const isMicActive =
    micStatus === 'starting' || micStatus === 'listening' || micStatus === 'hearing';

  const micTitle =
    micStatus === 'starting'
      ? '마이크 연결 중...'
      : micStatus === 'hearing'
      ? '음성 듣는 중...'
      : micStatus === 'listening'
      ? "듣고 있어요 · '모유수유 끝났어' 말하면 자동 저장"
      : micStatus === 'unsupported'
      ? '이 브라우저는 상시 음성을 지원하지 않아요'
      : '마이크 켜기 · 눌러서 음성으로 말하기';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between transition-colors ${
        isLeft
          ? 'bg-gradient-to-b from-peach-50 via-cream to-white dark:from-[#2D1F1C] dark:via-[#1E1816] dark:to-[#161211]'
          : 'bg-gradient-to-b from-sky-50 via-cream to-white dark:from-[#172430] dark:via-[#161C22] dark:to-[#131517]'
      }`}
    >
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between px-5 pt-5 pb-6 safe-pb">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full ${
                isRunning ? 'animate-pulse' : 'opacity-45'
              } ${isLeft ? 'bg-peach-500' : 'bg-sky-500'}`}
            />
            <span
              className={`text-sm font-extrabold px-3 py-1 rounded-full ${
                isLeft
                  ? 'bg-peach-100/90 dark:bg-[#432B26] text-peach-700 dark:text-peach-200'
                  : 'bg-sky-100/90 dark:bg-[#22394D] text-sky-700 dark:text-sky-200'
              }`}
            >
              {isLeft ? '왼쪽 모유' : '오른쪽 모유'} {isRunning ? '측정 중' : '일시정지'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMinimize}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl bg-white/80 dark:bg-[#2A2321]/80 border border-peach-100 dark:border-[#3F3532] text-xs font-bold text-ink-600 dark:text-[#D5C6BF] active:scale-95 transition"
              aria-label="타이머 최소화"
            >
              <ChevronDown className="w-4 h-4" />
              <span>최소화</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="w-9 h-9 rounded-2xl bg-white/80 dark:bg-[#2A2321]/80 border border-peach-100 dark:border-[#3F3532] text-ink-400 hover:text-rose-500 flex items-center justify-center active:scale-95 transition"
              aria-label="타이머 취소"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Center Big Stopwatch + Mic Status Bar */}
        <main className="flex-1 flex flex-col items-center justify-center py-6">
          <p className="text-xs font-semibold text-ink-400 dark:text-[#9D8E87] mb-2">
            {formatTimeKorean(activeTimer.startedAt)} 시작
          </p>

          <div
            className={`w-full rounded-[32px] py-10 px-4 text-center border shadow-sm ${
              isLeft
                ? 'bg-white/85 dark:bg-[#241C1A]/85 border-peach-200/80 dark:border-[#4D342E]'
                : 'bg-white/85 dark:bg-[#1B232B]/85 border-sky-200/80 dark:border-[#2F465C]'
            }`}
          >
            <p className="text-[72px] leading-none font-extrabold tracking-tight text-ink-900 dark:text-[#F8F0EB] tabular-nums select-none">
              {formatStopwatch(elapsedSeconds)}
            </p>
            <p className="text-xs font-medium text-ink-400 dark:text-[#9D8E87] mt-3">
              화면이 커져 있어 한 손으로도 쉽게 멈출 수 있어요
            </p>
          </div>

          {/* Continuous Hands-Free Mic Card */}
          <button
            type="button"
            onClick={onToggleMic}
            className={`w-full mt-5 rounded-2xl px-4 py-3.5 border text-left flex items-center gap-3 transition active:scale-[0.99] ${
              isMicActive
                ? isLeft
                  ? 'bg-peach-100/75 dark:bg-[#3A2622] border-peach-300 dark:border-[#5D3C34]'
                  : 'bg-sky-100/75 dark:bg-[#1E3142] border-sky-300 dark:border-[#375570]'
                : 'bg-white/85 dark:bg-[#26201E] border-peach-100 dark:border-[#3D3330]'
            }`}
            aria-label={isMicActive ? '상시 마이크 끄기' : '상시 마이크 켜기'}
          >
            <div className="relative shrink-0">
              {isMicActive && (
                <span
                  className={`absolute inset-0 rounded-full animate-ping opacity-30 ${
                    isLeft ? 'bg-peach-500' : 'bg-sky-500'
                  }`}
                />
              )}
              <span
                className={`relative w-11 h-11 rounded-full flex items-center justify-center ${
                  isMicActive
                    ? isLeft
                      ? 'bg-peach-500 text-white'
                      : 'bg-sky-500 text-white'
                    : 'bg-cream dark:bg-[#332B28] text-ink-400 dark:text-[#9D8E87]'
                }`}
              >
                {isMicActive ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold text-ink-900 dark:text-[#F5ECE7] leading-snug">
                {micTitle}
              </p>
              {liveTranscript ? (
                <p
                  className={`text-xs font-bold mt-0.5 truncate ${
                    isLeft
                      ? 'text-peach-600 dark:text-peach-300'
                      : 'text-sky-600 dark:text-sky-300'
                  }`}
                >
                  &ldquo;{liveTranscript}&rdquo;
                </p>
              ) : (
                <p className="text-[11px] text-ink-400 dark:text-[#9D8E87] mt-0.5 leading-snug">
                  {micHint ||
                    (isMicActive
                      ? '반대쪽 전환: "오른쪽으로 바꿔" / "왼쪽으로 바꿔"'
                      : '누른 뒤 "모유수유 끝났어" 또는 "오른쪽으로 바꿔"라고 말씀하세요')}
                </p>
              )}
            </div>
          </button>
        </main>

        {/* Bottom Giant Controls */}
        <footer className="space-y-3">
          <button
            type="button"
            onClick={onFinish}
            className={`w-full py-6 rounded-3xl text-white text-xl font-extrabold shadow-lg flex items-center justify-center gap-3 active:scale-[0.98] transition ${
              isLeft
                ? 'bg-gradient-to-r from-peach-500 to-peach-600 shadow-peach-500/30'
                : 'bg-gradient-to-r from-sky-500 to-sky-600 shadow-sky-500/30'
            }`}
          >
            <Square className="w-6 h-6 fill-white" />
            <span>수유 종료 · 기록 저장</span>
          </button>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onPauseResume}
              className="py-4 rounded-2xl bg-white dark:bg-[#2A2321] border border-peach-100 dark:border-[#3F3532] text-sm font-extrabold text-ink-900 dark:text-[#F5ECE7] flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
            >
              {isRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              <span>{isRunning ? '일시정지' : '계속 측정'}</span>
            </button>

            <button
              type="button"
              onClick={onSwitchSide}
              className={`py-4 rounded-2xl border text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition ${
                isLeft
                  ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-200 dark:border-[#34506A] text-sky-700 dark:text-sky-200'
                  : 'bg-peach-50 dark:bg-[#382623] border-peach-200 dark:border-[#5A3A33] text-peach-700 dark:text-peach-200'
              }`}
            >
              <ArrowLeftRight className="w-5 h-5" />
              <span>{isLeft ? '오른쪽으로 전환' : '왼쪽으로 전환'}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
