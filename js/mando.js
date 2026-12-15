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
function pintarVista(v) {
  const clave = JSON.stringify(v);
  if (clave === ultimaVista) return; // evita repintar (y re-habilitar botones) sin cambios
  ultimaVista = clave;
  const zona = $('#vista');
  pulsado = false;

  if (v.tipo === 'boton') {
    zona.innerHTML = `<button class="boton-gordo" id="gordo">${esc(v.texto)}</button>${v.pie ? `<p class="pie">${esc(v.pie)}</p>` : ''}`;
    const b = $('#gordo');
    // pointerdown responde antes que click (importante para los minijuegos de tiempo)
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pulsado) return;
      pulsado = true;
      red.enviar({ t: 'accion', accion: v.accion });
      b.classList.add('pulsado');
      b.disabled = true;
      if (navigator.vibrate) navigator.vibrate(60);
    });
  } else {
    const clase = v.tipo === 'resultado' ? 'resultado' : 'mensaje';
    zona.innerHTML = `<div class="${clase}">
      ${v.titulo ? `<h2>${esc(v.titulo)}</h2>` : ''}
      ${v.grande ? `<div class="grande">${esc(v.grande)}</div>` : ''}
      ${v.texto ? `<p>${esc(v.texto)}</p>` : ''}
    </div>`;
  }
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
