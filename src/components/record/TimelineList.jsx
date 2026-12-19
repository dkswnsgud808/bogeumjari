import React, { useMemo, useState } from 'react';
import {
  Milk,
  HeartHandshake,
  Smile,
  Pencil,
  Trash2,
  Clock,
} from 'lucide-react';
import {
  computeFeedingIntervals,
  formatDateHeaderKorean,
  formatDurationKorean,
  formatTimeKorean,
  getLocalDateFromIso,
} from '../../utils/dateUtils.js';

export default function TimelineList({
  feedings,
  diapers,
  onEditFeeding,
  onDeleteFeeding,
  onEditDiaper,
  onDeleteDiaper,
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'feeding' | 'diaper'

  const { intervalMinutesMap } = useMemo(
    () => computeFeedingIntervals(feedings),
    [feedings]
  );

  const groupedItems = useMemo(() => {
    const items = [];
    if (filter === 'all' || filter === 'feeding') {
      for (const f of feedings) {
        items.push({
          id: f.id,
          kind: 'feeding',
          timestamp: f.startedAt,
          dateKey: getLocalDateFromIso(f.startedAt),
          intervalMinutes: intervalMinutesMap[f.id],
          raw: f,
        });
      }
    }
    if (filter === 'all' || filter === 'diaper') {
      for (const d of diapers) {
        items.push({
          id: d.id,
          kind: 'diaper',
          timestamp: d.recordedAt,
          dateKey: getLocalDateFromIso(d.recordedAt),
          raw: d,
        });
      }
    }

    items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const groups = [];
    const map = new Map();
    for (const item of items) {
      const key = item.dateKey || 'unknown';
      if (!map.has(key)) {
        const group = { dateKey: key, items: [] };
        map.set(key, group);
        groups.push(group);
      }
      map.get(key).items.push(item);
    }
    return groups;
  }, [feedings, diapers, filter, intervalMinutesMap]);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-[15px] font-bold text-ink-900 dark:text-[#F5ECE7]">수유 &amp; 배변 타임라인</h3>
        <div className="inline-flex bg-white dark:bg-[#241F1D] p-1 rounded-full border border-peach-100 dark:border-[#3A312E] shadow-sm">
          {[
            { id: 'all', label: '전체' },
            { id: 'feeding', label: '수유' },
            { id: 'diaper', label: '배변' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                filter === opt.id
                  ? 'bg-peach-500 text-white shadow-sm'
                  : 'text-ink-400 dark:text-[#8E7F79] hover:text-ink-600'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {groupedItems.length === 0 ? (
        <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-8 text-center border border-dashed border-peach-100 dark:border-[#3D3330]">
          <Clock className="w-7 h-7 text-ink-400/70 mx-auto mb-2" />
          <p className="text-xs text-ink-400 dark:text-[#8E7F79]">
            아직 기록된 내용이 없어요.<br />
            위 입력 폼이나 하단 마이크 버튼으로 기록해 보세요!
          </p>
        </div>
      ) : (
        groupedItems.map((group) => (
          <div key={group.dateKey} className="space-y-2">
            <div className="px-1.5 pt-1 text-xs font-bold text-ink-600 dark:text-[#C9BBB4]">
              {formatDateHeaderKorean(group.dateKey)}
            </div>
            <div className="space-y-2">
              {group.items.map((item) => {
                if (item.kind === 'feeding') {
                  const f = item.raw;
                  const isFormula = f.type === 'formula';
                  const isLeft = f.type === 'breast_left';
                  const Icon = isFormula ? Milk : HeartHandshake;
                  const iconStyle = isFormula
                    ? 'bg-lavender-50 dark:bg-[#2A243A] text-lavender-600 dark:text-lavender-400'
                    : isLeft
                    ? 'bg-peach-50 dark:bg-[#352623] text-peach-600 dark:text-peach-300'
                    : 'bg-sky-50 dark:bg-[#1E2E3D] text-sky-600 dark:text-sky-300';

                  const title = isFormula
                    ? `분유 ${f.amountMl ? `${f.amountMl}ml` : ''}`
                    : isLeft
                    ? '왼쪽 모유'
                    : '오른쪽 모유';

                  const subDetail = f.durationMinutes
                    ? `${formatDurationKorean(f.durationMinutes)} 수유`
                    : '';

                  const intervalLabel =
                    item.intervalMinutes !== null && item.intervalMinutes !== undefined
                      ? `직전 수유 후 ${formatDurationKorean(item.intervalMinutes)}`
                      : '첫 수유 기록';

                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-[#241F1D] rounded-2xl p-3.5 shadow-sm border border-peach-100/70 dark:border-[#3A312E] flex items-start gap-3"
                    >
                      <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${iconStyle}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">{title}</span>
                          {subDetail && (
                            <span className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">
                              · {subDetail}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span className="text-[11px] font-medium text-ink-400 dark:text-[#8E7F79]">
                            {formatTimeKorean(f.startedAt)}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-peach-600 dark:text-peach-300">
                            {intervalLabel}
                          </span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-peach-50/70 dark:bg-[#352623] text-ink-600 dark:text-[#D5C6BF]">
                            {f.author}
                          </span>
                        </div>
                        {f.memo && (
                          <p className="text-xs text-ink-600 dark:text-[#B5A59E] mt-1.5 break-words">{f.memo}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditFeeding(f)}
                          className="p-1.5 rounded-xl text-ink-400 hover:text-peach-600 hover:bg-peach-50 transition"
                          aria-label="수유 기록 수정"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('이 수유 기록을 삭제할까요?')) {
                              onDeleteFeeding(f.id);
                            }
                          }}
                          className="p-1.5 rounded-xl text-ink-400 hover:text-rose-500 hover:bg-rose-50 transition"
                          aria-label="수유 기록 삭제"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                }

                // Diaper
                const d = item.raw;
                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-[#241F1D] rounded-2xl p-3.5 shadow-sm border border-sage-100/80 dark:border-[#2F4A3E] flex items-start gap-3"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-sage-50 dark:bg-[#1C2C25] text-sage-600 dark:text-sage-400 flex items-center justify-center shrink-0">
                      <Smile className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">응가</span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sage-50 dark:bg-[#1C2C25] text-sage-600 dark:text-sage-400">
                          {d.condition || '보통'}
                        </span>
                        {d.amount === '많음' && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-peach-50 dark:bg-[#382623] text-peach-600 dark:text-peach-300">
                            양 많음
                          </span>
                        )}
                        {d.amount === '적음' && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-[#1E2E3D] text-sky-600 dark:text-sky-300">
                            양 적음
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span className="text-[11px] font-medium text-ink-400 dark:text-[#8E7F79]">
                          {formatTimeKorean(d.recordedAt)}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#D5C6BF]">
                          {d.author}
                        </span>
                      </div>
                      {d.memo && (
                        <p className="text-xs text-ink-600 dark:text-[#B5A59E] mt-1.5 break-words">{d.memo}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditDiaper(d)}
                        className="p-1.5 rounded-xl text-ink-400 hover:text-peach-600 hover:bg-peach-50 transition"
                        aria-label="배변 기록 수정"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('이 배변 기록을 삭제할까요?')) {
                            onDeleteDiaper(d.id);
                          }
                        }}
                        className="p-1.5 rounded-xl text-ink-400 hover:text-rose-500 hover:bg-rose-50 transition"
                        aria-label="배변 기록 삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
