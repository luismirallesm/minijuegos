// Minijuego: LABERINTO
// Todos reciben el mismo laberinto en el móvil y lo recorren arrastrando el dedo
// desde la entrada hasta la salida. Si chocas con una pared, la bolita se queda en
// el último punto bueno y sigues desde ahí. La tele enseña en directo por dónde va
// cada uno. Puntos por orden de llegada; quien no llega, 0.

import { esc, segundos, puntosPorPosicion, ordinal } from '../util.js?v=20261225zc';
import { AVATARES } from '../avatares.js?v=20261225zc';
import { barraTele } from './comun.js?v=20261225zc';

const AJUSTES = {
  limite: 30, // segundos por ronda
  rondas: 3, // las que salen marcadas; el líder puede elegir otras
  // De la primera ronda a la última (columnas x filas, en vertical para el móvil)
  facil: [6, 8],
  dificil: [10, 14],
};

// Bits de pasos abiertos de cada celda
const N = 1, E = 2, S = 4, O = 8;
const DIRS = [[N, 0, -1, S], [E, 1, 0, O], [S, 0, 1, N], [O, -1, 0, E]];

export default {
  id: 'laberinto',
  nombre: 'Laberinto',
  icono: '🌀',
  rondas: AJUSTES.rondas,
  instrucciones: `Todos tenéis <b>el mismo laberinto</b> en el móvil. Arrastra el dedo desde la <b>entrada</b> hasta la <b>salida ⭐</b>.
    <br>Si chocas con una pared, tu bolita se queda donde estaba: vuelve a ella y sigue.
    <br>Puntos por <b>orden de llegada</b>. Tienes ${AJUSTES.limite} segundos y cada vez es más difícil.`,
  instruccionesMovil: 'Arrastra el dedo por el laberinto hasta la estrella. Si chocas, vuelve a tu bolita.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    for (let r = 0; r < ctx.rondas; r++) {
      const res = await jugarRonda(ctx, r + 1, dificultad(r, ctx.rondas), totales);
      res.forEach((x) => { totales[x.id] += x.puntos; });
      const ultima = r === ctx.rondas - 1;
      await ctx.esperarLider(ultima ? 'Ver resultados' : 'Siguiente laberinto');
    }
    return totales;
  },
};

/** La dificultad sube poco a poco de la primera ronda a la última; con una sola, normal. */
function dificultad(r, rondas) {
  const f = rondas > 1 ? r / (rondas - 1) : 0.5; // 0 = fácil, 1 = difícil
  const entre = (i) => Math.round(AJUSTES.facil[i] + f * (AJUSTES.dificil[i] - AJUSTES.facil[i]));
  return { ancho: entre(0), alto: entre(1), nivel: f < 1 / 3 ? 'Fácil' : f < 2 / 3 ? 'Normal' : 'Difícil' };
}

/** Laberinto perfecto (un solo camino) con pasillos largos: backtracking recursivo. */
function generar(ancho, alto) {
  const celdas = new Array(ancho * alto).fill(0);
  const visto = new Array(ancho * alto).fill(false);
  const pila = [[0, 0]];
  visto[0] = true;
  while (pila.length) {
    const [x, y] = pila[pila.length - 1];
    const libres = DIRS.filter(([, dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < ancho && ny < alto && !visto[ny * ancho + nx];
    });
    if (!libres.length) { pila.pop(); continue; }
    const [bit, dx, dy, opuesto] = libres[Math.floor(Math.random() * libres.length)];
    const nx = x + dx, ny = y + dy;
    celdas[y * ancho + x] |= bit;
    celdas[ny * ancho + nx] |= opuesto;
    visto[ny * ancho + nx] = true;
    pila.push([nx, ny]);
  }
  return celdas;
}

/** Distancia (en pasos) de cada celda a la salida. */
function distancias(celdas, ancho, alto, salida) {
  const d = new Array(celdas.length).fill(-1);
  d[salida] = 0;
  const cola = [salida];
  while (cola.length) {
    const i = cola.shift();
    const x = i % ancho, y = Math.floor(i / ancho);
    for (const [bit, dx, dy] of DIRS) {
      if (!(celdas[i] & bit)) continue;
      const j = (y + dy) * ancho + (x + dx);
      if (d[j] < 0) { d[j] = d[i] + 1; cola.push(j); }
    }
  }
  return d;
}

/** ¿Se puede pasar de la celda a a la b (vecinas y sin pared)? */
function paso(celdas, ancho, a, b) {
  const ax = a % ancho, ay = Math.floor(a / ancho);
  const bx = b % ancho, by = Math.floor(b / ancho);
  const d = DIRS.find(([, dx, dy]) => ax + dx === bx && ay + dy === by);
  return !!d && !!(celdas[a] & d[0]);
}

function pintarLaberinto(g, celdas, ancho, alto, lado, grosor) {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, ancho * lado, alto * lado);
  // Salida
  g.font = `${lado * 0.7}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff3b0';
  g.fillRect((ancho - 1) * lado, (alto - 1) * lado, lado, lado);
  g.fillText('⭐', (ancho - 0.5) * lado, (alto - 0.5) * lado);
  g.fillStyle = '#d9fbe5';
  g.fillRect(0, 0, lado, lado);
  g.strokeStyle = '#1b1240'; g.lineWidth = grosor; g.lineCap = 'round';
  g.beginPath();
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const c = celdas[y * ancho + x];
      const x0 = x * lado, y0 = y * lado;
      if (!(c & N)) { g.moveTo(x0, y0); g.lineTo(x0 + lado, y0); }
      if (!(c & O)) { g.moveTo(x0, y0); g.lineTo(x0, y0 + lado); }
      if (y === alto - 1 && !(c & S)) { g.moveTo(x0, y0 + lado); g.lineTo(x0 + lado, y0 + lado); }
      if (x === ancho - 1 && !(c & E)) { g.moveTo(x0 + lado, y0); g.lineTo(x0 + lado, y0 + lado); }
    }
  }
  g.stroke();
}

async function jugarRonda(ctx, ronda, { ancho, alto, nivel }, totales) {
  const { el, jugadores } = ctx;
  const celdas = generar(ancho, alto);
  const salida = ancho * alto - 1;
  const dist = distancias(celdas, ancho, alto, salida);
  const total = dist[0];
  const codigo = celdas.map((c) => c.toString(16)).join('');
  const pos = Object.fromEntries(jugadores.map((p) => [p.id, 0]));
  const rastro = Object.fromEntries(jugadores.map((p) => [p.id, [0]]));
  const llegada = {}; // id -> segundos
  const color = (p) => AVATARES[p.avatar % AVATARES.length];

  el.innerHTML = `
    <div class="laberinto">
      <div class="lb-caja"><canvas id="lb-tele"></canvas></div>
      <div class="lb-panel">
        <div class="lb-cabecera"><span>Ronda ${ronda}/${ctx.rondas}</span><span>${nivel}</span></div>
        <div class="lb-mensaje" id="lb-mensaje">¡Preparados!</div>
        <div id="tiempo" class="tiempo-tele"></div>
        <div class="lb-jugadores">${jugadores.map((p) => `
          <div class="lb-j" id="lb-${p.id}" style="--c:${color(p).color}">
            <span class="lb-avatar">${ctx.avatarSVG(p.avatar)}</span>
            <span class="lb-nombre">${esc(p.nombre)}</span>
            <span class="lb-barra"><i></i></span>
            <span class="lb-estado" data-e>${totales[p.id]} pts</span>
          </div>`).join('')}
        </div>
      </div>
    </div>`;

  const lienzo = el.querySelector('#lb-tele');
  const lado = Math.floor(1000 / alto);
  lienzo.width = ancho * lado + 8;
  lienzo.height = alto * lado + 8;
  const g = lienzo.getContext('2d');
  const fondo = document.createElement('canvas');
  fondo.width = lienzo.width; fondo.height = lienzo.height;
  const gf = fondo.getContext('2d');
  gf.translate(4, 4);
  pintarLaberinto(gf, celdas, ancho, alto, lado, Math.max(4, lado * 0.09));
  const mensaje = el.querySelector('#lb-mensaje');
  const fila = (id) => el.querySelector(`#lb-${CSS.escape(id)}`);

  let marco;
  const centro = (i) => [(i % ancho + 0.5) * lado + 4, (Math.floor(i / ancho) + 0.5) * lado + 4];
  const dibujar = () => {
    g.clearRect(0, 0, lienzo.width, lienzo.height);
    g.drawImage(fondo, 0, 0);
    g.lineCap = 'round'; g.lineJoin = 'round';
    jugadores.forEach((p, k) => {
      const r = rastro[p.id];
      if (r.length < 2) return;
      // Rastros en paralelo; con mucha gente se juntan para no salirse del pasillo
      const desv = (k - (jugadores.length - 1) / 2) * lado * Math.min(0.05, 0.56 / jugadores.length);
      g.strokeStyle = color(p).color; g.globalAlpha = 0.45; g.lineWidth = lado * 0.12;
      g.beginPath();
      r.forEach((i, n) => { const [x, y] = centro(i); n ? g.lineTo(x + desv, y + desv) : g.moveTo(x + desv, y + desv); });
      g.stroke();
      g.globalAlpha = 1;
    });
    jugadores.forEach((p, k) => {
      const [x, y] = centro(pos[p.id]);
      const ang = (k / jugadores.length) * Math.PI * 2;
      const sep = jugadores.length > 1 ? lado * 0.14 : 0;
      g.fillStyle = color(p).color; g.strokeStyle = color(p).oscuro; g.lineWidth = lado * 0.05;
      g.beginPath(); g.arc(x + Math.cos(ang) * sep, y + Math.sin(ang) * sep, lado * 0.24, 0, Math.PI * 2); g.fill(); g.stroke();
    });
    marco = requestAnimationFrame(dibujar);
  };
  dibujar();

  // Cuenta atrás (el laberinto se ve en la tele, pero en el móvil aún no)
  ctx.vistaTodos({ tipo: 'mensaje', titulo: `Laberinto ${ronda}`, grande: '🌀', texto: 'Mira la tele… ¡ya casi!' });
  ctx.sonido.revela();
  await ctx.espera(1200);
  for (const n of ['3', '2', '1']) {
    mensaje.textContent = n;
    mensaje.classList.remove('latido'); void mensaje.offsetWidth; mensaje.classList.add('latido');
    ctx.sonido.cuenta();
    await ctx.espera(700);
  }
  mensaje.textContent = '¡YA!';
  ctx.sonido.ya();
  const vistaBase = { tipo: 'laberinto', id: `lb-${ronda}-${Math.random().toString(36).slice(2, 7)}`, ancho, alto, celdas: codigo, accion: 'pasos' };
  ctx.vistaTodos((j) => ({ ...vistaBase, color: AVATARES[j.avatar % AVATARES.length].color, limite: AJUSTES.limite }));
  const pararBarra = barraTele(el.querySelector('#tiempo'), AJUSTES.limite);
  const t0 = performance.now();

  await new Promise((resolver) => {
    let acabado = false;
    const fin = () => {
      if (acabado) return;
      acabado = true;
      clearTimeout(reloj); clearInterval(vigia);
      ctx.alAccion = null;
      resolver();
    };
    const comprobar = () => {
      if (jugadores.every((p) => p.id in llegada || !ctx.conectado(p.id))) fin();
    };
    const reloj = setTimeout(fin, AJUSTES.limite * 1000);
    const vigia = setInterval(comprobar, 1000);
    ctx.alAccion = (id, accion, d, recibido) => {
      if (acabado || accion !== 'pasos' || !(id in pos) || id in llegada || !d || !Array.isArray(d.c)) return;
      // La tele comprueba cada paso: así nadie puede atravesar paredes
      for (const raw of d.c.slice(0, 200)) {
        const b = Number(raw);
        if (!Number.isInteger(b) || !paso(celdas, ancho, pos[id], b)) break;
        const r = rastro[id];
        if (r.length > 1 && r[r.length - 2] === b) r.pop(); else r.push(b);
        pos[id] = b;
        if (b === salida) break;
      }
      const f = fila(id);
      f.querySelector('i').style.width = `${Math.round((1 - dist[pos[id]] / total) * 100)}%`;
      ctx.vista(id, { ...vistaBase, color: AVATARES[jugadores.find((p) => p.id === id).avatar % AVATARES.length].color, limite: Math.max(1, AJUSTES.limite - (performance.now() - t0) / 1000), desde: pos[id] });
      if (pos[id] === salida) {
        const t = Math.max(0, (recibido - ctx.latencia(id) - t0) / 1000);
        llegada[id] = t;
        const puesto = Object.keys(llegada).length;
        f.classList.add('llego');
        f.querySelector('[data-e]').textContent = `${ordinal(puesto)} · ${segundos(t)} s`;
        ctx.sonido.fanfarria();
        ctx.vista(id, { tipo: 'resultado', titulo: '¡Has salido!', grande: ordinal(puesto), texto: `${segundos(t)} s. Espera a los demás…` });
        comprobar();
      }
    };
  });
  pararBarra();
  cancelAnimationFrame(marco);
  dibujar();
  cancelAnimationFrame(marco);

  const res = puntosPorPosicion(jugadores.map((p) => ({ id: p.id, valor: p.id in llegada ? llegada[p.id] : null })), true, jugadores.length);
  mensaje.textContent = Object.keys(llegada).length ? '¡Tiempo!' : 'Nadie ha salido 😅';
  ctx.sonido.revela();
  res.forEach((r) => {
    const f = fila(r.id);
    if (!f) return;
    if (r.valor == null) { f.classList.add('fuera'); f.querySelector('[data-e]').textContent = 'No llegó · +0'; }
    else f.querySelector('[data-e]').textContent = `${ordinal(r.puesto)} · ${segundos(r.valor)} s · +${r.puntos}`;
  });
  // Reordenar la lista según el resultado
  const lista = el.querySelector('.lb-jugadores');
  res.forEach((r) => { const f = fila(r.id); if (f) lista.appendChild(f); });

  ctx.vistaTodos((j) => {
    const r = res.find((x) => x.id === j.id);
    if (!r) return j.vista;
    if (r.valor == null) return { tipo: 'resultado', titulo: '¡Tiempo!', grande: '+0', texto: `Te quedaban ${dist[pos[j.id]]} pasos para salir.` };
    return { tipo: 'resultado', titulo: `${ordinal(r.puesto)} puesto`, grande: `+${r.puntos}`, texto: `Has salido en ${segundos(r.valor)} s` };
  });
  return res;
}
