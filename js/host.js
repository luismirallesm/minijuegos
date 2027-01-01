// Pantalla común (tele / portátil). Es el "cerebro" de la partida:
// guarda jugadores y puntos, decide qué ve cada móvil y ejecuta los minijuegos.

import { crearAnfitrion, modoLocal } from './net.js?v=20270101a';
import { hayRespaldo, claveValida, nuevaClave } from './respaldo.js?v=20270101a';
import { avatarSVG, avatarLibre, avatarValido } from './avatares.js?v=20270101a';
import { activar as activarAudio, cambiarModo, estadoSonido, iniciarSonido, sonido } from './sonido.js?v=20270101a';
import { JUEGOS } from './juegos/index.js?v=20270101a';
import { esc, espera, puntosPorPosicion, ordinal } from './util.js?v=20270101a';
import { girarRuleta } from './ruleta.js?v=20270101a';

const MAX_JUGADORES = 20;
const MIN_JUGADORES = 2;
const MAX_RONDAS = 10;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const app = document.getElementById('app');
const esquina = document.getElementById('esquina');

const estado = {
  codigo: null,
  fase: 'inicio', // inicio | sala | elegir | juego | marcador | ruleta | final
  jugadores: [], // { id, nombre, avatar, conn, puntos, rtts, vista }
  porConexion: new Map(),
  controles: { lista: [], fn: null },
  lider: null, // id de quien pulsó «Yo soy el líder» (o a quien se lo pasaron)
  sinLider: 0, // instante en que se desconectó el líder
  pasando: false, // el líder está eligiendo a quién pasárselo
  juego: null, // instancia del minijuego en marcha
  jugados: 0,
  objetivo: null, // nº de jugadores que eligió el líder (null = aún no)
};

const plazas = () => estado.objetivo || MAX_JUGADORES;

// ---------------------------------------------------------------------------
// Jugadores y líder
// ---------------------------------------------------------------------------

const conectados = () => estado.jugadores.filter((j) => j.conn);
const jugador = (id) => estado.jugadores.find((j) => j.id === id);
/** El líder, si hay y está conectado. Si se va y nadie le releva, lo recupera al volver. */
const lider = () => { const j = jugador(estado.lider); return j && j.conn ? j : null; };

// Sin líder, el puesto se ofrece a todos: siempre en la sala y, con la partida en marcha, solo
// cuando el juego lo necesita para seguir y ha tenido un rato para volver.
const ESPERA_LIDER = 10000;
const OFRECER = [{ id: 'soy-lider', texto: '★ Yo soy el líder', principal: true }];
const seOfrece = () => !lider() && (estado.fase === 'sala'
  || (estado.controles.lista.length > 0 && performance.now() - estado.sinLider >= ESPERA_LIDER));

function enviar(j, msg) { if (j && j.conn) j.conn.enviar(msg); }

/** El avatar se cambia mientras se espera: en la sala, entre juegos y al leer las instrucciones. */
const puedeCambiarAvatar = () => estado.fase !== 'ruleta' && !estado.juego;

function cambiarAvatar(j, avatar) {
  const nuevo = avatarValido(avatar);
  if (!nuevo) return;
  j.avatar = nuevo;
  // Solo cambiamos su dibujo, sin repintar la pantalla: pueden estar tocando todos a la vez.
  app.querySelectorAll(`[data-avatar="${j.id}"] .avatar-svg`).forEach((e) => { e.outerHTML = avatarSVG(nuevo); });
}

function enviarVista(j) {
  const esLider = lider() === j;
  enviar(j, { t: 'vista', vista: j.vista, lider: esLider, avatar: puedeCambiarAvatar(), controles: esLider ? estado.controles.lista : seOfrece() ? OFRECER : [] });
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
  else enviarATodos();
}

const enviarATodos = () => { conectados().forEach(enviarVista); pintarEsquina(); };

function nombrarLider(id) {
  estado.lider = id;
  estado.pasando = false;
  sonido.entra();
  if (estado.fase === 'sala') prepararSala();
  else if (estado.fase === 'elegir') irAElegir();
  revisarLider();
  repintar();
}

const PASAR = { id: 'pasar', texto: '★ Pasar el líder a otro', secundario: true };

/** El líder elige a quién pasarle el puesto. volver() repone los controles que había. */
function pasarLider(volver) {
  const yo = lider();
  estado.pasando = true;
  ponerControles([
    ...conectados().filter((j) => j !== yo).map((j) => ({ id: 'a-' + j.id, texto: `★ ${j.nombre}` })),
    { id: 'volver', texto: 'Volver', secundario: true },
  ], (id) => {
    estado.pasando = false;
    const j = id === 'volver' ? null : jugador(id.slice(2));
    if (j && j.conn) nombrarLider(j.id);
    volver();
  });
}

function esperarLider(texto) {
  return new Promise((r) => ponerControles([{ id: 'ok', texto, principal: true }], () => { ponerControles([], null); r(); }));
}

let liderAnterior = null;
function revisarLider() {
  const l = lider();
  if (l !== liderAnterior) {
    liderAnterior = l;
    enviarATodos();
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
  } else if (msg.t === 'avatar') {
    cambiarAvatar(j, msg.avatar);
  } else if (msg.t === 'control' && msg.id === 'soy-lider') {
    if (seOfrece()) nombrarLider(j.id);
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
    if (estado.jugadores.length >= plazas()) {
      return conn.enviar({ t: 'rechazo', texto: `La sala está llena (${plazas()} jugadores).` });
    }
    j = {
      id, nombre, puntos: 0, rtts: [], conn: null,
      avatar: avatarValido(msg.avatar) || avatarLibre(estado.jugadores.map((x) => x.avatar)),
      vista: { tipo: 'mensaje', titulo: '¡Dentro!', texto: 'Mira la tele.' },
    };
    estado.jugadores.push(j);
    sonido.entra();
  } else {
    if (j.conn && j.conn !== conn) estado.porConexion.delete(j.conn.id);
    if (estado.fase === 'sala') j.nombre = nombre;
    cambiarAvatar(j, msg.avatar); // por si lo cambió durante un corte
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
  if (j.id === estado.lider) {
    estado.pasando = false;
    estado.sinLider = performance.now();
    setTimeout(() => { if (!lider()) { enviarATodos(); repintar(); } }, ESPERA_LIDER + 100);
  }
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

function pintarEsquina() {
  const falta = estado.fase !== 'sala' && seOfrece();
  esquina.innerHTML = `Sala <b>${estado.codigo}</b>${falta ? ' · Falta el líder: pulsa «Yo soy el líder» en tu móvil' : ''}`;
}

// Botón de la sala para activar o probar el sonido. La tele no puede saber si se oye de verdad,
// así que si no suena, cada pulsación prueba la otra manera (ver sonido.js).
const botonSonido = document.getElementById('boton-sonido');
let activadoEn = -1e9; // cuándo se activó el sonido pulsando algo

function pintarSonido() {
  botonSonido.hidden = estado.fase !== 'sala';
  const { modo, activo } = estadoSonido();
  botonSonido.textContent = activo
    ? `🔊 Sonido ${modo === 'web' ? 1 : 2} · ¿No se oye? Pulsa aquí`
    : '🔇 Pulsa aquí para activar el sonido';
}
iniciarSonido(pintarSonido);
botonSonido.addEventListener('click', () => {
  // Si esta misma pulsación es la que lo ha activado, ya ha sonado: aún no hay que cambiar nada.
  if (performance.now() - activadoEn > 1000) cambiarModo();
});

let repintarPantalla = () => {};
// Con más de 8 jugadores la tele usa diseños más compactos (ver .mas-de-8 y .mas-de-16 en tele.css).
let repintar = () => {
  document.body.classList.toggle('mas-de-8', estado.jugadores.length > 8);
  document.body.classList.toggle('mas-de-16', estado.jugadores.length > 16);
  pintarSonido();
  repintarPantalla();
};

function fichaJugador(j, extra = '') {
  const esL = lider() === j;
  return `<div class="ficha ${j.conn ? '' : 'desconectado'}">
    <div class="ficha-avatar" data-avatar="${j.id}">${avatarSVG(j.avatar)}${esL ? '<span class="corona-lider" title="Líder">★</span>' : ''}</div>
    <div class="ficha-nombre">${esc(j.nombre)}</div>${extra}
  </div>`;
}

// Clave para cifrar la conexión de respaldo (ver respaldo.js). Se conserva al recargar, como el código.
let claveRespaldo = '';
if (hayRespaldo && !modoLocal) {
  claveRespaldo = sessionStorage.getItem('mj-clave');
  if (!claveValida(claveRespaldo)) { claveRespaldo = nuevaClave(); sessionStorage.setItem('mj-clave', claveRespaldo); }
}

function urlMando() {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  // «v» hace que el móvil no use un mando.html viejo de la caché (cambia con cada versión).
  const guion = document.querySelector('script[src*="host.js"]');
  const v = ((guion && guion.getAttribute('src') || '').match(/[?&]v=(\w+)/) || [])[1];
  return `${base}mando.html?sala=${estado.codigo}${modoLocal ? '&local=1' : ''}${v ? '&v=' + v : ''}${claveRespaldo ? '#k=' + claveRespaldo : ''}`;
}

function qrSVG(texto) {
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
}

// Con un portátil de anfitrión, el navegador esconde su IP local tras un nombre «.local», y en
// algunas redes los móviles no pueden resolverlo. Chrome y Edge dejan de esconderla si la página
// tiene permiso de micrófono: lo pedimos solo si alguien pulsa el botón, y lo soltamos al momento.
// Las teles antiguas no esconden la IP, así que ahí no hace falta.
const puedeAyudarRed = !modoLocal && /Chrome\//.test(navigator.userAgent)
  && !/Tizen|Web0S|SMART-TV|SmartTV|Android/i.test(navigator.userAgent)
  && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
let ayudaRed = ''; // '' | 'pidiendo' | 'lista' | 'no'

function ayudaRedHTML() {
  if (!puedeAyudarRed) return '';
  if (ayudaRed === 'lista') return '<p class="ayuda-red">Listo: pulsad otra vez ¡Unirme! en el móvil.</p>';
  if (ayudaRed === 'pidiendo') return '<p class="ayuda-red">Pulsa «Permitir» en el aviso del navegador. No se graba nada.</p>';
  return `${ayudaRed === 'no' ? '<p class="ayuda-red">Sin ese permiso (o sin micrófono) no puedo ayudar a los móviles a conectar.</p>' : ''}
    <button id="ayuda-red" class="boton-ayuda" type="button">¿Un móvil no conecta?</button>`;
}

async function ayudarRed() {
  ayudaRed = 'pidiendo';
  repintar();
  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    flujo.getTracks().forEach((t) => t.stop());
    ayudaRed = 'lista';
  } catch (e) {
    // Lo que cuenta es el permiso, aunque luego no haya podido abrir el micrófono.
    const p = await navigator.permissions.query({ name: 'microphone' }).catch(() => null);
    ayudaRed = p && p.state === 'granted' ? 'lista' : 'no';
  }
  if (estado.fase === 'sala') repintar();
}
app.addEventListener('click', (e) => { if (e.target.id === 'ayuda-red') ayudarRed(); });

function pintarSala() {
  const n = estado.jugadores.length;
  const total = estado.objetivo ? Math.max(estado.objetivo, n) : Math.max(n, 4);
  const huecos = [];
  for (let i = 0; i < total; i++) {
    const j = estado.jugadores[i];
    huecos.push(j ? fichaJugador(j) : `<div class="ficha vacia"><div class="ficha-avatar">?</div><div class="ficha-nombre">Libre</div></div>`);
  }
  let pista = 'Esperando jugadores… El líder (★) será quien pulse «Yo soy el líder» en su móvil.';
  if (n && !lider()) pista = 'Quien sepa jugar, que pulse <b>«Yo soy el líder»</b> (★) en su móvil.';
  else if (n && !estado.objetivo) pista = `<b>${esc(lider() ? lider().nombre : '')}</b> es el líder (★): está eligiendo cuántos vais a jugar.`;
  else if (n && n < estado.objetivo) pista = `Faltan ${estado.objetivo - n}. <b>${esc(lider() ? lider().nombre : '')}</b> (★) empezará la partida desde su móvil.`;
  else if (n) pista = `¡Ya estáis todos! <b>${esc(lider() ? lider().nombre : '')}</b> (★) puede empezar la partida.`;
  app.innerHTML = `
    <section class="pantalla sala">
      <h1 class="logo">Fiesta de <span>Minijuegos</span></h1>
      <div class="sala-cuerpo">
        <div class="tarjeta qr-caja ${puedeAyudarRed ? 'con-ayuda' : ''}">
          <div class="qr">${qrSVG(urlMando())}</div>
          <p class="qr-texto">Escanea con el móvil para unirte</p>
          <p class="codigo">Código: <b>${estado.codigo}</b></p>
          <p class="url-pequena">${esc(urlMando().replace(/^https?:\/\/|#.*$/g, ''))}</p>
          ${ayudaRedHTML()}
        </div>
        <div class="tarjeta sala-jugadores">
          <h2>Jugadores <small>${n}${estado.objetivo ? '/' + estado.objetivo : ''}</small></h2>
          <div class="rejilla ${total > 12 ? 'muy-llena' : total > 8 ? 'llena' : ''}">${huecos.join('')}</div>
          <p class="pista">${pista}</p>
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
      <span class="mini-avatar" data-avatar="${j.id}">${avatarSVG(j.avatar)}</span>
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
          <p class="pista">${lider() ? `${esc(lider().nombre)} elige el siguiente minijuego en su móvil.` : 'Falta el líder: otro puede pulsar «Yo soy el líder» en su móvil.'}</p>
        </div>
      </div>
    </section>`;
}

// ---------------------------------------------------------------------------
// Flujo de la partida
// ---------------------------------------------------------------------------

function prepararSala() {
  const n = conectados().length;
  if (!lider()) {
    ponerControles([], null);
    vistaTodos({ tipo: 'mensaje', titulo: '¡Estás dentro!', texto: 'Si sabes cómo va el juego, pulsa «Yo soy el líder». El líder elige los minijuegos y hace avanzar la partida.' });
    return;
  }
  if (estado.pasando) return pasarLider(prepararSala); // actualiza la lista si entra o sale alguien
  const nombreLider = lider().nombre;
  if (!estado.objetivo) {
    // El líder elige cuántos vais a jugar (como mínimo los que ya están dentro).
    const lista = [];
    for (let i = Math.max(MIN_JUGADORES, n); i <= MAX_JUGADORES; i++) lista.push({ id: 'n' + i, texto: String(i), mini: true });
    if (n > 1) lista.push(PASAR);
    ponerControles(lista, (id) => {
      if (id === 'pasar') return pasarLider(prepararSala);
      estado.objetivo = Number(id.slice(1));
      prepararSala();
      repintar();
    });
    vistaTodos((j) => ({ tipo: 'mensaje', titulo: '¡Estás dentro!', texto: lider() === j ? 'Eres el líder ★. ¿Cuántos vais a jugar (contándote a ti)?' : `${nombreLider} está eligiendo cuántos vais a jugar…` }));
    return;
  }
  const faltan = estado.objetivo - n;
  ponerControles([
    { id: 'empezar', texto: faltan > 0 ? `Empezar ya (${n} de ${estado.objetivo})` : `¡Empezar partida! (${n} jugadores)`, principal: faltan <= 0 },
    { id: 'cambiar', texto: 'Cambiar nº de jugadores', secundario: true },
    ...(n > 1 ? [PASAR] : []),
  ], (id) => {
    if (id === 'pasar') return pasarLider(prepararSala);
    if (id === 'cambiar') { estado.objetivo = null; prepararSala(); repintar(); return; }
    irAElegir();
  });
  vistaTodos((j) => ({ tipo: 'mensaje', titulo: '¡Estás dentro!', texto: lider() === j
    ? (faltan > 0 ? `Eres el líder ★. Faltan ${faltan} por entrar; cuando estéis todos, pulsa Empezar.` : 'Eres el líder ★. ¡Ya estáis todos! Pulsa Empezar.')
    : `Esperando a que ${nombreLider} empiece la partida…` }));
}

function irASala() {
  estado.fase = 'sala';
  // Quien no esté conectado se queda fuera; los puntos vuelven a cero.
  estado.jugadores = estado.jugadores.filter((j) => j.conn);
  estado.jugadores.forEach((j) => { j.puntos = 0; });
  estado.jugados = 0;
  repintarPantalla = pintarSala;
  prepararSala();
  repintar();
}

function irAElegir() {
  estado.fase = 'elegir';
  repintarPantalla = pintarElegir;
  const lista = JUEGOS.map((g) => ({ id: g.id, texto: `${g.icono} ${g.nombre}` }));
  if (JUEGOS.length > 1) lista.push({ id: 'azar', texto: '🎲 Al azar' });
  if (estado.jugados) lista.push({ id: 'ruleta', texto: '🎡 Ruleta de premios' });
  if (estado.jugados) lista.push({ id: 'fin', texto: '🏁 Terminar partida', secundario: true });
  if (conectados().length > 1) lista.push(PASAR);
  ponerControles(lista, (id) => {
    if (id === 'pasar') return pasarLider(irAElegir);
    if (id === 'fin') return irAFinal();
    if (id === 'ruleta') return irARuleta();
    const g = id === 'azar' ? JUEGOS[Math.floor(Math.random() * JUEGOS.length)] : JUEGOS.find((x) => x.id === id);
    if (g) elegirRondas(g);
  });
  vistaTodos((j) => ({ tipo: 'mensaje', titulo: `Llevas ${j.puntos} punto${j.puntos === 1 ? '' : 's'}`, texto: lider() === j ? 'Elige el siguiente minijuego:' : 'El líder está eligiendo minijuego…' }));
  repintar();
}

/** «1 ronda», «5 lotes»… Hay juegos con un texto fijo, como «Un dibujo por jugador». */
function textoRondas(def, n) {
  if (typeof n !== 'number') return n;
  const [una, varias] = def.unidad || ['ronda', 'rondas'];
  return `${n} ${n === 1 ? una : varias}`;
}

/** El líder decide cuántas rondas se juegan; sale marcado lo habitual de cada juego. */
function elegirRondas(def) {
  if (typeof def.rondas !== 'number') return jugarMinijuego(def, def.rondas);
  const varias = (def.unidad || ['ronda', 'rondas'])[1];
  const pregunta = `¿${varias === 'rondas' ? 'Cuántas' : 'Cuántos'} ${varias}?`;
  repintarPantalla = () => {
    app.innerHTML = `
      <section class="pantalla intro">
        <div class="intro-icono">${def.icono}</div>
        <h1 class="titulo">${esc(def.nombre)}</h1>
        <div class="tarjeta intro-texto">${pregunta}</div>
        <p class="pista">${lider() ? `${esc(lider().nombre)} lo elige en su móvil.` : 'Falta el líder: otro puede pulsar «Yo soy el líder» en su móvil.'}</p>
      </section>`;
  };
  const lista = [];
  for (let i = def.minRondas || 1; i <= MAX_RONDAS; i++) lista.push({ id: 'r' + i, texto: String(i), mini: true, principal: i === def.rondas });
  lista.push({ id: 'volver', texto: 'Elegir otro minijuego', secundario: true });
  ponerControles(lista, (id) => (id === 'volver' ? irAElegir() : jugarMinijuego(def, Number(id.slice(1)))));
  vistaTodos((j) => ({ tipo: 'mensaje', titulo: `${def.icono} ${def.nombre}`, texto: lider() === j ? `${pregunta} Lo normal: ${def.rondas}.` : 'El líder está eligiendo cuánto va a durar…' }));
  repintar();
}

async function jugarMinijuego(def, rondas) {
  estado.fase = 'juego';
  ponerControles([], null);

  // Presentación
  repintarPantalla = () => {
    app.innerHTML = `
      <section class="pantalla intro">
        <div class="intro-icono">${def.icono}</div>
        <h1 class="titulo">${esc(def.nombre)}</h1>
        <div class="tarjeta intro-texto">${def.instrucciones}</div>
        <p class="pista">${esc(textoRondas(def, rondas))} · Cuando estéis listos, el líder pulsa <b>¡Empezar!</b></p>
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
    rondas,
    vista, vistaTodos, esperarLider, espera, sonido, latencia,
    conectado: (id) => !!(jugador(id) && jugador(id).conn),
    avatarSVG,
  };
  repintarPantalla = () => {}; // el minijuego pinta su propia pantalla
  estado.juego = ctx;
  enviarATodos(); // cierra el editor de avatar de quien lo tenga abierto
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
  repintarPantalla = () => {
    app.innerHTML = `
      <section class="pantalla marcador-pantalla">
        <h1 class="titulo">Resultado: ${esc(def.nombre)}</h1>
        <div class="elegir-cuerpo">
          <div class="tarjeta">
            <h2>En este minijuego</h2>
            <ol class="marcador">${res.map((r) => {
              const j = jugador(r.id);
              return j ? `<li class="fila"><span class="puesto">${ordinal(r.puesto)}</span><span class="mini-avatar" data-avatar="${j.id}">${avatarSVG(j.avatar)}</span><span class="nombre">${esc(j.nombre)}</span><span class="total pequeno">${r.valor} pts</span></li>` : '';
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
  const controles = () => ponerControles([
    { id: 'seguir', texto: 'Siguiente minijuego', principal: true },
    { id: 'fin', texto: '🏁 Terminar partida', secundario: true },
    ...(conectados().length > 1 ? [PASAR] : []),
  ], (id) => (id === 'pasar' ? pasarLider(controles) : id === 'fin' ? irAFinal() : irAElegir()));
  controles();
}

async function irARuleta() {
  if (!conectados().length) return irAElegir();
  estado.fase = 'ruleta';
  ponerControles([], null);
  repintarPantalla = () => {}; // la ruleta pinta su propia pantalla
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
  repintarPantalla = () => {
    app.innerHTML = `
      <section class="pantalla final">
        <h1 class="titulo">¡Fin de la partida!</h1>
        <div class="final-cuerpo">
          <div class="podio ${podio.length > 3 ? 'con-empates' : ''}">${podio.map((r) => {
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
      }, claveRespaldo);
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

// El sonido y la pantalla completa solo se pueden activar tras pulsar algo
// (OK en el mando de la tele, un clic o una tecla en el portátil).
function alPulsar() {
  if (estadoSonido().activo) return;
  activadoEn = performance.now();
  activarAudio();
}
['pointerdown', 'click', 'keydown'].forEach((t) => addEventListener(t, alPulsar, true));

function primerToque() {
  removeEventListener('pointerdown', primerToque, true);
  removeEventListener('keydown', primerToque, true);
  try {
    const pc = document.documentElement.requestFullscreen && !modoLocal ? document.documentElement.requestFullscreen() : null;
    if (pc && pc.catch) pc.catch(() => {});
  } catch (err) { /* algunos navegadores de tele no dejan pantalla completa */ }
}
addEventListener('pointerdown', primerToque, true);
addEventListener('keydown', primerToque, true);

// La sala se crea sola al cargar la página: lo primero que se ve es el QR.
async function arrancar() {
  const boton = document.getElementById('crear');
  boton.hidden = true;
  app.querySelector('.error').textContent = '';
  app.querySelector('.estado-inicio').textContent = 'Creando sala…';
  try {
    await abrirSala();
    pintarEsquina();
    esquina.hidden = false;
    irASala();
  } catch (err) {
    app.querySelector('.estado-inicio').textContent = '';
    app.querySelector('.error').textContent = 'No se pudo conectar con el servidor. Comprueba la conexión a internet y vuelve a intentarlo.';
    boton.hidden = false;
    boton.focus();
  }
}
document.getElementById('crear').addEventListener('click', arrancar);
arrancar();

window.__estado = estado; // para depurar desde la consola
window.__teleLista = true; // lo mira js/compat.js para saber si el código cargó
