import React, { useState } from 'react';
import { Home, Sun, Moon, ShieldCheck, Users, Sparkles, AlertCircle } from 'lucide-react';
import InstallShortcutBanner from '../pwa/InstallShortcutBanner.jsx';

export default function LoginView({
  firebaseReady,
  pendingInviteCode,
  isDark,
  onToggleTheme,
  onGoogleLogin,
  onContinueLocal,
  pwaInstall,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      setError(
        err?.code === 'auth/popup-closed-by-user'
          ? '로그인 창이 닫혔어요. 다시 시도해 주세요.'
          : err?.message || 'Google 로그인 중 오류가 발생했어요.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#FAF3EC] dark:bg-[#141110] flex justify-center transition-colors">
      <div className="w-full max-w-md min-h-[100dvh] bg-cream dark:bg-[#1C1817] shadow-xl px-6 py-8 flex flex-col justify-between relative transition-colors">
        {/* Top-right Theme Toggle */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] text-xs font-bold text-ink-600 dark:text-[#E8DDD8] shadow-sm transition"
            aria-label="테마 전환"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-butter-400" /> : <Moon className="w-3.5 h-3.5 text-lavender-600" />}
            <span>{isDark ? '라이트' : '다크'}</span>
          </button>
        </div>

        {/* Center Hero */}
        <div className="my-auto py-6 text-center">
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 rounded-[28px] bg-gradient-to-br from-peach-300 to-peach-500 flex items-center justify-center shadow-lg shadow-peach-200/60 dark:shadow-black/40 mb-4">
              <Home className="w-10 h-10 text-white" strokeWidth={2.1} />
            </div>
            <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-peach-50 dark:bg-[#2E2220] text-peach-600 dark:text-peach-300 text-xs font-bold mb-2.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>우리 가족 육아 수첩</span>
            </div>
            <h1 className="text-3xl font-bold text-ink-900 dark:text-[#F5ECE7] tracking-tight">
              보금자리
            </h1>
            <p className="text-sm text-ink-600 dark:text-[#B5A59E] mt-2 leading-relaxed">
              수유·배변·마일스톤·일정·예방접종·추억 앨범을<br />
              엄마와 아빠가 실시간으로 함께 기록해요.
            </p>
          </div>

          {pendingInviteCode && (
            <div className="mt-5 rounded-2xl bg-sky-50 dark:bg-[#1E2B38] border border-sky-200 dark:border-[#32495E] px-4 py-3 text-left">
              <div className="flex items-center gap-2 text-sky-600 dark:text-sky-300 text-xs font-bold">
                <Users className="w-4 h-4 shrink-0" />
                <span>가족 초대 코드가 감지되었어요!</span>
              </div>
              <p className="text-xs text-ink-600 dark:text-[#B8C6D4] mt-1">
                Google 로그인 후 초대 코드{' '}
                <span className="font-mono font-bold text-sky-600 dark:text-sky-300">
                  {pendingInviteCode}
                </span>
                가 자동으로 입력됩니다.
              </p>
            </div>
          )}

          {/* Security Highlights */}
          <div className="mt-6 bg-white dark:bg-[#241F1D] rounded-3xl p-4 border border-peach-100/80 dark:border-[#3A312E] text-left space-y-2.5 shadow-sm">
            {[
              { icon: ShieldCheck, text: '6자리 초대 코드로 우리 가족끼리만 안전하게 공유' },
              { icon: Users, text: '다른 가족의 데이터와 완전히 분리되는 독립 공간' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.text} className="flex items-center gap-2.5 text-xs text-ink-600 dark:text-[#C9BBB4]">
                  <span className="w-7 h-7 rounded-xl bg-peach-50 dark:bg-[#322523] text-peach-600 dark:text-peach-300 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="space-y-3">
          {pwaInstall && !pwaInstall.isStandalone && (
            <InstallShortcutBanner
              canPromptInstall={pwaInstall.canPromptInstall}
              platform={pwaInstall.platform}
              onPromptInstall={pwaInstall.promptInstall}
              compact
            />
          )}

          {!firebaseReady && (
            <div className="rounded-2xl bg-butter-50 dark:bg-[#2E281C] border border-butter-400/50 px-3.5 py-2.5 flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 text-butter-600 dark:text-butter-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-ink-600 dark:text-[#D9CCAD] leading-relaxed">
                <strong className="font-bold">Firebase 환경변수(.env)</strong>가 아직 설정되지 않아
                Google 로그인 대신 로컬 체험 모드로 바로 사용할 수 있어요.
              </p>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl px-4 py-2.5">
              {error}
            </p>
          )}

          {firebaseReady ? (
            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className="w-full py-4 rounded-2xl bg-white dark:bg-[#2A2422] border border-peach-200 dark:border-[#4A3F3B] text-ink-900 dark:text-[#F5ECE7] font-bold text-sm shadow-md flex items-center justify-center gap-2.5 active:scale-[0.99] transition disabled:opacity-60"
            >
              <span className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#4285F4] via-[#34A853] to-[#FBBC05] text-white text-[11px] font-black flex items-center justify-center">
                G
              </span>
              <span>{loading ? '로그인 중...' : 'Google 계정으로 시작하기'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onContinueLocal}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-peach-400 to-peach-500 text-white font-bold text-sm shadow-lg shadow-peach-200/50 dark:shadow-black/40 active:scale-[0.99] transition"
            >
              로컬 체험 모드로 바로 시작하기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
