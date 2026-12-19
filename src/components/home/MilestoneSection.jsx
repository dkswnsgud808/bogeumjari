import React, { useState } from 'react';
import { Sparkles, Plus, Pencil, Trash2, X } from 'lucide-react';
import {
  calculateBabyAge,
  formatDateDot,
  parseLocalDate,
  toLocalDateString,
} from '../../utils/dateUtils.js';

const PRESETS = ['첫 미소', '목 가누기', '첫 뒤집기', '배밀이', '첫 이유식', '첫 걸음마'];

export default function MilestoneSection({
  activeBaby,
  milestones,
  onAddMilestone,
  onEditMilestone,
  onDeleteMilestone,
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(toLocalDateString());
  const [memo, setMemo] = useState('');

  const sorted = milestones
    .slice()
    .sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

  const openWithPreset = (presetTitle) => {
    setTitle(presetTitle);
    setDate(toLocalDateString());
    setMemo('');
    setFormOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddMilestone({
      title: title.trim(),
      date: date || toLocalDateString(),
      memo: memo.trim(),
      source: 'manual',
    });
    setTitle('');
    setMemo('');
    setDate(toLocalDateString());
    setFormOpen(false);
  };

  return (
    <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-xl bg-butter-50 dark:bg-[#332C1E] flex items-center justify-center text-butter-600 dark:text-butter-400">
            <Sparkles className="w-4 h-4" />
          </span>
          <h3 className="text-[15px] font-bold text-ink-900 dark:text-[#F5ECE7]">발달 마일스톤</h3>
        </div>
        <button
          type="button"
          onClick={() => {
            if (formOpen) {
              setFormOpen(false);
            } else {
              openWithPreset('');
            }
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-peach-50 dark:bg-[#352623] text-peach-600 dark:text-peach-300 text-xs font-bold hover:bg-peach-100/70 active:scale-[0.97] transition"
        >
          {formOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{formOpen ? '닫기' : '기록 추가'}</span>
        </button>
      </div>

      {/* Quick Preset Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => openWithPreset(preset)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] hover:bg-butter-50 hover:border-butter-400 hover:text-butter-600 transition"
          >
            + {preset}
          </button>
        ))}
      </div>

      {/* Inline Add Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-2 mb-4 p-4 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] space-y-3 animate-slide-up"
        >
          <div>
            <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
              기념일 제목
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 첫 뒤집기 성공!"
              required
              autoFocus
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
              날짜
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-peach-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
              메모 <span className="font-normal text-ink-400 dark:text-[#8E7F79]">(선택)</span>
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="그 순간의 느낌을 남겨보세요"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-peach-500 text-white text-sm font-bold shadow-sm hover:bg-peach-600 active:scale-[0.98] transition"
          >
            마일스톤 저장
          </button>
        </form>
      )}

      {/* Milestones List */}
      {sorted.length === 0 ? (
        <div className="mt-2 rounded-2xl bg-cream dark:bg-[#1C1817] border border-dashed border-peach-100 dark:border-[#3D3330] py-6 text-center">
          <p className="text-xs text-ink-400 dark:text-[#8E7F79] leading-relaxed">
            아기의 소중한 첫 순간을 기록해 보세요.<br />
            마이크로 &ldquo;오늘 첫 뒤집기 성공&rdquo;이라고 말해도 돼요!
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-2.5">
          {sorted.map((item) => {
            const eventDate = parseLocalDate(item.date);
            const ageAtEvent =
              eventDate && activeBaby?.birthDate
                ? calculateBabyAge(activeBaby.birthDate, eventDate)
                : null;
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100/70 dark:border-[#3A312E] p-3.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-butter-600 dark:text-butter-400 bg-butter-50 dark:bg-[#332C1E] px-2 py-0.5 rounded-full">
                      {formatDateDot(item.date)}
                    </span>
                    {ageAtEvent && !ageAtEvent.isFuture && (
                      <span className="text-[10px] font-semibold text-peach-600 dark:text-peach-300 bg-peach-50 dark:bg-[#352623] px-2 py-0.5 rounded-full">
                        생후 {ageAtEvent.label}
                      </span>
                    )}
                    <span className="text-[10px] text-ink-400 dark:text-[#8E7F79]">
                      · {item.author}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7] mt-1.5 break-words">
                    {item.title}
                  </p>
                  {item.memo && (
                    <p className="text-xs text-ink-600 dark:text-[#B5A59E] mt-0.5 break-words">
                      {item.memo}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditMilestone(item)}
                    className="p-1.5 rounded-xl text-ink-400 hover:text-peach-600 hover:bg-peach-50 transition"
                    aria-label="마일스톤 수정"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`"${item.title}" 기록을 삭제할까요?`)) {
                        onDeleteMilestone(item.id);
                      }
                    }}
                    className="p-1.5 rounded-xl text-ink-400 hover:text-rose-500 hover:bg-rose-50 transition"
                    aria-label="마일스톤 삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
