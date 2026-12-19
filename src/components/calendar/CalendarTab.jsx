import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  X,
  Calendar as CalendarIcon,
} from 'lucide-react';
import {
  addDaysToYmd,
  expandEventDateStrings,
  formatDateDot,
  getEventDurationDays,
  toLocalDateString,
} from '../../utils/dateUtils.js';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DURATION_PRESETS = [
  { label: '당일', days: 0 },
  { label: '1박 2일', days: 1 },
  { label: '2박 3일', days: 2 },
  { label: '3박 4일', days: 3 },
];

function formatShortPeriod(evt) {
  if (!evt?.date || !evt?.endDate || evt.endDate <= evt.date) return '';
  const [, sm, sd] = evt.date.split('-');
  const [, em, ed] = evt.endDate.split('-');
  return `${Number(sm)}.${Number(sd)} ~ ${Number(em)}.${Number(ed)} (${getEventDurationDays(evt)}일)`;
}

export default function CalendarTab({
  members,
  calendarEvents = [],
  onAddCalendarEvent,
  onEditCalendarEvent,
  onDeleteCalendarEvent,
}) {
  const todayStr = toLocalDateString();
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedMemberFilter, setSelectedMemberFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add form state
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [isMultiDay, setIsMultiDay] = useState(false);
  const [endDate, setEndDate] = useState('');
  const [time, setTime] = useState('');
  const [memo, setMemo] = useState('');
  const [memberIds, setMemberIds] = useState([]);

  const filteredEvents = useMemo(() => {
    if (selectedMemberFilter === 'all') return calendarEvents;
    return calendarEvents.filter(
      (evt) =>
        (evt.memberIds || []).includes(selectedMemberFilter) ||
        (evt.memberNames || []).includes(
          members.find((m) => m.id === selectedMemberFilter)?.name
        )
    );
  }, [calendarEvents, selectedMemberFilter, members]);

  const eventsByDate = useMemo(() => {
    const map = new Map();
    for (const evt of filteredEvents) {
      const spanDates = expandEventDateStrings(evt);
      for (const dateKey of spanDates) {
        if (!map.has(dateKey)) map.set(dateKey, []);
        map.get(dateKey).push(evt);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    }
    return map;
  }, [filteredEvents]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({
        day: d,
        dateStr: `${viewYear}-${mStr}-${dStr}`,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const toggleFormMember = (id) => {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const finalStart = startDate || selectedDate;
    const finalEnd = isMultiDay && endDate && endDate > finalStart ? endDate : '';
    onAddCalendarEvent({
      title: title.trim(),
      date: finalStart,
      endDate: finalEnd,
      time,
      memberIds,
      memo: memo.trim(),
      source: 'manual',
    });
    setTitle('');
    setIsMultiDay(false);
    setEndDate('');
    setTime('');
    setMemo('');
    setMemberIds([]);
    setShowAddForm(false);
  };

  const applyDurationPreset = (days) => {
    const base = startDate || selectedDate;
    if (days <= 0) {
      setIsMultiDay(false);
      setEndDate('');
    } else {
      setIsMultiDay(true);
      setEndDate(addDaysToYmd(base, days));
    }
  };

  const getMultiDaySpanClass = (dateStr, dayEvents) => {
    const multi = dayEvents.find((evt) => evt.endDate && evt.endDate > evt.date);
    if (!multi) return '';
    const isStart = dateStr === multi.date;
    const isEnd = dateStr === multi.endDate;
    if (isStart) return 'bg-sky-100/75 dark:bg-[#1D3042] rounded-l-2xl';
    if (isEnd) return 'bg-sky-100/75 dark:bg-[#1D3042] rounded-r-2xl';
    return 'bg-sky-100/75 dark:bg-[#1D3042]';
  };

  const getEventDotColors = (evt) => {
    const ids = evt.memberIds || [];
    const colors = ids
      .map((id) => members.find((m) => m.id === id)?.color)
      .filter(Boolean);
    return colors.length > 0 ? colors.slice(0, 3) : ['#6EB5FF'];
  };

  return (
    <div className="space-y-4">
      {/* Monthly Calendar Card */}
      <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-4 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
        {/* Month Nav */}
        <div className="flex items-center justify-between mb-3">
          <button
            type="button"
            onClick={goPrevMonth}
            className="w-9 h-9 rounded-xl bg-cream dark:bg-[#2E2725] flex items-center justify-center text-ink-600 dark:text-[#D9CBC4] hover:text-peach-600"
            aria-label="이전 달"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setViewYear(now.getFullYear());
              setViewMonth(now.getMonth());
              setSelectedDate(todayStr);
            }}
            className="text-base font-bold text-ink-900 dark:text-[#F5ECE7]"
          >
            {viewYear}년 {viewMonth + 1}월
          </button>
          <button
            type="button"
            onClick={goNextMonth}
            className="w-9 h-9 rounded-xl bg-cream dark:bg-[#2E2725] flex items-center justify-center text-ink-600 dark:text-[#D9CBC4] hover:text-peach-600"
            aria-label="다음 달"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Member Color Tag Filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-2.5 mb-2">
          <button
            type="button"
            onClick={() => setSelectedMemberFilter('all')}
            className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold border transition ${
              selectedMemberFilter === 'all'
                ? 'bg-ink-900 dark:bg-peach-500 text-white border-transparent'
                : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
            }`}
          >
            전체
          </button>
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMemberFilter(m.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                selectedMemberFilter === m.id
                  ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300'
                  : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
              {m.name}
            </button>
          ))}
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 text-center mb-1">
          {WEEKDAYS.map((w, idx) => (
            <div
              key={w}
              className={`text-[11px] font-bold py-1 ${
                idx === 0
                  ? 'text-rose-400'
                  : idx === 6
                  ? 'text-sky-400'
                  : 'text-ink-400 dark:text-[#8E7F79]'
              }`}
            >
              {w}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="h-11" />;
            const isToday = cell.dateStr === todayStr;
            const isSelected = cell.dateStr === selectedDate;
            const dayEvents = eventsByDate.get(cell.dateStr) || [];
            const dow = idx % 7;
            const spanClass = !isSelected ? getMultiDaySpanClass(cell.dateStr, dayEvents) : '';

            return (
              <div key={cell.dateStr} className={`py-0.5 ${spanClass}`}>
                <button
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`w-full h-10 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition ${
                    isSelected
                      ? 'bg-peach-500 text-white shadow-sm'
                      : isToday
                      ? 'bg-peach-50 dark:bg-[#382724] text-peach-600 dark:text-peach-300 font-bold'
                      : 'hover:bg-cream dark:hover:bg-[#2E2725]'
                  }`}
                >
                  <span
                    className={`text-xs leading-none ${
                      isSelected
                        ? 'font-bold text-white'
                        : isToday
                        ? 'font-bold'
                        : dow === 0
                        ? 'text-rose-500 dark:text-rose-400'
                        : dow === 6
                        ? 'text-sky-500 dark:text-sky-400'
                        : 'text-ink-900 dark:text-[#EAE0DB]'
                    }`}
                  >
                    {cell.day}
                  </span>
                  <div className="flex items-center gap-0.5 h-1.5">
                    {dayEvents.slice(0, 3).map((evt) => {
                      const dotColor = isSelected ? '#FFFFFF' : getEventDotColors(evt)[0];
                      return (
                        <span
                          key={evt.id}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: dotColor }}
                        />
                      );
                    })}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Day Events */}
      <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-sky-50 dark:bg-[#1E2E3D] text-sky-600 dark:text-sky-300 flex items-center justify-center">
              <CalendarIcon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                {formatDateDot(selectedDate)} 일정
              </h3>
              <p className="text-[10px] text-ink-400 dark:text-[#8E7F79]">
                예: &ldquo;12월 21일부터 23일까지 아빠 스키캠프&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => {
                const next = !prev;
                if (next) {
                  setStartDate(selectedDate);
                  setIsMultiDay(false);
                  setEndDate('');
                }
                return next;
              });
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky-50 dark:bg-[#1E2E3D] text-sky-600 dark:text-sky-300 text-xs font-bold"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddForm ? '닫기' : '일정 추가'}</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="mb-4 p-4 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] space-y-3 animate-slide-up"
          >
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="일정 제목 (예: 소아과 정기 검진)"
              required
              autoFocus
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
            />
            {/* Period toggle & quick duration presets */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isMultiDay}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsMultiDay(checked);
                    if (checked && (!endDate || endDate <= startDate)) {
                      setEndDate(addDaysToYmd(startDate || selectedDate, 1));
                    } else if (!checked) {
                      setEndDate('');
                    }
                  }}
                  className="w-4 h-4 rounded accent-sky-500"
                />
                <span className="text-xs font-bold text-ink-900 dark:text-[#F5ECE7]">
                  여러 날 진행되는 일정 (언제부터 ~ 언제까지)
                </span>
              </label>

              <div className="flex gap-1.5 flex-wrap">
                {DURATION_PRESETS.map((p) => {
                  const base = startDate || selectedDate;
                  const targetEnd = p.days > 0 ? addDaysToYmd(base, p.days) : '';
                  const active = p.days === 0 ? !isMultiDay : isMultiDay && endDate === targetEnd;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyDurationPreset(p.days)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                        active
                          ? 'bg-sky-500 text-white border-sky-500'
                          : 'bg-white dark:bg-[#241F1D] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`grid gap-2 ${isMultiDay ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div>
                <label className="block text-[10px] font-semibold text-ink-400 dark:text-[#8E7F79] mb-1">
                  {isMultiDay ? '시작일 (언제부터)' : '날짜'}
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const v = e.target.value;
                    setStartDate(v);
                    setSelectedDate(v);
                    if (isMultiDay && (!endDate || endDate < v)) {
                      setEndDate(addDaysToYmd(v, 1));
                    }
                  }}
                  required
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                />
              </div>
              {isMultiDay && (
                <div>
                  <label className="block text-[10px] font-semibold text-ink-400 dark:text-[#8E7F79] mb-1">
                    종료일 (언제까지)
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
                  />
                </div>
              )}
            </div>

            {isMultiDay && startDate && endDate && endDate > startDate && (
              <p className="text-[11px] font-bold text-sky-600 dark:text-sky-300 bg-sky-50 dark:bg-[#1E2E3D] px-3 py-1.5 rounded-xl text-center">
                {formatDateDot(startDate)} ~ {formatDateDot(endDate)} (총{' '}
                {getEventDurationDays({ date: startDate, endDate })}일간)
              </p>
            )}
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
            />
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => {
                const selected = memberIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleFormMember(m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition ${
                      selected
                        ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300'
                        : 'bg-white dark:bg-[#241F1D] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
                    {m.name}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="메모 (선택)"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-white dark:bg-[#241F1D] px-3.5 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-sky-500 text-white text-xs font-bold"
            >
              일정 저장
            </button>
          </form>
        )}

        {selectedDayEvents.length === 0 ? (
          <div className="rounded-2xl bg-cream dark:bg-[#1C1817] border border-dashed border-peach-100 dark:border-[#3D3330] py-6 text-center">
            <p className="text-xs text-ink-400 dark:text-[#8E7F79]">
              선택한 날짜에 등록된 일정이 없어요.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedDayEvents.map((evt) => {
              const taggedMembers = (evt.memberIds || [])
                .map((id) => members.find((m) => m.id === id))
                .filter(Boolean);
              return (
                <div
                  key={evt.id}
                  className="rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100/70 dark:border-[#3A312E] p-3.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {evt.endDate && evt.endDate > evt.date && (
                        <span className="text-[10px] font-bold text-peach-600 dark:text-peach-300 bg-peach-50 dark:bg-[#382623] px-2 py-0.5 rounded-full">
                          {formatShortPeriod(evt)}
                        </span>
                      )}
                      {evt.time && (
                        <span className="text-[10px] font-bold text-sky-600 dark:text-sky-300 bg-sky-50 dark:bg-[#1E2E3D] px-2 py-0.5 rounded-full">
                          {evt.time}
                        </span>
                      )}
                      {taggedMembers.map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#D5C6BF]"
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
                          {m.name}
                        </span>
                      ))}
                      {taggedMembers.length === 0 &&
                        (evt.memberNames || []).map((name) => (
                          <span
                            key={name}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#D5C6BF]"
                          >
                            {name}
                          </span>
                        ))}
                    </div>
                    <p className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7] mt-1">
                      {evt.title}
                    </p>
                    {evt.memo && (
                      <p className="text-xs text-ink-600 dark:text-[#B5A59E] mt-0.5">{evt.memo}</p>
                    )}
                    <p className="text-[10px] text-ink-400 dark:text-[#8E7F79] mt-1">
                      기록: {evt.author}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditCalendarEvent(evt)}
                      className="p-1.5 rounded-xl text-ink-400 hover:text-peach-600 hover:bg-peach-50 dark:hover:bg-[#322523]"
                      aria-label="일정 수정"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`"${evt.title}" 일정을 삭제할까요?`)) {
                          onDeleteCalendarEvent(evt.id);
                        }
                      }}
                      className="p-1.5 rounded-xl text-ink-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      aria-label="일정 삭제"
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
    </div>
  );
}
