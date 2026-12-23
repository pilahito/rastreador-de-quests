/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
export const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();

const videoLabels = new Set([
    "ver video", "iniciar mision de video", "comenzar mision de video",
    "continuar video", "reanudar video", "watch video", "start video quest",
    "resume video", "continue watching", "assistir ao video", "iniciar missao de video",
    "ver el video", "ver un video", "reproducir video", "ver anuncio", "ver el anuncio",
    "continuar viendo", "watch the video", "watch an ad", "watch ad", "play video",
    "continue video", "assistir video", "reproduzir video", "continuar assistindo",
    "reproducir el video", "ver video de la mision", "ver el video de la mision",
    "watch quest video", "play quest video", "continue watching video",
    "ver video de mision", "ver video promocional", "reproducir anuncio",
    "watch promotional video", "watch the ad", "ver anuncio de la mision"
]);

export function esAccionVideo(label: string): boolean {
    const value = normalizar(label).replace(/\s*[·–—-]?\s*\(?(?:\d+\s*(?:s|seg|segundos|sec|seconds|min|minutos|minutes))\)?$/, "").trim();
    return videoLabels.has(value) ||
        /^(?:ver (?:el |un )?video|watch (?:the |a )?video) (?:para ganar|to earn) \d+ (?:orbs|orbes)$/.test(value);
}

export function puedeAbrirVideo(q: { status: string; tasks: readonly { key: string; category: string }[] }): boolean {
    return ["available", "inProgress"].includes(q.status)
        && q.tasks.some(t => t.category === "video" && !/MOBILE|XBOX|PLAYSTATION|CONSOLE/i.test(t.key));
}

export function destinoHttps(url: string | undefined): URL | undefined {
    if (!url) return;
    try {
        const u = new URL(url);
        if (u.protocol === "https:" && !u.username && !u.password) return u;
    } catch { }
}
const CDN = new Set(["cdn.discordapp.com", "media.discordapp.net", "cdn.discordapp.net"]);
export function imagenPrivada(url: string | undefined): string | undefined {
    const u = destinoHttps(url);
    return u && CDN.has(u.hostname) ? u.href : undefined;
}

type VideoQuest = { status: string; tasks: readonly { key: string; category: string; value?: number; target?: number }[]; expiresAt?: number; progress?: number };
export function siguienteVideo<T extends VideoQuest>(quests: readonly T[], now = Date.now()): T | undefined {
    return quests.filter(q => puedeAbrirVideo(q) && (q.expiresAt == null || q.expiresAt > now))
        .sort((a,b) => Number(b.status === "inProgress") - Number(a.status === "inProgress")
            || (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity)
            || (b.progress ?? 0) - (a.progress ?? 0))[0];
}


// Una cola de reproducción solo incluye misiones YA aceptadas por el usuario.
// No inicia tareas exclusivas de consola/móvil ni modifica el progreso.
export function colaVideos<T extends VideoQuest & { id: string; startsAt?: number; tasks: readonly { key: string; category: string; value?: number; target?: number }[] }>(quests: readonly T[], now = Date.now()): T[] {
    const unique = new Map<string, T>();
    for (const q of quests) {
        if (q.status !== "inProgress" || !q.tasks.some(t => t.category === "video" && !/MOBILE|XBOX|PLAYSTATION|CONSOLE/i.test(t.key) &&
                !(t.target != null && t.target > 0 && t.value != null && t.value >= t.target)) ||
            (q.startsAt != null && q.startsAt > now) || (q.expiresAt != null && q.expiresAt <= now)) continue;
        if (!unique.has(q.id)) unique.set(q.id, q);
    }
    return [...unique.values()].sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || (b.progress ?? 0) - (a.progress ?? 0));
}

export function siguienteJuego<T extends VideoQuest>(quests: readonly T[], now = Date.now()): T | undefined {
    return quests.filter(q => ["available","inProgress"].includes(q.status)
        && (q.expiresAt == null || q.expiresAt > now)
        && q.tasks.some(t => t.category === "play" && !/MOBILE|XBOX|PLAYSTATION|CONSOLE/i.test(t.key)))
        .sort((a,b) => Number(b.status === "inProgress") - Number(a.status === "inProgress")
            || (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity))[0];
}
export function permitePip(available: boolean, video?: { disablePictureInPicture: boolean; readyState: number; videoWidth: number }): boolean {
    return available && !!video && !video.disablePictureInPicture && video.readyState >= 1 && video.videoWidth > 0;
}

// Los banners animados en bucle no son un reproductor de una misión.
export function esVideoDecorativo(video: { loop: boolean; controls: boolean }, dialogo = false, oculto = false): boolean {
    return oculto || (video.loop && !video.controls && !dialogo);
}
// Compara únicamente la fuente que Discord ya ha entregado, sin descargarla
// ni modificar sus parámetros o su reproducción.
export function mismaFuenteVideo(a?: string, b?: string): boolean {
    const x = destinoHttps(a), y = destinoHttps(b);
    return !!x && !!y && x.origin === y.origin && x.pathname === y.pathname;
}

// Sólo el estado oficial determina si terminó la tarea de vídeo.
export function videoConfirmado(q?: VideoQuest): boolean {
    if (!q) return false;
    if (q.status === "completed" || q.status === "claimed") return true;
    const videos = q.tasks.filter(t => t.category === "video" && !/MOBILE|XBOX|PLAYSTATION|CONSOLE/i.test(t.key));
    return videos.length > 0 && videos.every(t => !!t.target && t.target > 0 && (t.value ?? 0) >= t.target);
}

// Discord muestra títulos de marketing distintos a veces del nombre interno.
export function tituloMision(label: string): string {
    return normalizar(label).replace(/[^\p{L}\p{N}]+/gu, " ").trim()
        .replace(/^(?:mision(?: de)?|quest(?: for)?|missao(?: de)?|welcome to|bienvenido a)\s+/, "").trim();
}

// El ID de una imagen oficial de la tarjeta es una señal más fuerte que el texto.
export function idAssetMision(raw: string | undefined): string | undefined {
    const u = destinoHttps(raw);
    if (!u || !CDN.has(u.hostname)) return;
    return /^\/quests\/([0-9]+)\//.exec(u.pathname)?.[1];
}
