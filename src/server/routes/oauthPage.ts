import { OAUTH_LEVELS, type TOauthLevel } from '../config/oauth';

/** Страницы входа нейросети: «Разрешить доступ» и ошибка. Всё, что пришло извне, экранируется. */
const esc = (s: string): string =>
  s.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!,
  );

const STYLE = `
:root{--bg:#f4f7fb;--card:#fff;--text:#0b1e3a;--muted:#64748b;--line:#e3eaf3;--teal:#14b8c4;--teal-strong:#0e8f99;--teal-bg:#e6f7f9;--btn:#0c2d57}
@media (prefers-color-scheme:dark){:root{--bg:#0b1e3a;--card:#0d1f3a;--text:#eef3fa;--muted:#8da2bf;--line:#1c3354;--teal-bg:#0f3a4a;--btn:#14b8c4}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:20px;background:var(--bg);color:var(--text);
font:16px/1.5 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{width:100%;max-width:460px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:28px;box-shadow:0 10px 40px rgba(11,30,58,.12)}
.logo{display:flex;align-items:center;gap:10px;font-weight:700;margin-bottom:18px}.logo img{width:32px;height:32px;border-radius:8px}
h1{font-size:22px;line-height:1.3;margin:0 0 8px}p{margin:0 0 14px;color:var(--muted)}b{color:var(--text)}
fieldset{border:0;padding:0;margin:18px 0;display:grid;gap:8px}legend{font-weight:600;margin-bottom:8px}
label{display:grid;grid-template-columns:20px 1fr;gap:4px 10px;padding:12px 14px;border:1.5px solid var(--line);border-radius:14px;cursor:pointer;
transition:border-color .15s,transform .15s,background .15s}
label:hover{border-color:var(--teal);transform:translateY(-1px)}label:has(input:checked){border-color:var(--teal);background:var(--teal-bg)}
input{margin:3px 0 0;accent-color:var(--teal-strong)}label span{grid-column:2;font-size:14px;color:var(--muted)}
.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}
button{flex:1;min-width:140px;font:inherit;font-weight:600;padding:12px 16px;border-radius:12px;border:1.5px solid var(--line);
background:transparent;color:var(--text);cursor:pointer;transition:transform .15s,filter .15s}
button:hover{transform:translateY(-1px);filter:brightness(1.05)}button.main{background:var(--btn);border-color:var(--btn);color:#fff}
small{display:block;margin-top:16px;color:var(--muted);font-size:13px}
@media (prefers-reduced-motion:reduce){label,button{transition:none}label:hover,button:hover{transform:none}}`;

const page = (title: string, body: string): string =>
  `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${STYLE}</style></head><body><main><div class="logo"><img src="/logo.png" alt="">Tamam CRM</div>${body}</main></body></html>`;

export interface IConsentView {
  clientName: string;
  redirectHost: string;
  login: string;
  hidden: Record<string, string>;
  level: TOauthLevel;
}

export function consentPage(v: IConsentView): string {
  const name = esc(v.clientName || 'Нейросеть');
  const hidden = Object.entries(v.hidden)
    .map(([k, val]) => `<input type="hidden" name="${esc(k)}" value="${esc(val)}">`)
    .join('');
  const levels = OAUTH_LEVELS.map(
    (l) =>
      `<label><input type="radio" name="level" value="${l.id}"${l.id === v.level ? ' checked' : ''}>
<b>${esc(l.title)}</b><span>${esc(l.text)}</span></label>`,
  ).join('');
  return page(
    'Разрешить доступ',
    `<h1>«${name}» просит доступ к вашей CRM</h1>
<p>Вы вошли как <b>${esc(v.login)}</b>. После «Разрешить» нейросеть сможет работать с вашими лидами. Ключ она получит сама, копировать ничего не нужно.</p>
<form method="post" action="/oauth/authorize">${hidden}
<fieldset><legend>Что ей можно делать?</legend>${levels}</fieldset>
<div class="row"><button type="submit" name="decision" value="deny">Отмена</button>
<button type="submit" name="decision" value="allow" class="main">Разрешить</button></div></form>
<small>Доступ получит программа на ${esc(v.redirectHost)}. Отключить её можно в любой момент: CRM, раздел «Нейросети».</small>`,
  );
}

export function errorPage(title: string, text: string): string {
  return page(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p>`);
}
