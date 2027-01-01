# Rastreador para Gravecord (experimental)

Parche independiente para [Gravecord a2e9733](https://github.com/LoreanXavier/gravecord/tree/a2e9733bb0bd873e68beeaaa1e6752b513da9b02), bajo la licencia GPL del proyecto original. No modifica la instalación de Vesktop.

En Misiones, **Ver vídeo** abre el reproductor de Gravecord para el primer vídeo de escritorio aceptado, vigente y con recurso disponible. El botón vuelve a comprobar la misión al pulsarlo y evita abrir otro reproductor si ya hay uno abierto. El contador de recompensas usa su propio plazo de canje. Cada reproducción y cada canje requieren intervención manual.

## GhostQuest integrado

El icono verde de la barra inferior abre el panel con progreso confirmado, cuatro vistas de presentación, minimizar, cerrar y refrescar. La reproducción y el canje siguen siendo manuales. Se corrige el doble estilo hover del botón que ocasionaba un cierre de GPUI; el panel se oculta mientras hay un vídeo o CAPTCHA abierto.

El código combinado de esta revisión está en [pilahito/gravecord, rama ghostquest/native-es-0.7.1](https://github.com/pilahito/gravecord/tree/ghostquest/native-es-0.7.1). Incluye los parches de arranque en español y de compartir pantalla.

En Linux, si hay una instalación anterior de Pacman, comprueba que el lanzador habitual y el de GhostQuest apuntan al mismo ejecutable actualizado. La entrada de escritorio de usuario puede tener prioridad sobre la del sistema sin modificar el paquete. No se debe cerrar ningún juego ni eliminar la configuración de Discord.

## Comprobación en una copia limpia de Gravecord

Con los submódulos y dependencias de compilación preparados, desde la raíz de Gravecord ejecuta lo siguiente, ajustando la ruta al parche.

```bash
git apply --check /ruta/al/rastreador/gravecord/tracker.patch &&
git apply /ruta/al/rastreador/gravecord/tracker.patch &&
cargo test --locked -p dc-state quests:: &&
cargo check --locked --bin gravecord
```

Estas pruebas comprueban reglas locales y compilación. Para validar la reproducción hay que abrir una misión de vídeo de escritorio aceptada, comprobar imagen y sonido y contrastar el progreso tras volver a abrir Misiones en Discord. No se garantiza que Discord reconozca la reproducción de un cliente de terceros.

## Modo avanzado de vídeo (PC)

El parche incremental `video-advanced.patch` se aplica sobre la rama integrada del fork en el commit `6c3530e2`. Añade el minirreproductor visible (opcional, activado al iniciar; se puede desactivar), avisos, progreso confirmado por Discord y reproducción normal sin saltos. El CAPTCHA y el canje siguen siendo manuales. Las misiones exclusivamente móviles se identifican y no se suplantan desde PC.
