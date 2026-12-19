/**
 * 6자리 가족 초대 코드 생성/검증 및 URL(?invite=코드) 유틸리티
 * 혼동되는 문자(0, O, 1, I, L)를 제외한 영문 대문자+숫자 31자를 사용합니다.
 */

export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PENDING_INVITE_KEY = 'bogeumjari_pending_invite';

export function generateInviteCode(length = 6) {
  let code = '';
  const alphabetLen = INVITE_ALPHABET.length;

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      code += INVITE_ALPHABET[bytes[i] % alphabetLen];
    }
    return code;
  }

  for (let i = 0; i < length; i += 1) {
    code += INVITE_ALPHABET[Math.floor(Math.random() * alphabetLen)];
  }
  return code;
}

export function normalizeInviteCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function isValidInviteCodeFormat(raw) {
  const code = normalizeInviteCode(raw);
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code);
}

export function getInviteCodeFromUrl() {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const urlCode = normalizeInviteCode(params.get('invite') || '');
    if (urlCode) {
      try {
        window.sessionStorage.setItem(PENDING_INVITE_KEY, urlCode);
      } catch {
        // ignore sessionStorage errors
      }
      return urlCode;
    }
    try {
      return normalizeInviteCode(window.sessionStorage.getItem(PENDING_INVITE_KEY) || '');
    } catch {
      return '';
    }
  } catch {
    return '';
  }
}

export function clearInviteCodeFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    // ignore
  }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('invite')) {
      url.searchParams.delete('invite');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore
  }
}

export function buildInviteShareUrl(code) {
  const normalized = normalizeInviteCode(code);
  if (typeof window === 'undefined') return `?invite=${normalized}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('invite', normalized);
  return url.toString();
}
