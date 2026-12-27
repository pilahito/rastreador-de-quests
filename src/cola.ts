/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showToast } from "@webpack/common";

import { colaElegibles, mismaFuenteVideo, videoConfirmado } from "./acciones";
import { type StringKey, t } from "./i18n";
import {
    abrirMision,
    aceptarMision,
    cancelarAccesoMision,
    cerrarVideoTerminado,
    videosOficialesVisibles
} from "./nav";
import { type QuestInfo, readQuestsFrom } from "./quests";
import {
    type ControladorRitmo,
    crearControladorRitmo,
    esErrorAbort,
    type InfoCuentaAtras,
    normalizarPerfilRitmo,
    parseRetryAfterMs,
    type PerfilRitmo
} from "./ritmoHumano";
import { seguimiento } from "./seguimiento";
import { settings } from "./settings";
import { getQuestStore } from "./store";

export type FaseCola =
    | "inactivo"
    | "iniciando"
    | "revisando"
    | "inscribiendo"
    | "ejecutando"
    | "pausa_humana"
    | "detenido"
    | "completado";

export type TipoPausaCola =
    | "arranque"
    | "lectura"
    | "trasInscribir"
    | "transicion"
    | "descanso"
    | "rate_limit"
    | "reintento";

export interface ErrorCola {
    status?: number;
    retryAfter?: string | number | null;
    retryAfterMs?: number;
    retryable?: boolean;
    message?: string;
}

export type MotivoAcceso = "card" | "button" | "ambiguous" | "blocked" | "rate_limit" | "network";

export interface EstadoCola {
    readonly activa: boolean;
    readonly fase: FaseCola;
    readonly perfil: PerfilRitmo;
    readonly questActivaId?: string;
    readonly questActivaNombre?: string;
    readonly indice: number;
    readonly total: number;
    readonly completadas: number;
    readonly omitidas: readonly string[];
    readonly enCola: readonly string[];
    readonly pausaTipo?: TipoPausaCola;
    readonly cuentaAtrasMs: number;
    readonly cuentaAtrasSeg: number;
    readonly pausaTotalMs: number;
    readonly mensajeKey?: StringKey;
    readonly mensaje?: string;
    readonly error?: string;
}

export type EstadoIcono = "reposo" | "ejecutando" | "pausa_humana" | "completado";

/** Traduce la fase de la cola al estado visual del icono radar. */
export function estadoIconoDesdeFase(fase: FaseCola): EstadoIcono {
    switch (fase) {
        case "iniciando":
        case "revisando":
        case "inscribiendo":
        case "ejecutando":
            return "ejecutando";
        case "pausa_humana":
            return "pausa_humana";
        case "completado":
            return "completado";
        default:
            return "reposo";
    }
}

export interface VideoLike {
    isConnected: boolean;
    paused: boolean;
    ended: boolean;
    currentTime: number;
    duration: number;
    controls?: boolean;
    currentSrc?: string;
    src?: string;
    play(): Promise<unknown>;
    pause(): void;
    closest?(selector: string): unknown;
    addEventListener(type: string, listener: EventListener): void;
    removeEventListener(type: string, listener: EventListener): void;
}

export interface DepsOrquestador {
    leerQuests(): QuestInfo[];
    abrirMision(
        q: QuestInfo,
        nombres: readonly string[],
        reproducir: boolean,
        resultado: (abierto: boolean, motivo?: MotivoAcceso, error?: ErrorCola) => void,
        navegar: boolean,
        permitirSinFoco: boolean
    ): void;
    aceptarMision(
        q: QuestInfo,
        nombres: readonly string[],
        resultado: (aceptado: boolean, motivo?: MotivoAcceso, error?: ErrorCola) => void,
        navegar: boolean,
        permitirSinFoco: boolean
    ): void;
    cancelarAccesoMision(): void;
    cerrarVideoTerminado(video: VideoLike): void;
    videosOficialesVisibles(): VideoLike[];
    showToast(text: string): void;
    t(key: StringKey, vars?: Record<string, string | number>): string;
    obtenerPerfil(): PerfilRitmo;
    obtenerAutoInscribir(): boolean;
    seguimientoPausado(): boolean;
    visible(): boolean;
    enPagina(): boolean;
    crearRitmo?(perfil: PerfilRitmo): ControladorRitmo;
    sondeoMs?: number;
    sondeoConfirmarMs?: number;
    maxIntentosReproductor?: number;
    maxIntentosConfirmacion?: number;
    maxIntentosInscripcion?: number;
}

export interface OrquestadorCola {
    iniciar(unica?: string): Promise<void>;
    detener(pausarVideo?: boolean): void;
    omitir(id: string): boolean;
    limpiarOmitidas(): void;
    activa(): boolean;
    estado(): EstadoCola;
    suscribir(cb: (estado: EstadoCola) => void): () => void;
}

function esRateLimit(motivo?: MotivoAcceso, error?: ErrorCola): boolean {
    return motivo === "rate_limit" || error?.status === 429 || error?.retryAfter != null || error?.retryAfterMs != null;
}

function esTransitorio(motivo?: MotivoAcceso, error?: ErrorCola): boolean {
    if (error?.retryable === true) return true;
    if (motivo === "network" || motivo === "blocked") return true;
    const status = error?.status;
    return status != null && status >= 500 && status < 600;
}

function retryAfterDesdeError(error?: ErrorCola): number | undefined {
    if (error?.retryAfterMs != null && Number.isFinite(error.retryAfterMs)) {
        return Math.max(0, error.retryAfterMs);
    }
    return parseRetryAfterMs(error?.retryAfter);
}

function crearEstadoInicial(perfil: PerfilRitmo): EstadoCola {
    return {
        activa: false,
        fase: "inactivo",
        perfil,
        indice: 0,
        total: 0,
        completadas: 0,
        omitidas: [],
        enCola: [],
        cuentaAtrasMs: 0,
        cuentaAtrasSeg: 0,
        pausaTotalMs: 0
    };
}

/**
 * Crea el orquestador secuencial y cancelable de misiones oficiales.
 * Permite inyectar reloj, RNG y acceso a UI para pruebas deterministas e instantáneas.
 */
export function crearOrquestadorCola(deps: DepsOrquestador): OrquestadorCola {
    const observadores = new Set<(estado: EstadoCola) => void>();
    const omitidas = new Set<string>();
    const sondeoMs = deps.sondeoMs ?? 1000;
    const sondeoConfirmarMs = deps.sondeoConfirmarMs ?? 1000;
    const maxIntentosReproductor = deps.maxIntentosReproductor ?? 40;
    const maxIntentosConfirmacion = deps.maxIntentosConfirmacion ?? 30;
    const maxIntentosInscripcion = deps.maxIntentosInscripcion ?? 10;
    const crearRitmo = deps.crearRitmo ?? ((perfil: PerfilRitmo) => crearControladorRitmo({ perfil }));

    // No leer deps.obtenerPerfil() al evaluar el módulo: Vencord aún no ha inicializado settings.store.
    let estadoActual: EstadoCola = crearEstadoInicial("humano");
    let runToken = 0;
    let runAbort: AbortController | undefined;
    let questAbort: AbortController | undefined;
    let videoActual: VideoLike | undefined;
    let videoTerminado: VideoLike | undefined;
    const videosOmitidos = new WeakSet<VideoLike>();
    let questEnCursoId: string | undefined;

    const emitir = (parcial: Partial<EstadoCola>) => {
        const cuentaAtrasMs = parcial.cuentaAtrasMs ?? estadoActual.cuentaAtrasMs;
        estadoActual = {
            ...estadoActual,
            ...parcial,
            omitidas: [...omitidas],
            cuentaAtrasMs,
            cuentaAtrasSeg: Math.max(0, Math.round(cuentaAtrasMs / 100) / 10)
        };
        const copia = { ...estadoActual, omitidas: [...estadoActual.omitidas], enCola: [...estadoActual.enCola] };
        for (const fn of observadores) fn(copia);
    };

    const activoRun = (token: number, signal: AbortSignal) => token === runToken && !signal.aborted;

    const pausaActiva = (
        token: number,
        ritmo: ControladorRitmo,
        fase: FaseCola,
        pausaTipo: TipoPausaCola,
        ms: number,
        signal: AbortSignal,
        mensajeKey?: StringKey
    ) => {
        emitir({
            fase,
            pausaTipo,
            pausaTotalMs: ms,
            cuentaAtrasMs: ms,
            ...(mensajeKey ? { mensajeKey, mensaje: deps.t(mensajeKey) } : {})
        });
        return ritmo.esperar(ms, signal, (info: InfoCuentaAtras) => {
            if (!activoRun(token, signal)) return;
            emitir({ cuentaAtrasMs: info.restanteMs, pausaTotalMs: info.totalMs });
        });
    };

    const ejecutarPausaTipo = (
        token: number,
        ritmo: ControladorRitmo,
        fase: FaseCola,
        tipo: "arranque" | "lectura" | "trasInscribir" | "transicion" | "descanso",
        signal: AbortSignal,
        mensajeKey: StringKey
    ) => {
        const ms = ritmo.duracion(tipo);
        return pausaActiva(token, ritmo, fase, tipo, ms, signal, mensajeKey);
    };

    const esperarVisible = async (
        token: number,
        ritmo: ControladorRitmo,
        signal: AbortSignal,
        inicial: boolean
    ): Promise<boolean> => {
        while (activoRun(token, signal)) {
            if (deps.seguimientoPausado() || (!inicial && !deps.enPagina())) {
                return false;
            }
            if (deps.visible()) return true;
            emitir({
                fase: "pausa_humana",
                pausaTipo: "reintento",
                mensajeKey: "queueWaitVisible",
                mensaje: deps.t("queueWaitVisible"),
                cuentaAtrasMs: 0,
                pausaTotalMs: 0
            });
            await ritmo.esperar(ritmo.intervaloSondeo(1500), signal);
        }
        return false;
    };

    const cerrarSiTerminado = () => {
        if (videoTerminado) {
            deps.cerrarVideoTerminado(videoTerminado);
            videoTerminado = undefined;
        }
    };

    const detener = (pausarVideo = true) => {
        const estabaActiva = estadoActual.activa || !!runAbort;
        runToken++;
        questAbort?.abort();
        questAbort = undefined;
        runAbort?.abort();
        runAbort = undefined;
        deps.cancelarAccesoMision();
        if (pausarVideo && videoActual && !videoActual.ended) {
            try { videoActual.pause(); } catch { /* ignore */ }
        }
        videoActual = undefined;
        questEnCursoId = undefined;
        if (estabaActiva) {
            emitir({
                activa: false,
                fase: "detenido",
                questActivaId: undefined,
                questActivaNombre: undefined,
                enCola: [],
                pausaTipo: undefined,
                cuentaAtrasMs: 0,
                pausaTotalMs: 0,
                mensajeKey: "queueStopped",
                mensaje: deps.t("queueStopped")
            });
        }
    };

    const finalizar = (
        token: number,
        fase: "completado" | "detenido",
        mensajeKey: StringKey,
        error?: string
    ) => {
        if (token !== runToken) return;
        runToken++;
        questAbort = undefined;
        runAbort = undefined;
        deps.cancelarAccesoMision();
        videoActual = undefined;
        questEnCursoId = undefined;
        const mensaje = deps.t(mensajeKey);
        emitir({
            activa: false,
            fase,
            questActivaId: undefined,
            questActivaNombre: undefined,
            enCola: [],
            pausaTipo: undefined,
            cuentaAtrasMs: 0,
            pausaTotalMs: 0,
            mensajeKey,
            mensaje,
            error
        });
        deps.showToast(mensaje);
    };

    const invocarAceptar = (
        q: QuestInfo,
        nombres: readonly string[],
        navegar: boolean,
        signal: AbortSignal
    ) => new Promise<{ ok: boolean; motivo?: MotivoAcceso; error?: ErrorCola }>((resolve, reject) => {
        if (signal.aborted) {
            reject(Object.assign(new Error("Operación cancelada"), { name: "AbortError" }));
            return;
        }
        let resuelto = false;
        const onAbort = () => {
            if (resuelto) return;
            resuelto = true;
            deps.cancelarAccesoMision();
            reject(Object.assign(new Error("Operación cancelada"), { name: "AbortError" }));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        deps.aceptarMision(q, nombres, (ok, motivo, error) => {
            if (resuelto) return;
            resuelto = true;
            signal.removeEventListener("abort", onAbort);
            resolve({ ok, motivo, error });
        }, navegar, true);
    });

    const invocarAbrir = (
        q: QuestInfo,
        nombres: readonly string[],
        navegar: boolean,
        signal: AbortSignal
    ) => new Promise<{ ok: boolean; motivo?: MotivoAcceso; error?: ErrorCola }>((resolve, reject) => {
        if (signal.aborted) {
            reject(Object.assign(new Error("Operación cancelada"), { name: "AbortError" }));
            return;
        }
        let resuelto = false;
        const onAbort = () => {
            if (resuelto) return;
            resuelto = true;
            deps.cancelarAccesoMision();
            reject(Object.assign(new Error("Operación cancelada"), { name: "AbortError" }));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        deps.abrirMision(q, nombres, true, (ok, motivo, error) => {
            if (resuelto) return;
            resuelto = true;
            signal.removeEventListener("abort", onAbort);
            resolve({ ok, motivo, error });
        }, navegar, true);
    });

    const esperarReproduccionYConfirmacion = async (
        token: number,
        ritmo: ControladorRitmo,
        q: QuestInfo,
        video: VideoLike,
        signal: AbortSignal
    ): Promise<"completada" | "omitida" | "detenida" | "no_confirmada"> => {
        videoActual = video;
        emitir({
            fase: "ejecutando",
            questActivaId: q.id,
            questActivaNombre: q.name,
            pausaTipo: undefined,
            cuentaAtrasMs: 0,
            pausaTotalMs: 0,
            mensajeKey: "queuePlaying",
            mensaje: deps.t("queuePlaying")
        });

        const terminado = await new Promise<"ended" | "error" | "abort">((resolve) => {
            if (signal.aborted) {
                resolve("abort");
                return;
            }
            let resuelto = false;
            const vigilarAbort = new AbortController();
            const terminar = (resultado: "ended" | "error" | "abort") => {
                if (resuelto) return;
                resuelto = true;
                vigilarAbort.abort();
                video.removeEventListener("ended", onEnded);
                video.removeEventListener("error", onError);
                video.removeEventListener("pause", onPause);
                video.removeEventListener("play", onPlay);
                signal.removeEventListener("abort", onAbort);
                resolve(resultado);
            };
            const onEnded: EventListener = () => {
                if (!video.ended || !Number.isFinite(video.duration) || video.currentTime < video.duration - 0.25) return;
                terminar("ended");
            };
            const onPause: EventListener = () => {
                if (resuelto || video.ended || signal.aborted || !activoRun(token, signal)) return;
                // Una pausa externa (p. ej. al perder foco) nunca omite ni aborta la misión.
                emitir({
                    mensajeKey: "queueStillPaused",
                    mensaje: deps.t("queueStillPaused")
                });
            };
            const onPlay: EventListener = () => {
                if (resuelto || signal.aborted || !activoRun(token, signal)) return;
                emitir({
                    mensajeKey: "queuePlaying",
                    mensaje: deps.t("queuePlaying")
                });
            };
            const onError: EventListener = () => terminar("error");
            const onAbort = () => terminar("abort");

            video.addEventListener("ended", onEnded);
            video.addEventListener("error", onError);
            video.addEventListener("pause", onPause);
            video.addEventListener("play", onPlay);
            signal.addEventListener("abort", onAbort, { once: true });

            if (video.paused && !video.ended) {
                void video.play().catch(() => {
                    if (activoRun(token, signal) && videoActual === video) {
                        deps.showToast(deps.t("queueClickPlay"));
                    }
                });
            }

            // Sondeo ligero mientras se reproduce (con jitter para evitar patrones rígidos).
            const vigilar = async () => {
                while (!resuelto && activoRun(token, signal)) {
                    await ritmo.esperar(ritmo.intervaloSondeo(sondeoMs), vigilarAbort.signal).catch(() => undefined);
                    if (resuelto || !activoRun(token, signal)) return;
                    if (!deps.enPagina() || !video.isConnected || deps.seguimientoPausado()) {
                        terminar("abort");
                        return;
                    }
                }
            };
            void vigilar();
        });

        videoActual = undefined;
        if (signal.aborted) {
            if (!video.ended) {
                try { video.pause(); } catch { /* ignore */ }
            }
            return omitidas.has(q.id) ? "omitida" : "detenida";
        }
        if (terminado === "abort") return "detenida";
        if (terminado === "error") return "omitida";

        videoTerminado = video;
        emitir({
            fase: "revisando",
            pausaTipo: undefined,
            cuentaAtrasMs: 0,
            pausaTotalMs: 0,
            mensajeKey: "queueChecking",
            mensaje: deps.t("queueChecking")
        });

        for (let intento = 0; intento < maxIntentosConfirmacion; intento++) {
            if (!activoRun(token, signal)) return omitidas.has(q.id) ? "omitida" : "detenida";
            if (deps.seguimientoPausado()) return "detenida";
            const actual = deps.leerQuests().find(x => x.id === q.id);
            if (videoConfirmado(actual)) return "completada";
            await ritmo.esperar(ritmo.intervaloSondeo(sondeoConfirmarMs), signal);
        }
        return "no_confirmada";
    };

    const ejecutarConReintentos = async <T extends { ok: boolean; motivo?: MotivoAcceso; error?: ErrorCola }>(
        token: number,
        ritmo: ControladorRitmo,
        accion: () => Promise<T>,
        signal: AbortSignal
    ): Promise<T> => {
        const maxReintentos = ritmo.config.reintentosMax;
        let intento = 0;
        while (true) {
            const res = await accion();
            if (res.ok) return res;
            if (!activoRun(token, signal)) return res;

            if (esRateLimit(res.motivo, res.error) && intento < maxReintentos) {
                const retryMs = retryAfterDesdeError(res.error);
                await ritmo.pausaRateLimit(retryMs, signal, (info) => {
                    if (!activoRun(token, signal)) return;
                    emitir({
                        fase: "pausa_humana",
                        pausaTipo: "rate_limit",
                        cuentaAtrasMs: info.restanteMs,
                        pausaTotalMs: info.totalMs,
                        mensajeKey: "phaseRateLimit",
                        mensaje: deps.t("phaseRateLimit")
                    });
                });
                intento++;
                continue;
            }

            if (esTransitorio(res.motivo, res.error) && intento < maxReintentos) {
                await ritmo.pausaReintento(intento, signal, (info) => {
                    if (!activoRun(token, signal)) return;
                    emitir({
                        fase: "pausa_humana",
                        pausaTipo: "reintento",
                        cuentaAtrasMs: info.restanteMs,
                        pausaTotalMs: info.totalMs,
                        mensajeKey: "phaseRetrying",
                        mensaje: deps.t("phaseRetrying")
                    });
                });
                intento++;
                continue;
            }

            return res;
        }
    };

    const esperarReproductor = async (
        token: number,
        ritmo: ControladorRitmo,
        q: QuestInfo,
        prev: Map<VideoLike, string>,
        signal: AbortSignal
    ): Promise<VideoLike | undefined> => {
        for (let intento = 0; intento < maxIntentosReproductor; intento++) {
            if (!activoRun(token, signal)) return undefined;
            if (!(await esperarVisible(token, ritmo, signal, false))) return undefined;
            const videos = deps.videosOficialesVisibles().filter(v => !videosOmitidos.has(v));
            const exactos = videos.filter(v => mismaFuenteVideo(v.currentSrc || v.src, q.videoUrl));
            const nuevos = videos.filter(v => !prev.has(v) || prev.get(v) !== (v.currentSrc || v.src));
            const candidatos = exactos.length ? exactos : nuevos;
            if (candidatos.length === 1) return candidatos[0];
            await ritmo.esperar(ritmo.intervaloSondeo(250), signal);
        }
        return undefined;
    };

    const esperarInscripcion = async (
        token: number,
        ritmo: ControladorRitmo,
        id: string,
        signal: AbortSignal
    ): Promise<QuestInfo | undefined> => {
        for (let intento = 0; intento < maxIntentosInscripcion; intento++) {
            if (!activoRun(token, signal)) return undefined;
            const encontrada = deps.leerQuests().find(x => x.id === id);
            if (encontrada && encontrada.status === "inProgress") return encontrada;
            await ritmo.esperar(ritmo.intervaloSondeo(500), signal);
        }
        return undefined;
    };

    const iniciar = async (unica?: string): Promise<void> => {
        if (runAbort) {
            deps.showToast(deps.t("videoAlreadyPlaying"));
            return;
        }
        if (deps.seguimientoPausado()) {
            deps.showToast(deps.t("queuePaused"));
            return;
        }

        const perfil = normalizarPerfilRitmo(deps.obtenerPerfil());
        const autoInscribir = deps.obtenerAutoInscribir();
        const inicialLista = colaElegibles(deps.leerQuests(), {
            incluirDisponibles: autoInscribir,
            omitidas
        }).filter(q => !unica || q.id === unica);

        if (!inicialLista.length) {
            deps.showToast(deps.t("queueEmpty"));
            return;
        }

        const token = ++runToken;
        const controller = new AbortController();
        runAbort = controller;
        const signal = controller.signal;
        const ritmo = crearRitmo(perfil);
        const ids = inicialLista.map(q => q.id);
        let completadas = 0;
        let proximoDescanso = ritmo.proximoDescansoTras(0);
        let huboNoConfirmada = false;

        emitir({
            activa: true,
            fase: "iniciando",
            perfil,
            indice: 0,
            total: ids.length,
            completadas: 0,
            enCola: [...ids],
            questActivaId: ids[0],
            questActivaNombre: inicialLista[0].name,
            pausaTipo: "arranque",
            cuentaAtrasMs: 0,
            pausaTotalMs: 0,
            mensajeKey: "phaseStarting",
            mensaje: deps.t("phaseStarting"),
            error: undefined
        });

        try {
            await ejecutarPausaTipo(token, ritmo, "iniciando", "arranque", signal, "phaseStarting");

            let primeraIteracion = true;
            for (let idx = 0; idx < ids.length; idx++) {
                if (!activoRun(token, signal)) return;
                if (deps.seguimientoPausado() || (!primeraIteracion && !deps.enPagina())) {
                    finalizar(token, "detenido", "queuePaused");
                    return;
                }
                const targetId = ids[idx];
                if (omitidas.has(targetId)) continue;

                const visible = await esperarVisible(token, ritmo, signal, primeraIteracion);
                if (!visible || !activoRun(token, signal)) {
                    if (activoRun(token, signal)) finalizar(token, "detenido", "queuePaused");
                    return;
                }

                cerrarSiTerminado();

                const todas = deps.leerQuests();
                const elegibles = new Map(
                    colaElegibles(todas, { incluirDisponibles: autoInscribir, omitidas }).map(q => [q.id, q])
                );
                let q = elegibles.get(targetId);
                if (!q) continue;

                const restantes = ids.slice(idx + 1).filter(id => !omitidas.has(id) && elegibles.has(id));
                let idActual = q.id;
                questEnCursoId = idActual;
                const qController = new AbortController();
                questAbort = qController;
                const onRunAbort = () => qController.abort();
                signal.addEventListener("abort", onRunAbort, { once: true });

                try {
                    emitir({
                        fase: "revisando",
                        indice: idx + 1,
                        total: ids.length,
                        completadas,
                        questActivaId: q.id,
                        questActivaNombre: q.name,
                        enCola: restantes,
                        pausaTipo: undefined,
                        cuentaAtrasMs: 0,
                        pausaTotalMs: 0,
                        mensajeKey: "phaseReviewing",
                        mensaje: deps.t("phaseReviewing")
                    });

                    // Si aún no está inscrita y auto-inscribir está activo, hacemos una pausa de lectura y pulsamos el botón oficial.
                    if (q.status === "available") {
                        if (!autoInscribir) continue;
                        await ejecutarPausaTipo(token, ritmo, "revisando", "lectura", qController.signal, "phaseReviewing");
                        if (!activoRun(token, qController.signal)) {
                            if (omitidas.has(q.id) && activoRun(token, signal)) continue;
                            return;
                        }
                        emitir({
                            fase: "inscribiendo",
                            pausaTipo: undefined,
                            cuentaAtrasMs: 0,
                            pausaTotalMs: 0,
                            mensajeKey: "phaseEnrolling",
                            mensaje: deps.t("phaseEnrolling")
                        });
                        const questParaAceptar = q;
                        const resAceptar = await ejecutarConReintentos(
                            token,
                            ritmo,
                            () => invocarAceptar(questParaAceptar, todas.map(x => x.name), primeraIteracion, qController.signal),
                            qController.signal
                        );
                        if (!resAceptar.ok) {
                            if (omitidas.has(q.id) && activoRun(token, signal)) continue;
                            console.warn(`[GhostQuest] Omitida "${q.name}" (${q.id}) al aceptar:`, resAceptar.motivo ?? "desconocido", resAceptar.error ?? "");
                            omitidas.add(q.id);
                            emitir({
                                error: deps.t(
                                    resAceptar.motivo === "card" ? "queueCardMissing"
                                        : resAceptar.motivo === "ambiguous" ? "queueAmbiguous"
                                            : resAceptar.motivo === "blocked" ? "queueBlocked"
                                                : "queueNoButton"
                                )
                            });
                            continue;
                        }
                        const inscrita = await esperarInscripcion(token, ritmo, q.id, qController.signal);
                        if (!inscrita) {
                            if (omitidas.has(q.id) && activoRun(token, signal)) continue;
                            console.warn(`[GhostQuest] Omitida "${q.name}" (${q.id}): Discord no confirmó la inscripción a tiempo`);
                            omitidas.add(q.id);
                            continue;
                        }
                        q = inscrita;
                        await ejecutarPausaTipo(token, ritmo, "pausa_humana", "trasInscribir", qController.signal, "phaseHumanPause");
                    }

                    // Esperar si hay un diálogo de vídeo ajeno abierto; adoptar si coincide exactamente con una misión de la cola.
                    let existentes = deps.videosOficialesVisibles().filter(v => !videosOmitidos.has(v));
                    let videoAdoptado: VideoLike | undefined;
                    const coincidencias = existentes.flatMap(video => {
                        const matchIds = ids.slice(idx).filter(id => {
                            const cand = elegibles.get(id);
                            return cand && cand.status === "inProgress" && mismaFuenteVideo(video.currentSrc || video.src, cand.videoUrl);
                        });
                        return matchIds.length === 1 ? [{ video, id: matchIds[0] }] : [];
                    });
                    if (coincidencias.length === 1) {
                        const match = coincidencias[0];
                        if (match.id !== q.id) {
                            const swapIdx = ids.indexOf(match.id);
                            if (swapIdx > idx) {
                                [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
                                q = elegibles.get(match.id) ?? q;
                                idActual = q.id;
                                questEnCursoId = idActual;
                                emitir({
                                    questActivaId: q.id,
                                    questActivaNombre: q.name,
                                    enCola: ids.slice(idx + 1).filter(id => !omitidas.has(id) && elegibles.has(id))
                                });
                            }
                        }
                        videoAdoptado = match.video;
                    } else {
                        while (existentes.some(v => v.controls || v.closest?.("[role=dialog],dialog"))) {
                            emitir({
                                fase: "pausa_humana",
                                pausaTipo: "reintento",
                                cuentaAtrasMs: 0,
                                pausaTotalMs: 0,
                                mensajeKey: "queueWaitVideo",
                                mensaje: deps.t("queueWaitVideo")
                            });
                            await ritmo.esperar(ritmo.intervaloSondeo(1000), qController.signal);
                            if (!activoRun(token, qController.signal)) break;
                            existentes = deps.videosOficialesVisibles().filter(v => !videosOmitidos.has(v));
                        }
                    }

                    if (!videoAdoptado) {
                        const prev = new Map(existentes.map(v => [v, v.currentSrc || v.src || ""]));
                        emitir({
                            fase: "revisando",
                            pausaTipo: undefined,
                            cuentaAtrasMs: 0,
                            pausaTotalMs: 0,
                            mensajeKey: "queueOpening",
                            mensaje: deps.t("queueOpening")
                        });
                        const questParaAbrir = q;
                        const resAbrir = await ejecutarConReintentos(
                            token,
                            ritmo,
                            () => invocarAbrir(questParaAbrir, todas.map(x => x.name), primeraIteracion, qController.signal),
                            qController.signal
                        );
                        if (!resAbrir.ok) {
                            if (omitidas.has(q.id) && activoRun(token, signal)) continue;
                            console.warn(`[GhostQuest] Omitida "${q.name}" (${q.id}) al abrir vídeo:`, resAbrir.motivo ?? "desconocido", resAbrir.error ?? "");
                            omitidas.add(q.id);
                            emitir({
                                error: deps.t(
                                    resAbrir.motivo === "card" ? "queueCardMissing"
                                        : resAbrir.motivo === "ambiguous" ? "queueAmbiguous"
                                            : resAbrir.motivo === "blocked" ? "queueBlocked"
                                                : "queueNoButton"
                                )
                            });
                            continue;
                        }
                        emitir({
                            fase: "revisando",
                            mensajeKey: "queueFindingPlayer",
                            mensaje: deps.t("queueFindingPlayer")
                        });
                        videoAdoptado = await esperarReproductor(token, ritmo, q, prev, qController.signal);
                        if (!videoAdoptado) {
                            if (omitidas.has(q.id) && activoRun(token, signal)) continue;
                            console.warn(`[GhostQuest] Omitida "${q.name}" (${q.id}): no apareció el reproductor oficial`);
                            omitidas.add(q.id);
                            emitir({ error: deps.t("queueNoPlayer") });
                            continue;
                        }
                    }

                    primeraIteracion = false;
                    const resultado = await esperarReproduccionYConfirmacion(token, ritmo, q, videoAdoptado, qController.signal);
                    if (resultado === "detenida") {
                        finalizar(token, "detenido", "queuePaused");
                        return;
                    }
                    if (resultado === "omitida") {
                        omitidas.add(q.id);
                        continue;
                    }
                    if (resultado === "no_confirmada") {
                        huboNoConfirmada = true;
                        omitidas.add(q.id);
                        emitir({ error: deps.t("queueNotConfirmed") });
                        continue;
                    }

                    completadas++;
                    emitir({ completadas });

                    // ¿Quedan más misiones en cola?
                    const hayMas = ids.slice(idx + 1).some(id => !omitidas.has(id));
                    if (hayMas) {
                        if (completadas >= proximoDescanso) {
                            proximoDescanso = ritmo.proximoDescansoTras(completadas);
                            await ejecutarPausaTipo(token, ritmo, "pausa_humana", "descanso", signal, "phaseLongBreak");
                        } else {
                            await ejecutarPausaTipo(token, ritmo, "pausa_humana", "transicion", signal, "phaseHumanPause");
                        }
                    }
                } catch (err) {
                    if (esErrorAbort(err)) {
                        if (omitidas.has(idActual) && activoRun(token, signal)) {
                            continue;
                        }
                        throw err;
                    }
                    omitidas.add(idActual);
                    emitir({ error: err instanceof Error ? err.message : String(err) });
                } finally {
                    signal.removeEventListener("abort", onRunAbort);
                    if (questAbort === qController) questAbort = undefined;
                    if (questEnCursoId === idActual) questEnCursoId = undefined;
                }
            }

            if (!activoRun(token, signal)) return;
            if (huboNoConfirmada && completadas === 0) {
                finalizar(token, "detenido", "queueNotConfirmed");
            } else {
                finalizar(token, "completado", "queueFinished");
            }
        } catch (err) {
            if (esErrorAbort(err)) {
                if (token === runToken) finalizar(token, "detenido", "queueStopped");
                return;
            }
            if (token === runToken) {
                finalizar(token, "detenido", "queueStopped", err instanceof Error ? err.message : String(err));
            }
        }
    };

    const omitir = (id: string): boolean => {
        if (!id) return false;
        omitidas.add(id);
        emitir({
            enCola: estadoActual.enCola.filter(x => x !== id)
        });
        if (questEnCursoId === id && questAbort) {
            if (videoActual) {
                videosOmitidos.add(videoActual);
                if (!videoActual.ended) {
                    try { videoActual.pause(); } catch { /* ignore */ }
                }
            }
            questAbort.abort();
        }
        return true;
    };

    const limpiarOmitidas = () => {
        omitidas.clear();
        emitir({});
    };

    return {
        iniciar,
        detener,
        omitir,
        limpiarOmitidas,
        activa: () => estadoActual.activa,
        estado: () => ({ ...estadoActual, omitidas: [...estadoActual.omitidas], enCola: [...estadoActual.enCola] }),
        suscribir(cb) {
            observadores.add(cb);
            return () => { observadores.delete(cb); };
        }
    };
}

const leerStore = () => readQuestsFrom(getQuestStore() ?? getQuestStore(true));

const orquestador = crearOrquestadorCola({
    leerQuests: leerStore,
    abrirMision: (q, nombres, reproducir, resultado, navegar, permitirSinFoco) =>
        abrirMision(q, nombres, reproducir, resultado, navegar, permitirSinFoco),
    aceptarMision: (q, nombres, resultado, navegar, permitirSinFoco) =>
        aceptarMision(q, nombres, resultado, navegar, permitirSinFoco),
    cancelarAccesoMision,
    cerrarVideoTerminado: video => cerrarVideoTerminado(video as HTMLVideoElement),
    videosOficialesVisibles: () => videosOficialesVisibles(),
    showToast: text => showToast({ text }),
    t,
    obtenerPerfil: () => normalizarPerfilRitmo(settings.store.perfilRitmo),
    obtenerAutoInscribir: () => settings.store.autoInscribir !== false,
    seguimientoPausado: () => seguimiento.pausado(),
    visible: () => document.visibilityState === "visible",
    enPagina: () => /^\/(quest-home|quests)(?:\/|$)/.test(location.pathname)
});

export function iniciarCola(unica?: string): void {
    void orquestador.iniciar(unica);
}

export function detenerCola(pausarVideo = true): void {
    orquestador.detener(pausarVideo);
}

export function omitirQuest(id: string): boolean {
    return orquestador.omitir(id);
}

export function limpiarOmitidas(): void {
    orquestador.limpiarOmitidas();
}

export function colaActiva(): boolean {
    return orquestador.activa();
}

export function obtenerEstadoCola(): EstadoCola {
    return orquestador.estado();
}

export function suscribirEstadoCola(cb: (estado: EstadoCola) => void): () => void {
    return orquestador.suscribir(cb);
}
