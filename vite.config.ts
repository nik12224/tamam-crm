import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
/** Один номер сборки на весь билд: он и в коде страницы, и в version.json, поэтому старую вкладку видно. */
const BUILD_TIME = Date.now();
const BUILD_ID = String(BUILD_TIME);

/** Кладёт рядом со сборкой version.json: по нему открытая вкладка узнаёт, что вышла новая версия. */
const versionFile = (): Plugin => ({
  name: 'tamam-version-file',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ version: pkg.version, build: BUILD_ID, builtAt: BUILD_TIME }),
    });
  },
});

// Новая CRM на React живёт по адресу /app, пока старая public/index.html остаётся главной.
// Сборка кладёт файлы в public/app (в .gitignore), Worker раздаёт их вместе с остальной статикой.
export default defineConfig({
  root: 'src/app',
  base: '/app/',
  publicDir: false,
  plugins: [react(), versionFile()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __BUILD_TIME__: BUILD_TIME,
  },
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
