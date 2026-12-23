# Rastreador de quests — preversión 2.5.0
Plugin comunitario para Vencord y Vesktop. Muestra misiones, progreso real, historial local, avisos y controles de reproducción oficiales. Las recompensas las reclama el usuario.

- Cola de vídeos de PC previamente aceptados; solo avanza si Discord confirma el progreso.
- Panel flotante compacto, segundo monitor y selección individual de anuncios.
- Las misiones exclusivas de móvil/consola requieren el dispositivo correspondiente.
- **Buscar actualización** consulta GitHub Releases y permite abrir la versión estable. Avisos periódicos opcionales, desactivados por defecto.
- No se ejecutan actualizaciones descargadas automáticamente ni se falsifica actividad.

## Compilación
Clona una revisión compatible de Vencord, copia `src/` a `src/userplugins/questTracker/`, instala sus dependencias con pnpm y ejecuta las pruebas y la compilación. El instalador Rust está en `instalador-rust/`. Revisa [CANAL-ESTABLE.md](CANAL-ESTABLE.md) antes de publicar una versión.
