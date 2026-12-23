# Canal estable
Esta rama sustituye el rastreador por uno que lee el progreso oficial y reproduce mediante los controles de Discord. La cola y los avisos de actualización están desactivados de inicio. No simula juegos, actividad, progreso ni canjes.

## Actualizaciones
En el panel, **Buscar actualización** consulta únicamente el endpoint público de GitHub Releases. La opción de avisos comprueba periódicamente el canal estable sin enviar credenciales. Se excluyen borradores y preversiones y se compara SemVer. Una publicación nueva abre su página de GitHub mediante una acción del usuario; nunca se ejecuta código descargado automáticamente.

## Publicación
No marcar esta compilación como estable antes de pasar CI y verificar una misión de vídeo real en Discord. Usar un tag SemVer estable y preparar paquetes/instaladores con sumas SHA-256 y notas de cambios. Las misiones de juego, móvil y consola requieren su actividad/dispositivo real.