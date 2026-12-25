// Minijuego: MÁS O MENOS
// Sale una pregunta con respuesta numérica (la altura del Everest, el año en que
// cayó el Muro…). Cada uno escribe su número en el móvil y gana quien más se acerque.

import { esc, puntosPorPosicion, ordinal, ritmo } from '../util.js?v=20261225zd';
import { atrilesHTML, atril, barraTele, recoger } from './comun.js?v=20261225zd';
import { DATOS } from './masomenos-datos.js?v=20261225zd';

const AJUSTES = {
  rondas: 3, // las que salen marcadas; el líder puede elegir otras
  responderSegundos: 20,
  bonusExacto: 2, // puntos extra si alguien clava el número
};

const usadas = new Set(); // no repetir preguntas en la misma sesión

const fmt = (n) => Number(n).toLocaleString('es-ES');
// Los años se escriben sin punto de miles (1.969 queda raro)
const fmtDe = (dato, n) => (dato.u === 'año' ? String(n) : fmt(n));

export default {
  id: 'masomenos',
  nombre: 'Más o menos',
  icono: '📏',
  rondas: AJUSTES.rondas,
  instrucciones: `Sale una pregunta con un <b>número</b> como respuesta: alturas, años, distancias…
    <br>Escribe en tu móvil tu mejor cálculo. <b>Gana quien más se acerque</b>.
    <br>Si lo clavas, <b>+${AJUSTES.bonusExacto} extra</b>.`,
  instruccionesMovil: 'Si no lo sabes, ¡calcula a ojo! Gana el que más se acerque.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    for (let ronda = 1; ronda <= ctx.rondas; ronda++) {
      const puntos = await jugarRonda(ctx, ronda, elegirDato(), totales);
      Object.entries(puntos).forEach(([id, p]) => { totales[id] += p; });
      ctx.jugadores.forEach((p) => { const a = atril(ctx, p.id); if (a) a.dataset.total = `Total: ${totales[p.id]} pts`; });
      await ctx.esperarLider(ronda === ctx.rondas ? 'Ver resultados' : 'Siguiente pregunta');
    }
    return totales;
  },
};

function elegirDato() {
  let libres = DATOS.filter((d) => !usadas.has(d));
  if (!libres.length) { usadas.clear(); libres = DATOS; }
  const d = libres[Math.floor(Math.random() * libres.length)];
  usadas.add(d);
  return d;
}

/** Escala de la recta: incluye la respuesta y las apuestas, sin que una burrada la aplaste. */
function escala(valores, r) {
  let lo = Math.min(r, ...valores);
  let hi = Math.max(r, ...valores);
  const margen = Math.max(r, 10);
  lo = Math.max(lo, r - margen * 2, 0);
  hi = Math.min(hi, r + margen * 2);
  if (hi - lo < 4) { lo = Math.max(0, r - 2); hi = r + 2; }
  const pad = (hi - lo) * 0.06;
  lo -= pad; hi += pad;
  return (v) => {
    const f = (v - lo) / (hi - lo);
    return { x: Math.max(0, Math.min(1, f)) * 100, fuera: f < 0 ? -1 : f > 1 ? 1 : 0 };
  };
}

async function jugarRonda(ctx, ronda, dato, totales) {
  const { el, jugadores } = ctx;
  const max = Math.max(9999, Math.pow(10, String(dato.r).length + 1) - 1);

  el.innerHTML = `
    <div class="masomenos">
      <div class="reloj-cabecera"><span class="ronda">Pregunta ${ronda}/${ctx.rondas}</span><span class="objetivo-peq" id="fase">¡Responde en el móvil!</span></div>
      <div class="tarjeta pregunta-tarjeta mm-pregunta">${esc(dato.p)}</div>
      <div id="tiempo" class="tiempo-tele"></div>
      <div class="mm-zona" id="zona">
        <div class="mm-respuesta" id="respuesta"></div>
        <div class="mm-recta" id="recta" hidden><div class="mm-linea"></div></div>
      </div>
      ${atrilesHTML(ctx, totales, '?')}
    </div>`;
  ctx.sonido.revela();

  // 1) Todos responden
  const respuestas = {};
  ctx.vistaTodos({ tipo: 'numero', titulo: dato.p, unidad: dato.u === 'año' ? '' : dato.u, accion: 'numero', max, limite: AJUSTES.responderSegundos });
  const parar = barraTele(el.querySelector('#tiempo'), AJUSTES.responderSegundos);
  await recoger(ctx, {
    segundos: AJUSTES.responderSegundos,
    alRecibir: (id, accion, d) => {
      const v = Math.round(Number(d.n));
      if (accion !== 'numero' || !Number.isFinite(v) || v < 0 || v > max) return false;
      respuestas[id] = v;
      ctx.sonido.pulsa();
      const a = atril(ctx, id);
      a.classList.add('pulsado');
      a.querySelector('[data-t]').textContent = '¡LISTO!';
      ctx.vista(id, { tipo: 'mensaje', titulo: 'Respuesta enviada', grande: '✅', texto: 'Espera a los demás…' });
      return true;
    },
  });
  parar();
  ctx.vistaTodos((j) => (j.id in respuestas ? { tipo: 'mensaje', titulo: `Has dicho ${fmtDe(dato, respuestas[j.id])}`, grande: '👀', texto: '¡Mira la tele!' } : { tipo: 'mensaje', titulo: '¡Tiempo!', texto: 'No has respondido a tiempo.' }));

  // 2) Se ven las respuestas de todos en una recta
  el.querySelector('#fase').textContent = '¿Quién se ha acercado más?';
  const ids = Object.keys(respuestas);
  const pos = escala(ids.map((id) => respuestas[id]), dato.r);
  const recta = el.querySelector('#recta');
  recta.hidden = false;
  // Las fichas se reparten en varias alturas para que no se pisen
  const orden = [...ids].sort((a, b) => respuestas[a] - respuestas[b]);
  const hueco = jugadores.length > 16 ? 3.5 : 11; // con más de 16 solo se ve el avatar, ocupa menos
  const ultimoEnNivel = [-99, -99, -99, -99];
  orden.forEach((id) => {
    const p = pos(respuestas[id]);
    const j = jugadores.find((x) => x.id === id);
    let nivel = ultimoEnNivel.findIndex((x) => p.x - x >= hueco);
    if (nivel < 0) nivel = ultimoEnNivel.indexOf(Math.min(...ultimoEnNivel));
    ultimoEnNivel[nivel] = p.x;
    recta.insertAdjacentHTML('beforeend', `
      <div class="mm-marca nivel${nivel}" id="mm-${id}" style="left:${p.x}%">
        <div class="mm-chip"><span class="mm-mini">${ctx.avatarSVG(j.avatar)}</span><span class="mm-valor">${p.fuera < 0 ? '◀ ' : ''}${fmtDe(dato, respuestas[id])}${p.fuera > 0 ? ' ▶' : ''}</span></div>
      </div>`);
  });
  ids.forEach((id) => { atril(ctx, id).querySelector('[data-t]').textContent = fmtDe(dato, respuestas[id]); });
  for (const id of orden) {
    el.querySelector(`#mm-${CSS.escape(id)}`).classList.add('visible');
    ctx.sonido.tic();
    await ctx.espera(Math.max(120, 900 / orden.length));
  }
  await ctx.espera(700);

  // 3) La respuesta correcta: el número sube rodando y cae su bandera en la recta
  const caja = el.querySelector('#respuesta');
  caja.innerHTML = `<span class="mm-es">Es</span> <span class="lcd lcd-cuenta" id="cifra">0</span> <span class="mm-unidad">${dato.u === 'año' ? '' : esc(dato.u)}</span>`;
  const cifra = el.querySelector('#cifra');
  const t0 = performance.now();
  const dur = 1400;
  const desde = dato.u === 'año' ? Math.max(0, dato.r - 300) : 0;
  await new Promise((fin) => {
    const paso = () => {
      const f = Math.min(1, (performance.now() - t0) / dur);
      const e = 1 - Math.pow(1 - f, 3);
      cifra.textContent = fmtDe(dato, Math.round(desde + (dato.r - desde) * e));
      if (Math.random() < 0.4) ctx.sonido.tic();
      if (f < 1) requestAnimationFrame(paso); else fin();
    };
    requestAnimationFrame(paso);
  });
  ctx.sonido.fanfarria();
  cifra.classList.add('latido');
  recta.insertAdjacentHTML('beforeend', `<div class="mm-bandera" style="left:${pos(dato.r).x}%"><span>${fmtDe(dato, dato.r)}</span></div>`);
  if (dato.d) caja.insertAdjacentHTML('beforeend', `<div class="mm-dato">${esc(dato.d)}</div>`);
  await ctx.espera(1000);

  // 4) Medallas
  const res = puntosPorPosicion(
    jugadores.map((p) => ({ id: p.id, valor: p.id in respuestas ? Math.abs(respuestas[p.id] - dato.r) : null })),
    true,
    jugadores.length,
  );
  const puntos = {};
  for (const r of [...res].reverse()) {
    const a = atril(ctx, r.id);
    const info = a.querySelector('[data-info]');
    const exacto = r.valor === 0;
    puntos[r.id] = r.puntos + (exacto ? AJUSTES.bonusExacto : 0);
    if (r.valor == null) {
      info.textContent = 'Sin respuesta';
      a.querySelector('[data-t]').textContent = '--';
      a.classList.add('sin-pulsar');
    } else {
      info.textContent = exacto ? '¡Exacto! 🎯' : `${respuestas[r.id] > dato.r ? 'Te pasas' : jugadores.length > 16 ? 'Corto' : 'Te quedas corto'}`;
      a.dataset.puesto = r.puesto;
      a.insertAdjacentHTML('afterbegin', `<div class="medalla m${Math.min(r.puesto, 4)}">${ordinal(r.puesto)}<small>+${puntos[r.id]}</small></div>`);
      if (r.puesto === 1) { const g = el.querySelector(`#mm-${CSS.escape(r.id)}`); if (g) g.classList.add('ganador'); }
    }
    a.classList.add('revelado');
    ctx.sonido.revela();
    await ctx.espera(ritmo(r.valor == null ? 200 : 450, res.length, 5000));
  }

  ctx.vistaTodos((j) => {
    const r = res.find((x) => x.id === j.id);
    if (!r) return j.vista;
    const solucion = `Era ${fmtDe(dato, dato.r)}${dato.u === 'año' ? '' : ` ${dato.u}`}`;
    if (r.valor == null) return { tipo: 'resultado', titulo: 'Sin respuesta', grande: '0 pts', texto: solucion };
    return {
      tipo: 'resultado', titulo: `${ordinal(r.puesto)} puesto · +${puntos[j.id]} pts`, grande: fmtDe(dato, respuestas[j.id]),
      texto: r.valor === 0 ? `¡Exacto! ${solucion}` : solucion,
    };
  });
  return puntos;
}
