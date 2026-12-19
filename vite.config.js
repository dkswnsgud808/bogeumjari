import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages 배포 시 서브 경로(/repo-name/)가 필요하다면
// 빌드 시 환경 변수 VITE_BASE_PATH=/repo-name/ 를 지정하세요.
export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
});
