# GhostQuest — preversión 2.5.0

Plugin comunitario para **Vencord** y **Vesktop** (antes *Rastreador de Quests*). Muestra tus misiones de Discord, progreso real, historial local, avisos y una cola secuencial sobre los controles oficiales. Las recompensas las reclama siempre el usuario.

- **Flujo en un clic con ritmo humano (`src/ritmoHumano.ts`)**: tres perfiles (`sigiloso`, `humano` por defecto y `rapido`), pausas acampanadas entre fases, descansos breves cada 2–3 misiones, manejo de `429` / `Retry-After` y cancelación limpia con `AbortController`.
- **Auto-inscripción oficial opcional**: prioriza misiones ya inscritas con progreso parcial y acepta nuevas elegibles usando el botón oficial de Discord.
- **Píldora flotante compacta**: muestra estado, progreso o cuenta atrás y parada rápida; se expande al hacer clic y respeta los temas de Discord.
- **Compatibilidad garantizada**: mantiene el identificador interno (`RastreadorDeQuests`), la carpeta `questTracker`, los ajustes guardados y el historial local.
- **Instalador Rust multiplataforma** en `instalador-rust/` y **Buscar actualización** contra GitHub Releases (canal estable, avisos opcionales desactivados por defecto).

No se ejecutan actualizaciones descargadas automáticamente ni se falsifica actividad.

## Compilación
Clona una revisión compatible de Vencord, copia `src/` a `src/userplugins/questTracker/`, instala sus dependencias con pnpm y ejecuta las pruebas y la compilación. Revisa [CANAL-ESTABLE.md](CANAL-ESTABLE.md) antes de publicar una versión.
