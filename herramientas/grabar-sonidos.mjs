// Graba en sonidos/*.mp3 los efectos de NOTAS (js/sonido.js). Necesita ffmpeg.
// Uso: node herramientas/grabar-sonidos.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// Se carga como texto porque el repo no tiene package.json y node no sabe que es un módulo.
const codigo = readFileSync('js/sonido.js', 'utf8');
const { NOTAS } = await import('data:text/javascript,' + encodeURIComponent(codigo));

const HZ = 44100;
const GANANCIA = 2; // algo más fuerte que con WebAudio: en la tele se oían flojos
const COLA = 0.25; // silencio al final para que la tele no corte el último trozo
const onda = {
  square: (f) => (f < 0.5 ? 1 : -1),
  sawtooth: (f) => 2 * f - 1,
  triangle: (f) => 1 - 4 * Math.abs(f - 0.5),
};
mkdirSync('sonidos', { recursive: true });
for (const [nombre, notas] of Object.entries(NOTAS)) {
  const total = Math.max(...notas.map((n) => n[1] + n[4])) + COLA;
  const pcm = new Float32Array(Math.ceil(total * HZ));
  for (const [freq, dur, tipo, vol, retraso] of notas) {
    const ini = Math.round(retraso * HZ);
    for (let i = 0; i < dur * HZ; i++) {
      const t = i / HZ;
      pcm[ini + i] += onda[tipo]((t * freq) % 1) * vol * Math.pow(0.001 / vol, t / dur) * GANANCIA;
    }
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(HZ), '-ac', '1', '-i', '-',
    '-ac', '2', '-b:a', '128k', `sonidos/${nombre}.mp3`], { input: Buffer.from(pcm.buffer) });
}
console.log('Grabados:', Object.keys(NOTAS).join(', '));
