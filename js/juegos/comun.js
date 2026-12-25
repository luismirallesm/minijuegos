// Piezas que comparten varios minijuegos.

import { esc } from '../util.js?v=20261225zb';

export function barajar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Fila de atriles (avatar + nombre + caja) como en Para el reloj. */
export function atrilesHTML(ctx, totales, inicial = '--') {
  const { jugadores } = ctx;
  return `<div class="atriles ${jugadores.length > 5 ? 'muchos' : ''}">${jugadores.map((p) => `
    <div class="atril" id="atril-${p.id}" data-total="Total: ${totales[p.id]} pts">
      <div class="atril-avatar">${ctx.avatarSVG(p.avatar)}</div>
      <div class="atril-nombre">${esc(p.nombre)}</div>
      <div class="atril-caja">
        <div class="lcd lcd-peq" data-t>${inicial}</div>
        <div class="atril-info" data-info></div>
      </div>
    </div>`).join('')}
  </div>`;
}

export const atril = (ctx, id) => ctx.el.querySelector(`#atril-${CSS.escape(id)}`);

/** Barra de tiempo en la tele. Devuelve una función para pararla. */
export function barraTele(contenedor, segundos) {
  contenedor.innerHTML = '<div class="barra-tele"><i></i></div>';
  const i = contenedor.querySelector('i');
  const t0 = performance.now();
  let marco;
  const paso = () => {
    const f = Math.max(0, 1 - (performance.now() - t0) / (segundos * 1000));
    i.style.width = `${f * 100}%`;
    i.classList.toggle('poco', f < 0.25);
    if (f > 0) marco = requestAnimationFrame(paso);
  };
  marco = requestAnimationFrame(paso);
  return () => { cancelAnimationFrame(marco); contenedor.innerHTML = ''; };
}

/**
 * Espera respuestas de los jugadores.
 * alRecibir(id, accion, datos, instante) devuelve true cuando ese jugador ya ha terminado.
 * Acaba cuando han terminado todos los conectados de `quienes` o se agota el tiempo.
 */
export function recoger(ctx, { segundos, quienes = ctx.jugadores.map((p) => p.id), alRecibir }) {
  return new Promise((resolver) => {
    const hechos = new Set();
    let acabado = false;
    const fin = () => {
      if (acabado) return;
      acabado = true;
      clearTimeout(reloj);
      clearInterval(vigia);
      ctx.alAccion = null;
      resolver(hechos);
    };
    const comprobar = () => {
      if (quienes.every((id) => hechos.has(id) || !ctx.conectado(id))) fin();
    };
    ctx.alAccion = (id, accion, datos, instante) => {
      if (acabado || !quienes.includes(id) || hechos.has(id)) return;
      if (alRecibir(id, accion, datos || {}, instante)) { hechos.add(id); comprobar(); }
    };
    const reloj = setTimeout(fin, segundos * 1000);
    // Si alguien se desconecta, no le esperamos
    const vigia = setInterval(comprobar, 1000);
    if (!quienes.length) fin();
  });
}

/** Para comparar respuestas escritas: sin tildes, sin mayúsculas, sin signos. */
export function normalizar(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function distancia(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
