/*
 * QuestTracker — pruebas integradas de la lógica pura actual (sin Vencord ni Discord).
 * Nota: `src/auto/` fue eliminado en la rama oficial 2.5.0; estas pruebas cubren
 * plataforma, ritmo humano y selección/priorización de misiones elegibles.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { colaElegibles, esAccionAceptar, esAccionVideo, priorizarCola } from "../src/acciones.ts";
import {
    isConsoleOnlyQuest,
    isDesktopCapableQuest,
    isMobileOnlyQuest,
    platformOfKeys,
    platformOfQuest
} from "../src/platform.ts";
import {
    conJitter,
    crearControladorRitmo,
    esErrorAbort,
    esperaRateLimitMs,
    esperarCancelable,
    PERFILES_RITMO
} from "../src/ritmoHumano.ts";

test("platformOfKeys clasifica móvil, consola y escritorio", () => {
    assert.equal(platformOfKeys(["WATCH_VIDEO_ON_MOBILE"]), "mobile");
    assert.equal(platformOfKeys(["PLAY_ON_XBOX", "PLAY_ON_PLAYSTATION"]), "console");
    assert.equal(platformOfKeys(["PLAY_ON_DESKTOP"]), "desktop");
    assert.equal(platformOfKeys(["WATCH_VIDEO"]), "desktop");
    assert.equal(platformOfKeys([]), "other");
});

test("platformOfKeys marca mixta cuando hay tarea de escritorio y móvil/consola", () => {
    assert.equal(platformOfKeys(["PLAY_ON_DESKTOP", "WATCH_VIDEO_ON_MOBILE"]), "mixed");
    assert.equal(platformOfKeys(["PLAY_ON_XBOX", "PLAY_ON_DESKTOP"]), "mixed");
});

test("helpers de plataforma sobre Quest con tasks", () => {
    const mobileQuest = { tasks: [{ key: "WATCH_VIDEO_ON_MOBILE" }] };
    const consoleQuest = { tasks: [{ key: "PLAY_ON_XBOX" }] };
    const desktopQuest = { tasks: [{ key: "PLAY_ON_DESKTOP" }] };
    const mixedQuest = { tasks: [{ key: "PLAY_ON_DESKTOP" }, { key: "WATCH_VIDEO_ON_MOBILE" }] };

    assert.equal(isMobileOnlyQuest(mobileQuest), true);
    assert.equal(isMobileOnlyQuest(mixedQuest), false);
    assert.equal(isConsoleOnlyQuest(consoleQuest), true);
    assert.equal(isConsoleOnlyQuest(mobileQuest), false);
    assert.equal(isDesktopCapableQuest(desktopQuest), true);
    assert.equal(isDesktopCapableQuest(mixedQuest), true);
    assert.equal(isDesktopCapableQuest(mobileQuest), false);
    assert.equal(platformOfQuest(undefined), "other");
});

test("flujo 1 clic: priorización natural y exclusión de omitidas/móvil/consola", () => {
    const videoTask = [{ key: "WATCH_VIDEO", category: "video", target: 60, value: 0 }];
    const lista = [
        { id: "disp", status: "available", progress: 0, tasks: videoTask, expiresAt: 500 },
        { id: "enCurso0", status: "inProgress", progress: 0, tasks: videoTask, expiresAt: 400 },
        { id: "parcial", status: "inProgress", progress: 0.35, tasks: videoTask, expiresAt: 900 },
        { id: "movil", status: "available", progress: 0, tasks: [{ key: "WATCH_VIDEO_ON_MOBILE", category: "video" }], expiresAt: 200 },
        { id: "consola", status: "available", progress: 0, tasks: [{ key: "PLAY_ON_XBOX", category: "play" }], expiresAt: 200 }
    ];

    assert.deepEqual(priorizarCola(lista.slice(0, 3)).map(q => q.id), ["parcial", "enCurso0", "disp"]);
    assert.deepEqual(
        colaElegibles(lista, { incluirDisponibles: true, omitidas: new Set(["enCurso0"]) }, 100).map(q => q.id),
        ["parcial", "disp"]
    );
    assert.ok(esAccionAceptar("Aceptar misión"));
    assert.ok(esAccionVideo("Ver vídeo"));
});

test("ritmo humano, jitter, 429 y cancelación con AbortSignal", async () => {
    assert.ok(conJitter(5000, 0.2, { rng: () => 0 }) >= 5000);
    assert.ok(esperaRateLimitMs(4000, "sigiloso", () => 0) >= 4000 + PERFILES_RITMO.sigiloso.margenRateLimitMs[0]);

    const esperas = [];
    const ritmo = crearControladorRitmo({
        perfil: "rapido",
        rng: () => 0.5,
        esperar: async (ms) => { esperas.push(ms); }
    });
    await ritmo.pausa("arranque");
    await ritmo.pausa("lectura");
    assert.equal(esperas.length, 2);

    const ctrl = new AbortController();
    ctrl.abort();
    await assert.rejects(() => esperarCancelable(1000, ctrl.signal), esErrorAbort);
});
