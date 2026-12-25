// Minijuego: PARA EL RELOJ
// Sale un tiempo objetivo. El cronómetro arranca a la vista y se esconde entre el
// segundo 2 y el 3. Cada jugador pulsa en su móvil cuando cree que ha llegado al
// objetivo. Gana quien más se acerque (por arriba o por abajo).

import { esc, segundos, azar, puntosPorPosicion, ordinal, ritmo } from '../util.js?v=20261225za';

const AJUSTES = {
  rondas: 3, // las que salen marcadas; el líder puede elegir otras
  objetivoMin: 8, // segundos
  objetivoMax: 15,
  ocultarMin: 2.0, // el reloj se esconde en un momento al azar entre estos dos
  ocultarMax: 3.0,
  margen: 10, // si nadie pulsa, la ronda acaba en objetivo + margen
};

export default {
  id: 'reloj',
  nombre: 'Para el reloj',
  icono: '⏱️',
  rondas: AJUSTES.rondas,
  instrucciones: `Aparece un <b>tiempo objetivo</b>. El cronómetro arranca y, a los 2 o 3 segundos, <b>se esconde</b>.
    Cuenta mentalmente y pulsa <b>¡PARA!</b> en tu móvil cuando creas que ha llegado al objetivo.
    <br>Gana quien más se acerque, por arriba o por abajo. Si no pulsas, no puntúas.`,
  instruccionesMovil: 'Cuando arranque el reloj, cuenta mentalmente y pulsa ¡PARA! al llegar al tiempo objetivo.',

  async jugar(ctx) {
    const totales = Object.fromEntries(ctx.jugadores.map((p) => [p.id, 0]));
    let anterior = null;

    for (let ronda = 1; ronda <= ctx.rondas; ronda++) {
      let objetivo;
      do { objetivo = azar(AJUSTES.objetivoMin, AJUSTES.objetivoMax); } while (objetivo === anterior);
      anterior = objetivo;
      const res = await jugarRonda(ctx, ronda, objetivo, totales);
      res.forEach((r) => { totales[r.id] += r.puntos; });
      pintarTotales(ctx, totales);

      const ultima = ronda === ctx.rondas;
      await ctx.esperarLider(ultima ? 'Ver resultados' : 'Siguiente ronda');
    }
    return totales;
  },
};

async function jugarRonda(ctx, ronda, objetivo, totales) {
  const { el, jugadores } = ctx;
  const tiempos = {}; // id -> segundos

  el.innerHTML = `
    <div class="reloj">
      <div class="reloj-cabecera">
        <span class="ronda">Ronda ${ronda}/${ctx.rondas}</span>
        <span class="objetivo-peq">Objetivo: <b>${segundos(objetivo)}</b> s</span>
      </div>
      <div class="reloj-escenario">
        <div class="rayos"></div>
        <div class="reloj-mensaje">Para el reloj en</div>
        <div class="lcd lcd-grande" id="grande">${segundos(objetivo)}</div>
      </div>
      <div class="atriles ${jugadores.length > 5 ? 'muchos' : ''}">${jugadores.map((p) => `
        <div class="atril" id="atril-${p.id}">
          <div class="atril-avatar">${ctx.avatarSVG(p.avatar)}</div>
          <div class="atril-nombre">${esc(p.nombre)}</div>
          <div class="atril-caja">
            <div class="lcd lcd-peq" data-t>--,--</div>
            <div class="atril-info" data-info>${totales[p.id]} pts</div>
          </div>
        </div>`).join('')}
      </div>
    </div>`;

  const grande = el.querySelector('#grande');
  const mensaje = el.querySelector('.reloj-mensaje');
  const atril = (id) => el.querySelector(`#atril-${CSS.escape(id)}`);

  ctx.vistaTodos({ tipo: 'mensaje', titulo: `Ronda ${ronda}`, grande: `${objetivo} s`, texto: 'Objetivo de esta ronda. ¡Prepárate!' });
  ctx.sonido.revela();
  await ctx.espera(3000);

  // Cuenta atrás
  for (const n of ['3', '2', '1']) {
    mensaje.textContent = 'Preparados…';
    grande.textContent = n;
    grande.classList.add('latido');
    ctx.sonido.cuenta();
    await ctx.espera(800);
    grande.classList.remove('latido');
  }

  // ¡Ya!
  const ocultarEn = AJUSTES.ocultarMin + Math.random() * (AJUSTES.ocultarMax - AJUSTES.ocultarMin);
  const limite = objetivo + AJUSTES.margen;
  const t0 = performance.now();
  ctx.sonido.ya();
  mensaje.textContent = `¡Para el reloj en ${objetivo} segundos!`;
  ctx.vistaTodos({ tipo: 'boton', texto: '¡PARA!', accion: 'parar', pie: `Objetivo: ${objetivo} s` });

  let terminar;
  const fin = new Promise((r) => { terminar = r; });
  let oculto = false;

  ctx.alAccion = (id, accion, datos, recibido) => {
    if (accion !== 'parar' || id in tiempos || !(id in totales)) return;
    // Restamos lo que tarda el mensaje en llegar desde el móvil
    const t = Math.max(0, (recibido - ctx.latencia(id) - t0) / 1000);
    tiempos[id] = t;
    ctx.sonido.pulsa();
    const a = atril(id);
    a.classList.add('pulsado');
    a.querySelector('[data-t]').textContent = '¡LISTO!';
    ctx.vista(id, { tipo: 'mensaje', titulo: '¡Parado!', texto: 'Espera a que terminen los demás…' });
    const faltan = jugadores.filter((p) => !(p.id in tiempos) && ctx.conectado(p.id));
    if (!faltan.length) terminar();
  };

  const animar = () => {
    const t = (performance.now() - t0) / 1000;
    if (t >= limite) return terminar();
    if (!oculto && t >= ocultarEn) {
      oculto = true;
      grande.classList.add('oculto');
      grande.textContent = '??,?';
      ctx.sonido.oculta();
    }
    if (!oculto) grande.textContent = segundos(t);
    marco = requestAnimationFrame(animar);
  };
  let marco = requestAnimationFrame(animar);
  // Por si la pestaña está en segundo plano y no hay animación:
  const seguro = setTimeout(() => terminar(), limite * 1000 + 200);

  await fin;
  cancelAnimationFrame(marco);
  clearTimeout(seguro);
  ctx.alAccion = null;

  // Quien no pulsó a tiempo
  ctx.vistaTodos((j) => (j.id in tiempos ? j.vista : { tipo: 'mensaje', titulo: '¡Tiempo!', texto: 'No has pulsado a tiempo.' }));

  // Revelación
  mensaje.textContent = '¡Tiempo! El objetivo era…';
  grande.classList.remove('oculto');
  grande.textContent = segundos(objetivo);
  grande.classList.add('latido');
  ctx.sonido.fanfarria();
  await ctx.espera(1500);

  const res = puntosPorPosicion(
    jugadores.map((p) => ({ id: p.id, valor: p.id in tiempos ? Math.abs(tiempos[p.id] - objetivo) : null })),
    true,
    jugadores.length,
  );

  // Se van destapando los tiempos, del peor al mejor
  const orden = [...res].reverse();
  for (const r of orden) {
    const a = atril(r.id);
    const lcd = a.querySelector('[data-t]');
    const info = a.querySelector('[data-info]');
    if (r.valor == null) {
      lcd.textContent = '--,--';
      info.textContent = 'Sin pulsar';
      a.classList.add('sin-pulsar');
    } else {
      const t = tiempos[r.id];
      const dif = t - objetivo;
      lcd.textContent = segundos(t, 2);
      info.innerHTML = `${dif >= 0 ? '+' : '−'}${segundos(Math.abs(dif), 2).replace(/^0(?=\d)/, '')} s`;
      a.dataset.puesto = r.puesto;
      a.insertAdjacentHTML('afterbegin', `<div class="medalla m${Math.min(r.puesto, 4)}">${ordinal(r.puesto)}<small>+${r.puntos}</small></div>`);
    }
    a.classList.add('revelado');
    ctx.sonido.revela();
    await ctx.espera(ritmo(r.valor == null ? 250 : 700, orden.length, 6000));
  }
  mensaje.textContent = `Objetivo: ${objetivo} segundos`;

  ctx.vistaTodos((j) => {
    const r = res.find((x) => x.id === j.id);
    if (!r) return j.vista;
    if (r.valor == null) return { tipo: 'resultado', titulo: 'Sin pulsar', grande: '0 pts', texto: `El objetivo era ${objetivo} s` };
    const dif = tiempos[j.id] - objetivo;
    const como = Math.abs(dif) < 0.005 ? '¡Clavado!' : dif < 0 ? `Te quedaste corto por ${segundos(-dif, 2).replace(/^0(?=\d)/, '')} s` : `Te pasaste por ${segundos(dif, 2).replace(/^0(?=\d)/, '')} s`;
    return { tipo: 'resultado', titulo: `${ordinal(r.puesto)} puesto · +${r.puntos} pts`, grande: `${segundos(tiempos[j.id], 2)} s`, texto: como };
  });

  return res;
}

function pintarTotales(ctx, totales) {
  // Deja una pista del acumulado bajo cada atril
  ctx.jugadores.forEach((p) => {
    const a = ctx.el.querySelector(`#atril-${CSS.escape(p.id)}`);
    if (a) a.dataset.total = `Total: ${totales[p.id]} pts`;
  });
}
