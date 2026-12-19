import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../utils/dateUtils.js';

const POOP_CONDITIONS = ['보통', '황금변', '묽음', '단단함', '녹변'];
const POOP_AMOUNTS = [
  { value: '적음', label: '양 적음' },
  { value: '보통', label: '보통' },
  { value: '많음', label: '양 많음' },
];

export default function QuickEditModal({ target, members, onSave, onClose }) {
  const [form, setForm] = useState({});

  useEffect(() => {
    if (!target) return;
    const { intent, record } = target;
    if (intent === 'feeding') {
      setForm({
        type: record.type || 'formula',
        amountMl: record.amountMl ?? 120,
        durationMinutes: record.durationMinutes ?? 10,
        startedAt: toLocalDateTimeInput(record.startedAt),
        memo: record.memo || '',
      });
    } else if (intent === 'diaper') {
      setForm({
        condition: record.condition || '보통',
        amount: record.amount || '보통',
        recordedAt: toLocalDateTimeInput(record.recordedAt),
        memo: record.memo || '',
      });
    } else if (intent === 'milestone') {
      setForm({
        title: record.title || '',
        date: record.date || '',
        memo: record.memo || '',
      });
    } else if (intent === 'calendar') {
      setForm({
        title: record.title || '',
        date: record.date || '',
        endDate: record.endDate || '',
        time: record.time || '',
        memberIds: Array.isArray(record.memberIds) ? record.memberIds : [],
        memo: record.memo || '',
      });
    }
  }, [target]);

  if (!target) return null;

  const { intent, record } = target;

  const titleMap = {
    feeding: '수유 기록 수정',
    diaper: '배변 기록 수정',
    milestone: '마일스톤 수정',
    calendar: '가족 일정 수정',
  };

  const toggleMember = (memberId) => {
    setForm((prev) => {
      const exists = prev.memberIds.includes(memberId);
      return {
        ...prev,
        memberIds: exists
          ? prev.memberIds.filter((id) => id !== memberId)
          : [...prev.memberIds, memberId],
      };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (intent === 'feeding') {
      onSave(intent, record.id, {
        type: form.type,
        amountMl: form.type === 'formula' ? Number(form.amountMl) || 0 : null,
        durationMinutes: Number(form.durationMinutes) || 0,
        startedAt: fromLocalDateTimeInput(form.startedAt),
        memo: form.memo,
      });
    } else if (intent === 'diaper') {
      onSave(intent, record.id, {
        condition: form.condition,
        amount: form.amount || '보통',
        recordedAt: fromLocalDateTimeInput(form.recordedAt),
        memo: form.memo,
      });
    } else if (intent === 'milestone') {
      if (!form.title?.trim()) return;
      onSave(intent, record.id, {
        title: form.title.trim(),
        date: form.date,
        memo: form.memo,
      });
    } else if (intent === 'calendar') {
      if (!form.title?.trim()) return;
      onSave(intent, record.id, {
        title: form.title.trim(),
        date: form.date,
        endDate: form.endDate && form.endDate > form.date ? form.endDate : '',
        time: form.time || '',
        memberIds: form.memberIds || [],
        memo: form.memo,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-[2px] flex items-end justify-center">
      <div className="w-full max-w-md bg-white dark:bg-[#241F1D] rounded-t-[32px] p-5 pb-8 shadow-2xl animate-sheet-up max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-ink-900 dark:text-[#F5ECE7]">{titleMap[intent]}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-ink-400 hover:bg-cream dark:hover:bg-[#322A27]"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {intent === 'feeding' && (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'breast_left', label: '왼쪽 모유' },
                  { id: 'breast_right', label: '오른쪽 모유' },
                  { id: 'formula', label: '분유' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, type: opt.id }))}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                      form.type === opt.id
                        ? 'bg-peach-50 border-peach-400 text-peach-600'
                        : 'bg-cream border-peach-100 text-ink-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {form.type === 'formula' && (
                <div>
                  <label className="block text-xs font-semibold text-ink-600 mb-1">
                    분유량 (ml)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={form.amountMl ?? 0}
                    onChange={(e) => setForm((p) => ({ ...p, amountMl: e.target.value }))}
                    className="w-full rounded-xl border border-peach-100 bg-cream px-3.5 py-2.5 text-sm font-bold text-ink-900"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  소요 시간 (분)
                </label>
                <input
                  type="number"
                  min="0"
                  max="180"
                  value={form.durationMinutes ?? 0}
                  onChange={(e) => setForm((p) => ({ ...p, durationMinutes: e.target.value }))}
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  수유 시각
                </label>
                <input
                  type="datetime-local"
                  value={form.startedAt || ''}
                  onChange={(e) => setForm((p) => ({ ...p, startedAt: e.target.value }))}
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
            </>
          )}

          {intent === 'diaper' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  양 선택
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {POOP_AMOUNTS.map((opt) => {
                    const selected = (form.amount || '보통') === opt.value;
                    const activeStyle =
                      opt.value === '많음'
                        ? 'bg-peach-50 dark:bg-[#382623] border-peach-400 text-peach-600 dark:text-peach-300'
                        : opt.value === '적음'
                        ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300'
                        : 'bg-sage-50 dark:bg-[#1C2C25] border-sage-400 text-sage-600 dark:text-sage-400';
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, amount: opt.value }))}
                        className={`py-2 rounded-xl text-xs font-bold border transition ${
                          selected
                            ? activeStyle
                            : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  상태
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {POOP_CONDITIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, condition: c }))}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                        form.condition === c
                          ? 'bg-sage-50 dark:bg-[#1C2C25] border-sage-400 text-sage-600 dark:text-sage-400'
                          : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                  시간
                </label>
                <input
                  type="datetime-local"
                  value={form.recordedAt || ''}
                  onChange={(e) => setForm((p) => ({ ...p, recordedAt: e.target.value }))}
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
            </>
          )}

          {intent === 'milestone' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  제목
                </label>
                <input
                  type="text"
                  value={form.title || ''}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  required
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  날짜
                </label>
                <input
                  type="date"
                  value={form.date || ''}
                  onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                  required
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
            </>
          )}

          {intent === 'calendar' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  일정 제목
                </label>
                <input
                  type="text"
                  value={form.title || ''}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  required
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                    시작일
                  </label>
                  <input
                    type="date"
                    value={form.date || ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm((p) => ({
                        ...p,
                        date: v,
                        endDate: p.endDate && p.endDate < v ? '' : p.endDate,
                      }));
                    }}
                    required
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                    종료일 (선택)
                  </label>
                  <input
                    type="date"
                    value={form.endDate || ''}
                    min={form.date || undefined}
                    onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                  시간 (선택)
                </label>
                <input
                  type="time"
                  value={form.time || ''}
                  onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1.5">
                  가족 구성원 태그
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const selected = (form.memberIds || []).includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMember(m.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                          selected
                            ? 'bg-sky-50 border-sky-400 text-sky-600'
                            : 'bg-cream border-peach-100 text-ink-600'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: m.color }}
                        />
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-ink-600 mb-1">
              메모
            </label>
            <input
              type="text"
              value={form.memo || ''}
              onChange={(e) => setForm((p) => ({ ...p, memo: e.target.value }))}
              placeholder="메모 입력 (선택)"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-sm font-bold text-ink-600 dark:text-[#C9BBB4]"
            >
              닫기
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-2xl bg-peach-500 text-white text-sm font-bold shadow-sm hover:bg-peach-600"
            >
              수정 완료
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
