// Abelhas operárias voando pelo fundo
  (function () {
    // voam mesmo com "mostrar animações" desligado no Windows (pedido do suporte)
    var enxame = document.getElementById('enxame');
    var SVG =
      '<svg viewBox="0 0 64 48" xmlns="http://www.w3.org/2000/svg">' +
        '<ellipse class="asa tras" cx="25" cy="12" rx="9" ry="12" fill="#eaf7ff" fill-opacity=".7" stroke="#1e1a12" stroke-width="1.5"/>' +
        '<path d="M11 30 L3 31 L11 33 Z" fill="#1e1a12"/>' +
        '<ellipse cx="30" cy="31" rx="20" ry="13" fill="#f5b800" stroke="#1e1a12" stroke-width="2"/>' +
        '<path d="M22 19.5 Q26 31 22 42.5" stroke="#1e1a12" stroke-width="5" fill="none"/>' +
        '<path d="M32 18 Q36 31 32 44" stroke="#1e1a12" stroke-width="5" fill="none"/>' +
        '<path d="M14 23 Q17 31 14 39" stroke="#1e1a12" stroke-width="4" fill="none"/>' +
        '<circle cx="50" cy="28" r="8.5" fill="#1e1a12"/>' +
        '<circle cx="53.5" cy="25.5" r="2.2" fill="#fff"/>' +
        '<path d="M51 20 Q53 11 59 9" stroke="#1e1a12" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        '<path d="M47 20 Q47 12 51 8" stroke="#1e1a12" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        '<ellipse class="asa" cx="34" cy="11" rx="9" ry="12.5" fill="#ffffff" fill-opacity=".8" stroke="#1e1a12" stroke-width="1.5"/>' +
      '</svg>';

    function voar(b) {
      var w = window.innerWidth, h = window.innerHeight;
      var paraDireita = Math.random() < 0.5;
      var tamanho = 26 + Math.random() * 22;
      var y0 = 30 + Math.random() * Math.max(60, h - 90);
      var amp = 12 + Math.random() * 40;
      var ondas = 1.5 + Math.random() * 3;
      var duracao = 11000 + Math.random() * 13000;
      var dist = w + 2 * tamanho + 120;
      var frames = [], n = 48;
      b.style.width = tamanho + 'px';
      for (var i = 0; i <= n; i++) {
        var t = i / n;
        var fase = t * Math.PI * 2 * ondas;
        var x = paraDireita ? -tamanho - 60 + dist * t : w + 60 - dist * t;
        var y = y0 + Math.sin(fase) * amp;
        var dy = Math.cos(fase) * amp * Math.PI * 2 * ondas;
        var ang = Math.atan2(dy, dist) * 180 / Math.PI;
        ang = Math.max(-25, Math.min(25, ang));
        frames.push({ transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + (paraDireita ? ang : -ang) + 'deg)' + (paraDireita ? '' : ' scaleX(-1)') });
      }
      var anim = b.animate(frames, { duration: duracao, easing: 'linear' });
      anim.onfinish = function () { setTimeout(function () { voar(b); }, Math.random() * 4000); };
    }

    var quantidade = window.innerWidth < 600 ? 4 : 7;
    for (var k = 0; k < quantidade; k++) {
      (function (atraso) {
        var b = document.createElement('div');
        b.className = 'abelha';
        b.innerHTML = SVG;
        enxame.appendChild(b);
        setTimeout(function () { voar(b); }, atraso);
      })(k * 1700 + Math.random() * 1200);
    }
  })();
