/**
 * 대한민국 국가필수예방접종표 및 영유아 건강검진(1~8차) 기준 데이터
 * 생년월일 기준 권장 시작일·마감일 및 D-Day 자동 계산 함수를 제공합니다.
 */

import { parseLocalDate, toLocalDateString } from '../utils/dateUtils.js';

export const VACCINATIONS_DATA = [
  { id: 'vac_bcg', category: '결핵', name: 'BCG (피내용)', timingLabel: '생후 4주 이내', startDays: 0, endDays: 28 },
  { id: 'vac_hepb_1', category: 'B형간염', name: 'B형간염 1차', timingLabel: '출생 시', startDays: 0, endDays: 7 },
  { id: 'vac_hepb_2', category: 'B형간염', name: 'B형간염 2차', timingLabel: '생후 1개월', startMonths: 1, endMonths: 2 },
  { id: 'vac_dtap_1', category: 'DTaP', name: 'DTaP 1차', timingLabel: '생후 2개월', startMonths: 2, endMonths: 3 },
  { id: 'vac_ipv_1', category: '폴리오', name: 'IPV (폴리오) 1차', timingLabel: '생후 2개월', startMonths: 2, endMonths: 3 },
  { id: 'vac_hib_1', category: '뇌수막염', name: 'Hib 1차', timingLabel: '생후 2개월', startMonths: 2, endMonths: 3 },
  { id: 'vac_pcv_1', category: '폐렴구균', name: 'PCV 1차', timingLabel: '생후 2개월', startMonths: 2, endMonths: 3 },
  { id: 'vac_rv_1', category: '로타', name: '로타바이러스 1차', timingLabel: '생후 2개월', startMonths: 2, endMonths: 3 },
  { id: 'vac_dtap_2', category: 'DTaP', name: 'DTaP 2차', timingLabel: '생후 4개월', startMonths: 4, endMonths: 5 },
  { id: 'vac_ipv_2', category: '폴리오', name: 'IPV (폴리오) 2차', timingLabel: '생후 4개월', startMonths: 4, endMonths: 5 },
  { id: 'vac_hib_2', category: '뇌수막염', name: 'Hib 2차', timingLabel: '생후 4개월', startMonths: 4, endMonths: 5 },
  { id: 'vac_pcv_2', category: '폐렴구균', name: 'PCV 2차', timingLabel: '생후 4개월', startMonths: 4, endMonths: 5 },
  { id: 'vac_rv_2', category: '로타', name: '로타바이러스 2차', timingLabel: '생후 4개월', startMonths: 4, endMonths: 5 },
  { id: 'vac_mcv_1', category: '기타접종', name: '수막구균 (MCV) 1차 (기타)', timingLabel: '선택접종', startMonths: 2, endMonths: 6 },
  { id: 'vac_hepb_3', category: 'B형간염', name: 'B형간염 3차', timingLabel: '생후 6개월', startMonths: 6, endMonths: 7 },
  { id: 'vac_dtap_3', category: 'DTaP', name: 'DTaP 3차', timingLabel: '생후 6개월', startMonths: 6, endMonths: 7 },
  { id: 'vac_ipv_3', category: '폴리오', name: 'IPV (폴리오) 3차', timingLabel: '생후 6개월', startMonths: 6, endMonths: 7 },
  { id: 'vac_hib_3', category: '뇌수막염', name: 'Hib 3차', timingLabel: '생후 6개월', startMonths: 6, endMonths: 7 },
  { id: 'vac_pcv_3', category: '폐렴구균', name: 'PCV 3차', timingLabel: '생후 6개월', startMonths: 6, endMonths: 7 },
  { id: 'vac_rv_3', category: '로타', name: '로타바이러스 3차 (5가)', timingLabel: '생후 6개월', startMonths: 6, endMonths: 8 },
  { id: 'vac_mmr_1', category: 'MMR', name: 'MMR 1차', timingLabel: '생후 12~15개월', startMonths: 12, endMonths: 15 },
  { id: 'vac_var_1', category: '수두', name: '수두 1회', timingLabel: '생후 12~15개월', startMonths: 12, endMonths: 15 },
  { id: 'vac_hib_4', category: '뇌수막염', name: 'Hib 4차 (추가)', timingLabel: '생후 12~15개월', startMonths: 12, endMonths: 15 },
  { id: 'vac_pcv_4', category: '폐렴구균', name: 'PCV 4차 (추가)', timingLabel: '생후 12~15개월', startMonths: 12, endMonths: 15 },
  { id: 'vac_hepa_1', category: 'A형간염', name: 'A형간염 1차', timingLabel: '생후 12~23개월', startMonths: 12, endMonths: 23 },
  { id: 'vac_je_1', category: '일본뇌염', name: '일본뇌염 1차', timingLabel: '생후 12~23개월', startMonths: 12, endMonths: 23 },
  { id: 'vac_dtap_4', category: 'DTaP', name: 'DTaP 4차 (추가)', timingLabel: '생후 15~18개월', startMonths: 15, endMonths: 18 },
  { id: 'vac_hepa_2', category: 'A형간염', name: 'A형간염 2차', timingLabel: '생후 18~35개월', startMonths: 18, endMonths: 35 },
  { id: 'vac_je_2', category: '일본뇌염', name: '일본뇌염 2차', timingLabel: '생후 24~35개월', startMonths: 24, endMonths: 35 },
  { id: 'vac_dtap_5', category: 'DTaP', name: 'DTaP 5차 (추가)', timingLabel: '만 4~6세', startMonths: 48, endMonths: 72 },
  { id: 'vac_ipv_4', category: '폴리오', name: 'IPV 4차 (추가)', timingLabel: '만 4~6세', startMonths: 48, endMonths: 72 },
  { id: 'vac_mmr_2', category: 'MMR', name: 'MMR 2차', timingLabel: '만 4~6세', startMonths: 48, endMonths: 72 },
];

export const CHECKUPS_DATA = [
  { id: 'chk_1', category: '건강검진', name: '영유아 건강검진 1차', timingLabel: '생후 14~35일', startDays: 14, endDays: 35 },
  { id: 'chk_2', category: '건강검진', name: '영유아 건강검진 2차', timingLabel: '생후 4~6개월', startMonths: 4, endMonths: 6 },
  { id: 'chk_3', category: '건강검진', name: '영유아 건강검진 3차', timingLabel: '생후 9~12개월', startMonths: 9, endMonths: 12 },
  { id: 'chk_4', category: '건강검진', name: '영유아 건강검진 4차', timingLabel: '생후 18~24개월', startMonths: 18, endMonths: 24 },
  { id: 'chk_5', category: '건강검진', name: '영유아 건강검진 5차', timingLabel: '생후 30~36개월', startMonths: 30, endMonths: 36 },
  { id: 'chk_6', category: '건강검진', name: '영유아 건강검진 6차', timingLabel: '생후 42~48개월', startMonths: 42, endMonths: 48 },
  { id: 'chk_7', category: '건강검진', name: '영유아 건강검진 7차', timingLabel: '생후 54~60개월', startMonths: 54, endMonths: 60 },
  { id: 'chk_8', category: '건강검진', name: '영유아 건강검진 8차', timingLabel: '생후 66~71개월', startMonths: 66, endMonths: 71 },
];

function addMonthsSafe(baseDate, months) {
  const targetYear = baseDate.getFullYear();
  const targetMonth = baseDate.getMonth() + months;
  const result = new Date(targetYear, targetMonth, baseDate.getDate());
  // 월말 보정 (예: 1월 31일 + 1개월 -> 2월 말일)
  if (result.getDate() !== baseDate.getDate()) {
    return new Date(targetYear, targetMonth + 1, 0);
  }
  return result;
}

function addDaysSafe(baseDate, days) {
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + days);
}

/**
 * 아기 생년월일과 완료 기록을 기준으로 권장 시작일·마감일·D-Day·상태를 계산합니다.
 */
export function computeScheduleItemStatus(item, birthDateYmd, record = null, now = new Date()) {
  const birth = parseLocalDate(birthDateYmd);
  if (!birth) {
    return {
      ...item,
      completed: Boolean(record?.completed),
      completedDate: record?.completedDate || '',
      memo: record?.memo || '',
      startDate: '',
      dueDate: '',
      daysToStart: null,
      isAvailableNow: false,
      dDay: null,
      dDayLabel: '-',
      status: record?.completed ? 'completed' : 'future',
    };
  }

  const startDateObj =
    item.startDays !== undefined
      ? addDaysSafe(birth, item.startDays)
      : addMonthsSafe(birth, item.startMonths || 0);
  const dueDateObj =
    item.endDays !== undefined
      ? addDaysSafe(birth, item.endDays)
      : addMonthsSafe(birth, item.endMonths || 0);

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysToDue = Math.round((dueDateObj.getTime() - today.getTime()) / 86400000);
  const daysToStart = Math.round((startDateObj.getTime() - today.getTime()) / 86400000);

  const completed = Boolean(record?.completed);
  const isAvailableNow = !completed && daysToStart <= 0 && daysToDue >= 0;
  let status = 'future';
  let dDayLabel = '';

  if (completed) {
    status = 'completed';
    dDayLabel = '완료';
  } else if (daysToDue < 0) {
    status = 'overdue';
    dDayLabel = `D+${Math.abs(daysToDue)}`;
  } else if (daysToStart > 0) {
    status = daysToStart <= 14 ? 'upcoming' : 'future';
    dDayLabel = `시작 D-${daysToStart}`;
  } else if (daysToDue === 0) {
    status = 'due_now';
    dDayLabel = 'D-Day';
  } else if (daysToDue <= 30) {
    status = 'upcoming';
    dDayLabel = `D-${daysToDue}`;
  } else {
    status = 'due_now';
    dDayLabel = `D-${daysToDue}`;
  }

  return {
    ...item,
    completed,
    completedDate: record?.completedDate || '',
    memo: record?.memo || '',
    startDate: toLocalDateString(startDateObj),
    dueDate: toLocalDateString(dueDateObj),
    daysToStart,
    isAvailableNow,
    dDay: daysToDue,
    dDayLabel,
    status,
  };
}
