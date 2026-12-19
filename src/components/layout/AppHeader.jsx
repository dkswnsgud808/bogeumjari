import React, { useState, useRef, useEffect } from 'react';
import { Settings, ChevronDown, Check, Plus, Sun, Moon, Cloud } from 'lucide-react';

export default function AppHeader({
  babies,
  activeBaby,
  members,
  activeAuthor,
  isDark,
  isFirebaseMode,
  onToggleTheme,
  onSelectBaby,
  onSelectAuthor,
  onOpenSettings,
}) {
  const [babyMenuOpen, setBabyMenuOpen] = useState(false);
  const [authorMenuOpen, setAuthorMenuOpen] = useState(false);
  const headerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setBabyMenuOpen(false);
        setAuthorMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const initial = activeBaby?.name ? activeBaby.name.slice(0, 1) : '아';

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 bg-cream/90 dark:bg-[#1C1817]/90 backdrop-blur-md border-b border-peach-100/70 dark:border-[#332B28] px-3.5 py-3 flex items-center justify-between gap-2 transition-colors"
    >
      {/* Left: Active Baby Switcher */}
      <div className="relative min-w-0">
        <button
          type="button"
          onClick={() => {
            if (babies.length > 1) {
              setBabyMenuOpen((prev) => !prev);
              setAuthorMenuOpen(false);
            } else {
              onOpenSettings('babies');
            }
          }}
          className="flex items-center gap-2 pr-1.5 py-1 rounded-2xl hover:bg-peach-50/70 dark:hover:bg-[#2A2220] active:scale-[0.98] transition"
        >
          <span
            className="w-9 h-9 rounded-2xl flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0"
            style={{ backgroundColor: activeBaby?.themeColor || '#F48C72' }}
          >
            {initial}
          </span>
          <div className="text-left min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-[14px] font-bold text-ink-900 dark:text-[#F5ECE7] leading-tight truncate">
                {activeBaby?.name || '아기'}
              </span>
              {babies.length > 1 && <ChevronDown className="w-3.5 h-3.5 text-ink-400 shrink-0" />}
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-[10px] font-medium text-ink-400 dark:text-[#9D8E87] leading-tight">
                보금자리
              </span>
              {isFirebaseMode && (
                <Cloud className="w-2.5 h-2.5 text-sage-500" title="실시간 동기화 중" />
              )}
            </div>
          </div>
        </button>

        {babyMenuOpen && (
          <div className="absolute left-0 mt-2 w-48 bg-white dark:bg-[#241F1D] rounded-2xl shadow-xl border border-peach-100 dark:border-[#3D3330] py-1.5 z-50 animate-slide-up">
            {babies.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  onSelectBaby(b.id);
                  setBabyMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-peach-50/70 dark:hover:bg-[#322523] transition"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-6 h-6 rounded-xl text-white text-xs font-bold flex items-center justify-center"
                    style={{ backgroundColor: b.themeColor || '#F48C72' }}
                  >
                    {b.name.slice(0, 1)}
                  </span>
                  <span className="text-sm font-medium text-ink-900 dark:text-[#F5ECE7]">{b.name}</span>
                </div>
                {b.id === activeBaby?.id && <Check className="w-4 h-4 text-peach-500" />}
              </button>
            ))}
            <div className="border-t border-peach-100/70 dark:border-[#3D3330] my-1" />
            <button
              type="button"
              onClick={() => {
                setBabyMenuOpen(false);
                onOpenSettings('babies');
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-peach-600 dark:text-peach-300 hover:bg-peach-50/60 dark:hover:bg-[#322523]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>아기 추가 / 정보 수정</span>
            </button>
          </div>
        )}
      </div>

      {/* Right: Author Pill + Theme Toggle + Settings */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setAuthorMenuOpen((prev) => !prev);
              setBabyMenuOpen(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] shadow-sm text-[11px] font-semibold text-ink-900 dark:text-[#F5ECE7] hover:bg-peach-50/50 active:scale-[0.97] transition"
            aria-label="현재 기록자 변경"
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeAuthor?.color || '#F48C72' }}
            />
            <span className="max-w-[58px] truncate">{activeAuthor?.name || '가족'}</span>
            <ChevronDown className="w-3 h-3 text-ink-400" />
          </button>

          {authorMenuOpen && (
            <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-[#241F1D] rounded-2xl shadow-xl border border-peach-100 dark:border-[#3D3330] py-1.5 z-50 animate-slide-up">
              <div className="px-3 py-1 text-[10px] font-semibold text-ink-400 dark:text-[#8E7F79]">
                현재 기록자 선택
              </div>
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectAuthor(m.id);
                    setAuthorMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between hover:bg-peach-50/70 dark:hover:bg-[#322523] transition"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: m.color }}
                    />
                    <span className="text-xs font-medium text-ink-900 dark:text-[#F5ECE7]">{m.name}</span>
                  </div>
                  {m.id === activeAuthor?.id && <Check className="w-3.5 h-3.5 text-peach-500" />}
                </button>
              ))}
              <div className="border-t border-peach-100/70 dark:border-[#3D3330] my-1" />
              <button
                type="button"
                onClick={() => {
                  setAuthorMenuOpen(false);
                  onOpenSettings('members');
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-peach-600 dark:text-peach-300"
              >
                가족 구성원 편집
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-8 h-8 rounded-2xl bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] shadow-sm flex items-center justify-center text-ink-600 dark:text-[#E8DDD8] active:scale-[0.95] transition"
          aria-label={isDark ? '라이트 모드로 전환' : '다크 모드로 전환'}
          title={isDark ? '라이트 모드로 전환' : '다크 모드로 전환'}
        >
          {isDark ? <Sun className="w-4 h-4 text-butter-400" /> : <Moon className="w-4 h-4 text-lavender-600" />}
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings('general')}
          className="w-8 h-8 rounded-2xl bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] shadow-sm flex items-center justify-center text-ink-600 dark:text-[#E8DDD8] hover:text-peach-600 active:scale-[0.95] transition"
          aria-label="설정 열기"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
