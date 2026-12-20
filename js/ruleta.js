// RULETA DE PREMIOS
// Entre minijuegos, un jugador gira una ruleta que cambia sus puntos del marcador
// general. Lo malo sale más que lo bueno: cada casilla ocupa en la rueda lo que
// pesa su probabilidad, así se ve de un vistazo lo difícil que es el x3.

import { esc, espera } from './util.js?v=20261220e';

export const AJUSTES = {
  activa: true, // sale tras cada minijuego (al pulsar «Siguiente minijuego»)
  segundosParaGirar: 10, // si no gira en este tiempo, gira sola
  segundosElegir: 15, // para elegir con quién cambiar puntos
  vueltas: 5, // vueltas completas antes de pararse
  duracionGiro: 5, // segundos que tarda en pararse
};

// peso = probabilidad relativa. Total 100, así el peso es el % de que salga.
export const CASILLAS = [
  { id: 'nada', texto: 'Nada', icono: '😐', peso: 16, color: '#8a8fa8', tipo: 'neutro' },
  { id: 'menos5', texto: '-5', icono: '💸', peso: 17, color: '#e5484d', tipo: 'malo' },
  { id: 'div2', texto: '÷2', icono: '✂️', peso: 15, color: '#f76b15', tipo: 'malo' },
  { id: 'regala3', texto: 'Regala 3', icono: '🎁', peso: 12, color: '#d6409f', tipo: 'malo' },
  { id: 'div3', texto: '÷3', icono: '💀', peso: 9, color: '#a32a2a', tipo: 'malo' },
  { id: 'mas5', texto: '+5', icono: '💰', peso: 11, color: '#30a46c', tipo: 'bueno' },
  { id: 'x2', texto: 'x2', icono: '⭐', peso: 10, color: '#0090ff', tipo: 'bueno' },
  { id: 'cambio', texto: 'Cambio', icono: '🔄', peso: 6, color: '#8e4ec6', tipo: 'bueno' },
  { id: 'x3', texto: 'x3', icono: '👑', peso: 4, color: '#ffc53d', tipo: 'bueno' },
];

const DESCRIPCION = {
  nada: 'Te quedas como estás.',
  menos5: 'Pierdes 5 puntos.',
  div2: 'Tus puntos se dividen entre 2.',
  regala3: 'Regalas 3 puntos a quien va último.',
  div3: 'Tus puntos se dividen entre 3.',
  mas5: '¡Ganas 5 puntos!',
  x2: '¡Tus puntos se multiplican por 2!',
  cambio: '¡Cambias tus puntos con quien tú elijas!',
  x3: '¡Tus puntos se multiplican por 3!',
};

function sortear() {
  const total = CASILLAS.reduce((s, c) => s + c.peso, 0);
  let r = Math.random() * total;
  for (let i = 0; i < CASILLAS.length; i++) {
    r -= CASILLAS[i].peso;
    if (r < 0) return i;
  }
  return 0;
}

// Ángulos de cada casilla en grados, empezando arriba y en sentido horario
function sectores() {
  const total = CASILLAS.reduce((s, c) => s + c.peso, 0);
  let a = 0;
  return CASILLAS.map((c) => {
    const ini = a;
    a += (c.peso / total) * 360;
    return { ini, fin: a };
  });
}

function punto(r, grados) {
  const rad = ((grados - 90) * Math.PI) / 180;
  return `${(50 + r * Math.cos(rad)).toFixed(2)} ${(50 + r * Math.sin(rad)).toFixed(2)}`;
}

function ruedaSVG() {
  const sec = sectores();
  const trozos = CASILLAS.map((c, i) => {
    const { ini, fin } = sec[i];
    const grande = fin - ini > 180 ? 1 : 0;
    const medio = (ini + fin) / 2;
    return `<path d="M50 50 L${punto(48, ini)} A48 48 0 ${grande} 1 ${punto(48, fin)} Z" fill="${c.color}" stroke="#fff" stroke-width=".6"/>
      <g transform="rotate(${medio.toFixed(2)} 50 50)">
        <text x="50" y="10" text-anchor="middle" dominant-baseline="middle" font-size="5.5">${c.icono}</text>
        <text x="50" y="16" transform="rotate(90 50 16)" text-anchor="start" dominant-baseline="middle" font-size="5.2" font-weight="900" fill="#fff" stroke="rgba(0,0,0,.35)" stroke-width=".3">${esc(c.texto)}</text>
      </g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" class="ruleta-rueda">${trozos}<circle cx="50" cy="50" r="7" fill="#fff"/><circle cx="50" cy="50" r="4" fill="#2a1a6e"/></svg>`;
}

/**
 * Juega una tirada. h = { el, jugadores, quien, vista, vistaTodos, escuchar, sonido, avatarSVG }
 * jugadores son los objetos vivos del marcador (se cambia j.puntos).
 * escuchar(fn) recibe las acciones de los móviles (o null para dejar de escuchar).
 */
export async function girarRuleta(h) {
  const { el, jugadores, sonido, avatarSVG } = h;
  const conectados = jugadores.filter((j) => j.conn);

  // 1. Sorteo de quién gira: se van iluminando avatares hasta pararse en uno
  el.innerHTML = `
    <section class="pantalla ruleta">
      <h1 class="titulo">🎡 Ruleta de premios</h1>
      <div class="ruleta-cuerpo">
        <div class="ruleta-zona">
          <div class="ruleta-flecha">▼</div>
          <div class="ruleta-giro">${ruedaSVG()}</div>
        </div>
        <div class="tarjeta ruleta-lado">
          <div class="ruleta-candidatos">${jugadores.map((j) => `
            <div class="ruleta-cand ${j.conn ? '' : 'desconectado'}" data-id="${esc(j.id)}">
              <span class="mini-avatar">${avatarSVG(j.avatar)}</span><span class="nombre">${esc(j.nombre)}</span><span class="total">${j.puntos}</span>
            </div>`).join('')}</div>
          <p class="ruleta-texto" id="ruleta-texto">¿A quién le toca girar?</p>
        </div>
      </div>
    </section>`;
  const texto = el.querySelector('#ruleta-texto');
  const giro = el.querySelector('.ruleta-giro');
  const cand = (id) => el.querySelector(`.ruleta-cand[data-id="${CSS.escape(id)}"]`);
  h.vistaTodos({ tipo: 'mensaje', titulo: '🎡 Ruleta de premios', texto: 'Mira la tele: ¿a quién le toca girar?' });

  let quien = h.quien || conectados[Math.floor(Math.random() * conectados.length)];
  if (!quien) return;
  if (conectados.length > 1) {
    const pasos = 12 + Math.floor(Math.random() * conectados.length);
    // El último paso cae en quien ya hemos sorteado
    const final = conectados.indexOf(quien);
    let i = (final - pasos + conectados.length * 20) % conectados.length;
    for (let p = 0; p <= pasos; p++) {
      el.querySelectorAll('.ruleta-cand.luz').forEach((x) => x.classList.remove('luz'));
      cand(conectados[i % conectados.length].id).classList.add('luz');
      sonido.tic();
      await espera(60 + p * p * 1.8);
      if (p < pasos) i++;
    }
  } else {
    cand(quien.id).classList.add('luz');
  }
  cand(quien.id).classList.add('elegido');
  sonido.ya();
  texto.innerHTML = `Le toca a <b>${esc(quien.nombre)}</b>. ¡Gira desde tu móvil!`;

  // 2. Esperar a que pulse ¡GIRAR! (o gira sola)
  h.vistaTodos((j) => (j === quien
    ? { tipo: 'boton', texto: '🎡 ¡GIRAR!', accion: 'girar', pie: 'Lo malo sale más que lo bueno… ¡suerte!' }
    : { tipo: 'mensaje', titulo: '🎡 Ruleta', texto: `${quien.nombre} va a girar la ruleta…` }));
  await new Promise((r) => {
    const t = setTimeout(r, AJUSTES.segundosParaGirar * 1000);
    h.escuchar((id, accion) => { if (id === quien.id && accion === 'girar') { clearTimeout(t); r(); } });
  });
  h.escuchar(null);
  h.vistaTodos((j) => ({ tipo: 'mensaje', titulo: '🎡 ¡Girando!', texto: j === quien ? '¡Mira la tele!' : `Gira ${quien.nombre}…` }));

  // 3. Giro
  const n = sortear();
  const casilla = CASILLAS[n];
  const { ini, fin } = sectores()[n];
  // Paramos en un punto al azar de la casilla, sin rozar el borde
  const margen = Math.min(3, (fin - ini) / 4);
  const destino = ini + margen + Math.random() * (fin - ini - 2 * margen);
  const angulo = AJUSTES.vueltas * 360 + (360 - destino);
  texto.textContent = 'Girando…';
  giro.style.transition = `transform ${AJUSTES.duracionGiro}s cubic-bezier(.12,.6,.12,1)`;
  // Un fotograma para que el navegador aplique la transición
  await espera(30);
  giro.style.transform = `rotate(${angulo}deg)`;
  // Tic-tac mientras gira, cada vez más lento
  const t0 = performance.now();
  let ultimoSector = -1;
  await new Promise((r) => {
    const paso = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= AJUSTES.duracionGiro + 0.1) return r();
      const m = getComputedStyle(giro).transform;
      const partes = m && m !== 'none' ? m.split('(')[1].split(',') : null;
      if (partes) {
        const grados = (Math.atan2(parseFloat(partes[1]), parseFloat(partes[0])) * 180) / Math.PI;
        const bajo = ((360 - grados) % 360 + 360) % 360;
        const s = sectores().findIndex((x) => bajo >= x.ini && bajo < x.fin);
        if (s !== ultimoSector) { ultimoSector = s; sonido.tic(); }
      }
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });

  // 4. Efecto
  const antes = quien.puntos;
  let otro = null;
  const otros = jugadores.filter((j) => j !== quien);
  if (casilla.id === 'menos5') quien.puntos = Math.max(0, antes - 5);
  else if (casilla.id === 'mas5') quien.puntos = antes + 5;
  else if (casilla.id === 'div2') quien.puntos = Math.floor(antes / 2);
  else if (casilla.id === 'div3') quien.puntos = Math.floor(antes / 3);
  else if (casilla.id === 'x2') quien.puntos = antes * 2;
  else if (casilla.id === 'x3') quien.puntos = antes * 3;
  else if (casilla.id === 'regala3' && otros.length) {
    // A quien va último (si hay empate, al azar entre ellos)
    const minimo = Math.min.apply(null, otros.map((j) => j.puntos));
    const ultimos = otros.filter((j) => j.puntos === minimo);
    otro = ultimos[Math.floor(Math.random() * ultimos.length)];
    const regalo = Math.min(3, antes);
    quien.puntos = antes - regalo;
    otro.puntos += regalo;
  } else if (casilla.id === 'cambio' && otros.length) {
    otro = await elegirCambio(h, quien, otros, texto, casilla);
    const p = otro.puntos;
    otro.puntos = quien.puntos;
    quien.puntos = p;
  }

  if (casilla.tipo === 'bueno') sonido.fanfarria();
  else if (casilla.tipo === 'malo') sonido.oculta();
  else sonido.pulsa();

  const cambio = quien.puntos - antes;
  const signo = cambio > 0 ? `+${cambio}` : String(cambio);
  let detalle = DESCRIPCION[casilla.id];
  if (casilla.id === 'regala3') detalle = otro ? `Regalas ${antes - quien.puntos} punto${antes - quien.puntos === 1 ? '' : 's'} a ${otro.nombre}.` : 'No hay a quién regalar.';
  if (casilla.id === 'cambio') detalle = otro ? `Cambias tus puntos con ${otro.nombre}.` : 'No hay con quién cambiar.';

  el.querySelectorAll('.ruleta-cand').forEach((x) => {
    const j = jugadores.find((y) => y.id === x.dataset.id);
    if (j) x.querySelector('.total').textContent = j.puntos;
  });
  if (otro) cand(otro.id).classList.add('afectado');
  texto.innerHTML = `<span class="ruleta-premio ${casilla.tipo}">${casilla.icono} ${esc(casilla.texto)}</span>
    <span class="ruleta-detalle">${esc(detalle)}</span>
    <span class="ruleta-cuenta"><b>${esc(quien.nombre)}</b>: ${antes} → <b>${quien.puntos}</b> pts</span>
    ${otro ? `<span class="ruleta-cuenta"><b>${esc(otro.nombre)}</b>: ahora ${otro.puntos} pts</span>` : ''}`;

  h.vistaTodos((j) => {
    if (j === quien) return { tipo: 'resultado', titulo: `${casilla.icono} ${casilla.texto}`, grande: cambio ? signo : '=', texto: `${detalle} Ahora tienes ${j.puntos} puntos.` };
    if (j === otro) return { tipo: 'resultado', titulo: casilla.id === 'cambio' ? `🔄 ${quien.nombre} te cambia los puntos` : `🎁 ${quien.nombre} te regala puntos`, grande: String(j.puntos), texto: 'Son tus puntos ahora.' };
    return { tipo: 'mensaje', titulo: `${quien.nombre}: ${casilla.icono} ${casilla.texto}`, texto: detalle };
  });
  await espera(1500);
}

async function elegirCambio(h, quien, otros, texto, casilla) {
  texto.innerHTML = `<span class="ruleta-premio bueno">${casilla.icono} ${esc(casilla.texto)}</span>
    <span class="ruleta-detalle"><b>${esc(quien.nombre)}</b> elige con quién cambia los puntos…</span>`;
  const conectadosOtros = otros.filter((j) => j.conn);
  // Si no elige a tiempo, se cambia con quien más tiene
  const mejor = otros.slice().sort((a, b) => b.puntos - a.puntos)[0];
  if (!quien.conn || !conectadosOtros.length) return mejor;
  h.vistaTodos((j) => (j === quien
    ? { tipo: 'opciones', titulo: '🔄 ¿Con quién cambias tus puntos?', texto: `Tú tienes ${quien.puntos}`, accion: 'cambio', limite: AJUSTES.segundosElegir, opciones: otros.map((o, i) => ({ id: o.id, texto: `${o.nombre} · ${o.puntos} pts`, c: i })) }
    : { tipo: 'mensaje', titulo: '🔄 ¡Cambio!', texto: `${quien.nombre} está eligiendo con quién cambia los puntos…` }));
  const elegido = await new Promise((r) => {
    const t = setTimeout(() => r(mejor), AJUSTES.segundosElegir * 1000);
    h.escuchar((id, accion, datos) => {
      const o = otros.find((x) => x.id === (datos && datos.id));
      if (id === quien.id && accion === 'cambio' && o) { clearTimeout(t); r(o); }
    });
  });
  h.escuchar(null);
  return elegido;
}
