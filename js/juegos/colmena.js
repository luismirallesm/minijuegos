// Minijuego: MENTE COLMENA
// Sale una categoría («una fruta», «algo que llevas a la playa»…). Cada uno escribe
// UNA palabra intentando pensar como los demás. Ganas tantos puntos como personas
// hayan escrito lo mismo que tú (tú incluido). Si nadie coincide contigo, 0.

import { esc } from '../util.js?v=20261225zc';
import { barraTele, recoger, barajar, normalizar, distancia } from './comun.js?v=20261225zc';

const AJUSTES = {
  rondas: 3, // las que salen marcadas; el líder puede elegir otras
  escribirSegundos: 20,
};

const CATEGORIAS = [
  'Una fruta', 'Un animal de granja', 'Un color', 'Algo que llevas a la playa', 'Un superhéroe',
  'Una marca de coche', 'Un país de Europa', 'Algo que hay en una cocina', 'Un deporte con pelota',
  'Una comida típica española', 'Un instrumento musical', 'Algo que da miedo', 'Un nombre de perro',
  'Algo rojo', 'Una bebida', 'Un planeta', 'Una profesión', 'Una película de Disney',
  'Un ingrediente de pizza', 'Un animal que vive en el mar', 'Algo que hay en un baño',
  'Una ciudad española', 'Un mueble', 'Una parte del cuerpo', 'Algo frío', 'Un dulce',
  'Una prenda de ropa', 'Una verdura', 'Un insecto', 'Un juego de mesa', 'Algo que llevas en el bolsillo',
  'Un medio de transporte', 'Algo de Navidad', 'Algo que huele mal', 'Una red social', 'Una herramienta',
  'Una flor', 'Un sabor de helado', 'Un animal de la selva', 'Algo amarillo', 'Un deporte de invierno',
  'Algo que hay en un colegio', 'Una tapa de bar', 'Algo que se rompe fácilmente', 'Un país de América',
  'Una cosa que se enchufa', 'Algo que hay en el cielo', 'Una palabrota suave', 'Un postre',
  'Algo que haces al despertarte', 'Un personaje de cuento', 'Un idioma', 'Una fiesta de España',
];

const usadas = new Set();

const ARTICULOS = /^(el|la|los|las|un|una|unos|unas|mi|tu) /;

/** Clave para comparar: sin tildes, sin artículo, en singular. */
function clave(texto) {
  let t = normalizar(texto).replace(ARTICULOS, '');
  t = t.split(' ').map((p) => (p.length > 4 && p.endsWith('es') && !p.endsWith('ies') ? p.slice(0, -2) : p.length > 3 && p.endsWith('s') ? p.slice(0, -1) : p)).join(' ');
  return t;
}

/** ¿Son la misma respuesta? Perdona una falta en palabras largas. */
function iguales(a, b) {
  if (a === b) return true;
  return Math.min(a.length, b.length) >= 5 && distancia(a, b) <= 1;
}

export default {
  id: 'colmena',
  nombre: 'Mente colmena',
  icono: '🐝',
  rondas: AJUSTES.rondas,
  instrucciones: `Sale una categoría, por ejemplo <b>«una fruta»</b>. Escribe en tu móvil <b>una sola palabra</b>…
    <br>¡pero no la más original! Intenta <b>pensar como los demás</b>.
    <br>Te llevas <b>1 punto por cada persona</b> de tu grupo (tú incluido). Si nadie coincide contigo, 0.`,
  instruccionesMovil: 'No seas original: escribe lo que creas que van a poner los demás.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    for (let ronda = 1; ronda <= ctx.rondas; ronda++) {
      const puntos = await jugarRonda(ctx, ronda, elegirCategoria(), totales);
      Object.entries(puntos).forEach(([id, p]) => { totales[id] += p; });
      pintarTotales(ctx, totales);
      await ctx.esperarLider(ronda === ctx.rondas ? 'Ver resultados' : 'Siguiente categoría');
    }
    return totales;
  },
};

function elegirCategoria() {
  let libres = CATEGORIAS.filter((c) => !usadas.has(c));
  if (!libres.length) { usadas.clear(); libres = CATEGORIAS; }
  const c = libres[Math.floor(Math.random() * libres.length)];
  usadas.add(c);
  return c;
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

async function jugarRonda(ctx, ronda, categoria, totales) {
  const { el, jugadores } = ctx;
  const puntos = Object.fromEntries(jugadores.map((p) => [p.id, 0]));

  el.innerHTML = `
    <div class="colmena">
      <div class="reloj-cabecera"><span class="ronda">Ronda ${ronda}/${ctx.rondas}</span><span class="objetivo-peq" id="fase">Escribe una palabra</span></div>
      <div class="tarjeta colmena-categoria"><span>🐝</span> ${esc(categoria)}</div>
      <div id="tiempo" class="tiempo-tele"></div>
      <div class="colmena-zona" id="zona"><p class="zona-pista">Piensa como la colmena… ¿qué pondrán los demás?</p></div>
      ${fichasHTML(ctx)}
    </div>`;
  pintarTotales(ctx, totales);
  ctx.sonido.revela();

  // 1) Cada uno escribe
  const respuestas = {}; // id -> texto
  ctx.vistaTodos({
    tipo: 'texto', id: `colmena-${ronda}`, titulo: categoria, texto: 'Escribe lo que creas que pondrán los demás',
    placeholder: 'Una palabra', max: 20, accion: 'palabra', boton: 'Enviar', limite: AJUSTES.escribirSegundos,
  });
  const parar = barraTele(el.querySelector('#tiempo'), AJUSTES.escribirSegundos);
  await recoger(ctx, {
    segundos: AJUSTES.escribirSegundos,
    alRecibir: (id, accion, d) => {
      const texto = String(d.texto || '').trim().replace(/\s+/g, ' ').slice(0, 20);
      if (accion !== 'palabra' || !clave(texto)) return false;
      respuestas[id] = texto;
      ctx.sonido.pulsa();
      ficha(ctx, id).classList.add('hecho');
      ctx.vista(id, { tipo: 'mensaje', titulo: 'Enviado', grande: '🐝', texto: 'Espera a los demás…' });
      return true;
    },
  });
  parar();
  jugadores.forEach((p) => ficha(ctx, p.id).classList.remove('hecho'));
  ctx.vistaTodos((j) => (j.id in respuestas ? { tipo: 'mensaje', titulo: '¡Mira la tele!', grande: '👀', texto: '¿Habrá coincidido alguien contigo?' } : { tipo: 'mensaje', titulo: '¡Tiempo!', texto: 'No has escrito nada esta vez.' }));

  // 2) Agrupar respuestas iguales
  const grupos = []; // { texto, clave, ids }
  for (const [id, texto] of Object.entries(respuestas)) {
    const k = clave(texto);
    const g = grupos.find((x) => iguales(x.clave, k));
    if (g) g.ids.push(id); else grupos.push({ texto, clave: k, ids: [id] });
  }
  grupos.forEach((g) => { if (g.ids.length >= 2) g.ids.forEach((id) => { puntos[id] = g.ids.length; }); });

  // 3) Revelación: primero los solitarios, luego los grupos de menor a mayor
  el.querySelector('#fase').textContent = 'Resultados';
  const zona = el.querySelector('#zona');
  const solos = barajar(grupos.filter((g) => g.ids.length === 1));
  const juntos = barajar(grupos.filter((g) => g.ids.length > 1)).sort((a, b) => a.ids.length - b.ids.length);
  const mayor = juntos.length ? juntos[juntos.length - 1].ids.length : 0;
  zona.innerHTML = `<div class="colmena-grupos" id="grupos"></div><div class="colmena-solos" id="solos"></div>`;
  if (!grupos.length) zona.innerHTML = '<p class="zona-pista">Nadie ha escrito nada… 🦗</p>';
  const avatar = (id) => `<span class="mini">${ctx.avatarSVG(jugadores.find((p) => p.id === id).avatar)}</span>`;
  await ctx.espera(400);

  if (solos.length) {
    const caja = el.querySelector('#solos');
    caja.innerHTML = '<div class="solos-titulo">Sin coincidencias</div>';
    for (const g of solos) {
      caja.insertAdjacentHTML('beforeend', `<div class="solo">${avatar(g.ids[0])}<span>${esc(g.texto)}</span></div>`);
      ctx.sonido.oculta();
      await ctx.espera(Math.max(150, 900 / solos.length));
    }
    await ctx.espera(500);
  }
  const zonaGrupos = el.querySelector('#grupos');
  for (const g of juntos) {
    const top = g.ids.length === mayor;
    zonaGrupos.insertAdjacentHTML('beforeend', `
      <div class="panal ${top ? 'top' : ''}">
        <div class="panal-txt">${esc(g.texto)}</div>
        <div class="panal-quien">${g.ids.map(avatar).join('')}</div>
        <div class="panal-pts">+${g.ids.length} cada uno</div>
        ${top ? '<div class="panal-corona">¡La colmena!</div>' : ''}
      </div>`);
    if (top) ctx.sonido.fanfarria(); else ctx.sonido.revela();
    await ctx.espera(top ? 1200 : 900);
  }
  if (!juntos.length && grupos.length) {
    zonaGrupos.innerHTML = '<p class="zona-pista">¡Nadie ha coincidido! Cada uno va por libre 🙃</p>';
    ctx.sonido.oculta();
  }

  jugadores.forEach((p) => {
    if (puntos[p.id]) ficha(ctx, p.id).insertAdjacentHTML('afterbegin', `<div class="fe-suma">+${puntos[p.id]}</div>`);
  });

  ctx.vistaTodos((j) => {
    if (!(j.id in puntos)) return j.vista;
    if (!(j.id in respuestas)) return { tipo: 'resultado', titulo: 'Sin respuesta', grande: '0 pts', texto: 'La próxima, ¡más rápido!' };
    const g = grupos.find((x) => x.ids.includes(j.id));
    const otros = g.ids.length - 1;
    return {
      tipo: 'resultado', titulo: `«${respuestas[j.id]}»`, grande: `+${puntos[j.id]}`,
      texto: otros ? `Coincidiste con ${otros === 1 ? '1 persona' : `${otros} personas`}.` : 'Nadie pensó lo mismo que tú.',
    };
  });
  return puntos;
}
