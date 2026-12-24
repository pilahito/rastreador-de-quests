/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type PerfilRitmo = "sigiloso" | "humano" | "rapido";

export type RangoMs = readonly [minMs: number, maxMs: number];

export interface ConfigPerfilRitmo {
    /** Pausa inicial tras pulsar Iniciar. */
    readonly arranque: RangoMs;
    /** «Tiempo de lectura» antes de aceptar una misión nueva. */
    readonly lectura: RangoMs;
    /** Pausa breve tras aceptar una misión antes de abrir su reproductor oficial. */
    readonly trasInscribir: RangoMs;
    /** Transición entre misiones consecutivas. */
    readonly transicion: RangoMs;
    /** Cada cuántas misiones completadas se programa un descanso largo. */
    readonly descansoCada: RangoMs;
    /** Duración del descanso largo ocasional. */
    readonly descanso: RangoMs;
    /** Porcentaje de variación natural para intervalos y sondeos. */
    readonly jitterPorcentaje: number;
    /** Margen aleatorio extra que se suma a respuestas 429 / Retry-After. */
    readonly margenRateLimitMs: RangoMs;
    /** Máximo de reintentos ante fallos transitorios antes de omitir la misión. */
    readonly reintentosMax: number;
    /** Retardo base del backoff exponencial. */
    readonly backoffBaseMs: number;
    /** Límite superior del backoff exponencial. */
    readonly backoffMaxMs: number;
}

export const PERFILES_RITMO: Readonly<Record<PerfilRitmo, ConfigPerfilRitmo>> = {
    sigiloso: {
        arranque: [1200, 3200],
        lectura: [3000, 7500],
        trasInscribir: [1800, 4200],
        transicion: [3500, 8000],
        descansoCada: [2, 2],
        descanso: [10_000, 22_000],
        jitterPorcentaje: 0.25,
        margenRateLimitMs: [2500, 6500],
        reintentosMax: 3,
        backoffBaseMs: 2500,
        backoffMaxMs: 45_000
    },
    humano: {
        arranque: [600, 1800],
        lectura: [1500, 4000],
        trasInscribir: [900, 2200],
        transicion: [1800, 4500],
        descansoCada: [2, 3],
        descanso: [6000, 14_000],
        jitterPorcentaje: 0.15,
        margenRateLimitMs: [1500, 4000],
        reintentosMax: 3,
        backoffBaseMs: 1500,
        backoffMaxMs: 30_000
    },
    rapido: {
        arranque: [100, 350],
        lectura: [150, 450],
        trasInscribir: [100, 300],
        transicion: [200, 600],
        descansoCada: [3, 3],
        descanso: [500, 1200],
        jitterPorcentaje: 0.08,
        margenRateLimitMs: [300, 800],
        reintentosMax: 2,
        backoffBaseMs: 400,
        backoffMaxMs: 5000
    }
};

export const PERFILES_ORDEN: readonly PerfilRitmo[] = ["sigiloso", "humano", "rapido"];

export function normalizarPerfilRitmo(valor: unknown): PerfilRitmo {
    if (valor === "sigiloso" || valor === "humano" || valor === "rapido") return valor;
    return "humano";
}

function clamp01(n: number): number {
    if (!Number.isFinite(n)) return 0.5;
    if (n <= 0) return 0;
    if (n >= 1) return 1;
    return n;
}

/**
 * Muestra con distribución acampanada en [0, 1] (media de 3 muestras uniformes).
 * Concentra los valores alrededor del centro y evita patrones rígidos o planos.
 */
export function muestraAcampanada(rng: () => number = Math.random): number {
    const u1 = clamp01(rng());
    const u2 = clamp01(rng());
    const u3 = clamp01(rng());
    return (u1 + u2 + u3) / 3;
}

/** Genera una pausa entera en ms dentro de `[minMs, maxMs]` con forma acampanada. */
export function pausaEnRango(rango: RangoMs, rng: () => number = Math.random): number {
    const rawMin = Number.isFinite(rango[0]) ? Math.max(0, rango[0]) : 0;
    const rawMax = Number.isFinite(rango[1]) ? Math.max(0, rango[1]) : rawMin;
    const min = Math.min(rawMin, rawMax);
    const max = Math.max(rawMin, rawMax);
    if (max === min) return Math.round(min);
    const valor = min + (max - min) * muestraAcampanada(rng);
    return Math.min(Math.round(max), Math.max(Math.round(min), Math.round(valor)));
}

export interface OpcionesJitter {
    /** Mínimo estricto que nunca se debe incumplir (por defecto `baseMs`). */
    minimoMs?: number;
    rng?: () => number;
}

/**
 * Aplica variación natural a un intervalo base respetando siempre el mínimo
 * exigido para no perder avance ni enviar comprobaciones demasiado pronto.
 */
export function conJitter(
    baseMs: number,
    porcentaje: number,
    opciones: OpcionesJitter = {}
): number {
    const base = Number.isFinite(baseMs) ? Math.max(0, baseMs) : 0;
    const pct = Number.isFinite(porcentaje) ? Math.max(0, porcentaje) : 0;
    const minimo = opciones.minimoMs != null && Number.isFinite(opciones.minimoMs)
        ? Math.max(0, opciones.minimoMs)
        : base;
    if (base === 0 || pct === 0) return Math.round(Math.max(minimo, base));
    const rangoBajo = Math.max(minimo, base * (1 - pct));
    const rangoAlto = Math.max(rangoBajo, base * (1 + pct));
    return pausaEnRango([rangoBajo, rangoAlto], opciones.rng ?? Math.random);
}

/** Error estándar de cancelación compatible con cualquier entorno JS. */
export function crearErrorAbort(mensaje = "Operación cancelada"): Error {
    if (typeof DOMException === "function") {
        return new DOMException(mensaje, "AbortError");
    }
    const err = new Error(mensaje);
    err.name = "AbortError";
    return err;
}

export function esErrorAbort(error: unknown): boolean {
    return !!error && typeof error === "object" && (error as { name?: unknown }).name === "AbortError";
}

/**
 * Espera `ms` milisegundos abortando al instante si `signal` se cancela.
 * Limpia siempre el temporizador y el listener de abort.
 */
export function esperarCancelable(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(crearErrorAbort());
    const duracion = Number.isFinite(ms) ? Math.max(0, ms) : 0;
    if (duracion === 0) return Promise.resolve();

    return new Promise<void>((resolve, reject) => {
        let terminado = false;
        const onAbort = () => {
            if (terminado) return;
            terminado = true;
            clearTimeout(timer);
            reject(crearErrorAbort());
        };
        const timer = setTimeout(() => {
            if (terminado) return;
            terminado = true;
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, duracion);
        signal?.addEventListener("abort", onAbort, { once: true });
    });
}

/** Interpreta un valor `Retry-After` en segundos o fecha HTTP y devuelve ms. */
export function parseRetryAfterMs(
    valor: string | number | null | undefined,
    ahora = Date.now()
): number | undefined {
    if (valor == null || valor === "") return undefined;
    if (typeof valor === "number") {
        if (!Number.isFinite(valor) || valor < 0) return undefined;
        return Math.round(valor * 1000);
    }
    const texto = valor.trim();
    if (!texto) return undefined;
    if (/^\d+(?:\.\d+)?$/.test(texto)) {
        return Math.round(Number(texto) * 1000);
    }
    const fecha = Date.parse(texto);
    if (Number.isNaN(fecha)) return undefined;
    return Math.max(0, fecha - ahora);
}

/** Calcula la espera tras recibir 429 / Retry-After añadiendo un margen aleatorio. */
export function esperaRateLimitMs(
    retryAfterMs: number | undefined,
    perfil: PerfilRitmo = "humano",
    rng: () => number = Math.random
): number {
    const cfg = PERFILES_RITMO[normalizarPerfilRitmo(perfil)];
    const base = retryAfterMs != null && Number.isFinite(retryAfterMs) && retryAfterMs >= 0
        ? retryAfterMs
        : cfg.backoffBaseMs * 2;
    return Math.round(base + pausaEnRango(cfg.margenRateLimitMs, rng));
}

/** Calcula el retardo de backoff exponencial con jitter respetando el mínimo base. */
export function calcularBackoffMs(
    intento: number,
    perfil: PerfilRitmo = "humano",
    rng: () => number = Math.random
): number {
    const cfg = PERFILES_RITMO[normalizarPerfilRitmo(perfil)];
    const n = Math.max(0, Math.floor(Number.isFinite(intento) ? intento : 0));
    const bruto = Math.min(cfg.backoffMaxMs, cfg.backoffBaseMs * (2 ** n));
    return Math.min(cfg.backoffMaxMs, conJitter(bruto, cfg.jitterPorcentaje, { minimoMs: bruto, rng }));
}

export type TipoPausa = "arranque" | "lectura" | "trasInscribir" | "transicion" | "descanso";
export type EsperaFn = (ms: number, signal?: AbortSignal) => Promise<void>;

export interface OpcionesControladorRitmo {
    perfil?: PerfilRitmo;
    rng?: () => number;
    esperar?: EsperaFn;
    ahora?: () => number;
    /** Intervalo de refresco visual para la cuenta atrás en ms (por defecto 200ms). */
    pasoCuentaAtrasMs?: number;
}

export interface InfoCuentaAtras {
    restanteMs: number;
    totalMs: number;
}

export interface ControladorRitmo {
    readonly perfil: PerfilRitmo;
    readonly config: ConfigPerfilRitmo;
    duracion(tipo: TipoPausa): number;
    proximoDescansoTras(completadasActuales: number): number;
    intervaloSondeo(baseMs: number): number;
    esperar(
        ms: number,
        signal?: AbortSignal,
        onTick?: (info: InfoCuentaAtras) => void
    ): Promise<void>;
    pausa(
        tipo: TipoPausa,
        signal?: AbortSignal,
        onTick?: (info: InfoCuentaAtras) => void
    ): Promise<number>;
    pausaRateLimit(
        retryAfterMs: number | undefined,
        signal?: AbortSignal,
        onTick?: (info: InfoCuentaAtras) => void
    ): Promise<number>;
    pausaReintento(
        intento: number,
        signal?: AbortSignal,
        onTick?: (info: InfoCuentaAtras) => void
    ): Promise<number>;
}

/**
 * Crea un controlador de ritmo inyectable para pruebas deterministas e instantáneas.
 */
export function crearControladorRitmo(opciones: OpcionesControladorRitmo = {}): ControladorRitmo {
    const perfil = normalizarPerfilRitmo(opciones.perfil);
    const config = PERFILES_RITMO[perfil];
    const rng = opciones.rng ?? Math.random;
    const esperaPersonalizada = opciones.esperar;
    const ahora = opciones.ahora ?? Date.now;
    const paso = Math.max(50, opciones.pasoCuentaAtrasMs ?? 200);

    const esperar = async (
        ms: number,
        signal?: AbortSignal,
        onTick?: (info: InfoCuentaAtras) => void
    ): Promise<void> => {
        const totalMs = Math.max(0, Math.round(ms));
        if (signal?.aborted) throw crearErrorAbort();
        onTick?.({ restanteMs: totalMs, totalMs });
        if (totalMs === 0) return;

        // Cuando los tests inyectan una espera custom, no fragmentamos en pasos reales.
        if (esperaPersonalizada) {
            await esperaPersonalizada(totalMs, signal);
            if (signal?.aborted) throw crearErrorAbort();
            onTick?.({ restanteMs: 0, totalMs });
            return;
        }

        const inicio = ahora();
        const fin = inicio + totalMs;
        while (true) {
            const restante = Math.max(0, fin - ahora());
            onTick?.({ restanteMs: restante, totalMs });
            if (restante <= 0) break;
            await esperarCancelable(Math.min(paso, restante), signal);
        }
    };

    const duracion = (tipo: TipoPausa) => pausaEnRango(config[tipo], rng);

    return {
        perfil,
        config,
        duracion,
        proximoDescansoTras(completadasActuales: number): number {
            return completadasActuales + pausaEnRango(config.descansoCada, rng);
        },
        intervaloSondeo(baseMs: number): number {
            return conJitter(baseMs, config.jitterPorcentaje, { minimoMs: baseMs, rng });
        },
        esperar,
        async pausa(tipo, signal, onTick) {
            const ms = duracion(tipo);
            await esperar(ms, signal, onTick);
            return ms;
        },
        async pausaRateLimit(retryAfterMs, signal, onTick) {
            const ms = esperaRateLimitMs(retryAfterMs, perfil, rng);
            await esperar(ms, signal, onTick);
            return ms;
        },
        async pausaReintento(intento, signal, onTick) {
            const ms = calcularBackoffMs(intento, perfil, rng);
            await esperar(ms, signal, onTick);
            return ms;
        }
    };
}

/** Formatea una cuenta atrás corta en segundos con un decimal (`4.2s`). */
export function formatearCuentaAtras(ms: number): string {
    const seguro = Number.isFinite(ms) ? Math.max(0, ms) : 0;
    return `${(seguro / 1000).toFixed(1)}s`;
}
