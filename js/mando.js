// Móvil = mando. Solo muestra lo que le manda la tele y le envía las pulsaciones.

import { conectar, modoLocal } from './net.js';
import { avatarSVG } from './avatares.js';
import { esc } from './util.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
// En modo local (pruebas con varias pestañas) cada pestaña es un jugador distinto.
const almacen = modoLocal ? sessionStorage : localStorage;

let miId = almacen.getItem('mj-id');
if (!miId) { miId = 'j' + Math.random().toString(36).slice(2, 12); almacen.setItem('mj-id', miId); }

let codigo = (params.get('sala') || '').toUpperCase();
let red = null;
let unido = false; // ya hemos entrado alguna vez en la sala
let reintento = null;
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
  conectarSala();
});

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
  $('#estado-texto').textContent = unido ? 'Reconectando…' : 'Conectando con la tele…';
  if (!unido) mostrar('cargando');
  else document.body.classList.add('reconectando');

  red = conectar(codigo, {
    abierto: () => red.enviar({ t: 'hola', id: miId, nombre: localStorage.getItem('mj-nombre') }),
    datos: recibir,
    cierre: () => reconectar(),
    error: (tipo) => {
      if (tipo === 'no-existe' && !unido) {
        mostrar('entrar');
        $('#fila-codigo').hidden = false;
        aviso(`No encuentro la sala ${codigo}. Revisa el código de la tele.`);
      } else reconectar();
    },
  });
}

function reconectar() {
  if (!unido) { mostrar('entrar'); aviso('Se perdió la conexión. Vuelve a intentarlo.'); return; }
  document.body.classList.add('reconectando');
  clearTimeout(reintento);
  reintento = setTimeout(conectarSala, 2000);
}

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
    $('#yo-avatar').innerHTML = avatarSVG(m.yo.avatar);
    $('#yo-nombre').textContent = m.yo.nombre;
    document.title = `${m.yo.nombre} · Mando`;
    mostrar('juego');
    return;
  }
  if (m.t === 'vista') {
    pintarVista(m.vista || {});
    pintarControles(m.lider, m.controles || []);
  }
}

let ultimaVista = '';
let vistaActual = {};
let pararTemporizador = () => {};
let pararDibujo = () => {};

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

  pararTemporizador();
  pararDibujo();
  pulsado = false;
  document.body.classList.toggle('dibujando', v.tipo === 'dibujo');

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
    <div class="opciones">${(v.opciones || []).map((o, i) => `<button class="opcion c${(o.c ?? i) % 8}" data-id="${esc(o.id)}">${esc(o.texto)}</button>`).join('')}</div>
  </div>`;
  zona.querySelectorAll('.opcion').forEach((b) => b.addEventListener('click', () => {
    if (pulsado) return;
    pulsado = true;
    enviarAccion(v.accion, { id: b.dataset.id });
    zona.querySelectorAll('.opcion').forEach((x) => { x.disabled = true; });
    b.classList.add('elegida');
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

function pintarControles(esLider, lista) {
  $('#yo-lider').hidden = !esLider;
  const zona = $('#controles');
  zona.hidden = !lista.length;
  zona.innerHTML = lista.map((c) => `<button class="control ${c.principal ? 'principal' : ''} ${c.secundario ? 'secundario' : ''}" data-id="${esc(c.id)}">${esc(c.texto)}</button>`).join('');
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
