// Lista de minijuegos disponibles. Para añadir uno nuevo:
//   1. Crea js/juegos/mi-juego.js copiando la estructura de reloj.js
//   2. Impórtalo aquí y añádelo a la lista.
import reloj from './reloj.js';
import cuantos from './cuantos.js';
import mentiroso from './mentiroso.js';
import dibuja from './dibuja.js';

export const JUEGOS = [reloj, cuantos, mentiroso, dibuja];
