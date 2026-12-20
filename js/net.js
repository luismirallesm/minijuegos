// Capa de red: conecta la tele (anfitrión) con los móviles (mandos).
//
// Por defecto usa PeerJS (WebRTC): los móviles hablan directamente con la tele,
// y el servidor público gratuito de PeerJS solo sirve para "presentarlos".
// Con ?local=1 en la URL usa BroadcastChannel, que solo funciona entre pestañas
// del mismo navegador: sirve para probar en el ordenador sin móviles.

const PREFIJO = 'mjfiesta-v1-';

export const modoLocal = new URLSearchParams(location.search).has('local');

// ---------------------------------------------------------------------------
// Anfitrión (tele)
// ---------------------------------------------------------------------------

/**
 * Abre la sala. Devuelve una promesa que se resuelve cuando la sala está lista.
 * h = { conexion(conn), datos(conn, msg), cierre(conn), error(texto) }
 * conn = { id, enviar(msg) }
 */
export function crearAnfitrion(codigo, h) {
  return modoLocal ? anfitrionLocal(codigo, h) : anfitrionPeer(codigo, h);
}

function anfitrionPeer(codigo, h) {
  return new Promise((resolver, rechazar) => {
    const peer = new Peer(PREFIJO + codigo.toLowerCase(), { debug: 1 });
    let abierto = false;

    peer.on('open', () => { abierto = true; resolver({ cerrar: () => peer.destroy() }); });
    peer.on('error', (err) => {
      if (!abierto) { peer.destroy(); rechazar(err); return; }
      console.warn('PeerJS', err.type, err);
      if (err.type === 'network' || err.type === 'server-error') h.error('Problema de conexión con el servidor. Reintentando…');
    });
    peer.on('disconnected', () => {
      // Perdemos el servidor de presentación (no las conexiones ya hechas): reconectamos.
      setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500);
    });
    peer.on('connection', (dc) => {
      const conn = { id: dc.connectionId, enviar: (m) => { if (dc.open) dc.send(m); } };
      let cerrada = false;
      const cerrar = () => { if (!cerrada) { cerrada = true; h.cierre(conn); } };
      dc.on('open', () => h.conexion(conn));
      dc.on('data', (m) => h.datos(conn, m));
      dc.on('close', cerrar);
      dc.on('error', cerrar);
      const pc = dc.peerConnection;
      if (pc) {
        pc.addEventListener('iceconnectionstatechange', () => {
          const s = pc.iceConnectionState;
          clearTimeout(pc.__espera);
          if (s === 'failed' || s === 'closed') { dc.close(); cerrar(); }
          // «disconnected» a veces es pasajero: esperamos un poco antes de dar la conexión por perdida.
          else if (s === 'disconnected') pc.__espera = setTimeout(() => { if (pc.iceConnectionState === 'disconnected') { dc.close(); cerrar(); } }, 4000);
        });
      }
    });
  });
}

function anfitrionLocal(codigo, h) {
  const canal = new BroadcastChannel(PREFIJO + codigo);
  const conns = new Map();
  canal.onmessage = ({ data: e }) => {
    if (e.para !== 'host') return;
    let conn = conns.get(e.de);
    if (e.tipo === 'abrir') {
      conn = { id: e.de, enviar: (m) => canal.postMessage({ para: e.de, tipo: 'datos', datos: m }) };
      conns.set(e.de, conn);
      canal.postMessage({ para: e.de, tipo: 'abierto' });
      h.conexion(conn);
    } else if (conn && e.tipo === 'datos') {
      h.datos(conn, e.datos);
    } else if (conn && e.tipo === 'cerrar') {
      conns.delete(e.de);
      h.cierre(conn);
    }
  };
  return Promise.resolve({ cerrar: () => canal.close() });
}

// ---------------------------------------------------------------------------
// Cliente (móvil)
// ---------------------------------------------------------------------------

/**
 * Conecta con la sala. h = { abierto(), datos(msg), cierre(), error(tipo) }
 * Devuelve { enviar(msg), cerrar() }.
 */
export function conectar(codigo, h) {
  return modoLocal ? clienteLocal(codigo, h) : clientePeer(codigo, h);
}

function clientePeer(codigo, h) {
  const peer = new Peer({ debug: 1 });
  let dc = null;
  let terminado = false;
  // Pistas para saber por qué falla (se enseñan en el móvil si no conecta).
  const pistas = [];
  const pista = (t) => { pistas.push(t); if (pistas.length > 6) pistas.shift(); };
  const fin = (motivo) => {
    if (terminado) return;
    if (motivo) pista(motivo);
    terminado = true; clearTimeout(limite); h.cierre(pistas.join(' · ')); peer.destroy();
  };
  const limite = setTimeout(() => { if (!dc || !dc.open) fin('tiempo agotado'); }, 20000);

  peer.on('open', () => {
    pista('servidor ok');
    dc = peer.connect(PREFIJO + codigo.toLowerCase(), { reliable: true, serialization: 'json' });
    dc.on('open', () => { clearTimeout(limite); h.abierto(); });
    dc.on('data', (m) => h.datos(m));
    dc.on('close', () => fin('cerrada'));
    dc.on('error', (e) => fin('error ' + (e && (e.type || e.message))));
    const pc = dc.peerConnection;
    if (pc) pc.addEventListener('iceconnectionstatechange', () => pista('ice ' + pc.iceConnectionState));
  });
  peer.on('error', (err) => {
    console.warn('PeerJS', err.type, err);
    if (err.type === 'peer-unavailable') { terminado = true; clearTimeout(limite); h.error('no-existe'); peer.destroy(); }
    else fin('peer ' + err.type);
  });
  return {
    enviar: (m) => { if (dc && dc.open) dc.send(m); },
    cerrar: () => { terminado = true; peer.destroy(); },
  };
}

function clienteLocal(codigo, h) {
  const canal = new BroadcastChannel(PREFIJO + codigo);
  const yo = 'c' + Math.random().toString(36).slice(2);
  let abierto = false;
  canal.onmessage = ({ data: e }) => {
    if (e.para !== yo) return;
    if (e.tipo === 'abierto') { abierto = true; h.abierto(); }
    else if (e.tipo === 'datos') h.datos(e.datos);
  };
  canal.postMessage({ para: 'host', de: yo, tipo: 'abrir' });
  const t = setTimeout(() => { if (!abierto) { canal.close(); h.error('no-existe'); } }, 3000);
  addEventListener('pagehide', () => canal.postMessage({ para: 'host', de: yo, tipo: 'cerrar' }));
  return {
    enviar: (m) => canal.postMessage({ para: 'host', de: yo, tipo: 'datos', datos: m }),
    cerrar: () => { clearTimeout(t); canal.postMessage({ para: 'host', de: yo, tipo: 'cerrar' }); canal.close(); },
  };
}
