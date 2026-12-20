/**
 * 데이터 저장소 추상화 레이어 (보금자리)
 * - Firebase 설정 완료 & 로그인 시 (100% 무료 Spark 플랜 지원): Firestore 실시간 동기화(onSnapshot)
 *   * users/{uid}: { displayName, familyId, role }
 *   * invites/{code}: { familyId, createdBy, expiresAt } (24시간 뒤 만료)
 *   * families/{familyId}: { name, ownerUid, memberUids: [uid...], members: { [uid]: { role, joinedAt, ... } } }
 *   * families/{familyId}/babies | logs | events | milestones | vaccinations | albums
 *   * 추억 앨범: 유료 Storage 없이 자동 압축 JPEG Data URL로 Firestore 문서에 안전하게 저장
 * - Firebase 미설정(또는 로컬 체험 모드) 시: 브라우저 localStorage로 동일 API 동작
 */

import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
} from 'firebase/firestore';
import { createId } from '../utils/idUtils.js';
import { toLocalDateString } from '../utils/dateUtils.js';
import { getFirebaseInstances } from './firebase.js';
import {
  generateInviteCode,
  isValidInviteCodeFormat,
  normalizeInviteCode,
} from './inviteUtils.js';

export const STORAGE_KEY = 'bogeumjari_family_app_v1';
export const LEGACY_STORAGE_KEY = 'dodam_family_app_v1';
export const SCHEMA_VERSION = 1;

export const PRESET_MEMBER_COLORS = [
  '#F48C72', // 피치 코랄
  '#6EB5FF', // 스카이 블루
  '#F6C85F', // 버터 옐로우
  '#7CC4A6', // 세이지 그린
  '#A78BFA', // 라벤더
  '#F472B6', // 로즈 핑크
  '#FB923C', // 웜 오렌지
  '#94A3B8', // 소프트 슬레이트
];

export const DEFAULT_BABY_COLORS = ['#F48C72', '#6EB5FF', '#7CC4A6', '#A78BFA'];

/* ==================== 활성 실행 컨텍스트 (local vs firebase) ==================== */

let runtimeContext = {
  mode: 'local', // 'local' | 'firebase'
  familyId: null,
  uid: null,
  activeBabyId: null,
  activeAuthorName: '가족',
  activeAuthorMemberId: null,
};

let storageErrorHandler = null;

export function setStorageErrorHandler(fn) {
  storageErrorHandler = typeof fn === 'function' ? fn : null;
}

function reportWriteError(actionLabel, err) {
  console.warn(`${actionLabel} 오류:`, err);
  if (storageErrorHandler) {
    storageErrorHandler(actionLabel, err);
  }
}

export function configureStorageContext(patch = {}) {
  runtimeContext = { ...runtimeContext, ...patch };
}

export function getStorageContext() {
  return runtimeContext;
}

/**
 * 진행 중인 Firestore 쓰기가 서버/로컬 큐에 완전히 반영될 때까지 대기합니다 (최대 timeoutMs).
 */
export async function flushPendingWrites(timeoutMs = 2200) {
  if (!isFirebaseMode()) return;
  const instances = getFirebaseInstances();
  if (!instances?.db) return;
  let timerId = null;
  try {
    await Promise.race([
      waitForPendingWrites(instances.db),
      new Promise((resolve) => {
        timerId = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    // ignore flush errors
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

export function createEmptyState() {
  return {
    version: SCHEMA_VERSION,
    family: null,
    babies: [],
    activeBabyId: null,
    members: [],
    activeAuthorId: null,
    feedings: [],
    diapers: [],
    milestones: [],
    calendarEvents: [],
    vaccinations: [],
    albums: [],
    activeTimer: null,
  };
}

function getStorage() {
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return createEmptyState();
  const base = createEmptyState();
  const state = {
    ...base,
    ...raw,
    version: SCHEMA_VERSION,
    babies: Array.isArray(raw.babies) ? raw.babies : [],
    members: Array.isArray(raw.members) ? raw.members : [],
    feedings: Array.isArray(raw.feedings) ? raw.feedings : [],
    diapers: Array.isArray(raw.diapers) ? raw.diapers : [],
    milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
    calendarEvents: Array.isArray(raw.calendarEvents) ? raw.calendarEvents : [],
    vaccinations: Array.isArray(raw.vaccinations) ? raw.vaccinations : [],
    albums: Array.isArray(raw.albums) ? raw.albums : [],
    activeTimer: raw.activeTimer && typeof raw.activeTimer === 'object' ? raw.activeTimer : null,
  };

  if (state.babies.length > 0 && !state.babies.some((b) => b.id === state.activeBabyId)) {
    state.activeBabyId = state.babies[0].id;
  } else if (state.babies.length === 0) {
    state.activeBabyId = null;
  }

  if (state.members.length > 0 && !state.members.some((m) => m.id === state.activeAuthorId)) {
    state.activeAuthorId = state.members[0].id;
  } else if (state.members.length === 0) {
    state.activeAuthorId = null;
  }

  return state;
}

/* ==================== 로컬 저장소 기본 로드/저장 & 레거시 감지 ==================== */

export function loadAppState() {
  const storage = getStorage();
  if (!storage) return createEmptyState();
  try {
    let raw = storage.getItem(STORAGE_KEY);
    // 기존 도담노트(localStorage) 데이터 자동 승계
    if (!raw) {
      raw = storage.getItem(LEGACY_STORAGE_KEY);
    }
    if (!raw) return createEmptyState();
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    console.warn('저장된 데이터를 불러오는 중 오류가 발생했습니다:', err);
    return createEmptyState();
  }
}

export function saveAppState(state) {
  const normalized = normalizeState(state);
  const storage = getStorage();
  if (storage) {
    storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function resetAllData() {
  const storage = getStorage();
  if (storage) {
    storage.removeItem(STORAGE_KEY);
    storage.removeItem(LEGACY_STORAGE_KEY);
  }
  return createEmptyState();
}

/**
 * Firebase 최초 가족 생성 시 이관할 기존 localStorage 데이터가 있는지 확인합니다.
 */
export function getLocalLegacyDataSummary() {
  const storage = getStorage();
  if (!storage) {
    return { hasData: false, babiesCount: 0, logsCount: 0, milestonesCount: 0, eventsCount: 0, rawState: null };
  }
  try {
    const rawStr = storage.getItem(STORAGE_KEY) || storage.getItem(LEGACY_STORAGE_KEY);
    if (!rawStr) {
      return { hasData: false, babiesCount: 0, logsCount: 0, milestonesCount: 0, eventsCount: 0, rawState: null };
    }
    const rawState = normalizeState(JSON.parse(rawStr));
    const babiesCount = rawState.babies.length;
    const logsCount = rawState.feedings.length + rawState.diapers.length;
    const milestonesCount = rawState.milestones.length;
    const eventsCount = rawState.calendarEvents.length;
    const hasData = babiesCount > 0 || logsCount > 0 || milestonesCount > 0 || eventsCount > 0;
    return { hasData, babiesCount, logsCount, milestonesCount, eventsCount, rawState };
  } catch {
    return { hasData: false, babiesCount: 0, logsCount: 0, milestonesCount: 0, eventsCount: 0, rawState: null };
  }
}

function getLocalActiveTimerKey(familyId) {
  return `bogeumjari_timer_${familyId || 'local'}`;
}

export function loadLocalTimer(familyId) {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(getLocalActiveTimerKey(familyId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalTimer(familyId, timer) {
  const storage = getStorage();
  if (!storage) return;
  if (!timer) {
    storage.removeItem(getLocalActiveTimerKey(familyId));
  } else {
    storage.setItem(getLocalActiveTimerKey(familyId), JSON.stringify(timer));
  }
}

/* ==================== 이미지 압축 유틸 (추억 앨범 Storage 업로드용) ==================== */

async function compressImageToJpeg(file, maxEdge = 1600, quality = 0.85) {
  if (typeof document === 'undefined' || !file) return file;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          const ratio = Math.min(maxEdge / width, maxEdge / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: file, dataUrl: String(reader.result) });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({ blob: file, dataUrl });
            } else {
              resolve({ blob, dataUrl });
            }
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => reject(new Error('이미지 파일을 읽을 수 없습니다.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

/* ==================== Firebase 헬퍼 ==================== */

function toIsoSafe(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val?.toDate === 'function') return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function stripUndefined(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function resolveAuthorInfo(state, overrideAuthor, overrideAuthorMemberId) {
  if (isFirebaseMode()) {
    return {
      author: overrideAuthor || runtimeContext.activeAuthorName || '가족',
      authorMemberId: overrideAuthorMemberId || runtimeContext.activeAuthorMemberId || runtimeContext.uid || null,
    };
  }
  const matchedMember = overrideAuthorMemberId
    ? state.members.find((m) => m.id === overrideAuthorMemberId)
    : state.members.find((m) => m.id === state.activeAuthorId);
  return {
    author: overrideAuthor || matchedMember?.name || '가족',
    authorMemberId: overrideAuthorMemberId || matchedMember?.id || null,
  };
}

function isFirebaseMode() {
  return runtimeContext.mode === 'firebase' && Boolean(runtimeContext.familyId) && Boolean(getFirebaseInstances());
}

function ensureFamilyId(state) {
  if (isFirebaseMode()) return runtimeContext.familyId;
  return state?.family?.id || createId('fam');
}

function buildMembersListFromFamilyDoc(familyId, familyDocData) {
  const list = [];
  const authNames = new Set();
  const memberMap = familyDocData?.members || {};
  for (const [uid, info] of Object.entries(memberMap)) {
    const roleName = info?.role || info?.displayName || '가족';
    authNames.add(roleName);
    list.push({
      id: uid,
      uid,
      familyId,
      name: roleName,
      role: info?.role || 'family',
      displayName: info?.displayName || '',
      color: info?.color || PRESET_MEMBER_COLORS[list.length % PRESET_MEMBER_COLORS.length],
      joinedAt: toIsoSafe(info?.joinedAt),
      isAuthMember: true,
    });
  }
  const customMembers = Array.isArray(familyDocData?.customMembers) ? familyDocData.customMembers : [];
  for (const cm of customMembers) {
    // 배우자가 이미 해당 호칭(예: '엄마')으로 Google 합류한 경우 중복 보조 태그 숨김
    if (cm?.name && authNames.has(cm.name)) continue;
    list.push({ ...cm, familyId, isAuthMember: false });
  }
  return list;
}

/* ==================== Firebase 가족 생성 / 초대 코드 / 합류 / 실시간 구독 ==================== */

async function commitOperationsInBatches(db, ops) {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + CHUNK)) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data, op.options || {});
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

/**
 * [새 가족 시작하기]
 * families/{familyId}, users/{uid}, 첫 아기 문서(또는 기존 localStorage 데이터 마이그레이션)를 생성합니다.
 */
export async function createNewFamily({
  uid,
  displayName = '',
  role = '엄마',
  familyName = '',
  babyInput,
  migrateLocal = false,
}) {
  const instances = getFirebaseInstances();
  if (!instances) {
    throw new Error('Firebase 설정이 완료되지 않았습니다.');
  }
  const { db } = instances;
  const nowIso = new Date().toISOString();
  const familyId = createId('fam');

  const legacySummary = migrateLocal ? getLocalLegacyDataSummary() : { hasData: false, rawState: null };
  const legacy = legacySummary.hasData ? legacySummary.rawState : null;

  const trimmedRole = (role || '엄마').trim();
  const finalBabyName = (babyInput?.name || legacy?.babies?.[0]?.name || '아기').trim();
  const finalFamilyName =
    (familyName || '').trim() ||
    (legacy?.family?.name || '') ||
    `${finalBabyName}네 보금자리`;

  // 기본 구성원 중 현재 본인 역할과 중복되지 않는 항목만 보조 태그로 보관
  const defaultCustomMembers = [];
  if (trimmedRole !== '엄마') {
    defaultCustomMembers.push({ id: createId('mem'), name: '엄마', role: 'mom', color: '#F48C72', createdAt: nowIso });
  }
  if (trimmedRole !== '아빠') {
    defaultCustomMembers.push({ id: createId('mem'), name: '아빠', role: 'dad', color: '#6EB5FF', createdAt: nowIso });
  }
  defaultCustomMembers.push({ id: createId('mem'), name: '아기', role: 'baby', color: '#F6C85F', createdAt: nowIso });

  const customMembers =
    legacy && Array.isArray(legacy.members) && legacy.members.length > 0
      ? legacy.members.filter((m) => m.name !== trimmedRole).map((m) => ({
          id: m.id || createId('mem'),
          name: m.name,
          role: m.role || 'family',
          color: m.color || '#7CC4A6',
          createdAt: m.createdAt || nowIso,
        }))
      : defaultCustomMembers;

  // 1단계: families/{familyId} 루트 문서를 먼저 커밋
  // (Firestore 보안 규칙의 하위 컬렉션 exists() 검사가 배치 이전 상태를 보므로 분리 필수)
  await setDoc(doc(db, 'families', familyId), {
    name: finalFamilyName,
    ownerUid: uid,
    memberUids: [uid],
    members: {
      [uid]: {
        role: trimmedRole,
        displayName: displayName || trimmedRole,
        color: trimmedRole === '아빠' ? '#6EB5FF' : '#F48C72',
        joinedAt: nowIso,
      },
    },
    customMembers,
    activeInviteCode: null,
    activeInviteExpiresAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  // 2단계: 하위 컬렉션 문서(아기 프로필 및 기존 localStorage 이관 데이터) 일괄 커밋
  const subOps = [];

  if (legacy && legacy.babies.length > 0) {
    // 기존 localStorage 데이터 일괄 이관
    for (const b of legacy.babies) {
      subOps.push({
        type: 'set',
        ref: doc(db, 'families', familyId, 'babies', b.id || createId('baby')),
        data: stripUndefined({ ...b, familyId, updatedAt: nowIso }),
      });
    }
    for (const f of legacy.feedings) {
      const id = f.id || createId('feed');
      subOps.push({
        type: 'set',
        ref: doc(db, 'families', familyId, 'logs', id),
        data: stripUndefined({ ...f, id, familyId, kind: 'feeding', updatedAt: nowIso }),
      });
    }
    for (const d of legacy.diapers) {
      const id = d.id || createId('diap');
      subOps.push({
        type: 'set',
        ref: doc(db, 'families', familyId, 'logs', id),
        data: stripUndefined({ ...d, id, familyId, kind: 'diaper', updatedAt: nowIso }),
      });
    }
    for (const m of legacy.milestones) {
      const id = m.id || createId('mile');
      subOps.push({
        type: 'set',
        ref: doc(db, 'families', familyId, 'milestones', id),
        data: stripUndefined({ ...m, id, familyId, updatedAt: nowIso }),
      });
    }
    for (const evt of legacy.calendarEvents) {
      const id = evt.id || createId('evt');
      subOps.push({
        type: 'set',
        ref: doc(db, 'families', familyId, 'events', id),
        data: stripUndefined({ ...evt, id, familyId, updatedAt: nowIso }),
      });
    }
    for (const v of legacy.vaccinations || []) {
      const id = v.id || createId('vacrec');
      subOps.push({
        type: 'set',
        ref: doc(db, 'families', familyId, 'vaccinations', id),
        data: stripUndefined({ ...v, id, familyId, updatedAt: nowIso }),
      });
    }
  } else {
    const babyId = createId('baby');
    subOps.push({
      type: 'set',
      ref: doc(db, 'families', familyId, 'babies', babyId),
      data: {
        id: babyId,
        familyId,
        name: finalBabyName,
        birthDate: babyInput?.birthDate || toLocalDateString(),
        gender: babyInput?.gender || 'unknown',
        birthTime: babyInput?.birthTime || '',
        birthWeightKg:
          babyInput?.birthWeightKg !== '' &&
          babyInput?.birthWeightKg !== null &&
          babyInput?.birthWeightKg !== undefined
            ? Number(babyInput.birthWeightKg)
            : null,
        themeColor: DEFAULT_BABY_COLORS[0],
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    });
  }

  await commitOperationsInBatches(db, subOps);

  // 3단계: 가족 문서와 첫 아기 문서가 모두 준비된 뒤 users/{uid}.familyId 기록
  await setDoc(
    doc(db, 'users', uid),
    {
      displayName: displayName || trimmedRole,
      familyId,
      role: trimmedRole,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  // 이관 완료 시 중복 이관 방지를 위해 로컬 데이터 정리
  if (migrateLocal && legacy) {
    resetAllData();
  }

  return { familyId };
}

/**
 * 6자리 초대 코드 발급 / 재발급 (24시간 유효, 기존 코드 삭제)
 */
export async function createOrRegenerateInviteCode({ familyId, uid, previousCode = null }) {
  const instances = getFirebaseInstances();
  if (!instances) throw new Error('Firebase 설정이 완료되지 않았습니다.');
  const { db } = instances;

  const code = generateInviteCode(6);
  const nowMs = Date.now();
  const expiresAtDate = new Date(nowMs + 24 * 60 * 60 * 1000);
  const expiresAtIso = expiresAtDate.toISOString();
  const nowIso = new Date(nowMs).toISOString();

  const batch = writeBatch(db);
  batch.set(doc(db, 'invites', code), {
    familyId,
    createdBy: uid,
    createdAt: Timestamp.fromMillis(nowMs),
    expiresAt: Timestamp.fromDate(expiresAtDate),
  });
  batch.update(doc(db, 'families', familyId), {
    activeInviteCode: code,
    activeInviteExpiresAt: expiresAtIso,
    updatedAt: nowIso,
  });

  await batch.commit();

  // 이전 초대 코드는 새 코드 발급이 성공한 뒤 안전하게 정리
  if (previousCode && previousCode !== code) {
    try {
      await deleteDoc(doc(db, 'invites', previousCode));
    } catch {
      // 이미 삭제되었거나 권한이 없는 경우 무시
    }
  }
  return { code, expiresAtIso };
}

/**
 * 6자리 초대 코드 단건 검증 및 가족 합류 (Batch Write)
 */
export async function joinFamilyWithInviteCode({ code, uid, displayName = '', role = '아빠' }) {
  const instances = getFirebaseInstances();
  if (!instances) throw new Error('Firebase 설정이 완료되지 않았습니다.');
  const { db } = instances;

  const normalized = normalizeInviteCode(code);
  if (!isValidInviteCodeFormat(normalized)) {
    throw new Error('올바른 6자리 초대 코드를 입력해 주세요. (0, O, 1, I, L 제외)');
  }

  // 목록 탐색(list) 없이 단건 getDoc으로만 검증
  const inviteSnap = await getDoc(doc(db, 'invites', normalized));
  if (!inviteSnap.exists()) {
    throw new Error('존재하지 않거나 이미 폐기된 초대 코드입니다.');
  }

  const inviteData = inviteSnap.data();
  const expiresMs =
    typeof inviteData.expiresAt?.toMillis === 'function'
      ? inviteData.expiresAt.toMillis()
      : new Date(inviteData.expiresAt).getTime();

  if (!expiresMs || expiresMs <= Date.now()) {
    throw new Error('만료된 초대 코드입니다. 배우자에게 새 코드를 발급해 달라고 요청해 주세요.');
  }

  const familyId = inviteData.familyId;
  const nowIso = new Date().toISOString();
  const trimmedRole = (role || '아빠').trim();
  const color = trimmedRole === '엄마' ? '#F48C72' : trimmedRole === '아빠' ? '#6EB5FF' : '#7CC4A6';

  const batch = writeBatch(db);
  batch.update(doc(db, 'families', familyId), {
    memberUids: arrayUnion(uid),
    [`members.${uid}`]: {
      role: trimmedRole,
      displayName: displayName || trimmedRole,
      color,
      joinedAt: nowIso,
    },
    lastJoinedInviteCode: normalized,
    updatedAt: nowIso,
  });
  batch.set(
    doc(db, 'users', uid),
    {
      displayName: displayName || trimmedRole,
      familyId,
      role: trimmedRole,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  await batch.commit();
  return { familyId };
}

/**
 * Firestore 실시간 구독(onSnapshot): families/{familyId} 및 모든 하위 컬렉션
 */
export function subscribeFamilyData(familyId, onStateUpdate, onError) {
  const instances = getFirebaseInstances();
  if (!instances || !familyId) return () => {};
  const { db } = instances;

  const snapshotStore = {
    family: null,
    babies: [],
    feedings: [],
    diapers: [],
    calendarEvents: [],
    milestones: [],
    vaccinations: [],
    albums: [],
    members: [],
  };

  let familyLoaded = false;
  let babiesLoaded = false;
  const emit = () => {
    onStateUpdate({
      family: snapshotStore.family,
      babies: snapshotStore.babies,
      members: snapshotStore.members,
      feedings: snapshotStore.feedings,
      diapers: snapshotStore.diapers,
      calendarEvents: snapshotStore.calendarEvents,
      milestones: snapshotStore.milestones,
      vaccinations: snapshotStore.vaccinations,
      albums: snapshotStore.albums,
      initialLoaded: familyLoaded && babiesLoaded,
    });
  };

  const handleErr = (label) => (err) => {
    console.warn(`Firestore 구독 오류 (${label}):`, err);
    if (onError) onError(err);
  };

  const unsubs = [
    onSnapshot(
      doc(db, 'families', familyId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          snapshotStore.family = {
            id: snap.id,
            ...data,
            activeInviteExpiresAt: toIsoSafe(data.activeInviteExpiresAt),
            cloudSyncEnabled: true,
          };
          snapshotStore.members = buildMembersListFromFamilyDoc(familyId, data);
        } else {
          snapshotStore.family = null;
          snapshotStore.members = [];
        }
        familyLoaded = true;
        emit();
      },
      handleErr('family')
    ),
    onSnapshot(
      collection(db, 'families', familyId, 'babies'),
      (snap) => {
        snapshotStore.babies = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        babiesLoaded = true;
        emit();
      },
      handleErr('babies')
    ),
    onSnapshot(
      collection(db, 'families', familyId, 'logs'),
      (snap) => {
        const feedings = [];
        const diapers = [];
        for (const d of snap.docs) {
          const item = { id: d.id, ...d.data() };
          if (item.kind === 'diaper') {
            diapers.push(item);
          } else {
            feedings.push(item);
          }
        }
        feedings.sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
        diapers.sort((a, b) => (b.recordedAt || '').localeCompare(a.recordedAt || ''));
        snapshotStore.feedings = feedings;
        snapshotStore.diapers = diapers;
        emit();
      },
      handleErr('logs')
    ),
    onSnapshot(
      collection(db, 'families', familyId, 'events'),
      (snap) => {
        snapshotStore.calendarEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        emit();
      },
      handleErr('events')
    ),
    onSnapshot(
      collection(db, 'families', familyId, 'milestones'),
      (snap) => {
        snapshotStore.milestones = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        emit();
      },
      handleErr('milestones')
    ),
    onSnapshot(
      collection(db, 'families', familyId, 'vaccinations'),
      (snap) => {
        snapshotStore.vaccinations = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        emit();
      },
      handleErr('vaccinations')
    ),
    onSnapshot(
      collection(db, 'families', familyId, 'albums'),
      (snap) => {
        snapshotStore.albums = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
        emit();
      },
      handleErr('albums')
    ),
  ];

  return () => {
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
  };
}

/* ==================== 로컬 온보딩 ==================== */

export function initializeFamily({ familyName = '', babyInput }) {
  const now = new Date().toISOString();
  const familyId = createId('fam');

  const trimmedFamilyName = (familyName || '').trim() || `${babyInput.name.trim()}네 보금자리`;
  const family = {
    id: familyId,
    name: trimmedFamilyName,
    inviteCode: null,
    cloudSyncEnabled: false,
    createdAt: now,
    updatedAt: now,
  };

  const momId = createId('mem');
  const dadId = createId('mem');
  const babyMemberId = createId('mem');

  const members = [
    { id: momId, familyId, name: '엄마', role: 'mom', color: '#F48C72', createdAt: now, updatedAt: now },
    { id: dadId, familyId, name: '아빠', role: 'dad', color: '#6EB5FF', createdAt: now, updatedAt: now },
    { id: babyMemberId, familyId, name: '아기', role: 'baby', color: '#F6C85F', createdAt: now, updatedAt: now },
  ];

  const baby = {
    id: createId('baby'),
    familyId,
    name: babyInput.name.trim(),
    birthDate: babyInput.birthDate,
    gender: babyInput.gender || 'unknown',
    birthTime: babyInput.birthTime || '',
    birthWeightKg:
      babyInput.birthWeightKg !== '' && babyInput.birthWeightKg !== null && babyInput.birthWeightKg !== undefined
        ? Number(babyInput.birthWeightKg)
        : null,
    themeColor: DEFAULT_BABY_COLORS[0],
    createdAt: now,
    updatedAt: now,
  };

  return saveAppState({
    ...createEmptyState(),
    family,
    babies: [baby],
    activeBabyId: baby.id,
    members,
    activeAuthorId: momId,
  });
}

/* ==================== 가족 기본 정보 수정 ==================== */

export function updateFamily(patch) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    updateDoc(doc(db, 'families', runtimeContext.familyId), stripUndefined({
      ...patch,
      updatedAt: new Date().toISOString(),
    })).catch((err) => console.warn('updateFamily 오류:', err));
    return null;
  }
  const state = loadAppState();
  if (!state.family) return state;
  return saveAppState({
    ...state,
    family: { ...state.family, ...patch, updatedAt: new Date().toISOString() },
  });
}

/* ==================== 아기 프로필 CRUD (다자녀) ==================== */

export function setActiveBaby(babyId) {
  if (isFirebaseMode()) {
    runtimeContext.activeBabyId = babyId;
    return null;
  }
  const state = loadAppState();
  if (!state.babies.some((b) => b.id === babyId)) return state;
  return saveAppState({ ...state, activeBabyId: babyId });
}

export function addBaby(babyInput) {
  const now = new Date().toISOString();
  const state = isFirebaseMode() ? null : loadAppState();
  const familyId = ensureFamilyId(state);
  const colorIdx = (state?.babies?.length || Math.floor(Math.random() * 4)) % DEFAULT_BABY_COLORS.length;
  const newBaby = {
    id: createId('baby'),
    familyId,
    name: babyInput.name.trim(),
    birthDate: babyInput.birthDate,
    gender: babyInput.gender || 'unknown',
    birthTime: babyInput.birthTime || '',
    birthWeightKg:
      babyInput.birthWeightKg !== '' && babyInput.birthWeightKg !== null && babyInput.birthWeightKg !== undefined
        ? Number(babyInput.birthWeightKg)
        : null,
    themeColor: babyInput.themeColor || DEFAULT_BABY_COLORS[colorIdx],
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    setDoc(doc(db, 'families', familyId, 'babies', newBaby.id), stripUndefined(newBaby)).catch((err) =>
      console.warn('addBaby 오류:', err)
    );
    return newBaby;
  }

  return saveAppState({
    ...state,
    babies: [...state.babies, newBaby],
    activeBabyId: newBaby.id,
  });
}

export function updateBaby(babyId, patch) {
  const now = new Date().toISOString();
  const weight =
    patch.birthWeightKg === '' || patch.birthWeightKg === null
      ? null
      : patch.birthWeightKg === undefined
      ? undefined
      : Number(patch.birthWeightKg);

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const cleanPatch = stripUndefined({
      ...patch,
      name: patch.name !== undefined ? patch.name.trim() : undefined,
      birthWeightKg: weight,
      updatedAt: now,
    });
    updateDoc(doc(db, 'families', runtimeContext.familyId, 'babies', babyId), cleanPatch).catch((err) =>
      console.warn('updateBaby 오류:', err)
    );
    return null;
  }

  const state = loadAppState();
  const babies = state.babies.map((b) => {
    if (b.id !== babyId) return b;
    return {
      ...b,
      ...patch,
      name: patch.name !== undefined ? patch.name.trim() : b.name,
      birthWeightKg: weight === undefined ? b.birthWeightKg : weight,
      updatedAt: now,
    };
  });
  return saveAppState({ ...state, babies });
}

export function deleteBaby(babyId) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    deleteDoc(doc(db, 'families', runtimeContext.familyId, 'babies', babyId)).catch((err) =>
      console.warn('deleteBaby 오류:', err)
    );
    return null;
  }

  const state = loadAppState();
  const babies = state.babies.filter((b) => b.id !== babyId);
  const nextActiveBabyId = state.activeBabyId === babyId ? (babies[0]?.id || null) : state.activeBabyId;
  const nextActiveTimer = state.activeTimer?.babyId === babyId ? null : state.activeTimer;
  return saveAppState({ ...state, babies, activeBabyId: nextActiveBabyId, activeTimer: nextActiveTimer });
}

/* ==================== 가족 구성원 & 기록자 CRUD ==================== */

export function setActiveAuthor(memberId) {
  if (isFirebaseMode()) {
    runtimeContext.activeAuthorMemberId = memberId;
    return null;
  }
  const state = loadAppState();
  if (!state.members.some((m) => m.id === memberId)) return state;
  return saveAppState({ ...state, activeAuthorId: memberId });
}

export function addMember({ name, role = 'family', color }, currentFamilyDoc = null) {
  const now = new Date().toISOString();
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const existing = Array.isArray(currentFamilyDoc?.customMembers) ? currentFamilyDoc.customMembers : [];
    const member = {
      id: createId('mem'),
      familyId: runtimeContext.familyId,
      name: name.trim(),
      role,
      color: color || PRESET_MEMBER_COLORS[existing.length % PRESET_MEMBER_COLORS.length],
      createdAt: now,
      updatedAt: now,
    };
    updateDoc(doc(db, 'families', runtimeContext.familyId), {
      customMembers: [...existing, member],
      updatedAt: now,
    }).catch((err) => console.warn('addMember 오류:', err));
    return null;
  }

  const state = loadAppState();
  const familyId = ensureFamilyId(state);
  const member = {
    id: createId('mem'),
    familyId,
    name: name.trim(),
    role,
    color: color || PRESET_MEMBER_COLORS[state.members.length % PRESET_MEMBER_COLORS.length],
    createdAt: now,
    updatedAt: now,
  };
  return saveAppState({ ...state, members: [...state.members, member] });
}

export function updateMember(memberId, patch, currentFamilyDoc = null) {
  const now = new Date().toISOString();
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const authMember = currentFamilyDoc?.members?.[memberId];
    if (authMember) {
      updateDoc(doc(db, 'families', runtimeContext.familyId), {
        [`members.${memberId}.role`]: patch.name !== undefined ? patch.name.trim() : authMember.role,
        [`members.${memberId}.color`]: patch.color || authMember.color,
        updatedAt: now,
      }).catch((err) => console.warn('updateMember(auth) 오류:', err));
    } else {
      const existing = Array.isArray(currentFamilyDoc?.customMembers) ? currentFamilyDoc.customMembers : [];
      const next = existing.map((m) =>
        m.id === memberId
          ? { ...m, ...patch, name: patch.name !== undefined ? patch.name.trim() : m.name, updatedAt: now }
          : m
      );
      updateDoc(doc(db, 'families', runtimeContext.familyId), {
        customMembers: next,
        updatedAt: now,
      }).catch((err) => console.warn('updateMember(custom) 오류:', err));
    }
    return null;
  }

  const state = loadAppState();
  const members = state.members.map((m) =>
    m.id === memberId
      ? { ...m, ...patch, name: patch.name !== undefined ? patch.name.trim() : m.name, updatedAt: now }
      : m
  );
  return saveAppState({ ...state, members });
}

export function deleteMember(memberId, currentFamilyDoc = null) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const existing = Array.isArray(currentFamilyDoc?.customMembers) ? currentFamilyDoc.customMembers : [];
    const next = existing.filter((m) => m.id !== memberId);
    updateDoc(doc(db, 'families', runtimeContext.familyId), {
      customMembers: next,
      updatedAt: new Date().toISOString(),
    }).catch((err) => console.warn('deleteMember 오류:', err));
    return null;
  }

  const state = loadAppState();
  const members = state.members.filter((m) => m.id !== memberId);
  const activeAuthorId = state.activeAuthorId === memberId ? (members[0]?.id || null) : state.activeAuthorId;
  return saveAppState({ ...state, members, activeAuthorId });
}

/* ==================== 수유 타이머 상태 ==================== */

export function saveActiveTimer(timer) {
  if (isFirebaseMode()) {
    saveLocalTimer(runtimeContext.familyId, timer);
    return null;
  }
  const state = loadAppState();
  return saveAppState({ ...state, activeTimer: timer || null });
}

/* ==================== 수유 기록 CRUD (Firestore: families/{id}/logs) ==================== */

export function addFeeding(input) {
  const now = new Date().toISOString();
  const state = isFirebaseMode() ? null : loadAppState();
  const { author, authorMemberId } = resolveAuthorInfo(state, input.author, input.authorMemberId);
  const startedAt = input.startedAt || now;
  const durationMinutes =
    input.durationMinutes !== undefined && input.durationMinutes !== null
      ? Math.max(0, Math.round(Number(input.durationMinutes)))
      : 0;
  const endedAt =
    input.endedAt || new Date(new Date(startedAt).getTime() + durationMinutes * 60000).toISOString();

  const record = {
    id: createId('feed'),
    kind: 'feeding',
    familyId: ensureFamilyId(state),
    babyId: input.babyId || (isFirebaseMode() ? runtimeContext.activeBabyId : state.activeBabyId),
    author,
    authorMemberId,
    type: input.type || 'formula',
    startedAt,
    endedAt,
    durationMinutes,
    amountMl:
      input.type === 'formula' && input.amountMl !== undefined && input.amountMl !== null && input.amountMl !== ''
        ? Math.max(0, Math.round(Number(input.amountMl)))
        : null,
    memo: (input.memo || '').trim(),
    source: input.source || 'manual',
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    setDoc(doc(db, 'families', runtimeContext.familyId, 'logs', record.id), stripUndefined(record)).catch((err) =>
      reportWriteError('수유 저장', err)
    );
    return { state: null, record };
  }

  const nextState = saveAppState({ ...state, feedings: [record, ...state.feedings] });
  return { state: nextState, record };
}

export function updateFeeding(id, patch) {
  const now = new Date().toISOString();
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const durationMinutes =
      patch.durationMinutes !== undefined ? Math.max(0, Math.round(Number(patch.durationMinutes))) : undefined;
    const amountMl =
      patch.type && patch.type !== 'formula'
        ? null
        : patch.amountMl !== undefined
        ? patch.amountMl === null || patch.amountMl === ''
          ? null
          : Math.max(0, Math.round(Number(patch.amountMl)))
        : undefined;
    updateDoc(
      doc(db, 'families', runtimeContext.familyId, 'logs', id),
      stripUndefined({
        ...patch,
        durationMinutes,
        amountMl,
        memo: patch.memo !== undefined ? patch.memo.trim() : undefined,
        updatedAt: now,
      })
    ).catch((err) => reportWriteError('수유 수정', err));
    return { state: null, record: { id, ...patch } };
  }

  const state = loadAppState();
  let updatedRecord = null;
  const feedings = state.feedings.map((item) => {
    if (item.id !== id) return item;
    const type = patch.type ?? item.type;
    const startedAt = patch.startedAt ?? item.startedAt;
    const durationMinutes =
      patch.durationMinutes !== undefined ? Math.max(0, Math.round(Number(patch.durationMinutes))) : item.durationMinutes;
    const endedAt = new Date(new Date(startedAt).getTime() + durationMinutes * 60000).toISOString();
    const amountMl =
      type === 'formula'
        ? patch.amountMl !== undefined
          ? patch.amountMl === null || patch.amountMl === ''
            ? null
            : Math.max(0, Math.round(Number(patch.amountMl)))
          : item.amountMl
        : null;
    updatedRecord = {
      ...item,
      ...patch,
      type,
      startedAt,
      endedAt,
      durationMinutes,
      amountMl,
      memo: patch.memo !== undefined ? patch.memo.trim() : item.memo,
      updatedAt: now,
    };
    return updatedRecord;
  });
  return { state: saveAppState({ ...state, feedings }), record: updatedRecord };
}

export function deleteFeeding(id) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    deleteDoc(doc(db, 'families', runtimeContext.familyId, 'logs', id)).catch((err) =>
      reportWriteError('수유 삭제', err)
    );
    return null;
  }
  const state = loadAppState();
  return saveAppState({ ...state, feedings: state.feedings.filter((item) => item.id !== id) });
}

/* ==================== 배변 기록 CRUD (Firestore: families/{id}/logs) ==================== */

export function addDiaper(input) {
  const now = new Date().toISOString();
  const state = isFirebaseMode() ? null : loadAppState();
  const { author, authorMemberId } = resolveAuthorInfo(state, input.author, input.authorMemberId);

  const record = {
    id: createId('diap'),
    kind: 'diaper',
    familyId: ensureFamilyId(state),
    babyId: input.babyId || (isFirebaseMode() ? runtimeContext.activeBabyId : state.activeBabyId),
    author,
    authorMemberId,
    type: input.type || 'poop',
    recordedAt: input.recordedAt || now,
    condition: input.condition || '보통',
    amount: input.amount || '보통', // '적음' | '보통' | '많음'
    memo: (input.memo || '').trim(),
    source: input.source || 'manual',
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    setDoc(doc(db, 'families', runtimeContext.familyId, 'logs', record.id), stripUndefined(record)).catch((err) =>
      reportWriteError('배변 저장', err)
    );
    return { state: null, record };
  }

  const nextState = saveAppState({ ...state, diapers: [record, ...state.diapers] });
  return { state: nextState, record };
}

export function updateDiaper(id, patch) {
  const now = new Date().toISOString();
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    updateDoc(
      doc(db, 'families', runtimeContext.familyId, 'logs', id),
      stripUndefined({
        ...patch,
        memo: patch.memo !== undefined ? patch.memo.trim() : undefined,
        updatedAt: now,
      })
    ).catch((err) => reportWriteError('배변 수정', err));
    return { state: null, record: { id, ...patch } };
  }
  const state = loadAppState();
  let updatedRecord = null;
  const diapers = state.diapers.map((item) => {
    if (item.id !== id) return item;
    updatedRecord = {
      ...item,
      ...patch,
      amount: patch.amount ?? item.amount ?? '보통',
      memo: patch.memo !== undefined ? patch.memo.trim() : item.memo,
      updatedAt: now,
    };
    return updatedRecord;
  });
  return { state: saveAppState({ ...state, diapers }), record: updatedRecord };
}

export function deleteDiaper(id) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    deleteDoc(doc(db, 'families', runtimeContext.familyId, 'logs', id)).catch((err) =>
      reportWriteError('배변 삭제', err)
    );
    return null;
  }
  const state = loadAppState();
  return saveAppState({ ...state, diapers: state.diapers.filter((item) => item.id !== id) });
}

/* ==================== 발달 마일스톤 CRUD ==================== */

export function addMilestone(input) {
  const now = new Date().toISOString();
  const state = isFirebaseMode() ? null : loadAppState();
  const { author, authorMemberId } = resolveAuthorInfo(state, input.author, input.authorMemberId);

  const record = {
    id: createId('mile'),
    familyId: ensureFamilyId(state),
    babyId: input.babyId || (isFirebaseMode() ? runtimeContext.activeBabyId : state.activeBabyId),
    author,
    authorMemberId,
    title: (input.title || '').trim(),
    date: input.date || now.slice(0, 10),
    memo: (input.memo || '').trim(),
    source: input.source || 'manual',
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    setDoc(doc(db, 'families', runtimeContext.familyId, 'milestones', record.id), stripUndefined(record)).catch((err) =>
      reportWriteError('마일스톤 저장', err)
    );
    return { state: null, record };
  }

  const nextState = saveAppState({ ...state, milestones: [record, ...state.milestones] });
  return { state: nextState, record };
}

export function updateMilestone(id, patch) {
  const now = new Date().toISOString();
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    updateDoc(
      doc(db, 'families', runtimeContext.familyId, 'milestones', id),
      stripUndefined({
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() : undefined,
        memo: patch.memo !== undefined ? patch.memo.trim() : undefined,
        updatedAt: now,
      })
    ).catch((err) => reportWriteError('마일스톤 수정', err));
    return { state: null, record: { id, ...patch } };
  }
  const state = loadAppState();
  let updatedRecord = null;
  const milestones = state.milestones.map((item) => {
    if (item.id !== id) return item;
    updatedRecord = {
      ...item,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() : item.title,
      memo: patch.memo !== undefined ? patch.memo.trim() : item.memo,
      updatedAt: now,
    };
    return updatedRecord;
  });
  return { state: saveAppState({ ...state, milestones }), record: updatedRecord };
}

export function deleteMilestone(id) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    deleteDoc(doc(db, 'families', runtimeContext.familyId, 'milestones', id)).catch((err) =>
      reportWriteError('마일스톤 삭제', err)
    );
    return null;
  }
  const state = loadAppState();
  return saveAppState({ ...state, milestones: state.milestones.filter((item) => item.id !== id) });
}

/* ==================== 가족 캘린더 일정 CRUD (Firestore: families/{id}/events) ==================== */

export function addCalendarEvent(input, membersListOverride = null) {
  const now = new Date().toISOString();
  const state = isFirebaseMode() ? null : loadAppState();
  const { author, authorMemberId } = resolveAuthorInfo(state, input.author, input.authorMemberId);
  const memberPool = membersListOverride || state?.members || [];
  const memberIds = Array.isArray(input.memberIds) ? input.memberIds : [];
  const memberNames = Array.isArray(input.memberNames)
    ? input.memberNames
    : memberIds.map((id) => memberPool.find((m) => m.id === id)?.name).filter(Boolean);

  const eventDate = input.date || now.slice(0, 10);
  const rawEndDate = input.endDate || '';
  const endDate = rawEndDate && rawEndDate > eventDate ? rawEndDate : '';

  const record = {
    id: createId('evt'),
    familyId: ensureFamilyId(state),
    babyId: input.babyId || (isFirebaseMode() ? runtimeContext.activeBabyId : state.activeBabyId),
    author,
    authorMemberId,
    title: (input.title || '').trim(),
    date: eventDate,
    endDate,
    time: input.time || '',
    memberIds,
    memberNames,
    memo: (input.memo || '').trim(),
    source: input.source || 'manual',
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    setDoc(doc(db, 'families', runtimeContext.familyId, 'events', record.id), stripUndefined(record)).catch((err) =>
      reportWriteError('일정 저장', err)
    );
    return { state: null, record };
  }

  const nextState = saveAppState({ ...state, calendarEvents: [record, ...state.calendarEvents] });
  return { state: nextState, record };
}

export function updateCalendarEvent(id, patch, membersListOverride = null) {
  const now = new Date().toISOString();
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const memberPool = membersListOverride || [];
    const memberNames =
      patch.memberNames !== undefined
        ? patch.memberNames
        : patch.memberIds && memberPool.length > 0
        ? patch.memberIds.map((mid) => memberPool.find((m) => m.id === mid)?.name).filter(Boolean)
        : undefined;
    const nextEndDate =
      patch.endDate !== undefined
        ? patch.endDate && (!patch.date || patch.endDate > patch.date)
          ? patch.endDate
          : ''
        : undefined;
    updateDoc(
      doc(db, 'families', runtimeContext.familyId, 'events', id),
      stripUndefined({
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() : undefined,
        memo: patch.memo !== undefined ? patch.memo.trim() : undefined,
        endDate: nextEndDate,
        memberNames,
        updatedAt: now,
      })
    ).catch((err) => reportWriteError('일정 수정', err));
    return { state: null, record: { id, ...patch } };
  }

  const state = loadAppState();
  let updatedRecord = null;
  const calendarEvents = state.calendarEvents.map((item) => {
    if (item.id !== id) return item;
    const memberIds = patch.memberIds !== undefined ? patch.memberIds : item.memberIds;
    const memberNames =
      patch.memberNames !== undefined
        ? patch.memberNames
        : memberIds.map((mid) => state.members.find((m) => m.id === mid)?.name).filter(Boolean);
    const nextDate = patch.date ?? item.date;
    const rawEnd = patch.endDate !== undefined ? patch.endDate : item.endDate || '';
    const nextEndDate = rawEnd && rawEnd > nextDate ? rawEnd : '';
    updatedRecord = {
      ...item,
      ...patch,
      date: nextDate,
      endDate: nextEndDate,
      title: patch.title !== undefined ? patch.title.trim() : item.title,
      memo: patch.memo !== undefined ? patch.memo.trim() : item.memo,
      memberIds,
      memberNames,
      updatedAt: now,
    };
    return updatedRecord;
  });
  return { state: saveAppState({ ...state, calendarEvents }), record: updatedRecord };
}

export function deleteCalendarEvent(id) {
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    deleteDoc(doc(db, 'families', runtimeContext.familyId, 'events', id)).catch((err) =>
      reportWriteError('일정 삭제', err)
    );
    return null;
  }
  const state = loadAppState();
  return saveAppState({ ...state, calendarEvents: state.calendarEvents.filter((item) => item.id !== id) });
}

/* ==================== 예방접종 & 영유아 건강검진 CRUD (Firestore: families/{id}/vaccinations) ==================== */

export function toggleVaccinationRecord({ babyId, scheduleId, completed, completedDate, memo = '' }) {
  const now = new Date().toISOString();
  const targetBabyId = babyId || runtimeContext.activeBabyId;
  const docId = `${targetBabyId}_${scheduleId}`;

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const { author, authorMemberId } = resolveAuthorInfo(null);
    const data = {
      id: docId,
      familyId: runtimeContext.familyId,
      babyId: targetBabyId,
      scheduleId,
      completed: Boolean(completed),
      completedDate: completed ? completedDate || toLocalDateString() : '',
      memo: (memo || '').trim(),
      author,
      authorMemberId,
      updatedAt: now,
    };
    setDoc(doc(db, 'families', runtimeContext.familyId, 'vaccinations', docId), data, { merge: true }).catch((err) =>
      reportWriteError('접종·검진 저장', err)
    );
    return null;
  }

  const state = loadAppState();
  const { author, authorMemberId } = resolveAuthorInfo(state);
  const existingIdx = state.vaccinations.findIndex((v) => v.babyId === (babyId || state.activeBabyId) && v.scheduleId === scheduleId);
  const record = {
    id: existingIdx >= 0 ? state.vaccinations[existingIdx].id : docId,
    familyId: ensureFamilyId(state),
    babyId: babyId || state.activeBabyId,
    scheduleId,
    completed: Boolean(completed),
    completedDate: completed ? completedDate || toLocalDateString() : '',
    memo: (memo || '').trim(),
    author,
    authorMemberId,
    updatedAt: now,
  };
  const nextList =
    existingIdx >= 0
      ? state.vaccinations.map((v, i) => (i === existingIdx ? record : v))
      : [record, ...state.vaccinations];
  return saveAppState({ ...state, vaccinations: nextList });
}

/**
 * 무료 Firestore 문서 용량 제한(1 MiB) 안에서 안전하게 저장하기 위해 단계적으로 JPEG 압축합니다.
 */
async function compressImageUnderLimit(file, maxChars = 650000) {
  const presets = [
    { maxEdge: 1200, quality: 0.8 },
    { maxEdge: 960, quality: 0.72 },
    { maxEdge: 800, quality: 0.62 },
    { maxEdge: 640, quality: 0.55 },
  ];

  let lastResult = null;
  for (const preset of presets) {
    lastResult = await compressImageToJpeg(file, preset.maxEdge, preset.quality);
    if (lastResult?.dataUrl && lastResult.dataUrl.length <= maxChars) {
      return lastResult;
    }
  }
  if (lastResult?.dataUrl && lastResult.dataUrl.length > 900000) {
    throw new Error('사진 용량이 너무 커서 무료 저장소에 올릴 수 없어요. 다른 사진을 선택해 주세요.');
  }
  return lastResult;
}

/* ==================== 추억 앨범 CRUD (100% 무료 Firestore 압축 저장) ==================== */

export async function uploadAlbumPhoto({ file, date, caption = '', babyId }) {
  const now = new Date().toISOString();
  const photoId = createId('photo');
  const compressed = await compressImageUnderLimit(file, 650000);

  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const familyId = runtimeContext.familyId;
    const { author, authorMemberId } = resolveAuthorInfo(null);

    const record = {
      id: photoId,
      familyId,
      babyId: babyId || runtimeContext.activeBabyId,
      author,
      authorMemberId,
      date: date || toLocalDateString(),
      caption: (caption || '').trim(),
      storageMode: 'firestore_free',
      storagePath: '',
      imageUrl: compressed.dataUrl,
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(doc(db, 'families', familyId, 'albums', photoId), record);
    return { state: null, record };
  }

  // 로컬 모드: 동일 압축 Data URL로 localStorage 저장
  const state = loadAppState();
  const { author, authorMemberId } = resolveAuthorInfo(state);
  const record = {
    id: photoId,
    familyId: ensureFamilyId(state),
    babyId: babyId || state.activeBabyId,
    author,
    authorMemberId,
    date: date || toLocalDateString(),
    caption: (caption || '').trim(),
    storageMode: 'local',
    storagePath: '',
    imageUrl: compressed.dataUrl,
    createdAt: now,
    updatedAt: now,
  };
  const nextState = saveAppState({ ...state, albums: [record, ...state.albums] });
  return { state: nextState, record };
}

export async function deleteAlbumPhoto(photo) {
  if (!photo?.id) return null;
  if (isFirebaseMode()) {
    const { db } = getFirebaseInstances();
    const familyId = runtimeContext.familyId;
    await deleteDoc(doc(db, 'families', familyId, 'albums', photo.id));
    return null;
  }

  const state = loadAppState();
  return saveAppState({ ...state, albums: state.albums.filter((item) => item.id !== photo.id) });
}

/* ==================== JSON 백업 내보내기 / 복원 ==================== */

export function exportBackupJson(stateOverride = null) {
  const state = stateOverride || loadAppState();
  const payload = {
    app: 'bogeumjari',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  return JSON.stringify(payload, null, 2);
}

export function importBackupJson(jsonString) {
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('올바른 JSON 파일이 아닙니다.');
  }

  const candidate = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !Array.isArray(candidate.babies) ||
    !Array.isArray(candidate.members)
  ) {
    throw new Error('보금자리 백업 파일 형식이 맞지 않습니다. (babies/members 누락)');
  }

  const nextState = normalizeState(candidate);
  return saveAppState(nextState);
}
