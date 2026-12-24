# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[SemVer](https://semver.org/lang/es/).

## Próxima versión

- **Nueva marca visible `GhostQuest`** (en `es`, `en`, `pt`, documentación e instaladores), manteniendo el identificador interno `RastreadorDeQuests`, la carpeta `questTracker`, las claves de almacenamiento, los prefijos CSS `.vc-qt-*` y la URL del repositorio para conservar ajustes e historial.
- Flujo secuencial en un clic con nuevo módulo `src/ritmoHumano.ts`: perfiles `sigiloso`, `humano` (por defecto) y `rapido`, pausas acampanadas entre fases, jitter que respeta el mínimo, descansos breves cada 2–3 misiones, auto-inscripción oficial opcional (`autoInscribir`), manejo de `429` / `Retry-After` con margen extra, backoff exponencial con jitter y cancelación limpia con `AbortController` (sin simulación ni *heartbeats* ficticios).
- Renovación de la interfaz en `QuestPanel.tsx`: cabecera unificada con botón único **Iniciar todo / Detener**, selector en cápsula de perfil bloqueado mientras la cola está activa, estado en vivo con cuenta atrás tabular, insignias (*Activa*, *En cola*, *Completada*, *Omitida*), botón **Omitir**, tiempo estimado restante y acordeón para misiones completadas o caducadas.
- Píldora flotante compacta por defecto en `QuestOverlay.ts` (expandible al hacer clic, con progreso/cuenta atrás y botón rápido de inicio o parada), protección frente a repintados durante el clic/arrastre y limpieza de temporizadores al desmontar.
- Estados visuales en `RadarIcon.tsx` (`reposo`, `ejecutando`, `pausa_humana`, `completado`), estilos refactorizados en `style.css` con variables nativas de Discord, `tabular-nums` y `prefers-reduced-motion`, y traducciones completas en `es`, `en` y `pt`.
- Actualización del manifiesto e integración en `instalador-rust` para incluir `ritmoHumano.ts` y `ritmoHumano.test.mjs`, y ampliación de la suite de pruebas (`ritmoHumano.test.mjs`, `cola.test.mjs`, `acciones.test.mjs` y `tests/auto.test.mjs`).
- Instalador Rust multiplataforma con detección de instalación, copia de seguridad y compilación opcional.
- Automatización siempre desactivada al abrir Discord; no reanuda una sesión anterior.
- Reproductor de anuncios disponible también en las Quests de vídeo de escritorio: controles reproducir/pausar y aviso de error de reproducción.
- Historial preserva las fechas de finalización y canje al recibir actualizaciones parciales.
- Evita temporizadores del rastreador al detener el plugin y evita preparar PiP al apagar el motor.

## [2.4.1] — 2026-11-17

### Añadido

- Botón **“▶ Ver anuncio aquí”** en las Quests solo-móvil: reproduce el vídeo en el recuadro flotante del PC
  (solo visualización; el progreso sigue contando desde el teléfono). Si el vídeo flotante está desactivado,
  avisa y no abre nada.

## [2.4.0] — 2026-11-17

### Más opciones en Ajustes

- **`notifyMobile`**: activar o desactivar los avisos de Quests que solo se hacen en el móvil.
- **`autoSessionLimit`**: freno de seguridad; para la automatización tras X minutos (0 = sin límite).
- **`autoStopAfterQuests`**: para tras completar X Quests en la sesión (0 = sin límite). Se resetea al volver
  a activar.
- **`videoVolume`**: volumen del vídeo flotante cuando el sonido está activado.
- **`overlayOpacity`**: opacidad del panel flotante (50–100 %).
- **`overlayHideWhenEmpty`**: oculta el panel flotante cuando no hay nada en curso ni recompensas pendientes.

## [2.3.6] — 2026-11-02

### Fluidez

- **Arrastrar y redimensionar** el panel flotante va por frames (`requestAnimationFrame`): ya no repinta en
  cada píxel del ratón; al soltar guarda la posición/tamaño y repinta una sola vez.
- Las listas largas usan **`content-visibility: auto`** (tarjetas del panel y filas del panel flotante):
  Discord solo pinta lo que está en pantalla.
- El panel **agrupa los eventos del store** (250 ms) para no re-renderizar varias veces seguidas.
- El panel flotante se aísla con **`contain: layout paint`** para que sus cambios no recompongan la página.
- Probado el arrastre y el redimensionado tras el cambio (mueve y cambia el ancho correctamente).

## [2.3.5] — 2026-10-31

### Instalación automática

- El instalador **se autolimpia**: borra la carpeta temporal de descarga al terminar, también si falla.
  `-KeepTemp` la conserva para depurar.
- Nuevo **`actualizar.bat`**: actualización en un clic (descarga la última release, compila, inyecta y
  reinicia Discord).
- `install.ps1` sirve igual para instalar y para **actualizar**: siempre coge la última release y deja todo
  listo sin intervención.

## [2.3.4] — 2026-10-31

### Instalación en un clic

- **`install.bat` ahora es un instalador de un clic**: comprueba/instala Git y Node (winget), encuentra o
  clona Vencord, prepara el pnpm que fija Vencord, compila, **inyecta Vencord sin preguntas** y **reinicia
  Discord**. Opciones: `-VencordDir`, `-NoBuild`, `-DryRun`, `-NoRestart`.
- Nuevo **`install.ps1`**: instalación sin descargar el ZIP con una sola línea de PowerShell:
  `irm https://raw.githubusercontent.com/pilahito/rastreador-de-quests/main/install.ps1 | iex`
  (descarga la última release, la instala y reinicia Discord).
- La inyección usa el CLI oficial (`node scripts/runInstaller.mjs -- -install -branch auto`), sin menús.
- Mensajes del instalador en UTF-8 y detección de stderr de pnpm (PowerShell 5.1 ya no aborta a mitad).
- Probado de principio a fin en Windows: compila, inyecta y reinicia Discord.

## [2.3.3] — 2026-10-31

### Mejoras para Quests de móvil

- Nuevo módulo **`src/platform.ts`**: clasificación única de cada Quest (escritorio / móvil / consola /
  mixta). Lo usan el panel, el panel flotante y el motor, así no hay reglas duplicadas ni riesgo de tratar
  una Quest de móvil como de escritorio.
- **Panel: filtro “Plataforma”** con chips *Todas · 📱 Móvil · 🎮 Consola*, para encontrar de un vistazo las
  Quests que hay que hacer en el teléfono o la consola.
- **QR de móvil más robusto**: reconoce el botón “Ver en el móvil” en más idiomas y lo desplaza a la vista
  antes de pulsarlo.
- **+3 pruebas** para la clasificación de plataforma (18 en total).

## [2.3.2] — 2026-10-18

### Seguridad

- **Vídeo solo desde CDN de Discord**: `showQuestVideo` valida que la URL sea `https` de
  `cdn.discordapp.com`, `media.discordapp.net`, `discord.com` o `discord.media`; cualquier otra se ignora.
- **Solo https**: la comprobación de URLs ya no acepta `http`.
- **Parada de seguridad**: si fallan **5 Quests seguidas**, la automatización se detiene sola y avisa.
- Nuevo **`SECURITY.md`** con modelo de amenaza, superficies reales, qué no hace y cómo reportar problemas.
- Cada release adjunta **`SHA256SUMS.txt`** para verificar el ZIP y las capturas.

## [2.3.1] — 2026-10-18

### Corregido

- Cabecera del panel flotante: con el panel estrecho, el botón “Abrir panel” pasa a icono y el título se
  recorta con puntos suspensivos, así ya no se sale del panel.

### Documentación

- **Capturas** del panel de Quests y del modo automático en el README (recortadas al plugin, sin datos
  personales) y adjuntas a la release.

## [2.3.0] — 2026-10-18

### Añadido

- **Ritmo rápido** (`autoFastPacing`, apagado por defecto): mantiene las pausas del ritmo humano pero las
  acorta al ~40 %. Afecta a la espera inicial, el hueco entre Quests, el intervalo del vídeo, la espera antes
  de reclamar y el tiempo extra que se deja el juego abierto. Termina las Quests bastante antes.

## [2.2.9] — 2026-10-18

### Añadido

- Botón **“📱 Ver QR en el móvil”** en las Quests solo-móvil del panel: pulsa el botón oficial de Discord
  (“Ver en el móvil”) y muestra **su QR** para escanearlo con el teléfono. Es solo navegación/UI: el progreso
  lo sigue validando la app móvil, sin emular ni falsear nada.
- Si no encuentra el botón en la página, avisa de que abras la Quest en Misiones y lo pulses allí.

## [2.2.8] — 2026-10-18

### Añadido / Cambiado

- **Panel flotante compacto**: por defecto solo muestra las Quests **en curso** y las **recompensas
  pendientes**; las no empezadas y las reclamadas se ocultan. Ajuste `overlayShowAll` para verlas todas.
- El panel flotante marca las Quests de móvil con etiqueta **“Móvil”** y el texto **“Hazla en el móvil”**.
- En el panel, botones **“Marcar todas”** y **“Quitar todas”** para el selector Todas/Seleccionadas.

## [2.2.7] — 2026-10-18

### Añadido

- **Aviso para Quests solo-móvil**: cuando aparece una Quest que solo valida la app de Discord del teléfono
  (p. ej. Royal Match “Ver en el móvil”), el plugin manda **una notificación** recordando abrirla en el móvil.
  No se automatiza (exigiría simular el cliente móvil).
- El motor **descarta esas Quests de entrada** en la cola, así no pierde una vuelta intentándolas.

## [2.2.6] — 2026-10-18

### Añadido

- **Reintentos automáticos** (`autoRetry`, activado): si una Quest falla por algo temporal (red, latido,
  tiempo de espera) se reintenta hasta 2 veces con 2–5 minutos de espera; los fallos permanentes no.
- **Reclamo de recompensas pendientes**: en cada vuelta (cada 30 s) se reclama una recompensa completada que
  se hubiera quedado sin reclamar, si `autoClaimRewards` está activo. Si falla (captcha), no entra en bucle.

## [2.2.5] — 2026-10-18

### Corregido

- El recuadro flotante del vídeo ya **no se queda abierto con el texto “Aquí saldrá el vídeo de la Quest”**:
  empieza oculto y solo aparece cuando hay un vídeo reproduciéndose; al terminar la Quest de vídeo se vuelve
  a ocultar. Antes parecía que se había quedado congelado.
- El progreso real se sigue actualizando por latidos (≈1 % cada 9 s en Quests de juego).

## [2.2.4] — 2026-10-18

### Corregido

- Las Quests que **solo se pueden completar en el móvil** (p. ej. `WATCH_VIDEO_ON_MOBILE`) ya no se intentan
  automatizar: el motor las bloquea y el panel las etiqueta como “Solo se puede hacer desde el móvil”. El
  plugin nunca simula el cliente móvil.
- Las de **consola** muestran su etiqueta y no ofrecen el botón **Auto**.
- Reparada la codificación de algunos textos internos (tildes, flechas y guiones) que se habían doble-codificado.

## [2.2.3] — 2026-10-18

### Rendimiento

- El panel flotante **ya no lee `document.body.innerText`** en cada comprobación de ruta: eso obligaba a
  Discord a recalcular el layout de toda la página cada 800 ms y era el mayor coste del plugin.
- El panel se refresca **cada 5 s** (antes 2 s), **no hace nada con la ventana minimizada** y agrupa los
  eventos del store con un pequeño debounce.
- El repintado usa un **hash barato** en vez de `JSON.stringify` de todas las Quests.
- Un solo listener de `resize` (antes se acumulaba uno por cada visita a Misiones).
- La persistencia de avisos solo escribe en `DataStore` **cuando algo cambia** de verdad.

## [2.2.2] — 2026-10-18

### Cambiado

- El plugin ya **no abre el navegador** salvo que pulses un enlace externo y **confirmes** el aviso
  (`externalLinksConfirm`, activado por defecto). Evita ventanas de Brave/Chrome inesperadas.
- Se ha quitado el botón “Ver vídeo (navegador)”; el vídeo de la Quest ya se ve en el recuadro flotante del
  plugin, así que no hace falta abrir nada fuera.

## [2.2.1] — 2026-10-18

### Corregido

- El panel flotante se adapta a su ancho: al estrecharlo, las filas pasan a un diseño de dos líneas
  (nombre / % y estado / recompensa y tiempo) en vez de recortarse. Ancho mínimo 300 px.
- El asa de la esquina para ensanchar/estrechar es más visible y el panel se vuelve a componer al cambiar
  de ancho.

## [2.2.0] — 2026-10-18

### Añadido

- **Selector Todas / Seleccionadas** (`autoScope`) en el panel: automatiza todas las Quests permitidas o
  solo las que marques con **☆** en su tarjeta. La selección se guarda en `DataStore`.
- Modo seleccionadas con aviso si no hay ninguna marcada; el panel muestra cuántas llevas.

### Corregido

- El motor ya no encadena Quests que no estén en la selección cuando se usa ese modo (las manuales con
  **▶ Auto** siguen funcionando igual).

## [2.1.0] — 2026-10-18

### Añadido

- **Panel flotante en la página de Misiones** (`/quest-home`): progreso de todas las Quests con %, recompensa,
  tiempo y estado; se arrastra por la cabecera, se ensancha por la esquina, se minimiza/maximiza y permite
  detener o activar la automatización. Recuerda posición y tamaño.
- **Porcentaje de la tarea actual en la cabecera** (visible también minimizado), que sube con el progreso real.
- **Vídeo real de la Quest en recuadro flotante**, silenciado por defecto con botón **🔇/🔊**; al hacer clic
  fuera salta a **ventana flotante PiP** (encima de todo, sin pausa, sin bloquear el ratón) y se reanuda solo
  si se pausa. Ajustes `autoVideoPip` y `autoVideoSound`.
- **Ritmo humano** (`autoHumanPacing`): pausas antes de cada acción, huecos entre Quests, deja el juego
  abierto un rato más al terminar y espera antes de reclamar.
- Ajuste `showQuestPageOverlay` para ocultar el panel de Misiones.

### Corregido

- Las URLs de vídeo de las Quests llegan como ruta relativa del CDN y no se resolvían: ahora se convierten
  a `https://cdn.discordapp.com/...` y el vídeo flotante puede reproducirlas.
- El panel flotante respeta el tamaño de la ventana y no recorta su contenido ni el asa de redimensionado.

## [2.0.0] — 2026-10-18

### Añadido

- **Modo automático opcional** (apagado por defecto): acepta la Quest, la completa una cada vez y puede
  reclamar la recompensa. Tipos soportados: ver vídeo, jugar en escritorio, actividad y, como intento,
  stream.
- **Aviso de riesgo** en un modal de Vencord antes de activar nada, y ajuste `autoConsent` como
  consentimiento explícito.
- **Pestaña ⚙️ Automático** en el panel: estado, tarea actual, cola, registro con hora y limpieza del registro.
- **Botones por Quest**: `▶ Auto` (completa solo esa), `Reclamar` y `Quitar` de la cola.
- **Spoof de juego** parcheando en caliente `RunningGameStore` (y restaurándolo al terminar) para que
  Discord mande sus propios heartbeats.
- **Spoof de stream** (`ApplicationStreamingStore`) como último recurso, informando si Discord exige un
  Go Live real.
- **Ocultar "Jugando X"** mientras dura el spoof, restaurando el ajuste de Discord y reparándolo en la
  siguiente carga si Discord se cerró de golpe.
- **Parada automática** si la cuenta tiene una suspensión de Quests (`questAccessSuspendedUntil`).
- Comando `/questauto` y acción en Vencord Toolbox para activar/detener el modo automático.
- **Lógica pura testeable** (`src/auto/pure.ts`) con 15 pruebas en `node --test` y CI de GitHub Actions.
- README reescrito en español, este CHANGELOG y `THIRD_PARTY_NOTICES.md`.

### Cambiado

- **Nombre del plugin**: `QuestTracker` → **`RastreadorDeQuests`** (y términos de búsqueda en español).
  Al actualizar desde la 1.x el plugin vuelve a estar desactivado y sus ajustes empiezan de cero; el
  historial local se conserva.
- **Instaladores**: ahora copian toda la carpeta `src/` (incluida `src/auto/`). La versión anterior solo
  copiaba archivos de primer nivel y habría roto el plugin.
- **Empaquetado**: el ZIP de release incluye las subcarpetas de `src/` y el CHANGELOG.

### Seguridad y límites

- Nunca se saltan captchas, no se pide OAuth, no se lee ni envía el token y no se automatizan logros
  dentro de actividades ni tareas de consola/móvil.
- Auto-reclamar está apagado por defecto: reclamar sigue siendo decisión del usuario.
- Todo lo simulado se limpia al detener, al descargar el plugin o al arrancar tras un cierre sucio.

## [1.1.0]

- Panel de Quests con progreso real, búsqueda, filtros y orden.
- Avisos de Quest nueva, por caducar, casi completa y reclamable.
- Historial local de Quests completadas y reclamadas.
- Instaladores para Windows, macOS y Linux (`install.bat`, scripts de consola).
- Interfaz bilingüe español/inglés.

## [1.0.0]

- Versión inicial: rastreador de Quests de solo lectura (panel y detección tolerante del store).
