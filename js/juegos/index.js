// Lista de minijuegos disponibles. Para añadir uno nuevo:
//   1. Crea js/juegos/mi-juego.js copiando la estructura de reloj.js
//   2. Impórtalo aquí y añádelo a la lista.
import reloj from './reloj.js?v=20261220d';
import cuantos from './cuantos.js?v=20261220d';
import mentiroso from './mentiroso.js?v=20261220d';
import dibuja from './dibuja.js?v=20261220d';
import masomenos from './masomenos.js?v=20261220d';
import colmena from './colmena.js?v=20261220d';
import subasta from './subasta.js?v=20261220d';
import laberinto from './laberinto.js?v=20261220d';

export const JUEGOS = [reloj, cuantos, mentiroso, dibuja, masomenos, colmena, subasta, laberinto];
