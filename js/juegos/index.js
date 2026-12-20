// Lista de minijuegos disponibles. Para añadir uno nuevo:
//   1. Crea js/juegos/mi-juego.js copiando la estructura de reloj.js
//   2. Impórtalo aquí y añádelo a la lista.
import reloj from './reloj.js?v=20261220s';
import cuantos from './cuantos.js?v=20261220s';
import mentiroso from './mentiroso.js?v=20261220s';
import dibuja from './dibuja.js?v=20261220s';
import masomenos from './masomenos.js?v=20261220s';
import colmena from './colmena.js?v=20261220s';
import subasta from './subasta.js?v=20261220s';
import laberinto from './laberinto.js?v=20261220s';

export const JUEGOS = [reloj, cuantos, mentiroso, dibuja, masomenos, colmena, subasta, laberinto];
