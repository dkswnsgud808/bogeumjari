/**
 * Firebase Google 로그인 및 users/{uid} 프로필 관리 서비스
 */
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { getFirebaseInstances } from './firebase.js';

export function subscribeAuthState(callback) {
  const instances = getFirebaseInstances();
  if (!instances) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(instances.auth, callback);
}

export async function signInWithGoogle() {
  const instances = getFirebaseInstances();
  if (!instances) {
    throw new Error('Firebase 환경변수가 설정되지 않았습니다. (.env 파일 확인 필요)');
  }
  try {
    const result = await signInWithPopup(instances.auth, instances.googleProvider);
    return result.user;
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(instances.auth, instances.googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signOutUser() {
  const instances = getFirebaseInstances();
  if (!instances) return;
  await signOut(instances.auth);
}

export async function getUserProfile(uid) {
  const instances = getFirebaseInstances();
  if (!instances || !uid) return null;
  const snap = await getDoc(doc(instances.db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export function subscribeUserProfile(uid, callback) {
  const instances = getFirebaseInstances();
  if (!instances || !uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(instances.db, 'users', uid),
    (snap) => {
      callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    },
    (err) => {
      console.warn('사용자 프로필 구독 오류:', err);
      callback(null);
    }
  );
}
