# Pantalla de arranque en español

Parche para la revisión a2e9733 de Gravecord, independiente del rastreador.

Traduce los 59 consejos integrados y los textos de la pantalla inicial, incluidos el título y los enlaces de asistencia. Conserva la animación, formato de texto y atajos. Las traducciones se compilan en el programa, de modo que no dependen de la descarga del catálogo.

Aplicar desde la raíz de Gravecord con `git apply --check /ruta/al/startup-es.patch` y después `git apply /ruta/al/startup-es.patch`.

Verificado: prueba Rust de las 59 entradas y sus atajos, aplicación a la revisión base y compilación local con `cargo build --locked --offline --bin gravecord`. Pendiente de comprobación visual en el siguiente inicio. Los textos personalizados de plugins o temas y otros avisos de red no cambian.
