import assert from 'node:assert/strict';

// Lightweight in-memory localStorage mock for Node ESM
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
};

const { parseNaturalInput } = await import('../src/services/voiceParser.js');
const {
  calculateBabyAge,
  computeFeedingIntervals,
  expandEventDateStrings,
} = await import('../src/utils/dateUtils.js');
const {
  generateInviteCode,
  normalizeInviteCode,
  isValidInviteCodeFormat,
} = await import('../src/services/inviteUtils.js');
const {
  VACCINATIONS_DATA,
  CHECKUPS_DATA,
  computeScheduleItemStatus,
} = await import('../src/data/koreanHealthSchedule.js');
const storage = await import('../src/services/storageService.js');

const fixedNow = new Date(2026, 11, 19, 21, 0, 0); // 2026-12-19 21:00:00 local
const sampleMembers = [
  { id: 'mem_mom', name: '엄마' },
  { id: 'mem_dad', name: '아빠' },
  { id: 'mem_baby', name: '아기' },
];

console.log('1) Voice parser — 5 required prompt examples');
{
  const r1 = parseNaturalInput('왼쪽 모유 15분 먹었어', { now: fixedNow, members: sampleMembers });
  assert.equal(r1.intent, 'feeding');
  assert.equal(r1.data.type, 'breast_left');
  assert.equal(r1.data.durationMinutes, 15);

  const rTimerStartL = parseNaturalInput('왼쪽 모유수유 시작해', { now: fixedNow, members: sampleMembers });
  assert.equal(rTimerStartL.intent, 'timer_start');
  assert.equal(rTimerStartL.data.type, 'breast_left');

  const rTimerStartR = parseNaturalInput('오른쪽 모유 시작', { now: fixedNow, members: sampleMembers });
  assert.equal(rTimerStartR.intent, 'timer_start');
  assert.equal(rTimerStartR.data.type, 'breast_right');

  const rTimerStop1 = parseNaturalInput('모유수유 끝났어', { now: fixedNow, members: sampleMembers });
  assert.equal(rTimerStop1.intent, 'timer_stop');

  const rTimerStop2 = parseNaturalInput('끝났어', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rTimerStop2.intent, 'timer_stop');

  for (const phrase of [
    '방금 끝났어',
    '이제 다 먹었어',
    '끝났다',
    '끝내줘',
    '그만해',
    '타이머 꺼줘',
    '측정 종료',
    '측정 끝',
    '모유수유 다 했어',
    '모유수유 끝났어!',
    '모유수유 끈났어',
  ]) {
    const res = parseNaturalInput(phrase, { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
    assert.equal(res.intent, 'timer_stop', `Expected timer_stop for: ${phrase}, got ${res.intent}`);
  }

  const rTimerSwitchRight = parseNaturalInput('오른쪽으로 바꿔', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rTimerSwitchRight.intent, 'timer_switch');
  assert.equal(rTimerSwitchRight.data.type, 'breast_right');

  const rTimerSwitchToggle = parseNaturalInput('반대쪽', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rTimerSwitchToggle.intent, 'timer_switch');
  assert.equal(rTimerSwitchToggle.data.type, 'toggle');

  const rCalCancelWhileTimer = parseNaturalInput('12월 21일 일정 취소', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rCalCancelWhileTimer.intent, 'calendar');

  const rDiaperWhileTimer = parseNaturalInput('방금 응가했어', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rDiaperWhileTimer.intent, 'diaper');

  const rFormulaWhileTimer = parseNaturalInput('분유 120미리', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rFormulaWhileTimer.intent, 'feeding');
  assert.equal(rFormulaWhileTimer.data.type, 'formula');

  const rTimerCancel = parseNaturalInput('모유 타이머 취소해줘', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rTimerCancel.intent, 'timer_cancel');

  const rFeedWithDurStop = parseNaturalInput('왼쪽 모유 15분 다 먹었어', { now: fixedNow, members: sampleMembers, hasActiveTimer: true });
  assert.equal(rFeedWithDurStop.intent, 'feeding');
  assert.equal(rFeedWithDurStop.data.durationMinutes, 15);

  const r2 = parseNaturalInput('분유 120미리 10분 동안 먹임', { now: fixedNow, members: sampleMembers });
  assert.equal(r2.intent, 'feeding');
  assert.equal(r2.data.type, 'formula');
  assert.equal(r2.data.amountMl, 120);
  assert.equal(r2.data.durationMinutes, 10);

  const r3 = parseNaturalInput('방금 응가했어', { now: fixedNow, members: sampleMembers });
  assert.equal(r3.intent, 'diaper');
  assert.equal(r3.data.type, 'poop');
  assert.equal(r3.data.amount, '보통');

  const r3Many = parseNaturalInput('방금 응가 많이 했어', { now: fixedNow, members: sampleMembers });
  assert.equal(r3Many.intent, 'diaper');
  assert.equal(r3Many.data.amount, '많음');
  assert.ok(r3Many.summary.includes('양 많음'));

  const r3Little = parseNaturalInput('응가 조금 황금변', { now: fixedNow, members: sampleMembers });
  assert.equal(r3Little.intent, 'diaper');
  assert.equal(r3Little.data.condition, '황금변');
  assert.equal(r3Little.data.amount, '적음');
  assert.ok(r3Little.summary.includes('양 적음'));

  const r4 = parseNaturalInput('12월 21일 아빠 스키캠프', { now: fixedNow, members: sampleMembers });
  assert.equal(r4.intent, 'calendar');
  assert.equal(r4.data.date, '2026-12-21');
  assert.equal(r4.data.endDate, '');
  assert.ok(r4.data.memberNames.includes('아빠'));
  assert.ok(r4.data.memberIds.includes('mem_dad'));
  assert.ok(r4.data.title.includes('스키캠프'));

  const rRangeSameMonth = parseNaturalInput('12월 21일부터 23일까지 아빠 스키캠프', { now: fixedNow, members: sampleMembers });
  assert.equal(rRangeSameMonth.intent, 'calendar');
  assert.equal(rRangeSameMonth.data.date, '2026-12-21');
  assert.equal(rRangeSameMonth.data.endDate, '2026-12-23');
  assert.equal(rRangeSameMonth.data.title, '아빠 스키캠프');
  assert.ok(rRangeSameMonth.data.memberNames.includes('아빠'));
  assert.ok(rRangeSameMonth.summary.includes('2026-12-21 ~ 2026-12-23'));

  const rRangeTilde = parseNaturalInput('12월 21일~23일 가족 여행', { now: fixedNow, members: sampleMembers });
  assert.equal(rRangeTilde.intent, 'calendar');
  assert.equal(rRangeTilde.data.date, '2026-12-21');
  assert.equal(rRangeTilde.data.endDate, '2026-12-23');

  const rRangeCrossYear = parseNaturalInput('12월 29일부터 1월 2일까지 연말 여행', { now: fixedNow, members: sampleMembers });
  assert.equal(rRangeCrossYear.intent, 'calendar');
  assert.equal(rRangeCrossYear.data.date, '2026-12-29');
  assert.equal(rRangeCrossYear.data.endDate, '2027-01-02');

  const rRangeNights = parseNaturalInput('12월 21일부터 2박 3일 캠핑', { now: fixedNow, members: sampleMembers });
  assert.equal(rRangeNights.intent, 'calendar');
  assert.equal(rRangeNights.data.date, '2026-12-21');
  assert.equal(rRangeNights.data.endDate, '2026-12-23');

  // STT / natural spoken Korean variants
  for (const phrase of [
    '12월 21일부터 12월 23일까지 아빠 스키캠프',
    '12월 21일부터, 12월 23일까지 아빠 스키캠프',
    '12월 21일 12월 23일까지 아빠 스키캠프',
    '12월 21일 23일까지 아빠 스키캠프',
    '12/21~12/23 아빠 스키캠프',
    '12월 이십일일부터 십이월 이십삼일까지 아빠 스키캠프',
  ]) {
    const res = parseNaturalInput(phrase, { now: fixedNow, members: sampleMembers });
    assert.equal(res.intent, 'calendar', `Failed intent for: ${phrase}`);
    assert.equal(res.data.date, '2026-12-21', `Failed start date for: ${phrase}`);
    assert.equal(res.data.endDate, '2026-12-23', `Failed end date for: ${phrase}`);
    assert.ok(res.data.title.includes('스키캠프'), `Failed title for: ${phrase} -> ${res.data.title}`);
  }

  assert.deepEqual(
    expandEventDateStrings({ date: '2026-12-21', endDate: '2026-12-23' }),
    ['2026-12-21', '2026-12-22', '2026-12-23']
  );

  const r5 = parseNaturalInput('오늘 첫 뒤집기 성공', { now: fixedNow, members: sampleMembers });
  assert.equal(r5.intent, 'milestone');
  assert.equal(r5.data.date, '2026-12-19');
  assert.ok(r5.data.title.includes('첫 뒤집기'));
}

console.log('2) Invite code utils — 500 codes exclude 0, O, 1, I, L');
{
  for (let i = 0; i < 500; i += 1) {
    const code = generateInviteCode(6);
    assert.equal(code.length, 6);
    assert.ok(isValidInviteCodeFormat(code), `Invalid code generated: ${code}`);
    assert.ok(!/[0O1IL]/.test(code), `Forbidden char in code: ${code}`);
  }
  assert.equal(normalizeInviteCode(' a7k-9m3 '), 'A7K9M3');
  assert.equal(isValidInviteCodeFormat('A7K9M3'), true);
  assert.equal(isValidInviteCodeFormat('A0K9M3'), false);
  assert.equal(isValidInviteCodeFormat('AOK9M3'), false);
  assert.equal(isValidInviteCodeFormat('A1K9M3'), false);
  assert.equal(isValidInviteCodeFormat('AIK9M3'), false);
  assert.equal(isValidInviteCodeFormat('ALK9M3'), false);
}

console.log('3) Korean health schedule — vaccinations & checkups D-Day');
{
  assert.ok(VACCINATIONS_DATA.length >= 25);
  assert.equal(CHECKUPS_DATA.length, 8);
  const bcg = computeScheduleItemStatus(VACCINATIONS_DATA[0], '2026-12-01', null, new Date(2026, 11, 19));
  assert.equal(bcg.startDate, '2026-12-01');
  assert.equal(bcg.dueDate, '2026-12-29');
  assert.equal(bcg.isAvailableNow, true);
  assert.equal(bcg.dDay, 10);
  assert.equal(bcg.status, 'upcoming');
  assert.equal(bcg.dDayLabel, 'D-10');

  const hepb3Meta = VACCINATIONS_DATA.find((v) => v.id === 'vac_hepb_3');
  const hepb3 = computeScheduleItemStatus(hepb3Meta, '2026-12-01', null, new Date(2026, 11, 19));
  assert.equal(hepb3.startDate, '2027-06-01');
  assert.equal(hepb3.dueDate, '2027-07-01');
  assert.equal(hepb3.isAvailableNow, false);
  assert.ok(hepb3.daysToStart > 0);
  assert.ok(hepb3.dDayLabel.startsWith('시작 D-'));

  const chk2 = computeScheduleItemStatus(CHECKUPS_DATA[1], '2026-07-27', null, new Date(2026, 11, 19));
  assert.equal(chk2.startDate, '2026-11-27');
  assert.equal(chk2.dueDate, '2027-01-27');
  assert.equal(chk2.isAvailableNow, true);
  assert.ok(chk2.daysToStart <= 0);

  const done = computeScheduleItemStatus(
    VACCINATIONS_DATA[0],
    '2026-12-01',
    { completed: true, completedDate: '2026-12-10' },
    new Date(2026, 11, 19)
  );
  assert.equal(done.status, 'completed');
  assert.equal(done.dDayLabel, '완료');
}

console.log('4) dateUtils — calculateBabyAge & computeFeedingIntervals');
{
  const sameDay = calculateBabyAge('2026-12-19', new Date(2026, 11, 19));
  assert.equal(sameDay.dPlus, 1);
  assert.equal(sameDay.label, 'D+1');

  const hundred = calculateBabyAge('2026-09-11', new Date(2026, 11, 19));
  assert.equal(hundred.dPlus, 100);
  assert.equal(hundred.months, 3);
  assert.equal(hundred.remainingDays, 8);

  const feedings = [
    { id: 'f1', startedAt: new Date(2026, 11, 18, 22, 30).toISOString() },
    { id: 'f2', startedAt: new Date(2026, 11, 19, 1, 30).toISOString() },
    { id: 'f3', startedAt: new Date(2026, 11, 19, 5, 0).toISOString() },
  ];
  const { intervalMinutesMap, averageIntervalMinutes, lastFeeding } = computeFeedingIntervals(feedings);
  assert.equal(intervalMinutesMap.f1, null);
  assert.equal(intervalMinutesMap.f2, 180);
  assert.equal(intervalMinutesMap.f3, 210);
  assert.equal(averageIntervalMinutes, 195);
  assert.equal(lastFeeding.id, 'f3');
}

console.log('5) storageService — CRUD, vaccinations, legacy detection, backup round-trip');
{
  storage.resetAllData();
  storage.configureStorageContext({ mode: 'local' });

  // Simulate legacy 도담노트 localStorage entry
  globalThis.localStorage.setItem(
    storage.LEGACY_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      family: { id: 'fam_legacy', name: '옛날 가족' },
      babies: [{ id: 'baby_1', familyId: 'fam_legacy', name: '하은', birthDate: '2026-10-01' }],
      members: [{ id: 'mem_1', familyId: 'fam_legacy', name: '엄마', color: '#F48C72' }],
      feedings: [{ id: 'f_old', familyId: 'fam_legacy', babyId: 'baby_1', author: '엄마', type: 'formula', amountMl: 100, startedAt: fixedNow.toISOString() }],
      diapers: [],
      milestones: [],
      calendarEvents: [],
    })
  );
  const legacy = storage.getLocalLegacyDataSummary();
  assert.equal(legacy.hasData, true);
  assert.equal(legacy.babiesCount, 1);
  assert.equal(legacy.logsCount, 1);

  // Onboarding fresh 보금자리
  storage.resetAllData();
  const st = storage.initializeFamily({
    familyName: '우리 보금자리',
    babyInput: { name: '서준', birthDate: '2026-10-01', gender: 'boy' },
  });
  const familyId = st.family.id;
  const babyId = st.activeBabyId;

  const fRes = storage.addFeeding({ type: 'formula', amountMl: 120, durationMinutes: 10 });
  assert.equal(fRes.record.familyId, familyId);
  assert.equal(fRes.record.babyId, babyId);
  assert.equal(fRes.record.kind, 'feeding');

  const dRes = storage.addDiaper({ condition: '황금변', amount: '많음' });
  assert.equal(dRes.record.kind, 'diaper');
  assert.equal(dRes.record.amount, '많음');

  const dUpd = storage.updateDiaper(dRes.record.id, { amount: '적음' });
  assert.equal(dUpd.record.amount, '적음');

  const eRes = storage.addCalendarEvent({
    title: '아빠 스키캠프',
    date: '2026-12-21',
    endDate: '2026-12-23',
  });
  assert.equal(eRes.record.date, '2026-12-21');
  assert.equal(eRes.record.endDate, '2026-12-23');
  const eUpd = storage.updateCalendarEvent(eRes.record.id, { endDate: '2026-12-24' });
  assert.equal(eUpd.record.endDate, '2026-12-24');

  const vRes = storage.toggleVaccinationRecord({
    babyId,
    scheduleId: 'vac_bcg',
    completed: true,
    completedDate: '2026-10-20',
  });
  assert.equal(vRes.vaccinations.length, 1);
  assert.equal(vRes.vaccinations[0].completed, true);

  const backupJson = storage.exportBackupJson();
  assert.ok(backupJson.includes('"app": "bogeumjari"'));
  storage.resetAllData();
  const restored = storage.importBackupJson(backupJson);
  assert.equal(restored.family.id, familyId);
  assert.equal(restored.vaccinations.length, 1);
  assert.equal(restored.feedings.length, 1);
  assert.equal(restored.diapers.length, 1);
}

console.log('ALL SMOKE TESTS PASSED!');
