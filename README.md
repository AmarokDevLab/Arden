# Arden: El Laberinto Vivo — v10

`index.html` abre **`juego.html`**. El laberinto anterior sigue completo como **modo clásico** (`arden_el_caballero_pwa.html`), con su cooperativo, ranking y reto diario; las invitaciones `?sala=` siguen abriendo el clásico.

- **Laberinto vivo:** cada piso es un laberinto procedural con niebla y mapa (M). Reúne las llaves (3 + mundo) y abre la Gran Puerta. **Cada llave mueve los muros**, sin romper nunca la conexión.
- **Cámaras dentro del laberinto:** monstruos, sala de flechas, acertijo de runas en orden y acertijo de bloques sobre placas; dan llaves y cofres. Trampas de pinchos en los pasillos.
- **Luz y corazones:** el farol alumbra alrededor y lo gastan las armas mágicas; se recarga en braseros. Corazones y escudos en lugar de barras; las flores curan.
- **Héroes con diseño propio (pixel art animado):** Arden (caballero, Torbellino), Salomé (exploradora con arco, Eco), Ethan (mago, Paso etéreo a través de muros) y Hayley (pícara con dagas, Señuelo).
- **Monstruos del clásico:** guardián con escudo frontal, espectro etéreo, demonio que embiste, cazador; élites. Guardián de mundo en cada X-5.
- **Armas y runas:** 14 armas dibujadas a mano en 3 niveles; tras cada laberinto grabas una runa (fuego, escarcha, eco, tormenta, filo, vigilia, presteza; máx. 3). Bendiciones tras cada guardián.
- **Santuario:** las reliquias desbloquean héroes y mejoras permanentes.
- **Código:** módulos ES en `src/` sin compilación (`game`, `dungeon`, `render`, `art`, `ui`, `input`, `audio`, `data`). Física a 60 Hz fija.

Pruebas: `node tests/dungeon-simulation.mjs` (además de las del cooperativo clásico). Para probar en local hace falta un servidor (`python -m http.server 8123`): los módulos no cargan con `file://`.

---

# Arden: El Laberinto Arcano — v8 · Cooperativo, UX/UI y endurecimiento

## Novedades de la v8

**Orden de los scripts SQL** (Supabase → SQL Editor): base de tablas → `ACTUALIZACION_SUPABASE_ARDEN.sql` → `MENU_Y_RANKING_SUPABASE.sql` → **`ENDURECIMIENTO_SUPABASE.sql`** (nuevo, idempotente). Este último quita la escritura directa en `player_progress`/`level_history` (antes cualquiera podía ponerse niveles falsos desde la API), valida límites y tiempos mínimos y frena las muertes en ráfaga. El juego sigue funcionando si aún no lo ejecutas.

- **Cooperativo:** el mapa solo viaja cuando cambia (el estado ligero es unas 10 veces menor), enemigos y disparos se interpolan en el invitado, el anfitrión comparte avisos, sonidos y partículas, **revivir** al compañero (completa una sala o recoge una flor/cofre), **pings** (`P` o botón ◎), indicador del compañero fuera de pantalla, corazones y calidad de red en el HUD, enlace de invitación (`?sala=…`), P2 con tinte propio y tiempo de espera de 25 s sin cortar por un parpadeo de red.
- **Diseño:** luz de antorcha y niebla por bioma, partículas ambientales, sombras de muros, objetos con brillo y animación, farolas con llama, barra de habilidades con recarga radial (escritorio) y también en los botones táctiles, barra de jefe con fase al 50 %, minimapa en pantalla, números de daño, combos y partículas, temblor y destello de daño, avisos por gravedad, menús con animaciones. Respeta `prefers-reduced-motion`.
- **Sonido:** motor propio con compresor y buses separados de música y efectos (volúmenes en **Pausa → AUDIO**, se guardan), 20 efectos sintetizados y latido con una sola vida.
- **Seguridad y mantenimiento:** política de seguridad de contenido (CSP), estadísticas pintadas sin `innerHTML`, mensajes de error corregidos, imágenes de portada en JPEG (de ~4.9 MB a ~0.6 MB; los PNG originales siguen en `assets/` y puedes borrarlos), service worker con revalidación en segundo plano.
- **Pendiente recomendado:** añadir `integrity` (SRI) al script de `supabase-js`, o servirlo desde el propio repositorio, y validar las partidas en una Edge Function si el ranking pasa a ser competitivo.

Pruebas: `node tests/coop-simulation.cjs` y `node tests/rooms-simulation.cjs`.

---

# Versión anterior (v7) · Menú y ranking

## Publicación en GitHub Pages

1. Descarga el ZIP y coloca **el contenido de la carpeta**, no la carpeta en sí, en la raíz del repositorio configurado para Pages.
2. Mantén `assets/`, `icons/`, `manifest.webmanifest` y `sw.js` con sus rutas.
3. Ejecuta `MENU_Y_RANKING_SUPABASE.sql` **en el SQL Editor de tu proyecto de Supabase**. Requiere los scripts de base y estadísticas de versiones previas.
4. Reemplaza `arden_el_caballero_pwa.html` y los demás archivos del ZIP. Después recarga GitHub Pages o cierra y reabre la PWA para actualizar la caché.

## Menú principal

- **Continuar:** comienza el último nivel desbloqueado guardado en Supabase; no restaura una partida abandonada a mitad del laberinto.
- **Nueva partida:** muestra una confirmación y, si aceptas, elimina los niveles desbloqueados, su historial y las estadísticas de esa cuenta. La cuenta de acceso y el alias de ranking permanecen.
- **Ranking de jugadores:** muestra hasta 100 aventureros, ordenados por niveles completados, jefes derrotados y reliquias. En empate se utiliza el mejor tiempo. No se muestran correos electrónicos.

## Privacidad del ranking

En la pantalla de ranking, cada jugador define un alias (3–18 caracteres) y activa voluntariamente **«Quiero aparecer públicamente en el ranking»**. La opción viene desactivada. Hasta que alguien se inscriba, la tabla puede aparecer vacía.

**Importante:** las estadísticas actuales proceden del navegador. Esta clasificación es recreativa/de desarrollo, no un ranking competitivo antifraude: una persona con conocimientos técnicos podría manipular sus resultados desde el cliente. Para una competición real hacen falta validaciones en un servidor confiable.

## Base de datos

Esta versión **sí requiere ejecutar un SQL nuevo**. No elimina ni cambia niveles al aplicar el SQL. La función de *Nueva partida* sí borra los datos de la aventura individual, previa confirmación en la interfaz.

Si los jugadores aún no ejecutaron la actualización de estadísticas `ACTUALIZACION_SUPABASE_ARDEN.sql`, aplícala antes de `MENU_Y_RANKING_SUPABASE.sql`.
