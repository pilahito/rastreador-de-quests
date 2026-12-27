/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * QuestTracker — accesos rápidos que SOLO navegan / shortcuts that ONLY navigate.
 * No aceptan, no completan ni reclaman nada. / They never accept, complete or claim anything.
 */

import { closeAllModals, NavigationRouter, SettingsRouter, showToast } from "@webpack/common";

import { destinoHttps, esAccionAceptar, esAccionVideo, esVideoDecorativo, idAssetMision, tituloMision, normalizar, puedeAbrirVideo, siguienteVideo, siguienteJuego, permitePip } from "./acciones";
import { t } from "./i18n";
import type { QuestInfo } from "./quests";
import { settings } from "./settings";
import { logger } from "./store";

/** Opens Discord's own Quests page so YOU can do the quest. */
export function openQuestsInDiscord(route = "/quest-home") {
    try {
        closeAllModals();
    } catch { /* ignore */ }

    try {
        NavigationRouter.transitionTo(route);
        return;
    } catch (e) {
        logger.warn("Quest route failed, falling back to settings", e);
    }

    // Older clients kept Quests in User Settings / clientes antiguos: Quests en Ajustes
    for (const target of ["inventory_panel", "Inventory", "quests"]) {
        try {
            void SettingsRouter.openUserSettings(target);
            return;
        } catch { /* try next */ }
    }
    showToast({ text: "Discord → Quests" });
}

const MOBILE_BUTTON_RE = new RegExp([
    "ver en el m[oó]vil", // es
    "view on mobile", // en
    "voir sur mobile", // fr
    "auf dem handy", "auf dem mobil", // de
    "apri sul telefono", // it
    "abrir no celular", "ver no celular", // pt
    "op de mobiel", // nl
    "na telefonie", "w telefonie", // pl
    "telefonda aç", // tr
    "на телефоне", // ru
    "na mobilu", // cs/sk
    "mobilen" // da/no/sv fallback
].join("|"), "i");

/**
 * Pulsa el botón oficial «Ver en el móvil» de Discord para que muestre SU QR.
 * Es solo navegación/UI: no completa ni acredita nada.
 */
export function openMobileQuestQR(): void {
    const findAndClick = (): boolean => {
        const nodes = document.querySelectorAll<HTMLElement>("button, a, [role='button']");
        for (const node of Array.from(nodes)) {
            const text = (node.textContent ?? "").trim();
            if (text.length <= 40 && MOBILE_BUTTON_RE.test(text)) {
                // Puede estar fuera del viewport: acercarlo antes de pulsar.
                try {
                    node.scrollIntoView({ block: "center" });
                } catch { /* ignore */ }
                node.click();
                return true;
            }
        }
        return false;
    };

    if (findAndClick()) return;

    // Si no estamos en Misiones, ir y reintentar unos segundos (el QR lo pinta Discord).
    openQuestsInDiscord();
    let tries = 0;
    const timer = setInterval(() => {
        if (findAndClick()) {
            clearInterval(timer);
            return;
        }
        if (++tries >= 8) {
            clearInterval(timer);
            showToast({ text: t("mobileQRFailed") });
        }
    }, 500);
}

/** Opens an external https link in the system browser (solo tras confirmar). */
export function openExternal(url: string | undefined) {
    const u = destinoHttps(url);
    if (!u) return;
    if ((settings.store.proteccionPrivacidad !== false || settings.store.externalLinksConfirm !== false)
        && !window.confirm(t("externalConfirm") + "\n" + u.hostname)) return;
    try {
        if (typeof VencordNative !== "undefined" && VencordNative?.native?.openExternal) {
            void VencordNative.native.openExternal(u.href).catch(() => showToast({ text: t("questActionFallback") }));
            return;
        }
    } catch { /* fallback below */ }
    window.open(u.href, "_blank", "noopener,noreferrer");
}

let questTimer: ReturnType<typeof setTimeout> | undefined;
export function cancelarAccesoMision() {
    clearTimeout(questTimer);
    questTimer = undefined;
}

/**
 * Busca la tarjeta oficial de una misión elegible y pulsa su botón oficial de
 * aceptar/inscribir. No modifica el progreso ni envía peticiones privadas.
 */
export function aceptarMision(
    q: QuestInfo,
    nombres: readonly string[],
    resultado?: (aceptado: boolean, motivo?: "card" | "button" | "ambiguous" | "blocked") => void,
    navegar = true,
    permitirSinFoco = false
) {
    cancelarAccesoMision();
    if (q.status !== "available" || !puedeAbrirVideo(q)) {
        resultado?.(false, "button");
        return;
    }
    if (navegar && (!/\/(quest-home|quests)(?:\/|$)/.test(location.pathname) || !!document.querySelector(".vc-qt-root"))) {
        openQuestsInDiscord(settings.store.questRoute || "/quest-home");
    }
    const nombre = tituloMision(q.name);
    const alias = new Set([nombre]);
    const juego = tituloMision(q.game ?? "");
    if (juego && juego !== "?" && !nombres.some(n => tituloMision(n) === juego && tituloMision(n) !== nombre)) alias.add(juego);
    const coincide = (n: Element) => [n.textContent, n.getAttribute("aria-label"), n.getAttribute("title")]
        .some(v => v != null && alias.has(tituloMision(v)));
    const otros = new Set(nombres.map(tituloMision).filter(n => !alias.has(n)));
    let motivo: "card" | "button" | "ambiguous" | "blocked" = "card";
    let intentos = 0;
    let botonesVistos: string[] = [];
    let puntosVistos = 0;
    let scrolledFallback = false;
    const visible = (n: HTMLElement) => {
        if (!n.getClientRects().length || n.closest("#vc-qt-questpage,.vc-qt-root,[aria-hidden=true]")) return false;
        const css = getComputedStyle(n);
        return css.visibility !== "hidden" && css.display !== "none";
    };
    const terminar = (ok: boolean) => {
        cancelarAccesoMision();
        if (!ok) {
            logger.warn(`[GhostQuest] aceptarMision falló para "${q.name}" (${q.id})`, {
                motivo,
                intentos,
                puntosVistos,
                botonesVistos: botonesVistos.slice(0, 8),
                ruta: location.pathname
            });
        } else {
            logger.debug(`[GhostQuest] aceptarMision pulsó botón oficial para "${q.name}" (${q.id})`);
        }
        if (resultado) resultado(ok, ok ? undefined : motivo);
    };
    const buscar = () => {
        if (!/\/(quest-home|quests)(?:\/|$)/.test(location.pathname)) {
            if (++intentos < 20) questTimer = setTimeout(buscar, 400);
            else terminar(false);
            return;
        }
        const ids = (n: Element): string[] => {
            const values = [n.getAttribute("src"), n.getAttribute("poster"), n.getAttribute("data-src")];
            for (const match of (n.getAttribute("style") ?? "").matchAll(/url\(["']?([^"')]+)["']?\)/g)) values.push(match[1]);
            const direct = n.getAttribute("data-quest-id");
            return [...values.map(v => idAssetMision(v ?? undefined)).filter((v): v is string => !!v),
                ...(direct && /^\d+$/.test(direct) ? [direct] : [])];
        };
        const assetSelector = "img,video,source,[data-quest-id],[style*='quests/']";
        const anchors = Array.from(document.querySelectorAll<HTMLElement>(assetSelector))
            .filter(n => visible(n) && ids(n).includes(q.id));
        const textos = Array.from(document.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,[role=heading],span,div,[aria-label],[title]"))
            .filter(n => visible(n) && coincide(n) && !Array.from(n.children).some(coincide));
        const puntos = anchors.length ? anchors : textos;
        puntosVistos = puntos.length;
        motivo = puntos.length ? "button" : "card";
        if (puntos.length && !scrolledFallback) {
            scrolledFallback = true;
            try { puntos[0].scrollIntoView({ block: "center" }); } catch { /* ignore */ }
        }
        const candidatos = new Set<HTMLElement>();
        botonesVistos = [];
        for (const titulo of puntos) {
            let zona: HTMLElement | null = titulo;
            for (let i = 0; zona && i < 10; i++, zona = zona.parentElement) {
                if (zona === document.body || zona.tagName === "MAIN") break;
                const otrasIds = Array.from(zona.querySelectorAll(assetSelector)).flatMap(ids);
                if (otrasIds.some(id => id !== q.id)) break;
                const hojas = Array.from(zona.querySelectorAll("h1,h2,h3,h4,h5,[role=heading],span,div")).filter(n => n.children.length === 0);
                if (hojas.some(n => otros.has(tituloMision(n.textContent ?? "")))) break;
                const todosBotones = Array.from(zona.querySelectorAll<HTMLElement>("button, [role=button]")).filter(visible);
                for (const b of todosBotones) {
                    const lbl = (b.getAttribute("aria-label") || b.textContent || "").trim();
                    if (lbl && lbl.length <= 60 && !botonesVistos.includes(lbl)) botonesVistos.push(lbl);
                }
                const botones = todosBotones.filter(n =>
                    !n.matches(":disabled,[aria-disabled=true]") &&
                    [n.getAttribute("aria-label"), n.getAttribute("title"), n.getAttribute("data-tooltip"), n.querySelector("svg title")?.textContent, n.textContent]
                        .some(v => esAccionAceptar(v ?? "")));
                if (botones.length) {
                    for (const boton of botones) candidatos.add(boton);
                    break;
                }
            }
        }
        if (candidatos.size > 1) motivo = "ambiguous";
        if (candidatos.size === 1) motivo = "blocked";
        if (candidatos.size === 1 && document.visibilityState === "visible" && (permitirSinFoco || document.hasFocus())) {
            const boton = [...candidatos][0];
            boton.scrollIntoView({ block: "center" });
            const r = boton.getBoundingClientRect();
            const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)
                .find(n => !n.closest("#vc-qt-questpage"));
            if (top && boton.contains(top)) {
                boton.click();
                terminar(true);
                return;
            }
        }
        if (++intentos < 25) questTimer = setTimeout(buscar, 400);
        else terminar(false);
    };
    questTimer = setTimeout(buscar, 250);
}

/** Abre la tarjeta elegida y, únicamente a petición del usuario, su control oficial de vídeo. */
export function abrirMision(q: QuestInfo, nombres: readonly string[], reproducir = false,
    resultado?: (abierto: boolean, motivo?: "card" | "button" | "ambiguous" | "blocked") => void, navegar = true, permitirSinFoco = false) {
    cancelarAccesoMision();
    // No recargar la página de Misiones si ya está abierta; preserva el estado oficial.
    if (navegar && (!/\/(quest-home|quests)(?:\/|$)/.test(location.pathname) || !!document.querySelector(".vc-qt-root"))) openQuestsInDiscord(settings.store.questRoute || "/quest-home");
    const nombre = tituloMision(q.name);
    const alias = new Set([nombre]);
    const juego = tituloMision(q.game ?? "");
    if (juego && juego !== "?" && !nombres.some(n => tituloMision(n) === juego && tituloMision(n) !== nombre)) alias.add(juego);
    const coincide = (n: Element) => [n.textContent, n.getAttribute("aria-label"), n.getAttribute("title")]
        .some(v => v != null && alias.has(tituloMision(v)));
    const otros = new Set(nombres.map(tituloMision).filter(n => !alias.has(n)));
    let motivo: "card" | "button" | "ambiguous" | "blocked" = "card";
    let intentos = 0;
    let botonesVistos: string[] = [];
    let puntosVistos = 0;
    let scrolledFallback = false;
    const visible = (n: HTMLElement) => {
        if (!n.getClientRects().length || n.closest("#vc-qt-questpage,#vc-qt-videoqueue,.vc-qt-root,[aria-hidden=true]")) return false;
        const css = getComputedStyle(n);
        return css.visibility !== "hidden" && css.display !== "none";
    };
    const terminar = (ok: boolean) => {
        cancelarAccesoMision();
        if (!ok) {
            logger.warn(`[GhostQuest] abrirMision falló para "${q.name}" (${q.id})`, {
                motivo,
                reproducir,
                intentos,
                puntosVistos,
                botonesVistos: botonesVistos.slice(0, 8),
                ruta: location.pathname
            });
        } else {
            logger.debug(`[GhostQuest] abrirMision completado para "${q.name}" (${q.id})`, { reproducir });
        }
        if (resultado) resultado(ok, ok ? undefined : motivo);
        else if (!ok) showToast({ text: t("questActionFallback") });
    };
    const buscar = () => {
        if (!/\/(quest-home|quests)(?:\/|$)/.test(location.pathname)) {
            if (++intentos < 20) questTimer = setTimeout(buscar, 400);
            else terminar(false);
            return;
        }
        const ids = (n: Element): string[] => {
            const values = [n.getAttribute("src"), n.getAttribute("poster"), n.getAttribute("data-src")];
            for (const match of (n.getAttribute("style") ?? "").matchAll(/url\(["']?([^"')]+)["']?\)/g)) values.push(match[1]);
            const direct = n.getAttribute("data-quest-id");
            return [...values.map(v => idAssetMision(v ?? undefined)).filter((v): v is string => !!v),
                ...(direct && /^\d+$/.test(direct) ? [direct] : [])];
        };
        const assetSelector = "img,video,source,[data-quest-id],[style*='quests/']";
        const anchors = Array.from(document.querySelectorAll<HTMLElement>(assetSelector))
            .filter(n => visible(n) && ids(n).includes(q.id));
        const textos = Array.from(document.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,[role=heading],span,div,[aria-label],[title]"))
            .filter(n => visible(n) && coincide(n) && !Array.from(n.children).some(coincide));
        const puntos = anchors.length ? anchors : textos;
        puntosVistos = puntos.length;
        if (puntos.length && !reproducir) {
            puntos[0].scrollIntoView({ block: "center" });
            terminar(true);
            return;
        }
        motivo = puntos.length ? "button" : "card";
        if (puntos.length && !scrolledFallback) {
            scrolledFallback = true;
            try { puntos[0].scrollIntoView({ block: "center" }); } catch { /* ignore */ }
        }
        const candidatos = new Set<HTMLElement>();
        botonesVistos = [];
        if (reproducir && puedeAbrirVideo(q)) for (const titulo of puntos) {
            let zona: HTMLElement | null = titulo;
            for (let i = 0; zona && i < 10; i++, zona = zona.parentElement) {
                if (zona === document.body || zona.tagName === "MAIN") break;
                const otrasIds = Array.from(zona.querySelectorAll(assetSelector)).flatMap(ids);
                if (otrasIds.some(id => id !== q.id)) break;
                const hojas = Array.from(zona.querySelectorAll("h1,h2,h3,h4,h5,[role=heading],span,div")).filter(n => n.children.length === 0);
                if (hojas.some(n => otros.has(tituloMision(n.textContent ?? "")))) break;
                const todosBotones = Array.from(zona.querySelectorAll<HTMLElement>("button, [role=button]")).filter(visible);
                for (const b of todosBotones) {
                    const lbl = (b.getAttribute("aria-label") || b.textContent || "").trim();
                    if (lbl && lbl.length <= 60 && !botonesVistos.includes(lbl)) botonesVistos.push(lbl);
                }
                const botones = todosBotones.filter(n =>
                    !n.matches(":disabled,[aria-disabled=true]") &&
                    [n.getAttribute("aria-label"), n.getAttribute("title"), n.getAttribute("data-tooltip"), n.querySelector("svg title")?.textContent, n.textContent]
                        .some(v => esAccionVideo(v ?? "")));
                if (botones.length) {
                    for (const boton of botones) candidatos.add(boton);
                    break;
                }
            }
        }
        if (candidatos.size > 1) motivo = "ambiguous";
        if (candidatos.size === 1) motivo = "blocked";
        if (candidatos.size === 1 && document.visibilityState === "visible" && (permitirSinFoco || document.hasFocus())) {
            const boton = [...candidatos][0];
            boton.scrollIntoView({ block: "center" });
            const r = boton.getBoundingClientRect();
            // El propio panel flotante puede tapar el CTA; no debe bloquearlo.
            // No ignoramos otros diálogos ni controles de Discord.
            const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)
                .find(n => !n.closest("#vc-qt-questpage,#vc-qt-videoqueue"));
            if (top && boton.contains(top)) {
                boton.click();
                terminar(true);
                return;
            }
        }
        if (++intentos < 25) questTimer = setTimeout(buscar, 400);
        else terminar(false);
    };
    questTimer = setTimeout(buscar, 250);
}

export function abrirSiguienteVideo(quests: readonly QuestInfo[]) {
    const video = videoOficialVisible();
    if (video && !video.paused) { showToast({text:t("videoAlreadyPlaying")}); return; }
    const q = siguienteVideo(quests);
    if (!q) {
        showToast({ text: t("noPendingVideo") });
        return;
    }
    abrirMision(q, quests.map(x => x.name), true);
}

/** Devuelve únicamente el reproductor visible y no ambiguo en Misiones. */
export function videosOficialesVisibles(): HTMLVideoElement[] {
    if (!/^\/(quest-home|quests)(?:\/|$)/.test(location.pathname)) return [];
    const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video")).filter(v => {
        const r = v.getBoundingClientRect();
        const style = getComputedStyle(v);
        if (esVideoDecorativo(v, !!v.closest("[role=dialog],dialog"), !!v.closest("[aria-hidden=true]"))) return false;
        return r.width >= 80 && r.height >= 48 && r.right > 0 && r.bottom > 0
            && r.left < innerWidth && r.top < innerHeight && style.visibility !== "hidden" && style.display !== "none"
            && !v.ended && (v.currentSrc || v.src);
    });
    return videos;
}
export function videoOficialVisible(): HTMLVideoElement | undefined {
    const videos = videosOficialesVisibles();
    return videos.length === 1 ? videos[0] : undefined;
}
export function cerrarVideoTerminado(video: HTMLVideoElement): void {
    if (!video.ended || document.visibilityState !== "visible") return;
    const dialog = video.closest("[role=dialog],dialog");
    if (!dialog) return;
    const etiquetas = new Set(["cerrar", "cerrar video", "close", "close video", "fechar", "fechar video"]);
    const botones = Array.from(dialog.querySelectorAll<HTMLElement>("button,[role=button]")).filter(n =>
        n.getClientRects().length && !n.matches(":disabled,[aria-disabled=true]") &&
        [n.getAttribute("aria-label"), n.title, n.textContent].some(v => etiquetas.has(normalizar(v ?? ""))));
    if (botones.length !== 1) return;
    const boton = botones[0];
    const r = boton.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top && boton.contains(top)) boton.click();
}
export function alternarAudioVideo() {
    const video = videoOficialVisible();
    if (!video) { showToast({text:t("noVisibleVideo")}); return; }
    video.muted = !video.muted;
}

let pipVideo: HTMLVideoElement | undefined;
export function pipActivo(): boolean {
    return !!pipVideo && document.pictureInPictureElement === pipVideo;
}
export async function alternarMinirreproductor() {
    try {
        if (pipActivo()) { await document.exitPictureInPicture(); pipVideo = undefined; return; }
        if (document.pictureInPictureElement) { showToast({ text: t("pipUnavailable") }); return; }
        const video = videoOficialVisible();
        if (!video || !permitePip(document.pictureInPictureEnabled, video) || typeof video.requestPictureInPicture !== "function") {
            showToast({text:t("pipUnavailable")});
            return;
        }
        // Función nativa sobre el elemento original, sin alterar sus restricciones,
        // tiempos, eventos de foco ni estado de la misión.
        await video.requestPictureInPicture();
        pipVideo = video;
        video.addEventListener("leavepictureinpicture", () => { if (pipVideo === video) pipVideo = undefined; }, { once: true });
    } catch { showToast({text:t("pipUnavailable")}); }
}

export function abrirSiguienteJuego(quests: readonly QuestInfo[]) {
    const q = siguienteJuego(quests);
    if (!q) { showToast({text:t("noPendingGame")}); return; }
    abrirMision(q, quests.map(x => x.name));
}
