# Arden el Caballero — Salas, jefes y estadísticas (PWA)

## Instalación en GitHub Pages

1. Antes de subir la actualización del juego, abre tu proyecto de **Supabase → SQL Editor** y ejecuta `ACTUALIZACION_SUPABASE_ARDEN.sql`. No borra tus niveles anteriores ni tus cuentas.
2. En GitHub, reemplaza `arden_el_caballero_pwa.html`, `sw.js` y los demás archivos del ZIP, manteniendo las rutas de `icons/`.
3. Si ya instalaste la PWA, ciérrala y vuelve a abrirla con conexión a internet para actualizar su caché. Si continúa una versión antigua, limpia los datos del sitio o reinstala la aplicación.
4. Entra con el mismo correo. La pantalla **CUENTA** mostrará las estadísticas y logros adquiridos.

## Salas diferentes

- **Combate:** vence a todos los guardianes para desbloquear un cofre.
- **Flechas:** sobrevive unos segundos esquivando proyectiles dentro de la habitación; no necesitas derrotar enemigos.
- **Acertijo:** pisa los interruptores **2 → 1 → 3**, en ese orden. Una equivocación reinicia la secuencia, no el nivel.
- **Tesoro:** descubre una sala con cofre sin enemigos.
- **Secreta:** descubre una cámara de reliquias adicionales y un cofre.

El mapa sigue siendo procedural. Las salas son opcionales, salvo las llaves y el jefe necesarios para salir. El número real de salas depende de las posiciones válidas del laberinto.

## Jefes

Rotación por nivel: **Gólem → Espectro → Hechicero**. El gólem marca una onda sísmica antes de golpear, el espectro anuncia su teletransportación y el hechicero anuncia proyectiles. Se conservan la esquiva (Shift/↗) y los escudos (Q/🛡).

## Progreso guardado

- Al ganar: nivel, tiempo, reliquias obtenidas, tipo de jefe, monstruos derrotados y salas completadas. Además se actualizan totales y mejor tiempo.
- Al perder todas las vidas: se aumenta el contador de muertes.
- En **Cuenta**: estadísticas y logros derivados de los totales.
- Al cerrar a mitad de un nivel: la partida se guarda automáticamente en este dispositivo (cada 4 s, al pausar y al salir) y se reanuda con **↺ REANUDAR** desde el menú. No se guarda durante jefes ni dentro de una sala activa.

**Importante:** los logros se derivan de estadísticas guardadas, sin tabla separada de logros. Y las puntuaciones no son antifraude: un cliente web puede falsificar resultados. Para clasificaciones públicas hará falta validar los resultados en un servicio confiable.

## Solución de problemas

- `Could not find the function complete_arden_level_stats`: ejecuta el SQL de actualización y espera a que Supabase recargue su esquema; verifica los permisos de ejecución.
- `column total_relics does not exist`: ejecuta el SQL de actualización.
- Pantalla antigua: verifica que se publicó `sw.js` con la caché `arden-quest-pwa-v58-gamepad` (o superior).

## Monstruos y puzzles (v55)

- **Demonio:** embiste dos casillas; el aviso marca el recorrido. **Gólem:** guardia frontal; por la espalda recibe +1 de daño. **Espectro:** etéreo, solo recibe daño cuando ataca o está aturdido. **Cíclope:** invoca y dispara.
- **Élites (desde el nivel 2):** veloz (cian), acorazado (dorado) y volátil (rojo, explota al morir). Dan botín y cargas rúnicas.
- Un "!" sobre el monstruo avisa cuando te detecta.
- **Bloques:** 1 bloque (niveles 1-2), 2 (3-5) y 3 (6+). Siempre tienen solución; si un bloque queda atascado, la sala se reinicia.

## Reto diario (v56)

- Botón **⚡ RETO DIARIO** en el menú: el mismo laberinto para todos los jugadores cada día (semilla y nivel salen de la fecha UTC). Se puede reintentar sin límite; no altera tu progreso ni tus estadísticas.
- Puntuación = reliquias×100 + monstruos×20 + vidas×150 + bonus por rapidez. Se guarda la mejor del día y una racha de días consecutivos (en este dispositivo).
- Clasificación en línea: ejecuta `DAILY_RETO_SUPABASE.sql` en Supabase. Sin él el reto funciona igual, solo falta el top del día. Como el resto del ranking, no es antifraude.

## Red del cooperativo (v57)

- El anfitrión ya no reenvía todo en cada paquete: el mapa solo viaja cuando cambia un muro, los objetos y las salas solo si cambian (con reenvío de seguridad cada 4 s), la niebla como lista de casillas nuevas y los efectos (sonidos, partículas) agrupados en un solo mensaje.
- Medido con `node tests/coop-bandwidth.cjs` (mapa de 81×81): de ~52 KB/s a ~13 KB/s, y de 13 a 10 mensajes por segundo. Con la red lenta el estado se envía a menor frecuencia.
- `node tests/coop-simulation.cjs` verifica que el invitado ve exactamente el mismo mundo que el anfitrión.

## Mando (v58)

Se detecta cualquier mando compatible del navegador (Xbox, PlayStation, Switch Pro y similares). Conéctalo y pulsa cualquier botón para activarlo.

| Mando | Acción |
|---|---|
| Stick izquierdo / cruceta | Mover (y navegar menús) |
| A o RT | Atacar / aceptar |
| B o RB | Esquivar / volver o reanudar |
| X o LB | Escudo |
| Y o Back | Mapa (en el mapa: stick para arrastrar, LB/RB zoom) |
| Start | Pausa |

Vibra al golpear, al recibir daño y en las explosiones. Si el mando se desconecta jugando, la partida se pausa.
