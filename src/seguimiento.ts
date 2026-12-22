/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/** Local only: this gate has no network operations or Discord writes. */
export function crearSeguimiento() {
    let pausado = false;
    let version = 0;
    const observers = new Set<(pausado: boolean) => void>();
    return {
        pausado: () => pausado,
        cambiar(valor: boolean) {
            if (valor === pausado) return;
            pausado = valor;
            version++;
            for (const fn of observers) fn(pausado);
        },
        suscribir(fn: (pausado: boolean) => void) {
            observers.add(fn);
            return () => { observers.delete(fn); };
        },
        comenzar: () => pausado ? undefined : version,
        vigente: (ticket: number) => !pausado && ticket === version,
    };
}
export const seguimiento = crearSeguimiento();
