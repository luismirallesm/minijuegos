// Móvil = mando. Solo muestra lo que le manda la tele y le envía las pulsaciones.

import { conectar, modoLocal } from './net.js?v=20261225zb';
import { avatarSVG, avatarValido, avatarAlAzar, OPCIONES } from './avatares.js?v=20261225zb';
import { esc } from './util.js?v=20261225zb';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
// En modo local (pruebas con varias pestañas) cada pestaña es un jugador distinto.
const almacen = modoLocal ? sessionStorage : localStorage;

let miId = almacen.getItem('mj-id');
if (!miId) { miId = 'j' + Math.random().toString(36).slice(2, 12); almacen.setItem('mj-id', miId); }

let codigo = (params.get('sala') || '').toUpperCase();
// Clave del respaldo: viene en el QR, detrás de la almohadilla.
const claveRespaldo = (location.hash.match(/k=([0-9a-f]{32})/) || [])[1];
let red = null;
let unido = false; // ya hemos entrado alguna vez en la sala
let reintento = null;
let intentos = 0; // intentos fallidos desde que se pulsó ¡Unirme!
let pulsado = false;

// ---------------------------------------------------------------------------
// Pantalla de entrada
// ---------------------------------------------------------------------------

const inCodigo = $('#codigo');
const inNombre = $('#nombre');
inNombre.value = localStorage.getItem('mj-nombre') || '';
if (codigo) { inCodigo.value = codigo; $('#fila-codigo').hidden = true; $('#sala-txt').textContent = `Sala ${codigo}`; }

$('#form-entrar').addEventListener('submit', (e) => {
  e.preventDefault();
  codigo = inCodigo.value.trim().toUpperCase();
  const nombre = inNombre.value.trim();
  if (!/^[A-Z]{4}$/.test(codigo)) return aviso('El código de sala son 4 letras (lo ves en la tele).');
  if (!nombre) return aviso('Escribe tu nombre.');
  localStorage.setItem('mj-nombre', nombre);
  aviso('');
  pedirPantallaEncendida();
  pedirPermisoRedLocal();
  intentos = 0;
  conectarSala();
});

// Chrome (desde 2025) no deja que una web conecte con aparatos de tu red local, como la tele,
// sin el permiso «Red local». Con la tele de host la conexión va directa a su IP local, así que
// sin ese permiso falla (con otros navegadores o con el portátil de host no pasa).
// Chrome no pide el permiso por WebRTC, pero sí al hacer una petición a una IP local: la hacemos
// (no hace falta que responda nadie) para que salga el aviso y el jugador pulse «Permitir».
let permisoRedLocal = 'desconocido';
function pedirPermisoRedLocal() {
  if (modoLocal || !/Chrome\//.test(navigator.userAgent)) return;
  const pedir = () => {
    try { fetch('http://192.168.0.1:9/', { mode: 'no-cors', cache: 'no-store', targetAddressSpace: 'local' }).catch(() => {}); } catch (e) { /* nada */ }
  };
  try {
    navigator.permissions.query({ name: 'local-network-access' }).then((p) => {
      permisoRedLocal = p.state;
      p.onchange = () => { permisoRedLocal = p.state; if (p.state === 'granted' && !unido) conectarSala(); };
      if (p.state === 'prompt') { pedir(); aviso('Si Chrome te pide permiso para conectar con dispositivos de tu red, pulsa «Permitir».'); }
    }).catch(() => pedir());
  } catch (e) { pedir(); }
}


function aviso(t) { $('#aviso').textContent = t; }

function mostrar(id) {
  document.querySelectorAll('.capa').forEach((c) => { c.hidden = c.id !== id; });
}

// ---------------------------------------------------------------------------
// Conexión
// ---------------------------------------------------------------------------

function conectarSala() {
  clearTimeout(reintento);
  if (red) red.cerrar();
  $('#estado-texto').textContent = unido ? 'Reconectando…' : intentos ? 'Está tardando. Lo intento otra vez…' : 'Conectando con la tele…';
  if (!unido) mostrar('cargando');
  else document.body.classList.add('reconectando');

  red = conectar(codigo, {
    abierto: () => red.enviar({ t: 'hola', id: miId, nombre: localStorage.getItem('mj-nombre'), avatar: avatarGuardado() }),
    datos: recibir,
    cierre: (motivo, redes) => reconectar(motivo, redes),
    error: (tipo) => {
      if (tipo === 'no-existe' && !unido) {
        mostrar('entrar');
        $('#fila-codigo').hidden = false;
        aviso(`No encuentro la sala ${codigo}. Revisa el código de la tele.`);
      } else reconectar();
    },
  }, claveRespaldo);
}

function reconectar(motivo, redes) {
  if (!unido) {
    // Puede ser un corte pasajero: probamos una segunda vez, sola, antes de avisar.
    intentos++;
    if (intentos < 2) { clearTimeout(reintento); reintento = setTimeout(conectarSala, 500); return; }
    mostrar('entrar');
    const enChrome = /Chrome\//.test(navigator.userAgent) && !/SamsungBrowser|Firefox|EdgA|OPR/.test(navigator.userAgent);
    const consejoRed = redes === 'distinta'
      ? ' Parece que este móvil no está en la misma red que la tele: conéctalo a la misma wifi y apaga la VPN.'
      : redes === 'misma' ? ' El móvil y la tele comparten internet, pero la wifi no deja que se vean: apaga la wifi del móvil y prueba con datos.'
      : ' Comprueba que el móvil está en la misma wifi que la tele y sin VPN. Si ya lo está, apaga la wifi del móvil y prueba con datos.';
    const consejo = !enChrome ? ''
      : permisoRedLocal === 'denied' ? ' Chrome tiene bloqueado el permiso «Red local»: toca el icono a la izquierda de la dirección, entra en Permisos y ponlo en Permitir. O abre el enlace con otro navegador (Firefox o Samsung Internet).'
      : ' Si sigue sin ir, abre el enlace con otro navegador (Firefox o Samsung Internet).';
    aviso('No se pudo conectar con la tele.' + consejoRed + consejo + (motivo ? ` (${motivo} · red ${redes} · red local: ${permisoRedLocal}; ${navigator.userAgent.replace(/^Mozilla\/5.0 /, '')})` : ''));
    return;
  }
  document.body.classList.add('reconectando');
  clearTimeout(reintento);
  reintento = setTimeout(conectarSala, 2000);
}

// La tele manda algo cada 2 s. Si deja de llegar (p. ej. el móvil pasa de wifi a datos), el
// navegador puede tardar minutos en dar la conexión por perdida: no esperamos y reconectamos.
const SIN_NOTICIAS = 8000;
let ultimoMensaje = 0;
let ultimaRevision = Date.now();
setInterval(() => {
  const ahora = Date.now();
  // Si el móvil ha estado dormido, damos tiempo a que lleguen mensajes antes de decidir.
  if (ahora - ultimaRevision > 3000) ultimoMensaje = ahora;
  ultimaRevision = ahora;
  if (unido && !document.body.classList.contains('reconectando') && ahora - ultimoMensaje > SIN_NOTICIAS) conectarSala();
}, 1000);

// Al volver a la pestaña (p. ej. tras bloquear el móvil) comprobamos la conexión
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    pedirPantallaEncendida();
    if (unido && document.body.classList.contains('reconectando')) conectarSala();
  }
});

let cerrojo = null;
async function pedirPantallaEncendida() {
  try { if ('wakeLock' in navigator && !cerrojo) { cerrojo = await navigator.wakeLock.request('screen'); cerrojo.addEventListener('release', () => { cerrojo = null; }); } } catch (e) { /* no pasa nada */ }
}

// ---------------------------------------------------------------------------
// Mensajes de la tele
// ---------------------------------------------------------------------------

function recibir(m) {
  ultimoMensaje = Date.now();
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ping') return red.enviar({ t: 'pong', ts: m.ts });
  if (m.t === 'rechazo') {
    unido = false;
    red.cerrar();
    mostrar('entrar');
    aviso(m.texto);
    return;
  }
  if (m.t === 'bienvenida') {
    unido = true;
    document.body.classList.remove('reconectando');
    ponerAvatar(m.yo.avatar);
    $('#yo-nombre').textContent = m.yo.nombre;
    document.title = `${m.yo.nombre} · Mando`;
    mostrar('juego');
    return;
  }
  if (m.t === 'vista') {
    pintarVista(m.vista || {});
    pintarControles(m.lider, m.controles || []);
    $('#cambiar-avatar').hidden = !m.avatar;
    if (!m.avatar) $('#editor').hidden = true; // empieza el juego: se queda lo último elegido
  }
}

// ---------------------------------------------------------------------------
// Editor de avatar: cada toque se guarda y se ve al momento en la tele
// ---------------------------------------------------------------------------

let miAvatar = null;
let parte = 'color';

/** El que eligió este móvil la última vez, o null si nunca lo ha cambiado. */
function avatarGuardado() {
  try { return avatarValido(JSON.parse(almacen.getItem('mj-avatar'))); } catch (e) { return null; }
}

function ponerAvatar(a) {
  miAvatar = a;
  $('#yo-avatar').innerHTML = avatarSVG(a);
  if (!$('#editor').hidden) pintarEditor();
}

function elegirAvatar(a) {
  almacen.setItem('mj-avatar', JSON.stringify(a));
  red.enviar({ t: 'avatar', avatar: a });
  ponerAvatar(a);
}

function pintarEditor() {
  $('#ed-muestra').innerHTML = avatarSVG(miAvatar);
  document.querySelectorAll('.ed-pestanas button').forEach((b) => b.classList.toggle('activa', b.dataset.parte === parte));
  $('#ed-opciones').innerHTML = OPCIONES[parte].map((o) => `<button type="button" class="${miAvatar[parte] === o ? 'activa' : ''}" data-o="${o}">${avatarSVG({ ...miAvatar, [parte]: o })}</button>`).join('');
}

const abrirEditor = () => { if ($('#cambiar-avatar').hidden) return; $('#editor').hidden = false; pintarEditor(); };
$('#cambiar-avatar').addEventListener('click', abrirEditor);
$('#yo-avatar').addEventListener('click', abrirEditor);
$('#ed-listo').addEventListener('click', () => { $('#editor').hidden = true; });
$('#ed-azar').addEventListener('click', () => elegirAvatar(avatarAlAzar()));
document.querySelectorAll('.ed-pestanas button').forEach((b) => b.addEventListener('click', () => {
  parte = b.dataset.parte;
  pintarEditor();
  $('#ed-opciones').scrollTop = 0;
}));
$('#ed-opciones').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) elegirAvatar({ ...miAvatar, [parte]: b.dataset.o });
});

let ultimaVista = '';
let vistaActual = {};
let pararTemporizador = () => {};
let pararDibujo = () => {};
let pararLaberinto = () => {};

function enviarAccion(accion, datos) {
  red.enviar({ t: 'accion', accion, datos });
}

function cabecera(v) {
  return `${v.titulo ? `<h2 data-titulo>${esc(v.titulo)}</h2>` : '<h2 data-titulo hidden></h2>'}
    ${v.texto ? `<p class="texto-vista" data-texto>${esc(v.texto)}</p>` : '<p class="texto-vista" data-texto hidden></p>'}`;
}

function ponerTexto(sel, txt) {
  const e = $('#vista').querySelector(sel);
  if (!e) return;
  e.textContent = txt || '';
  e.hidden = !txt;
}

/** Barra de tiempo local: v.limite = segundos que quedan cuando llega la vista. */
function temporizador(v) {
  pararTemporizador();
  if (!v.limite) return;
  const barra = $('#vista').querySelector('.tiempo-barra i');
  if (!barra) return;
  const t0 = performance.now();
  const total = v.limite * 1000;
  let marco;
  const paso = () => {
    const f = Math.max(0, 1 - (performance.now() - t0) / total);
    barra.style.width = `${f * 100}%`;
    barra.classList.toggle('poco', f < 0.25);
    if (f > 0) marco = requestAnimationFrame(paso);
  };
  marco = requestAnimationFrame(paso);
  pararTemporizador = () => cancelAnimationFrame(marco);
}
const barraTiempo = (v) => (v.limite ? '<div class="tiempo-barra"><i></i></div>' : '');

function pintarVista(v) {
  const clave = JSON.stringify(v);
  if (clave === ultimaVista) return; // evita repintar (y re-habilitar botones) sin cambios
  ultimaVista = clave;
  const zona = $('#vista');
  const anterior = vistaActual;
  vistaActual = v;

  // Misma caja de texto (p. ej. un intento fallido en Dibuja y adivina): solo
  // cambiamos los textos para no cerrar el teclado del móvil.
  if (v.tipo === 'texto' && anterior.tipo === 'texto' && v.id && v.id === anterior.id) {
    ponerTexto('[data-titulo]', v.titulo);
    ponerTexto('[data-texto]', v.texto);
    ponerTexto('[data-aviso]', v.aviso);
    const i = zona.querySelector('input');
    if (v.limpiar !== anterior.limpiar && i) { i.value = ''; i.focus(); }
    zona.querySelector('button[type=submit]').disabled = false;
    return;
  }

  // Mismo laberinto: el móvil manda sobre su propia bolita, no repintamos
  if (v.tipo === 'laberinto' && anterior.tipo === 'laberinto' && v.id === anterior.id) return;

  pararTemporizador();
  pararDibujo();
  pararLaberinto();
  pulsado = false;
  document.body.classList.toggle('dibujando', v.tipo === 'dibujo' || v.tipo === 'laberinto');

  if (v.tipo === 'boton') {
    zona.innerHTML = `<button class="boton-gordo" id="gordo">${esc(v.texto)}</button>${v.pie ? `<p class="pie">${esc(v.pie)}</p>` : ''}`;
    const b = $('#gordo');
    // pointerdown responde antes que click (importante para los minijuegos de tiempo)
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pulsado) return;
      pulsado = true;
      enviarAccion(v.accion);
      b.classList.add('pulsado');
      b.disabled = true;
      if (navigator.vibrate) navigator.vibrate(60);
    });
  } else if (v.tipo === 'numero') {
    pintarNumero(zona, v);
  } else if (v.tipo === 'texto') {
    pintarTextoLibre(zona, v);
  } else if (v.tipo === 'opciones') {
    pintarOpciones(zona, v);
  } else if (v.tipo === 'dibujo') {
    pintarDibujo(zona, v);
  } else if (v.tipo === 'laberinto') {
    pintarLaberinto(zona, v);
  } else {
    const clase = v.tipo === 'resultado' ? 'resultado' : 'mensaje';
    zona.innerHTML = `<div class="${clase}">
      ${v.titulo ? `<h2>${esc(v.titulo)}</h2>` : ''}
      ${v.grande ? `<div class="grande">${esc(v.grande)}</div>` : ''}
      ${v.texto ? `<p>${esc(v.texto)}</p>` : ''}
    </div>`;
  }
  temporizador(v);
}

// --- Teclado numérico -------------------------------------------------------
function pintarNumero(zona, v) {
  const max = String(v.max || 999).length;
  zona.innerHTML = `<div class="caja-numero">
    ${cabecera(v)}${barraTiempo(v)}
    <div class="pantalla-numero" id="num">&nbsp;</div>
    ${v.unidad ? `<p class="unidad-numero">${esc(v.unidad)}</p>` : ''}
    <div class="teclado">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-n="${n}">${n}</button>`).join('')}
      <button data-n="borrar" class="tecla-borrar" aria-label="Borrar">⌫</button>
      <button data-n="0">0</button>
      <button data-n="ok" class="tecla-ok" disabled>OK</button>
    </div>
  </div>`;
  let valor = '';
  const num = $('#num');
  const ok = zona.querySelector('.tecla-ok');
  // Con números largos se ponen puntos de miles para que se lean bien
  const pintar = () => { num.innerHTML = valor ? esc(valor.length > 4 ? Number(valor).toLocaleString('es-ES') : valor) : '&nbsp;'; num.classList.toggle('largo', valor.length > 6); ok.disabled = !valor; };
  zona.querySelectorAll('.teclado button').forEach((b) => b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (pulsado) return;
    const n = b.dataset.n;
    if (n === 'borrar') valor = valor.slice(0, -1);
    else if (n === 'ok') {
      if (!valor) return;
      pulsado = true;
      num.textContent = '✅'; // que nadie vea el número mientras contesta la tele
      enviarAccion(v.accion, { n: Number(valor) });
      zona.querySelectorAll('.teclado button').forEach((x) => { x.disabled = true; });
      if (navigator.vibrate) navigator.vibrate(60);
      return;
    } else if (valor.length < max) valor = (valor + n).replace(/^0+(?=\d)/, '');
    if (navigator.vibrate) navigator.vibrate(15);
    pintar();
  }));
}

// --- Texto libre ------------------------------------------------------------
function pintarTextoLibre(zona, v) {
  zona.innerHTML = `<form class="caja-texto" autocomplete="off">
    ${cabecera(v)}${barraTiempo(v)}
    <input name="t" maxlength="${v.max || 40}" placeholder="${esc(v.placeholder || 'Escribe aquí')}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send">
    <button class="control principal" type="submit">${esc(v.boton || 'Enviar')}</button>
    <p class="aviso-vista" data-aviso ${v.aviso ? '' : 'hidden'}>${esc(v.aviso || '')}</p>
  </form>`;
  const f = zona.querySelector('form');
  const i = f.querySelector('input');
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const texto = i.value.trim();
    if (!texto) return;
    f.querySelector('button').disabled = true;
    enviarAccion(v.accion, { texto });
    // Si la tele no responde, lo volvemos a activar
    setTimeout(() => { const b = f.querySelector('button'); if (b) b.disabled = false; }, 2500);
  });
  setTimeout(() => i.focus(), 50);
}

// --- Opciones ---------------------------------------------------------------
function pintarOpciones(zona, v) {
  zona.innerHTML = `<div class="caja-opciones">
    ${cabecera(v)}${barraTiempo(v)}
    <div class="opciones">${(v.opciones || []).map((o, i) => `<button class="opcion c${(o.c != null ? o.c : i) % 8}" data-id="${esc(o.id)}">${esc(o.texto)}</button>`).join('')}</div>
  </div>`;
  zona.querySelectorAll('.opcion').forEach((b) => b.addEventListener('click', () => {
    if (pulsado) return;
    pulsado = true;
    enviarAccion(v.accion, { id: b.dataset.id });
    zona.querySelectorAll('.opcion').forEach((x) => { x.disabled = true; });
    if (navigator.vibrate) navigator.vibrate(40);
  }));
}

// --- Dibujo -----------------------------------------------------------------
const COLORES = ['#1b1240', '#e8233f', '#1f6fe0', '#1c9e4a', '#ffb400', '#8a4b20', '#ff6fb8', '#ffffff'];

function pintarDibujo(zona, v) {
  zona.innerHTML = `<div class="caja-dibujo">
    <div class="dibujo-palabra">Dibuja: <b>${esc(v.palabra)}</b></div>
    ${barraTiempo(v)}
    <canvas id="lienzo" width="1000" height="1000"></canvas>
    <div class="herramientas">
      ${COLORES.map((c, i) => `<button class="color ${i === 0 ? 'activo' : ''}" data-c="${c}" style="background:${c}" aria-label="Color"></button>`).join('')}
    </div>
    <div class="herramientas">
      <button class="grosor activo" data-g="10">Fino</button>
      <button class="grosor" data-g="28">Gordo</button>
      <button class="accion-dibujo" data-a="deshacer">↶ Deshacer</button>
      <button class="accion-dibujo" data-a="borrar">🗑 Borrar</button>
    </div>
  </div>`;
  const lienzo = $('#lienzo');
  const g = lienzo.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  let color = COLORES[0];
  let grosor = 10;
  const trazos = []; // para deshacer en local
  let actual = null;
  let pendiente = [];
  let nTrazo = 0;

  const repintarTodo = () => {
    g.clearRect(0, 0, 1000, 1000);
    trazos.forEach((t) => dibujarTrazo(g, t));
  };
  const punto = (e) => {
    const r = lienzo.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000)];
  };
  const vaciar = () => {
    if (!actual || !pendiente.length) return;
    enviarAccion('trazo', { id: actual.id, c: actual.c, g: actual.g, p: pendiente });
    pendiente = [];
  };
  const envio = setInterval(vaciar, 60);
  pararDibujo = () => { clearInterval(envio); pararDibujo = () => {}; };

  lienzo.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    lienzo.setPointerCapture(e.pointerId);
    const p = punto(e);
    actual = { id: `${miId}-${++nTrazo}`, c: color, g: grosor, p: [...p] };
    trazos.push(actual);
    pendiente = [...p];
    dibujarTrazo(g, actual);
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!actual) return;
    const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of lista) {
      const p = punto(ev);
      const n = actual.p.length;
      if (Math.abs(p[0] - actual.p[n - 2]) + Math.abs(p[1] - actual.p[n - 1]) < 4) continue;
      g.strokeStyle = actual.c; g.lineWidth = actual.g;
      g.beginPath(); g.moveTo(actual.p[n - 2], actual.p[n - 1]); g.lineTo(p[0], p[1]); g.stroke();
      actual.p.push(...p);
      pendiente.push(...p);
    }
  });
  const soltar = () => { vaciar(); actual = null; };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);

  zona.querySelectorAll('.color').forEach((b) => b.addEventListener('click', () => {
    color = b.dataset.c;
    zona.querySelectorAll('.color').forEach((x) => x.classList.toggle('activo', x === b));
  }));
  zona.querySelectorAll('.grosor').forEach((b) => b.addEventListener('click', () => {
    grosor = Number(b.dataset.g);
    zona.querySelectorAll('.grosor').forEach((x) => x.classList.toggle('activo', x === b));
  }));
  zona.querySelectorAll('.accion-dibujo').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.a === 'deshacer') { trazos.pop(); enviarAccion('deshacer'); }
    else { trazos.length = 0; enviarAccion('borrar'); }
    repintarTodo();
  }));
}

function dibujarTrazo(g, t) {
  g.strokeStyle = t.c; g.fillStyle = t.c; g.lineWidth = t.g;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (t.p.length <= 2) { g.beginPath(); g.arc(t.p[0], t.p[1], t.g / 2, 0, Math.PI * 2); g.fill(); return; }
  g.beginPath();
  g.moveTo(t.p[0], t.p[1]);
  for (let i = 2; i < t.p.length; i += 2) g.lineTo(t.p[i], t.p[i + 1]);
  g.stroke();
}

// --- Laberinto -------------------------------------------------------------
function pintarLaberinto(zona, v) {
  const ancho = v.ancho, alto = v.alto;
  const celdas = [...String(v.celdas)].map((c) => parseInt(c, 16));
  const salida = ancho * alto - 1;
  zona.innerHTML = `<div class="caja-laberinto">
    ${barraTiempo(v)}
    <div class="lb-aviso" id="lb-aviso">Arrastra tu bolita hasta la ⭐</div>
    <canvas id="lb-movil"></canvas>
  </div>`;
  const lienzo = $('#lb-movil');
  const aviso = $('#lb-aviso');
  // Tamaño: lo que quepa en pantalla
  const caja = zona.getBoundingClientRect();
  const libreAlto = window.innerHeight - lienzo.getBoundingClientRect().top - 16;
  const lado = Math.max(14, Math.floor(Math.min((caja.width - 4) / ancho, libreAlto / alto)));
  const ppp = window.devicePixelRatio || 1;
  const m = 3; // margen para el grosor de las paredes
  lienzo.style.width = `${ancho * lado + 2 * m}px`;
  lienzo.style.height = `${alto * lado + 2 * m}px`;
  lienzo.width = (ancho * lado + 2 * m) * ppp;
  lienzo.height = (alto * lado + 2 * m) * ppp;
  const g = lienzo.getContext('2d');

  // Fondo con las paredes, pintado una vez
  const fondo = document.createElement('canvas');
  fondo.width = lienzo.width; fondo.height = lienzo.height;
  const gf = fondo.getContext('2d');
  gf.scale(ppp, ppp); gf.translate(m, m);
  gf.fillStyle = '#fff'; gf.fillRect(0, 0, ancho * lado, alto * lado);
  gf.fillStyle = '#d9fbe5'; gf.fillRect(0, 0, lado, lado);
  gf.fillStyle = '#fff3b0'; gf.fillRect((ancho - 1) * lado, (alto - 1) * lado, lado, lado);
  gf.font = `${lado * 0.7}px sans-serif`; gf.textAlign = 'center'; gf.textBaseline = 'middle';
  gf.fillText('⭐', (ancho - 0.5) * lado, (alto - 0.5) * lado);
  gf.strokeStyle = '#1b1240'; gf.lineWidth = Math.max(3, lado * 0.12); gf.lineCap = 'round';
  gf.beginPath();
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const c = celdas[y * ancho + x], x0 = x * lado, y0 = y * lado;
      if (!(c & 1)) { gf.moveTo(x0, y0); gf.lineTo(x0 + lado, y0); }
      if (!(c & 8)) { gf.moveTo(x0, y0); gf.lineTo(x0, y0 + lado); }
      if (y === alto - 1 && !(c & 4)) { gf.moveTo(x0, y0 + lado); gf.lineTo(x0 + lado, y0 + lado); }
      if (x === ancho - 1 && !(c & 2)) { gf.moveTo(x0 + lado, y0); gf.lineTo(x0 + lado, y0 + lado); }
    }
  }
  gf.stroke();

  const DIRS = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];
  const abierto = (a, b) => {
    const ax = a % ancho, ay = Math.floor(a / ancho), bx = b % ancho, by = Math.floor(b / ancho);
    const d = DIRS.find(([, dx, dy]) => ax + dx === bx && ay + dy === by);
    return !!d && !!(celdas[a] & d[0]);
  };
  let pos = Number.isInteger(v.desde) && v.desde >= 0 && v.desde < celdas.length ? v.desde : 0;
  const rastro = [pos];
  let pendiente = [];
  let agarrado = false; // el dedo lleva la bolita
  let choque = 0; // instante del último choque (para el parpadeo rojo)
  let ultimo = null; // última posición del dedo, en px del lienzo
  let terminado = false;

  const centro = (i) => [m + (i % ancho + 0.5) * lado, m + (Math.floor(i / ancho) + 0.5) * lado];
  const celdaEn = (px, py) => {
    const x = Math.floor((px - m) / lado), y = Math.floor((py - m) / lado);
    return x < 0 || y < 0 || x >= ancho || y >= alto ? -1 : y * ancho + x;
  };
  const mover = (b) => {
    if (rastro.length > 1 && rastro[rastro.length - 2] === b) rastro.pop(); else rastro.push(b);
    pos = b;
    pendiente.push(b);
    if (b === salida) {
      terminado = true; agarrado = false;
      aviso.textContent = '¡Salida! ⭐';
      enviar();
      if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
    }
  };
  const chocar = () => {
    agarrado = false;
    choque = performance.now();
    aviso.textContent = '¡Pared! Vuelve a tu bolita';
    aviso.classList.add('mal');
    if (navigator.vibrate) navigator.vibrate(80);
  };
  /** Intenta llevar la bolita a la celda c. */
  const intentar = (c) => {
    if (c === pos || c < 0) return c >= 0;
    if (abierto(pos, c)) { mover(c); return true; }
    // En diagonal: probamos pasando por una de las dos esquinas
    const px = pos % ancho, py = Math.floor(pos / ancho), cx = c % ancho, cy = Math.floor(c / ancho);
    if (Math.abs(px - cx) === 1 && Math.abs(py - cy) === 1) {
      for (const mid of [py * ancho + cx, cy * ancho + px]) {
        if (abierto(pos, mid) && abierto(mid, c)) { mover(mid); mover(c); return true; }
      }
    }
    return false;
  };
  const punto = (e) => {
    const r = lienzo.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const seguir = (p) => {
    // Recorremos el tramo en pasitos para no saltarnos ninguna pared
    const [x0, y0] = ultimo || p;
    const pasos = Math.max(1, Math.ceil(Math.hypot(p[0] - x0, p[1] - y0) / (lado / 5)));
    for (let k = 1; k <= pasos && agarrado && !terminado; k++) {
      const c = celdaEn(x0 + ((p[0] - x0) * k) / pasos, y0 + ((p[1] - y0) * k) / pasos);
      if (!intentar(c)) chocar();
    }
    ultimo = p;
  };

  lienzo.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (terminado) return;
    lienzo.setPointerCapture(e.pointerId);
    const p = punto(e);
    const [cx, cy] = centro(pos);
    // Hay que coger la bolita (con un poco de margen para dedos gordos)
    if (Math.hypot(p[0] - cx, p[1] - cy) <= lado * 0.95 || celdaEn(p[0], p[1]) === pos) {
      agarrado = true;
      ultimo = [cx, cy];
      aviso.textContent = '¡Sigue!';
      aviso.classList.remove('mal');
      seguir(p);
    } else {
      aviso.textContent = 'Pon el dedo sobre tu bolita';
    }
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!agarrado) {
      // Si tras chocar el dedo vuelve a la bolita, la recoge sin levantarlo
      if (e.buttons && !terminado && celdaEn(...punto(e)) === pos) { agarrado = true; ultimo = punto(e); aviso.textContent = '¡Sigue!'; aviso.classList.remove('mal'); }
      return;
    }
    const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of lista) seguir(punto(ev));
  });
  const soltar = () => { agarrado = false; ultimo = null; };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);

  const enviar = () => {
    if (!pendiente.length) return;
    enviarAccion(v.accion, { c: pendiente });
    pendiente = [];
  };
  const envio = setInterval(enviar, 80);

  let marco;
  const pintar = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, lienzo.width, lienzo.height);
    g.drawImage(fondo, 0, 0);
    g.scale(ppp, ppp);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (rastro.length > 1) {
      g.strokeStyle = v.color || '#ff4d5e'; g.globalAlpha = 0.5; g.lineWidth = lado * 0.3;
      g.beginPath();
      rastro.forEach((i, n) => { const [x, y] = centro(i); n ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.globalAlpha = 1;
    }
    const [x, y] = centro(pos);
    const rojo = performance.now() - choque < 350;
    const latido = agarrado ? 1 : 1 + 0.12 * Math.sin(performance.now() / 150);
    g.fillStyle = rojo ? '#e0003a' : (v.color || '#ff4d5e');
    g.strokeStyle = rojo ? '#fff' : '#1b1240'; g.lineWidth = Math.max(2, lado * 0.08);
    g.beginPath(); g.arc(x, y, lado * 0.32 * latido, 0, Math.PI * 2); g.fill(); g.stroke();
    marco = requestAnimationFrame(pintar);
  };
  pintar();
  pararLaberinto = () => { enviar(); clearInterval(envio); cancelAnimationFrame(marco); pararLaberinto = () => {}; };
}

function pintarControles(esLider, lista) {
  $('#yo-lider').hidden = !esLider;
  const zona = $('#controles');
  zona.hidden = !lista.length;
  zona.classList.toggle('numeros', lista.some((c) => c.mini));
  zona.classList.toggle('oferta', !esLider);
  zona.innerHTML = lista.map((c) => `<button class="control ${c.mini ? 'mini' : ''} ${c.principal ? 'principal' : ''} ${c.secundario ? 'secundario' : ''}" data-id="${esc(c.id)}">${esc(c.texto)}</button>`).join('');
  zona.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    zona.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    red.enviar({ t: 'control', id: b.dataset.id });
    // Si la tele no responde, los volvemos a activar
    setTimeout(() => zona.querySelectorAll('button').forEach((x) => { x.disabled = false; }), 1500);
  }));
}

// Si llegamos con el nombre ya guardado y el código en la URL, entramos directamente
if (codigo && inNombre.value && params.has('auto')) $('#form-entrar').requestSubmit();
inNombre.focus();
