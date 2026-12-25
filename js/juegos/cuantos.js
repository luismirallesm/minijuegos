// Minijuego: ¿CUÁNTOS HAY?
// Aparecen un montón de cosas en la tele unos segundos. Cada jugador escribe
// en el móvil cuántas cree que había. Gana quien más se acerque.
//
// Estamos probando varios estilos de objetos: cada ronda usa uno distinto (lista
// ESTILOS). Cuando elijamos los que más gustan, basta con dejar esos en la lista.

import { esc, azar, puntosPorPosicion, ordinal, ritmo } from '../util.js?v=20261225zd';
import { atrilesHTML, atril, barraTele, recoger, barajar } from './comun.js?v=20261225zd';

const AJUSTES = {
  // Cuánto tiempo se ven los objetos: base + un poco por cada objeto, entre min y max
  verBase: 2.5,
  verPorObjeto: 0.07,
  verMin: 3,
  verMax: 6,
  // Objetos en movimiento (cuesta más contarlos uno a uno): siempre si se llega al
  // tiempo máximo; si no, con esta probabilidad
  probMoverse: 0.5,
  responderSegundos: 15,
  // Un estilo por ronda, en este orden (si hay más rondas, se vuelve a empezar). Puedes repetir o quitar estilos.
  estilos: ['emojis', 'formas', 'busca'],
};

const EMOJIS = ['🐑', '🍎', '⭐', '🎈', '🐟', '🍩', '🐞', '🌵', '🍄', '🐤', '🍓', '⚽', '🐸', '🌻', '🦆', '🍪'];
const COLORES = ['#ff4d5e', '#3d8bff', '#2fc46b', '#ffc928', '#a06bff', '#ff8a2b', '#ff6fb8', '#1fc7c4'];
const FORMAS = {
  circulo: (c) => `<circle cx="50" cy="50" r="44" fill="${c}"/>`,
  cuadrado: (c) => `<rect x="8" y="8" width="84" height="84" rx="10" fill="${c}"/>`,
  triangulo: (c) => `<path d="M50 6 L94 90 L6 90 Z" fill="${c}" stroke-linejoin="round"/>`,
  estrella: (c) => `<path d="M50 4 L62 36 L96 37 L69 58 L79 92 L50 72 L21 92 L31 58 L4 37 L38 36 Z" fill="${c}"/>`,
};

const ESTILOS = {
  // Muchos objetos iguales
  emojis: {
    nombre: 'Todos iguales',
    preparar() {
      const e = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
      const n = azar(12, 50);
      return { pregunta: `¿Cuántos ${e} hay?`, aviso: `Cuenta los ${e}`, total: n, objetos: Array.from({ length: n }, () => ({ html: e, cuenta: true })) };
    },
  },
  // Formas de colores mezcladas: se cuentan todas
  formas: {
    nombre: 'Formas de colores',
    preparar() {
      const n = azar(12, 50);
      const tipos = Object.keys(FORMAS);
      return {
        pregunta: '¿Cuántas formas hay?', aviso: 'Cuenta todas las formas', total: n,
        objetos: Array.from({ length: n }, () => {
          const f = FORMAS[tipos[Math.floor(Math.random() * tipos.length)]];
          return { html: `<svg viewBox="0 0 100 100">${f(COLORES[Math.floor(Math.random() * COLORES.length)])}</svg>`, cuenta: true };
        }),
      };
    },
  },
  // Emojis mezclados: solo se cuenta uno
  busca: {
    nombre: 'Busca y cuenta',
    preparar() {
      const [obj, ...otros] = barajar(EMOJIS).slice(0, 5);
      const n = azar(6, 22);
      const resto = azar(18, 50 - n);
      const objetos = [
        ...Array.from({ length: n }, () => ({ html: obj, cuenta: true })),
        ...Array.from({ length: resto }, () => ({ html: otros[Math.floor(Math.random() * otros.length)], cuenta: false })),
      ];
      return { pregunta: `¿Cuántos ${obj} había?`, aviso: `¡Cuenta solo los ${obj}!`, total: n, objetos: barajar(objetos) };
    },
  },
};

export default {
  id: 'cuantos',
  nombre: '¿Cuántos hay?',
  icono: '🔢',
  rondas: AJUSTES.estilos.length,
  instrucciones: `Aparecerán un montón de cosas en la tele, a veces <b>moviéndose</b>, y solo durante <b>${AJUSTES.verMin} a ${AJUSTES.verMax} segundos</b> (más tiempo cuantas más haya).
    Después, escribe en tu móvil <b>cuántas había</b>.
    <br>Gana quien más se acerque. El estilo va cambiando de una ronda a otra: ¡decidid cuál os gusta más!`,
  instruccionesMovil: 'Mira bien la tele: tendrás que decir cuántas cosas había.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    const { rondas } = ctx;
    // Con pocas rondas no salen todos los estilos: que no sean siempre los mismos
    const estilos = rondas < AJUSTES.estilos.length ? barajar(AJUSTES.estilos) : AJUSTES.estilos;
    for (let ronda = 1; ronda <= rondas; ronda++) {
      const estilo = ESTILOS[estilos[(ronda - 1) % estilos.length]] || ESTILOS.emojis;
      const res = await jugarRonda(ctx, ronda, rondas, estilo, totales);
      res.forEach((r) => { totales[r.id] += r.puntos; });
      ctx.jugadores.forEach((p) => { const a = atril(ctx, p.id); if (a) a.dataset.total = `Total: ${totales[p.id]} pts`; });
      await ctx.esperarLider(ronda === rondas ? 'Ver resultados' : 'Siguiente ronda');
    }
    return totales;
  },
};

const signo = () => (Math.random() < 0.5 ? -1 : 1);

/** Reparte posiciones al azar sin que se pisen. W y H: tamaño del escenario en rem. */
function colocar(n, tam, W, H) {
  let d = tam * 1.15;
  for (let intento = 0; intento < 30; intento++) {
    const pos = [];
    let fallos = 0;
    while (pos.length < n && fallos < 3000) {
      const x = tam / 2 + Math.random() * (W - tam);
      const y = tam / 2 + Math.random() * (H - tam);
      if (pos.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 >= d * d)) pos.push({ x, y });
      else fallos++;
    }
    if (pos.length === n) return pos.map((p) => ({ x: (p.x / W) * 100, y: (p.y / H) * 100 }));
    d *= 0.93;
  }
  return Array.from({ length: n }, () => ({ x: 5 + Math.random() * 90, y: 8 + Math.random() * 84 }));
}

async function jugarRonda(ctx, ronda, rondas, estilo, totales) {
  const { el, jugadores } = ctx;
  const datos = estilo.preparar();
  const n = datos.objetos.length;
  const ver = Math.min(AJUSTES.verMax, Math.max(AJUSTES.verMin, AJUSTES.verBase + AJUSTES.verPorObjeto * n));
  const mueve = ver >= AJUSTES.verMax || Math.random() < AJUSTES.probMoverse;
  if (mueve) datos.aviso += ' (¡se mueven!)';
  const tam = Math.max(2.3, Math.min(5, 7 - n * 0.1)); // rem

  el.innerHTML = `
    <div class="cuantos">
      <div class="reloj-cabecera">
        <span class="ronda">Ronda ${ronda}/${rondas}</span>
        <span class="objetivo-peq">Estilo: <b>${esc(estilo.nombre)}</b></span>
      </div>
      <div class="cuantos-mensaje" id="msg">${esc(datos.aviso)}</div>
      <div class="cuantos-escenario" id="escena">
        <div class="cuantos-tapa" id="tapa"><span id="tapa-txt">¡Atentos!</span></div>
        ${datos.objetos.map((o, i) => `<div class="obj ${mueve ? 'mueve' : ''}" data-i="${i}" style="font-size:${tam}rem;--giro:${azar(-18, 18)}deg;--dx:${signo() * azar(2, 6)}rem;--dy:${signo() * azar(1, 3)}rem;--vel:${(1.2 + Math.random()).toFixed(2)}s">${o.html}</div>`).join('')}
      </div>
      <div id="tiempo" class="tiempo-tele"></div>
      ${atrilesHTML(ctx, totales)}
    </div>`;

  // Colocamos los objetos según el tamaño real del escenario
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const caja = el.querySelector('#escena').getBoundingClientRect();
  // Si se mueven, dejamos margen para que no se salgan del escenario (se desplazan hasta 6 × 3 rem)
  const W = caja.width / rem, H = caja.height / rem;
  const mx = mueve ? 6 : 0, my = mueve ? 3 : 0;
  const pos = colocar(n, tam, W - 2 * mx, H - 2 * my);
  el.querySelectorAll('.obj').forEach((o, i) => {
    o.style.left = `${((mx + (pos[i].x / 100) * (W - 2 * mx)) / W) * 100}%`;
    o.style.top = `${((my + (pos[i].y / 100) * (H - 2 * my)) / H) * 100}%`;
  });

  const tapa = el.querySelector('#tapa');
  const tapaTxt = el.querySelector('#tapa-txt');
  const msg = el.querySelector('#msg');

  ctx.vistaTodos({ tipo: 'mensaje', titulo: `Ronda ${ronda}`, grande: '👀', texto: `${datos.aviso}. ¡Mira la tele!` });
  ctx.sonido.revela();
  await ctx.espera(2500);
  for (const c of ['3', '2', '1']) {
    tapaTxt.textContent = c;
    tapaTxt.classList.remove('latido'); void tapaTxt.offsetWidth; tapaTxt.classList.add('latido');
    ctx.sonido.cuenta();
    await ctx.espera(800);
  }

  // ¡A contar!
  ctx.sonido.ya();
  tapa.classList.add('abierta');
  el.querySelector('#escena').classList.add('mostrando');
  const pararVer = barraTele(el.querySelector('#tiempo'), ver);
  await ctx.espera(ver * 1000);
  pararVer();
  tapa.classList.remove('abierta');
  el.querySelector('#escena').classList.remove('mostrando');
  tapaTxt.textContent = '?';
  ctx.sonido.oculta();

  // Respuestas
  msg.textContent = datos.pregunta;
  const respuestas = {};
  ctx.vistaTodos({ tipo: 'numero', titulo: datos.pregunta, accion: 'numero', max: 999, limite: AJUSTES.responderSegundos });
  const pararBarra = barraTele(el.querySelector('#tiempo'), AJUSTES.responderSegundos);
  await recoger(ctx, {
    segundos: AJUSTES.responderSegundos,
    alRecibir: (id, accion, d) => {
      const v = Math.round(Number(d.n));
      if (accion !== 'numero' || !Number.isFinite(v) || v < 0 || v > 9999) return false;
      respuestas[id] = v;
      ctx.sonido.pulsa();
      const a = atril(ctx, id);
      a.classList.add('pulsado');
      a.querySelector('[data-t]').textContent = '¡LISTO!';
      ctx.vista(id, { tipo: 'mensaje', titulo: 'Respuesta enviada', grande: '✅', texto: 'Espera a que respondan los demás…' });
      return true;
    },
  });
  pararBarra();
  ctx.vistaTodos((j) => (j.id in respuestas ? { tipo: 'mensaje', titulo: `Has dicho ${respuestas[j.id]}`, grande: '👀', texto: '¡Mira la tele!' } : { tipo: 'mensaje', titulo: '¡Tiempo!', texto: 'No has respondido a tiempo.' }));

  // Revelación: se destapan y se cuentan uno a uno
  msg.textContent = 'Vamos a contarlos…';
  tapa.classList.add('abierta', 'rapida');
  const escena = el.querySelector('#escena');
  escena.classList.add('contando');
  await ctx.espera(600);
  const aContar = [...escena.querySelectorAll('.obj')].filter((o) => datos.objetos[o.dataset.i].cuenta);
  const paso = Math.max(35, Math.min(160, 2600 / aContar.length));
  for (let i = 0; i < aContar.length; i++) {
    aContar[i].classList.add('contado');
    aContar[i].dataset.num = i + 1;
    if (i % 2 === 0 || aContar.length < 20) ctx.sonido.tic();
    msg.innerHTML = `<span class="lcd lcd-cuenta">${i + 1}</span>`;
    await ctx.espera(paso);
  }
  ctx.sonido.fanfarria();
  msg.innerHTML = `¡Había <span class="lcd lcd-cuenta">${datos.total}</span>!`;
  await ctx.espera(1500);

  const res = puntosPorPosicion(
    jugadores.map((p) => ({ id: p.id, valor: p.id in respuestas ? Math.abs(respuestas[p.id] - datos.total) : null })),
    true,
    jugadores.length,
  );

  for (const r of [...res].reverse()) {
    const a = atril(ctx, r.id);
    const lcd = a.querySelector('[data-t]');
    const info = a.querySelector('[data-info]');
    if (r.valor == null) {
      info.textContent = 'Sin respuesta';
      lcd.textContent = '--';
      a.classList.add('sin-pulsar');
    } else {
      lcd.textContent = respuestas[r.id];
      info.textContent = r.valor === 0 ? '¡Exacto!' : `${respuestas[r.id] > datos.total ? '+' : '−'}${r.valor}`;
      a.dataset.puesto = r.puesto;
      a.insertAdjacentHTML('afterbegin', `<div class="medalla m${Math.min(r.puesto, 4)}">${ordinal(r.puesto)}<small>+${r.puntos}</small></div>`);
    }
    a.classList.add('revelado');
    ctx.sonido.revela();
    await ctx.espera(ritmo(r.valor == null ? 250 : 650, res.length, 6000));
  }

  ctx.vistaTodos((j) => {
    const r = res.find((x) => x.id === j.id);
    if (!r) return j.vista;
    if (r.valor == null) return { tipo: 'resultado', titulo: 'Sin respuesta', grande: '0 pts', texto: `Había ${datos.total}` };
    return {
      tipo: 'resultado', titulo: `${ordinal(r.puesto)} puesto · +${r.puntos} pts`, grande: `${respuestas[j.id]}`,
      texto: r.valor === 0 ? `¡Exacto! Había ${datos.total}` : `Había ${datos.total}: te ${respuestas[j.id] > datos.total ? 'pasaste' : 'quedaste corto'} por ${r.valor}`,
    };
  });
  return res;
}
