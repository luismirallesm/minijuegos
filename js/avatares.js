// Avatares estándar: 20 personajes propios (bolitas con complementos),
// uno por jugador, asignados al azar sin repetir.

export const AVATARES = [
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
  gafas: (o) => `<circle cx="38" cy="52" r="11" fill="#fff8" stroke="#222" stroke-width="4"/><circle cx="62" cy="52" r="11" fill="#fff8" stroke="#222" stroke-width="4"/><line x1="49" y1="52" x2="51" y2="52" stroke="#222" stroke-width="4"/>`,
  corona: () => `<path d="M28 26 L32 8 L42 20 L50 4 L58 20 L68 8 L72 26 Z" fill="#ffd84a" stroke="#c8960a" stroke-width="2.5" stroke-linejoin="round"/>`,
  cuernos: (o) => `<path d="M26 30 Q16 14 24 6 Q30 20 38 24 Z" fill="#fff4d6" stroke="${o}" stroke-width="2.5"/><path d="M74 30 Q84 14 76 6 Q70 20 62 24 Z" fill="#fff4d6" stroke="${o}" stroke-width="2.5"/>`,
  lazo: (o) => `<path d="M50 20 L34 10 L34 30 Z M50 20 L66 10 L66 30 Z" fill="#fff" stroke="${o}" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="20" r="5" fill="${o}"/>`,
  sombrero: () => `<rect x="30" y="4" width="40" height="22" rx="3" fill="#222"/><rect x="20" y="24" width="60" height="6" rx="3" fill="#222"/><rect x="30" y="18" width="40" height="5" fill="#d33"/>`,
  flor: () => `<g transform="translate(70 22)"><circle r="6" cx="0" cy="-8" fill="#fff"/><circle r="6" cx="8" cy="0" fill="#fff"/><circle r="6" cx="0" cy="8" fill="#fff"/><circle r="6" cx="-8" cy="0" fill="#fff"/><circle r="5" fill="#ffc928"/></g>`,
  bigote: () => `<path d="M50 64 Q40 58 30 64 Q36 70 50 66 Q64 70 70 64 Q60 58 50 64 Z" fill="#3a2414"/>`,
  estrella: () => `<path d="M50 2 L55 15 L69 15 L58 23 L62 36 L50 28 L38 36 L42 23 L31 15 L45 15 Z" fill="#ffd84a" stroke="#c8960a" stroke-width="2" stroke-linejoin="round"/>`,
  parche: () => `<path d="M16 44 L84 34" stroke="#222" stroke-width="4"/><path d="M50 41 L76 41 Q76 63 62 63 Q50 60 50 41 Z" fill="#222"/>`,
  pajarita: () => `<path d="M50 90 L30 80 L30 100 Z M50 90 L70 80 L70 100 Z" fill="#d33" stroke="#8a1c1c" stroke-width="2.5" stroke-linejoin="round"/><circle cx="50" cy="90" r="5" fill="#8a1c1c"/>`,
  orejas: (o) => `<path d="M34 30 Q22 4 34 2 Q46 6 44 26 Z" fill="#8fd9ff" stroke="${o}" stroke-width="3"/><path d="M66 30 Q78 4 66 2 Q54 6 56 26 Z" fill="#8fd9ff" stroke="${o}" stroke-width="3"/>`,
  aureola: () => `<ellipse cx="50" cy="12" rx="22" ry="7" fill="none" stroke="#ffd84a" stroke-width="5"/>`,
  cascos: (o) => `<path d="M14 54 Q14 14 50 14 Q86 14 86 54" fill="none" stroke="#333" stroke-width="6"/><rect x="6" y="46" width="14" height="22" rx="6" fill="#333"/><rect x="80" y="46" width="14" height="22" rx="6" fill="#333"/>`,
};

export function avatarSVG(i) {
  const a = AVATARES[i % AVATARES.length];
  const ojos = a.extra === 'gafas'
    ? `<circle cx="38" cy="52" r="4" fill="#222"/><circle cx="62" cy="52" r="4" fill="#222"/>`
    : `<ellipse cx="38" cy="52" rx="5" ry="7" fill="#222"/><ellipse cx="62" cy="52" rx="5" ry="7" fill="#222"/><circle cx="40" cy="49" r="2" fill="#fff"/><circle cx="64" cy="49" r="2" fill="#fff"/>`;
  return `<svg class="avatar-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="50" cy="60" r="36" fill="${a.color}" stroke="${a.oscuro}" stroke-width="4"/>
    <ellipse cx="40" cy="42" rx="12" ry="7" fill="#fff" opacity=".35"/>
    ${ojos}
    <circle cx="28" cy="66" r="5" fill="#fff" opacity=".35"/><circle cx="72" cy="66" r="5" fill="#fff" opacity=".35"/>
    <path d="M40 70 Q50 80 60 70" fill="none" stroke="#222" stroke-width="4" stroke-linecap="round"/>
    ${EXTRAS[a.extra](a.oscuro)}
  </svg>`;
}

/** Devuelve un índice de avatar libre al azar. */
export function avatarLibre(usados) {
  const libres = AVATARES.map((_, i) => i).filter((i) => !usados.includes(i));
  return libres[Math.floor(Math.random() * libres.length)];
}
