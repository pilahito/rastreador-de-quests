# GhostQuest — preversión 2.5.0

<!-- GHOSTQUEST-AUTO-POLICY:START -->
## Automatización bajo responsabilidad del usuario

**GhostQuest** permite automatizar el flujo de misiones (cola secuencial en un clic, vídeos de PC/móvil y apoyo por consola) **bajo el riesgo exclusivo del usuario**.

> **Aviso importante:** desde agosto de 2026 Discord puede restringir o suspender el acceso a *Quests* si detecta automatización o progreso no orgánico. Cada usuario decide qué funciones activar y qué perfil utilizar bajo su propia responsabilidad.

### Perfiles de ritmo mejorados (Sigilo, Humano y Rápido)

| Perfil | Velocidad | Intervalo de reporte (campana) | Pausa entre misiones | Descanso humano | Uso recomendado |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Sigiloso** | 1x real estricto | 7–12 s | 12–25 s | 45–90 s cada 2 misiones | Mínima huella y máximo parecido a uso orgánico |
| **Humano** *(defecto)* | 1x real estricto | 5–9 s | 5–12 s | 20–40 s cada 3 misiones | Equilibrio entre naturalidad y fluidez diaria |
| **Rápido** | Hasta 3x acotado | 2–4 s | 2–4 s | Sin descansos largos | Pruebas puntuales o sesiones rápidas (mayor riesgo) |

### Compatibilidad por tipo de misión y cliente

- **Vídeos de escritorio y móvil (`WATCH_VIDEO` / `WATCH_VIDEO_ON_MOBILE`):** compatibles en Vesktop y en Discord Desktop.
- **Actividades (`PLAY_ACTIVITY`):** compatibles en Vesktop y en Discord Desktop.
- **Juegos de escritorio (`PLAY_ON_DESKTOP`):** requieren el **cliente oficial de Discord Desktop** (Discord responde `HTTP 401 / 40001` a los heartbeats de juego enviados desde sesiones web o Vesktop).
<!-- GHOSTQUEST-AUTO-POLICY:END -->

Plugin comunitario para **Vencord** y **Vesktop** (antes *Rastreador de Quests*). Muestra tus misiones de Discord, progreso real, historial local, avisos y una cola secuencial sobre los controles oficiales. Las recompensas las reclama siempre el usuario.

- **Flujo en un clic con ritmo humano (`src/ritmoHumano.ts`)**: tres perfiles (`sigiloso`, `humano` por defecto y `rapido`), pausas acampanadas entre fases, descansos breves cada 2–3 misiones, manejo de `429` / `Retry-After` y cancelación limpia con `AbortController`.
- **Auto-inscripción oficial opcional**: prioriza misiones ya inscritas con progreso parcial y acepta nuevas elegibles usando el botón oficial de Discord.
- **Píldora flotante compacta**: muestra estado, progreso o cuenta atrás y parada rápida; se expande al hacer clic y respeta los temas de Discord.
- **Compatibilidad garantizada**: mantiene el identificador interno (`RastreadorDeQuests`), la carpeta `questTracker`, los ajustes guardados y el historial local.
- **Instalador Rust multiplataforma** en `instalador-rust/` y **Buscar actualización** contra GitHub Releases (canal estable, avisos opcionales desactivados por defecto).

No se ejecutan actualizaciones descargadas automáticamente ni se falsifica actividad.

## Compilación
Clona una revisión compatible de Vencord, copia `src/` a `src/userplugins/questTracker/`, instala sus dependencias con pnpm y ejecuta las pruebas y la compilación. Revisa [CANAL-ESTABLE.md](CANAL-ESTABLE.md) antes de publicar una versión.
