# Mejora opcional de retransmisiones en Gravecord 0.7.1

Parche para la revisión a2e9733 de Gravecord. Independiente del rastreador de misiones.

- Selector nativo con instrucciones en español y botón de calidad visible.
- Conserva el consentimiento de Wayland y utiliza la vista previa real autorizada mediante PipeWire.
- Acepta fotogramas negros válidos; ante ausencia de imagen, informa y reintenta.
- No inicia la retransmisión desde el selector hasta recibir una imagen.
- Traducción de los controles de audio.

Desde la raíz de Gravecord, ejecutar `git apply --check /ruta/al/share-picker.patch` y luego `git apply /ruta/al/share-picker.patch`.

Verificado: aplicación del parche a la fuente base y compilación local con `cargo build --locked --offline --bin gravecord`. Pendiente: prueba de retransmisión en una llamada real autorizada. No elimina el selector del sistema.
