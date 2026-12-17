/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { QuestInfo } from "./quests";

export interface VideoPreview {
    title: string;
    url: string;
}

type PreviewCandidate = Pick<QuestInfo, "name" | "status" | "tasks" | "videoUrl" | "expiresAt">;
const VIDEO_HOST_RE = /(^|\.)(discordapp\.(com|net)|discord\.com|discord\.media)$/i;

/** Reproduce solo medios HTTPS de Discord, sin credenciales embebidas. */
export function safeVideoUrl(url: string | undefined): string | null {
    if (!url) return null;
    try {
        const u = new URL(url);
        if (u.protocol !== "https:" || u.username || u.password || !VIDEO_HOST_RE.test(u.hostname)) return null;
        return u.href;
    } catch {
        return null;
    }
}

/** Selección de medios reales, independiente de cualquier acreditación de misiones. */
export function collectVideoPreviews(quests: readonly PreviewCandidate[]): VideoPreview[] {
    const seen = new Set<string>();
    const result: VideoPreview[] = [];
    const sorted = [...quests].sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
    for (const quest of sorted) {
        if (quest.status !== "available" && quest.status !== "inProgress") continue;
        if (!quest.tasks.some(task => task.category === "video")) continue;
        const url = safeVideoUrl(quest.videoUrl);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        result.push({ title: quest.name, url });
    }
    return result;
}
