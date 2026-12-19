import React from 'react';
import { Home, ClipboardList, Calendar, ShieldCheck, Images } from 'lucide-react';

const TABS = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'record', label: '기록', icon: ClipboardList },
  { id: 'calendar', label: '캘린더', icon: Calendar },
  { id: 'health', label: '접종·검진', icon: ShieldCheck },
  { id: 'album', label: '앨범', icon: Images },
];

export default function BottomNav({ activeTab, onChangeTab }) {
  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 bg-white/95 dark:bg-[#1E1A18]/95 backdrop-blur-md border-t border-peach-100/90 dark:border-[#332B28] px-2 pt-2 pb-2 safe-pb shadow-[0_-4px_20px_rgba(244,140,114,0.08)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.4)] transition-colors">
      <div className="grid grid-cols-5 gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition active:scale-[0.96] ${
                isActive
                  ? 'bg-peach-50 dark:bg-[#352623] text-peach-600 dark:text-peach-300'
                  : 'text-ink-400 dark:text-[#8E7F79] hover:text-ink-600 dark:hover:text-[#D5C6BF]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.8} />
              <span className={`text-[11px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
