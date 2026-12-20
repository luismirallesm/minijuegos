// Comprueba que el JS se puede leer en navegadores viejos (Smart TV): sintaxis ES2018 como máximo.
// Uso: npx -y -p acorn node herramientas/comprobar-compat.mjs   (o con acorn instalado)
// Si falla, quita lo moderno (?. ?? ||= #privado, campos de clase…). Para vendor/peerjs:
//   npx esbuild original.js --target=chrome61 --minify > vendor/peerjs.min.js
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const acorn = require(process.env.ACORN || 'acorn');
const archivos = [];
(function recorrer(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) recorrer(p); else if (p.endsWith('.js')) archivos.push(p);
  }
})('js');
archivos.push('vendor/peerjs.min.js', 'vendor/qrcode.js');
let mal = 0;
for (const f of archivos) {
  const modulo = f.startsWith('js/') && f !== 'js/compat.js';
  try { acorn.parse(readFileSync(f, 'utf8'), { ecmaVersion: modulo ? 2018 : (f === 'js/compat.js' ? 5 : 2018), sourceType: modulo ? 'module' : 'script' }); }
  catch (e) { mal++; console.log(`✗ ${f}: ${e.message}`); }
}
console.log(mal ? `${mal} archivo(s) no valen para navegadores viejos` : `✓ ${archivos.length} archivos compatibles`);
process.exit(mal ? 1 : 0);
