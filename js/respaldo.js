// Conexión de respaldo: si el móvil no consigue hablar directamente con la tele, los mensajes
// pasan por un servidor público de MQTT (gratis y sin cuenta).
//
// Cualquiera puede leer lo que pasa por ese servidor, así que todo va cifrado (AES-GCM) con una
// clave al azar que solo viaja en el QR, detrás de la almohadilla (#k=…): esa parte de la
// dirección no se envía a ninguna web. Quien escribe el código a mano no tiene la clave y solo
// puede usar la conexión directa.
//
// El cliente MQTT es lo mínimo que hace falta (versión 3.1.1, QoS 0, un solo canal).

const SERVIDORES = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://mqtt.eclipseprojects.io/mqtt', // puerto 443: pasa por redes que bloquean los otros
];
const LATIDO = 4000; // cada cuánto dice el móvil que sigue ahí
const SILENCIO = 15000; // sin noticias durante este tiempo = conexión perdida
const ESPERA_SERVIDOR = 4000; // lo que esperamos a cada servidor antes de probar el siguiente

export const hayRespaldo = !!(window.WebSocket && window.crypto && crypto.subtle && window.TextEncoder);

const texto = new TextEncoder();
const lector = new TextDecoder();
const hex = (b) => Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
const azar = (n) => crypto.getRandomValues(new Uint8Array(n));

export const claveValida = (c) => /^[0-9a-f]{32}$/.test(c || '');
export const nuevaClave = () => hex(azar(16));

// ---------------------------------------------------------------------------
// Cifrado
// ---------------------------------------------------------------------------

async function prepararCifrado(clave) {
  const bytes = new Uint8Array(clave.match(/../g).map((x) => parseInt(x, 16)));
  const llave = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const huella = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return {
    canal: `mjfiesta/${hex(huella.slice(0, 16))}`,
    async cifrar(obj) {
      const iv = azar(12);
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, texto.encode(JSON.stringify(obj))));
      const todo = new Uint8Array(12 + c.length);
      todo.set(iv);
      todo.set(c, 12);
      return todo;
    },
    async descifrar(b) {
      const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, llave, b.slice(12));
      return JSON.parse(lector.decode(claro));
    },
  };
}

// ---------------------------------------------------------------------------
// MQTT mínimo
// ---------------------------------------------------------------------------

function paquete(cabecera, ...partes) {
  let n = partes.reduce((s, p) => s + p.length, 0);
  const total = [cabecera];
  do { let b = n % 128; n = Math.floor(n / 128); if (n) b += 128; total.push(b); } while (n);
  const inicio = total.length;
  const r = new Uint8Array(inicio + partes.reduce((s, p) => s + p.length, 0));
  r.set(total);
  let i = inicio;
  partes.forEach((p) => { r.set(p, i); i += p.length; });
  return r;
}
function cadena(s) {
  const b = texto.encode(s);
  const r = new Uint8Array(b.length + 2);
  r.set([b.length >> 8, b.length & 255]);
  r.set(b, 2);
  return r;
}

/**
 * Se conecta a un servidor y escucha `canal`. h = { listo(), mensaje(bytes), fin() }.
 * fin() se llama una sola vez, también si no llega a conectar.
 */
function mqtt(url, canal, h) {
  let ws;
  let acabado = false;
  let listo = false;
  let pulso = null;
  let resto = new Uint8Array(0);
  const fin = () => {
    if (acabado) return;
    acabado = true;
    clearTimeout(limite);
    clearInterval(pulso);
    try { if (ws) ws.close(); } catch (e) { /* ya estaba cerrado */ }
    h.fin();
  };
  const limite = setTimeout(() => { if (!listo) fin(); }, ESPERA_SERVIDOR);
  const mandar = (b) => { if (!acabado && ws.readyState === 1) ws.send(b); };

  const recibir = (tipo, b) => {
    if (tipo >> 4 === 2) { // CONNACK
      if (b[1] !== 0) return fin();
      mandar(paquete(0x82, [0, 1], cadena(canal), [0])); // SUBSCRIBE
    } else if (tipo >> 4 === 9) { // SUBACK
      if (b[2] === 0x80) return fin();
      listo = true;
      clearTimeout(limite);
      pulso = setInterval(() => mandar(paquete(0xc0)), 20000); // PINGREQ
      h.listo();
    } else if (tipo >> 4 === 3) { // PUBLISH
      const n = (b[0] << 8) + b[1];
      h.mensaje(b.slice(2 + n + (tipo & 6 ? 2 : 0)));
    }
  };

  try { ws = new WebSocket(url, 'mqtt'); } catch (e) { setTimeout(fin, 0); }
  if (ws) {
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => mandar(paquete(0x10, cadena('MQTT'), [4, 2, 0, 60], cadena('mj' + hex(azar(10))))); // CONNECT
    ws.onclose = fin;
    ws.onerror = fin;
    ws.onmessage = ({ data }) => {
      const nuevo = new Uint8Array(data);
      const b = new Uint8Array(resto.length + nuevo.length);
      b.set(resto);
      b.set(nuevo, resto.length);
      let i = 0;
      while (i + 2 <= b.length) {
        let largo = 0;
        let peso = 1;
        let j = i + 1;
        let completo = false;
        while (j < b.length) {
          largo += (b[j] & 127) * peso;
          peso *= 128;
          if (!(b[j++] & 128)) { completo = true; break; }
        }
        if (!completo || j + largo > b.length) break;
        recibir(b[i], b.slice(j, j + largo));
        i = j + largo;
      }
      resto = b.slice(i);
    };
  }
  return {
    publicar: (destino, bytes) => mandar(paquete(0x30, cadena(destino), bytes)),
    cerrar: () => { mandar(paquete(0xe0)); fin(); },
  };
}

/** Cifrar y descifrar son asíncronos: esta cola mantiene el orden de los mensajes. */
function cola() {
  let ultima = Promise.resolve();
  return (tarea) => { ultima = ultima.then(tarea).catch(() => { /* mensaje ajeno o estropeado: se ignora */ }); };
}

// ---------------------------------------------------------------------------
// Tele
// ---------------------------------------------------------------------------

/** Atiende a los móviles que lleguen por el respaldo. Usa los mismos avisos que crearAnfitrion. */
export async function anfitrionRespaldo(clave, h) {
  const cifrado = await prepararCifrado(clave);
  SERVIDORES.forEach((url, s) => {
    const conns = new Map();
    let intentos = 0;
    let salidaActual = () => {};
    const cerrar = (c) => { if (conns.get(c.de) === c) { conns.delete(c.de); h.cierre(c.conn); } };
    setInterval(() => conns.forEach((c) => { if (Date.now() - c.visto > SILENCIO) cerrar(c); }), 3000);

    const abrir = () => {
      const entrada = cola();
      const salida = cola();
      const red = mqtt(url, `${cifrado.canal}/tele`, {
        listo: () => { intentos = 0; },
        mensaje: (b) => entrada(async () => {
          const m = await cifrado.descifrar(b);
          let c = conns.get(m.de);
          if (m.tipo === 'abrir' && !c) {
            c = { de: m.de, visto: Date.now() };
            // Siempre por la conexión vigente, por si el servidor se cortó y hemos vuelto a entrar.
            c.mandar = (tipo, datos) => salidaActual(m.de, tipo, datos);
            c.conn = { id: `r${s}-${m.de}`, enviar: (datos) => c.mandar('datos', datos) };
            conns.set(m.de, c);
            c.mandar('abierto');
            h.conexion(c.conn);
          }
          if (!c) return;
          c.visto = Date.now();
          if (m.tipo === 'datos') h.datos(c.conn, m.datos);
          else if (m.tipo === 'vivo') c.mandar('vivo');
          else if (m.tipo === 'cerrar') cerrar(c);
        }),
        fin: () => { setTimeout(abrir, Math.min(60000, 2000 * 2 ** intentos++)); },
      });
      salidaActual = (de, tipo, datos) => salida(async () => {
        red.publicar(`${cifrado.canal}/${de}`, await cifrado.cifrar({ tipo, datos }));
      });
    };
    abrir();
  });
}

// ---------------------------------------------------------------------------
// Móvil
// ---------------------------------------------------------------------------

/** Conecta con la tele por el respaldo. h = { abierto(), datos(msg), cierre(motivo) } */
export function clienteRespaldo(clave, h) {
  const yo = hex(azar(8));
  let red = null;
  let abierto = false;
  let terminado = false;
  let visto = 0;
  let latido = null;
  let cifrado = null;
  let mandar = () => {};

  const fin = (motivo) => {
    if (terminado) return;
    terminado = true;
    clearInterval(latido);
    if (red) red.cerrar();
    h.cierre(motivo);
  };

  const probar = (s) => {
    if (terminado) return;
    if (s >= SERVIDORES.length) return fin('respaldo no disponible');
    const entrada = cola();
    const salida = cola();
    let sinRespuesta = null;
    const esta = mqtt(SERVIDORES[s], `${cifrado.canal}/${yo}`, {
      listo: () => {
        mandar('abrir');
        // El servidor va, pero la tele no contesta por ahí: probamos el siguiente.
        sinRespuesta = setTimeout(() => esta.cerrar(), ESPERA_SERVIDOR);
      },
      mensaje: (b) => entrada(async () => {
        const m = await cifrado.descifrar(b);
        if (terminado || red !== esta) return;
        visto = Date.now();
        if (m.tipo === 'abierto' && !abierto) {
          abierto = true;
          clearTimeout(sinRespuesta);
          latido = setInterval(() => {
            if (Date.now() - visto > SILENCIO) fin('respaldo sin respuesta');
            else mandar('vivo');
          }, LATIDO);
          h.abierto();
        } else if (m.tipo === 'datos' && abierto) h.datos(m.datos);
      }),
      fin: () => {
        clearTimeout(sinRespuesta);
        if (abierto) fin('respaldo cortado');
        else probar(s + 1);
      },
    });
    red = esta;
    mandar = (tipo, datos) => salida(async () => {
      esta.publicar(`${cifrado.canal}/tele`, await cifrado.cifrar({ de: yo, tipo, datos }));
    });
  };

  prepararCifrado(clave).then((c) => { cifrado = c; probar(0); }).catch(() => fin('respaldo no disponible'));

  return {
    enviar: (m) => { if (abierto && !terminado) mandar('datos', m); },
    cerrar: () => {
      if (terminado) return;
      terminado = true;
      clearInterval(latido);
      const r = red;
      if (abierto) { mandar('cerrar'); setTimeout(() => r.cerrar(), 300); } else if (r) r.cerrar();
    },
  };
}
