// Lista de minijuegos disponibles. Para añadir uno nuevo:
//   1. Crea js/juegos/mi-juego.js copiando la estructura de reloj.js
//   2. Impórtalo aquí y añádelo a la lista.
import reloj from './reloj.js';
import cuantos from './cuantos.js';
import mentiroso from './mentiroso.js';
import dibuja from './dibuja.js';
import masomenos from './masomenos.js';
import colmena from './colmena.js';
import subasta from './subasta.js';
import laberinto from './laberinto.js';

export const JUEGOS = [reloj, cuantos, mentiroso, dibuja, masomenos, colmena, subasta, laberinto];
