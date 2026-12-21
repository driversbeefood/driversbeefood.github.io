// mantém o service worker acordado enquanto a página está aberta (downloads grandes)
(function () {
  if (!('serviceWorker' in navigator)) return;
  setInterval(function () {
    var c = navigator.serviceWorker.controller;
    if (c) try { c.postMessage('ping'); } catch (e) {}
  }, 20000);
})();
