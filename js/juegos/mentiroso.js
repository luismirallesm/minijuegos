// Minijuego: MENTIROSO
// Sale una frase curiosa con un hueco. Cada jugador se inventa una respuesta falsa
// pero creíble. Luego se mezclan todas con la verdadera y cada uno intenta encontrar
// la verdad. Puntos por acertar y por cada jugador que cae en tu mentira.

import { esc, ritmo } from '../util.js?v=20261225zd';
import { barraTele, recoger, barajar, normalizar, distancia } from './comun.js?v=20261225zd';
import { PREGUNTAS } from './mentiroso-preguntas.js?v=20261225zd';

const AJUSTES = {
  rondas: 3, // las que salen marcadas; el líder puede elegir otras
  escribirSegundos: 60,
  votarSegundos: 30,
  votarExtra: 1.5, // segundos más por cada respuesta a partir de la décima (hay más que leer)
  puntosVerdad: 3, // por encontrar la verdad
  puntosEngaño: 2, // por cada jugador que elige tu mentira
  mentiraDeLaCasa: 5, // con hasta este nº de jugadores se añade una mentira más (0 = nunca)
};

const usadas = new Set(); // para no repetir preguntas en la misma sesión

export default {
  id: 'mentiroso',
  nombre: 'Mentiroso',
  icono: '🤥',
  rondas: AJUSTES.rondas,
  instrucciones: `Sale una frase curiosa (¡y verdadera!) con un hueco. Escribe en tu móvil una <b>respuesta falsa</b> que parezca de verdad.
    <br>Después verás todas las respuestas mezcladas: <b>elige la verdadera</b>.
    <br><b>+${AJUSTES.puntosVerdad}</b> por encontrar la verdad y <b>+${AJUSTES.puntosEngaño}</b> por cada jugador que caiga en tu mentira.`,
  instruccionesMovil: 'Inventa respuestas falsas que parezcan verdad… y no te dejes engañar.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    for (let ronda = 1; ronda <= ctx.rondas; ronda++) {
      const puntos = await jugarRonda(ctx, ronda, elegirPregunta(), totales);
      Object.entries(puntos).forEach(([id, p]) => { totales[id] += p; });
      pintarTotales(ctx, totales);
      await ctx.esperarLider(ronda === ctx.rondas ? 'Ver resultados' : 'Siguiente pregunta');
    }
    return totales;
  },
};

function elegirPregunta() {
  let libres = PREGUNTAS.filter((q) => !usadas.has(q));
  if (!libres.length) { usadas.clear(); libres = PREGUNTAS; }
  const q = libres[Math.floor(Math.random() * libres.length)];
  usadas.add(q);
  return q;
}

const conHueco = (p, relleno) => esc(p).replace('___', relleno);

/** ¿Lo que ha escrito es (casi) la verdad? */
function esVerdad(q, texto) {
  const t = normalizar(texto).replace(/^(el|la|los|las|un|una|unos|unas) /, '');
  return [q.r, ...(q.otras || [])].some((v) => {
    const n = normalizar(v).replace(/^(el|la|los|las|un|una|unos|unas) /, '');
    return n === t || (n.length >= 5 && distancia(n, t) <= 1);
  });
}

function fichasHTML(ctx) {
  return `<div class="fichas-estado">${ctx.jugadores.map((p) => `
    <div class="ficha-estado" id="fe-${p.id}">
      <div class="fe-avatar">${ctx.avatarSVG(p.avatar)}</div>
      <div class="fe-nombre">${esc(p.nombre)}</div>
      <div class="fe-info" data-info></div>
    </div>`).join('')}</div>`;
}
const ficha = (ctx, id) => ctx.el.querySelector(`#fe-${CSS.escape(id)}`);

function pintarTotales(ctx, totales) {
  ctx.jugadores.forEach((p) => { const f = ficha(ctx, p.id); if (f) f.querySelector('[data-info]').textContent = `Total: ${totales[p.id]}`; });
}

async function jugarRonda(ctx, ronda, q, totales) {
  const { el, jugadores } = ctx;
  const nombre = (id) => esc(jugadores.find((p) => p.id === id).nombre);
  const puntos = Object.fromEntries(jugadores.map((p) => [p.id, 0]));

  el.innerHTML = `
    <div class="mentiroso">
      <div class="reloj-cabecera"><span class="ronda">Pregunta ${ronda}/${ctx.rondas}</span><span class="objetivo-peq" id="fase">Escribe una mentira</span></div>
      <div class="tarjeta pregunta-tarjeta" id="pregunta">${conHueco(q.p, '<span class="hueco">?</span>')}</div>
      <div id="tiempo" class="tiempo-tele"></div>
      <div class="zona-respuestas" id="zona"></div>
      ${fichasHTML(ctx)}
    </div>`;
  pintarTotales(ctx, totales);
  const zona = el.querySelector('#zona');
  const fase = el.querySelector('#fase');
  ctx.sonido.revela();

  // 1) Cada uno escribe su mentira
  const mentiras = {}; // id -> texto
  zona.innerHTML = '<p class="zona-pista">✍️ Escribid en el móvil una respuesta <b>falsa</b> pero creíble…</p>';
  const vistaEscribir = (aviso) => ({
    tipo: 'texto', id: `mentira-${ronda}`, titulo: 'Escribe una mentira', texto: q.p, placeholder: 'Tu respuesta falsa',
    max: 30, accion: 'mentira', boton: 'Enviar mentira', limite: AJUSTES.escribirSegundos, aviso,
  });
  ctx.vistaTodos(vistaEscribir());
  let parar = barraTele(el.querySelector('#tiempo'), AJUSTES.escribirSegundos);
  await recoger(ctx, {
    segundos: AJUSTES.escribirSegundos,
    alRecibir: (id, accion, d) => {
      const texto = String(d.texto || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      if (accion !== 'mentira' || !texto) return false;
      if (esVerdad(q, texto)) {
        ctx.vista(id, { ...vistaEscribir('¡Eso es la verdad! 🤫 Escribe una mentira.'), limpiar: Date.now() });
        return false;
      }
      mentiras[id] = texto;
      ctx.sonido.pulsa();
      const f = ficha(ctx, id);
      f.classList.add('hecho');
      ctx.vista(id, { tipo: 'mensaje', titulo: 'Mentira enviada', grande: '🤥', texto: 'Espera a los demás…' });
      return true;
    },
  });
  parar();
  jugadores.forEach((p) => ficha(ctx, p.id).classList.remove('hecho'));

  // Opciones: mentiras iguales se juntan en una sola
  const opciones = []; // { id, texto, autores: [], verdad }
  for (const [id, texto] of Object.entries(mentiras)) {
    const igual = opciones.find((o) => normalizar(o.texto) === normalizar(texto));
    if (igual) igual.autores.push(id);
    else opciones.push({ texto, autores: [id] });
  }
  if (jugadores.length <= AJUSTES.mentiraDeLaCasa && q.f && !opciones.some((o) => normalizar(o.texto) === normalizar(q.f))) {
    opciones.push({ texto: q.f, autores: [], casa: true });
  }
  opciones.push({ texto: q.r, autores: [], verdad: true });
  const mezcla = barajar(opciones).map((o, i) => ({ ...o, id: `o${i}`, letra: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i], votos: [] }));

  // 2) Votación
  const votarSegundos = AJUSTES.votarSegundos + AJUSTES.votarExtra * Math.max(0, mezcla.length - 10);
  fase.textContent = '¿Cuál es la verdad?';
  zona.innerHTML = `<div class="opciones-tele ${mezcla.length > 6 ? 'muchas' : ''}">${mezcla.map((o, i) => `
    <div class="opcion-tele c${i % 8}" id="op-${o.id}">
      <span class="letra">${o.letra}</span><span class="txt">${esc(o.texto)}</span>
      <div class="votantes"></div><div class="sello"></div>
    </div>`).join('')}</div>`;
  ctx.sonido.fanfarria();
  const votos = {};
  ctx.vistaTodos((j) => {
    const mias = mezcla.filter((o) => !o.autores.includes(j.id));
    return { tipo: 'opciones', titulo: '¿Cuál es la verdad?', texto: q.p, accion: 'voto', limite: votarSegundos, opciones: mias.map((o) => ({ id: o.id, c: mezcla.indexOf(o), texto: `${o.letra}. ${o.texto}` })) };
  });
  parar = barraTele(el.querySelector('#tiempo'), votarSegundos);
  await recoger(ctx, {
    segundos: votarSegundos,
    alRecibir: (id, accion, d) => {
      const o = mezcla.find((x) => x.id === d.id);
      if (accion !== 'voto' || !o || o.autores.includes(id)) return false;
      votos[id] = o;
      o.votos.push(id);
      ctx.sonido.pulsa();
      ficha(ctx, id).classList.add('hecho');
      ctx.vista(id, { tipo: 'mensaje', titulo: 'Voto enviado', grande: '🗳️', texto: 'Espera a los demás…' });
      return true;
    },
  });
  parar();
  jugadores.forEach((p) => ficha(ctx, p.id).classList.remove('hecho'));
  ctx.vistaTodos({ tipo: 'mensaje', titulo: '¡Mira la tele!', grande: '👀', texto: 'Vamos a ver quién mentía…' });

  // 3) Revelación: primero las mentiras votadas, al final la verdad
  fase.textContent = 'Resultados';
  await ctx.espera(1200);
  const mentirasVotadas = mezcla.filter((o) => !o.verdad && o.votos.length);
  const sinVotos = mezcla.filter((o) => !o.verdad && !o.votos.length);
  sinVotos.forEach((o) => el.querySelector(`#op-${o.id}`).classList.add('apagada'));

  // Con muchas mentiras votadas se destapan más deprisa (unos 22 s como mucho)
  const pausa = (ms) => ctx.espera(ritmo(ms, mentirasVotadas.length, ms * 6));
  for (const o of mentirasVotadas) {
    const caja = el.querySelector(`#op-${o.id}`);
    caja.classList.add('foco');
    await pausa(700);
    caja.querySelector('.votantes').innerHTML = o.votos.map((id) => `<span class="mini">${ctx.avatarSVG(jugadores.find((p) => p.id === id).avatar)}</span>`).join('');
    ctx.sonido.revela();
    await pausa(1200);
    const gana = AJUSTES.puntosEngaño * o.votos.length;
    caja.querySelector('.sello').innerHTML = o.casa
      ? '<b>MENTIRA</b><small>de la casa 😈</small>'
      : `<b>MENTIRA</b><small>de ${o.autores.map(nombre).join(' y ')} +${gana}</small>`;
    caja.classList.add('mentira');
    o.autores.forEach((id) => { puntos[id] += gana; });
    ctx.sonido.oculta();
    await pausa(1800);
    caja.classList.remove('foco');
    caja.classList.add('apagada');
  }

  const verdad = mezcla.find((o) => o.verdad);
  const caja = el.querySelector(`#op-${verdad.id}`);
  caja.classList.add('foco');
  await ctx.espera(800);
  caja.querySelector('.votantes').innerHTML = verdad.votos.map((id) => `<span class="mini">${ctx.avatarSVG(jugadores.find((p) => p.id === id).avatar)}</span>`).join('');
  await ctx.espera(800);
  caja.classList.add('verdad');
  caja.querySelector('.sello').innerHTML = `<b>¡VERDAD!</b><small>${verdad.votos.length ? `+${AJUSTES.puntosVerdad} cada uno` : 'nadie la encontró'}</small>`;
  verdad.votos.forEach((id) => { puntos[id] += AJUSTES.puntosVerdad; });
  el.querySelector('#pregunta').innerHTML = conHueco(q.p, `<span class="hueco lleno">${esc(q.r)}</span>`);
  ctx.sonido.fanfarria();

  // Lo que gana cada uno en esta ronda
  jugadores.forEach((p) => {
    const f = ficha(ctx, p.id);
    if (puntos[p.id]) f.insertAdjacentHTML('afterbegin', `<div class="fe-suma">+${puntos[p.id]}</div>`);
  });

  ctx.vistaTodos((j) => {
    if (!(j.id in puntos)) return j.vista;
    const v = votos[j.id];
    const engañados = mezcla.filter((o) => o.autores.includes(j.id)).reduce((n, o) => n + o.votos.length, 0);
    const partes = [];
    partes.push(!v ? 'No votaste.' : v.verdad ? '¡Encontraste la verdad!' : `Te engañó ${v.casa ? 'la casa' : v.autores.map((id) => jugadores.find((p) => p.id === id).nombre).join(' y ')}.`);
    if (j.id in mentiras) partes.push(engañados ? `Tu mentira engañó a ${engañados}.` : 'Tu mentira no engañó a nadie.');
    return { tipo: 'resultado', titulo: `Era: ${q.r}`, grande: `+${puntos[j.id]}`, texto: partes.join(' ') };
  });
  return puntos;
}
