import { esc } from '../lib/html';

/** Сколько ждём ответа CRM, прежде чем всё равно открыть демо: лид не должен стоять на пустой странице. */
const MAX_WAIT_MS = 1200;

/**
 * Страница-мостик между короткой ссылкой и демо. Открытие отмечает её скрипт, а не сам запрос страницы:
 * роботы, которые только скачивают ссылку, скрипт не выполняют и открытием не считаются.
 * Пока страница не на экране (браузер загрузил её заранее), ничего не отмечаем и никуда не ведём.
 */
export function demoOpenPage(url: string, nonce: string): string {
  const href = esc(url);
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Открываем…</title>
<noscript><meta http-equiv="refresh" content="0;url=${href}"></noscript>
<style nonce="${nonce}">
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#fff;color:#0b1e3a}
a{color:inherit}
@media (prefers-color-scheme:dark){body{background:#0b1e3a;color:#fff}}
</style>
</head>
<body>
<a id="go" href="${href}">Открыть страницу</a>
<script nonce="${nonce}">
(function () {
  var url = document.getElementById('go').href;
  var started = false;
  function go() { location.replace(url); }
  function start() {
    if (started || document.visibilityState !== 'visible') return;
    started = true;
    if (navigator.webdriver) return go();
    setTimeout(go, ${MAX_WAIT_MS});
    fetch(location.pathname, { method: 'POST', keepalive: true }).then(go, go);
  }
  document.addEventListener('visibilitychange', start);
  start();
})();
</script>
</body>
</html>`;
}

export const demoOpenCsp = (nonce: string): string =>
  `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
