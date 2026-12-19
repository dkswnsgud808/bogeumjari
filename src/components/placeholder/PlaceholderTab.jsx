import React from 'react';
import {
  Calendar,
  ShieldCheck,
  Images,
  Sparkles,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { formatDateDot } from '../../utils/dateUtils.js';

const META = {
  calendar: {
    title: '가족 캘린더',
    stage: '2단계 오픈 예정',
    icon: Calendar,
    badgeBg: 'bg-sky-50 text-sky-600',
    iconBg: 'bg-sky-50 text-sky-500',
    description:
      '월간 달력 뷰와 가족 구성원별 컬러 태그 필터링을 곧 만나보실 수 있어요. 지금은 하단 마이크/텍스트 입력으로 등록한 일정이 아래에 임시 저장됩니다.',
    bullets: ['월간 가족 일정 달력 뷰', '엄마·아빠 등 구성원 컬러 태그 필터', '음성 자연어 일정 등록 연동'],
  },
  health: {
    title: '예방접종 & 영유아 건강검진',
    stage: '3단계 오픈 예정',
    icon: ShieldCheck,
    badgeBg: 'bg-sage-50 text-sage-600',
    iconBg: 'bg-sage-50 text-sage-600',
    description:
      '대한민국 국가필수예방접종표와 영유아 건강검진(1~8차) 기준 데이터를 내장해 생년월일 기준 권장 기한(D-Day)을 자동으로 계산해 드려요.',
    bullets: ['필수 예방접종 완료 체크', '영유아 건강검진 1~8차 D-Day 계산', '접종/검진 마감 임박 알림'],
  },
  album: {
    title: '추억 앨범',
    stage: '3단계 오픈 예정',
    icon: Images,
    badgeBg: 'bg-lavender-50 text-lavender-600',
    iconBg: 'bg-lavender-50 text-lavender-600',
    description:
      '우리 아기의 소중한 순간을 사진과 짧은 메모로 날짜별 타임라인 갤러리에 모아둘 수 있도록 준비 중이에요.',
    bullets: ['날짜별 사진 타임라인 갤러리', '짧은 육아 메모 기록', '추후 Firebase Storage 가족 공유'],
  },
};

export default function PlaceholderTab({
  tabId,
  activeBaby,
  members,
  calendarEvents = [],
  onEditCalendarEvent,
  onDeleteCalendarEvent,
}) {
  const info = META[tabId] || META.calendar;
  const Icon = info.icon;

  const sortedEvents = calendarEvents
    .slice()
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-peach-100/80 text-center">
        <div className={`w-14 h-14 mx-auto rounded-3xl flex items-center justify-center mb-3.5 ${info.iconBg}`}>
          <Icon className="w-7 h-7" strokeWidth={2} />
        </div>
        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold mb-2 ${info.badgeBg}`}>
          <Sparkles className="w-3 h-3" />
          <span>{info.stage}</span>
        </span>
        <h2 className="text-lg font-bold text-ink-900">{info.title}</h2>
        <p className="text-xs text-ink-600 mt-2 leading-relaxed">{info.description}</p>

        <div className="mt-4 bg-cream rounded-2xl p-3.5 text-left space-y-2 border border-peach-100/60">
          {info.bullets.map((b) => (
            <div key={b} className="flex items-center gap-2 text-xs text-ink-600">
              <span className="w-1.5 h-1.5 rounded-full bg-peach-400 shrink-0" />
              <span>{b}</span>
            </div>
          ))}
        </div>

        {tabId === 'health' && activeBaby && (
          <div className="mt-4 text-[11px] text-sage-600 bg-sage-50 rounded-2xl px-3.5 py-2.5 font-medium">
            {activeBaby.name} ({formatDateDot(activeBaby.birthDate)}생) 기준으로 자동 계산될 예정이에요.
          </div>
        )}
      </div>

      {/* 1단계 검증용: 음성/텍스트로 저장된 임시 가족 일정 목록 */}
      {tabId === 'calendar' && (
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-peach-100/80">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-ink-900">
                임시 저장된 가족 일정
              </h3>
              <p className="text-[11px] text-ink-400 mt-0.5">
                예: &ldquo;12월 21일 아빠 스키캠프&rdquo; 라고 말해보세요
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-600 text-xs font-bold">
              {sortedEvents.length}건
            </span>
          </div>

          {sortedEvents.length === 0 ? (
            <div className="rounded-2xl bg-cream border border-dashed border-peach-100 py-7 text-center">
              <Clock className="w-6 h-6 text-ink-400/70 mx-auto mb-1.5" />
              <p className="text-xs text-ink-400">
                아직 저장된 가족 일정이 없어요.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedEvents.map((evt) => {
                const taggedMembers = (evt.memberIds || [])
                  .map((id) => members.find((m) => m.id === id))
                  .filter(Boolean);
                const fallbackNames =
                  taggedMembers.length === 0 && evt.memberNames?.length > 0
                    ? evt.memberNames
                    : [];

                return (
                  <div
                    key={evt.id}
                    className="rounded-2xl bg-cream border border-peach-100/70 p-3.5 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded-full">
                          {formatDateDot(evt.date)}
                          {evt.time ? ` ${evt.time}` : ''}
                        </span>
                        {taggedMembers.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-peach-100 text-ink-600"
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: m.color }}
                            />
                            {m.name}
                          </span>
                        ))}
                        {fallbackNames.map((name) => (
                          <span
                            key={name}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-peach-100 text-ink-600"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                      <p className="text-sm font-bold text-ink-900 mt-1.5 break-words">
                        {evt.title}
                      </p>
                      {evt.memo && (
                        <p className="text-xs text-ink-600 mt-0.5">{evt.memo}</p>
                      )}
                      <p className="text-[10px] text-ink-400 mt-1">
                        기록: {evt.author}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditCalendarEvent(evt)}
                        className="p-1.5 rounded-xl text-ink-400 hover:text-peach-600 hover:bg-peach-50 transition"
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
                        className="p-1.5 rounded-xl text-ink-400 hover:text-rose-500 hover:bg-rose-50 transition"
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
        </div>
      )}
    </div>
  );
}
