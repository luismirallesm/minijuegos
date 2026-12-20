// Script clásico (ES5, sin módulos) que se carga antes que todo lo demás.
// 1) Rellena funciones que faltan en navegadores viejos (p. ej. el de algunas Smart TV).
// 2) Si algo falla al cargar, lo enseña en pantalla en vez de quedarse sin hacer nada.
(function () {
  if (!Object.fromEntries) {
    Object.fromEntries = function (pares) {
      var o = {};
      Array.prototype.forEach.call(Array.from(pares), function (p) { o[p[0]] = p[1]; });
      return o;
    };
  }

  var errores = [];
  function mostrar(txt) {
    errores.push(txt);
    var caja = document.getElementById('aviso-error');
    if (!caja) {
      caja = document.createElement('pre');
      caja.id = 'aviso-error';
      caja.style.cssText = 'position:fixed;left:1rem;right:1rem;bottom:1rem;z-index:9999;margin:0;padding:.8rem 1rem;' +
        'background:#300;color:#fdd;font:16px/1.3 monospace;white-space:pre-wrap;border-radius:8px;max-height:40vh;overflow:auto';
      (document.body || document.documentElement).appendChild(caja);
    }
    caja.textContent = 'Error (haz una foto y pásasela a Claude):\n' + errores.slice(-5).join('\n') +
      '\n\nNavegador: ' + navigator.userAgent;
  }
  window.addEventListener('error', function (e) {
    mostrar((e.message || 'Error al cargar ' + ((e.target && e.target.src) || '')) +
      (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    mostrar('Promesa: ' + (r && (r.message || r.type) || r));
  });

  // Si en la tele el código no llega a cargar (la sala se crea sola al abrir), decirlo.
  window.addEventListener('load', function () {
    if (!document.getElementById('crear')) return;
    setTimeout(function () {
      if (!window.__teleLista) mostrar('El código de la tele no ha cargado en este navegador.');
    }, 4000);
  });
})();
