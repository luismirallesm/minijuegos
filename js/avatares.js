// Avatares: bolitas con color, cara y accesorio. A cada jugador le toca uno de serie al azar y
// luego puede cambiarlo desde el móvil. Un avatar es { color, cara, extra }.

/** Los 20 de serie, cada uno con un color distinto (tiene que haber al menos MAX_JUGADORES). */
const AVATARES = [
  { color: '#ff4d5e', oscuro: '#c62839', extra: 'antena' },
  { color: '#3d8bff', oscuro: '#1f5fc4', extra: 'gorra' },
  { color: '#2fc46b', oscuro: '#1c8e4a', extra: 'hoja' },
  { color: '#ffc928', oscuro: '#c8960a', extra: 'gafas' },
  { color: '#a06bff', oscuro: '#6f3fd1', extra: 'corona' },
  { color: '#ff8a2b', oscuro: '#c95f0c', extra: 'cuernos' },
  { color: '#ff6fb8', oscuro: '#cf3f8a', extra: 'lazo' },
  { color: '#1fc7c4', oscuro: '#128f8d', extra: 'cascos' },
  { color: '#3245c9', oscuro: '#1d2b8a', extra: 'sombrero' },
  { color: '#9ad62f', oscuro: '#67980f', extra: 'flor' },
  { color: '#a0673e', oscuro: '#6e4223', extra: 'bigote' },
  { color: '#d43fd0', oscuro: '#962a93', extra: 'estrella' },
  { color: '#9aa7b8', oscuro: '#65707f', extra: 'antena' },
  { color: '#ff9e8a', oscuro: '#d4604a', extra: 'gorra' },
  { color: '#0e8a6e', oscuro: '#075b48', extra: 'gafas' },
  { color: '#55516e', oscuro: '#2e2b42', extra: 'corona' },
  { color: '#a3203f', oscuro: '#6b0f26', extra: 'parche' },
  { color: '#f2e2c0', oscuro: '#b3955c', extra: 'pajarita' },
  { color: '#8fd9ff', oscuro: '#3f93bf', extra: 'orejas' },
  { color: '#7c8a2a', oscuro: '#4f5a14', extra: 'aureola' },
];

const EXTRAS = {
  antena: (o) => `<line x1="50" y1="18" x2="50" y2="4" stroke="${o}" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="5" r="6" fill="#fff" stroke="${o}" stroke-width="3"/>`,
  gorra: (o) => `<path d="M20 38 Q50 4 80 38 Z" fill="${o}"/><path d="M62 34 Q86 32 96 40 L64 40 Z" fill="${o}"/>`,
  hoja: () => `<path d="M50 20 Q46 4 60 2 Q62 16 50 20 Z" fill="#7be08f" stroke="#1c8e4a" stroke-width="2.5"/>`,
  gafas: () => `<circle cx="38" cy="52" r="11" fill="#fff8" stroke="#222" stroke-width="4"/><circle cx="62" cy="52" r="11" fill="#fff8" stroke="#222" stroke-width="4"/><line x1="49" y1="52" x2="51" y2="52" stroke="#222" stroke-width="4"/>`,
  corona: () => `<path d="M28 26 L32 8 L42 20 L50 4 L58 20 L68 8 L72 26 Z" fill="#ffd84a" stroke="#c8960a" stroke-width="2.5" stroke-linejoin="round"/>`,
  cuernos: (o) => `<path d="M26 30 Q16 14 24 6 Q30 20 38 24 Z" fill="#fff4d6" stroke="${o}" stroke-width="2.5"/><path d="M74 30 Q84 14 76 6 Q70 20 62 24 Z" fill="#fff4d6" stroke="${o}" stroke-width="2.5"/>`,
  lazo: (o) => `<path d="M50 20 L34 10 L34 30 Z M50 20 L66 10 L66 30 Z" fill="#fff" stroke="${o}" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="20" r="5" fill="${o}"/>`,
  sombrero: () => `<rect x="30" y="4" width="40" height="22" rx="3" fill="#222"/><rect x="20" y="24" width="60" height="6" rx="3" fill="#222"/><rect x="30" y="18" width="40" height="5" fill="#d33"/>`,
  flor: () => `<g transform="translate(70 22)"><circle r="6" cx="0" cy="-8" fill="#fff"/><circle r="6" cx="8" cy="0" fill="#fff"/><circle r="6" cx="0" cy="8" fill="#fff"/><circle r="6" cx="-8" cy="0" fill="#fff"/><circle r="5" fill="#ffc928"/></g>`,
  bigote: () => `<path d="M50 64 Q40 58 30 64 Q36 70 50 66 Q64 70 70 64 Q60 58 50 64 Z" fill="#3a2414"/>`,
  estrella: () => `<path d="M50 2 L55 15 L69 15 L58 23 L62 36 L50 28 L38 36 L42 23 L31 15 L45 15 Z" fill="#ffd84a" stroke="#c8960a" stroke-width="2" stroke-linejoin="round"/>`,
  parche: () => `<path d="M16 44 L84 34" stroke="#222" stroke-width="4"/><path d="M50 41 L76 41 Q76 63 62 63 Q50 60 50 41 Z" fill="#222"/>`,
  pajarita: () => `<path d="M50 90 L30 80 L30 100 Z M50 90 L70 80 L70 100 Z" fill="#d33" stroke="#8a1c1c" stroke-width="2.5" stroke-linejoin="round"/><circle cx="50" cy="90" r="5" fill="#8a1c1c"/>`,
  orejas: (o, c) => `<path d="M34 30 Q22 4 34 2 Q46 6 44 26 Z" fill="${c}" stroke="${o}" stroke-width="3"/><path d="M66 30 Q78 4 66 2 Q54 6 56 26 Z" fill="${c}" stroke="${o}" stroke-width="3"/>`,
  aureola: () => `<ellipse cx="50" cy="12" rx="22" ry="7" fill="none" stroke="#ffd84a" stroke-width="5"/>`,
  cascos: () => `<path d="M14 54 Q14 14 50 14 Q86 14 86 54" fill="none" stroke="#333" stroke-width="6"/><rect x="6" y="46" width="14" height="22" rx="6" fill="#333"/><rect x="80" y="46" width="14" height="22" rx="6" fill="#333"/>`,
  sol: () => `<path d="M24 45 L76 45 L74 54 Q72 62 63 62 Q54 62 52 50 L48 50 Q46 62 37 62 Q28 62 26 54 Z" fill="#222" stroke="#222" stroke-width="3" stroke-linejoin="round"/><path d="M31 50 L36 50 M57 50 L62 50" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  navidad: () => `<path d="M22 32 Q34 2 66 6 Q82 10 86 28 Q74 18 68 20 L78 32 Z" fill="#e0283c" stroke="#8a1c1c" stroke-width="2.5" stroke-linejoin="round"/><rect x="18" y="27" width="64" height="11" rx="5.5" fill="#fff" stroke="#c9c4dc" stroke-width="2"/><circle cx="87" cy="30" r="7" fill="#fff" stroke="#c9c4dc" stroke-width="2"/>`,
  fiesta: () => `<path d="M50 0 L68 30 Q50 36 32 30 Z" fill="#ff4fa3" stroke="#a3206a" stroke-width="2.5" stroke-linejoin="round"/><path d="M42 14 L60 18 M37 23 L65 27" stroke="#ffd84a" stroke-width="4"/><circle cx="50" cy="2" r="6" fill="#ffd84a" stroke="#c8960a" stroke-width="2"/>`,
};

const OJO = (x) => `<ellipse cx="${x}" cy="52" rx="5" ry="7" fill="#222"/><circle cx="${x + 2}" cy="49" r="2" fill="#fff"/>`;
const OJOS = OJO(38) + OJO(62);
const linea = (d, grosor = 4) => `<path d="${d}" fill="none" stroke="#222" stroke-width="${grosor}" stroke-linecap="round" stroke-linejoin="round"/>`;
const SONRISA = linea('M40 70 Q50 80 60 70');
const corazon = (x) => `<path d="M${x} 60 Q${x - 13} 50 ${x - 7} 45 Q${x - 2} 42 ${x} 48 Q${x + 2} 42 ${x + 7} 45 Q${x + 13} 50 ${x} 60 Z" fill="#ff2d55" stroke="#fff" stroke-width="1.5"/>`;

const CARAS = {
  feliz: OJOS + SONRISA,
  risa: linea('M31 54 Q38 44 45 54 M55 54 Q62 44 69 54') + '<path d="M36 67 L64 67 Q62 84 50 84 Q38 84 36 67 Z" fill="#7a1230" stroke="#222" stroke-width="3" stroke-linejoin="round"/>',
  guino: OJO(38) + linea('M55 53 Q62 47 69 53') + SONRISA,
  lengua: OJOS + '<path d="M45 73 L57 73 L57 80 Q51 89 45 80 Z" fill="#ff6f91" stroke="#222" stroke-width="2.5"/>' + linea('M38 71 Q50 77 62 71'),
  sorpresa: '<circle cx="38" cy="51" r="8" fill="#fff" stroke="#222" stroke-width="2.5"/><circle cx="62" cy="51" r="8" fill="#fff" stroke="#222" stroke-width="2.5"/><circle cx="38" cy="51" r="3.5" fill="#222"/><circle cx="62" cy="51" r="3.5" fill="#222"/><ellipse cx="50" cy="76" rx="6" ry="8" fill="#7a1230" stroke="#222" stroke-width="3"/>',
  amor: corazon(38) + corazon(62) + SONRISA,
  enfado: OJOS + linea('M29 40 L44 46 M71 40 L56 46') + linea('M41 77 Q50 69 59 77'),
  sueno: linea('M31 52 Q38 58 45 52 M55 52 Q62 58 69 52') + '<ellipse cx="50" cy="75" rx="5" ry="4" fill="#7a1230" stroke="#222" stroke-width="2.5"/>',
  picaro: OJOS + linea('M30 41 Q37 36 45 41 M55 43 L69 43') + linea('M40 74 Q54 78 63 67'),
  serio: OJOS + linea('M41 74 L59 74'),
};
// Con las gafas, la cara de serie lleva los ojos pequeños para que se vea el cristal.
const FELIZ_CON_GAFAS = '<circle cx="38" cy="52" r="4" fill="#222"/><circle cx="62" cy="52" r="4" fill="#222"/>' + SONRISA;

/** Lo que se puede elegir en el móvil. «nada» = sin accesorio. */
export const OPCIONES = {
  color: AVATARES.map((a) => a.color),
  cara: Object.keys(CARAS),
  extra: ['nada', ...Object.keys(EXTRAS)],
};

/** Copia limpia de un avatar que llega de fuera (del móvil o guardado), o null si no vale. */
export function avatarValido(a) {
  if (!a || !Object.keys(OPCIONES).every((k) => OPCIONES[k].includes(a[k]))) return null;
  return { color: a.color, cara: a.cara, extra: a.extra };
}

export function avatarSVG(a) {
  const { color, oscuro } = AVATARES.find((x) => x.color === a.color);
  return `<svg class="avatar-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="50" cy="60" r="36" fill="${color}" stroke="${oscuro}" stroke-width="4"/>
    <ellipse cx="40" cy="42" rx="12" ry="7" fill="#fff" opacity=".35"/>
    <circle cx="28" cy="66" r="5" fill="#fff" opacity=".35"/><circle cx="72" cy="66" r="5" fill="#fff" opacity=".35"/>
    ${a.extra === 'gafas' && a.cara === 'feliz' ? FELIZ_CON_GAFAS : CARAS[a.cara]}
    ${a.extra === 'nada' ? '' : EXTRAS[a.extra](oscuro, color)}
  </svg>`;
}

const alguno = (lista) => lista[Math.floor(Math.random() * lista.length)];

/** Un avatar de serie al azar, de un color que no lleve nadie. */
export function avatarLibre(usados) {
  const libres = AVATARES.filter((a) => !usados.some((u) => u.color === a.color));
  const a = alguno(libres.length ? libres : AVATARES);
  return { color: a.color, cara: 'feliz', extra: a.extra };
}

/**
 * { id: { color, oscuro } } sin repetir, para los juegos en los que cada uno se reconoce por su
 * color: si dos eligieron el mismo, el segundo juega con uno que no lleve nadie.
 */
export function coloresDistintos(jugadores) {
  const libres = AVATARES.filter((a) => !jugadores.some((j) => j.avatar.color === a.color));
  const res = {};
  const usados = [];
  jugadores.forEach((j) => {
    const suyo = AVATARES.find((a) => a.color === j.avatar.color);
    res[j.id] = usados.includes(suyo) ? libres.shift() : suyo;
    usados.push(suyo);
  });
  return res;
}

/** Una mezcla cualquiera (botón «Al azar» del móvil). */
export const avatarAlAzar = () => ({ color: alguno(OPCIONES.color), cara: alguno(OPCIONES.cara), extra: alguno(OPCIONES.extra) });
