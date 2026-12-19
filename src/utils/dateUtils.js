/**
 * 타임존 안전한 날짜/시간 계산 유틸리티 (한국어 포맷 포함)
 */

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * YYYY-MM-DD 문자열을 로컬 자정 Date 객체로 안전하게 파싱합니다.
 */
export function parseLocalDate(ymd) {
  if (!ymd || typeof ymd !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Date 객체를 로컬 기준 YYYY-MM-DD 문자열로 변환합니다.
 */
export function toLocalDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * ISO 문자열 또는 Date를 <input type="datetime-local">용 YYYY-MM-DDTHH:mm 문자열로 변환합니다.
 */
export function toLocalDateTimeInput(isoOrDate = new Date()) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return toLocalDateTimeInput(new Date());
  const ymd = toLocalDateString(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${ymd}T${hh}:${mm}`;
}

/**
 * <input type="datetime-local"> 값을 ISO 문자열로 안전하게 변환합니다.
 */
export function fromLocalDateTimeInput(localDateTimeStr) {
  if (!localDateTimeStr) return new Date().toISOString();
  const d = new Date(localDateTimeStr);
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

/**
 * ISO 문자열의 로컬 날짜(YYYY-MM-DD)를 반환합니다.
 */
export function getLocalDateFromIso(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return toLocalDateString(d);
}

/**
 * 생년월일 기준 아기 나이 계산
 * - 출생 당일 = D+1
 * - 미래 날짜(출산 예정일 등) = D-N
 * - 개월 수 및 잔여 일수 계산 포함
 */
export function calculateBabyAge(birthDateYmd, referenceDate = new Date()) {
  const birth = parseLocalDate(birthDateYmd);
  if (!birth) {
    return {
      dPlus: 0,
      daysOld: 0,
      months: 0,
      remainingDays: 0,
      isFuture: false,
      label: '생년월일 확인 필요',
      subLabel: '',
    };
  }

  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffDays = Math.round((ref.getTime() - birth.getTime()) / 86400000);

  if (diffDays < 0) {
    const remain = Math.abs(diffDays);
    return {
      dPlus: diffDays,
      daysOld: diffDays,
      months: 0,
      remainingDays: remain,
      isFuture: true,
      label: `D-${remain}`,
      subLabel: `만남까지 ${remain}일 남음`,
    };
  }

  const dPlus = diffDays + 1;

  // 달력 기준 개월 수 및 잔여 일수 계산
  let months =
    (ref.getFullYear() - birth.getFullYear()) * 12 +
    (ref.getMonth() - birth.getMonth());
  let anchor = new Date(birth.getFullYear(), birth.getMonth() + months, birth.getDate());
  if (anchor.getTime() > ref.getTime()) {
    months -= 1;
    anchor = new Date(birth.getFullYear(), birth.getMonth() + months, birth.getDate());
  }
  const remainingDays = Math.round((ref.getTime() - anchor.getTime()) / 86400000);

  return {
    dPlus,
    daysOld: dPlus,
    months,
    remainingDays,
    isFuture: false,
    label: `D+${dPlus}`,
    subLabel: `생후 ${months}개월 ${remainingDays}일`,
  };
}

/**
 * 분 단위 시간을 한국어로 포맷합니다.
 */
export function formatDurationKorean(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) {
    return '-';
  }
  const total = Math.max(0, Math.round(minutes));
  if (total === 0) return '0분';
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins}분`;
  if (mins === 0) return `${hours}시간`;
  return `${hours}시간 ${mins}분`;
}

/**
 * 초 단위 타이머를 MM:SS (또는 HH:MM:SS)로 포맷합니다.
 */
export function formatStopwatch(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * 특정 ISO 시각으로부터 경과 시간을 한국어로 포맷합니다.
 */
export function formatElapsedSince(isoString, now = new Date()) {
  if (!isoString) return '기록 없음';
  const past = new Date(isoString);
  if (Number.isNaN(past.getTime())) return '기록 없음';
  const diffMin = Math.floor((now.getTime() - past.getTime()) / 60000);
  if (diffMin < 1) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}시간 ${mins}분 전` : `${hours}시간 전`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}일 ${remHours}시간 전` : `${days}일 전`;
}

/**
 * ISO 시각을 한국어 오전/오후 시각 문자열로 변환합니다.
 */
export function formatTimeKorean(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const hour = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const period = hour < 12 ? '오전' : '오후';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${period} ${displayHour}:${min}`;
}

/**
 * YYYY-MM-DD 문자열을 한국어 날짜 헤더(오늘/어제/YYYY년 M월 D일)로 변환합니다.
 */
export function formatDateHeaderKorean(ymd, now = new Date()) {
  const target = parseLocalDate(ymd);
  if (!target) return ymd || '';
  const todayStr = toLocalDateString(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayStr = toLocalDateString(yesterday);
  const weekday = WEEKDAYS_KO[target.getDay()];
  const month = target.getMonth() + 1;
  const day = target.getDate();

  if (ymd === todayStr) return `오늘 (${month}월 ${day}일 ${weekday})`;
  if (ymd === yesterdayStr) return `어제 (${month}월 ${day}일 ${weekday})`;
  return `${target.getFullYear()}년 ${month}월 ${day}일 (${weekday})`;
}

/**
 * YYYY-MM-DD 문자열을 간결한 한국어 표기(YYYY.MM.DD)로 변환합니다.
 */
export function formatDateDot(ymd) {
  if (!ymd) return '';
  return ymd.replace(/-/g, '.');
}

/**
 * 수유 기록 목록을 기준으로 각 수유 간격(분), 평균 간격(최근 10개), 마지막 수유를 계산합니다.
 */
export function computeFeedingIntervals(feedings = []) {
  const valid = feedings
    .filter((f) => f && f.startedAt && !Number.isNaN(new Date(f.startedAt).getTime()))
    .slice()
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

  const intervalMinutesMap = {};
  const validIntervals = [];

  for (let i = 0; i < valid.length; i += 1) {
    const curr = valid[i];
    if (i === 0) {
      intervalMinutesMap[curr.id] = null;
      continue;
    }
    const prev = valid[i - 1];
    const diffMin = Math.round(
      (new Date(curr.startedAt).getTime() - new Date(prev.startedAt).getTime()) / 60000
    );
    if (diffMin >= 0) {
      intervalMinutesMap[curr.id] = diffMin;
      if (diffMin > 0) validIntervals.push(diffMin);
    } else {
      intervalMinutesMap[curr.id] = null;
    }
  }

  const recentIntervals = validIntervals.slice(-10);
  const averageIntervalMinutes =
    recentIntervals.length > 0
      ? Math.round(
          recentIntervals.reduce((acc, v) => acc + v, 0) / recentIntervals.length
        )
      : null;

  const lastFeeding = valid.length > 0 ? valid[valid.length - 1] : null;

  return {
    intervalMinutesMap,
    averageIntervalMinutes,
    lastFeeding,
    totalIntervalsCount: validIntervals.length,
  };
}

/**
 * YYYY-MM-DD 날짜에 days일을 더한 YYYY-MM-DD 문자열을 반환합니다.
 */
export function addDaysToYmd(ymd, days) {
  const base = parseLocalDate(ymd);
  if (!base) return ymd || '';
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Number(days || 0));
  return toLocalDateString(next);
}

/**
 * 시작일(date)부터 종료일(endDate)까지의 모든 YYYY-MM-DD 배열을 반환합니다.
 */
export function expandEventDateStrings(evt, maxDays = 60) {
  if (!evt?.date) return [];
  const start = parseLocalDate(evt.date);
  if (!start) return [evt.date];
  const end = evt.endDate && evt.endDate > evt.date ? parseLocalDate(evt.endDate) : null;
  if (!end) return [evt.date];

  const dates = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  for (let i = 0; i < maxDays && cursor.getTime() <= end.getTime(); i += 1) {
    dates.push(toLocalDateString(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

/**
 * 일정의 총 진행 일수(포함)를 반환합니다.
 */
export function getEventDurationDays(evt) {
  if (!evt?.date || !evt?.endDate || evt.endDate <= evt.date) return 1;
  const s = parseLocalDate(evt.date);
  const e = parseLocalDate(evt.endDate);
  if (!s || !e) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
}
