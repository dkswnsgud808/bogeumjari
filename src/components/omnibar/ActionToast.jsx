import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';

export default function ActionToast({ toast, onEdit, onUndo, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!toast) return undefined;
    setPaused(false);
    return undefined;
  }, [toast?.id]);

  useEffect(() => {
    if (!toast || paused) return undefined;
    const duration = toast.durationMs || 3000;
    timerRef.current = window.setTimeout(() => {
      onDismiss();
    }, duration);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [toast?.id, toast?.durationMs, paused, onDismiss]);

  if (!toast) return null;

  const isInfo = toast.kind === 'info' || toast.kind === 'warning';

  return (
    <div className="fixed bottom-[152px] left-1/2 -translate-x-1/2 z-[55] w-full max-w-md px-4 pointer-events-none">
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="pointer-events-auto bg-ink-900 text-white rounded-2xl shadow-2xl overflow-hidden animate-slide-up"
      >
        <div className="px-4 py-3 flex items-start gap-2.5">
          {isInfo ? (
            <Info className="w-5 h-5 text-butter-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-sage-400 shrink-0 mt-0.5" />
          )}

          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-peach-100">
              {toast.title || '이렇게 기록했어요'}
            </p>
            <p className="text-sm font-bold leading-snug mt-0.5 break-words">
              {toast.summary}
            </p>
            {toast.rawText && (
              <p className="text-[10px] text-white/60 mt-0.5 truncate">
                &ldquo;{toast.rawText}&rdquo;
              </p>
            )}
          </div>

          {!toast.canEdit && !toast.canUndo && (
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-lg text-white/60 hover:text-white"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {(toast.canEdit || toast.canUndo) && (
          <div className="px-3 pb-2.5 flex items-center justify-end gap-2">
            {toast.canEdit && (
              <button
                type="button"
                onClick={() => onEdit(toast)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white transition"
              >
                수정
              </button>
            )}
            {toast.canUndo && (
              <button
                type="button"
                onClick={() => onUndo(toast)}
                className="px-3 py-1.5 rounded-xl bg-peach-500 hover:bg-peach-400 text-xs font-bold text-white transition"
              >
                취소
              </button>
            )}
          </div>
        )}

        {/* 3초 카운트다운 진행 바 */}
        <div className="h-1 bg-white/10 w-full">
          <div
            key={toast.id}
            className={`h-full bg-peach-400 animate-toast-shrink ${paused ? 'paused' : ''}`}
            style={{ animationDuration: `${toast.durationMs || 3000}ms` }}
          />
        </div>
      </div>
    </div>
  );
}
