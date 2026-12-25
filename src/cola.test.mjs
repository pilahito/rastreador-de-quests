import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Mock mínimo de módulos exclusivos de Vencord para ejecutar cola.ts con Node 24.
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith("@") || specifier === "./nav" || specifier === "./store" || specifier === "./settings") {
            return { url: `mock:${specifier}`, shortCircuit: true };
        }
        if (specifier.startsWith("./") && !/\.[a-z]+$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (!url.startsWith("mock:")) return nextLoad(url, context);
        if (url === "mock:@webpack/common") {
            return { format: "module", source: "export const showToast = () => {};", shortCircuit: true };
        }
        if (url === "mock:./nav") {
            return {
                format: "module",
                source: "export const abrirMision = () => {}; export const aceptarMision = () => {}; export const cancelarAccesoMision = () => {}; export const cerrarVideoTerminado = () => {}; export const videosOficialesVisibles = () => [];",
                shortCircuit: true
            };
        }
        if (url === "mock:./store") {
            return { format: "module", source: "export const getQuestStore = () => ({});", shortCircuit: true };
        }
        if (url === "mock:./settings") {
            return {
                format: "module",
                source: `export const settings = {
                    get store() { throw new Error("Cannot access settings before plugin is initialized"); },
                    get plain() { throw new Error("Cannot access settings before plugin is initialized"); }
                };`,
                shortCircuit: true
            };
        }
        return { format: "module", source: "export default {};", shortCircuit: true };
    }
});

const { crearOrquestadorCola, estadoIconoDesdeFase } = await import("./cola.ts");
const { crearControladorRitmo, esErrorAbort, crearErrorAbort } = await import("./ritmoHumano.ts");

function crearVideo(id, quests) {
    const video = Object.assign(new EventTarget(), {
        isConnected: true,
        paused: true,
        ended: false,
        currentTime: 0,
        duration: 10,
        controls: true,
        src: "",
        currentSrc: "",
        closest: () => null,
        play() {
            this.paused = false;
            this.dispatchEvent(new Event("play"));
            return Promise.resolve();
        },
        pause() {
            this.paused = true;
            this.dispatchEvent(new Event("pause"));
        },
        end(confirmar = true) {
            this.currentTime = this.duration;
            this.ended = true;
            this.paused = true;
            if (confirmar && id) {
                const q = quests.find(x => x.id === id);
                if (q) q.status = "completed";
            }
            this.dispatchEvent(new Event("ended"));
        }
    });
    return video;
}

function fixture(quests, opciones = {}) {
    const eventos = [];
    const mensajes = [];
    const aceptadas = [];
    const abiertas = [];
    const fases = [];
    const videos = [];
    let videoActual;
    let pausado = false;
    let visible = true;
    let enPagina = true;
    let esperandoHook;
    let abortPendientes = [];

    const crearRitmo = (perfil) => crearControladorRitmo({
        perfil,
        rng: () => 0.5,
        esperar: (ms, signal) => {
            if (signal?.aborted) return Promise.reject(crearErrorAbort());
            eventos.push({ ms });
            if (opciones.esperaCustom) {
                return opciones.esperaCustom(ms, signal);
            }
            return new Promise((resolve, reject) => {
                const onAbort = () => {
                    clearImmediate(imm);
                    reject(crearErrorAbort());
                };
                const imm = setImmediate(() => {
                    signal?.removeEventListener("abort", onAbort);
                    resolve();
                });
                signal?.addEventListener("abort", onAbort, { once: true });
            });
        }
    });

    const orq = crearOrquestadorCola({
        leerQuests: () => quests,
        aceptarMision: (q, _nombres, done) => {
            aceptadas.push(q.id);
            if (opciones.onAceptar) {
                opciones.onAceptar(q, done);
                return;
            }
            q.status = "inProgress";
            done(true);
        },
        abrirMision: (q, _nombres, _reproducir, done) => {
            abiertas.push(q.id);
            if (opciones.onAbrir) {
                const crear = () => {
                    const v = crearVideo(q.id, quests);
                    videoActual = v;
                    videos.push(v);
                    return v;
                };
                opciones.onAbrir(q, done, crear);
                return;
            }
            const v = crearVideo(q.id, quests);
            videoActual = v;
            videos.push(v);
            done(true);
        },
        cancelarAccesoMision: () => {},
        cerrarVideoTerminado: () => {},
        videosOficialesVisibles: () => (videoActual && !videoActual.ended ? [videoActual] : []),
        showToast: text => mensajes.push(text),
        t: key => key,
        obtenerPerfil: () => opciones.perfil ?? "humano",
        obtenerAutoInscribir: () => opciones.autoInscribir ?? true,
        seguimientoPausado: () => pausado,
        visible: () => visible,
        enPagina: () => enPagina,
        crearRitmo,
        sondeoMs: 1000,
        sondeoConfirmarMs: 1000,
        maxIntentosConfirmacion: opciones.maxIntentosConfirmacion ?? 3,
        maxIntentosReproductor: opciones.maxIntentosReproductor ?? 3,
        maxIntentosInscripcion: 2
    });

    orq.suscribir(est => fases.push({
        fase: est.fase,
        pausaTipo: est.pausaTipo,
        questActivaId: est.questActivaId,
        completadas: est.completadas,
        cuentaAtrasMs: est.cuentaAtrasMs,
        activa: est.activa
    }));

    return {
        orq,
        eventos,
        mensajes,
        aceptadas,
        abiertas,
        fases,
        videos,
        video: () => videoActual,
        setPausado: v => { pausado = v; },
        setVisible: v => { visible = v; },
        setEnPagina: v => { enPagina = v; },
        bloquearEspera: () => { esperandoHook = true; },
        liberarEsperas: () => {
            esperandoHook = false;
            const list = abortPendientes;
            abortPendientes = [];
            for (const fn of list) fn();
        },
        async drenarHasta(predicado, max = 50) {
            for (let i = 0; i < max; i++) {
                if (predicado()) return;
                await new Promise(r => setImmediate(r));
            }
        }
    };
}

const quest = (id, status = "inProgress", key = "WATCH_VIDEO", progress = 0) => ({
    id,
    name: `Quest ${id}`,
    game: "Game",
    status,
    progress,
    progressSeconds: Math.round(progress * 60),
    targetSeconds: 60,
    reward: "100 Orbs",
    category: "video",
    tasks: [{ key, category: "video", target: 60, value: Math.round(progress * 60) }]
});

test("flujo completo de 1 clic: prioriza parcial, auto-inscribe nuevas, pausa entre fases y descansa", async () => {
    const lista = [
        quest("nueva", "available"),
        quest("parcial", "inProgress", "WATCH_VIDEO", 0.5),
        quest("inscrita", "inProgress", "WATCH_VIDEO", 0),
        quest("otra", "available"),
        quest("movil", "available", "WATCH_VIDEO_ON_MOBILE")
    ];
    const f = fixture(lista, { perfil: "humano", autoInscribir: true });
    const promesa = f.orq.iniciar();

    // 1. parcial -> 2. inscrita -> 3. nueva -> 4. otra (movil nunca entra)
    await f.drenarHasta(() => f.abiertas.length === 1);
    assert.deepEqual(f.abiertas, ["parcial"]);
    f.video().end(true);

    await f.drenarHasta(() => f.abiertas.length === 2);
    assert.deepEqual(f.abiertas, ["parcial", "inscrita"]);
    f.video().end(true);

    await f.drenarHasta(() => f.abiertas.length === 3);
    assert.deepEqual(f.aceptadas, ["nueva"]);
    assert.deepEqual(f.abiertas, ["parcial", "inscrita", "nueva"]);
    f.video().end(true);

    await f.drenarHasta(() => f.abiertas.length === 4);
    assert.deepEqual(f.aceptadas, ["nueva", "otra"]);
    f.video().end(true);

    await promesa;
    assert.equal(f.orq.estado().fase, "completado");
    assert.equal(f.orq.estado().completadas, 4);
    assert.ok(f.fases.some(x => x.pausaTipo === "arranque"));
    assert.ok(f.fases.some(x => x.pausaTipo === "lectura"));
    assert.ok(f.fases.some(x => x.pausaTipo === "trasInscribir"));
    assert.ok(f.fases.some(x => x.pausaTipo === "transicion"));
    assert.ok(f.fases.some(x => x.pausaTipo === "descanso"));
    assert.equal(f.mensajes.at(-1), "queueFinished");
});

test("autoInscribir=false ignora misiones sin aceptar", async () => {
    const f = fixture([quest("a", "available"), quest("b", "inProgress")], { autoInscribir: false });
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.length === 1);
    assert.deepEqual(f.abiertas, ["b"]);
    assert.deepEqual(f.aceptadas, []);
    f.video().end(true);
    await promesa;
    assert.equal(f.orq.estado().fase, "completado");
});

test("maneja 429 con Retry-After añadiendo margen y completa la cola", async () => {
    let intento = 0;
    const f = fixture([quest("a", "available")], {
        perfil: "humano",
        autoInscribir: true,
        onAceptar(q, done) {
            intento++;
            if (intento === 1) {
                done(false, "rate_limit", { status: 429, retryAfterMs: 3000 });
                return;
            }
            q.status = "inProgress";
            done(true);
        }
    });
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.length === 1);
    f.video().end(true);
    await promesa;

    assert.equal(intento, 2);
    assert.equal(f.orq.estado().completadas, 1);
    assert.ok(f.fases.some(x => x.pausaTipo === "rate_limit"));
    assert.ok(f.eventos.some(e => e.ms > 3000));
});

test("errores transitorios usan backoff y omiten la misión tras agotar reintentos sin colgar la cola", async () => {
    let fallos = 0;
    const f = fixture([quest("rota", "inProgress"), quest("sana", "inProgress")], {
        perfil: "rapido",
        onAbrir(q, done, crear) {
            if (q.id === "rota") {
                fallos++;
                done(false, "network", { status: 503, retryable: true });
                return;
            }
            crear();
            done(true);
        }
    });
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.includes("sana"));
    f.video().end(true);
    await promesa;

    assert.equal(fallos, 3); // 1 intento inicial + 2 reintentos (perfil rapido)
    assert.ok(f.orq.estado().omitidas.includes("rota"));
    assert.equal(f.orq.estado().completadas, 1);
    assert.equal(f.orq.estado().fase, "completado");
});

test("omitir la misión activa pausa su vídeo y continúa con la siguiente", async () => {
    const f = fixture([quest("a", "inProgress"), quest("b", "inProgress")]);
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.length === 1);
    const videoA = f.video();
    assert.equal(videoA.paused, false);

    assert.equal(f.orq.omitir("a"), true);
    assert.equal(videoA.paused, true);

    await f.drenarHasta(() => f.abiertas.length === 2);
    assert.deepEqual(f.abiertas, ["a", "b"]);
    f.video().end(true);
    await promesa;

    assert.ok(f.orq.estado().omitidas.includes("a"));
    assert.equal(f.orq.estado().completadas, 1);
});

test("cancelación limpia con detener() aborta timers, pausa vídeo y no reacciona a ended tardío", async () => {
    const f = fixture([quest("a", "inProgress"), quest("b", "inProgress")]);
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.length === 1);
    const videoA = f.video();
    f.orq.detener();
    await promesa;

    assert.equal(videoA.paused, true);
    assert.equal(f.orq.estado().activa, false);
    assert.equal(f.orq.estado().fase, "detenido");
    videoA.end(true);
    await f.drenarHasta(() => false, 5);
    assert.deepEqual(f.abiertas, ["a"]);
});

test("el vídeo termina pero Discord no confirma: no se marca completada", async () => {
    const f = fixture([quest("a", "inProgress")], { maxIntentosConfirmacion: 2 });
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.length === 1);
    f.video().end(false);
    await promesa;
    assert.equal(f.orq.estado().completadas, 0);
    assert.ok(f.orq.estado().omitidas.includes("a"));
    assert.equal(f.mensajes.at(-1), "queueNotConfirmed");
});

test("seleccionar una sola misión no abre las demás", async () => {
    const f = fixture([quest("a", "inProgress"), quest("b", "inProgress")]);
    const promesa = f.orq.iniciar("b");
    await f.drenarHasta(() => f.abiertas.length === 1);
    assert.deepEqual(f.abiertas, ["b"]);
    f.video().end(true);
    await promesa;
    assert.equal(f.orq.estado().completadas, 1);
});

test("pausa externa del reproductor no omite la misión y actualiza el estado al reanudar", async () => {
    const f = fixture([quest("a", "inProgress")]);
    const promesa = f.orq.iniciar();
    await f.drenarHasta(() => f.abiertas.length === 1);
    const videoA = f.video();

    videoA.pause();
    await f.drenarHasta(() => f.orq.estado().mensajeKey === "queueStillPaused");
    assert.equal(f.orq.estado().mensajeKey, "queueStillPaused");
    assert.equal(f.orq.estado().activa, true);
    assert.ok(!f.orq.estado().omitidas.includes("a"));

    await videoA.play();
    await f.drenarHasta(() => f.orq.estado().mensajeKey === "queuePlaying");
    assert.equal(f.orq.estado().mensajeKey, "queuePlaying");

    videoA.end(true);
    await promesa;
    assert.equal(f.orq.estado().completadas, 1);
    assert.equal(f.orq.estado().fase, "completado");
});

test("crearOrquestadorCola no lee obtenerPerfil antes de iniciar (compatible con Vencord)", () => {
    let llamadasPerfil = 0;
    const orq = crearOrquestadorCola({
        leerQuests: () => [],
        abrirMision: () => {},
        aceptarMision: () => {},
        cancelarAccesoMision: () => {},
        cerrarVideoTerminado: () => {},
        videosOficialesVisibles: () => [],
        showToast: () => {},
        t: key => key,
        obtenerPerfil: () => {
            llamadasPerfil++;
            throw new Error("Cannot access settings before plugin is initialized");
        },
        obtenerAutoInscribir: () => true,
        seguimientoPausado: () => false,
        visible: () => true,
        enPagina: () => true
    });
    assert.equal(llamadasPerfil, 0);
    assert.equal(orq.estado().perfil, "humano");
});

test("estadoIconoDesdeFase mapea correctamente los estados visuales", () => {
    assert.equal(estadoIconoDesdeFase("inactivo"), "reposo");
    assert.equal(estadoIconoDesdeFase("detenido"), "reposo");
    assert.equal(estadoIconoDesdeFase("iniciando"), "ejecutando");
    assert.equal(estadoIconoDesdeFase("revisando"), "ejecutando");
    assert.equal(estadoIconoDesdeFase("inscribiendo"), "ejecutando");
    assert.equal(estadoIconoDesdeFase("ejecutando"), "ejecutando");
    assert.equal(estadoIconoDesdeFase("pausa_humana"), "pausa_humana");
    assert.equal(estadoIconoDesdeFase("completado"), "completado");
});
