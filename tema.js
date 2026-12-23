// Tema claro / escuro: aplica antes de a página aparecer e guarda a escolha no navegador
(function () {
  var raiz = document.documentElement;
  function ler() { try { return localStorage.getItem('beefood-tema'); } catch (e) { return null; } }
  function aplicar(t) {
    raiz.setAttribute('data-tema', t === 'escuro' ? 'escuro' : 'claro');
    var b = document.getElementById('tema');
    if (b) b.textContent = t === 'escuro' ? '☀️ Tema claro' : '🌙 Tema escuro';
  }
  aplicar(ler());
  document.addEventListener('DOMContentLoaded', function () {
    aplicar(ler());
    var b = document.getElementById('tema');
    if (b) b.addEventListener('click', function () {
      var novo = raiz.getAttribute('data-tema') === 'escuro' ? 'claro' : 'escuro';
      try { localStorage.setItem('beefood-tema', novo); } catch (e) {}
      aplicar(novo);
    });
  });
  // outra aba trocou o tema
  window.addEventListener('storage', function (e) { if (e.key === 'beefood-tema') aplicar(e.newValue); });
})();
