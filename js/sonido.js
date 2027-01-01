// Efectos de sonido sencillos. Hay dos maneras de hacerlos sonar:
//  - 'web': se generan al momento con WebAudio (portátiles y la mayoría de teles).
//  - 'archivo': se reproducen los mismos efectos ya grabados en sonidos/*.mp3 con <audio>, como
//    una canción normal. Es la que usan las teles Samsung, y se puede cambiar desde la sala.
// Las notas están en NOTAS; si se cambian, hay que volver a grabar los mp3 con
// herramientas/grabar-sonidos.mjs.

// Cada nota: [frecuencia, duración, tipo de onda, volumen, retraso]
export const NOTAS = {
  entra: [[660, 0.08, 'triangle', 0.2, 0], [990, 0.12, 'triangle', 0.2, 0.08]],
  cuenta: [[520, 0.15, 'square', 0.1, 0]],
  ya: [[1040, 0.35, 'square', 0.12, 0]],
  tic: [[1800, 0.03, 'square', 0.04, 0]],
  pulsa: [[300, 0.06, 'triangle', 0.15, 0]],
  oculta: [[400, 0.1, 'sawtooth', 0.06, 0], [300, 0.15, 'sawtooth', 0.06, 0.1]],
  revela: [[880, 0.1, 'triangle', 0.15, 0]],
  fanfarria: [523, 659, 784, 1047].map((f, i) => [f, i === 3 ? 0.5 : 0.14, 'triangle', 0.18, i * 0.13]),
};

const esSamsung = () => /Tizen|SMART-TV|SamsungBrowser.*TV/i.test(navigator.userAgent);

let modo = null; // 'web' | 'archivo'
let version = '';
let avisar = () => {};
let activo = false; // el navegador nos deja sonar

function ponerActivo(si) {
  if (activo === si) return;
  activo = si;
  avisar();
}

// --- WebAudio ---
let ctx = null;

function prepararWeb() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.onstatechange = () => { if (modo === 'web') ponerActivo(ctx.state === 'running'); };
  } catch (e) { ctx = null; }
}

function sonarWeb(nombre) {
  // Con el audio parado las notas se acumularían y sonarían todas juntas al activarlo.
  if (!ctx || ctx.state !== 'running') return;
  NOTAS[nombre].forEach(([freq, dur, tipo, vol, retraso]) => {
    const t = ctx.currentTime + retraso;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  });
}

// --- Archivos ---
// Un solo <audio> para todo: muchas teles solo pueden reproducir una cosa a la vez.
let audio = null;
let ultimo = { nombre: '', t: -1e9 };

function sonarArchivo(nombre) {
  const ahora = performance.now();
  // Los tics van muy seguidos: que no corten otro sonido ni se pisen entre ellos.
  if (nombre === 'tic' && ahora - ultimo.t < (ultimo.nombre === 'tic' ? 120 : 400)) return;
  ultimo = { nombre, t: ahora };
  if (!audio) audio = new Audio();
  audio.src = `sonidos/${nombre}.mp3${version}`;
  const p = audio.play();
  if (!p || !p.then) { ponerActivo(true); return; }
  p.then(() => { if (modo === 'archivo') ponerActivo(true); }, (e) => {
    if (modo === 'archivo' && e && e.name === 'NotAllowedError') ponerActivo(false);
  });
}

const sonar = (nombre) => {
  try { if (modo === 'archivo') sonarArchivo(nombre); else sonarWeb(nombre); } catch (e) { /* sin sonido se puede jugar */ }
};

// --- Para host.js ---

/** Al cargar la página. alCambiar() se llama cuando cambia estadoSonido(). */
export function iniciarSonido(alCambiar) {
  avisar = alCambiar;
  // La misma ?v= que host.js, para que la tele no use sonidos viejos de la caché.
  const guion = document.querySelector('script[src*="host.js"]');
  version = ((guion && guion.getAttribute('src') || '').match(/\?v=\w+/) || [''])[0];
  let guardado = null;
  try { guardado = localStorage.getItem('mj-sonido'); } catch (e) { /* sin almacenamiento */ }
  modo = guardado === 'web' || guardado === 'archivo' ? guardado : (esSamsung() ? 'archivo' : 'web');
  // Los navegadores antiguos dejan sonar desde el principio; los demás esperan a que se pulse algo.
  if (modo === 'web') { prepararWeb(); activo = !!ctx && ctx.state === 'running'; }
}

export const estadoSonido = () => ({ modo, activo });

/**
 * Hay que llamarlo dentro de un clic o una tecla, y en todos: el primero no siempre vale
 * (p. ej. las flechas del mando), y el navegador puede volver a parar el audio.
 * Si aún no sonaba, suena un pitido para que se note.
 */
export function activar() {
  if (activo) return;
  if (modo === 'archivo') { sonar('entra'); return; }
  prepararWeb();
  if (!ctx) return;
  const p = ctx.resume();
  if (p && p.then) p.then(() => { if (!activo && modo === 'web') { ponerActivo(true); sonar('entra'); } }, () => {});
}

/** «¿No se oye?»: prueba la otra manera de sonar y la recuerda. Dentro de un clic. */
export function cambiarModo() {
  modo = modo === 'web' ? 'archivo' : 'web';
  try { localStorage.setItem('mj-sonido', modo); } catch (e) { /* sin almacenamiento */ }
  if (modo === 'archivo') {
    sonar('fanfarria');
  } else {
    if (audio) audio.pause();
    prepararWeb();
    activo = !!ctx && ctx.state === 'running';
    if (activo) sonar('fanfarria');
    else if (ctx) ctx.resume().then(() => { if (modo === 'web') { ponerActivo(true); sonar('fanfarria'); } }, () => {});
  }
  avisar();
}

export const sonido = {};
Object.keys(NOTAS).forEach((nombre) => { sonido[nombre] = () => sonar(nombre); });
