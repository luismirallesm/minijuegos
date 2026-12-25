export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 8.04 -> "08,0" (decimales = 1) o "08,04" (decimales = 2) */
export function segundos(s, decimales = 1) {
  const txt = Math.max(0, s).toFixed(decimales).replace('.', ',');
  return txt.indexOf(',') < 2 ? '0' + txt : txt;
}

/**
 * Pausa (ms) entre pasos de una revelación que va jugador a jugador: con mucha
 * gente se acelera para que en total no pase de `maximo`.
 */
export const ritmo = (ms, pasos, maximo) => Math.min(ms, maximo / Math.max(1, pasos));

export const azar = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

/**
 * Reparte puntos por posición.
 * entradas: [{ id, valor }] — valor null = no participa (0 puntos).
 * menorEsMejor: true si gana el valor más bajo.
 * total: nº de jugadores de la partida (el 1º se lleva `total` puntos, el 2º `total-1`…).
 * Empates comparten posición y puntos.
 * Devuelve [{ id, valor, puesto (1..n o null), puntos }] ordenado por puesto.
 */
export function puntosPorPosicion(entradas, menorEsMejor, total = entradas.length) {
  const validos = entradas.filter((e) => e.valor != null)
    .sort((a, b) => (menorEsMejor ? a.valor - b.valor : b.valor - a.valor));
  const res = [];
  validos.forEach((e, i) => {
    const anterior = res[i - 1];
    const puesto = anterior && anterior.valor === e.valor ? anterior.puesto : i + 1;
    res.push({ ...e, puesto, puntos: Math.max(1, total - puesto + 1) });
  });
  entradas.filter((e) => e.valor == null).forEach((e) => res.push({ ...e, puesto: null, puntos: 0 }));
  return res;
}

export const ordinal = (n) => `${n}º`;
