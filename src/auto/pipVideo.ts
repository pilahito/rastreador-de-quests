/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * QuestTracker — vídeo de la Quest en una ventana flotante.
 *
 * Discord (Electron) no permite Document Picture-in-Picture, pero SÍ el PiP nativo del
 * elemento <video>. Se reproduce el vídeo real de la Quest en un recuadro dentro de
 * Discord y, en cuanto hay un clic/tecla del usuario (el navegador exige un gesto), salta
 * a una ventana flotante del sistema que queda por encima de todo, no roba el foco y deja
 * usar el ratón con normalidad. Si se pausa, se reanuda solo. Silenciado por defecto.
 *
 * Electron blocks Document PiP, but the native <video> PiP works: the quest's real video
 * plays in a small in-Discord box and pops out to a system floating window on the user's
 * next click/key (browsers require a gesture). Muted, auto-resume, mouse stays usable.
 */

import { t } from "../i18n";
import { settings } from "../settings";
import { logger } from "../store";
import { safeVideoUrl, type VideoPreview } from "../videoPreviews";

let box: HTMLDivElement | null = null;
let video: HTMLVideoElement | null = null;
let idle: HTMLElement | null = null;
let current: { url: string; title: string; } | null = null;
let gestureListener: ((event?: Event) => void) | null = null;
let manualPaused = false;
let pauseGuard: ReturnType<typeof setTimeout> | undefined;
let paintMuteButton: (() => void) | undefined;

export type PreviewQueuePhase = "idle" | "playing" | "finished" | "failed";
export interface PreviewQueueSnapshot {
    phase: PreviewQueuePhase;
    position: number;
    total: number;
}

interface PreviewSession {
    list: VideoPreview[];
    index: number;
    loading: boolean;
    onDone?: (phase: "finished" | "failed") => void;
}

let previewSession: PreviewSession | null = null;
let previewSnapshot: PreviewQueueSnapshot = { phase: "idle", position: 0, total: 0 };
const previewListeners = new Set<() => void>();

export function getPreviewQueueSnapshot(): PreviewQueueSnapshot {
    return previewSnapshot;
}
export function subscribePreviewQueue(listener: () => void): () => void {
    previewListeners.add(listener);
    return () => { previewListeners.delete(listener); };
}
function publishPreview(phase: PreviewQueuePhase, position = 0, total = 0): void {
    previewSnapshot = { phase, position, total };
    for (const listener of previewListeners) listener();
}

function completePreviews(session: PreviewSession, phase: "finished" | "failed"): void {
    if (previewSession !== session) return;
    previewSession = null;
    hidePlayer();
    publishPreview(phase, Math.min(session.index + 1, session.list.length), session.list.length);
    session.onDone?.(phase);
}

async function playNextPreview(session: PreviewSession): Promise<void> {
    if (previewSession !== session) return;
    const item = session.list[session.index];
    if (!item) {
        completePreviews(session, "finished");
        return;
    }
    publishPreview("playing", session.index + 1, session.list.length);
    session.loading = true;
    const played = await playQuestVideo(item.url, item.title);
    if (previewSession !== session) return;
    session.loading = false;
    if (!played) completePreviews(session, "failed");
}

export function startPreviewQueue(items: readonly VideoPreview[], onDone?: PreviewSession["onDone"]): boolean {
    if (!settings.store.autoVideoPip || !items.length) return false;
    hideQuestVideo();
    const session: PreviewSession = { list: [...items], index: 0, loading: false, onDone };
    previewSession = session;
    void playNextPreview(session);
    return true;
}

export function stopPreviewQueue(): void {
    if (previewSession) hideQuestVideo();
}


/** Silenciado por defecto; el botón 🔇/🔊 (o el ajuste) activa el sonido. */
function soundEnabled(): boolean {
    try {
        return !settings.store.discreetMode && settings.store.autoVideoSound === true;
    } catch {
        return false;
    }
}

function volumeValue(): number {
    try {
        const value = Number(settings.store.videoVolume);
        return Number.isFinite(value) ? Math.min(1, Math.max(0, value / 100)) : 0.6;
    } catch {
        return 0.6;
    }
}

function applySound(): void {
    if (video) {
        video.muted = !soundEnabled();
        video.volume = volumeValue();
    }
    paintMuteButton?.();
}

export function refreshDiscreetPlayer(): void {
    applySound();
    if (settings.store.discreetMode && video && document.pictureInPictureElement === video) {
        document.exitPictureInPicture?.().catch(() => { /* el cliente puede no admitir PiP */ });
    }
}

function ensureBox(): boolean {
    if (box) {
        applySound();
        return true;
    }
    try {
        const container = document.createElement("div");
        container.id = "vc-qt-pip-fallback";

        const player = document.createElement("video");
        player.autoplay = true;
        player.playsInline = true;
        player.muted = true;
        player.controls = false;
        player.style.display = "none";
        player.addEventListener("pause", scheduleResume);
        player.addEventListener("ended", () => {
            const session = previewSession;
            if (!session || player !== video || !player.ended) return;
            session.index++;
            void playNextPreview(session);
        });
        player.addEventListener("error", () => {
            const session = previewSession;
            if (session && !session.loading && player === video) completePreviews(session, "failed");
        });
        player.addEventListener("enterpictureinpicture", () => { container.style.display = "none"; });
        player.addEventListener("leavepictureinpicture", () => {
            if (current) container.style.display = "";
        });

        const placeholder = document.createElement("div");
        placeholder.className = "vc-qt-pip-idle";
        placeholder.textContent = t("pipIdle");

        const bar = document.createElement("div");
        bar.className = "vc-qt-pip-bar";

        const muteBtn = document.createElement("button");
        muteBtn.type = "button";
        muteBtn.className = "vc-qt-pip-btn";
        const paintMute = () => {
            muteBtn.textContent = soundEnabled() ? "🔊" : "🔇";
            muteBtn.title = soundEnabled() ? t("pipMute") : t("pipUnmute");
        };
        paintMuteButton = paintMute;
        paintMute();
        muteBtn.addEventListener("click", event => {
            event.stopPropagation();
            settings.store.autoVideoSound = !soundEnabled();
            applySound();
        });

        const popBtn = document.createElement("button");
        popBtn.type = "button";
        popBtn.className = "vc-qt-pip-btn";
        popBtn.textContent = "⧉";
        popBtn.title = t("pipPopout");
        popBtn.addEventListener("click", event => {
            event.stopPropagation();
            popOutQuestVideo();
        });
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "vc-qt-pip-btn";
        closeBtn.textContent = "×";
        closeBtn.title = t("pipClose");
        closeBtn.addEventListener("click", event => {
            event.stopPropagation();
            closeQuestVideoWindow();
        });
        const playBtn = document.createElement("button");
        playBtn.type = "button";
        playBtn.className = "vc-qt-pip-btn";
        const paintPlay = () => {
            playBtn.textContent = player.paused ? "▶" : "⏸";
            playBtn.title = t(player.paused ? "pipPlay" : "pipPause");
        };
        player.addEventListener("play", paintPlay);
        player.addEventListener("pause", paintPlay);
        player.addEventListener("ended", paintPlay);
        playBtn.addEventListener("click", event => {
            event.stopPropagation();
            if (player.paused) {
                manualPaused = false;
                void player.play().catch(e => logger.warn("No se pudo reanudar el vídeo", e));
            } else {
                manualPaused = true;
                clearTimeout(pauseGuard);
                player.pause();
            }
        });
        paintPlay();
        bar.append(playBtn, muteBtn, popBtn, closeBtn);

        container.append(player, placeholder, bar);
        // Arranca oculto: solo aparece cuando hay un vídeo real reproduciéndose.
        container.style.display = "none";
        document.body.appendChild(container);
        box = container;
        video = player;
        idle = placeholder;
        bindGesture();
        return true;
    } catch (e) {
        logger.warn("No se pudo crear el recuadro de vídeo flotante:", e);
        return false;
    }
}

/** El navegador exige un gesto para el PiP: en el primer clic/tecla, salta a ventana. */
function bindGesture(): void {
    if (gestureListener) return;
    const attempt = (event?: Event) => {
        // Los clics dentro del recuadro son para sus botones (silenciar, cerrar…).
        const target = event?.target as HTMLElement | null;
        if (target?.closest?.("#vc-qt-pip-fallback")) return;
        if (settings.store.discreetMode || !current || !video || document.pictureInPictureElement) return;
        if (!document.pictureInPictureEnabled) return;
        video.requestPictureInPicture?.().catch(() => { /* se queda en el recuadro */ });
    };
    gestureListener = attempt;
    document.addEventListener("pointerdown", attempt, true);
    document.addEventListener("keydown", attempt, true);
}

function scheduleResume(): void {
    if (!current || !video || manualPaused) return;
    clearTimeout(pauseGuard);
    pauseGuard = setTimeout(() => {
        if (!current || !video || video.ended || manualPaused) return;
        video.play().catch(() => { /* silencio */ });
    }, 300);
}

/** Salta la ventana flotante del vídeo (necesita gesto del usuario: se llama desde un botón). */
export function popOutQuestVideo(): void {
    if (!video || !current) return;
    if (document.pictureInPictureElement) return;
    if (!document.pictureInPictureEnabled) return;
    video.requestPictureInPicture?.().catch(e => logger.debug("PiP rechazado:", e));
}

/** Prepara el recuadro de vídeo. Es síncrono; se llama desde un clic para dejar listo el gesto. */
export async function warmQuestVideoWindow(): Promise<boolean> {
    if (!settings.store.autoVideoPip) return false;
    return ensureBox();
}

/** Reproduce el vídeo real de una Quest en el recuadro flotante. */
export async function showQuestVideo(url: string | undefined, title: string): Promise<boolean> {
    stopPreviewQueue();
    return playQuestVideo(url, title);
}

async function playQuestVideo(url: string | undefined, title: string): Promise<boolean> {
    if (!settings.store.autoVideoPip) return false;
    const safe = safeVideoUrl(url);
    if (!safe) {
        logger.warn("Vídeo de Quest ignorado: la URL no es del CDN de Discord.");
        return false;
    }
    current = { url: safe, title };
    const request = current;
    manualPaused = false;
    if (!ensureBox() || !video) return false;
    applySound();
    try {
        if (video.src !== safe) {
            video.src = safe;
            video.load();
        }
        if (idle) idle.style.display = "none";
        video.style.display = "block";
        if (box) box.style.display = "";
        video.muted = !soundEnabled();
        await video.play();
        // Si el usuario ya dio permiso antes (PiP activo), se mantiene; si no, queda en el recuadro.
        return current === request;
    } catch (e) {
        logger.debug("El vídeo de la Quest no se pudo reproducir (CSP o red):", e);
        if (current !== request || !video || manualPaused) return false;
        video.muted = true;
        try {
            await video.play();
            return current === request;
        } catch (retryError) {
            logger.warn("No se pudo reproducir el vídeo real:", retryError);
            if (current === request) hidePlayer();
            return false;
        }
    }
}

/** Deja de reproducir y oculta el recuadro (queda listo para la siguiente Quest). */
export function hideQuestVideo(): void {
    const hadSession = !!previewSession;
    previewSession = null;
    if (hadSession) publishPreview("idle");
    hidePlayer();
}

function hidePlayer(): void {
    current = null;
    manualPaused = false;
    clearTimeout(pauseGuard);
    if (document.pictureInPictureElement) {
        document.exitPictureInPicture?.().catch(() => { /* silencio */ });
    }
    if (!video) return;
    try {
        video.pause();
        video.removeAttribute("src");
        video.load();
        video.style.display = "none";
    } catch { /* silencio */ }
    if (idle) idle.style.display = "flex";
    if (box) box.style.display = "none";
}

/** Cierra el recuadro flotante (al descargar el plugin). */
export function closeQuestVideoWindow(): void {
    hideQuestVideo();
    if (gestureListener) {
        document.removeEventListener("pointerdown", gestureListener, true);
        document.removeEventListener("keydown", gestureListener, true);
        gestureListener = null;
    }
    box?.remove();
    box = null;
    video = null;
    idle = null;
    paintMuteButton = undefined;
}
