/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// La compilación no es estable hasta superar las pruebas reales y publicar su tag.
export const VERSION_RASTREADOR = "2.5.0-dev.20261222.2";
export const REPOSITORIO = "https://github.com/pilahito/rastreador-de-quests";
export const RELEASES_API = "https://api.github.com/repos/pilahito/rastreador-de-quests/releases/latest";
const SIX_HOURS = 6 * 60 * 60_000;

type Version = { nums: [number, number, number]; pre: boolean };
function version(s: string): Version | undefined {
    const m = /^(?:v)?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/.exec(s);
    if (!m) return;
    const nums = [Number(m[1]), Number(m[2]), Number(m[3])] as Version["nums"];
    if (!nums.every(Number.isSafeInteger)) return;
    return { nums, pre: !!m[4] };
}
export function estableMasNueva(tag: string, current = VERSION_RASTREADOR): boolean {
    const a = version(tag), b = version(current);
    if (!a || !b || a.pre) return false;
    for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] > b.nums[i];
    return b.pre;
}
export type ResultadoActualizacion =
    | { tipo: "disponible" | "alDia"; tag: string; url: string }
    | { tipo: "sinEstable" | "limite" | "error" };
export function validarRelease(raw: unknown, current = VERSION_RASTREADOR): ResultadoActualizacion {
    if (!raw || typeof raw !== "object") return { tipo: "error" };
    const r = raw as Record<string, unknown>;
    if (r.draft !== false || r.prerelease !== false || typeof r.tag_name !== "string") return { tipo: "sinEstable" };
    const v = version(r.tag_name);
    if (!v || v.pre) return { tipo: "sinEstable" };
    // Construir el enlace únicamente desde el repositorio fijo y el tag validado.
    const url = `${REPOSITORIO}/releases/tag/${r.tag_name}`;
    return { tipo: estableMasNueva(r.tag_name, current) ? "disponible" : "alDia", tag: r.tag_name, url };
}
export async function consultarRelease(fetcher: typeof fetch = fetch): Promise<ResultadoActualizacion> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const response = await fetcher(RELEASES_API, {
            method: "GET", credentials: "omit", redirect: "error", cache: "no-store",
            referrerPolicy: "no-referrer", headers: { Accept: "application/vnd.github+json" },
            signal: controller.signal
        });
        if (response.status === 404) return { tipo: "sinEstable" };
        if (response.status === 403 || response.status === 429) return { tipo: "limite" };
        if (!response.ok) return { tipo: "error" };
        return validarRelease(await response.json());
    } catch { return { tipo: "error" }; }
    finally { clearTimeout(timeout); }
}
let cache: ResultadoActualizacion | undefined;
let timestamp = 0;
let pending: Promise<ResultadoActualizacion> | undefined;
export function buscarEstable(forzar = false): Promise<ResultadoActualizacion> {
    if (pending) return pending;
    if (!forzar && cache && Date.now() - timestamp < SIX_HOURS) return Promise.resolve(cache);
    pending = consultarRelease().then(result => {
        cache = result;
        timestamp = Date.now();
        return result;
    }).finally(() => { pending = undefined; });
    return pending;
}
