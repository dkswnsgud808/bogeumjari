import React, { useState } from 'react';
import { Smartphone, Download, X, MoreVertical, Share } from 'lucide-react';

export function InstallGuideModal({ open, platform, onClose }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#241F1D] rounded-t-[32px] p-5 pb-8 shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <img
              src="./icon-192.png"
              alt="보금자리 아이콘"
              className="w-8 h-8 rounded-xl shadow-sm"
            />
            <h3 className="text-base font-bold text-ink-900 dark:text-[#F5ECE7]">
              홈 화면에 바로가기 추가
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-ink-400 hover:bg-cream dark:hover:bg-[#322A27]"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Android Chrome */}
          <div
            className={`rounded-2xl p-4 border ${
              platform === 'android'
                ? 'bg-peach-50/70 dark:bg-[#352623] border-peach-300 dark:border-peach-500/60'
                : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330]'
            }`}
          >
            <p className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7] mb-2">
              안드로이드 · Chrome 브라우저
            </p>
            <ol className="text-xs text-ink-600 dark:text-[#C9BBB4] space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                크롬 우측 상단{' '}
                <span className="inline-flex items-center align-middle px-1.5 py-0.5 rounded bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#4A3F3B]">
                  <MoreVertical className="w-3 h-3" />
                </span>{' '}
                메뉴 버튼을 눌러주세요.
              </li>
              <li>
                <strong className="font-bold text-ink-900 dark:text-[#F5ECE7]">
                  &lsquo;앱 설치&rsquo;
                </strong>{' '}
                또는{' '}
                <strong className="font-bold text-ink-900 dark:text-[#F5ECE7]">
                  &lsquo;홈 화면에 추가&rsquo;
                </strong>
                를 선택하면 바로가기가 생성돼요!
              </li>
            </ol>
          </div>

          {/* iOS Safari / Chrome */}
          <div
            className={`rounded-2xl p-4 border ${
              platform === 'ios'
                ? 'bg-sky-50/80 dark:bg-[#1E2E3D] border-sky-300 dark:border-sky-500/60'
                : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330]'
            }`}
          >
            <p className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7] mb-2">
              아이폰 · Safari 또는 Chrome
            </p>
            <ol className="text-xs text-ink-600 dark:text-[#C9BBB4] space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                브라우저의{' '}
                <span className="inline-flex items-center align-middle px-1.5 py-0.5 rounded bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#4A3F3B]">
                  <Share className="w-3 h-3" />
                </span>{' '}
                공유 버튼을 눌러주세요.
              </li>
              <li>
                목록에서{' '}
                <strong className="font-bold text-ink-900 dark:text-[#F5ECE7]">
                  &lsquo;홈 화면에 추가&rsquo;
                </strong>
                를 누르면 앱처럼 열 수 있어요!
              </li>
            </ol>
            <p className="mt-2 text-[11px] text-sky-700 dark:text-sky-300 leading-relaxed">
              * 아이폰 홈 화면 앱에서는 애플 정책상 <strong>키보드 우측 하단 🎙️ 받아쓰기 자동기록 모드</strong>가 기본 활성화되어 권한 팝업 없이 연속 음성 기록이 가능합니다.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-3 rounded-2xl bg-peach-500 text-white text-sm font-bold"
        >
          확인했어요
        </button>
      </div>
    </div>
  );
}

export default function InstallShortcutBanner({
  canPromptInstall,
  platform,
  onPromptInstall,
  onDismiss,
  compact = false,
}) {
  const [guideOpen, setGuideOpen] = useState(false);

  const handleAction = async () => {
    if (canPromptInstall) {
      const res = await onPromptInstall();
      if (res?.outcome === 'unavailable') {
        setGuideOpen(true);
      }
    } else {
      setGuideOpen(true);
    }
  };

  return (
    <>
      <div
        className={`bg-white dark:bg-[#241F1D] rounded-2xl border border-peach-200/80 dark:border-[#4A3833] shadow-sm flex items-center justify-between gap-2.5 ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-2xl bg-peach-50 dark:bg-[#352623] text-peach-600 dark:text-peach-300 flex items-center justify-center shrink-0">
            <Smartphone className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0 text-left">
            <p className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7] truncate">
              핸드폰 홈 화면에 바로가기
            </p>
            <p className="text-[10px] text-ink-400 dark:text-[#9D8E87] truncate">
              {canPromptInstall ? '터치 한 번으로 앱처럼 설치해요' : '앱처럼 전체 화면으로 열어보세요'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-peach-500 hover:bg-peach-600 text-white text-[11px] font-bold shadow-sm active:scale-95 transition"
          >
            <Download className="w-3 h-3" />
            <span>{canPromptInstall ? '추가' : '방법'}</span>
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="p-1.5 rounded-xl text-ink-400 hover:bg-cream dark:hover:bg-[#322A27]"
              aria-label="배너 닫기"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <InstallGuideModal
        open={guideOpen}
        platform={platform}
        onClose={() => setGuideOpen(false)}
      />
    </>
  );
}
