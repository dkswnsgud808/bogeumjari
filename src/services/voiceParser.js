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

function resolveMonthDayDate(month, day, now, baseYear = null) {
  let year = baseYear !== null ? baseYear : now.getFullYear();
  const candidate = new Date(year, month - 1, day);
  if (baseYear === null) {
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((candidate.getTime() - nowMidnight.getTime()) / 86400000);
    // 기준일보다 180일 이상 과거인 날짜(예: 12월에 '1월 5일')는 내년으로 보정
    if (diffDays < -180) {
      year += 1;
    }
  }
  return new Date(year, month - 1, day);
}

const SINO_DIGITS = {
  일: 1,
  이: 2,
  삼: 3,
  사: 4,
  오: 5,
  육: 6,
  칠: 7,
  팔: 8,
  구: 9,
};

function parseSinoKoreanNumber(str) {
  if (!str) return null;
  const cleaned = str.trim();
  if (/^\d+$/.test(cleaned)) return Number(cleaned);
  let total = 0;
  const m = /^(?:([일이삼사오육칠팔구])?십)?([일이삼사오육칠팔구])?$/.exec(cleaned);
  if (!m || (!m[0])) return null;
  if (cleaned.includes('십')) {
    const tens = m[1] ? SINO_DIGITS[m[1]] : 1;
    const ones = m[2] ? SINO_DIGITS[m[2]] : 0;
    total = tens * 10 + ones;
  } else if (m[2]) {
    total = SINO_DIGITS[m[2]];
  }
  return total > 0 ? total : null;
}

/**
 * 음성 인식(ko-KR STT)이 한글 숫자로 반환한 월/일 표현만 숫자로 정규화합니다.
 * 예: "십이월 이십일일부터 십이월 이십삼일까지" -> "12월 21일부터 12월 23일까지"
 */
function normalizeKoreanDateNumbers(text) {
  let out = String(text || '');
  // "시월" -> "10월", "십이월" -> "12월", "이월" -> "2월" 등
  out = out.replace(/시\s*월/g, '10월');
  out = out.replace(/유\s*월/g, '6월');
  out = out.replace(
    /((?:일)?십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구])\s*월/g,
    (match, numStr) => {
      const n = parseSinoKoreanNumber(numStr);
      return n && n >= 1 && n <= 12 ? `${n}월` : match;
    }
  );
  // "이십일일" -> "21일", "이십삼일" -> "23일", "삼십일일" -> "31일" 등
  out = out.replace(
    /((?:[이삼]?십)[일이삼사오육칠팔구]?|[일이삼사오육칠팔구])\s*일(?=\s*(?:부터|까지|에서|동안|,|~|-|–|—|$|[가-힣]))/g,
    (match, numStr) => {
      // "일일"(하루) 같은 오인 방지: 단일 '일'은 숫자 날짜로 변환하지 않음
      if (numStr === '일') return match;
      const n = parseSinoKoreanNumber(numStr);
      return n && n >= 1 && n <= 31 ? `${n}일` : match;
    }
  );
  return out;
}

/**
 * 날짜 범위 추출:
 * - "12월 21일부터 12월 23일까지", "12월 21일부터, 12월 23일까지", "12월 21일 12월 23일까지"
 * - "12월 21일부터 23일까지", "12월 21일 23일까지", "12월 21~23일"
 * - "12/21~12/23", "12/21부터 12/23까지", "12.21~12.23"
 * - "내일부터 모레까지", "오늘부터 글피까지"
 * - "12월 21일부터 2박 3일", "12월 21일부터 3일간"
 */
function extractDateRange(text, now) {
  const norm = normalizeKoreanDateNumbers(text);

  // 1. M월 D일 ~ M월 D일 (월/일 ~ 월/일; STT 쉼표/조사 생략 포함)
  const mdToMd =
    /(\d{1,2})\s*월\s*(\d{1,2})\s*일?(?:\s*,?\s*(?:부터|에서|~|-|–|—)\s*,?\s*|\s+(?=\d{1,2}\s*월\s*\d{1,2}\s*일?\s*(?:까지|동안)))(\d{1,2})\s*월\s*(\d{1,2})\s*일?(?:\s*(?:까지|동안))?/.exec(
      norm
    );
  if (mdToMd) {
    const sm = Number(mdToMd[1]);
    const sd = Number(mdToMd[2]);
    const em = Number(mdToMd[3]);
    const ed = Number(mdToMd[4]);
    const startObj = resolveMonthDayDate(sm, sd, now);
    let endObj = new Date(startObj.getFullYear(), em - 1, ed);
    if (endObj.getTime() < startObj.getTime()) {
      endObj = new Date(startObj.getFullYear() + 1, em - 1, ed);
    }
    return {
      date: toLocalDateString(startObj),
      endDate: toLocalDateString(endObj) > toLocalDateString(startObj) ? toLocalDateString(endObj) : '',
      token: mdToMd[0],
      normalizedText: norm,
      explicit: true,
    };
  }

  // 2. M월 D일 ~ D일 (같은 달; STT 쉼표/조사 생략 포함)
  const mdToD =
    /(\d{1,2})\s*월\s*(\d{1,2})\s*일?(?:\s*,?\s*(?:부터|에서|~|-|–|—)\s*,?\s*|\s+(?=\d{1,2}\s*일?\s*(?:까지|동안)))(\d{1,2})\s*일?(?!\s*(?:월|간|박|동안|후|전|시|분))(?:\s*(?:까지|동안))?/.exec(
      norm
    );
  if (mdToD) {
    const sm = Number(mdToD[1]);
    const sd = Number(mdToD[2]);
    const ed = Number(mdToD[3]);
    const startObj = resolveMonthDayDate(sm, sd, now);
    let endObj = new Date(startObj.getFullYear(), sm - 1, ed);
    if (endObj.getTime() < startObj.getTime()) {
      endObj = new Date(startObj.getFullYear(), sm, ed);
    }
    return {
      date: toLocalDateString(startObj),
      endDate: toLocalDateString(endObj) > toLocalDateString(startObj) ? toLocalDateString(endObj) : '',
      token: mdToD[0],
      normalizedText: norm,
      explicit: true,
    };
  }

  // 3. 숫자 슬래시/점 범위: "12/21~12/23", "12/21부터 12/23까지", "12.21~12.23"
  const slashRange =
    /(\d{1,2})\s*[/.]\s*(\d{1,2})(?:\s*,?\s*(?:부터|에서|~|-|–|—)\s*,?\s*|\s+(?=\d{1,2}\s*[/.]\s*\d{1,2}\s*(?:까지|동안)))(\d{1,2})\s*[/.]\s*(\d{1,2})(?:\s*(?:까지|동안))?/.exec(
      norm
    );
  if (slashRange) {
    const sm = Number(slashRange[1]);
    const sd = Number(slashRange[2]);
    const em = Number(slashRange[3]);
    const ed = Number(slashRange[4]);
    if (sm >= 1 && sm <= 12 && sd >= 1 && sd <= 31 && em >= 1 && em <= 12 && ed >= 1 && ed <= 31) {
      const startObj = resolveMonthDayDate(sm, sd, now);
      let endObj = new Date(startObj.getFullYear(), em - 1, ed);
      if (endObj.getTime() < startObj.getTime()) {
        endObj = new Date(startObj.getFullYear() + 1, em - 1, ed);
      }
      return {
        date: toLocalDateString(startObj),
        endDate: toLocalDateString(endObj) > toLocalDateString(startObj) ? toLocalDateString(endObj) : '',
        token: slashRange[0],
        normalizedText: norm,
        explicit: true,
      };
    }
  }

  // 4. 상대 날짜 범위: "오늘부터 모레까지", "내일~글피"
  const relOffsets = { 오늘: 0, 내일: 1, 모레: 2, 글피: 3, 어제: -1 };
  const relRange = /(어제|오늘|내일|모레|글피)\s*,?\s*(?:부터|에서|~|-|–|—)\s*(오늘|내일|모레|글피)(?:\s*까지)?/.exec(norm);
  if (relRange) {
    const sDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + relOffsets[relRange[1]]);
    const eDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + relOffsets[relRange[2]]);
    if (eDate.getTime() >= sDate.getTime()) {
      return {
        date: toLocalDateString(sDate),
        endDate: toLocalDateString(eDate) > toLocalDateString(sDate) ? toLocalDateString(eDate) : '',
        token: relRange[0],
        normalizedText: norm,
        explicit: true,
      };
    }
  }

  // 5. 시작일 + "N박 M일" 또는 "N일간" (예: "12월 21일부터 2박 3일", "내일부터 3일간")
  const single = extractDate(norm, now);
  const nightsMatch = /(\d{1,2})\s*박\s*(\d{1,2})\s*일/.exec(norm);
  if (nightsMatch && (single.explicit || /오늘/.test(norm))) {
    const nights = Number(nightsMatch[1]);
    const [sy, sm, sd] = single.date.split('-').map(Number);
    const endObj = new Date(sy, sm - 1, sd + nights);
    return {
      date: single.date,
      endDate: nights > 0 ? toLocalDateString(endObj) : '',
      token: single.token ? single.token : '',
      normalizedText: norm,
      explicit: true,
    };
  }
  const daysSpanMatch = /(?:부터\s*)?(\d{1,2})\s*일\s*(?:간|동안)/.exec(norm);
  if (daysSpanMatch && (single.explicit || /오늘/.test(norm))) {
    const span = Number(daysSpanMatch[1]);
    if (span > 1) {
      const [sy, sm, sd] = single.date.split('-').map(Number);
      const endObj = new Date(sy, sm - 1, sd + (span - 1));
      return {
        date: single.date,
        endDate: toLocalDateString(endObj),
        token: single.token ? single.token : '',
        normalizedText: norm,
        explicit: true,
      };
    }
  }

  return { ...single, endDate: '', normalizedText: norm };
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

  const dateInfo = extractDateRange(text, now);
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

  const hasFormulaKeyword = /분유|젖병|유축/.test(text);
  const hasBreastKeyword = /모유|직수|젖|쭈쭈/.test(text);
  const hasLeft = /왼쪽|좌측|왼\s*가슴|좌\s*모유|왼편/.test(text);
  const hasRight = /오른쪽|우측|오른\s*가슴|우\s*모유|오른편/.test(text);
  const hasFeedVerb = /먹었|먹임|먹였|수유|직수|마셨|마심/.test(text);
  const hasTimerWord = /타이머/.test(text);
  const hasActiveTimer = Boolean(context.hasActiveTimer);

  // 0. 음성 모유 타이머 제어 (시작 / 전환 / 종료 / 취소)
  if (duration === null && volumeMl === null && !hasFormulaKeyword) {
    const cleanedForTimer = text.replace(/[.!?~,\s]+$/g, '').trim();
    const hasStopAction =
      /(끝|끈났|종료|완료|멈춰|멈처|중지|중단|정지|그만|다\s*먹|다\s*했|마쳤|마침|마무리|스톱|스탑|꺼|끄)/.test(
        cleanedForTimer
      );
    const hasTimerSubject =
      hasBreastKeyword || hasLeft || hasRight || hasTimerWord || /수유|측정/.test(cleanedForTimer);

    // 0-1. 타이머 취소 (일정 취소 등과 섞이지 않도록 명확한 조건만 허용)
    const isExplicitTimerCancel =
      (hasBreastKeyword || hasTimerWord) && /(취소|삭제|없애|리셋|초기화)/.test(cleanedForTimer);
    const isStandaloneTimerCancel =
      hasActiveTimer &&
      /^(?:타이머\s*)?(?:취소|취소해|취소해\s*줘|삭제|없애|초기화|리셋)$/.test(cleanedForTimer);

    if (isExplicitTimerCancel || isStandaloneTimerCancel) {
      return {
        intent: 'timer_cancel',
        confidence: 0.94,
        rawText: text,
        summary: '실행 중인 모유 타이머를 취소할게요',
        data: { action: 'cancel' },
      };
    }

    // 0-2. 타이머 방향 전환 ("반대쪽", "오른쪽으로 바꿔")
    if (hasActiveTimer && /반대쪽|반대편|다른\s*쪽/.test(cleanedForTimer)) {
      return {
        intent: 'timer_switch',
        confidence: 0.95,
        rawText: text,
        summary: '반대쪽 모유 타이머로 전환할게요',
        data: { type: 'toggle' },
      };
    }
    if (
      (hasLeft || hasRight) &&
      /(바꿔|바꾸|전환|변경|넘어가|갈아타)/.test(cleanedForTimer) &&
      (hasActiveTimer || hasBreastKeyword || hasTimerWord)
    ) {
      const targetSide = hasRight && !hasLeft ? 'breast_right' : 'breast_left';
      const targetLabel = targetSide === 'breast_right' ? '오른쪽 모유' : '왼쪽 모유';
      return {
        intent: 'timer_switch',
        confidence: 0.95,
        rawText: text,
        summary: `${targetLabel} 타이머로 전환할게요`,
        data: { type: targetSide },
      };
    }

    // 0-3. 타이머 시작 ("왼쪽 모유수유 시작해", "오른쪽 모유 시작", "직수 타이머 켜줘")
    if (
      !hasStopAction &&
      (hasBreastKeyword || hasLeft || hasRight || hasTimerWord) &&
      /(시작|켜|틀어|재\s*줘|재\b|측정|스타트)/.test(cleanedForTimer)
    ) {
      const side = hasRight && !hasLeft ? 'breast_right' : 'breast_left';
      const sideLabel = side === 'breast_right' ? '오른쪽 모유' : '왼쪽 모유';
      return {
        intent: 'timer_start',
        confidence: 0.96,
        rawText: text,
        summary: `${sideLabel} 타이머를 시작했어요`,
        data: { type: side },
      };
    }

    // 0-4. 타이머 종료 및 자동 기록 ("모유수유 끝났어", "측정 종료", 또는 타이머 실행 중 "방금 끝났어" / "그만해")
    const isStopWithKeyword = hasTimerSubject && hasStopAction;
    const isStandaloneStop =
      hasActiveTimer &&
      /^(?:(?:아기|애기|이제|방금|지금|다|좀|빨리)\s*)*(?:끝났어|끝났어요|끝났다|끝났습니다|끝냈어|끝냈어요|끝내|끝내\s*줘|끝낼게|끝|끈났어|끈났어요|다\s*먹었어|다\s*먹었어요|다\s*먹었다|다\s*먹임|다\s*먹음|다\s*했어|다\s*했어요|종료|종료해|종료해\s*줘|멈춰|멈춰\s*줘|멈처|중지|중지해|중단|정지|그만|그만해|그만해\s*줘|그만할게|그만하자|완료|스톱|스탑|꺼|꺼\s*줘|저장|저장해|저장해\s*줘|기록|기록해|기록해\s*줘|마쳤어|마쳤어요|마무리|마무리해)$/.test(
        cleanedForTimer
      );

    if (isStopWithKeyword || isStandaloneStop) {
      return {
        intent: 'timer_stop',
        confidence: 0.96,
        rawText: text,
        summary: '모유 수유 타이머를 종료하고 기록해요',
        data: { action: 'stop' },
      };
    }
  }

  // 1. 모유 수유 감지 (좌/우)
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

  // 5. 가족 캘린더 일정 감지 (예: "12월 21일부터 12월 23일까지 아빠 스키캠프")
  if (dateInfo.explicit || SCHEDULE_KEYWORDS.test(text) || matchedMembers.length > 0) {
    let title = dateInfo.normalizedText || text;
    if (dateInfo.token) {
      title = title.replace(dateInfo.token, ' ');
    }
    // 명시적 시각 토큰 및 잔여 구두점/조사("부터", "까지", ",") 정리
    title = title
      .replace(/(오전|오후|새벽|저녁|밤|아침)?\s*\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?/g, ' ')
      .replace(/[,~]/g, ' ')
      .replace(/^\s*(부터|까지|동안|에서)\s+/, ' ')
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
    const rangeLabel = dateInfo.endDate ? `${dateInfo.date} ~ ${dateInfo.endDate}` : dateInfo.date;

    return {
      intent: 'calendar',
      confidence: dateInfo.explicit && matchedMembers.length > 0 ? 0.95 : 0.82,
      rawText: text,
      summary: `일정 · ${rangeLabel}${timeLabel} ${title}${memberTagText}`,
      data: {
        title,
        date: dateInfo.date,
        endDate: dateInfo.endDate || '',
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
