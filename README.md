# Rastreador de Quests · Seguimiento real

Edición para **Vencord y Vesktop**. Consulta el progreso registrado por Discord, avisa de nuevas misiones y recompensas disponibles y conserva un historial local. Incluye ajustes de idioma (Español de España, English, Português do Brasil) y tema (Discord, Azul Acero y Lila). No simula actividad ni reclama recompensas.

## Instalar o actualizar en Linux

Necesitas una **copia del código fuente de Vencord**, no la carpeta de la aplicación instalada. Consulta los [requisitos de Vencord](https://docs.vencord.dev/installing/) para preparar esa copia. El instalador solo copia archivos del rastreador al proyecto elegido; no usa sudo, no descarga nada y no cambia tu sesión de Discord.

Si bajas el instalador de la publicación, abre la terminal en la carpeta donde lo has extraído:

```sh
./rastreador-instalar estado --vencord "$HOME/Vencord"
./rastreador-instalar instalar --vencord "$HOME/Vencord"
```

Cambia `$HOME/Vencord` por la ruta real de tu copia. Si ya hay una versión del rastreador, usa `actualizar` en lugar de `instalar`; así se guarda una copia anterior sin perder tus preferencias ni el historial.

A continuación, dentro de tu copia de Vencord:

```sh
pnpm install --frozen-lockfile
pnpm build
```

- **Vesktop:** en sus ajustes de desarrollador selecciona la carpeta `dist` recién compilada. Si es Flatpak, esa carpeta debe ser accesible desde su aislamiento, según la [guía de Vencord](https://docs.vencord.dev/installing/#installing-your-custom-build).
- **Discord Desktop:** si utilizas el cliente oficial, usa el instalador de Vencord de su guía (`pnpm inject`) con tu compilación personalizada.
- Reinicia el cliente, activa **RastreadorDeQuests** en Ajustes → Vencord → Plugins y abre el panel con el trofeo, si está habilitado.

## Compilar y comprobar

```sh
cargo build --locked --release --manifest-path instalador-rust/Cargo.toml
cargo test --locked --manifest-path instalador-rust/Cargo.toml
node --test solo-seguimiento/*.test.mjs
```

El instalador es Rust. El plugin es TypeScript para que Vencord pueda cargarlo. Esta edición corrige la pérdida de fechas de finalización y canje al recibir actualizaciones parciales. El historial y la configuración no se migran entre clientes. GPL-3.0-or-later.
