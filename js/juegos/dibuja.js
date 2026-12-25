// Minijuego: DIBUJA Y ADIVINA
// Por turnos, cada jugador dibuja una vez en su móvil una palabra secreta. El dibujo
// aparece en directo en la tele y los demás escriben en el móvil qué creen que es.
// Cuanto antes aciertes, más puntos. Quien dibuja gana puntos por cada acierto.

import { esc } from '../util.js?v=20261225a';
import { barraTele, barajar, normalizar, distancia } from './comun.js?v=20261225a';

const AJUSTES = {
  dibujarSegundos: 80,
  elegirSegundos: 12, // para elegir entre dos palabras
  pistas: [0.5, 0.75], // en qué momento (fracción del tiempo) se descubre una letra
  puntosAcierto: 2, // base por acertar; además, el 1º en acertar gana tantos extra como adivinadores haya, el 2º uno menos…
  puntosDibujante: 1, // por cada jugador que acierta
};

const PALABRAS = [
  'casa', 'perro', 'gato', 'sol', 'árbol', 'coche', 'bicicleta', 'pizza', 'guitarra', 'avión', 'barco', 'reloj',
  'gafas', 'paraguas', 'helado', 'plátano', 'castillo', 'dragón', 'cohete', 'fantasma', 'robot', 'tiburón',
  'jirafa', 'elefante', 'serpiente', 'araña', 'mariposa', 'caracol', 'pulpo', 'pingüino', 'montaña', 'volcán',
  'isla', 'nube', 'arcoíris', 'luna', 'estrella', 'corazón', 'zapato', 'sombrero', 'corona', 'espada', 'llave',
  'bombilla', 'teléfono', 'televisión', 'cámara', 'libro', 'lápiz', 'tijeras', 'martillo', 'escalera', 'puente',
  'tren', 'semáforo', 'globo', 'regalo', 'tarta', 'vela', 'piña', 'sandía', 'zanahoria', 'huevo', 'hamburguesa',
  'palomitas', 'cactus', 'flor', 'seta', 'calabaza', 'muñeco de nieve', 'sirena', 'pirata', 'vampiro', 'bruja',
  'ancla', 'ballena', 'tortuga', 'búho', 'abeja', 'caballo', 'vaca', 'cerdo', 'conejo', 'ratón', 'pez', 'pato',
  'mono', 'león', 'cangrejo', 'dinosaurio', 'extraterrestre', 'ovni', 'faro', 'tienda de campaña', 'hoguera',
  'olla', 'tenedor', 'cuchara', 'taza', 'botella', 'mochila', 'calcetín', 'camiseta', 'pantalón', 'bufanda',
  'guante', 'cama', 'silla', 'mesa', 'puerta', 'ventana', 'ducha', 'váter', 'cepillo de dientes', 'peine',
  'pelota', 'cometa', 'columpio', 'tobogán', 'patinete', 'monopatín', 'helicóptero', 'submarino', 'tractor',
  'ambulancia', 'bombero', 'policía', 'médico', 'cocinero', 'astronauta', 'rey', 'princesa', 'mago', 'payaso',
  'esqueleto', 'momia', 'zombi', 'unicornio', 'nieve', 'lluvia', 'rayo', 'tornado', 'playa', 'desierto', 'selva',
  'pirámide', 'iglú', 'molino', 'campana', 'tambor', 'piano', 'trompeta', 'micrófono', 'auriculares', 'ordenador',
  'mando', 'dado', 'ajedrez', 'diana', 'trofeo', 'medalla', 'bandera', 'mapa', 'brújula', 'lupa', 'imán',
];

const usadas = new Set();

export default {
  id: 'dibuja',
  nombre: 'Dibuja y adivina',
  icono: '🎨',
  rondas: 'Un dibujo por jugador',
  instrucciones: `Por turnos, cada uno <b>dibuja en su móvil</b> una palabra secreta y el dibujo sale en la tele.
    Los demás escriben en el móvil qué creen que es: <b>cuanto antes aciertes, más puntos</b>.
    <br>Quien dibuja gana puntos por cada uno que acierte. ¡Prohibido escribir letras en el dibujo!`,
  instruccionesMovil: 'Cuando te toque, dibuja en el móvil. Si no, escribe qué crees que es el dibujo de la tele.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    const turnos = [...ctx.jugadores];
    for (let t = 0; t < turnos.length; t++) {
      const dibujante = turnos[t];
      if (!ctx.conectado(dibujante.id)) continue; // si se ha ido, se salta su turno
      const puntos = await jugarTurno(ctx, t + 1, turnos.length, dibujante, totales);
      Object.entries(puntos).forEach(([id, p]) => { totales[id] += p; });
      const quedan = turnos.slice(t + 1).some((p) => ctx.conectado(p.id));
      await ctx.esperarLider(quedan ? 'Siguiente dibujo' : 'Ver resultados');
    }
    return totales;
  },
};

function dosPalabras() {
  let libres = PALABRAS.filter((w) => !usadas.has(w));
  if (libres.length < 2) { usadas.clear(); libres = PALABRAS; }
  const [a, b] = barajar(libres);
  usadas.add(a); usadas.add(b);
  return [a, b];
}

const sinArticulo = (s) => normalizar(s).replace(/^(el|la|los|las|un|una|unos|unas) /, '');

/** 'exacto' | 'casi' | null */
function comparar(palabra, intento) {
  const a = sinArticulo(palabra);
  const b = sinArticulo(intento);
  if (!b) return null;
  if (a === b || a.replace(/ /g, '') === b.replace(/ /g, '')) return 'exacto';
  const d = distancia(a, b);
  if (a.length >= 5 && d <= 1) return 'exacto'; // una falta de ortografía se perdona
  if (a.length >= 4 && d <= 2) return 'casi';
  if (b.length >= 3 && (a.startsWith(b) || b.includes(a))) return 'casi';
  return null;
}

/** "_ _ a _ _" con las letras descubiertas */
function pista(palabra, descubiertas) {
  return [...palabra].map((c, i) => (c === ' ' ? ' ' : descubiertas.has(i) ? c.toUpperCase() : '_')).join(' ');
}

function dibujarTrazo(g, t, desde = 0) {
  g.strokeStyle = t.c; g.fillStyle = t.c; g.lineWidth = t.g;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const p = t.p;
  if (p.length <= 2) { g.beginPath(); g.arc(p[0], p[1], t.g / 2, 0, Math.PI * 2); g.fill(); return; }
  const i0 = Math.max(0, desde - 2);
  g.beginPath();
  g.moveTo(p[i0], p[i0 + 1]);
  for (let i = i0 + 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
}

const COLORES_OK = new Set(['#1b1240', '#e8233f', '#1f6fe0', '#1c9e4a', '#ffb400', '#8a4b20', '#ff6fb8', '#ffffff']);

async function jugarTurno(ctx, turno, nTurnos, dibujante, totales) {
  const { el, jugadores } = ctx;
  const adivinan = jugadores.filter((p) => p.id !== dibujante.id);
  const puntos = Object.fromEntries(jugadores.map((p) => [p.id, 0]));
  const nombre = (id) => esc(jugadores.find((p) => p.id === id).nombre);

  el.innerHTML = `
    <div class="dibuja">
      <div class="dibuja-lienzo-caja">
        <canvas id="lienzo-tele" width="1000" height="1000"></canvas>
        <div class="dibuja-tapa" id="tapa">
          <div class="dibuja-avatar">${ctx.avatarSVG(dibujante.avatar)}</div>
          <div>Le toca dibujar a <b>${esc(dibujante.nombre)}</b></div>
          <div class="pista">Está eligiendo palabra…</div>
        </div>
      </div>
      <div class="dibuja-panel">
        <div class="dibuja-cabecera"><span>Dibujo ${turno}/${nTurnos}</span><span>🎨 ${esc(dibujante.nombre)}</span></div>
        <div class="dibuja-pista" id="pista">¿?</div>
        <div id="tiempo" class="tiempo-tele"></div>
        <div class="dibuja-intentos" id="intentos"></div>
        <div class="dibuja-jugadores">${adivinan.map((p) => `
          <div class="dj" id="dj-${p.id}"><span class="dj-avatar">${ctx.avatarSVG(p.avatar)}</span><span class="dj-nombre">${esc(p.nombre)}</span><span class="dj-pts" data-pts>${totales[p.id]}</span></div>`).join('')}
          <div class="dj dibujante" id="dj-${dibujante.id}"><span class="dj-avatar">${ctx.avatarSVG(dibujante.avatar)}</span><span class="dj-nombre">${esc(dibujante.nombre)} 🎨</span><span class="dj-pts" data-pts>${totales[dibujante.id]}</span></div>
        </div>
      </div>
    </div>`;
  const fila = (id) => el.querySelector(`#dj-${CSS.escape(id)}`);
  const intentos = el.querySelector('#intentos');
  const apuntar = (html, clase = '') => {
    intentos.insertAdjacentHTML('afterbegin', `<div class="intento ${clase}">${html}</div>`);
    while (intentos.children.length > 9) intentos.lastElementChild.remove();
  };

  // 1) El dibujante elige palabra
  const [w1, w2] = dosPalabras();
  ctx.sonido.revela();
  ctx.vistaTodos((j) => (j.id === dibujante.id
    ? { tipo: 'opciones', titulo: '¡Te toca dibujar!', texto: 'Elige qué quieres dibujar:', accion: 'palabra', limite: AJUSTES.elegirSegundos, opciones: [{ id: '0', texto: w1 }, { id: '1', texto: w2 }] }
    : { tipo: 'mensaje', titulo: `Dibuja ${dibujante.nombre}`, grande: '🎨', texto: 'Está eligiendo palabra. ¡Prepárate para adivinar!' }));
  const palabra = await new Promise((resolver) => {
    const t = setTimeout(() => { ctx.alAccion = null; resolver(w1); }, AJUSTES.elegirSegundos * 1000);
    ctx.alAccion = (id, accion, d) => {
      if (id !== dibujante.id || accion !== 'palabra' || !d) return;
      clearTimeout(t);
      ctx.alAccion = null;
      resolver(d.id === '1' ? w2 : w1);
    };
  });

  // 2) A dibujar
  const lienzo = el.querySelector('#lienzo-tele');
  const g = lienzo.getContext('2d');
  const trazos = [];
  const porId = new Map();
  const repintar = () => { g.clearRect(0, 0, 1000, 1000); trazos.forEach((t) => dibujarTrazo(g, t)); };

  const letras = [...palabra].map((c, i) => i).filter((i) => palabra[i] !== ' ');
  const descubiertas = new Set();
  const pistaEl = el.querySelector('#pista');
  pistaEl.textContent = pista(palabra, descubiertas);
  const pistaMovil = () => `${pista(palabra, descubiertas)}  (${letras.length} letras)`;

  const acertados = []; // ids en orden
  const limpiar = {}; // id -> nº de veces que se ha vaciado su caja
  const vistaAdivinar = (id, aviso) => ({
    tipo: 'texto', id: `adivina-${turno}`, titulo: pistaMovil(), texto: `¿Qué está dibujando ${jugadores.find((p) => p.id === dibujante.id).nombre}?`,
    placeholder: 'Escribe tu respuesta', max: 30, accion: 'intento', boton: 'Probar', aviso, limpiar: limpiar[id] || 0,
  });
  const avisos = {};
  el.querySelector('#tapa').classList.add('fuera');
  ctx.sonido.ya();
  ctx.vistaTodos((j) => (j.id === dibujante.id
    ? { tipo: 'dibujo', palabra, limite: AJUSTES.dibujarSegundos }
    : { ...vistaAdivinar(j.id), limite: AJUSTES.dibujarSegundos }));

  const pararBarra = barraTele(el.querySelector('#tiempo'), AJUSTES.dibujarSegundos);
  const t0 = performance.now();

  await new Promise((resolver) => {
    let acabado = false;
    const temporizadores = [];
    const fin = () => {
      if (acabado) return;
      acabado = true;
      temporizadores.forEach(clearTimeout);
      clearInterval(vigia);
      ctx.alAccion = null;
      resolver();
    };
    const comprobar = () => {
      if (!ctx.conectado(dibujante.id) && performance.now() - t0 > 5000 && !acertados.length) fin();
      if (adivinan.every((p) => acertados.includes(p.id) || !ctx.conectado(p.id))) fin();
    };
    const vigia = setInterval(comprobar, 1000);
    temporizadores.push(setTimeout(fin, AJUSTES.dibujarSegundos * 1000));

    // Pistas: se van descubriendo letras
    AJUSTES.pistas.forEach((f) => temporizadores.push(setTimeout(() => {
      const ocultas = letras.filter((i) => !descubiertas.has(i));
      if (ocultas.length <= 1) return;
      descubiertas.add(ocultas[Math.floor(Math.random() * ocultas.length)]);
      pistaEl.textContent = pista(palabra, descubiertas);
      pistaEl.classList.remove('latido'); void pistaEl.offsetWidth; pistaEl.classList.add('latido');
      ctx.sonido.revela();
      adivinan.filter((p) => !acertados.includes(p.id)).forEach((p) => ctx.vista(p.id, { ...vistaAdivinar(p.id, avisos[p.id]), limite: AJUSTES.dibujarSegundos }));
    }, AJUSTES.dibujarSegundos * f * 1000)));

    ctx.alAccion = (id, accion, d) => {
      if (acabado) return;
      d = d || {};
      if (id === dibujante.id) {
        if (accion === 'trazo') {
          const p = Array.isArray(d.p) ? d.p.slice(0, 4000).map((n) => Math.max(0, Math.min(1000, Number(n) || 0))) : [];
          if (p.length < 2 || p.length % 2) return;
          let t = porId.get(d.id);
          if (!t) {
            t = { id: String(d.id), c: COLORES_OK.has(d.c) ? d.c : '#1b1240', g: [10, 28].includes(d.g) ? d.g : 10, p: [] };
            porId.set(t.id, t);
            trazos.push(t);
          }
          const desde = t.p.length;
          t.p.push(...p);
          dibujarTrazo(g, t, desde);
        } else if (accion === 'deshacer') {
          const t = trazos.pop();
          if (t) porId.delete(t.id);
          repintar();
        } else if (accion === 'borrar') {
          trazos.length = 0; porId.clear();
          repintar();
        }
        return;
      }
      if (accion !== 'intento' || !adivinan.some((p) => p.id === id) || acertados.includes(id)) return;
      const texto = String(d.texto || '').trim().slice(0, 30);
      if (!texto) return;
      const r = comparar(palabra, texto);
      if (r === 'exacto') {
        const k = acertados.length;
        acertados.push(id);
        const gana = AJUSTES.puntosAcierto + (adivinan.length - k);
        puntos[id] += gana;
        puntos[dibujante.id] += AJUSTES.puntosDibujante;
        fila(id).classList.add('acierto');
        fila(id).querySelector('[data-pts]').textContent = `+${gana}`;
        fila(dibujante.id).querySelector('[data-pts]').textContent = `+${puntos[dibujante.id]}`;
        apuntar(`<b>${nombre(id)}</b> ¡lo ha adivinado! ✓`, 'bien');
        ctx.sonido.fanfarria();
        ctx.vista(id, { tipo: 'resultado', titulo: '¡Acertaste!', grande: `+${gana}`, texto: `Era «${palabra}». Espera a los demás…` });
        comprobar();
      } else {
        limpiar[id] = (limpiar[id] || 0) + 1;
        avisos[id] = r === 'casi' ? `«${texto}»: ¡casi! 🔥` : `No es «${texto}»`;
        if (r !== 'casi') apuntar(`<b>${nombre(id)}:</b> ${esc(texto)}`);
        else apuntar(`<b>${nombre(id)}</b> está muy cerca… 🔥`, 'cerca');
        ctx.sonido.pulsa();
        ctx.vista(id, { ...vistaAdivinar(id, avisos[id]), limite: AJUSTES.dibujarSegundos });
      }
    };
  });
  pararBarra();

  // 3) Final del turno
  pistaEl.textContent = palabra.toUpperCase();
  pistaEl.classList.add('revelada', 'latido');
  ctx.sonido.fanfarria();
  apuntar(acertados.length ? `Han acertado ${acertados.length} de ${adivinan.length}` : 'Nadie lo ha adivinado 😅', 'fin');
  const nombreDib = jugadores.find((p) => p.id === dibujante.id).nombre;
  ctx.vistaTodos((j) => {
    if (j.id === dibujante.id) {
      return { tipo: 'resultado', titulo: acertados.length ? `Lo han adivinado ${acertados.length}` : 'Nadie lo ha adivinado', grande: `+${puntos[j.id]}`, texto: `Tu palabra era «${palabra}».` };
    }
    if (!(j.id in puntos)) return j.vista;
    return acertados.includes(j.id)
      ? { tipo: 'resultado', titulo: '¡Acertaste!', grande: `+${puntos[j.id]}`, texto: `Era «${palabra}».` }
      : { tipo: 'resultado', titulo: '¡Tiempo!', grande: '+0', texto: `${nombreDib} dibujaba «${palabra}».` };
  });
  return puntos;
}
