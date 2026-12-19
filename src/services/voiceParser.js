/**
 * 자연어 음성/텍스트 통합 파싱 엔진 (한국어 규칙 기반 1단계)
 *
 * 추후 AI(LLM) 파서로 손쉽게 교체하거나 모드를 선택할 수 있도록
 * `parseInput(rawText, context, { mode: 'rule' | 'ai' })` 인터페이스를 제공합니다.
 */

import { toLocalDateString, formatDurationKorean, formatTimeKorean } from '../utils/dateUtils.js';

const DIAPER_CONDITION_KEYWORDS = [
  { pattern: /황금변|황금색/, value: '황금변' },
  { pattern: /녹변|초록|연두/, value: '녹변' },
  { pattern: /물변|묽은|묽음|설사/, value: '묽음' },
  { pattern: /단단|된변|딱딱|토끼똥/, value: '단단함' },
  { pattern: /보통|정상|무른/, value: '보통' },
];

const SCHEDULE_KEYWORDS =
  /(일정|약속|캠프|병원|예약|출장|휴가|여행|모임|회의|치과|검진|접종|파티|방문|수업|학회|출근|휴무|기념|결혼식|생일|행사|운동|산책|외출)/;

const MILESTONE_KEYWORDS =
  /(첫\s+[가-힣]+|마일스톤|기념일|뒤집기|뒤집었|첫\s*미소|웃었|옹알이|배밀이|목\s*가누|앉았|앉기|기기|기어|섰|서기|걸음마|걸었|이유식\s*시작|첫\s*이유식|이\s*났|첫\s*니|박수|빠이빠이|곤지곤지|짝짜꿍)/;

function cleanWhitespace(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

/**
 * 상대/명시 시각 추출 ("방금", "15분 전", "1시간 전", "오후 3시 20분", "14시")
 */
function extractDateTime(text, now) {
  const base = new Date(now.getTime());
  let explicitTimeStr = '';
  let matched = false;

  if (/방금|지금|막\s/.test(text)) {
    matched = true;
    return { dateTime: base, timeStr: '', matched };
  }

  const minsAgo = /(\d+)\s*분\s*전/.exec(text);
  const hrsAgo = /(\d+)\s*시간\s*전/.exec(text);
  if (hrsAgo || minsAgo) {
    if (hrsAgo) base.setHours(base.getHours() - Number(hrsAgo[1]));
    if (minsAgo) base.setMinutes(base.getMinutes() - Number(minsAgo[1]));
    matched = true;
    return { dateTime: base, timeStr: '', matched };
  }

  const timeMatch = /(오전|오후|새벽|저녁|밤|아침)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?/.exec(
    text
  );
  if (timeMatch) {
    const period = timeMatch[1] || '';
    let hour = Number(timeMatch[2]);
    const minute = timeMatch[4] ? 30 : timeMatch[3] ? Number(timeMatch[3]) : 0;

    if (period === '오후' || period === '저녁' || period === '밤') {
      if (hour < 12) hour += 12;
    } else if (period === '오전' || period === '새벽' || period === '아침') {
      if (hour === 12) hour = 0;
    }

    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      base.setHours(hour, minute, 0, 0);
      explicitTimeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      matched = true;
    }
  }

  return { dateTime: base, timeStr: explicitTimeStr, matched };
}

/**
 * 날짜 추출 ("12월 21일", "2026년 12월 21일", "오늘", "어제", "내일", "모레", "글피")
 */
function extractDate(text, now) {
  const fullMatch = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(text);
  if (fullMatch) {
    const y = Number(fullMatch[1]);
    const m = Number(fullMatch[2]);
    const d = Number(fullMatch[3]);
    return {
      date: toLocalDateString(new Date(y, m - 1, d)),
      token: fullMatch[0],
      explicit: true,
    };
  }

  const mdMatch = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(text);
  if (mdMatch) {
    const month = Number(mdMatch[1]);
    const day = Number(mdMatch[2]);
    let year = now.getFullYear();
    const candidate = new Date(year, month - 1, day);
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((candidate.getTime() - nowMidnight.getTime()) / 86400000);
    // 기준일보다 180일 이상 과거인 날짜(예: 12월에 '1월 5일')는 내년으로 보정
    if (diffDays < -180) {
      year += 1;
    }
    return {
      date: toLocalDateString(new Date(year, month - 1, day)),
      token: mdMatch[0],
      explicit: true,
    };
  }

  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (/글피/.test(text)) {
    base.setDate(base.getDate() + 3);
    return { date: toLocalDateString(base), token: '글피', explicit: true };
  }
  if (/모레/.test(text)) {
    base.setDate(base.getDate() + 2);
    return { date: toLocalDateString(base), token: '모레', explicit: true };
  }
  if (/내일/.test(text)) {
    base.setDate(base.getDate() + 1);
    return { date: toLocalDateString(base), token: '내일', explicit: true };
  }
  if (/그저께|그제/.test(text)) {
    base.setDate(base.getDate() - 2);
    return { date: toLocalDateString(base), token: text.match(/그저께|그제/)[0], explicit: true };
  }
  if (/어제/.test(text)) {
    base.setDate(base.getDate() - 1);
    return { date: toLocalDateString(base), token: '어제', explicit: true };
  }
  if (/오늘/.test(text)) {
    return { date: toLocalDateString(base), token: '오늘', explicit: false };
  }

  return { date: toLocalDateString(base), token: '', explicit: false };
}

/**
 * 소요 시간(분) 추출
 */
function extractDurationMinutes(text) {
  if (/반\s*시간/.test(text)) return 30;
  const hm = /(\d+)\s*시간(?:\s*(\d+)\s*분)?/.exec(text);
  if (hm && !/시간\s*전/.test(text)) {
    const h = Number(hm[1]);
    const m = hm[2] ? Number(hm[2]) : 0;
    return h * 60 + m;
  }
  const minMatch = /(\d+)\s*분(?!\s*전)/.exec(text);
  if (minMatch) return Number(minMatch[1]);
  return null;
}

/**
 * 분유량(ml) 추출
 */
function extractVolumeMl(text) {
  const match = /(\d{2,4})\s*(?:ml|mL|ML|미리리터|밀리리터|미리|밀리|cc|씨씨)/.exec(text);
  if (match) return Number(match[1]);
  return null;
}

/**
 * 등록된 가족 구성원 태그 매칭 (긴 이름 우선)
 */
function extractMatchedMembers(text, members = []) {
  const sorted = members
    .filter((m) => m && m.name)
    .slice()
    .sort((a, b) => b.name.length - a.name.length);
  const matched = [];
  for (const m of sorted) {
    if (text.includes(m.name)) {
      matched.push(m);
    }
  }
  return matched;
}

/**
 * 동기식 규칙 기반 자연어 파서
 * @param {string} rawText
 * @param {{ now?: Date, members?: Array<{id:string,name:string}>, activeBabyName?: string }} context
 */
export function parseNaturalInput(rawText, context = {}) {
  const now = context.now instanceof Date ? context.now : new Date();
  const members = Array.isArray(context.members) ? context.members : [];
  const text = cleanWhitespace(rawText);

  if (!text) {
    return {
      intent: 'unknown',
      confidence: 0,
      rawText: text,
      summary: '내용을 입력하거나 말씀해 주세요.',
      data: null,
    };
  }

  const dateInfo = extractDate(text, now);
  const timeInfo = extractDateTime(text, now);
  const duration = extractDurationMinutes(text);
  const volumeMl = extractVolumeMl(text);
  const matchedMembers = extractMatchedMembers(text, members);

  // 어제/특정 날짜 + 수유/배변 시각 결합
  const combineTimestamp = () => {
    const dt = new Date(timeInfo.dateTime.getTime());
    if (dateInfo.token && /어제|그저께|그제/.test(dateInfo.token)) {
      const [y, m, d] = dateInfo.date.split('-').map(Number);
      dt.setFullYear(y, m - 1, d);
    }
    return dt.toISOString();
  };

  // 1. 모유 수유 감지 (좌/우)
  const hasFormulaKeyword = /분유|젖병|유축/.test(text);
  const hasBreastKeyword = /모유|직수|젖|쭈쭈/.test(text);
  const hasLeft = /왼쪽|좌측|왼\s*가슴|좌\s*모유|왼편/.test(text);
  const hasRight = /오른쪽|우측|오른\s*가슴|우\s*모유|오른편/.test(text);
  const hasFeedVerb = /먹었|먹임|먹였|수유|직수|마셨|마심/.test(text);

  if (!hasFormulaKeyword && (hasBreastKeyword || ((hasLeft || hasRight) && (hasFeedVerb || duration !== null)))) {
    const side = hasRight && !hasLeft ? 'breast_right' : 'breast_left';
    const sideLabel = side === 'breast_right' ? '오른쪽 모유' : '왼쪽 모유';
    const mins = duration !== null ? duration : 10;
    const startedAt = combineTimestamp();
    return {
      intent: 'feeding',
      confidence: hasBreastKeyword ? 0.96 : 0.85,
      rawText: text,
      summary: `${sideLabel} ${formatDurationKorean(mins)} (${formatTimeKorean(startedAt)})`,
      data: {
        type: side,
        durationMinutes: mins,
        amountMl: null,
        startedAt,
        memo: '',
        source: 'voice',
      },
    };
  }

  // 2. 분유 수유 감지
  if (hasFormulaKeyword || volumeMl !== null) {
    const amount = volumeMl !== null ? volumeMl : 100;
    const mins = duration !== null ? duration : 0;
    const startedAt = combineTimestamp();
    const parts = [`분유 ${amount}ml`];
    if (mins > 0) parts.push(formatDurationKorean(mins));
    return {
      intent: 'feeding',
      confidence: hasFormulaKeyword && volumeMl !== null ? 0.98 : 0.88,
      rawText: text,
      summary: `${parts.join(' · ')} (${formatTimeKorean(startedAt)})`,
      data: {
        type: 'formula',
        amountMl: amount,
        durationMinutes: mins,
        startedAt,
        memo: '',
        source: 'voice',
      },
    };
  }

  // 3. 배변(응가) 감지
  if (/응가|똥|대변|배변|황금변|녹변|물변|설사/.test(text)) {
    let condition = '보통';
    for (const item of DIAPER_CONDITION_KEYWORDS) {
      if (item.pattern.test(text)) {
        condition = item.value;
        break;
      }
    }
    let amount = '보통';
    if (/양\s*많|많이|듬뿍|폭탄|한가득|대량/.test(text)) {
      amount = '많음';
    } else if (/양\s*적|조금|살짝|소량|쬐끔|찔끔/.test(text)) {
      amount = '적음';
    }
    const recordedAt = combineTimestamp();
    const amountLabel = amount === '많음' ? ' · 양 많음' : amount === '적음' ? ' · 양 적음' : '';
    return {
      intent: 'diaper',
      confidence: 0.95,
      rawText: text,
      summary: `응가 (${condition}${amountLabel}) · ${formatTimeKorean(recordedAt)}`,
      data: {
        type: 'poop',
        condition,
        amount,
        recordedAt,
        memo: '',
        source: 'voice',
      },
    };
  }

  // 4. 발달 마일스톤 감지 (예: "오늘 첫 뒤집기 성공")
  if (MILESTONE_KEYWORDS.test(text) && !/\d{1,2}\s*월\s*\d{1,2}\s*일/.test(text)) {
    let title = text
      .replace(/^(오늘|방금|지금|아까|어제)\s*/, '')
      .replace(/\s*(기록해\s*줘|저장해\s*줘|추가해\s*줘|등록해\s*줘|기록|등록|저장)$/, '')
      .replace(/\s*(했어|했어요|함|됐어|됐어요)$/, '')
      .trim();
    if (!title) title = text;
    return {
      intent: 'milestone',
      confidence: 0.9,
      rawText: text,
      summary: `마일스톤 · ${title} (${dateInfo.date})`,
      data: {
        title,
        date: dateInfo.date,
        memo: '',
        source: 'voice',
      },
    };
  }

  // 5. 가족 캘린더 일정 감지 (예: "12월 21일 아빠 스키캠프")
  if (dateInfo.explicit || SCHEDULE_KEYWORDS.test(text) || matchedMembers.length > 0) {
    let title = text;
    if (dateInfo.token) {
      title = title.replace(dateInfo.token, ' ');
    }
    // 명시적 시각 토큰이 있다면 제목에서 정리
    title = title
      .replace(/(오전|오후|새벽|저녁|밤|아침)?\s*\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?/g, ' ')
      .replace(/\s*(일정\s*등록|일정\s*추가|캘린더에\s*추가|등록해\s*줘|추가해\s*줘|저장해\s*줘|일정)$/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!title) {
      title = text;
    }

    const memberNames = matchedMembers.map((m) => m.name);
    const memberIds = matchedMembers.map((m) => m.id);
    const memberTagText = memberNames.length > 0 ? ` [${memberNames.join(', ')}]` : '';
    const timeLabel = timeInfo.timeStr ? ` ${timeInfo.timeStr}` : '';

    return {
      intent: 'calendar',
      confidence: dateInfo.explicit && matchedMembers.length > 0 ? 0.95 : 0.82,
      rawText: text,
      summary: `일정 · ${dateInfo.date}${timeLabel} ${title}${memberTagText}`,
      data: {
        title,
        date: dateInfo.date,
        time: timeInfo.timeStr,
        memberIds,
        memberNames,
        memo: '',
        source: 'voice',
      },
    };
  }

  return {
    intent: 'unknown',
    confidence: 0,
    rawText: text,
    summary: '인식하지 못했어요. 예: "왼쪽 모유 15분", "분유 120미리", "방금 응가", "12월 21일 아빠 스키캠프"',
    data: null,
  };
}

/**
 * 추후 AI 파서 교체/선택을 위한 비동기 인터페이스
 */
export async function parseInput(rawText, context = {}, options = { mode: 'rule' }) {
  if (options?.mode === 'ai' && typeof options.aiParser === 'function') {
    return options.aiParser(rawText, context);
  }
  return parseNaturalInput(rawText, context);
}
