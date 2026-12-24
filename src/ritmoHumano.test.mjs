import assert from "node:assert/strict";
import test from "node:test";
import {
    calcularBackoffMs,
    conJitter,
    crearControladorRitmo,
    esErrorAbort,
    esperaRateLimitMs,
    esperarCancelable,
    formatearCuentaAtras,
    muestraAcampanada,
    normalizarPerfilRitmo,
    parseRetryAfterMs,
    pausaEnRango,
    PERFILES_RITMO
} from "./ritmoHumano.ts";

function secuenciaRng(valores) {
    let i = 0;
    return () => valores[i++ % valores.length];
}

test("muestraAcampanada promedia 3 muestras y permanece en [0, 1]", () => {
    assert.equal(muestraAcampanada(() => 0), 0);
    assert.equal(muestraAcampanada(() => 1), 1);
    assert.equal(muestraAcampanada(secuenciaRng([0, 0.5, 1])), 0.5);
    assert.equal(muestraAcampanada(secuenciaRng([-5, 2, 0.5])), 0.5);
});

test("pausaEnRango respeta los límites y concentra hacia el centro", () => {
    assert.equal(pausaEnRango([100, 500], () => 0), 100);
    assert.equal(pausaEnRango([100, 500], () => 1), 500);
    assert.equal(pausaEnRango([500, 100], () => 0.5), 300);
    assert.equal(pausaEnRango([250, 250], () => 0.9), 250);

    // Con muestras pseudoaleatorias deterministas, la media cae cerca del centro.
    let seed = 42;
    const rng = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };
    const muestras = Array.from({ length: 400 }, () => pausaEnRango([1000, 3000], rng));
    assert.ok(muestras.every(v => v >= 1000 && v <= 3000));
    const media = muestras.reduce((a, b) => a + b, 0) / muestras.length;
    assert.ok(media > 1800 && media < 2200, `media inesperada: ${media}`);
});

test("conJitter nunca baja del mínimo exigido", () => {
    assert.equal(conJitter(1000, 0.2, { rng: () => 0 }), 1000);
    assert.equal(conJitter(1000, 0.2, { rng: () => 1 }), 1200);
    assert.equal(conJitter(1000, 0.2, { minimoMs: 900, rng: () => 0 }), 900);
    assert.equal(conJitter(1000, 0.2, { minimoMs: 900, rng: () => 1 }), 1200);
    assert.equal(conJitter(1000, 0, { rng: () => 0.5 }), 1000);
});

test("esperarCancelable resuelve y aborta al instante con AbortSignal", async () => {
    await esperarCancelable(5);

    const yaAbortado = new AbortController();
    yaAbortado.abort();
    await assert.rejects(() => esperarCancelable(5000, yaAbortado.signal), esErrorAbort);

    const ctrl = new AbortController();
    const inicio = Date.now();
    const promesa = esperarCancelable(10_000, ctrl.signal);
    setTimeout(() => ctrl.abort(), 15);
    await assert.rejects(() => promesa, esErrorAbort);
    assert.ok(Date.now() - inicio < 1000);
});

test("perfiles válidos y normalización retrocompatible", () => {
    assert.equal(normalizarPerfilRitmo("sigiloso"), "sigiloso");
    assert.equal(normalizarPerfilRitmo("humano"), "humano");
    assert.equal(normalizarPerfilRitmo("rapido"), "rapido");
    assert.equal(normalizarPerfilRitmo("desconocido"), "humano");
    assert.equal(normalizarPerfilRitmo(undefined), "humano");

    for (const [nombre, cfg] of Object.entries(PERFILES_RITMO)) {
        assert.ok(cfg.arranque[0] <= cfg.arranque[1], nombre);
        assert.ok(cfg.lectura[0] <= cfg.lectura[1], nombre);
        assert.ok(cfg.trasInscribir[0] <= cfg.trasInscribir[1], nombre);
        assert.ok(cfg.transicion[0] <= cfg.transicion[1], nombre);
        assert.ok(cfg.descanso[0] <= cfg.descanso[1], nombre);
        assert.ok(cfg.margenRateLimitMs[0] <= cfg.margenRateLimitMs[1], nombre);
        assert.ok(cfg.reintentosMax >= 1, nombre);
    }
    assert.ok(PERFILES_RITMO.sigiloso.transicion[0] > PERFILES_RITMO.humano.transicion[0]);
    assert.ok(PERFILES_RITMO.humano.transicion[0] > PERFILES_RITMO.rapido.transicion[0]);
});

test("parseRetryAfterMs, esperaRateLimitMs y calcularBackoffMs", () => {
    assert.equal(parseRetryAfterMs("12"), 12_000);
    assert.equal(parseRetryAfterMs(2.5), 2500);
    assert.equal(parseRetryAfterMs(null), undefined);
    assert.equal(parseRetryAfterMs("no-valido"), undefined);
    const ahora = Date.parse("2026-12-25T00:00:00Z");
    assert.equal(parseRetryAfterMs("2026-12-25T00:00:05Z", ahora), 5000);

    const rl = esperaRateLimitMs(3000, "humano", () => 0);
    assert.equal(rl, 3000 + PERFILES_RITMO.humano.margenRateLimitMs[0]);

    const b0 = calcularBackoffMs(0, "humano", () => 0);
    const b1 = calcularBackoffMs(1, "humano", () => 0);
    const bMax = calcularBackoffMs(20, "humano", () => 1);
    assert.ok(b1 > b0);
    assert.equal(bMax, PERFILES_RITMO.humano.backoffMaxMs);
});

test("crearControladorRitmo con espera y rng inyectados es instantáneo y determinista", async () => {
    const esperas = [];
    const ticks = [];
    const ritmo = crearControladorRitmo({
        perfil: "humano",
        rng: () => 0.5,
        esperar: async (ms) => { esperas.push(ms); }
    });
    const d1 = await ritmo.pausa("arranque", undefined, info => ticks.push(info.restanteMs));
    const d2 = await ritmo.pausa("lectura");
    const d3 = await ritmo.pausaRateLimit(2000);
    assert.deepEqual(esperas, [d1, d2, d3]);
    assert.equal(ticks[0], d1);
    assert.equal(ticks.at(-1), 0);
    assert.equal(ritmo.proximoDescansoTras(0), 3);
    assert.equal(formatearCuentaAtras(4230), "4.2s");
});
