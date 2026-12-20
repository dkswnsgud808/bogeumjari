// 보금자리 PWA Service Worker (GitHub Pages 서브 경로 안전, Network-First)
const CACHE_NAME = 'bogeumjari-shell-v10';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // 동일 출처 GET 요청만 캐싱 (Firebase Auth/Firestore/Google API 등 외부 요청은 절대 건드리지 않음)
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // HTML 네비게이션 요청은 항상 최신 버전을 확인해 배포 직후 구버전 번들 잔류 방지
  const fetchPromise =
    request.mode === 'navigate'
      ? fetch(request, { cache: 'no-cache' })
      : fetch(request);

  event.respondWith(
    fetchPromise
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
