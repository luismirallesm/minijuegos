# Fiesta de Minijuegos 🎉

Minijuegos de fiesta para 2-20 personas. La **tele** es la pantalla común y cada **móvil** es un mando.
Todo es una web estática (GitHub Pages, gratis) y los móviles se conectan directamente con la tele
(WebRTC mediante [PeerJS](https://peerjs.com/)), sin servidor propio.

## Cómo se juega

1. En la tele (navegador de la Smart TV) o en un portátil conectado por HDMI, abre la web y pulsa **Crear sala**.
2. Cada jugador escanea el **QR** con el móvil, escribe su nombre y entra. Le toca un avatar al azar y puede cambiarle color, cara y accesorio con «Cambiar avatar» (en la sala y entre juegos); el móvil lo recuerda para la próxima vez.
3. El **líder** (★) es quien pulse «Yo soy el líder» en su móvil, y luego puede pasárselo a otro. Es un jugador más, pero en su móvil le salen los botones para
   empezar la partida, elegir minijuego y pasar de ronda.
   También elige cuántos vais a jugar (de 2 a 20).
4. Al acabar cada minijuego se reparten puntos al **marcador general** según la posición.

Consejos:
- Mejor que todos los móviles estén en **la misma wifi** que la tele/portátil.
- Si un móvil se bloquea o recarga la página, vuelve a entrar solo y conserva sus puntos.
- Si recargas la tele se pierde la partida (los jugadores vuelven a entrar a la misma sala).
- Si no hay sonido, pulsa en la tele el botón de abajo a la izquierda de la sala. Cada pulsación prueba otra manera de sonar y la tele recuerda la última.
- Para probar en el ordenador sin móviles: abre `index.html?local=1` y en otras pestañas el enlace del QR.

## Minijuegos

| Minijuego | Rondas | Cómo se juega |
|---|---|---|
| ⏱️ Para el reloj | 3 | Sale un tiempo objetivo (8-15 s). El reloj se esconde entre el segundo 2 y el 3. Pulsa ¡PARA! cuando creas que ha llegado. Gana quien más se acerque; si no pulsas, 0 puntos. La ronda acaba como mucho en objetivo + 10 s. |
| 🔢 ¿Cuántos hay? | 3 | Salen hasta ~50 cosas en la tele durante 4-8 s (4 s + 0,1 s por objeto, máx. 8); con 8 s siempre se mueven y si no, la mitad de las veces y cada uno escribe cuántas había. Gana quien más se acerque. Cada ronda prueba un estilo (todos iguales, formas, busca y cuenta); se eligen en `AJUSTES.estilos`. |
| 🤥 Mentiroso | 3 | Frase curiosa con hueco. Cada uno escribe una respuesta falsa; luego todos eligen la verdadera. +3 por encontrar la verdad, +2 por cada jugador que cae en tu mentira. Preguntas en `js/juegos/mentiroso-preguntas.js`. |
| 🎨 Dibuja y adivina | 1 por jugador | Cada jugador dibuja una vez en el móvil (elige entre 2 palabras) y los demás escriben qué es. Se perdonan tildes, mayúsculas y una falta. Cuanto antes aciertas, más puntos; quien dibuja gana 1 por acierto. A la mitad y a 3/4 del tiempo se descubre una letra. |
| 📏 Más o menos | 3 | Pregunta con respuesta numérica (alturas, años, distancias…). Cada uno escribe un número en 20 s; se ven todos en una recta y gana quien más se acerque (+2 extra si lo clava). Más de 100 preguntas (la mitad de cultura española) en `js/juegos/masomenos-datos.js`. |
| 🐝 Mente colmena | 3 | Sale una categoría («una fruta»). Cada uno escribe una palabra en 20 s intentando poner lo mismo que los demás. Ganas tantos puntos como personas de tu grupo; si nadie coincide contigo, 0. Se perdonan tildes, mayúsculas, plurales, artículos y una falta. |
| 🔨 Subasta | 5 lotes | Todos empiezan con 100 monedas y pujan a ciegas (10 s) por varios lotes que valen puntos. Gana quien más puja (empate: quien pujó antes) y paga lo que pujó. Hay un lote relámpago (5 s), un cofre misterioso (de 0 a 15 puntos) y un gran premio final. Las monedas que sobran no valen nada. Los lotes pasan solos. |

Las rondas de la tabla son las que salen marcadas: al elegir minijuego, el líder decide en su móvil cuántas se juegan
(de 1 a 10; en Subasta, de 3 a 10 lotes). Dibuja y adivina no pregunta: siempre es un dibujo por jugador.

Con más de 8 y con más de 16 jugadores la tele usa diseños más compactos (`.mas-de-8` y `.mas-de-16` en `css/tele.css`).
El máximo es `MAX_JUGADORES` en `js/host.js`; tiene que haber al menos tantos colores en `js/avatares.js`.

Los ajustes de cada minijuego (rondas, tiempos…) están arriba del todo de su archivo, p. ej. `js/juegos/reloj.js`.

### 🎡 Ruleta de premios

A partir del primer minijuego, el líder puede elegir «🎡 Ruleta de premios» en su menú. La tele sortea a un jugador, que gira la ruleta desde su móvil
(si no gira en 10 s, gira sola). Cada casilla ocupa en la rueda lo que pesa su probabilidad, y lo malo sale más:

| Casilla | Prob. | Efecto |
|---|---|---|
| 💸 -5 | 17 % | Pierdes 5 puntos (no baja de 0) |
| 😐 Nada | 16 % | Te quedas igual |
| ✂️ ÷2 | 15 % | Tus puntos entre 2 (redondeando hacia abajo) |
| 🎁 Regala 3 | 12 % | Regalas 3 puntos a quien va último |
| 💰 +5 | 11 % | Ganas 5 puntos |
| ⭐ x2 | 10 % | Tus puntos por 2 |
| 💀 ÷3 | 9 % | Tus puntos entre 3 |
| 🔄 Cambio | 6 % | Cambias tus puntos con quien elijas (15 s; si no, con quien más tiene) |
| 👑 x3 | 4 % | Tus puntos por 3 |

Casillas y probabilidades en `CASILLAS` de `js/ruleta.js`.

### Puntos

- En cada ronda: con N jugadores, el 1º se lleva N puntos, el 2º N-1… Empates comparten puesto. Quien no participa, 0.
- Al acabar el minijuego, se ordena por puntos del minijuego y se reparte igual (N, N-1…) al **marcador general**.
  Así todos los minijuegos pesan lo mismo, tengan las rondas que tengan.

## Añadir un minijuego

1. Copia `js/juegos/reloj.js` como `js/juegos/mi-juego.js`.
2. Exporta un objeto con `id`, `nombre`, `icono`, `rondas`, `instrucciones` y una función `async jugar(ctx)`
   que devuelva `{ idJugador: puntos }`.
3. Añádelo a la lista en `js/juegos/index.js`.

`rondas` es el número que sale marcado; el que elige el líder llega en `ctx.rondas`. Con `minRondas` y
`unidad: ['lote', 'lotes']` se cambian el mínimo y el nombre. Si `rondas` es un texto, no se pregunta.

Lo que ofrece `ctx`: `rondas`, `el` (zona de la tele para pintar), `jugadores`, `vista(id, v)` / `vistaTodos(v)` para decidir
qué ve cada móvil (`{tipo:'mensaje'|'resultado'|'boton'|'numero'|'texto'|'opciones'|'dibujo', ...}`, ver `js/mando.js`), `alAccion = (id, accion, datos, instante) => {}`
para recibir pulsaciones, `esperarLider(texto)`, `espera(ms)`, `latencia(id)`, `sonido` y `avatarSVG`.

## Estructura

```
index.html        Pantalla de la tele
mando.html        Mando (móvil)
js/host.js        Sala, líder, marcador y flujo de la partida
js/mando.js       Lógica del móvil
js/net.js         Conexión tele ⇄ móviles (PeerJS, o BroadcastChannel con ?local=1)
js/juegos/        Minijuegos
vendor/           PeerJS 1.5.5 y qrcode-generator (licencia MIT)
```
