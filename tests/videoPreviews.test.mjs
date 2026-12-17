import assert from "node:assert/strict";
import { test } from "node:test";
import { collectVideoPreviews, safeVideoUrl } from "../src/videoPreviews.ts";

test("solo cola de vídeos reales de Discord en misiones activas, incluido móvil", () => {
    const quest = (name, videoUrl, status = "available", category = "video", expiresAt = 100) => ({
        name, videoUrl, status, tasks: [{ category }], expiresAt
    });
    const input = [
        quest("desktop", "https://cdn.discordapp.com/ads/desktop.mp4", "inProgress", "video", 200),
        quest("mobile", "https://cdn.discordapp.com/ads/mobile.mp4"),
        quest("repetido", "https://cdn.discordapp.com/ads/mobile.mp4"),
        quest("hecho", "https://cdn.discordapp.com/ads/done.mp4", "completed"),
        quest("juego", "https://cdn.discordapp.com/ads/game.mp4", "available", "play"),
        quest("otro dominio", "https://example.com/ad.mp4")
    ];
    assert.deepEqual(collectVideoPreviews(input).map(q => q.title), ["mobile", "desktop"]);
    assert.equal(input[0].name, "desktop");
});

test("valida HTTPS, dominio y ausencia de credenciales", () => {
    assert.equal(safeVideoUrl("http://cdn.discordapp.com/ads/a.mp4"), null);
    assert.equal(safeVideoUrl("https://cdn.discordapp.com.evil.test/a.mp4"), null);
    assert.equal(safeVideoUrl("https://user:pass@cdn.discordapp.com/a.mp4"), null);
    assert.equal(safeVideoUrl("https://cdn.discordapp.com/a.mp4"), "https://cdn.discordapp.com/a.mp4");
});
