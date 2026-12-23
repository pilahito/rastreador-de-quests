/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { showToast } from "@webpack/common";

import { colaVideos, mismaFuenteVideo, videoConfirmado } from "./acciones";
import { t } from "./i18n";
import { abrirMision, cancelarAccesoMision, cerrarVideoTerminado, videosOficialesVisibles } from "./nav";
import { type QuestInfo, readQuestsFrom } from "./quests";
import { seguimiento } from "./seguimiento";
import { getQuestStore } from "./store";

type Sesion = {
    ids: string[];
    index: number;
    view: HTMLDivElement;
    title: HTMLSpanElement;
    pauseButton: HTMLButtonElement;
    timer?: ReturnType<typeof setTimeout>;
    video?: HTMLVideoElement;
    terminado?: HTMLVideoElement;
    status?: HTMLSpanElement;
    dispose?: () => void;
};
let sesion: Sesion | undefined;
const leer = () => readQuestsFrom(getQuestStore() ?? getQuestStore(true));
// En un segundo monitor Discord puede estar visible sin tener el foco.
// No activamos la ventana, no simulamos eventos de foco ni alteramos visibilidad.
const visible = () => document.visibilityState === "visible";
const pagina = () => /^\/(quest-home|quests)(?:\/|$)/.test(location.pathname);

function limpiar(s: Sesion) {
    clearTimeout(s.timer);
    s.dispose?.();
    s.dispose = undefined;
    s.video = undefined;
}

export function detenerCola(pausarVideo = true) {
    const s = sesion;
    if (!s) return;
    sesion = undefined;
    cancelarAccesoMision();
    if (pausarVideo && s.video && !s.video.ended) s.video.pause();
    limpiar(s);
    s.view.remove();
}

function aviso(s: Sesion, mensaje: string) {
    if (sesion !== s) return;
    // Mantiene el diagnóstico en pantalla hasta que el usuario cierre la cola.
    cancelarAccesoMision();
    limpiar(s);
    s.pauseButton.disabled = true;
    s.title.textContent = mensaje;
    s.title.title = mensaje;
    if (s.status) s.status.textContent = t("queueStopped");
    showToast({ text: mensaje });
}

function btn(label: string, handler: () => void) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.title = label;
    node.setAttribute("aria-label", label);
    node.addEventListener("click", handler);
    return node;
}

function avanzar(s: Sesion, inicial = false) {
    if (sesion !== s) return;
    limpiar(s);
    if (seguimiento.pausado() || (!inicial && !pagina())) {
        aviso(s, t("queuePaused"));
        return;
    }
    if (!visible()) {
        s.title.textContent = t("queueWaitVisible");
        s.pauseButton.disabled = true;
        s.timer = setTimeout(() => avanzar(s, inicial), 1500);
        return;
    }
    if (s.terminado) {
        cerrarVideoTerminado(s.terminado);
        s.terminado = undefined;
    }
    const quests = leer();
    const activas = new Map(colaVideos(quests).map(q => [q.id, q]));
    let q: QuestInfo | undefined;
    while (s.index < s.ids.length && !(q = activas.get(s.ids[s.index]))) s.index++;
    if (!q) {
        aviso(s, t("queueFinished"));
        return;
    }
    const existentes = videosOficialesVisibles();
    // Una misión reproducida previamente solo se adopta si su fuente coincide
    // con el asset de una misión de la cola. Nunca se atribuye uno ajeno.
    const coincidencias = existentes.flatMap(video => {
        const ids = s.ids.slice(s.index).filter(id => mismaFuenteVideo(video.currentSrc || video.src, activas.get(id)?.videoUrl));
        return ids.length === 1 ? [{ video, id: ids[0] }] : [];
    });
    if (coincidencias.length === 1) {
        const { video, id } = coincidencias[0];
        const i = s.ids.indexOf(id);
        [s.ids[s.index], s.ids[i]] = [s.ids[i], s.ids[s.index]];
        s.title.textContent = `${s.index + 1}/${s.ids.length} · ${activas.get(id)?.name ?? q.name}`;
        observar(s, video);
        return;
    }
    // Un diálogo de vídeo o reproductor interactivo ya abierto se respeta.
    // Los fondos de la página no bloquean la cola.
    if (existentes.some(v => v.controls || v.closest("[role=dialog],dialog"))) {
        s.title.textContent = t("queueWaitVideo");
        s.pauseButton.disabled = true;
        s.timer = setTimeout(() => avanzar(s, inicial), 1000);
        return;
    }
    s.title.textContent = `${s.index + 1}/${s.ids.length} · ${q.name}`;
    if (s.status) s.status.textContent = t("queueOpening");
    s.pauseButton.disabled = true;
    const prev = new Map(existentes.map(v => [v, v.currentSrc || v.src]));
    const destino = q.videoUrl;
    abrirMision(q, quests.map(x => x.name), true, (abierto, motivo) => {
        if (sesion !== s) return;
        if (!abierto) {
            aviso(s, q.name + " · " + t(motivo === "card" ? "queueCardMissing" : motivo === "ambiguous" ? "queueAmbiguous" : motivo === "blocked" ? "queueBlocked" : "queueNoButton"));
            return;
        }
        if (s.status) s.status.textContent = t("queueFindingPlayer");
        let intentos = 0;
        const detectar = () => {
            if (sesion !== s) return;
            if (!pagina() || seguimiento.pausado()) { aviso(s, t("queuePaused")); return; }
            if (!visible()) {
                s.title.textContent = t("queueWaitVisible");
                s.timer = setTimeout(detectar, 1500);
                return;
            }
            const videos = videosOficialesVisibles();
            const exactos = videos.filter(v => mismaFuenteVideo(v.currentSrc || v.src, destino));
            const nuevos = videos.filter(v => !prev.has(v) || prev.get(v) !== (v.currentSrc || v.src));
            const candidates = exactos.length ? exactos : nuevos;
            if (candidates.length === 1) {
                observar(s, candidates[0]);
                return;
            }
            if (++intentos < 40) s.timer = setTimeout(detectar, 250);
            else aviso(s, t("queueNoPlayer"));
        };
        detectar();
    }, inicial, true);
}

function observar(s: Sesion, video: HTMLVideoElement) {
    s.video = video;
    s.pauseButton.disabled = false;
    const id = s.ids[s.index];
    const estado = () => {
        s.pauseButton.textContent = video.paused ? t("queueResume") : t("queuePause");
        if (s.status) {
            const q = leer().find(x => x.id === id);
            const pos = Math.floor(video.currentTime || 0);
            const pct = q ? `${Math.round(q.progress * 100)}%` : "—";
            s.status.textContent = `${t(video.paused ? "queueStillPaused" : "queuePlaying")} · ${pos}s · Discord: ${pct}`;
        }
    };
    const fin = () => {
        if (sesion !== s || !video.ended || !Number.isFinite(video.duration) || video.currentTime < video.duration - 0.25) return;
        s.terminado = video;
        limpiar(s);
        s.pauseButton.disabled = true;
        let intentos = 0;
        const confirmar = () => {
            if (sesion !== s) return;
            if (seguimiento.pausado()) { aviso(s, t("queuePaused")); return; }
            const q = leer().find(x => x.id === id);
            if (videoConfirmado(q)) {
                s.index++;
                s.timer = setTimeout(() => avanzar(s), 600);
                return;
            }
            if (s.status) s.status.textContent = `${t("queueChecking")} · Discord: ${q ? Math.round(q.progress * 100) + "%" : "—"}`;
            if (++intentos < 30) s.timer = setTimeout(confirmar, 1000);
            else aviso(s, t("queueNotConfirmed"));
        };
        confirmar();
    };
    const error = () => aviso(s, t("queueNoPlayer"));
    const vigilar = () => {
        if (sesion !== s || s.video !== video) return;
        if (!pagina() || !video.isConnected || seguimiento.pausado()) { aviso(s, t("queuePaused")); return; }
        estado();
        s.timer = setTimeout(vigilar, 1000);
    };
    video.addEventListener("ended", fin);
    video.addEventListener("error", error);
    video.addEventListener("play", estado);
    video.addEventListener("pause", estado);
    s.dispose = () => {
        video.removeEventListener("ended", fin);
        video.removeEventListener("error", error);
        video.removeEventListener("play", estado);
        video.removeEventListener("pause", estado);
    };
    estado();
    vigilar();
    // Reproducción normal del vídeo oficial. Si Chromium lo bloquea,
    // queda esperando una pulsación real; no intentamos esquivar su política.
    if (video.paused && !video.ended) void video.play().catch(() => {
        if (sesion === s && s.video === video) showToast({ text: t("queueClickPlay") });
    });
}

export function iniciarCola(unica?: string) {
    if (sesion) { showToast({ text: t("videoAlreadyPlaying") }); return; }
    if (seguimiento.pausado()) { showToast({ text: t("queuePaused") }); return; }
    const ids = colaVideos(leer()).filter(q => !unica || q.id === unica).map(q => q.id);
    if (!ids.length) { showToast({ text: t("queueEmpty") }); return; }
    const view = document.createElement("div");
    view.id = "vc-qt-videoqueue";
    view.setAttribute("role", "region");
    view.setAttribute("aria-label", t("queueStart"));
    const title = document.createElement("span");
    title.textContent = t("queueStart");
    const pauseButton = btn(t("queuePause"), () => {
        const video = sesion?.video;
        if (!video) return;
        if (!video.paused) video.pause();
        else void video.play().catch(() => showToast({ text: t("queueClickPlay") }));
    });
    pauseButton.disabled = true;
    const status = document.createElement("span");
    status.className = "vc-qt-queue-status";
    status.setAttribute("aria-live", "polite");
    status.textContent = t("queueOpening");
    view.append(title, pauseButton, btn(t("queueStop"), () => detenerCola()), status);
    document.body.append(view);
    sesion = { ids, index: 0, view, title, pauseButton, status };
    avanzar(sesion, true);
}
