/**
 * 고유 ID 생성 유틸리티
 * 추후 Firebase Firestore 자동 문서 ID(doc.id)와 호환되는 문자열 ID를 생성합니다.
 */
export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${timePart}${randPart}`;
}
