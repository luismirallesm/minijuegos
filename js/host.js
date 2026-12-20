// Pantalla común (tele / portátil). Es el "cerebro" de la partida:
// guarda jugadores y puntos, decide qué ve cada móvil y ejecuta los minijuegos.

import { crearAnfitrion, modoLocal } from './net.js?v=20261220t';
import { avatarSVG, avatarLibre } from './avatares.js?v=20261220t';
import { activar as activarAudio, sonido } from './sonido.js?v=20261220t';
import { JUEGOS } from './juegos/index.js?v=20261220t';
import { esc, espera, puntosPorPosicion, ordinal } from './util.js?v=20261220t';
import { girarRuleta } from './ruleta.js?v=20261220t';

const MAX_JUGADORES = 8;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const app = document.getElementById('app');
const esquina = document.getElementById('esquina');

const estado = {
  codigo: null,
  fase: 'inicio', // inicio | sala | elegir | juego | marcador | ruleta | final
  jugadores: [], // { id, nombre, avatar, conn, puntos, rtts, vista }
  porConexion: new Map(),
  controles: { lista: [], fn: null },
  juego: null, // instancia del minijuego en marcha
  jugados: 0,
};

// ---------------------------------------------------------------------------
// Jugadores y líder
// ---------------------------------------------------------------------------

const conectados = () => estado.jugadores.filter((j) => j.conn);
const lider = () => conectados()[0] || null;
const jugador = (id) => estado.jugadores.find((j) => j.id === id);

function enviar(j, msg) { if (j && j.conn) j.conn.enviar(msg); }

function enviarVista(j) {
  const esLider = lider() === j;
  enviar(j, { t: 'vista', vista: j.vista, lider: esLider, controles: esLider ? estado.controles.lista : [] });
}

function vista(id, v) {
  const j = jugador(id);
  if (!j) return;
  j.vista = v;
  enviarVista(j);
}

function vistaTodos(v) {
  estado.jugadores.forEach((j) => vista(j.id, typeof v === 'function' ? v(j) : v));
}

/** Botones que verá solo el líder en su móvil. fn(idBoton) se llama al pulsar. */
function ponerControles(lista, fn) {
  estado.controles = { lista, fn };
  const l = lider();
  if (l) enviarVista(l);
}

function esperarLider(texto) {
  return new Promise((r) => ponerControles([{ id: 'ok', texto, principal: true }], () => { ponerControles([], null); r(); }));
}

let liderAnterior = null;
function revisarLider() {
  const l = lider();
  if (l !== liderAnterior) {
    if (liderAnterior) enviarVista(liderAnterior);
    if (l) enviarVista(l);
    liderAnterior = l;
  }
}

// ---------------------------------------------------------------------------
// Red
// ---------------------------------------------------------------------------

function alConectar(conn) {
  conn.enviar({ t: 'ping', ts: performance.now() });
}

function alDatos(conn, msg) {
  const ahora = performance.now();
  if (!msg || typeof msg !== 'object') return;

  if (msg.t === 'hola') return unirse(conn, msg);
  const j = estado.porConexion.get(conn.id);
  if (!j) return;

  if (msg.t === 'pong') {
    j.rtts.push(ahora - msg.ts);
    if (j.rtts.length > 7) j.rtts.shift();
  } else if (msg.t === 'accion') {
    if (estado.juego && estado.juego.alAccion) estado.juego.alAccion(j.id, msg.accion, msg.datos, ahora);
  } else if (msg.t === 'control') {
    if (lider() === j && estado.controles.fn && estado.controles.lista.some((c) => c.id === msg.id)) {
      sonido.pulsa();
      estado.controles.fn(msg.id);
    }
  }
}

function unirse(conn, msg) {
  const id = String(msg.id || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (!id) return;
  const nombre = String(msg.nombre || '').trim().slice(0, 14) || 'Jugador';
  let j = jugador(id);

  if (!j) {
    if (!['sala', 'elegir'].includes(estado.fase)) {
      return conn.enviar({ t: 'rechazo', texto: 'La partida está en pleno minijuego. Espera a que termine y vuelve a intentarlo.' });
    }
    if (estado.jugadores.length >= MAX_JUGADORES) {
      return conn.enviar({ t: 'rechazo', texto: `La sala está llena (máximo ${MAX_JUGADORES} jugadores).` });
    }
    j = {
      id, nombre, puntos: 0, rtts: [], conn: null,
      avatar: avatarLibre(estado.jugadores.map((x) => x.avatar)),
      vista: { tipo: 'mensaje', titulo: '¡Dentro!', texto: 'Mira la tele.' },
    };
    estado.jugadores.push(j);
    sonido.entra();
  } else {
    if (j.conn && j.conn !== conn) estado.porConexion.delete(j.conn.id);
    if (estado.fase === 'sala') j.nombre = nombre;
  }
  j.conn = conn;
  estado.porConexion.set(conn.id, j);
  enviar(j, { t: 'bienvenida', yo: { id: j.id, nombre: j.nombre, avatar: j.avatar } });
  if (estado.fase === 'sala') prepararSala(); // actualiza controles y pantalla
  enviarVista(j);
  revisarLider();
  repintar();
}

function alCerrar(conn) {
  const j = estado.porConexion.get(conn.id);
  estado.porConexion.delete(conn.id);
  if (!j || j.conn !== conn) return;
  j.conn = null;
  if (estado.fase === 'sala') {
    // En la sala, quien se va desaparece (libera hueco y avatar).
    estado.jugadores = estado.jugadores.filter((x) => x !== j);
    prepararSala();
  }
  revisarLider();
  repintar();
}

setInterval(() => {
  const ts = performance.now();
  conectados().forEach((j) => enviar(j, { t: 'ping', ts }));
}, 2000);

/** Latencia de ida (ms) estimada para un jugador: mediana de los últimos RTT / 2. */
function latencia(id) {
  const j = jugador(id);
  if (!j || !j.rtts.length) return 40;
  const s = [...j.rtts].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] / 2;
}

// ---------------------------------------------------------------------------
// Pantallas de la tele
// ---------------------------------------------------------------------------

let repintar = () => {};

function fichaJugador(j, extra = '') {
  const esL = lider() === j;
  return `<div class="ficha ${j.conn ? '' : 'desconectado'}">
    <div class="ficha-avatar">${avatarSVG(j.avatar)}${esL ? '<span class="corona-lider" title="Líder">★</span>' : ''}</div>
    <div class="ficha-nombre">${esc(j.nombre)}</div>${extra}
  </div>`;
}

function urlMando() {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  return `${base}mando.html?sala=${estado.codigo}${modoLocal ? '&local=1' : ''}`;
}

function qrSVG(texto) {
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
}

function pintarSala() {
  const huecos = [];
  for (let i = 0; i < MAX_JUGADORES; i++) {
    const j = estado.jugadores[i];
    huecos.push(j ? fichaJugador(j) : `<div class="ficha vacia"><div class="ficha-avatar">?</div><div class="ficha-nombre">Libre</div></div>`);
  }
  const n = estado.jugadores.length;
  app.innerHTML = `
    <section class="pantalla sala">
      <h1 class="logo">Fiesta de <span>Minijuegos</span></h1>
      <div class="sala-cuerpo">
        <div class="tarjeta qr-caja">
          <div class="qr">${qrSVG(urlMando())}</div>
          <p class="qr-texto">Escanea con el móvil para unirte</p>
          <p class="codigo">Código: <b>${estado.codigo}</b></p>
          <p class="url-pequena">${esc(urlMando().replace(/^https?:\/\//, ''))}</p>
        </div>
        <div class="tarjeta sala-jugadores">
          <h2>Jugadores <small>${n}/${MAX_JUGADORES}</small></h2>
          <div class="rejilla">${huecos.join('')}</div>
          <p class="pista">${n === 0 ? 'Esperando jugadores…' : `<b>${esc(lider() ? lider().nombre : '')}</b> es el líder (★): empezará la partida desde su móvil.`}</p>
        </div>
      </div>
    </section>`;
}

function marcadorHTML(destacarSuma = {}) {
  const orden = [...estado.jugadores].sort((a, b) => b.puntos - a.puntos);
  const res = puntosPorPosicion(orden.map((j) => ({ id: j.id, valor: j.puntos })), false);
  return `<ol class="marcador">${res.map((r) => {
    const j = jugador(r.id);
    const suma = destacarSuma[j.id];
    return `<li class="fila ${j.conn ? '' : 'desconectado'}">
      <span class="puesto">${ordinal(r.puesto)}</span>
      <span class="mini-avatar">${avatarSVG(j.avatar)}</span>
      <span class="nombre">${esc(j.nombre)}${lider() === j ? ' <span class="estrella">★</span>' : ''}</span>
      ${suma != null ? `<span class="suma">+${suma}</span>` : ''}
      <span class="total">${j.puntos}</span>
    </li>`;
  }).join('')}</ol>`;
}

function pintarElegir() {
  app.innerHTML = `
    <section class="pantalla elegir">
      <h1 class="titulo">${estado.jugados ? 'Marcador general' : '¡Empieza la fiesta!'}</h1>
      <div class="elegir-cuerpo">
        <div class="tarjeta">${marcadorHTML()}</div>
        <div class="tarjeta lista-juegos">
          <h2>Minijuegos</h2>
          ${JUEGOS.map((g) => `<div class="juego-item"><span class="icono">${g.icono}</span><span>${esc(g.nombre)}</span></div>`).join('')}
          <p class="pista">${esc(lider() ? lider().nombre : 'El líder')} elige el siguiente minijuego en su móvil.</p>
        </div>
      </div>
    </section>`;
}

// ---------------------------------------------------------------------------
// Flujo de la partida
// ---------------------------------------------------------------------------

function prepararSala() {
  const n = conectados().length;
  ponerControles([{ id: 'empezar', texto: n < 2 ? 'Empezar (solo tú, de prueba)' : `Empezar partida (${n} jugadores)`, principal: true }], () => irAElegir());
  vistaTodos((j) => ({ tipo: 'mensaje', titulo: '¡Estás dentro!', texto: lider() === j ? 'Eres el líder ★. Cuando estéis todos, pulsa Empezar.' : `Esperando a que ${lider() ? lider().nombre : 'el líder'} empiece la partida…` }));
}

function irASala() {
  estado.fase = 'sala';
  // Quien no esté conectado se queda fuera; los puntos vuelven a cero.
  estado.jugadores = estado.jugadores.filter((j) => j.conn);
  estado.jugadores.forEach((j) => { j.puntos = 0; });
  estado.jugados = 0;
  repintar = pintarSala;
  prepararSala();
  repintar();
}

function irAElegir() {
  estado.fase = 'elegir';
  repintar = pintarElegir;
  const lista = JUEGOS.map((g) => ({ id: g.id, texto: `${g.icono} ${g.nombre}` }));
  if (JUEGOS.length > 1) lista.push({ id: 'azar', texto: '🎲 Al azar' });
  if (estado.jugados) lista.push({ id: 'ruleta', texto: '🎡 Ruleta de premios' });
  if (estado.jugados) lista.push({ id: 'fin', texto: '🏁 Terminar partida', secundario: true });
  ponerControles(lista, (id) => {
    if (id === 'fin') return irAFinal();
    if (id === 'ruleta') return irARuleta();
    const g = id === 'azar' ? JUEGOS[Math.floor(Math.random() * JUEGOS.length)] : JUEGOS.find((x) => x.id === id);
    if (g) jugarMinijuego(g);
  });
  vistaTodos((j) => ({ tipo: 'mensaje', titulo: `Llevas ${j.puntos} punto${j.puntos === 1 ? '' : 's'}`, texto: lider() === j ? 'Elige el siguiente minijuego:' : 'El líder está eligiendo minijuego…' }));
  repintar();
}

async function jugarMinijuego(def) {
  estado.fase = 'juego';
  ponerControles([], null);

  // Presentación
  repintar = () => {
    app.innerHTML = `
      <section class="pantalla intro">
        <div class="intro-icono">${def.icono}</div>
        <h1 class="titulo">${esc(def.nombre)}</h1>
        <div class="tarjeta intro-texto">${def.instrucciones}</div>
        <p class="pista">${typeof def.rondas === 'number' ? `${def.rondas} ronda${def.rondas === 1 ? '' : 's'}` : esc(def.rondas)} · Cuando estéis listos, el líder pulsa <b>¡Empezar!</b></p>
      </section>`;
  };
  repintar();
  sonido.fanfarria();
  vistaTodos({ tipo: 'mensaje', titulo: def.nombre, texto: def.instruccionesMovil || 'Mira la tele.' });
  await esperarLider('¡Empezar!');

  // Juego
  const participantes = estado.jugadores.map((j) => ({ id: j.id, nombre: j.nombre, avatar: j.avatar }));
  app.innerHTML = '<section class="pantalla juego"></section>';
  const ctx = {
    el: app.firstElementChild,
    jugadores: participantes,
    rondas: def.rondas,
    vista, vistaTodos, esperarLider, espera, sonido, latencia,
    conectado: (id) => !!(jugador(id) && jugador(id).conn),
    avatarSVG,
  };
  repintar = () => {}; // el minijuego pinta su propia pantalla
  estado.juego = ctx;
  let puntosJuego;
  try {
    puntosJuego = await def.jugar(ctx);
  } catch (e) {
    console.error(e);
    puntosJuego = {};
  }
  estado.juego = null;
  estado.jugados++;

  // Puntos globales según la posición en el minijuego
  const res = puntosPorPosicion(participantes.map((p) => ({ id: p.id, valor: puntosJuego[p.id] || 0 })), false);
  const sumas = {};
  res.forEach((r) => {
    const j = jugador(r.id);
    if (!j) return;
    const pts = r.valor > 0 ? r.puntos : 0;
    sumas[j.id] = pts;
    j.puntos += pts;
  });

  irAMarcador(def, res, sumas);
}

function irAMarcador(def, res, sumas) {
  estado.fase = 'marcador';
  repintar = () => {
    app.innerHTML = `
      <section class="pantalla marcador-pantalla">
        <h1 class="titulo">Resultado: ${esc(def.nombre)}</h1>
        <div class="elegir-cuerpo">
          <div class="tarjeta">
            <h2>En este minijuego</h2>
            <ol class="marcador">${res.map((r) => {
              const j = jugador(r.id);
              return j ? `<li class="fila"><span class="puesto">${ordinal(r.puesto)}</span><span class="mini-avatar">${avatarSVG(j.avatar)}</span><span class="nombre">${esc(j.nombre)}</span><span class="total pequeno">${r.valor} pts</span></li>` : '';
            }).join('')}</ol>
          </div>
          <div class="tarjeta"><h2>Marcador general</h2>${marcadorHTML(sumas)}</div>
        </div>
      </section>`;
  };
  repintar();
  sonido.fanfarria();
  vistaTodos((j) => {
    const r = res.find((x) => x.id === j.id);
    return { tipo: 'resultado', titulo: r && r.valor > 0 ? `${ordinal(r.puesto)} puesto` : 'Sin puntos', grande: `+${sumas[j.id] || 0}`, texto: `Total: ${j.puntos} puntos` };
  });
  ponerControles([
    { id: 'seguir', texto: 'Siguiente minijuego', principal: true },
    { id: 'fin', texto: '🏁 Terminar partida', secundario: true },
  ], (id) => (id === 'fin' ? irAFinal() : irAElegir()));
}

async function irARuleta() {
  if (!conectados().length) return irAElegir();
  estado.fase = 'ruleta';
  ponerControles([], null);
  repintar = () => {}; // la ruleta pinta su propia pantalla
  const ctx = { alAccion: null };
  estado.juego = ctx;
  try {
    await girarRuleta({
      el: app,
      jugadores: estado.jugadores,
      vistaTodos, sonido, avatarSVG,
      escuchar: (fn) => { ctx.alAccion = fn; },
    });
  } catch (e) {
    console.error(e);
  }
  estado.juego = null;
  await esperarLider('Seguir');
  irAElegir();
}

function irAFinal() {
  estado.fase = 'final';
  const orden = [...estado.jugadores].sort((a, b) => b.puntos - a.puntos);
  const res = puntosPorPosicion(orden.map((j) => ({ id: j.id, valor: j.puntos })), false);
  const podio = res.filter((r) => r.puesto <= 3);
  repintar = () => {
    app.innerHTML = `
      <section class="pantalla final">
        <h1 class="titulo">¡Fin de la partida!</h1>
        <div class="final-cuerpo">
          <div class="podio">${podio.map((r) => {
            const j = jugador(r.id);
            return `<div class="podio-puesto p${r.puesto}">${fichaJugador(j, `<div class="ficha-puntos">${j.puntos} pts</div>`)}<div class="peana">${r.puesto}</div></div>`;
          }).join('')}</div>
          <div class="tarjeta">${marcadorHTML()}</div>
        </div>
      </section>`;
  };
  repintar();
  sonido.fanfarria();
  vistaTodos((j) => {
    const r = res.find((x) => x.id === j.id);
    return { tipo: 'resultado', titulo: r.puesto === 1 ? '¡Has ganado!' : 'Partida terminada', grande: ordinal(r.puesto), texto: `${j.puntos} puntos` };
  });
  ponerControles([{ id: 'otra', texto: 'Jugar otra partida', principal: true }], () => irASala());
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

function nuevoCodigo() {
  let c = '';
  for (let i = 0; i < 4; i++) c += LETRAS[Math.floor(Math.random() * LETRAS.length)];
  return c;
}

async function abrirSala() {
  let codigo = sessionStorage.getItem('mj-sala') || nuevoCodigo();
  for (let intento = 0; intento < 6; intento++) {
    try {
      await crearAnfitrion(codigo, {
        conexion: alConectar, datos: alDatos, cierre: alCerrar,
        error: (t) => { esquina.dataset.error = t; },
      });
      estado.codigo = codigo;
      sessionStorage.setItem('mj-sala', codigo);
      return;
    } catch (err) {
      console.warn('No se pudo abrir la sala', codigo, err && err.type);
      if (err && err.type === 'unavailable-id' && intento < 2) { await espera(2500); continue; }
      if (err && err.type === 'unavailable-id') { codigo = nuevoCodigo(); continue; }
      throw err;
    }
  }
  throw new Error('No se pudo crear la sala');
}

document.getElementById('crear').addEventListener('click', async (e) => {
  activarAudio();
  try {
    const pc = document.documentElement.requestFullscreen && !modoLocal ? document.documentElement.requestFullscreen() : null;
    if (pc && pc.catch) pc.catch(() => {});
  } catch (err) { /* algunos navegadores de tele no dejan pantalla completa */ }
  e.target.disabled = true;
  e.target.textContent = 'Creando sala…';
  try {
    await abrirSala();
    esquina.innerHTML = `Sala <b>${estado.codigo}</b>`;
    esquina.hidden = false;
    irASala();
  } catch (err) {
    app.querySelector('.error').textContent = 'No se pudo conectar con el servidor. Comprueba la conexión a internet y recarga la página.';
    e.target.disabled = false;
    e.target.textContent = 'Reintentar';
  }
});

// Atajo para pruebas: ?auto crea la sala sin pulsar el botón
if (new URLSearchParams(location.search).has('auto')) document.getElementById('crear').click();

window.__estado = estado; // para depurar desde la consola
window.__teleLista = true; // lo mira js/compat.js para saber si el código cargó
