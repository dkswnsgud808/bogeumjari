import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// 모바일 크롬 PWA 설치 프롬프트(beforeinstallprompt) 활성화를 위한 Service Worker 등록
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // 개발 환경 또는 미지원 환경에서는 조용히 무시
      });
    } catch {
      // ignore
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
