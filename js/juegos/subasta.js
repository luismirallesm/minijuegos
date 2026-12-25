// Minijuego: SUBASTA
// Todos empiezan con 100 monedas. Salen varios lotes que valen puntos y cada uno puja
// a ciegas desde el móvil. Gana el lote quien más puja (si hay empate, quien pujó
// antes) y paga lo que pujó. Las monedas que sobren al final no valen nada.
// Para que no se haga pesado: pujas cortas, un lote relámpago, un cofre sorpresa
// y los lotes pasan solos.

import { esc, azar } from '../util.js?v=20261225zd';
import { atrilesHTML, atril, barraTele, recoger, barajar } from './comun.js?v=20261225zd';

const AJUSTES = {
  monedas: 100,
  lotes: 5, // los que salen marcados; el líder puede elegir otros
  pujarSegundos: 10,
  relampagoSegundos: 5,
  pausaEntreLotes: 3500, // ms con el resultado en pantalla antes del siguiente lote
};

const OBJETOS = [
  ['🍕', 'Una pizza gigante'], ['🏆', 'Un trofeo de oro'], ['🎸', 'Una guitarra eléctrica'], ['🚲', 'Una bici'],
  ['🎮', 'Una consola'], ['💎', 'Un diamante'], ['🦄', 'Un unicornio'], ['🛥️', 'Un yate'], ['🏝️', 'Una isla'],
  ['🎟️', 'Entradas VIP'], ['🍰', 'Una tarta de 5 pisos'], ['🚀', 'Un cohete'], ['🦖', 'Un dinosaurio'], ['🎡', 'Una noria'],
  ['👑', 'Una corona'], ['🛸', 'Un ovni'], ['🏰', 'Un castillo'], ['🐙', 'Un pulpo mascota'],
];
const COFRE = [0, 1, 3, 12, 15]; // lo que puede haber dentro del cofre

// Con 5 lotes sale uno de cada (y dos normales); con más, se repite la mezcla
const MEZCLA = ['gordo', 'cofre', 'relampago', 'normal', 'normal'];

function prepararLotes(cuantos) {
  // Todo al azar: el orden de los lotes (el gran premio puede salir el primero),
  // cuántos puntos vale cada uno y lo que hay en el cofre
  const objetos = barajar(OBJETOS);
  const tipos = barajar(Array.from({ length: cuantos }, (_, i) => MEZCLA[i % MEZCLA.length]));
  return tipos.map((tipo, i) => {
    const [emoji, nombre] = objetos[i];
    if (tipo === 'cofre') return { tipo, emoji: '🎁', nombre: 'Cofre misterioso', valor: COFRE[Math.floor(Math.random() * COFRE.length)], oculto: true };
    if (tipo === 'relampago') return { tipo, emoji, nombre, valor: azar(4, 10) };
    if (tipo === 'gordo') return { tipo, emoji, nombre, valor: azar(10, 14) };
    return { tipo, emoji, nombre, valor: azar(2, 9) };
  });
}

export default {
  id: 'subasta',
  nombre: 'Subasta',
  icono: '🔨',
  rondas: AJUSTES.lotes,
  minRondas: 3,
  unidad: ['lote', 'lotes'],
  instrucciones: `Empezáis con <b>${AJUSTES.monedas} monedas</b>. Salen varios lotes que valen <b>puntos</b>.
    <br>Puja <b>a ciegas</b> desde el móvil: se lo lleva quien más ponga (si empatáis, quien pujó antes) y <b>paga lo que pujó</b>.
    <br>Ojo con el <b>⚡ lote relámpago</b> y el <b>🎁 cofre misterioso</b>… y las monedas que te sobren al final <b>no valen nada</b>.`,
  instruccionesMovil: 'Puja a ciegas. Lo que te sobre al final no vale nada, ¡gástalo bien!',

  async jugar(ctx) {
    const { jugadores } = ctx;
    const monedas = Object.fromEntries(jugadores.map((p) => [p.id, AJUSTES.monedas]));
    const puntos = Object.fromEntries(jugadores.map((p) => [p.id, 0]));
    const lotes = prepararLotes(ctx.rondas);
    for (let i = 0; i < lotes.length; i++) {
      await jugarLote(ctx, i, lotes, monedas, puntos);
      if (jugadores.every((p) => !monedas[p.id])) break; // nadie puede pujar más
      if (i < lotes.length - 1) await cuentaAtras(ctx);
    }
    await ctx.esperarLider('Ver resultados');
    return puntos;
  },
};

async function cuentaAtras(ctx) {
  const aviso = ctx.el.querySelector('#siguiente');
  const pasos = Math.round(AJUSTES.pausaEntreLotes / 1000);
  for (let s = pasos; s > 0; s--) {
    if (aviso) aviso.textContent = `Siguiente lote en ${s}…`;
    await ctx.espera(1000);
  }
}

function pintarAtril(ctx, id, monedas, puntos) {
  const a = atril(ctx, id);
  if (!a) return;
  a.querySelector('[data-t]').textContent = `${monedas[id]}`;
  a.dataset.total = `${puntos[id]} pts`;
}

async function jugarLote(ctx, i, lotes, monedas, puntos) {
  const { el, jugadores } = ctx;
  const lote = lotes[i];
  const n = lotes.length;
  const segundos = lote.tipo === 'relampago' ? AJUSTES.relampagoSegundos : AJUSTES.pujarSegundos;
  const valorTxt = lote.oculto ? '¿? pts' : `+${lote.valor} pts`;
  const ultimo = i === n - 1;
  const etiqueta = [
    { relampago: '⚡ ¡LOTE RELÁMPAGO! ⚡', cofre: '¿Qué habrá dentro?', gordo: '⭐ GRAN PREMIO ⭐' }[lote.tipo],
    ultimo ? '¡Último lote!' : '',
  ].filter(Boolean).join(' · ');

  el.innerHTML = `
    <div class="subasta ${lote.tipo}">
      <div class="reloj-cabecera"><span class="ronda">Lote ${i + 1}/${n}</span><span class="objetivo-peq" id="fase">¡Pujad!</span></div>
      <div class="sb-centro">
        <div class="sb-lote">
          ${etiqueta ? `<div class="sb-etiqueta">${etiqueta}</div>` : ''}
          <div class="sb-emoji">${lote.emoji}</div>
          <div class="sb-nombre">${esc(lote.nombre)}</div>
          <div class="sb-valor" id="valor">${valorTxt}</div>
        </div>
        <div class="sb-pujas" id="pujas"></div>
      </div>
      <div id="tiempo" class="tiempo-tele"></div>
      <div class="sb-siguiente" id="siguiente"></div>
      ${atrilesHTML(ctx, puntos, '')}
    </div>`;
  jugadores.forEach((p) => pintarAtril(ctx, p.id, monedas, puntos));
  if (lote.tipo === 'relampago') ctx.sonido.ya(); else ctx.sonido.revela();

  // 1) Pujas a ciegas
  const pujas = {}; // id -> { cantidad, instante }
  const vistaPuja = (j) => {
    if (!(j.id in monedas)) return j.vista;
    if (!monedas[j.id]) return { tipo: 'mensaje', titulo: 'Sin monedas', grande: '🪙', texto: 'Te has quedado sin monedas. ¡Mira cómo pujan los demás!' };
    return {
      tipo: 'numero', titulo: `${lote.emoji} ${lote.nombre} · ${valorTxt}`, texto: `Tienes ${monedas[j.id]} monedas. Pon 0 para pasar.`,
      unidad: 'monedas', accion: 'puja', max: monedas[j.id], limite: segundos,
    };
  };
  ctx.vistaTodos(vistaPuja);
  const conMonedas = jugadores.filter((p) => monedas[p.id] > 0).map((p) => p.id);
  const parar = barraTele(el.querySelector('#tiempo'), segundos);
  await recoger(ctx, {
    segundos,
    quienes: conMonedas,
    alRecibir: (id, accion, d, instante) => {
      const v = Math.round(Number(d.n));
      if (accion !== 'puja' || !Number.isFinite(v) || v < 0) return false;
      if (v > monedas[id]) {
        ctx.vista(id, { ...vistaPuja({ id }), texto: `¡Solo tienes ${monedas[id]} monedas!`, limite: undefined, intento: Date.now() });
        return false;
      }
      pujas[id] = { cantidad: v, instante };
      ctx.sonido.pulsa();
      const a = atril(ctx, id);
      a.classList.add('pulsado');
      a.querySelector('[data-info]').textContent = '✓ Pujado';
      ctx.vista(id, { tipo: 'mensaje', titulo: 'Puja enviada', grande: '🔨', texto: 'Espera a los demás…' });
      return true;
    },
  });
  parar();
  jugadores.forEach((p) => {
    const a = atril(ctx, p.id);
    a.classList.remove('pulsado');
    a.querySelector('[data-info]').textContent = '';
  });
  ctx.vistaTodos((j) => (j.id in monedas ? { tipo: 'mensaje', titulo: '¡Mira la tele!', grande: '👀', texto: '¿Quién se lo lleva?' } : j.vista));

  // 2) Se descubren las pujas de menor a mayor
  el.querySelector('#fase').textContent = '';
  const lista = Object.entries(pujas).filter(([, p]) => p.cantidad > 0)
    .sort(([, a], [, b]) => a.cantidad - b.cantidad || b.instante - a.instante);
  const zona = el.querySelector('#pujas');
  const maxPuja = lista.length ? lista[lista.length - 1][1].cantidad : 0;
  for (const [id, p] of lista) {
    const j = jugadores.find((x) => x.id === id);
    zona.insertAdjacentHTML('afterbegin', `
      <div class="sb-puja" id="puja-${id}">
        <span class="mini">${ctx.avatarSVG(j.avatar)}</span>
        <span class="sb-quien">${esc(j.nombre)}</span>
        <span class="sb-barra"><i style="width:${(p.cantidad / Math.max(maxPuja, 1)) * 100}%"></i></span>
        <span class="lcd sb-cant">${p.cantidad}</span>
      </div>`);
    ctx.sonido.tic();
    await ctx.espera(Math.max(300, 1500 / lista.length));
  }

  let ganador = null;
  if (!lista.length) {
    zona.innerHTML = '<div class="sb-nadie">Nadie ha pujado… ¡el lote se queda sin dueño! 🦗</div>';
    ctx.sonido.oculta();
  } else {
    ganador = lista[lista.length - 1][0];
    const empate = lista.filter(([, p]) => p.cantidad === maxPuja).length > 1;
    const caja = el.querySelector(`#puja-${CSS.escape(ganador)}`);
    await ctx.espera(400);
    caja.classList.add('gana');
    caja.insertAdjacentHTML('beforeend', `<span class="sb-sello">¡ADJUDICADO!${empate ? '<small>empate: pujó antes</small>' : ''}</span>`);
    ctx.sonido.fanfarria();
    monedas[ganador] -= maxPuja;
  }

  // El cofre se abre al final
  if (lote.oculto) {
    await ctx.espera(900);
    const v = el.querySelector('#valor');
    v.textContent = lote.valor >= 10 ? `¡+${lote.valor} pts! 🤑` : lote.valor ? `+${lote.valor} pts…` : '¡Vacío! 💨';
    v.classList.add('latido', lote.valor >= 10 ? 'bueno' : 'malo');
    if (lote.valor >= 10) ctx.sonido.fanfarria(); else ctx.sonido.oculta();
  }
  if (ganador) puntos[ganador] += lote.valor;
  await ctx.espera(500);
  jugadores.forEach((p) => pintarAtril(ctx, p.id, monedas, puntos));
  if (ganador) {
    const a = atril(ctx, ganador);
    a.classList.add('revelado');
    a.insertAdjacentHTML('afterbegin', `<div class="medalla m1">🔨<small>+${lote.valor}</small></div>`);
  }

  ctx.vistaTodos((j) => {
    if (!(j.id in monedas)) return j.vista;
    const p = pujas[j.id];
    const quedan = `Te quedan ${monedas[j.id]} monedas · llevas ${puntos[j.id]} pts.`;
    if (ganador === j.id) return { tipo: 'resultado', titulo: `¡Es tuyo por ${maxPuja}!`, grande: `${lote.emoji} +${lote.valor}`, texto: quedan };
    if (!p || !p.cantidad) return { tipo: 'resultado', titulo: 'No pujaste', grande: '🙅', texto: quedan };
    return { tipo: 'resultado', titulo: `Se lo lleva ${ganador ? jugadores.find((x) => x.id === ganador).nombre : 'nadie'}`, grande: '😩', texto: `Pujaste ${p.cantidad} (no pagas nada). ${quedan}` };
  });
}
