/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
export function consolas(claves: readonly string[]): "xbox" | "playstation" | "varias" {
    const xbox = claves.some(k => /XBOX/i.test(k));
    const ps = claves.some(k => /PLAYSTATION/i.test(k));
    return xbox === ps ? "varias" : xbox ? "xbox" : "playstation";
}
export function compararProgreso(
    antes: { progress: number; status: string; },
    despues?: { progress: number; status: string; }
): "consoleNoReading" | "consoleUnchanged" | "consoleUpdated" {
    if (!despues || !Number.isFinite(despues.progress)) return "consoleNoReading";
    return antes.progress !== despues.progress || antes.status !== despues.status ? "consoleUpdated" : "consoleUnchanged";
}
