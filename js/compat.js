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

  // Solo avisamos de fallos de nuestros propios archivos. Algunos navegadores (sobre todo de
  // Smart TV y Android) y las extensiones meten su código en la página, y si ese código falla
  // («HTMLOUT is not defined») el juego sigue bien: no hay que tapar la pantalla.
  var BASE = location.href.split(/[?#]/)[0].replace(/[^\/]*$/, '');
  function esArchivoNuestro(url) {
    return !!url && url.indexOf(BASE) === 0 && /\.(js|css)$/.test(url.split(/[?#]/)[0]);
  }
  // Una promesa se descarta solo si su traza dice de dónde viene y ningún paso es nuestro.
  function trazaAjena(traza) {
    var pasos = String(traza || '').match(/[^\s()@]+:\d+:\d+/g);
    return !!pasos && !pasos.some(function (p) { return esArchivoNuestro(p.replace(/:\d+:\d+$/, '')); });
  }

  var errores = [];
  var temporizador;
  function cerrar() {
    var caja = document.getElementById('aviso-error');
    if (caja) caja.parentNode.removeChild(caja);
    errores = [];
  }
  function mostrar(txt) {
    errores.push(txt);
    var caja = document.getElementById('aviso-error');
    if (!caja) {
      caja = document.createElement('pre');
      caja.id = 'aviso-error';
      caja.style.cssText = 'position:fixed;left:1rem;right:1rem;bottom:1rem;z-index:9999;margin:0;padding:.8rem 1rem;' +
        'background:#300;color:#fdd;font:16px/1.3 monospace;white-space:pre-wrap;border-radius:8px;max-height:40vh;overflow:auto;cursor:pointer';
      caja.addEventListener('click', cerrar);
      (document.body || document.documentElement).appendChild(caja);
    }
    caja.textContent = 'Error (haz una foto y pásasela a Claude; toca aquí para cerrar):\n' + errores.slice(-5).join('\n') +
      '\n\nNavegador: ' + navigator.userAgent;
    // Con el juego ya en marcha en la tele, el aviso se quita solo para no tapar la partida.
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { if (window.__teleLista) cerrar(); }, 20000);
  }
  window.addEventListener('error', function (e) {
    var recurso = e.target && e.target !== window ? (e.target.src || e.target.href) : '';
    if (!esArchivoNuestro(recurso || e.filename)) return;
    mostrar((e.message || 'Error al cargar ' + recurso) +
      (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    if (r && trazaAjena(r.stack)) return;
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
