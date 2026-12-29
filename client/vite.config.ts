import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// 개발 중에는 화면(5173)이 서버(8787)로 API·웹소켓·미디어를 넘깁니다.
export default defineConfig({
  base: process.env.CAPACITOR === '1' ? './' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/media': 'http://127.0.0.1:8787',
      '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
    },
  },
  build: {
    sourcemap: false,
    minify: true,
  },
});
