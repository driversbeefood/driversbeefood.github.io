// DRIVERS BEEFOOD — tela de entrada: guarda a chave do link, confere e abre o site
(function () {
  'use strict';
  var BASE = location.pathname.replace(/[^/]*$/, ''); // "/"
  var msg = document.getElementById('msg'), titulo = document.getElementById('titulo');
  function mostrar(t, m) { titulo.textContent = t; msg.textContent = m; document.getElementById('cartao').hidden = false; }

  function banco() {
    return new Promise(function (ok, erro) {
      var r = indexedDB.open('driversbeefood', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('c'); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { erro(r.error); };
    });
  }
  function guardar(v) {
    return banco().then(function (db) {
      return new Promise(function (ok) {
        var t = db.transaction('c', 'readwrite'), s = t.objectStore('c');
        if (v === null) s.delete('chave'); else s.put(v, 'chave');
        t.oncomplete = ok; t.onerror = ok;
      });
    });
  }
  function ler() {
    return banco().then(function (db) {
      return new Promise(function (ok) {
        var t = db.transaction('c').objectStore('c').get('chave');
        t.onsuccess = function () { ok(t.result || null); };
        t.onerror = function () { ok(null); };
      });
    });
  }
  async function confere(chave) {
    var h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chave));
    var k = await crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['decrypt']);
    var r = await fetch(BASE + 'm.bin', { cache: 'no-cache' });
    if (!r.ok) throw new Error('rede');
    var u = new Uint8Array(await r.arrayBuffer());
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, k, u.subarray(12)); // erro = chave errada
  }

  async function iniciar() {
    if (!('serviceWorker' in navigator) || !window.crypto || !crypto.subtle) {
      return mostrar('Navegador não suportado', 'Abra este link no Google Chrome, Edge ou Firefox atualizados.');
    }
    var params = new URLSearchParams(location.search);
    var destino = params.get('ir');
    if (!destino || destino.indexOf(BASE + 'p/') !== 0) destino = BASE + 'p/';

    var m = /(?:^#|&)chave=([^&]+)/.exec(location.hash), chave;
    if (m) {
      chave = decodeURIComponent(m[1]);
      history.replaceState(null, '', location.pathname + location.search);
    } else {
      chave = await ler();
    }
    if (!chave) return mostrar('Acesso restrito', 'Use o link que você recebeu do suporte BeeFood.');

    try { await confere(chave); }
    catch (x) {
      if (String(x.message) === 'rede' || x instanceof TypeError) return mostrar('Sem conexão', 'Não foi possível falar com o servidor. Verifique a internet e recarregue a página.');
      await guardar(null);
      return mostrar('Link inválido ou chave trocada', 'Peça o link atualizado ao suporte BeeFood.');
    }
    await guardar(chave);
    await navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE });
    var reg = await navigator.serviceWorker.ready;
    if (reg.active) reg.active.postMessage('esquecer');
    location.replace(destino);
  }
  window.addEventListener('hashchange', function () { if (/chave=/.test(location.hash)) location.reload(); });
  iniciar().catch(function () { mostrar('Algo deu errado', 'Recarregue a página. Se continuar, peça ajuda ao suporte BeeFood.'); });
})();
