// DRIVERS BEEFOOD — service worker
// Abre no navegador as páginas e arquivos criptografados (AES-256-GCM) do site.
// A chave fica só no navegador de quem recebeu o link (IndexedDB), nunca no servidor.
'use strict';
var BASE = new URL(self.registration.scope).pathname; // "/" no driversbeefood.github.io
var PREFIXO = BASE + 'p/';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('message', function (e) {
  if (e.data === 'esquecer') estado = { chave: null };
  // 'ping' só mantém o service worker acordado durante downloads grandes
});

function abrirBanco() {
  return new Promise(function (ok, erro) {
    var r = indexedDB.open('driversbeefood', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('c'); };
    r.onsuccess = function () { ok(r.result); };
    r.onerror = function () { erro(r.error); };
  });
}
function lerChave() {
  return abrirBanco().then(function (db) {
    return new Promise(function (ok) {
      var t = db.transaction('c').objectStore('c').get('chave');
      t.onsuccess = function () { ok(t.result || null); };
      t.onerror = function () { ok(null); };
    });
  });
}

var estado = { chave: null };
async function chaveAES(s) {
  var h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['decrypt']);
}
async function abrir(k, buf) {
  var u = new Uint8Array(buf);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, k, u.subarray(12)));
}
async function baixar(url, semCache) {
  // tenta até 3 vezes: uma falha rápida de rede não derruba um download grande
  for (var t = 1; ; t++) {
    try {
      var r = await fetch(url, semCache ? { cache: 'no-cache' } : {});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.arrayBuffer();
    } catch (x) {
      if (t >= 3) throw x;
      await new Promise(function (ok) { setTimeout(ok, t * 1000); });
    }
  }
}
async function preparar() {
  var chave = await lerChave();
  if (!chave) return null;
  if (chave !== estado.chave) estado = { chave: chave, k: await chaveAES(chave), m: null, mEm: 0 };
  if (!estado.m || Date.now() - estado.mEm > 120000) {
    var b = await baixar(BASE + 'm.bin', true);
    estado.m = JSON.parse(new TextDecoder().decode(await abrir(estado.k, b)));
    estado.mEm = Date.now();
  }
  return estado;
}

self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (u.origin !== location.origin || u.pathname.indexOf(PREFIXO) !== 0) return;
  if (e.request.method !== 'GET' && e.request.method !== 'HEAD') return;
  e.respondWith(servir(u));
});

function paginaErro(status, titulo, texto) {
  return new Response('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + titulo + '</title><script src="' + BASE + 'tema.js"></script><style>[data-tema=escuro] body{background:#0b0909!important}[data-tema=escuro] div{background:#1a1313!important;border-color:#a31522!important;color:#f6ecec}[data-tema=escuro] a{color:#ff6b70}</style><body style="font-family:system-ui,sans-serif;background:#f5b800;margin:0;display:grid;place-items:center;min-height:100vh">' +
    '<div style="background:#fffaf0;border:3px solid #1e1a12;border-radius:16px;padding:28px;max-width:440px;text-align:center">' +
    '<h1 style="margin:0 0 10px">' + titulo + '</h1><p>' + texto + '</p><p><a href="' + BASE + 'p/">Voltar ao início</a></p></div>',
    { status: status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function servir(u) {
  var st;
  try { st = await preparar(); }
  catch (x) {
    if (/HTTP|fetch|network/i.test(String(x && x.message))) return paginaErro(503, 'Sem conexão', 'Não foi possível falar com o servidor. Verifique a internet e tente de novo.');
    return Response.redirect(BASE + '?erro=chave', 302);
  }
  if (!st) return Response.redirect(BASE + '?ir=' + encodeURIComponent(u.pathname), 302);

  var cam;
  try { cam = decodeURIComponent(u.pathname.slice(PREFIXO.length)); } catch (x) { cam = u.pathname.slice(PREFIXO.length); }
  if (cam === '' || cam.slice(-1) === '/') cam += 'index.html';
  var a = st.m.arquivos[cam];
  if (!a) return paginaErro(404, 'Página não encontrada', 'Esse endereço não existe no site.');

  var nome = cam.split('/').pop();
  var cab = { 'Content-Type': a.t, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (a.b || u.searchParams.has('baixar')) cab['Content-Disposition'] = "attachment; filename*=UTF-8''" + encodeURIComponent(nome);
  function parte(i) { return BASE + a.d + a.id + '.' + i + '.bin'; }

  try {
    if (a.n === 1) {
      var dados = await abrir(st.k, await baixar(parte(0)));
      if (a.t.indexOf('text/html') === 0) {
        var html = new TextDecoder().decode(dados).replace('</body>', '<script src="' + BASE + 'manter.js"></script></body>');
        dados = new TextEncoder().encode(html);
      }
      cab['Content-Length'] = String(dados.length);
      return new Response(dados, { headers: cab });
    }
    // arquivo grande: baixa e abre parte por parte, sem guardar tudo na memória
    cab['Content-Length'] = String(a.s);
    var i = 0, k = st.k;
    var corpo = new ReadableStream({
      pull: async function (c) {
        if (i >= a.n) { c.close(); return; }
        try { c.enqueue(await abrir(k, await baixar(parte(i++)))); }
        catch (x) { c.error(x); }
      }
    }, { highWaterMark: 1 });
    return new Response(corpo, { headers: cab });
  } catch (x) {
    return paginaErro(503, 'Falha ao abrir o arquivo', 'Tente de novo em instantes.');
  }
}
