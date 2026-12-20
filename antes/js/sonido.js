// Efectos de sonido sencillos generados con WebAudio (sin archivos de audio).

let ctx = null;

/** Hay que llamarlo tras un clic/tecla (los navegadores bloquean el audio antes). */
export function activar() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { ctx = null; }
}

function tono(freq, dur = 0.12, tipo = 'square', vol = 0.12, retraso = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + retraso;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sonido = {
  entra: () => { tono(660, 0.08, 'triangle', 0.2); tono(990, 0.12, 'triangle', 0.2, 0.08); },
  cuenta: () => tono(520, 0.15, 'square', 0.1),
  ya: () => tono(1040, 0.35, 'square', 0.12),
  tic: () => tono(1800, 0.03, 'square', 0.04),
  pulsa: () => tono(300, 0.06, 'triangle', 0.15),
  oculta: () => { tono(400, 0.1, 'sawtooth', 0.06); tono(300, 0.15, 'sawtooth', 0.06, 0.1); },
  revela: () => tono(880, 0.1, 'triangle', 0.15),
  fanfarria: () => [523, 659, 784, 1047].forEach((f, i) => tono(f, i === 3 ? 0.5 : 0.14, 'triangle', 0.18, i * 0.13)),
};
