import React, { useMemo, useState } from 'react';
import { ShieldCheck, Stethoscope, CheckCircle2, Circle, AlertTriangle } from 'lucide-react';
import {
  VACCINATIONS_DATA,
  CHECKUPS_DATA,
  computeScheduleItemStatus,
} from '../../data/koreanHealthSchedule.js';
import { formatDateDot, toLocalDateString } from '../../utils/dateUtils.js';

export default function HealthTab({
  activeBaby,
  vaccinationRecords = [],
  onToggleVaccination,
}) {
  const [subTab, setSubTab] = useState('vaccine'); // 'vaccine' | 'checkup'
  const [filter, setFilter] = useState('pending'); // 'pending' | 'done' | 'all'

  const recordMap = useMemo(() => {
    const map = new Map();
    for (const r of vaccinationRecords) {
      if (r.babyId === activeBaby?.id && r.scheduleId) {
        map.set(r.scheduleId, r);
      }
    }
    return map;
  }, [vaccinationRecords, activeBaby?.id]);

  const items = useMemo(() => {
    const base = subTab === 'vaccine' ? VACCINATIONS_DATA : CHECKUPS_DATA;
    const now = new Date();
    return base.map((item) =>
      computeScheduleItemStatus(item, activeBaby?.birthDate, recordMap.get(item.id), now)
    );
  }, [subTab, activeBaby?.birthDate, recordMap]);

  const stats = useMemo(() => {
    const completed = items.filter((i) => i.completed).length;
    const urgent = items.filter((i) => !i.completed && (i.status === 'overdue' || i.status === 'upcoming' || i.status === 'due_now')).length;
    return { total: items.length, completed, urgent };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === 'pending') return items.filter((i) => !i.completed);
    if (filter === 'done') return items.filter((i) => i.completed);
    return items;
  }, [items, filter]);

  const badgeClass = (status) => {
    if (status === 'completed') return 'bg-sage-50 dark:bg-[#1C2C25] text-sage-600 dark:text-sage-400';
    if (status === 'overdue') return 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300';
    if (status === 'upcoming' || status === 'due_now') return 'bg-peach-50 dark:bg-[#3A2724] text-peach-600 dark:text-peach-300';
    return 'bg-cream dark:bg-[#2E2725] text-ink-400 dark:text-[#9D8E87]';
  };

  return (
    <div className="space-y-4">
      {/* Summary Header Card */}
      <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-ink-900 dark:text-[#F5ECE7]">
              {activeBaby?.name} 접종·검진표
            </h2>
            <p className="text-[11px] text-ink-400 dark:text-[#9D8E87]">
              {formatDateDot(activeBaby?.birthDate)} 출생 기준 자동 계산
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-sage-50 dark:bg-[#1C2C25] text-sage-600 dark:text-sage-400 text-xs font-bold">
            {stats.completed} / {stats.total} 완료
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 w-full rounded-full bg-cream dark:bg-[#1C1817] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sage-400 to-sage-600 transition-all duration-300"
            style={{ width: `${stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}%` }}
          />
        </div>

        {stats.urgent > 0 && (
          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-peach-600 dark:text-peach-300 bg-peach-50 dark:bg-[#332421] px-3 py-2 rounded-xl">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>권장 시기가 다가오거나 지난 항목이 {stats.urgent}건 있어요.</span>
          </div>
        )}

        {/* Sub Tabs */}
        <div className="grid grid-cols-2 gap-1.5 bg-cream dark:bg-[#1C1817] p-1.5 rounded-2xl mt-4 border border-peach-100/70 dark:border-[#3A312E]">
          <button
            type="button"
            onClick={() => setSubTab('vaccine')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              subTab === 'vaccine'
                ? 'bg-white dark:bg-[#2E2725] text-sage-600 dark:text-sage-300 shadow-sm'
                : 'text-ink-400 dark:text-[#8E7F79]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>국가필수 예방접종</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('checkup')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              subTab === 'checkup'
                ? 'bg-white dark:bg-[#2E2725] text-sky-600 dark:text-sky-300 shadow-sm'
                : 'text-ink-400 dark:text-[#8E7F79]'
            }`}
          >
            <Stethoscope className="w-4 h-4" />
            <span>영유아 검진 (1~8차)</span>
          </button>
        </div>

        {/* Status Filter */}
        <div className="flex gap-1.5 mt-3">
          {[
            { id: 'pending', label: '남은 항목' },
            { id: 'done', label: '완료' },
            { id: 'all', label: '전체' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                filter === opt.id
                  ? 'bg-peach-500 text-white'
                  : 'bg-cream dark:bg-[#1C1817] text-ink-600 dark:text-[#B5A59E]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Checklist */}
      <section className="space-y-2">
        {visibleItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() =>
              onToggleVaccination({
                babyId: activeBaby?.id,
                scheduleId: item.id,
                completed: !item.completed,
                completedDate: !item.completed ? toLocalDateString() : '',
                memo: item.memo || '',
              })
            }
            className={`w-full text-left bg-white dark:bg-[#241F1D] rounded-2xl p-3.5 border shadow-sm flex items-start gap-3 transition active:scale-[0.99] ${
              item.completed
                ? 'border-sage-200 dark:border-[#2F4A3E] opacity-85'
                : item.status === 'overdue'
                ? 'border-rose-200 dark:border-rose-900/60'
                : 'border-peach-100/80 dark:border-[#3A312E]'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {item.completed ? (
                <CheckCircle2 className="w-5 h-5 text-sage-500" />
              ) : (
                <Circle className="w-5 h-5 text-ink-400/50 dark:text-[#6E605B]" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-sm font-bold truncate ${
                    item.completed
                      ? 'text-ink-400 dark:text-[#8E7F79] line-through'
                      : 'text-ink-900 dark:text-[#F5ECE7]'
                  }`}
                >
                  {item.name}
                </p>
                <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeClass(item.status)}`}>
                  {item.dDayLabel}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] text-ink-400 dark:text-[#9D8E87]">
                <span>{item.timingLabel}</span>
                {item.dueDate && <span>· 마감 {formatDateDot(item.dueDate)}</span>}
                {item.completed && item.completedDate && (
                  <span className="text-sage-600 dark:text-sage-400 font-semibold">
                    · 완료일 {formatDateDot(item.completedDate)}
                  </span>
                )}
              </div>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}
