/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface QuestAviso {
    id: string;
    name: string;
    reward: string;
    status: string;
}

export interface OpcionesAvisosNuevas {
    firstRun: boolean;
    notifyNew: boolean;
    autoOpenOnNew: boolean;
    avisosSilenciados: boolean;
}

export interface ResultadoAvisosNuevas {
    /** Misiones nuevas elegibles (available/inProgress) en esta comprobación. */
    nuevas: QuestAviso[];
    /** Si corresponde abrir automáticamente el panel oficial del rastreador. */
    abrirPanel: boolean;
}

/**
 * Lógica pura para decidir los avisos de misiones nuevas y si abrir el panel.
 * Nunca dispara notificaciones en el primer arranque ni simula progreso alguno.
 */
export function evaluarAvisosNuevas(
    quests: QuestAviso[],
    seenPrevios: Iterable<string>,
    opts: OpcionesAvisosNuevas,
): ResultadoAvisosNuevas {
    if (opts.firstRun) {
        return { nuevas: [], abrirPanel: false };
    }
    const yaVistas = new Set(seenPrevios);
    const nuevas = quests.filter(
        q => !yaVistas.has(q.id) && (q.status === "available" || q.status === "inProgress"),
    );
    const abrirPanel = opts.autoOpenOnNew && !opts.avisosSilenciados && nuevas.length > 0;
    return {
        nuevas: opts.notifyNew ? nuevas : [],
        abrirPanel,
    };
}

/** Formatea un resumen compacto cuando aparecen varias misiones nuevas a la vez. */
export function resumenNuevas(nuevas: QuestAviso[]): string {
    const nombres = nuevas.slice(0, 3).map(q => q.name);
    const extra = nuevas.length - nombres.length;
    return extra > 0 ? `${nombres.join(", ")} (+${extra})` : nombres.join(", ");
}
