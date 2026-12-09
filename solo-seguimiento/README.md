# Rastreador de Quests · solo seguimiento

Variante local basada en el commit `4635600` de pilahito/rastreador-de-quests.
Lee el progreso que ya refleja Discord; incluye panel, comandos, avisos e historial local. No acepta, simula ni reclama misiones.

- Idioma persistente: Automático (Discord), Español (España), English, Português (Brasil).
- Tema persistente: Discord, Azul Acero y Lila. Cambia únicamente los acentos del rastreador.
- Para compilar: copia los archivos fuente en `src/userplugins/questTracker` de Vencord y ejecuta `pnpm install --frozen-lockfile`, `pnpm test:ts` y `pnpm buildStandalone`. Verificado con Vencord `d2ca11f` y pnpm `12.15.0`.
- En Vesktop: configura la ubicación personalizada de Vencord, reinicia Vesktop y activa **RastreadorDeQuests** en Ajustes → Vencord → Plugins. Para volver a la versión de serie, borra la ruta personalizada y reinicia Vesktop.
- Verificación de idiomas: `node --test i18n.test.mjs` en la carpeta de este paquete.
