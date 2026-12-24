/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";


import { seguimiento } from "./seguimiento";

export const langs = [
    { label: "Auto (Discord)", value: "auto" },
    { label: "Español (España)", value: "es", default: true },
    { label: "English", value: "en" },
    { label: "Português (Brasil)", value: "pt" }
] as const;
export const themes = [
    { label: "Discord", value: "discord", default: true },
    { label: "Azul Acero / Steel Blue", value: "steel" },
    { label: "Lila / Lilac", value: "lilac" }
] as const;

export const perfilesRitmo = [
    { label: "Sigiloso", value: "sigiloso" },
    { label: "Humano", value: "humano", default: true },
    { label: "Rápido", value: "rapido" }
] as const;

export const settings = definePluginSettings({
    avisarActualizaciones: {
        type: OptionType.BOOLEAN,
        description: "Avisar de versiones estables de GitHub (no instala nada automáticamente)",
        default: false
    },
    seguimientoPausado: {
        type: OptionType.BOOLEAN,
        description: "Pause tracking and notifications / Pausar el seguimiento y los avisos",
        default: false,
        onChange: (value: boolean) => seguimiento.cambiar(value)
    },
    lang: {
        type: OptionType.SELECT,
        description: "Language / Idioma",
        options: [...langs]
    },
    theme: {
        type: OptionType.SELECT,
        description: "Theme / Tema",
        options: [...themes]
    },
    perfilRitmo: {
        type: OptionType.SELECT,
        description: "Pacing profile for queue transitions / Perfil de ritmo para la cola",
        options: [...perfilesRitmo]
    },
    autoInscribir: {
        type: OptionType.BOOLEAN,
        description: "Automatically accept eligible desktop video quests via Discord's official button / Aceptar automáticamente misiones de vídeo elegibles usando el botón oficial",
        default: true
    },
    showChatButton: {
        type: OptionType.BOOLEAN,
        description: "Show the Quest button in the chat bar / Mostrar el botón de Quests en la barra del chat",
        default: true
    },
    notifyNew: {
        type: OptionType.BOOLEAN,
        description: "Notify when a new quest appears / Avisar cuando aparece una Quest nueva",
        default: true
    },
    autoOpenOnNew: {
        type: OptionType.BOOLEAN,
        description: "Open the Quest panel automatically when a new quest appears / Abrir automáticamente el panel oficial cuando aparece una Quest nueva",
        default: false
    },
    notifyExpiring: {
        type: OptionType.BOOLEAN,
        description: "Notify about quests about to expire / Avisar de Quests a punto de caducar",
        default: true
    },
    expiryHours: {
        type: OptionType.NUMBER,
        description: "Hours before expiry to warn / Horas antes de caducar para avisar",
        default: 24
    },
    notifyNearComplete: {
        type: OptionType.BOOLEAN,
        description: "Notify when a quest is almost complete / Avisar cuando una Quest está casi completa",
        default: true
    },
    nearCompletePercent: {
        type: OptionType.SLIDER,
        description: "Progress % that counts as 'almost complete' / % de progreso que cuenta como 'casi completa'",
        markers: [50, 60, 70, 80, 90, 95],
        default: 80,
        stickToMarkers: true
    },
    notifyClaimable: {
        type: OptionType.BOOLEAN,
        description: "Notify when a reward is ready to claim (you claim it yourself) / Avisar cuando puedes reclamar (lo reclamas tú)",
        default: true
    },
    notifyMobile: {
        type: OptionType.BOOLEAN,
        description:
            "Notify about mobile-only quests with a reminder to open them on your phone / Avisar de Quests que solo se " +
            "pueden hacer en el móvil, recordando abrirlas en el teléfono",
        default: true
    },
    questRoute: {
        type: OptionType.STRING,
        description: "Discord route for 'Open in Discord' / Ruta de Discord para 'Abrir en Discord'",
        default: "/quest-home"
    },
    logToConsole: {
        type: OptionType.BOOLEAN,
        description: "Log the quest list to the console (debug) / Volcar la lista en la consola (depuración)",
        default: false
    },

    showQuestPageOverlay: {
        type: OptionType.BOOLEAN,
        description:
            "Show a floating progress panel on Discord's Quests page (/quest-home) with every quest's percentage, reward " +
            "and time left. / Muestra un panel flotante con el progreso en la página de Misiones de Discord.",
        default: true
    },
    flotanteGlobal: {
        type: OptionType.BOOLEAN,
        description: "Mostrar el rastreador flotante en toda la aplicación de Discord",
        default: true
    },
    avisosSilenciados: {
        type: OptionType.BOOLEAN,
        description: "Silenciar los avisos del rastreador sin detener el seguimiento",
        default: false
    },
    overlayShowAll: {
        type: OptionType.BOOLEAN,
        description:
            "Also list in the floating panel the quests you have not started and the ones already claimed. Off by default: " +
            "it shows only in-progress quests and pending rewards, so the panel stays short. / Mostrar también en el panel " +
            "flotante las Quests sin empezar y las ya reclamadas. Apagado por defecto: solo muestra las que están en curso " +
            "y las recompensas pendientes, para que el panel quede compacto.",
        default: false
    },
    overlayOpacity: {
        type: OptionType.SLIDER,
        description: "Opacity of the floating panel (%) / Opacidad del panel flotante (%)",
        markers: [50, 70, 80, 90, 95, 100],
        default: 95,
        stickToMarkers: true
    },
    overlayHideWhenEmpty: {
        type: OptionType.BOOLEAN,
        description:
            "Hide the floating panel when there is nothing in progress or pending / Ocultar el panel flotante cuando no " +
            "hay nada en curso ni recompensas pendientes",
        default: true
    },
    proteccionPrivacidad: {
        type: OptionType.BOOLEAN,
        description: "Protección de privacidad: solo imágenes del CDN de Discord y confirmación de enlaces externos",
        default: true
    },
    guardarHistorial: {
        type: OptionType.BOOLEAN,
        description: "Guardar historial de recompensas localmente",
        default: true
    },
    externalLinksConfirm: {
        type: OptionType.BOOLEAN,
        description:
            "Ask before opening an external link in the system browser (the plugin never opens the browser by itself). / " +
            "Preguntar antes de abrir un enlace externo en el navegador (el plugin nunca abre el navegador por sí solo).",
        default: true
    }
});


export function alternarSeguimiento() {
    const next = !seguimiento.pausado();
    settings.store.seguimientoPausado = next;
    seguimiento.cambiar(next);
}
