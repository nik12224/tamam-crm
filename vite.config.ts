import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Новая CRM на React живёт по адресу /app, пока старая public/index.html остаётся главной.
// Сборка кладёт файлы в public/app (в .gitignore), Worker раздаёт их вместе с остальной статикой.
export default defineConfig({
  root: 'src/app',
  base: '/app/',
  publicDir: false,
  plugins: [react()],
  // @use 'scale' в любом модуле берёт src/shared/styles/_scale.scss
  css: {
    preprocessorOptions: {
      scss: { loadPaths: [fileURLToPath(new URL('./src/shared/styles', import.meta.url))] },
    },
  },
  build: { outDir: '../../public/app', emptyOutDir: true },
  server: {
    port: 5173,
    // API и вход идут на локальный Worker (npm run dev). Origin подменяем, иначе API v2 отклонит запись.
    proxy: Object.fromEntries(
      ['/api', '/login.html', '/logo.png', '/splash.gif', '/favicon.svg'].map((p) => [
        p,
        { target: 'http://localhost:8787', headers: { Origin: 'http://localhost:8787' } },
      ]),
    ),
  },
});
